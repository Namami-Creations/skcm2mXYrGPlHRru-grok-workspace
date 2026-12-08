import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { S3Client, PutObjectCommand, GetObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { functionBaseUrl } from "@neon/env";
import { createRealtime, rawSql } from "@neon/realtime/server";

const { Pool } = pg;

export interface NeonLiveEventRow {
  id: number;
  event_type: string;
  market_id: string;
  outcome_id: string | null;
  city: string | null;
  actor_label: string;
  summary: string;
  created_at: string;
}

export interface NeonUploadedAssetRow {
  id: string;
  market_id: string;
  bucket: string;
  object_key: string;
  content_type: string;
  size_bytes: number;
  uploaded_by: string;
  created_at: string;
}

export interface VerifiedNeonUser {
  sub: string;
  email: string | null;
  name: string | null;
}

const BUCKET_UPLOADS = "uploads";
const ALLOWED_EVENT_TYPES = new Set(["forecast", "settlement", "wall_post", "snapshot", "pulse"]);

let poolInstance: pg.Pool | null = null;
let schemaReadyPromise: Promise<void> | null = null;
let s3Instance: S3Client | null = null;
let jwksInstance: ReturnType<typeof createRemoteJWKSet> | null = null;
let jwksSourceUrl: string | null = null;

function extractDbNameFromUrl(dbUrl: string): string {
  try {
    const parsed = new URL(dbUrl);
    const name = parsed.pathname.replace(/^\/+/, "").trim();
    return name || "neondb";
  } catch {
    return "neondb";
  }
}

function cleanPgUrl(raw?: string): string | null {
  if (!raw) return null;
  let val = raw.trim();
  // Strip accidental KEY= prefix if pasted as full env line
  val = val.replace(/^(?:export\s+)?DATABASE_URL(?:_UNPOOLED)?\s*=\s*/i, "").trim();
  // Strip accidental `psql ` CLI prefix
  val = val.replace(/^psql\s+/i, "").trim();
  // Strip surrounding single or double quotes
  for (let i = 0; i < 2; i++) {
    if (
      (val.startsWith("'") && val.endsWith("'")) ||
      (val.startsWith('"') && val.endsWith('"'))
    ) {
      val = val.slice(1, -1).trim();
    }
  }
  if (!/^postgres(ql)?:\/\//i.test(val)) return null;
  try {
    new URL(val);
    return val;
  } catch {
    return null;
  }
}

let cachedDotEnvPg: { pooled: string | null; unpooled: string | null } | null = null;

function readDotEnvLocalPgUrls(): { pooled: string | null; unpooled: string | null } {
  if (cachedDotEnvPg) return cachedDotEnvPg;
  const result: { pooled: string | null; unpooled: string | null } = {
    pooled: null,
    unpooled: null,
  };
  for (const filename of [".env.local", ".env"]) {
    const fullPath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(fullPath)) continue;
    try {
      const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim();
        if (key === "DATABASE_URL" && !result.pooled) {
          result.pooled = cleanPgUrl(val);
        } else if (key === "DATABASE_URL_UNPOOLED" && !result.unpooled) {
          result.unpooled = cleanPgUrl(val);
        }
      }
    } catch {
      // Ignore unreadable env file
    }
  }
  cachedDotEnvPg = result;
  return result;
}

function resolvePrimaryPgUrl(): string | null {
  const fromEnv =
    cleanPgUrl(process.env.DATABASE_URL) || cleanPgUrl(process.env.DATABASE_URL_UNPOOLED);
  if (fromEnv) return fromEnv;
  const fallback = readDotEnvLocalPgUrls();
  return fallback.pooled || fallback.unpooled;
}

function resolveDdlPgCandidates(): string[] {
  const fallback = readDotEnvLocalPgUrls();
  const rawList = [
    cleanPgUrl(process.env.DATABASE_URL_UNPOOLED),
    cleanPgUrl(process.env.DATABASE_URL),
    fallback.unpooled,
    fallback.pooled,
  ];
  return rawList.filter((v, idx, arr): v is string => Boolean(v) && arr.indexOf(v) === idx);
}

export function getNeonServiceStatus() {
  return {
    postgres: Boolean(resolvePrimaryPgUrl()),
    auth: Boolean(process.env.NEON_AUTH_BASE_URL?.trim() && process.env.NEON_AUTH_JWKS_URL?.trim()),
    aiGateway: Boolean(
      process.env.NEON_AI_GATEWAY_BASE_URL?.trim() && process.env.NEON_AI_GATEWAY_TOKEN?.trim(),
    ),
    objectStorage: Boolean(
      process.env.AWS_ENDPOINT_URL_S3?.trim() &&
        process.env.AWS_ACCESS_KEY_ID?.trim() &&
        process.env.AWS_SECRET_ACCESS_KEY?.trim(),
    ),
    functions: Boolean(
      process.env.NEON_BRANCH_ID?.trim() && process.env.NEON_FUNCTION_HOST_SUFFIX?.trim(),
    ),
    realtime: Boolean(
      process.env.NEON_REALTIME_URL?.trim() && process.env.NEON_REALTIME_SECRET?.trim(),
    ),
  };
}

export function getPublicNeonConfig() {
  let helloUrl: string | null = null;
  try {
    helloUrl = functionBaseUrl("hello");
  } catch {
    helloUrl = null;
  }
  return {
    branch: process.env.NEON_BRANCH?.trim() || "production",
    authBaseUrl: process.env.NEON_AUTH_BASE_URL?.trim() || null,
    realtimeUrl: process.env.NEON_REALTIME_URL?.trim() || null,
    functionHelloUrl: helloUrl,
    services: getNeonServiceStatus(),
  };
}

function getPgPool(): pg.Pool | null {
  const connStr = resolvePrimaryPgUrl();
  if (!connStr) return null;
  if (!poolInstance) {
    poolInstance = new Pool({
      connectionString: connStr,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
    });
    poolInstance.on("error", (err) => {
      console.error("[neon-postgres] idle pool client error:", err.message);
    });
  }
  return poolInstance;
}

const SCHEMA_DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS neon_live_events (
    id BIGSERIAL PRIMARY KEY,
    event_type TEXT NOT NULL,
    market_id TEXT NOT NULL,
    outcome_id TEXT,
    city TEXT,
    actor_label TEXT NOT NULL,
    summary TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE INDEX IF NOT EXISTS idx_neon_live_events_market_id
   ON neon_live_events (market_id, id DESC);`,
  `CREATE TABLE IF NOT EXISTS neon_uploaded_assets (
    id TEXT PRIMARY KEY,
    market_id TEXT NOT NULL,
    bucket TEXT NOT NULL,
    object_key TEXT NOT NULL UNIQUE,
    content_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    uploaded_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE TABLE IF NOT EXISTS neon_support_tickets (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    user_sub TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE TABLE IF NOT EXISTS neon_forecaster_profiles (
    user_sub TEXT PRIMARY KEY,
    voter_token TEXT NOT NULL,
    handle TEXT NOT NULL,
    tier TEXT NOT NULL DEFAULT 'verified',
    city TEXT NOT NULL DEFAULT 'Lucknow',
    state TEXT NOT NULL DEFAULT 'Uttar Pradesh',
    age_band TEXT NOT NULL DEFAULT '25-39',
    locale_type TEXT NOT NULL DEFAULT 'urban',
    rep INTEGER NOT NULL DEFAULT 1000,
    accuracy_pct DOUBLE PRECISION NOT NULL DEFAULT 78.0,
    avg_brier DOUBLE PRECISION NOT NULL DEFAULT 0.18,
    streak_days INTEGER NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
];

/**
 * Creates Neon Postgres tables using the unpooled connection string when available
 * (best practice for DDL migrations), falling back to pooled DATABASE_URL if unpooled
 * is unavailable. Leaves RLS disabled on live-queried tables for Neon Realtime.
 */
export async function ensureNeonSchema(): Promise<void> {
  if (schemaReadyPromise) return schemaReadyPromise;

  const candidates = resolveDdlPgCandidates();
  if (candidates.length === 0) return;

  schemaReadyPromise = (async () => {
    let lastErr: unknown = null;
    for (const conn of candidates) {
      const client = new pg.Client({
        connectionString: conn,
        connectionTimeoutMillis: 6_000,
      });
      try {
        await client.connect();
        for (const stmt of SCHEMA_DDL_STATEMENTS) {
          await client.query(stmt);
        }
        return;
      } catch (err) {
        lastErr = err;
      } finally {
        await client.end().catch(() => {});
      }
    }
    throw lastErr;
  })().catch((err) => {
    schemaReadyPromise = null;
    throw err;
  });

  return schemaReadyPromise;
}

export async function recordNeonLiveEvent(input: {
  eventType: string;
  marketId: string;
  outcomeId?: string | null;
  city?: string | null;
  actorLabel: string;
  summary: string;
}): Promise<{ event: NeonLiveEventRow; txid: string } | null> {
  const pool = getPgPool();
  if (!pool) return null;
  await ensureNeonSchema();

  const eventType = ALLOWED_EVENT_TYPES.has(input.eventType) ? input.eventType : "pulse";
  const marketId = String(input.marketId || "global").slice(0, 80);
  const outcomeId = input.outcomeId ? String(input.outcomeId).slice(0, 80) : null;
  const city = input.city ? String(input.city).slice(0, 48) : null;
  const actorLabel = String(input.actorLabel || "Citizen").slice(0, 64);
  const summary = String(input.summary || "Civic activity recorded").slice(0, 280);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const insertRes = await client.query<NeonLiveEventRow>(
      `INSERT INTO neon_live_events (event_type, market_id, outcome_id, city, actor_label, summary)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id::int AS id, event_type, market_id, outcome_id, city, actor_label, summary, created_at::text AS created_at`,
      [eventType, marketId, outcomeId, city, actorLabel, summary],
    );
    const txRes = await client.query<{ txid: string }>(
      "SELECT pg_current_xact_id()::text AS txid",
    );
    await client.query("COMMIT");
    return {
      event: insertRes.rows[0],
      txid: txRes.rows[0].txid,
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function listNeonLiveEvents(
  marketId?: string,
  limit = 20,
): Promise<NeonLiveEventRow[]> {
  const pool = getPgPool();
  if (!pool) return [];
  await ensureNeonSchema();

  const safeLimit = Math.max(1, Math.min(50, Math.round(limit)));
  if (marketId) {
    const res = await pool.query<NeonLiveEventRow>(
      `SELECT id::int AS id, event_type, market_id, outcome_id, city, actor_label, summary, created_at::text AS created_at
       FROM neon_live_events
       WHERE market_id = $1
       ORDER BY id DESC
       LIMIT $2`,
      [marketId.slice(0, 80), safeLimit],
    );
    return res.rows;
  }
  const res = await pool.query<NeonLiveEventRow>(
    `SELECT id::int AS id, event_type, market_id, outcome_id, city, actor_label, summary, created_at::text AS created_at
     FROM neon_live_events
     ORDER BY id DESC
     LIMIT $1`,
    [safeLimit],
  );
  return res.rows;
}

// --- NEON AUTH (JWT verification via JWKS) ---
export async function verifyNeonAuthHeader(
  authHeader?: string,
): Promise<VerifiedNeonUser | null> {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const jwksUrl = process.env.NEON_AUTH_JWKS_URL?.trim();
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim();
  if (!jwksUrl || !baseUrl) return null;

  if (!jwksInstance || jwksSourceUrl !== jwksUrl) {
    jwksInstance = createRemoteJWKSet(new URL(jwksUrl));
    jwksSourceUrl = jwksUrl;
  }

  try {
    const issuer = new URL(baseUrl).origin;
    const { payload } = await jwtVerify(token, jwksInstance, { issuer });
    if (typeof payload.sub !== "string") return null;
    return {
      sub: payload.sub,
      email: typeof payload.email === "string" ? payload.email : null,
      name: typeof payload.name === "string" ? payload.name : null,
    };
  } catch {
    return null;
  }
}

// --- NEON OBJECT STORAGE (S3-compatible private bucket `uploads`) ---
const REGION_LABEL_MAP: Array<[RegExp, string]> = [
  [/singapore|asia\s*pacific\s*\(?1\)?/i, "ap-southeast-1"],
  [/mumbai/i, "ap-south-1"],
  [/hyderabad/i, "ap-south-2"],
  [/sydney/i, "ap-southeast-2"],
  [/tokyo/i, "ap-northeast-1"],
  [/seoul/i, "ap-northeast-2"],
  [/frankfurt/i, "eu-central-1"],
  [/ireland/i, "eu-west-1"],
  [/london/i, "eu-west-2"],
  [/virginia|us\s*east\s*\(?1\)?/i, "us-east-1"],
  [/ohio|us\s*east\s*\(?2\)?/i, "us-east-2"],
  [/oregon|us\s*west\s*\(?2\)?/i, "us-west-2"],
  [/california|us\s*west\s*\(?1\)?/i, "us-west-1"],
  [/sao\s*paulo/i, "sa-east-1"],
];

function stripQuotes(raw?: string): string {
  if (!raw) return "";
  let val = raw.trim();
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

function normalizeAwsRegion(rawRegion?: string, endpoint?: string): string {
  const cleaned = stripQuotes(rawRegion);

  // 1. Direct valid AWS region slug (e.g., ap-southeast-1, us-east-1, or R2/S3 "auto")
  if (/^[a-z]{2}(?:-[a-z]+)+-\d+$/i.test(cleaned) || cleaned.toLowerCase() === "auto") {
    return cleaned.toLowerCase();
  }

  // 2. Embedded region slug (e.g., "aws-ap-southeast-1" or "Singapore (ap-southeast-1)")
  const embedded = cleaned.match(/\b([a-z]{2}-[a-z]+-\d+)\b/i);
  if (embedded?.[1]) {
    return embedded[1].toLowerCase();
  }

  // 3. Human-readable display label (e.g., "AWS Asia Pacific 1 (Singapore)")
  for (const [pattern, slug] of REGION_LABEL_MAP) {
    if (pattern.test(cleaned)) {
      return slug;
    }
  }

  // 4. Extract region slug from S3 endpoint URL if present
  if (endpoint) {
    const fromEndpoint = endpoint.match(/\b([a-z]{2}-[a-z]+-\d+)\b/i);
    if (fromEndpoint?.[1]) {
      return fromEndpoint[1].toLowerCase();
    }
  }

  // 5. Safe fallback for this Neon project's region
  return "ap-southeast-1";
}

function getS3Client(): S3Client | null {
  const endpoint = stripQuotes(process.env.AWS_ENDPOINT_URL_S3);
  const accessKeyId = stripQuotes(process.env.AWS_ACCESS_KEY_ID);
  const secretAccessKey = stripQuotes(process.env.AWS_SECRET_ACCESS_KEY);
  const region = normalizeAwsRegion(process.env.AWS_REGION, endpoint);
  if (!endpoint || !accessKeyId || !secretAccessKey) return null;

  if (!s3Instance) {
    s3Instance = new S3Client({
      endpoint,
      region,
      forcePathStyle: true,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }
  return s3Instance;
}

export async function uploadMarketSnapshotToNeonStorage(input: {
  marketId: string;
  format: "csv" | "json";
  content: string;
  uploadedBy: string;
}): Promise<{ asset: NeonUploadedAssetRow; downloadUrl: string } | null> {
  const s3 = getS3Client();
  const pool = getPgPool();
  if (!s3 || !pool) {
    return null;
  }
  await ensureNeonSchema();

  const safeMarketId = input.marketId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "market";
  const ext = input.format === "json" ? "json" : "csv";
  const contentType =
    ext === "json" ? "application/json; charset=utf-8" : "text/csv; charset=utf-8";
  const id = `snap_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
  const objectKey = `snapshots/${safeMarketId}/${id}.${ext}`;
  const bodyBuffer = Buffer.from(input.content, "utf8");

  if (bodyBuffer.byteLength > 2 * 1024 * 1024) {
    throw new Error("Snapshot exceeds 2 MB size limit.");
  }

  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET_UPLOADS,
      Key: objectKey,
      Body: bodyBuffer,
      ContentType: contentType,
    }),
  );

  const insertRes = await pool.query<NeonUploadedAssetRow>(
    `INSERT INTO neon_uploaded_assets (id, market_id, bucket, object_key, content_type, size_bytes, uploaded_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, market_id, bucket, object_key, content_type, size_bytes, uploaded_by, created_at::text AS created_at`,
    [
      id,
      safeMarketId,
      BUCKET_UPLOADS,
      objectKey,
      contentType,
      bodyBuffer.byteLength,
      input.uploadedBy.slice(0, 64),
    ],
  );

  const downloadUrl = await getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: BUCKET_UPLOADS, Key: objectKey }),
    { expiresIn: 900 },
  );

  await recordNeonLiveEvent({
    eventType: "snapshot",
    marketId: safeMarketId,
    actorLabel: input.uploadedBy.slice(0, 64),
    summary: `Archived ${ext.toUpperCase()} research snapshot (${bodyBuffer.byteLength} bytes) to Neon Object Storage`,
  }).catch(() => {});

  return {
    asset: insertRes.rows[0],
    downloadUrl,
  };
}

export async function listNeonSnapshots(
  marketId?: string,
  limit = 12,
): Promise<Array<NeonUploadedAssetRow & { downloadUrl: string }>> {
  const s3 = getS3Client();
  const pool = getPgPool();
  if (!s3 || !pool) return [];
  await ensureNeonSchema();

  const safeLimit = Math.max(1, Math.min(30, Math.round(limit)));
  const rowsRes = marketId
    ? await pool.query<NeonUploadedAssetRow>(
        `SELECT id, market_id, bucket, object_key, content_type, size_bytes, uploaded_by, created_at::text AS created_at
         FROM neon_uploaded_assets
         WHERE market_id = $1
         ORDER BY created_at DESC
         LIMIT $2`,
        [marketId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64), safeLimit],
      )
    : await pool.query<NeonUploadedAssetRow>(
        `SELECT id, market_id, bucket, object_key, content_type, size_bytes, uploaded_by, created_at::text AS created_at
         FROM neon_uploaded_assets
         ORDER BY created_at DESC
         LIMIT $1`,
        [safeLimit],
      );

  const results = await Promise.all(
    rowsRes.rows.map(async (row) => {
      const downloadUrl = await getSignedUrl(
        s3,
        new GetObjectCommand({ Bucket: row.bucket, Key: row.object_key }),
        { expiresIn: 900 },
      );
      return { ...row, downloadUrl };
    }),
  );

  return results;
}

export async function presignTrackedSnapshot(
  objectKey: string,
): Promise<{ downloadUrl: string; asset: NeonUploadedAssetRow } | null> {
  const s3 = getS3Client();
  const pool = getPgPool();
  if (!s3 || !pool) return null;
  await ensureNeonSchema();

  const res = await pool.query<NeonUploadedAssetRow>(
    `SELECT id, market_id, bucket, object_key, content_type, size_bytes, uploaded_by, created_at::text AS created_at
     FROM neon_uploaded_assets
     WHERE object_key = $1
     LIMIT 1`,
    [objectKey],
  );
  const asset = res.rows[0];
  if (!asset) return null;

  const downloadUrl = await getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: asset.bucket, Key: asset.object_key }),
    { expiresIn: 900 },
  );
  return { downloadUrl, asset };
}

export async function listBucketObjectsCount(): Promise<number> {
  const s3 = getS3Client();
  if (!s3) return 0;
  const out = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET_UPLOADS, MaxKeys: 100 }));
  return out.KeyCount ?? 0;
}

// --- NEON AI GATEWAY ---
export async function fetchAiGatewayModels(): Promise<{
  ok: boolean;
  status: number;
  models: Array<{ id: string; enabled?: boolean; owned_by?: string }>;
  enabledCount: number;
  error?: string;
}> {
  const baseUrl = process.env.NEON_AI_GATEWAY_BASE_URL?.trim();
  const token = process.env.NEON_AI_GATEWAY_TOKEN?.trim();
  if (!baseUrl || !token) {
    return {
      ok: false,
      status: 503,
      models: [],
      enabledCount: 0,
      error: "Neon AI Gateway is not configured.",
    };
  }

  const res = await fetch(`${baseUrl.replace(/\/+$/, "")}/v1/models`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    const text = await res.text();
    return {
      ok: false,
      status: res.status,
      models: [],
      enabledCount: 0,
      error: text.slice(0, 300),
    };
  }

  const data = (await res.json()) as {
    data?: Array<{ id: string; enabled?: boolean; owned_by?: string }>;
  };
  const models = Array.isArray(data.data) ? data.data : [];
  const enabledCount = models.filter((m) => m.enabled !== false).length;
  return { ok: true, status: 200, models, enabledCount };
}

export async function generateAiGatewayBrief(input: {
  question: string;
  oracleName: string;
  outcomesSummary: string;
  requestedModel?: string;
}): Promise<{
  ok: boolean;
  status: number;
  model: string;
  summary?: string;
  errorCode?: string;
  error?: string;
}> {
  const baseUrl = process.env.NEON_AI_GATEWAY_BASE_URL?.trim();
  const token = process.env.NEON_AI_GATEWAY_TOKEN?.trim();
  if (!baseUrl || !token) {
    return {
      ok: false,
      status: 503,
      model: "",
      error: "Neon AI Gateway is not configured.",
    };
  }

  const catalog = await fetchAiGatewayModels();
  const enabledModel = catalog.models.find((m) => m.enabled !== false)?.id;
  const model =
    input.requestedModel?.trim() ||
    enabledModel ||
    catalog.models[0]?.id ||
    "openai/gpt-4o-mini";

  const res = await fetch(`${baseUrl.replace(/\/+$/, "")}/v1/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: 220,
      messages: [
        {
          role: "system",
          content:
            "You are a neutral Indian civic forecasting analyst. Summarize the forecasting question, official resolution oracle, and current crowd consensus in 3 concise, balanced bullet points.",
        },
        {
          role: "user",
          content: `Question: ${input.question}\nOfficial Oracle: ${input.oracleName}\nCurrent Consensus: ${input.outcomesSummary}`,
        },
      ],
    }),
  });

  const rawText = await res.text();
  if (!res.ok) {
    let errorCode: string | undefined;
    let errorMsg = rawText.slice(0, 300);
    try {
      const parsed = JSON.parse(rawText) as { error?: { code?: string; message?: string; type?: string } };
      errorCode = parsed.error?.code || parsed.error?.type;
      errorMsg = parsed.error?.message || errorMsg;
    } catch {
      // keep rawText
    }
    return {
      ok: false,
      status: res.status,
      model,
      errorCode,
      error: errorMsg,
    };
  }

  const parsed = JSON.parse(rawText) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return {
    ok: true,
    status: 200,
    model,
    summary: parsed.choices?.[0]?.message?.content?.trim() || "",
  };
}

// --- NEON FUNCTIONS ---
export async function invokeHelloFunction(authHeader?: string): Promise<{
  ok: boolean;
  status: number;
  url: string;
  payload: unknown;
}> {
  const url = functionBaseUrl("hello");
  if (!url) {
    return {
      ok: false,
      status: 503,
      url: "",
      payload: { error: "Neon Edge Functions are not configured." },
    };
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  if (authHeader?.startsWith("Bearer ")) {
    headers.Authorization = authHeader;
  }
  try {
    const res = await fetch(url, { headers });
    const text = await res.text();
    let payload: unknown = text;
    try {
      payload = JSON.parse(text);
    } catch {
      // plain text fallback
    }
    return {
      ok: res.ok,
      status: res.status,
      url,
      payload,
    };
  } catch {
    return {
      ok: false,
      status: 503,
      url,
      payload: { error: "Edge function unreachable." },
    };
  }
}

// --- NEON REALTIME (Server-side sealed live queries) ---
export async function sealNeonLiveEventsQuery(marketId?: string) {
  const secret = process.env.NEON_REALTIME_SECRET?.trim();
  const realtimeUrl = process.env.NEON_REALTIME_URL?.trim();
  const dbUrl = resolvePrimaryPgUrl();
  if (!secret || !realtimeUrl || !dbUrl) {
    return null;
  }
  await ensureNeonSchema();

  const realtime = createRealtime({
    secret,
    db: extractDbNameFromUrl(dbUrl),
  });

  const query = marketId
    ? rawSql<NeonLiveEventRow>(
        "SELECT id, event_type, market_id, outcome_id, city, actor_label, summary, created_at FROM neon_live_events WHERE market_id = $1 ORDER BY id DESC LIMIT 20",
        [marketId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80)],
      )
    : rawSql<NeonLiveEventRow>(
        "SELECT id, event_type, market_id, outcome_id, city, actor_label, summary, created_at FROM neon_live_events ORDER BY id DESC LIMIT 20",
      );

  const sealed = await realtime.seal({ query });
  return {
    realtimeUrl,
    query: sealed,
  };
}

// --- SUPPORT / CONTACT / GRIEVANCE TICKETS ---
const ALLOWED_TICKET_CATEGORIES = new Set(["help", "bug", "privacy", "grievance", "feedback"]);

export async function createSupportTicket(input: {
  category: string;
  email: string;
  subject: string;
  message: string;
  userSub?: string | null;
}): Promise<{ id: string; createdAt: string }> {
  const id = `tkt_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
  const pool = getPgPool();
  if (!pool) {
    return {
      id,
      createdAt: new Date().toISOString(),
    };
  }
  await ensureNeonSchema();
  const category = ALLOWED_TICKET_CATEGORIES.has(input.category) ? input.category : "help";
  const email = input.email.trim().slice(0, 160);
  const subject = input.subject.trim().slice(0, 160);
  const message = input.message.trim().slice(0, 2000);

  const res = await pool.query<{ id: string; created_at: string }>(
    `INSERT INTO neon_support_tickets (id, category, email, subject, message, user_sub)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, created_at::text AS created_at`,
    [id, category, email, subject, message, input.userSub ?? null],
  );
  return {
    id: res.rows[0].id,
    createdAt: res.rows[0].created_at,
  };
}

// --- PERMANENT ACCOUNT DELETION (VERIFIED NEON AUTH USER ONLY) ---
export async function deleteNeonAuthAccountBySub(input: {
  userSub: string;
  email?: string | null;
  name?: string | null;
}): Promise<{ deletedUserRows: number }> {
  const pool = getPgPool();
  if (!pool) {
    throw new Error("Neon Postgres is not configured.");
  }
  await ensureNeonSchema();

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1`, [input.userSub]);
    await client.query(`DELETE FROM neon_auth.account WHERE "userId" = $1`, [input.userSub]);
    await client.query("SAVEPOINT sp_member");
    try {
      await client.query(`DELETE FROM neon_auth.member WHERE "userId" = $1`, [input.userSub]);
      await client.query("RELEASE SAVEPOINT sp_member");
    } catch {
      await client.query("ROLLBACK TO SAVEPOINT sp_member");
    }
    const userDel = await client.query(`DELETE FROM neon_auth."user" WHERE id = $1`, [input.userSub]);

    // Anonymize actor references in app cloud tables
    const identifiers = [input.email, input.name].filter((v): v is string => Boolean(v && v.trim()));
    for (const label of identifiers) {
      await client.query(
        `UPDATE neon_live_events SET actor_label = 'Deleted Account' WHERE actor_label = $1`,
        [label],
      );
      await client.query(
        `UPDATE neon_uploaded_assets SET uploaded_by = 'Deleted Account' WHERE uploaded_by = $1`,
        [label],
      );
    }
    await client.query(
      `UPDATE neon_support_tickets SET user_sub = NULL WHERE user_sub = $1`,
      [input.userSub],
    );
    await client.query("SAVEPOINT sp_profile");
    try {
      await client.query(`DELETE FROM neon_forecaster_profiles WHERE user_sub = $1`, [
        input.userSub,
      ]);
      await client.query("RELEASE SAVEPOINT sp_profile");
    } catch {
      await client.query("ROLLBACK TO SAVEPOINT sp_profile");
    }

    await client.query("COMMIT");
    return { deletedUserRows: userDel.rowCount ?? 0 };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export interface NeonForecasterProfileRow {
  user_sub: string;
  voter_token: string;
  handle: string;
  tier: "guest" | "verified";
  city: string;
  state: string;
  age_band: string;
  locale_type: string;
  rep: number;
  accuracy_pct: number;
  avg_brier: number;
  streak_days: number;
}

export async function getNeonForecasterProfileBySub(
  userSub: string,
): Promise<NeonForecasterProfileRow | null> {
  const pool = getPgPool();
  if (!pool) return null;
  await ensureNeonSchema();
  const res = await pool.query<NeonForecasterProfileRow>(
    `SELECT user_sub, voter_token, handle, tier, city, state, age_band, locale_type, rep, accuracy_pct, avg_brier, streak_days
     FROM neon_forecaster_profiles
     WHERE user_sub = $1
     LIMIT 1`,
    [userSub],
  );
  return res.rows[0] ?? null;
}

export async function upsertNeonForecasterProfile(input: {
  userSub: string;
  voterToken: string;
  handle: string;
  tier: "guest" | "verified";
  city: string;
  state: string;
  ageBand: string;
  localeType: string;
  rep: number;
  accuracyPct: number;
  avgBrier: number;
  streakDays: number;
}): Promise<void> {
  const pool = getPgPool();
  if (!pool) return;
  await ensureNeonSchema();
  await pool.query(
    `INSERT INTO neon_forecaster_profiles
       (user_sub, voter_token, handle, tier, city, state, age_band, locale_type, rep, accuracy_pct, avg_brier, streak_days, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
     ON CONFLICT (user_sub) DO UPDATE SET
       voter_token = EXCLUDED.voter_token,
       handle = EXCLUDED.handle,
       tier = EXCLUDED.tier,
       city = EXCLUDED.city,
       state = EXCLUDED.state,
       age_band = EXCLUDED.age_band,
       locale_type = EXCLUDED.locale_type,
       rep = EXCLUDED.rep,
       accuracy_pct = EXCLUDED.accuracy_pct,
       avg_brier = EXCLUDED.avg_brier,
       streak_days = EXCLUDED.streak_days,
       updated_at = NOW()`,
    [
      input.userSub,
      input.voterToken,
      input.handle.slice(0, 64),
      input.tier,
      input.city.slice(0, 48),
      input.state.slice(0, 48),
      input.ageBand,
      input.localeType,
      Math.round(input.rep),
      Number(input.accuracyPct),
      Number(input.avgBrier),
      Math.round(input.streakDays),
    ],
  );
}

// Non-blocking bounded event queue for high-throughput ballot bursts (10k+ concurrent voters)
type PendingLiveEvent = {
  eventType: string;
  marketId: string;
  outcomeId?: string | null;
  city?: string | null;
  actorLabel: string;
  summary: string;
};
const liveEventQueue: PendingLiveEvent[] = [];
let drainingQueue = false;
const MAX_QUEUED_EVENTS = 64;

export function enqueueNeonLiveEvent(input: PendingLiveEvent): void {
  if (!getPgPool()) return;
  if (liveEventQueue.length >= MAX_QUEUED_EVENTS) {
    // Drop oldest buffered telemetry event under extreme spike so HTTP writes never stall
    liveEventQueue.shift();
  }
  liveEventQueue.push(input);
  if (!drainingQueue) {
    drainingQueue = true;
    void drainLiveEventQueue();
  }
}

async function drainLiveEventQueue(): Promise<void> {
  try {
    while (liveEventQueue.length > 0) {
      const next = liveEventQueue.shift();
      if (!next) break;
      await recordNeonLiveEvent(next).catch(() => {});
    }
  } finally {
    drainingQueue = false;
    if (liveEventQueue.length > 0) {
      drainingQueue = true;
      void drainLiveEventQueue();
    }
  }
}

export async function exportNeonUserCloudData(input: {
  userSub?: string | null;
  email?: string | null;
  name?: string | null;
}) {
  const pool = getPgPool();
  if (!pool) return { events: [], snapshots: [], supportTickets: [] };
  await ensureNeonSchema();

  const labels = [input.email, input.name].filter((v): v is string => Boolean(v && v.trim()));
  const eventsRes =
    labels.length > 0
      ? await pool.query<NeonLiveEventRow>(
          `SELECT id::int AS id, event_type, market_id, outcome_id, city, actor_label, summary, created_at::text AS created_at
           FROM neon_live_events
           WHERE actor_label = ANY($1::text[])
           ORDER BY id DESC LIMIT 100`,
          [labels],
        )
      : { rows: [] };

  const snapRes =
    labels.length > 0
      ? await pool.query<NeonUploadedAssetRow>(
          `SELECT id, market_id, bucket, object_key, content_type, size_bytes, uploaded_by, created_at::text AS created_at
           FROM neon_uploaded_assets
           WHERE uploaded_by = ANY($1::text[])
           ORDER BY created_at DESC LIMIT 50`,
          [labels],
        )
      : { rows: [] };

  const ticketRes = input.userSub
    ? await pool.query(
        `SELECT id, category, email, subject, message, created_at::text AS created_at
         FROM neon_support_tickets
         WHERE user_sub = $1
         ORDER BY created_at DESC LIMIT 50`,
        [input.userSub],
      )
    : { rows: [] };

  return {
    events: eventsRes.rows,
    snapshots: snapRes.rows,
    supportTickets: ticketRes.rows,
  };
}

