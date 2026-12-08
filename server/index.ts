import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

for (const envFile of [".env", ".env.local"]) {
  if (fs.existsSync(envFile) && typeof process.loadEnvFile === "function") {
    try {
      process.loadEnvFile(envFile);
    } catch {
      // Ignore unreadable env file
    }
  }
}

import { db, UP_CONSTITUENCIES } from "./db.ts";
import { fetchSearchGroundedBrief } from "./gemini.ts";
import { runFactCheck } from "./news.ts";
import {
  createSupportTicket,
  deleteNeonAuthAccountBySub,
  enqueueNeonLiveEvent,
  ensureNeonSchema,
  exportNeonUserCloudData,
  fetchAiGatewayModels,
  generateAiGatewayBrief,
  getNeonForecasterProfileBySub,
  getNeonServiceStatus,
  getPublicNeonConfig,
  invokeHelloFunction,
  listBucketObjectsCount,
  listNeonLiveEvents,
  listNeonSnapshots,
  presignTrackedSnapshot,
  recordNeonLiveEvent,
  sealNeonLiveEventsQuery,
  uploadMarketSnapshotToNeonStorage,
  upsertNeonForecasterProfile,
  verifyNeonAuthHeader,
} from "./neon.ts";
import {
  brierToAccuracyPct,
  buildCalibrationCurve,
  buildTimeSeriesChart,
  computeBrierScore,
  computeForecastSkillDelta,
  detectBrigadeAnomaly,
  INDIA_AGE_TARGETS,
  INDIA_LOCALE_TARGETS,
  resolveStateForCity,
  type RawBallotRecord,
} from "../src/lib/forecastMath.ts";
import {
  buildConsensusHistoryCsv,
  escapeCsvCell,
  sanitizeFilename,
} from "../src/lib/csvExport.ts";
import {
  aggregateSocialPulse,
  type RawSocialTextItem,
} from "../src/lib/sentimentAnalyzer.ts";
import {
  computeCivicIntegrity,
  evaluateBallotIntegrity,
} from "../src/lib/civicIntegrity.ts";
import {
  issueWebAuthnAssertChallenge,
  issueWebAuthnRegChallenge,
  resolveRpIdFromRequest,
  verifyHardwareBallotProof,
  verifyWebAuthnAssertion,
  verifyWebAuthnRegistration,
  type IncomingHardwareProof,
  type IncomingPasskeyAssertion,
} from "./hardwareWebAuthn.ts";
import type {
  AdminAuthStatus,
  AgeBand,
  CalibrationLedgerRecord,
  CategoryId,
  ChartTimeframe,
  CityBreakdown,
  CivicIntegrityMetrics,
  CommunityGroup,
  ConstituencySeat,
  DebatePost,
  DemographicSplit,
  GroupLeaderboardMember,
  GroupMessage,
  LeaderboardEntry,
  LocaleType,
  MarketDetailResponse,
  MarketProposal,
  MarketSummary,
  Outcome,
  PortfolioCall,
  ProfilePortfolioResponse,
  RecentVoteRecord,
  UserProfile,
  WallPost,
} from "../src/lib/types.ts";

const PORT = Number(process.env.API_PORT ?? 3001);
const MAX_SSE_CLIENTS = 5_000;
const sseClients = new Set<http.ServerResponse>();
const pendingOtps = new Map<
  string,
  { code: string; phone: string; expiresAt: number; attempts: number }
>();

// In-memory Admin Bearer sessions (never stored in browser localStorage)
const adminSessions = new Map<string, { expiresAt: number }>();

// HMAC secrets for short-lived server-issued PoW challenges & privacy-preserving integrity hashing (never hardcoded)
const POW_CHALLENGE_SECRET =
  (process.env.POW_CHALLENGE_SECRET ?? "").trim() || crypto.randomBytes(32).toString("hex");
const INTEGRITY_HMAC_SECRET =
  (process.env.INTEGRITY_HMAC_SECRET ?? "").trim() || crypto.randomBytes(32).toString("hex");
const usedPowChallenges = new Map<string, number>();

function hmacIntegrity(scope: string, value: string): string {
  return crypto
    .createHmac("sha256", INTEGRITY_HMAC_SECRET)
    .update(`${scope}:${value}`)
    .digest("hex")
    .slice(0, 32);
}

function normalizeClientIp(rawIp: string): string {
  const trimmed = rawIp.trim().toLowerCase();
  if (trimmed.startsWith("::ffff:")) return trimmed.slice(7);
  return trimmed || "unknown";
}

function extractSubnetBucket(rawIp: string): string {
  const ip = normalizeClientIp(rawIp);
  if (ip.includes(".")) {
    const parts = ip.split(".");
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
  }
  if (ip.includes(":")) {
    const parts = ip.split(":").filter(Boolean);
    return `${parts.slice(0, 3).join(":")}::/48`;
  }
  return ip;
}

function sanitizeDeviceSignal(raw?: string | null): string | null {
  if (typeof raw !== "string") return null;
  const clean = raw.trim().toLowerCase();
  return /^[a-f0-9]{16,64}$/.test(clean) ? clean : null;
}

function hasLeadingZeroBitsBuf(buf: Buffer, bits: number): boolean {
  const safeBits = Math.max(8, Math.min(18, Math.round(bits)));
  const fullBytes = Math.floor(safeBits / 8);
  const remBits = safeBits % 8;
  for (let i = 0; i < fullBytes; i++) {
    if (buf[i] !== 0) return false;
  }
  if (remBits > 0) {
    const mask = (0xff << (8 - remBits)) & 0xff;
    if ((buf[fullBytes] & mask) !== 0) return false;
  }
  return true;
}

function issuePowChallenge(difficultyBits = 12) {
  const safeBits = Math.max(12, Math.min(16, Math.round(difficultyBits)));
  const challenge = crypto.randomBytes(12).toString("hex");
  const expiresAt = Date.now() + 120_000;
  const sig = crypto
    .createHmac("sha256", POW_CHALLENGE_SECRET)
    .update(`${challenge}:${expiresAt}:${safeBits}`)
    .digest("hex")
    .slice(0, 32);
  return { challenge, expiresAt, sig, difficultyBits: safeBits };
}

function verifyPowChallenge(
  challenge: string,
  expiresAt: number,
  sig: string,
  difficultyBits = 12,
): boolean {
  if (!challenge || !sig || !Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  if (usedPowChallenges.has(challenge)) return false;
  const safeBits = Math.max(12, Math.min(16, Math.round(difficultyBits)));
  const expected = crypto
    .createHmac("sha256", POW_CHALLENGE_SECRET)
    .update(`${challenge}:${expiresAt}:${safeBits}`)
    .digest("hex")
    .slice(0, 32);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  if (usedPowChallenges.size >= 20_000) {
    const now = Date.now();
    for (const [k, exp] of usedPowChallenges) {
      if (exp < now) usedPowChallenges.delete(k);
    }
    if (usedPowChallenges.size >= 20_000) usedPowChallenges.clear();
  }
  usedPowChallenges.set(challenge, expiresAt);
  return true;
}

// Bounded per-key sliding-window rate limiter with periodic GC (CGNAT-safe + zero memory leak)
const ipActionBuckets = new Map<string, number[]>();
const MAX_RATE_BUCKETS = 25_000;

function checkRateBucket(key: string, maxPerMinute: number): boolean {
  const now = Date.now();
  const windowStart = now - 60_000;
  if (!ipActionBuckets.has(key) && ipActionBuckets.size >= MAX_RATE_BUCKETS) {
    // Evict expired buckets before admitting new keys
    for (const [k, stamps] of ipActionBuckets) {
      if (stamps.length === 0 || stamps[stamps.length - 1] <= windowStart) {
        ipActionBuckets.delete(k);
      }
      if (ipActionBuckets.size < MAX_RATE_BUCKETS * 0.8) break;
    }
    if (ipActionBuckets.size >= MAX_RATE_BUCKETS) {
      const oldest = ipActionBuckets.keys().next().value;
      if (oldest) ipActionBuckets.delete(oldest);
    }
  }
  const existing = ipActionBuckets.get(key);
  const recent = existing ? existing.filter((t) => t > windowStart) : [];
  if (recent.length >= maxPerMinute) {
    ipActionBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  ipActionBuckets.set(key, recent);
  return true;
}

function getClientIp(req: http.IncomingMessage): string {
  return (
    (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
    req.socket.remoteAddress ||
    "unknown"
  );
}

function checkIpRateLimit(
  req: http.IncomingMessage,
  maxPerMinute = 30,
  scope = "global",
): boolean {
  return checkRateBucket(`${scope}:${getClientIp(req)}`, maxPerMinute);
}

// Periodic background cleanup for rate-limit buckets, expired OTPs, challenges, and SSE keepalives
const maintenanceTimer = setInterval(() => {
  const now = Date.now();
  const windowStart = now - 60_000;
  for (const [k, stamps] of ipActionBuckets) {
    if (stamps.length === 0 || stamps[stamps.length - 1] <= windowStart) {
      ipActionBuckets.delete(k);
    }
  }
  for (const [k, entry] of pendingOtps) {
    if (entry.expiresAt < now) pendingOtps.delete(k);
  }
  for (const [k, exp] of usedPowChallenges) {
    if (exp < now) usedPowChallenges.delete(k);
  }
  for (const [k, sess] of adminSessions) {
    if (sess.expiresAt < now) adminSessions.delete(k);
  }
}, 60_000);
maintenanceTimer.unref?.();

const sseHeartbeatTimer = setInterval(() => {
  if (sseClients.size === 0) return;
  for (const res of sseClients) {
    try {
      res.write(": keepalive\n\n");
    } catch {
      sseClients.delete(res);
    }
  }
}, 25_000);
sseHeartbeatTimer.unref?.();

function getAdminAuthStatus(req: http.IncomingMessage): AdminAuthStatus {
  const envPass = (process.env.ADMIN_PASSCODE ?? "").trim();
  const cfg = db
    .prepare("SELECT passcode_hash, salt FROM admin_config WHERE id = 1")
    .get() as { passcode_hash: string; salt: string } | undefined;

  const authHeader = req.headers.authorization ?? "";
  let authenticated = false;
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    const sess = adminSessions.get(token);
    if (sess && sess.expiresAt > Date.now()) {
      authenticated = true;
    } else if (sess) {
      adminSessions.delete(token);
    }
  }

  return {
    configuredViaEnv: envPass.length > 0,
    claimed: Boolean(cfg),
    authenticated,
  };
}

function verifyAdminPasscode(passcode: string): boolean {
  const envPass = (process.env.ADMIN_PASSCODE ?? "").trim();
  if (envPass.length > 0) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPass);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const cfg = db
    .prepare("SELECT passcode_hash, salt FROM admin_config WHERE id = 1")
    .get() as { passcode_hash: string; salt: string } | undefined;
  if (!cfg) return false;
  const derived = crypto.scryptSync(passcode, cfg.salt, 64).toString("hex");
  const a = Buffer.from(derived, "hex");
  const b = Buffer.from(cfg.passcode_hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function requireAdmin(req: http.IncomingMessage, res: http.ServerResponse): boolean {
  const status = getAdminAuthStatus(req);
  if (!status.authenticated) {
    json(res, 401, {
      ok: false,
      reason: "Pro Desk admin authentication required.",
    });
    return false;
  }
  return true;
}

function broadcastSse(event: string, data: unknown) {
  if (sseClients.size === 0) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

// Coalesced per-market SSE tick publisher (prevents O(N^2) broadcast/refetch storms under 10k-user load)
const pendingTickTimers = new Map<string, ReturnType<typeof setTimeout>>();
const pendingTickMeta = new Map<
  string,
  {
    outcomeId: string;
    handle: string;
    confidencePct: number;
    city: string;
    state: string;
    tier: "guest" | "verified";
    revised: boolean;
    burstCount: number;
  }
>();

function scheduleMarketTickBroadcast(
  marketId: string,
  meta: {
    outcomeId: string;
    handle: string;
    confidencePct: number;
    city: string;
    state: string;
    tier: "guest" | "verified";
    revised: boolean;
  },
) {
  const prev = pendingTickMeta.get(marketId);
  pendingTickMeta.set(marketId, {
    ...meta,
    burstCount: (prev?.burstCount ?? 0) + 1,
  });
  if (pendingTickTimers.has(marketId)) return;
  const timer = setTimeout(() => {
    pendingTickTimers.delete(marketId);
    const latest = pendingTickMeta.get(marketId);
    pendingTickMeta.delete(marketId);
    if (!latest || sseClients.size === 0) return;
    const snap = computeSingleBaseMarket(marketId);
    broadcastSse("tick", {
      marketId,
      outcomeId: latest.outcomeId,
      handle: latest.handle,
      confidencePct: latest.confidencePct,
      city: latest.city,
      state: latest.state,
      tier: latest.tier,
      revised: latest.revised,
      burstCount: latest.burstCount,
      at: Date.now(),
      snapshot: snap
        ? {
            outcomes: snap.outcomes,
            totalRawVotes: snap.totalRawVotes,
            totalWeightedVotes: snap.totalWeightedVotes,
            verifiedPct: snap.verifiedPct,
            sybilsBlocked: snap.sybilsBlocked,
          }
        : null,
    });
  }, 200);
  pendingTickTimers.set(marketId, timer);
}

function json(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  });
  res.end(JSON.stringify(body));
}

async function readBody<T>(req: http.IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > 256_000) {
      throw new Error("Payload too large");
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? (JSON.parse(raw) as T) : ({} as T);
}

function parseBadges(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function sanitizeAgeBand(val?: string | null): AgeBand {
  if (val === "18-24" || val === "25-39" || val === "40-59" || val === "60+") return val;
  return "25-39";
}

function sanitizeLocale(val?: string | null): LocaleType {
  if (val === "urban" || val === "semi-urban" || val === "rural") return val;
  return "urban";
}

function sanitizeCategory(val?: string | null): CategoryId {
  if (
    val === "elections" ||
    val === "states" ||
    val === "cricket" ||
    val === "economy" ||
    val === "football" ||
    val === "shares" ||
    val === "academic" ||
    val === "world" ||
    val === "sponsored"
  ) {
    return val;
  }
  return "economy";
}

const stmtSelectUserByToken = db.prepare("SELECT * FROM users WHERE token = ?");
const stmtInsertGuestUser = db.prepare(
  `INSERT INTO users (token, handle, tier, city, state, age_band, locale_type, rep, accuracy_pct, avg_brier, badge, is_superforecaster, pow_solved, streak_days, badges, created_at)
   VALUES (?, ?, 'guest', ?, ?, '25-39', 'urban', 1000, 72.5, 0.18, 'Guest Observer (0.25x)', 0, 0, 1, ?, ?)`,
);
const stmtSelectUserBadges = db.prepare(
  "SELECT streak_days, last_vote_at, badges FROM users WHERE token = ?",
);
const stmtUpdateUserStreakBadges = db.prepare(
  "UPDATE users SET streak_days = ?, last_vote_at = ?, badges = ? WHERE token = ?",
);
const stmtUpdateUserBadgesOnly = db.prepare("UPDATE users SET badges = ? WHERE token = ?");
const stmtSelectWatchlist = db.prepare(
  "SELECT market_id FROM watchlist WHERE voter_token = ? ORDER BY created_at DESC",
);
const stmtCheckWatchlist = db.prepare(
  "SELECT 1 as ok FROM watchlist WHERE voter_token = ? AND market_id = ?",
);
const stmtInsertWatchlist = db.prepare(
  "INSERT OR IGNORE INTO watchlist (voter_token, market_id, created_at) VALUES (?, ?, ?)",
);
const stmtDeleteWatchlist = db.prepare(
  "DELETE FROM watchlist WHERE voter_token = ? AND market_id = ?",
);
const stmtMarketExists = db.prepare("SELECT 1 as ok FROM markets WHERE id = ?");
const stmtUserBallotsForEarly = db.prepare(
  `SELECT b.created_at, m.closes_at
   FROM ballots b
   JOIN markets m ON m.id = b.market_id
   WHERE b.voter_token = ?
   ORDER BY b.created_at ASC
   LIMIT 12`,
);
const stmtSocialWallByMarket = db.prepare(
  `SELECT id, market_id, city, tone, body, created_at
   FROM wall_posts
   WHERE market_id = ?
   ORDER BY created_at DESC
   LIMIT 60`,
);
const stmtSocialWallRecent = db.prepare(
  `SELECT id, market_id, city, tone, body, created_at
   FROM wall_posts
   ORDER BY created_at DESC
   LIMIT 60`,
);
const stmtSocialDebatesByMarket = db.prepare(
  `SELECT id, market_id, handle, body, created_at
   FROM debates
   WHERE market_id = ?
   ORDER BY created_at DESC
   LIMIT 60`,
);
const stmtSocialDebatesRecent = db.prepare(
  `SELECT id, market_id, handle, body, created_at
   FROM debates
   ORDER BY created_at DESC
   LIMIT 60`,
);

function getSocialPulse(marketId?: string | null, preferredScope: "market" | "community" = "market") {
  const safeMarketId =
    marketId && /^[a-zA-Z0-9_-]{1,80}$/.test(marketId) ? marketId : null;

  type WallRow = {
    id: number;
    market_id: string | null;
    city: string;
    tone: string;
    body: string;
    created_at: number;
  };
  type DebateRow = {
    id: number;
    market_id: string;
    handle: string;
    body: string;
    created_at: number;
  };

  const toItems = (walls: WallRow[], debates: DebateRow[]): RawSocialTextItem[] => [
    ...walls.map((w) => ({
      id: `wall-${w.id}`,
      source: "wall" as const,
      marketId: w.market_id,
      authorLabel: w.city ? `${w.city} Voice` : "Civic Wall",
      body: w.body,
      tone: (w.tone === "shift" || w.tone === "insight" || w.tone === "contrarian" ? w.tone : "open") as WallPost["tone"],
      createdAt: Number(w.created_at || 0),
    })),
    ...debates.map((d) => ({
      id: `debate-${d.id}`,
      source: "debate" as const,
      marketId: d.market_id,
      authorLabel: d.handle ? `@${d.handle}` : "Forecaster",
      body: d.body,
      createdAt: Number(d.created_at || 0),
    })),
  ];

  if (preferredScope === "market" && safeMarketId) {
    const marketWalls = stmtSocialWallByMarket.all(safeMarketId) as WallRow[];
    const marketDebates = stmtSocialDebatesByMarket.all(safeMarketId) as DebateRow[];
    const marketItems = toItems(marketWalls, marketDebates);
    if (marketItems.length >= 2) {
      return aggregateSocialPulse({
        items: marketItems,
        scope: "market",
        requestedMarketId: safeMarketId,
      });
    }
  }

  const allWalls = stmtSocialWallRecent.all() as WallRow[];
  const allDebates = stmtSocialDebatesRecent.all() as DebateRow[];
  return aggregateSocialPulse({
    items: toItems(allWalls, allDebates),
    scope: "community",
    requestedMarketId: safeMarketId,
  });
}

function getWatchlistIds(token?: string): string[] {
  if (!token || !/^[a-zA-Z0-9_-]{8,64}$/.test(token)) return [];
  const rows = stmtSelectWatchlist.all(token) as Array<{ market_id: string }>;
  return rows.map((r) => r.market_id);
}

function hasEarlyContribution(token: string): boolean {
  const rows = stmtUserBallotsForEarly.all(token) as Array<{
    created_at: number;
    closes_at: string;
  }>;
  for (const r of rows) {
    const closeMs = new Date(r.closes_at).getTime();
    if (Number.isFinite(closeMs) && closeMs - r.created_at >= 24 * 3600_000) {
      return true;
    }
  }
  return false;
}

function deriveRecognitionBadges(params: {
  token: string;
  storedBadges: string[];
  tier: "guest" | "verified";
  rep: number;
  accuracyPct: number;
  avgBrier: number;
  streakDays?: number;
  leaderboardRank?: number;
}): string[] {
  const set = new Set<string>();

  const isTopForecaster =
    params.accuracyPct >= 78 ||
    params.rep >= 1080 ||
    (params.tier === "verified" && params.avgBrier <= 0.16) ||
    (typeof params.leaderboardRank === "number" && params.leaderboardRank <= 3);

  const isEarlyBird =
    params.storedBadges.includes("Early Bird") ||
    params.storedBadges.includes("Early Forecaster") ||
    hasEarlyContribution(params.token);

  if (isTopForecaster) set.add("Top Forecaster");
  if (isEarlyBird) set.add("Early Bird");

  for (const raw of params.storedBadges) {
    if (raw === "Early Forecaster") continue;
    if (raw === "New Forecaster" && (isTopForecaster || isEarlyBird)) continue;
    set.add(raw);
  }

  if ((params.streakDays ?? 1) >= 3) set.add("3-Day Streak");
  if ((params.streakDays ?? 1) >= 7) set.add("7-Day Oracle");

  return Array.from(set).slice(0, 6);
}

// Passive background WAL checkpoint every 15s (keeps WAL bounded without stalling active vote bursts)
setInterval(() => {
  try {
    db.exec("PRAGMA wal_checkpoint(PASSIVE)");
  } catch {
    // Ignore transient contention
  }
}, 15_000).unref();

const stmtUserIntegrityBallots = db.prepare(
  `SELECT b.market_id, b.outcome_id, b.confidence_pct, b.revision_count, b.settled_brier, b.created_at,
          m.closes_at, m.status, m.winning_outcome_id
   FROM ballots b
   JOIN markets m ON m.id = b.market_id
   WHERE b.voter_token = ?`,
);
const stmtMarketLeadingOutcome = db.prepare(
  `SELECT outcome_id, SUM(weight) AS total_w
   FROM ballots
   WHERE market_id = ?
   GROUP BY outcome_id
   ORDER BY total_w DESC
   LIMIT 1`,
);

function computeUserCivicIntegrity(params: {
  token: string;
  tier: "guest" | "verified";
  createdAt: number;
  streakDays: number;
  accuracyPct: number;
  avgBrier: number;
  rep: number;
  webauthnVerified?: boolean;
  hardwareKeyBound?: boolean;
}): CivicIntegrityMetrics {
  const rows = stmtUserIntegrityBallots.all(params.token) as Array<{
    market_id: string;
    outcome_id: string;
    confidence_pct: number;
    revision_count: number;
    settled_brier: number | null;
    created_at: number;
    closes_at: string;
    status: string;
    winning_outcome_id: string | null;
  }>;

  let totalRevisions = 0;
  let settledCalls = 0;
  let earlyCallsCount = 0;
  let earlyConsensusAlignedCount = 0;
  let confidenceSum = 0;

  for (const r of rows) {
    totalRevisions += Number(r.revision_count ?? 0);
    confidenceSum += Number(r.confidence_pct ?? 72);
    if (r.settled_brier !== null) settledCalls += 1;

    const closeMs = Date.parse(r.closes_at);
    const isEarly = Number.isFinite(closeMs) && closeMs - r.created_at >= 24 * 3600_000;
    if (isEarly) {
      earlyCallsCount += 1;
      if (r.status === "settled" && r.winning_outcome_id) {
        if (r.outcome_id === r.winning_outcome_id) earlyConsensusAlignedCount += 1;
      } else {
        const leader = stmtMarketLeadingOutcome.get(r.market_id) as
          | { outcome_id: string }
          | undefined;
        if (leader && leader.outcome_id === r.outcome_id) {
          earlyConsensusAlignedCount += 1;
        }
      }
    }
  }

  const totalCalls = rows.length;
  const avgConfidencePct = totalCalls > 0 ? confidenceSum / totalCalls : 72;
  const accountAgeDays = Math.max(0, (Date.now() - Number(params.createdAt || Date.now())) / 86_400_000);

  return computeCivicIntegrity({
    tier: params.tier,
    accountAgeDays,
    streakDays: params.streakDays,
    accuracyPct: params.accuracyPct,
    avgBrier: params.avgBrier,
    totalCalls,
    settledCalls,
    totalRevisions,
    earlyCallsCount,
    earlyConsensusAlignedCount,
    avgConfidencePct,
    rep: params.rep,
    webauthnVerified: params.webauthnVerified,
    hardwareKeyBound: params.hardwareKeyBound,
  });
}

const stmtCountUserWebAuthnCreds = db.prepare(
  "SELECT COUNT(*) AS cnt FROM webauthn_credentials WHERE voter_token = ?",
);
const stmtSelectWebAuthnCredsByToken = db.prepare(
  "SELECT credential_id, transports, device_label, created_at, last_used_at FROM webauthn_credentials WHERE voter_token = ? ORDER BY created_at DESC",
);
const stmtSelectWebAuthnCredById = db.prepare(
  "SELECT credential_id, voter_token, public_key_spki, public_key_alg, sign_count FROM webauthn_credentials WHERE credential_id = ? AND voter_token = ?",
);
const stmtInsertWebAuthnCred = db.prepare(
  `INSERT OR REPLACE INTO webauthn_credentials (credential_id, voter_token, public_key_spki, public_key_alg, sign_count, transports, device_label, created_at, last_used_at)
   VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)`,
);
const stmtUpdateWebAuthnSignCount = db.prepare(
  "UPDATE webauthn_credentials SET sign_count = ?, last_used_at = ? WHERE credential_id = ?",
);
const stmtDeleteWebAuthnCredsByToken = db.prepare(
  "DELETE FROM webauthn_credentials WHERE voter_token = ?",
);

function getOrCreateUser(token: string, city?: string): UserProfile {
  const cleanToken = /^[a-zA-Z0-9_-]{8,64}$/.test(token) ? token : "guest-default-01";
  const row = stmtSelectUserByToken.get(cleanToken) as
    | {
        token: string;
        handle: string;
        tier: "guest" | "verified";
        phone_masked: string | null;
        city: string;
        state: string;
        age_band?: string;
        locale_type?: string;
        rep: number;
        accuracy_pct: number;
        avg_brier?: number;
        badge: string;
        pow_solved: number;
        streak_days?: number;
        badges?: string;
        created_at?: number;
        webauthn_verified?: number;
        hardware_key_hash?: string | null;
      }
    | undefined;

  if (row) {
    const avgBrier = row.avg_brier ?? 0.18;
    const streakDays = row.streak_days ?? 1;
    const credRow = stmtCountUserWebAuthnCreds.get(row.token) as { cnt?: number } | undefined;
    const webauthnCredentialCount = Number(credRow?.cnt ?? 0);
    const webauthnVerified = Boolean(row.webauthn_verified) && webauthnCredentialCount > 0;
    const hardwareKeyBound = Boolean(row.hardware_key_hash);
    const civicIntegrity = computeUserCivicIntegrity({
      token: row.token,
      tier: row.tier,
      createdAt: row.created_at ?? Date.now(),
      streakDays,
      accuracyPct: row.accuracy_pct,
      avgBrier,
      rep: row.rep,
      webauthnVerified,
      hardwareKeyBound,
    });
    return {
      token: row.token,
      handle: row.handle,
      tier: row.tier,
      phoneMasked: row.phone_masked ?? undefined,
      city: row.city,
      state: row.state,
      ageBand: sanitizeAgeBand(row.age_band),
      localeType: sanitizeLocale(row.locale_type),
      rep: row.rep,
      accuracyPct: row.accuracy_pct,
      avgBrier,
      badge: row.badge,
      powSolved: row.pow_solved,
      streakDays,
      badges: deriveRecognitionBadges({
        token: row.token,
        storedBadges: parseBadges(row.badges),
        tier: row.tier,
        rep: row.rep,
        accuracyPct: row.accuracy_pct,
        avgBrier,
        streakDays,
      }),
      civicIntegrity,
      webauthnVerified,
      webauthnCredentialCount,
      hardwareKeyBound,
    };
  }

  const shortId = cleanToken.slice(-4).toUpperCase();
  const safeCity = city && city.trim().length > 1 ? city.trim().slice(0, 32) : "Lucknow";
  const safeState = resolveStateForCity(safeCity);
  const handle = `Desk_${shortId}`;
  const defaultBadges = JSON.stringify(["New Forecaster"]);
  const createdAt = Date.now();
  stmtInsertGuestUser.run(cleanToken, handle, safeCity, safeState, defaultBadges, createdAt);

  return {
    token: cleanToken,
    handle,
    tier: "guest",
    city: safeCity,
    state: safeState,
    ageBand: "25-39",
    localeType: "urban",
    rep: 1000,
    accuracyPct: 72.5,
    avgBrier: 0.18,
    badge: "Guest Observer (0.25x)",
    powSolved: 0,
    streakDays: 1,
    badges: ["New Forecaster"],
    civicIntegrity: computeCivicIntegrity({
      tier: "guest",
      accountAgeDays: 0,
      streakDays: 1,
      accuracyPct: 72.5,
      avgBrier: 0.18,
      totalCalls: 0,
      settledCalls: 0,
      totalRevisions: 0,
      earlyCallsCount: 0,
      earlyConsensusAlignedCount: 0,
      avgConfidencePct: 72,
      rep: 1000,
      webauthnVerified: false,
      hardwareKeyBound: false,
    }),
    webauthnVerified: false,
    webauthnCredentialCount: 0,
    hardwareKeyBound: false,
  };
}

function marketImageFor(id: string, category: CategoryId): string {
  if (id === "up-election-2027" || category === "elections" || category === "states") {
    return "/images/battle-up-election.jpg";
  }
  if (category === "cricket" || category === "football") return "/images/battle-cricket-ipl.jpg";
  if (id === "btc-120k-macro") return "/images/battle-bitcoin.jpg";
  if (id === "nifty-26k-milestone") return "/images/battle-nifty.jpg";
  if (category === "economy" || category === "world") return "/images/battle-rbi-macro.jpg";
  return "/images/battle-tech-pulse.jpg";
}

// High-throughput in-memory read caches (eliminates O(N^2) table scans under 10k concurrent users)
type CachedEntry<T> = { value: T; expiresAt: number };
let baseMarketsCache: CachedEntry<MarketSummary[]> | null = null;
let leaderboardCache: CachedEntry<LeaderboardEntry[]> | null = null;
const singleMarketBaseCache = new Map<string, CachedEntry<MarketSummary>>();
const detailBaseCache = new Map<string, CachedEntry<MarketDetailResponse>>();

type MarketMetaCacheEntry = {
  status: string;
  blackout_active: number;
  category: string;
  closes_at: string;
  outcomes: Set<string>;
  expiresAt: number;
};
const marketMetaCache = new Map<string, MarketMetaCacheEntry>();

function invalidateMarketCache(marketId?: string) {
  baseMarketsCache = null;
  if (!marketId) {
    singleMarketBaseCache.clear();
    detailBaseCache.clear();
    marketMetaCache.clear();
    leaderboardCache = null;
    return;
  }
  singleMarketBaseCache.delete(marketId);
  marketMetaCache.delete(marketId);
  for (const key of detailBaseCache.keys()) {
    if (key.startsWith(`${marketId}:`)) {
      detailBaseCache.delete(key);
    }
  }
}

// Soft burst-coalescing invalidation for high-frequency POST /api/cast writes:
// Clamps TTL to <= 350ms instead of nuking cache on every single vote, preventing cache thrashing under 10k-user storms.
function softInvalidateMarketCache(marketId: string) {
  const cap = Date.now() + 350;
  if (baseMarketsCache && baseMarketsCache.expiresAt > cap) {
    baseMarketsCache.expiresAt = cap;
  }
  const single = singleMarketBaseCache.get(marketId);
  if (single && single.expiresAt > cap) {
    single.expiresAt = cap;
  }
  for (const [key, entry] of detailBaseCache) {
    if (key.startsWith(`${marketId}:`) && entry.expiresAt > cap) {
      entry.expiresAt = cap;
    }
  }
}

function getMarketMetaFast(marketId: string): MarketMetaCacheEntry | null {
  const now = Date.now();
  const cached = marketMetaCache.get(marketId);
  if (cached && cached.expiresAt > now) return cached;
  const row = stmtGetMarketCast.get(marketId) as
    | { status: string; blackout_active: number; category: string; closes_at: string }
    | undefined;
  if (!row) return null;
  const oRows = stmtGetOutcomeIds.all(marketId) as Array<{ id: string }>;
  const entry: MarketMetaCacheEntry = {
    ...row,
    outcomes: new Set(oRows.map((o) => o.id)),
    expiresAt: now + 5_000,
  };
  marketMetaCache.set(marketId, entry);
  return entry;
}

// Precompiled hot-path SQLite statements (zero per-request SQL compilation overhead)
const stmtGetMarketCast = db.prepare(
  "SELECT status, blackout_active, category, closes_at FROM markets WHERE id = ?",
);
const stmtGetOutcomeIds = db.prepare("SELECT id FROM outcomes WHERE market_id = ?");
const stmtGetExistingBallot = db.prepare(
  "SELECT id, outcome_id FROM ballots WHERE market_id = ? AND voter_token = ?",
);
const stmtUpdateBallot = db.prepare(
  `UPDATE ballots
   SET outcome_id = ?, weight = ?, confidence_pct = ?, stake_rep = 0, is_superforecaster = ?,
       city = ?, state = ?, age_band = ?, locale_type = ?, updated_at = ?,
       ip_hash = COALESCE(?, ip_hash), subnet_hash = COALESCE(?, subnet_hash),
       device_hash = COALESCE(?, device_hash),
       revision_count = revision_count + CASE WHEN outcome_id != ? THEN 1 ELSE 0 END,
       integrity_flag = ?,
       hardware_key_hash = COALESCE(?, hardware_key_hash),
       hardware_id_hash = COALESCE(?, hardware_id_hash),
       hardware_integrity_hash = COALESCE(?, hardware_integrity_hash),
       hardware_rotation_epoch = COALESCE(?, hardware_rotation_epoch),
       webauthn_verified = MAX(webauthn_verified, ?)
   WHERE id = ?`,
);
const stmtInsertBallot = db.prepare(
  `INSERT INTO ballots (market_id, outcome_id, voter_token, trust_tier, weight, confidence_pct, stake_rep, is_superforecaster, city, state, age_band, locale_type, created_at, updated_at, ip_hash, subnet_hash, device_hash, revision_count, integrity_flag, hardware_key_hash, hardware_id_hash, hardware_integrity_hash, hardware_rotation_epoch, webauthn_verified)
   VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`,
);
const stmtSelectUserIdentityHashes = db.prepare(
  "SELECT phone_hash, neon_user_id FROM users WHERE token = ?",
);
const stmtFindSameIdentityBallot = db.prepare(
  `SELECT b.id, b.outcome_id
   FROM ballots b
   JOIN users u ON u.token = b.voter_token
   WHERE b.market_id = ? AND b.voter_token != ?
     AND (
       (? IS NOT NULL AND u.phone_hash = ?)
       OR (? IS NOT NULL AND u.neon_user_id = ?)
     )
   LIMIT 1`,
);
const stmtCountSameDeviceOtherVoters = db.prepare(
  `SELECT COUNT(DISTINCT voter_token) AS cnt
   FROM ballots
   WHERE market_id = ? AND device_hash = ? AND voter_token != ?`,
);
const stmtCountSameHardwareOtherVoters = db.prepare(
  `SELECT COUNT(DISTINCT voter_token) AS cnt
   FROM ballots
   WHERE market_id = ? AND voter_token != ?
     AND (
       (? IS NOT NULL AND hardware_key_hash = ?)
       OR (? IS NOT NULL AND hardware_id_hash = ?)
     )`,
);
const stmtCountSameIpOtherVoters = db.prepare(
  `SELECT
     SUM(CASE WHEN trust_tier = 'verified' THEN 1 ELSE 0 END) AS verified_cnt,
     SUM(CASE WHEN trust_tier != 'verified' THEN 1 ELSE 0 END) AS guest_cnt,
     SUM(CASE WHEN hardware_key_hash IS NOT NULL THEN 1 ELSE 0 END) AS hw_signed_cnt
   FROM ballots
   WHERE market_id = ? AND ip_hash = ? AND voter_token != ?`,
);
const stmtCountSubnetRecentGuests = db.prepare(
  `SELECT COUNT(*) AS cnt
   FROM ballots
   WHERE market_id = ? AND subnet_hash = ? AND trust_tier != 'verified' AND created_at >= ?`,
);
const stmtBindUserHardwareKey = db.prepare(
  "UPDATE users SET hardware_key_hash = COALESCE(hardware_key_hash, ?) WHERE token = ?",
);
const stmtCountIpRecentBallotsGlobal = db.prepare(
  `SELECT COUNT(*) AS cnt
   FROM ballots
   WHERE ip_hash = ? AND created_at >= ?`,
);
const stmtUpdateUserAfterCast = db.prepare(
  "UPDATE users SET pow_solved = pow_solved + 1, city = ?, state = ? WHERE token = ?",
);
const stmtGetMyBallots = db.prepare(
  `SELECT market_id, outcome_id, confidence_pct, settled_payout, settled_brier
   FROM ballots WHERE voter_token = ?`,
);
const stmtGetMySingleBallot = db.prepare(
  `SELECT outcome_id, confidence_pct, settled_payout, settled_brier
   FROM ballots WHERE voter_token = ? AND market_id = ?`,
);
const stmtAggAllBallots = db.prepare(
  `SELECT market_id, outcome_id, age_band, locale_type,
          COUNT(*) AS raw_cnt,
          SUM(weight) AS raw_weight_sum,
          SUM(weight * (0.75 + MIN(99, MAX(50, confidence_pct)) / 200.0)) AS crowd_w_sum,
          SUM(CASE WHEN is_superforecaster = 1 THEN 1 ELSE 0 END) AS super_cnt,
          SUM(CASE WHEN is_superforecaster = 1 THEN (0.75 + MIN(99, MAX(50, confidence_pct)) / 200.0) ELSE 0 END) AS super_w_sum,
          SUM(CASE WHEN trust_tier = 'verified' THEN 1 ELSE 0 END) AS verified_cnt
   FROM ballots
   GROUP BY market_id, outcome_id, age_band, locale_type`,
);
const stmtAggMarketBallots = db.prepare(
  `SELECT market_id, outcome_id, age_band, locale_type,
          COUNT(*) AS raw_cnt,
          SUM(weight) AS raw_weight_sum,
          SUM(weight * (0.75 + MIN(99, MAX(50, confidence_pct)) / 200.0)) AS crowd_w_sum,
          SUM(CASE WHEN is_superforecaster = 1 THEN 1 ELSE 0 END) AS super_cnt,
          SUM(CASE WHEN is_superforecaster = 1 THEN (0.75 + MIN(99, MAX(50, confidence_pct)) / 200.0) ELSE 0 END) AS super_w_sum,
          SUM(CASE WHEN trust_tier = 'verified' THEN 1 ELSE 0 END) AS verified_cnt
   FROM ballots
   WHERE market_id = ?
   GROUP BY outcome_id, age_band, locale_type`,
);
const stmtAggMarketCities = db.prepare(
  `SELECT city, outcome_id, COUNT(*) AS cnt, SUM(weight) AS sum_w,
          SUM(CASE WHEN trust_tier = 'verified' THEN 1 ELSE 0 END) AS verified_cnt
   FROM ballots
   WHERE market_id = ?
   GROUP BY city, outcome_id`,
);
const stmtMarketRecentChartBallots = db.prepare(
  `SELECT outcome_id, weight, confidence_pct, is_superforecaster, age_band, locale_type, created_at
   FROM ballots
   WHERE market_id = ?
   ORDER BY created_at DESC
   LIMIT 1200`,
);
const stmtMarketRecentCount = db.prepare(
  "SELECT COUNT(*) AS cnt FROM ballots WHERE market_id = ? AND created_at >= ?",
);
const stmtMarketHourlyVolume = db.prepare(
  `SELECT CAST((created_at - ?) / 3600000 AS INTEGER) AS hr_bucket, COUNT(*) AS cnt
   FROM ballots
   WHERE market_id = ? AND created_at >= ? AND created_at <= ?
   GROUP BY hr_bucket`,
);
const stmtMarketRecentVoters = db.prepare(
  `SELECT b.id, b.outcome_id, b.trust_tier, b.confidence_pct, b.city, b.state, b.created_at,
          COALESCE(u.handle, 'Voter_' || UPPER(SUBSTR(b.voter_token, -4))) AS handle
   FROM ballots b
   LEFT JOIN users u ON u.token = b.voter_token
   WHERE b.market_id = ?
   ORDER BY b.created_at DESC
   LIMIT 18`,
);

type DbMarketRow = {
  id: string;
  category: CategoryId;
  question: string;
  question_hi: string | null;
  blurb: string;
  blurb_hi: string | null;
  closes_at: string;
  status: "open" | "settled";
  winning_outcome_id: string | null;
  settled_at: number | null;
  settlement_note: string | null;
  sponsored: number;
  sponsor: string | null;
  stake: number;
  league: string;
  is_hot_battle: number;
  resolution_oracle: string;
  resolution_rule: string;
  sybils_blocked: number;
  blackout_active?: number;
};

type DbOutcomeRow = {
  market_id: string;
  id: string;
  label: string;
  label_hi: string | null;
  party: string | null;
  role: string | null;
  avatar_id: string | null;
  color: string;
};

type DbBallotAggRow = {
  market_id?: string;
  outcome_id: string;
  age_band: string;
  locale_type: string;
  raw_cnt: number;
  raw_weight_sum: number;
  crowd_w_sum: number;
  super_cnt: number;
  super_w_sum: number;
  verified_cnt: number;
};

function buildMarketSummaryFromAggs(
  m: DbMarketRow,
  mOutcomes: DbOutcomeRow[],
  aggRows: DbBallotAggRow[],
): { summary: MarketSummary; demographics: DemographicSplit } {
  const hoursLeft = (Date.parse(m.closes_at) - Date.now()) / 3600_000;
  const blackoutActive =
    m.status === "open" &&
    (m.blackout_active === 1 || (m.category === "elections" && hoursLeft > 0 && hoursLeft <= 48));

  const localeCounts: Record<LocaleType, number> = { urban: 0, "semi-urban": 0, rural: 0 };
  const ageCounts: Record<AgeBand, number> = { "18-24": 0, "25-39": 0, "40-59": 0, "60+": 0 };

  let totalRaw = 0;
  let totalVerified = 0;
  let totalWeighted = 0;

  for (const r of aggRows) {
    const cnt = Number(r.raw_cnt || 0);
    totalRaw += cnt;
    totalVerified += Number(r.verified_cnt || 0);
    totalWeighted += Number(r.raw_weight_sum || 0);
    const loc = sanitizeLocale(r.locale_type);
    const age = sanitizeAgeBand(r.age_band);
    localeCounts[loc] += cnt;
    ageCounts[age] += cnt;
  }

  const totalN = Math.max(1, totalRaw);
  const crowdAcc: Record<string, number> = {};
  const superAcc: Record<string, number> = {};
  const balancedAcc: Record<string, number> = {};
  const perOutcome = new Map<string, { raw: number; weighted: number; superCnt: number }>();

  for (const o of mOutcomes) {
    crowdAcc[o.id] = 0;
    superAcc[o.id] = 0;
    balancedAcc[o.id] = 0;
  }

  let crowdTot = 0;
  let superTot = 0;
  let balancedTot = 0;

  for (const r of aggRows) {
    const loc = sanitizeLocale(r.locale_type);
    const age = sanitizeAgeBand(r.age_band);
    const crowdW = Number(r.crowd_w_sum || 0);
    const superW = Number(r.super_w_sum || 0);

    crowdAcc[r.outcome_id] = (crowdAcc[r.outcome_id] ?? 0) + crowdW;
    crowdTot += crowdW;

    if (superW > 0) {
      superAcc[r.outcome_id] = (superAcc[r.outcome_id] ?? 0) + superW;
      superTot += superW;
    }

    const sampleLocShare = Math.max(0.05, localeCounts[loc] / totalN);
    const sampleAgeShare = Math.max(0.05, ageCounts[age] / totalN);
    const rake = Math.max(
      0.35,
      Math.min(
        3.0,
        Math.sqrt(
          (INDIA_LOCALE_TARGETS[loc] / sampleLocShare) * (INDIA_AGE_TARGETS[age] / sampleAgeShare),
        ),
      ),
    );
    const balW = crowdW * rake;
    balancedAcc[r.outcome_id] = (balancedAcc[r.outcome_id] ?? 0) + balW;
    balancedTot += balW;

    const acc = perOutcome.get(r.outcome_id) ?? { raw: 0, weighted: 0, superCnt: 0 };
    acc.raw += Number(r.raw_cnt || 0);
    acc.weighted += Number(r.raw_weight_sum || 0);
    acc.superCnt += Number(r.super_cnt || 0);
    perOutcome.set(r.outcome_id, acc);
  }

  const outcomes: Outcome[] = mOutcomes.map((o) => {
    const acc = perOutcome.get(o.id) ?? { raw: 0, weighted: 0, superCnt: 0 };
    const cPct = crowdTot > 0 ? Math.round(((crowdAcc[o.id] ?? 0) / crowdTot) * 1000) / 10 : 0;
    const sPct = superTot > 0 ? Math.round(((superAcc[o.id] ?? 0) / superTot) * 1000) / 10 : cPct;
    const bPct =
      balancedTot > 0 ? Math.round(((balancedAcc[o.id] ?? 0) / balancedTot) * 1000) / 10 : cPct;
    return {
      id: o.id,
      label: o.label,
      labelHi: o.label_hi ?? undefined,
      party: o.party ?? undefined,
      role: o.role ?? undefined,
      avatarId: o.avatar_id ?? undefined,
      color: o.color,
      rawVotes: blackoutActive ? 0 : acc.raw,
      weightedVotes: blackoutActive ? 0 : Math.round(acc.weighted * 10) / 10,
      superforecasterVotes: blackoutActive ? 0 : acc.superCnt,
      pct: blackoutActive ? 0 : cPct,
      superPct: blackoutActive ? 0 : sPct,
      balancedPct: blackoutActive ? 0 : bPct,
    };
  });

  const demographics: DemographicSplit = {
    locale: {
      urban: Math.round((localeCounts.urban / totalN) * 100),
      "semi-urban": Math.round((localeCounts["semi-urban"] / totalN) * 100),
      rural: Math.round((localeCounts.rural / totalN) * 100),
    },
    ageBand: {
      "18-24": Math.round((ageCounts["18-24"] / totalN) * 100),
      "25-39": Math.round((ageCounts["25-39"] / totalN) * 100),
      "40-59": Math.round((ageCounts["40-59"] / totalN) * 100),
      "60+": Math.round((ageCounts["60+"] / totalN) * 100),
    },
  };

  const summary: MarketSummary = {
    id: m.id,
    category: m.category,
    question: m.question,
    questionHi: m.question_hi ?? undefined,
    blurb: m.blurb,
    blurbHi: m.blurb_hi ?? undefined,
    imageUrl: marketImageFor(m.id, m.category),
    closesAt: m.closes_at,
    status: m.status,
    winningOutcomeId: m.winning_outcome_id,
    settledAt: m.settled_at,
    settlementNote: m.settlement_note,
    blackoutActive,
    blackoutMasked: blackoutActive,
    sponsored: m.sponsored === 1,
    sponsor: m.sponsor,
    stake: m.stake,
    league: m.league,
    isHotBattle: m.is_hot_battle === 1,
    resolutionOracle: m.resolution_oracle,
    resolutionRule: m.resolution_rule,
    outcomes,
    totalWeightedVotes: blackoutActive ? 0 : Math.round(totalWeighted * 10) / 10,
    totalRawVotes: blackoutActive ? 0 : totalRaw,
    verifiedPct: totalRaw > 0 ? Math.round((totalVerified / totalRaw) * 1000) / 10 : 100,
    sybilsBlocked: m.sybils_blocked,
    myOutcomeId: null,
    myConfidencePct: null,
    mySkillDelta: null,
    mySettledBrier: null,
  };

  return { summary, demographics };
}

function getBaseMarketsCached(): MarketSummary[] {
  const now = Date.now();
  if (baseMarketsCache && baseMarketsCache.expiresAt > now) {
    return baseMarketsCache.value;
  }

  const marketRows = db
    .prepare(
      "SELECT * FROM markets ORDER BY CASE WHEN status = 'open' THEN 0 ELSE 1 END, sort_order ASC, id ASC",
    )
    .all() as DbMarketRow[];

  const outcomeRows = db
    .prepare(
      "SELECT market_id, id, label, label_hi, party, role, avatar_id, color FROM outcomes ORDER BY sort_order ASC",
    )
    .all() as DbOutcomeRow[];

  // SQL GROUP BY aggregation: returns ~250 rows total even with 1,000,000+ ballots!
  const allAggs = stmtAggAllBallots.all() as DbBallotAggRow[];

  const outcomesByMarket = new Map<string, DbOutcomeRow[]>();
  for (const o of outcomeRows) {
    const list = outcomesByMarket.get(o.market_id) ?? [];
    list.push(o);
    outcomesByMarket.set(o.market_id, list);
  }

  const aggsByMarket = new Map<string, DbBallotAggRow[]>();
  for (const a of allAggs) {
    const mid = a.market_id ?? "";
    const list = aggsByMarket.get(mid) ?? [];
    list.push(a);
    aggsByMarket.set(mid, list);
  }

  const computed = marketRows.map((m) => {
    const { summary } = buildMarketSummaryFromAggs(
      m,
      outcomesByMarket.get(m.id) ?? [],
      aggsByMarket.get(m.id) ?? [],
    );
    return summary;
  });

  baseMarketsCache = { value: computed, expiresAt: now + 2_000 };
  for (const item of computed) {
    singleMarketBaseCache.set(item.id, { value: item, expiresAt: now + 2_000 });
  }
  return computed;
}

function computeSingleBaseMarket(marketId: string): MarketSummary | null {
  const now = Date.now();
  const cached = singleMarketBaseCache.get(marketId);
  if (cached && cached.expiresAt > now) return cached.value;

  const m = db.prepare("SELECT * FROM markets WHERE id = ?").get(marketId) as DbMarketRow | undefined;
  if (!m) return null;

  const mOutcomes = db
    .prepare(
      "SELECT market_id, id, label, label_hi, party, role, avatar_id, color FROM outcomes WHERE market_id = ? ORDER BY sort_order ASC",
    )
    .all(marketId) as DbOutcomeRow[];

  const mAggs = stmtAggMarketBallots.all(marketId) as DbBallotAggRow[];
  const { summary } = buildMarketSummaryFromAggs(m, mOutcomes, mAggs);
  singleMarketBaseCache.set(marketId, { value: summary, expiresAt: now + 2_000 });
  return summary;
}

function computeMarkets(voterToken?: string): MarketSummary[] {
  const base = getBaseMarketsCached();
  if (!voterToken) return base;

  // O(1) indexed per-voter ballot lookup via idx_ballots_voter_market
  const myRows = stmtGetMyBallots.all(voterToken) as Array<{
    market_id: string;
    outcome_id: string;
    confidence_pct: number;
    settled_payout: number | null;
    settled_brier: number | null;
  }>;

  if (myRows.length === 0) return base;
  const byMarket = new Map(myRows.map((r) => [r.market_id, r]));

  return base.map((m) => {
    const mine = byMarket.get(m.id);
    if (!mine) return m;
    return {
      ...m,
      myOutcomeId: mine.outcome_id,
      myConfidencePct: Number(mine.confidence_pct || 70),
      mySkillDelta: mine.settled_payout ?? null,
      mySettledBrier: mine.settled_brier ?? null,
    };
  });
}

function getMarketDetail(
  marketId: string,
  voterToken?: string,
  timeframe: ChartTimeframe = "ALL",
): MarketDetailResponse | null {
  const now = Date.now();
  const cacheKey = `${marketId}:${timeframe}`;
  let baseDetail = detailBaseCache.get(cacheKey);

  if (!baseDetail || baseDetail.expiresAt <= now) {
    const m = db.prepare("SELECT * FROM markets WHERE id = ?").get(marketId) as DbMarketRow | undefined;
    if (!m) return null;

    const mOutcomes = db
      .prepare(
        "SELECT market_id, id, label, label_hi, party, role, avatar_id, color FROM outcomes WHERE market_id = ? ORDER BY sort_order ASC",
      )
      .all(marketId) as DbOutcomeRow[];

    // 1. Exact O(1)-row SQL aggregation for consensus & demographics
    const mAggs = stmtAggMarketBallots.all(marketId) as DbBallotAggRow[];
    const { summary: market, demographics } = buildMarketSummaryFromAggs(m, mOutcomes, mAggs);
    singleMarketBaseCache.set(marketId, { value: market, expiresAt: now + 2_000 });

    // 2. Bounded recent ballot sample (<= 1200 rows via idx_ballots_market_created) for chart & anomaly detection
    const recentRowsDesc = stmtMarketRecentChartBallots.all(marketId) as Array<{
      outcome_id: string;
      weight: number;
      confidence_pct: number;
      is_superforecaster: number;
      age_band: string;
      locale_type: string;
      created_at: number;
    }>;
    recentRowsDesc.reverse();

    const rawRecords: RawBallotRecord[] = recentRowsDesc.map((b) => ({
      outcomeId: b.outcome_id,
      weight: Number(b.weight || 0.25),
      confidencePct: Number(b.confidence_pct || 70),
      isSuperforecaster: b.is_superforecaster === 1,
      ageBand: sanitizeAgeBand(b.age_band),
      localeType: sanitizeLocale(b.locale_type),
      createdAt: b.created_at,
    }));

    const chart = market.blackoutMasked
      ? []
      : buildTimeSeriesChart({
          ballots: rawRecords,
          outcomeIds: market.outcomes.map((o) => o.id),
          timeframe,
          marketId,
        });

    const brigadeAlert = detectBrigadeAnomaly(recentRowsDesc.map((b) => b.created_at));

    // 3. SQL GROUP BY city aggregation (~40 rows even at 1M ballots)
    const cityMap = new Map<
      string,
      { state: string; total: number; verified: number; weights: Record<string, number>; sumW: number }
    >();
    if (!market.blackoutMasked) {
      const cityRows = stmtAggMarketCities.all(marketId) as Array<{
        city: string;
        outcome_id: string;
        cnt: number;
        sum_w: number;
        verified_cnt: number;
      }>;
      for (const row of cityRows) {
        const cur = cityMap.get(row.city) ?? {
          state: resolveStateForCity(row.city),
          total: 0,
          verified: 0,
          weights: {},
          sumW: 0,
        };
        cur.total += Number(row.cnt || 0);
        cur.verified += Number(row.verified_cnt || 0);
        cur.weights[row.outcome_id] = (cur.weights[row.outcome_id] ?? 0) + Number(row.sum_w || 0);
        cur.sumW += Number(row.sum_w || 0);
        cityMap.set(row.city, cur);
      }
    }

    const globalLeader = [...market.outcomes].sort((a, b) => b.pct - a.pct)[0];
    const cities: CityBreakdown[] = [...cityMap.entries()]
      .map(([city, c]) => {
        const shares: Record<string, number> = {};
        let domId = market.outcomes[0]?.id ?? "";
        let domPct = -1;
        for (const o of market.outcomes) {
          const pct = c.sumW > 0 ? Math.round(((c.weights[o.id] ?? 0) / c.sumW) * 1000) / 10 : 0;
          shares[o.id] = pct;
          if (pct > domPct) {
            domPct = pct;
            domId = o.id;
          }
        }
        const globalLeaderCityPct = globalLeader ? (shares[globalLeader.id] ?? 0) : 0;
        const divergencePct = globalLeader
          ? Math.round((globalLeaderCityPct - globalLeader.pct) * 10) / 10
          : 0;
        return {
          city,
          state: c.state,
          totalVotes: c.total,
          verifiedSharePct: c.total > 0 ? Math.round((c.verified / c.total) * 100) : 100,
          dominantOutcomeId: domId,
          divergencePct,
          shares,
        };
      })
      .sort((a, b) => b.totalVotes - a.totalVotes);

    // 4. SQL-aggregated 12h volume histogram & 10-minute velocity
    const volume24h = new Array<number>(12).fill(0);
    const window12hStart = now - 12 * 3600_000;
    const tenMinsAgo = now - 600_000;
    const recentRow = stmtMarketRecentCount.get(marketId, tenMinsAgo) as { cnt: number } | undefined;
    const recentCount = Number(recentRow?.cnt || 0);
    let hourlyRows = stmtMarketHourlyVolume.all(window12hStart, marketId, window12hStart, now) as Array<{
      hr_bucket: number;
      cnt: number;
    }>;
    if (hourlyRows.length === 0 && recentRowsDesc.length > 0) {
      const latestBallotTs = recentRowsDesc[recentRowsDesc.length - 1].created_at;
      const activeStart = latestBallotTs - 12 * 3600_000;
      hourlyRows = stmtMarketHourlyVolume.all(activeStart, marketId, activeStart, latestBallotTs) as Array<{
        hr_bucket: number;
        cnt: number;
      }>;
    }
    for (const hr of hourlyRows) {
      const idx = Math.max(0, Math.min(11, Number(hr.hr_bucket)));
      volume24h[idx] += Number(hr.cnt || 0);
    }
    const velocityPerMin = Math.round((recentCount / 10 + market.totalRawVotes / 120) * 10) / 10;

    const debates = db
      .prepare(
        `SELECT id, market_id as marketId, handle, badge, accuracy_pct as accuracyPct, tier, outcome_id as outcomeId, body, upvotes, created_at as createdAt
         FROM debates WHERE market_id = ? ORDER BY upvotes DESC, created_at DESC LIMIT 30`,
      )
      .all(marketId) as DebatePost[];

    const recentReactions = db
      .prepare("SELECT emoji, label, count FROM reactions WHERE market_id = ? ORDER BY count DESC")
      .all(marketId) as Array<{ emoji: string; label: string; count: number }>;

    const recentVotes: RecentVoteRecord[] = market.blackoutMasked
      ? []
      : (
          stmtMarketRecentVoters.all(marketId) as Array<{
            id: number;
            outcome_id: string;
            trust_tier: "guest" | "verified";
            confidence_pct: number;
            city: string;
            state: string;
            created_at: number;
            handle: string;
          }>
        ).map((v) => ({
          id: v.id,
          handle: v.handle || "Civic Voter",
          city: v.city || "India",
          state: v.state || resolveStateForCity(v.city || ""),
          tier: v.trust_tier === "verified" ? "verified" : "guest",
          outcomeId: v.outcome_id,
          confidencePct: Number(v.confidence_pct || 70),
          createdAt: v.created_at,
        }));

    const computed: MarketDetailResponse = {
      market,
      chart,
      timeframe,
      cities,
      demographics,
      brigadeAlert,
      debates,
      velocityPerMin,
      volume24h,
      recentReactions,
      recentVotes,
    };
    baseDetail = { value: computed, expiresAt: now + 2_000 };
    detailBaseCache.set(cacheKey, baseDetail);
  }

  if (!voterToken) return baseDetail.value;

  const mine = stmtGetMySingleBallot.get(voterToken, marketId) as
    | {
        outcome_id: string;
        confidence_pct: number;
        settled_payout: number | null;
        settled_brier: number | null;
      }
    | undefined;

  if (!mine) return baseDetail.value;

  return {
    ...baseDetail.value,
    market: {
      ...baseDetail.value.market,
      myOutcomeId: mine.outcome_id,
      myConfidencePct: Number(mine.confidence_pct || 70),
      mySkillDelta: mine.settled_payout ?? null,
      mySettledBrier: mine.settled_brier ?? null,
    },
  };
}

function getLeaderboard(): LeaderboardEntry[] {
  const now = Date.now();
  if (leaderboardCache && leaderboardCache.expiresAt > now) {
    return leaderboardCache.value;
  }

  const rows = db
    .prepare(
      `SELECT u.token, u.handle, u.badge, u.badges, u.city, u.accuracy_pct, u.avg_brier, u.rep, u.tier, u.streak_days, u.created_at,
              (SELECT COUNT(*) FROM ballots b WHERE b.voter_token = u.token) as calls_cnt,
              (SELECT COUNT(*) FROM ballots b WHERE b.voter_token = u.token AND b.settled_brier IS NOT NULL) as settled_cnt
       FROM users u
       WHERE u.tier = 'verified' OR u.rep != 1000
       ORDER BY u.rep DESC, u.accuracy_pct DESC
       LIMIT 10`,
    )
    .all() as Array<{
    token: string;
    handle: string;
    badge: string;
    badges?: string;
    city: string;
    accuracy_pct: number;
    avg_brier: number;
    rep: number;
    tier: "guest" | "verified";
    streak_days?: number;
    created_at?: number;
    calls_cnt: number;
    settled_cnt: number;
  }>;

  const entries = rows.map((r, idx) => {
    const avgBrier = Math.round((r.avg_brier ?? 0.18) * 1000) / 1000;
    const accuracyPct = Math.round(r.accuracy_pct * 10) / 10;
    const streakDays = r.streak_days ?? 1;
    const civicIntegrity = computeUserCivicIntegrity({
      token: r.token,
      tier: r.tier,
      createdAt: r.created_at ?? now - 14 * 86_400_000,
      streakDays,
      accuracyPct,
      avgBrier,
      rep: r.rep,
    });
    return {
      handle: r.handle,
      badge: r.badge,
      badges: deriveRecognitionBadges({
        token: r.token,
        storedBadges: parseBadges(r.badges),
        tier: r.tier,
        rep: r.rep,
        accuracyPct,
        avgBrier,
        streakDays,
        leaderboardRank: idx + 1,
      }),
      league: `${r.city} Desk`,
      accuracyPct,
      avgBrier,
      rep: r.rep,
      callsCount: r.calls_cnt,
      settledCount: r.settled_cnt,
      tier: r.tier,
      civicIntegrity,
    };
  });
  leaderboardCache = { value: entries, expiresAt: now + 5_000 };
  return entries;
}

function getUserPortfolio(token: string): ProfilePortfolioResponse {
  const user = getOrCreateUser(token);
  const markets = computeMarkets(token);
  const marketMap = new Map(markets.map((m) => [m.id, m]));

  const rows = db
    .prepare(
      `SELECT market_id, outcome_id, confidence_pct, stake_rep, settled_brier, settled_payout, created_at, updated_at
       FROM ballots WHERE voter_token = ? ORDER BY COALESCE(updated_at, created_at) DESC`,
    )
    .all(user.token) as Array<{
    market_id: string;
    outcome_id: string;
    confidence_pct: number;
    stake_rep: number;
    settled_brier: number | null;
    settled_payout: number | null;
    created_at: number;
    updated_at: number | null;
  }>;

  const calls: PortfolioCall[] = [];
  const settledForCurve: Array<{ confidencePct: number; isCorrect: boolean }> = [];
  let wins = 0;
  let totalSkillDelta = 0;
  let brierSum = 0;
  let brierCount = 0;

  for (const r of rows) {
    const m = marketMap.get(r.market_id);
    if (!m) continue;
    const outcome = m.outcomes.find((o) => o.id === r.outcome_id);
    const winner = m.winningOutcomeId
      ? m.outcomes.find((o) => o.id === m.winningOutcomeId)
      : undefined;

    if (m.status === "settled" && m.winningOutcomeId) {
      const isCorrect = r.outcome_id === m.winningOutcomeId;
      if (isCorrect) wins += 1;
      settledForCurve.push({ confidencePct: r.confidence_pct, isCorrect });
      if (r.settled_payout !== null) {
        totalSkillDelta += r.settled_payout;
      }
      if (r.settled_brier !== null) {
        brierSum += r.settled_brier;
        brierCount += 1;
      }
    }

    calls.push({
      marketId: m.id,
      question: m.question,
      category: m.category,
      status: m.status,
      outcomeId: r.outcome_id,
      outcomeLabel: outcome?.label ?? r.outcome_id,
      outcomeColor: outcome?.color ?? "#0d9488",
      winningOutcomeId: m.winningOutcomeId ?? null,
      winningOutcomeLabel: winner?.label ?? null,
      confidencePct: Number(r.confidence_pct || 70),
      currentMarketPct: outcome?.pct ?? 0,
      settledBrier: r.settled_brier,
      skillDelta: r.settled_payout,
      createdAt: r.created_at,
      updatedAt: r.updated_at ?? r.created_at,
    });
  }

  return {
    user,
    calls,
    calibrationCurve: buildCalibrationCurve(settledForCurve),
    stats: {
      openCalls: calls.filter((c) => c.status === "open").length,
      settledCalls: settledForCurve.length,
      wins,
      totalSkillDelta,
      avgBrier: brierCount > 0 ? Math.round((brierSum / brierCount) * 1000) / 1000 : user.avgBrier,
    },
  };
}

function getCalibrationLedger(): CalibrationLedgerRecord[] {
  const markets = computeMarkets();
  return markets.map((m) => {
    const sortedCrowd = [...m.outcomes].sort((a, b) => b.pct - a.pct);
    const sortedSuper = [...m.outcomes].sort((a, b) => b.superPct - a.superPct);
    const sortedBal = [...m.outcomes].sort((a, b) => b.balancedPct - a.balancedPct);
    const topCrowd = sortedCrowd[0];
    const topSuper = sortedSuper[0];
    const topBal = sortedBal[0];
    const winner = m.winningOutcomeId ? m.outcomes.find((o) => o.id === m.winningOutcomeId) : undefined;

    let crowdBrier: number | null = null;
    let superBrier: number | null = null;
    if (m.status === "settled" && winner) {
      crowdBrier = computeBrierScore(winner.pct, true);
      superBrier = computeBrierScore(winner.superPct, true);
    }

    return {
      id: m.id,
      question: m.question,
      category: m.category,
      status: m.status === "settled" ? "settled" : "live",
      crowdCall: m.blackoutMasked
        ? "Masked (Sec. 126)"
        : topCrowd
          ? `${topCrowd.label} (${topCrowd.pct.toFixed(1)}%)`
          : "Open",
      superCall: m.blackoutMasked
        ? "Masked (Sec. 126)"
        : topSuper
          ? `${topSuper.label} (${topSuper.superPct.toFixed(1)}%)`
          : "Open",
      balancedCall: m.blackoutMasked
        ? "Masked (Sec. 126)"
        : topBal
          ? `${topBal.label} (${topBal.balancedPct.toFixed(1)}%)`
          : "Open",
      officialOutcome: winner ? winner.label : "Awaiting Resolution",
      crowdBrier,
      superBrier,
      totalCalls: m.totalRawVotes,
      settledAt: m.settledAt ?? null,
    };
  });
}

function getProposals(): MarketProposal[] {
  const rows = db
    .prepare("SELECT * FROM market_proposals ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 40")
    .all() as Array<{
    id: string;
    proposer_handle: string;
    category: CategoryId;
    question: string;
    blurb: string;
    resolution_oracle: string;
    resolution_rule: string;
    options_json: string;
    closes_at: string;
    status: "pending" | "approved" | "rejected";
    created_at: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    proposerHandle: r.proposer_handle,
    category: r.category,
    question: r.question,
    blurb: r.blurb,
    resolutionOracle: r.resolution_oracle,
    resolutionRule: r.resolution_rule,
    options: parseBadges(r.options_json),
    closesAt: r.closes_at,
    status: r.status,
    createdAt: r.created_at,
  }));
}

const wallCooldown = new Map<string, number>();

function normalizeSlogan(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/g, "");
}

const PROHIBITED_TERMS = ["kill all", "lynch", "genocide", "bomb threat", "slaughter", "death to"];

function containsProhibitedContent(text: string): boolean {
  const lower = text.toLowerCase();
  return PROHIBITED_TERMS.some((term) => lower.includes(term));
}

function awardUserBadge(
  token: string,
  badgeName: string,
  incrementStreak = false,
): { streakDays: number; badges: string[] } {
  const row = stmtSelectUserBadges.get(token) as
    | { streak_days?: number; last_vote_at?: number | null; badges?: string }
    | undefined;
  const normalizedBadge = badgeName === "Early Forecaster" ? "Early Bird" : badgeName;
  const currentBadges = parseBadges(row?.badges).map((b) =>
    b === "Early Forecaster" ? "Early Bird" : b,
  );
  if (!currentBadges.includes(normalizedBadge)) currentBadges.push(normalizedBadge);

  let streak = row?.streak_days ?? 1;
  const now = Date.now();
  if (incrementStreak) {
    const last = row?.last_vote_at ?? 0;
    const isNewDay = last > 0 && now - last >= 12 * 3600_000;
    streak = isNewDay ? Math.min(365, streak + 1) : Math.max(1, streak);
    if (streak >= 3 && !currentBadges.includes("3-Day Streak")) currentBadges.push("3-Day Streak");
    if (streak >= 7 && !currentBadges.includes("7-Day Oracle")) currentBadges.push("7-Day Oracle");
    stmtUpdateUserStreakBadges.run(streak, now, JSON.stringify(currentBadges), token);
  } else {
    stmtUpdateUserBadgesOnly.run(JSON.stringify(currentBadges), token);
  }
  return { streakDays: streak, badges: currentBadges };
}

function deriveRoomMask(groupId: string, token: string): string {
  const hash = crypto.createHash("sha256").update(`room-mask:${groupId}:${token}`).digest();
  const num = (((hash[0] << 8) | hash[1]) % 90) + 10;
  return `Mask #${num}`;
}

function purgeExpiredBurnRooms() {
  const now = Date.now();
  db.prepare("DELETE FROM groups WHERE is_burn_room = 1 AND expires_at IS NOT NULL AND expires_at <= ?").run(now);
  db.prepare(
    `DELETE FROM group_messages
     WHERE group_id IN (SELECT id FROM groups WHERE is_burn_room = 1)
       AND created_at < ?`,
  ).run(now - 86400_000);
}

function getWallPosts(
  marketId?: string,
  verifiedOnly?: boolean,
  sort: "latest" | "calibrated" = "latest",
): WallPost[] {
  const orderClause =
    sort === "calibrated"
      ? "ORDER BY w.is_pinned_pulse DESC, w.accuracy_rank DESC, w.created_at DESC"
      : "ORDER BY w.is_pinned_pulse DESC, w.created_at DESC";

  const rows = db
    .prepare(
      `SELECT w.id, w.market_id, w.outcome_id, w.city, w.trust_tier, w.credibility_tag, w.accuracy_rank, w.author_badges, w.streak_days, w.is_pinned_pulse, w.group_name, w.tone, w.body, w.agree_count, w.sharp_count, w.created_at,
              m.question as market_question, o.label as outcome_label, o.color as outcome_color
       FROM wall_posts w
       LEFT JOIN markets m ON m.id = w.market_id
       LEFT JOIN outcomes o ON o.market_id = w.market_id AND o.id = w.outcome_id
       WHERE w.flag_count < 5
         ${marketId ? "AND w.market_id = ?" : ""}
         ${verifiedOnly ? "AND w.trust_tier = 'verified'" : ""}
       ${orderClause}
       LIMIT 60`,
    )
    .all(...(marketId ? [marketId] : [])) as Array<{
    id: number;
    market_id: string | null;
    outcome_id: string | null;
    city: string;
    trust_tier: "guest" | "verified";
    credibility_tag: string;
    accuracy_rank: number;
    author_badges?: string;
    streak_days?: number;
    is_pinned_pulse: number;
    group_name: string | null;
    tone: WallPost["tone"];
    body: string;
    agree_count: number;
    sharp_count: number;
    created_at: number;
    market_question: string | null;
    outcome_label: string | null;
    outcome_color: string | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    marketId: r.market_id,
    marketQuestion: r.market_question ?? undefined,
    outcomeLabel: r.outcome_label ?? undefined,
    outcomeColor: r.outcome_color ?? undefined,
    city: r.city,
    trustTier: r.trust_tier,
    credibilityTag: r.credibility_tag,
    accuracyRank: r.accuracy_rank,
    authorBadges: parseBadges(r.author_badges),
    streakDays: r.streak_days ?? 0,
    isPinnedPulse: r.is_pinned_pulse === 1,
    groupName: r.group_name ?? undefined,
    tone: r.tone,
    body: r.body,
    agreeCount: r.agree_count,
    sharpCount: r.sharp_count,
    createdAt: r.created_at,
  }));
}

function getGroups(voterToken?: string): CommunityGroup[] {
  purgeExpiredBurnRooms();
  const rows = db
    .prepare(
      `SELECT g.id, g.name, g.topic, g.description, g.is_private, g.is_burn_room, g.expires_at, g.invite_code, g.market_id, g.created_at,
              (SELECT COUNT(*) FROM group_members gm WHERE gm.group_id = g.id) as member_cnt
       FROM groups g
       ORDER BY g.is_burn_room DESC, g.created_at DESC`,
    )
    .all() as Array<{
    id: string;
    name: string;
    topic: string;
    description: string;
    is_private: number;
    is_burn_room: number;
    expires_at: number | null;
    invite_code: string | null;
    market_id: string | null;
    created_at: number;
    member_cnt: number;
  }>;

  const memberships = new Map<string, string>();
  if (voterToken) {
    const mRows = db
      .prepare("SELECT group_id, room_mask FROM group_members WHERE voter_token = ?")
      .all(voterToken) as Array<{ group_id: string; room_mask: string }>;
    for (const m of mRows) memberships.set(m.group_id, m.room_mask);
  }

  return rows.map((r) => {
    const joined = memberships.has(r.id);
    return {
      id: r.id,
      name: r.name,
      topic: r.topic,
      description: r.description,
      isPrivate: r.is_private === 1,
      isBurnRoom: r.is_burn_room === 1,
      expiresAt: r.expires_at,
      inviteCode: joined && r.invite_code ? r.invite_code : undefined,
      memberCount: Math.max(1, r.member_cnt),
      marketId: r.market_id,
      joined,
      myRoomMask: memberships.get(r.id),
      createdAt: r.created_at,
    };
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  const pathname = url.pathname;

  try {
    // --- NEON SERVICE CONFIGURATION HEALTH & PUBLIC CONFIG ---
    if (req.method === "GET" && pathname === "/api/neon/health") {
      return json(res, 200, {
        configured: getNeonServiceStatus(),
      });
    }

    if (req.method === "GET" && pathname === "/api/neon/config") {
      return json(res, 200, getPublicNeonConfig());
    }

    // --- NEON AUTH: VERIFY BEARER JWT VIA JWKS ---
    if (req.method === "GET" && pathname === "/api/neon/auth/me") {
      const verified = await verifyNeonAuthHeader(req.headers.authorization);
      if (!verified) {
        return json(res, 401, { ok: false, authenticated: false, error: "Invalid or missing Neon Auth token." });
      }
      return json(res, 200, { ok: true, authenticated: true, user: verified });
    }

    // --- NEON POSTGRES: LIVE CIVIC EVENTS (PARAMETERIZED + TXID FOR REALTIME) ---
    if (req.method === "GET" && pathname === "/api/neon/events") {
      const marketId = url.searchParams.get("marketId") || undefined;
      const limit = Number(url.searchParams.get("limit") ?? 20);
      const events = await listNeonLiveEvents(marketId, Number.isFinite(limit) ? limit : 20);
      return json(res, 200, { ok: true, events });
    }

    if (req.method === "POST" && pathname === "/api/neon/events") {
      if (!checkIpRateLimit(req, 30)) {
        return json(res, 429, { ok: false, error: "Rate limit exceeded." });
      }
      const body = await readBody<{
        eventType?: string;
        marketId?: string;
        outcomeId?: string | null;
        city?: string | null;
        actorLabel?: string;
        summary?: string;
      }>(req);
      if (!body.summary?.trim()) {
        return json(res, 400, { ok: false, error: "Event summary is required." });
      }
      const verifiedUser = await verifyNeonAuthHeader(req.headers.authorization);
      const actor =
        verifiedUser?.name ||
        verifiedUser?.email ||
        body.actorLabel?.trim() ||
        "Civic Forecaster";
      const result = await recordNeonLiveEvent({
        eventType: body.eventType ?? "pulse",
        marketId: body.marketId ?? "up-election-2027",
        outcomeId: body.outcomeId ?? null,
        city: body.city ?? null,
        actorLabel: actor,
        summary: body.summary.trim(),
      });
      if (!result) {
        return json(res, 503, { ok: false, error: "Neon Postgres is not configured." });
      }
      return json(res, 200, { ok: true, event: result.event, txid: result.txid });
    }

    // --- NEON AI GATEWAY: MODELS & MARKET BRIEF ---
    if (req.method === "GET" && pathname === "/api/neon/ai/models") {
      const catalog = await fetchAiGatewayModels();
      return json(res, catalog.ok ? 200 : catalog.status, catalog);
    }

    if (req.method === "POST" && pathname === "/api/neon/ai/brief") {
      if (!checkIpRateLimit(req, 15)) {
        return json(res, 429, { ok: false, error: "Rate limit exceeded." });
      }
      const body = await readBody<{ marketId?: string; model?: string }>(req);
      const marketId = (body.marketId ?? "up-election-2027").trim();
      const detail = getMarketDetail(marketId);
      if (!detail) return json(res, 404, { ok: false, error: "Market not found." });
      const outcomesSummary = detail.market.outcomes
        .map((o) => `${o.label}: ${o.pct.toFixed(1)}%`)
        .join(", ");
      const result = await generateAiGatewayBrief({
        question: detail.market.question,
        oracleName: detail.market.resolutionOracle,
        outcomesSummary,
        requestedModel: body.model,
      });
      return json(res, result.ok ? 200 : result.status, result);
    }

    // --- NEON OBJECT STORAGE: PRIVATE BUCKET `uploads` SNAPSHOTS ---
    if (req.method === "POST" && pathname === "/api/neon/storage/snapshot") {
      if (!checkIpRateLimit(req, 15)) {
        return json(res, 429, { ok: false, error: "Rate limit exceeded." });
      }
      const body = await readBody<{
        marketId?: string;
        format?: "csv" | "json";
        timeframe?: ChartTimeframe;
        uploadedBy?: string;
      }>(req);
      const marketId = (body.marketId ?? "up-election-2027").trim();
      const tfRaw = String(body.timeframe ?? "ALL").toUpperCase();
      const tf: ChartTimeframe = tfRaw === "1H" || tfRaw === "6H" || tfRaw === "24H" ? tfRaw : "ALL";
      const detail = getMarketDetail(marketId, undefined, tf);
      if (!detail) return json(res, 404, { ok: false, error: "Market not found." });

      const format: "csv" | "json" = body.format === "json" ? "json" : "csv";
      const content =
        format === "json"
          ? JSON.stringify(
              {
                exportedAt: new Date().toISOString(),
                marketId: detail.market.id,
                question: detail.market.question,
                timeframe: tf,
                outcomes: detail.market.outcomes,
                historyCount: detail.chart.length,
              },
              null,
              2,
            )
          : buildConsensusHistoryCsv({
              marketId: detail.market.id,
              question: detail.market.question,
              timeframe: tf,
              outcomes: detail.market.outcomes,
              points: detail.chart,
            });

      const verifiedUser = await verifyNeonAuthHeader(req.headers.authorization);
      const uploadedBy =
        verifiedUser?.name ||
        verifiedUser?.email ||
        body.uploadedBy?.trim() ||
        "Research Desk";

      const uploaded = await uploadMarketSnapshotToNeonStorage({
        marketId: detail.market.id,
        format,
        content,
        uploadedBy,
      });
      if (!uploaded) {
        return json(res, 200, {
          ok: false,
          configured: false,
          error: "Neon Object Storage is not configured in this environment. Use the direct CSV export above.",
        });
      }
      const bucketObjectCount = await listBucketObjectsCount().catch(() => null);
      return json(res, 200, {
        ok: true,
        asset: uploaded.asset,
        downloadUrl: uploaded.downloadUrl,
        bucketObjectCount,
      });
    }

    if (req.method === "GET" && pathname === "/api/neon/storage/snapshots") {
      const marketId = url.searchParams.get("marketId") || undefined;
      const snapshots = await listNeonSnapshots(marketId, 12);
      return json(res, 200, { ok: true, snapshots });
    }

    if (req.method === "GET" && pathname === "/api/neon/storage/presign") {
      const key = url.searchParams.get("key") || "";
      if (!key) return json(res, 400, { ok: false, error: "Object key required." });
      const signed = await presignTrackedSnapshot(key);
      if (!signed) return json(res, 404, { ok: false, error: "Snapshot not found." });
      return json(res, 200, { ok: true, ...signed });
    }

    // --- NEON FUNCTIONS: INVOKE DEPLOYED `hello` FUNCTION ---
    if (req.method === "GET" && pathname === "/api/neon/function/ping") {
      await ensureNeonSchema().catch(() => {});
      const fnResult = await invokeHelloFunction(req.headers.authorization);
      return json(res, fnResult.ok ? 200 : fnResult.status, fnResult);
    }

    // --- NEON REALTIME: SEAL READ-ONLY LIVE QUERY ---
    if (req.method === "POST" && pathname === "/api/neon/realtime/seal") {
      const body = await readBody<{ marketId?: string }>(req);
      const sealed = await sealNeonLiveEventsQuery(body.marketId?.trim() || undefined);
      if (!sealed) {
        return json(res, 200, {
          ok: false,
          configured: false,
          realtimeUrl: null,
          query: null,
        });
      }
      return json(res, 200, { ok: true, configured: true, ...sealed });
    }

    // --- SERVER-ISSUED SIGNED ADAPTIVE PoW CHALLENGE (ANTI-PRECOMPUTATION, ANTI-REPLAY & BURST SCALING) ---
    if (req.method === "GET" && pathname === "/api/pow/challenge") {
      const clientIp = normalizeClientIp(getClientIp(req));
      const ipHash = hmacIntegrity("ip", clientIp);
      const recentRow = stmtCountIpRecentBallotsGlobal.get(ipHash, Date.now() - 10 * 60_000) as
        | { cnt: number }
        | undefined;
      const recentCount = Number(recentRow?.cnt ?? 0);
      const difficultyBits = recentCount >= 4 ? 14 : recentCount >= 2 ? 13 : 12;
      return json(res, 200, { ok: true, ...issuePowChallenge(difficultyBits) });
    }

    // --- UNIFY NEON AUTH ACCOUNT <-> FORECASTER PORTFOLIO (CROSS-DEVICE + 1.0x WEIGHT) ---
    if (req.method === "POST" && pathname === "/api/account/link") {
      const verified = await verifyNeonAuthHeader(req.headers.authorization);
      if (!verified) {
        return json(res, 401, { ok: false, error: "Valid Neon Auth token required." });
      }
      const body = await readBody<{ token?: string }>(req);
      const browserToken =
        body.token && /^[a-zA-Z0-9_-]{8,64}$/.test(body.token) ? body.token : null;

      // 1. Check if this Neon Auth user already has a linked forecaster token locally or in Postgres
      let existingLocal = db
        .prepare("SELECT token FROM users WHERE neon_user_id = ?")
        .get(verified.sub) as { token: string } | undefined;

      let cloudProfile = null;
      if (!existingLocal) {
        cloudProfile = await getNeonForecasterProfileBySub(verified.sub).catch(() => null);
      }

      let resolvedToken =
        existingLocal?.token ||
        cloudProfile?.voter_token ||
        browserToken ||
        `oa_${crypto.randomBytes(12).toString("hex")}`;

      const resolvedUser = getOrCreateUser(resolvedToken, cloudProfile?.city);
      const preferredHandle =
        (verified.name || verified.email?.split("@")[0] || resolvedUser.handle)
          .replace(/[^a-zA-Z0-9_ ]/g, "")
          .trim()
          .replace(/\s+/g, "_")
          .slice(0, 24) || resolvedUser.handle;

      // Restore cloud stats if this is a fresh container/device
      if (cloudProfile && !existingLocal) {
        db.prepare(
          `UPDATE users
           SET neon_user_id = ?, handle = ?, tier = 'verified', badge = 'Verified Account (1.0x)',
               city = ?, state = ?, age_band = ?, locale_type = ?,
               rep = MAX(rep, ?), accuracy_pct = MAX(accuracy_pct, ?), avg_brier = ?, streak_days = MAX(streak_days, ?)
           WHERE token = ?`,
        ).run(
          verified.sub,
          cloudProfile.handle || preferredHandle,
          cloudProfile.city,
          cloudProfile.state,
          sanitizeAgeBand(cloudProfile.age_band),
          sanitizeLocale(cloudProfile.locale_type),
          cloudProfile.rep,
          cloudProfile.accuracy_pct,
          cloudProfile.avg_brier,
          cloudProfile.streak_days,
          resolvedToken,
        );
      } else {
        db.prepare(
          `UPDATE users
           SET neon_user_id = ?, handle = CASE WHEN tier = 'guest' THEN ? ELSE handle END,
               tier = 'verified', badge = 'Verified Account (1.0x)', accuracy_pct = MAX(accuracy_pct, 78.0)
           WHERE token = ?`,
        ).run(verified.sub, preferredHandle, resolvedToken);
      }

      // If the user cast guest ballots on this browser before signing into an existing account, merge them!
      if (browserToken && browserToken !== resolvedToken) {
        db.prepare(
          `UPDATE OR IGNORE ballots SET voter_token = ?, trust_tier = 'verified', weight = 1.0 WHERE voter_token = ?`,
        ).run(resolvedToken, browserToken);
        db.prepare("DELETE FROM ballots WHERE voter_token = ?").run(browserToken);
      }

      // Upgrade any existing ballots on the resolved token to 1.0x Verified Account weight
      db.prepare("UPDATE ballots SET trust_tier = 'verified', weight = 1.0 WHERE voter_token = ?").run(
        resolvedToken,
      );
      awardUserBadge(resolvedToken, "Verified Account", false);
      invalidateMarketCache();

      const syncedUser = getOrCreateUser(resolvedToken);
      void upsertNeonForecasterProfile({
        userSub: verified.sub,
        voterToken: syncedUser.token,
        handle: syncedUser.handle,
        tier: syncedUser.tier,
        city: syncedUser.city,
        state: syncedUser.state ?? resolveStateForCity(syncedUser.city),
        ageBand: syncedUser.ageBand,
        localeType: syncedUser.localeType,
        rep: syncedUser.rep,
        accuracyPct: syncedUser.accuracyPct,
        avgBrier: syncedUser.avgBrier,
        streakDays: syncedUser.streakDays,
      }).catch(() => {});

      return json(res, 200, {
        ok: true,
        voterToken: syncedUser.token,
        user: syncedUser,
      });
    }

    // --- ACCOUNT DATA EXPORT (DPDP RIGHT TO DATA PORTABILITY) ---
    if (req.method === "GET" && pathname === "/api/account/export") {
      const token = url.searchParams.get("token")?.trim() || "";
      const verified = await verifyNeonAuthHeader(req.headers.authorization);
      if (!verified && !token) {
        return json(res, 400, { ok: false, error: "Sign in or provide a session token to export data." });
      }
      const localPortfolio = token ? getUserPortfolio(token) : null;
      const cloudData = await exportNeonUserCloudData({
        userSub: verified?.sub ?? null,
        email: verified?.email ?? null,
        name: verified?.name ?? null,
      }).catch(() => ({ events: [], snapshots: [], supportTickets: [] }));

      return json(res, 200, {
        ok: true,
        exportedAt: new Date().toISOString(),
        account: verified
          ? { id: verified.sub, email: verified.email, name: verified.name }
          : null,
        localProfile: localPortfolio?.user ?? null,
        ballots: localPortfolio?.calls ?? [],
        cloudEvents: cloudData.events,
        cloudSnapshots: cloudData.snapshots,
        supportTickets: cloudData.supportTickets,
      });
    }

    // --- PERMANENT ACCOUNT & LOCAL PROFILE DELETION (DPDP RIGHT TO ERASURE) ---
    if (req.method === "DELETE" && pathname === "/api/account") {
      if (!checkIpRateLimit(req, 10, "delete_account")) {
        return json(res, 429, { ok: false, error: "Too many deletion requests. Please wait." });
      }
      const body = await readBody<{ confirmText?: string; token?: string; deleteCloudAccount?: boolean }>(req);
      if ((body.confirmText ?? "").trim().toUpperCase() !== "DELETE") {
        return json(res, 400, {
          ok: false,
          error: "Type DELETE to confirm permanent account deletion.",
        });
      }

      const verified = await verifyNeonAuthHeader(req.headers.authorization);
      const wantsCloudDelete = body.deleteCloudAccount !== false && Boolean(req.headers.authorization);
      if (wantsCloudDelete && !verified) {
        return json(res, 401, {
          ok: false,
          error: "Invalid or expired session token. Please sign in again before deleting your account.",
        });
      }

      let cloudDeleted = false;
      if (verified) {
        const delRes = await deleteNeonAuthAccountBySub({
          userSub: verified.sub,
          email: verified.email,
          name: verified.name,
        });
        cloudDeleted = delRes.deletedUserRows > 0;
        const linked = db
          .prepare("SELECT token FROM users WHERE neon_user_id = ?")
          .get(verified.sub) as { token: string } | undefined;
        if (linked?.token) {
          db.prepare("DELETE FROM group_members WHERE voter_token = ?").run(linked.token);
          db.prepare("DELETE FROM ballots WHERE voter_token = ?").run(linked.token);
          db.prepare("DELETE FROM users WHERE token = ?").run(linked.token);
        }
      }

      let localDeleted = false;
      const localToken = body.token?.trim();
      if (localToken && /^[a-zA-Z0-9_-]{12,64}$/.test(localToken)) {
        db.prepare("DELETE FROM group_members WHERE voter_token = ?").run(localToken);
        db.prepare("DELETE FROM ballots WHERE voter_token = ?").run(localToken);
        const uDel = db.prepare("DELETE FROM users WHERE token = ?").run(localToken);
        localDeleted = Number(uDel.changes ?? 0) > 0;
      }

      if (!cloudDeleted && !localDeleted && !verified) {
        return json(res, 400, {
          ok: false,
          error: "No signed-in account or local forecaster profile found to delete.",
        });
      }

      invalidateMarketCache();
      return json(res, 200, {
        ok: true,
        cloudAccountDeleted: cloudDeleted,
        localProfileDeleted: localDeleted,
      });
    }

    // --- CONTACT / SUPPORT / GRIEVANCE REDRESSAL ---
    if (req.method === "POST" && pathname === "/api/support/contact") {
      if (!checkIpRateLimit(req, 8, "support")) {
        return json(res, 429, { ok: false, error: "Too many support requests. Please try again later." });
      }
      const body = await readBody<{
        category?: string;
        email?: string;
        subject?: string;
        message?: string;
      }>(req);

      const email = (body.email ?? "").trim();
      const subject = (body.subject ?? "").trim();
      const message = (body.message ?? "").trim();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json(res, 400, { ok: false, error: "Please enter a valid email address." });
      }
      if (subject.length < 3) {
        return json(res, 400, { ok: false, error: "Please provide a brief subject (at least 3 characters)." });
      }
      if (message.length < 10) {
        return json(res, 400, { ok: false, error: "Please describe your question or feedback (at least 10 characters)." });
      }

      const verified = await verifyNeonAuthHeader(req.headers.authorization);
      const ticket = await createSupportTicket({
        category: body.category ?? "help",
        email,
        subject,
        message,
        userSub: verified?.sub ?? null,
      });

      return json(res, 200, {
        ok: true,
        ticketId: ticket.id,
        createdAt: ticket.createdAt,
      });
    }

    // --- LIVE SSE STREAM (BOUNDED + HEARTBEAT PROTECTED) ---
    if (req.method === "GET" && pathname === "/api/stream") {
      if (sseClients.size >= MAX_SSE_CLIENTS) {
        return json(res, 503, { error: "Live stream at capacity, please retry shortly." });
      }
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, serverNow: Date.now() })}\n\n`);
      sseClients.add(res);
      req.on("close", () => sseClients.delete(res));
      return;
    }

    // --- ADMIN AUTH (Pro Desk / Settlement / Sponsored / Blackout) ---
    if (req.method === "GET" && pathname === "/api/admin/status") {
      return json(res, 200, getAdminAuthStatus(req));
    }

    if (req.method === "POST" && pathname === "/api/admin/claim") {
      const status = getAdminAuthStatus(req);
      if (status.configuredViaEnv || status.claimed) {
        return json(res, 409, {
          ok: false,
          reason: "Admin passcode is already configured. Please sign in instead.",
        });
      }
      const body = await readBody<{ passcode: string }>(req);
      const passcode = (body.passcode ?? "").trim();
      if (passcode.length < 8) {
        return json(res, 400, {
          ok: false,
          reason: "Choose an admin passcode of at least 8 characters.",
        });
      }
      const salt = crypto.randomBytes(16).toString("hex");
      const hash = crypto.scryptSync(passcode, salt, 64).toString("hex");
      db.prepare("INSERT INTO admin_config (id, passcode_hash, salt, claimed_at) VALUES (1, ?, ?, ?)").run(
        hash,
        salt,
        Date.now(),
      );
      const sessionToken = crypto.randomBytes(32).toString("hex");
      adminSessions.set(sessionToken, { expiresAt: Date.now() + 8 * 3600_000 });
      return json(res, 200, { ok: true, token: sessionToken });
    }

    if (req.method === "POST" && pathname === "/api/admin/login") {
      const body = await readBody<{ passcode: string }>(req);
      const passcode = (body.passcode ?? "").trim();
      if (!passcode || !verifyAdminPasscode(passcode)) {
        return json(res, 401, { ok: false, reason: "Invalid admin passcode." });
      }
      const sessionToken = crypto.randomBytes(32).toString("hex");
      adminSessions.set(sessionToken, { expiresAt: Date.now() + 8 * 3600_000 });
      return json(res, 200, { ok: true, token: sessionToken });
    }

    if (req.method === "POST" && pathname === "/api/admin/logout") {
      const authHeader = req.headers.authorization ?? "";
      if (authHeader.startsWith("Bearer ")) {
        adminSessions.delete(authHeader.slice(7).trim());
      }
      return json(res, 200, { ok: true });
    }

    // --- BOARD & MARKET DETAIL ---
    if (req.method === "GET" && pathname === "/api/board") {
      const token = url.searchParams.get("token") ?? undefined;
      const user = token ? getOrCreateUser(token) : null;
      const markets = computeMarkets(token);
      return json(res, 200, {
        markets,
        user,
        watchlist: user ? getWatchlistIds(user.token) : [],
        leaderboard: getLeaderboard(),
        serverNow: Date.now(),
      });
    }

    // --- WATCHLIST (BOOKMARKED POLLS PER VOTER) ---
    if (req.method === "GET" && pathname === "/api/watchlist") {
      const token = url.searchParams.get("token") ?? "";
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(token)) {
        return json(res, 400, { ok: false, reason: "Valid voter token required." });
      }
      return json(res, 200, { ok: true, marketIds: getWatchlistIds(token) });
    }

    if (req.method === "POST" && pathname === "/api/watchlist/toggle") {
      const body = await readBody<{ token?: string; marketId?: string }>(req);
      const token = typeof body.token === "string" ? body.token.trim() : "";
      const marketId = typeof body.marketId === "string" ? body.marketId.trim() : "";
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(token)) {
        return json(res, 400, { ok: false, reason: "Valid voter token required." });
      }
      if (!marketId || !/^[a-zA-Z0-9_-]{2,80}$/.test(marketId)) {
        return json(res, 400, { ok: false, reason: "Valid marketId required." });
      }
      const exists = stmtMarketExists.get(marketId) as { ok?: number } | undefined;
      if (!exists?.ok) {
        return json(res, 404, { ok: false, reason: "Market not found." });
      }
      const user = getOrCreateUser(token);
      const existing = stmtCheckWatchlist.get(user.token, marketId) as { ok?: number } | undefined;
      let watched = false;
      if (existing?.ok) {
        stmtDeleteWatchlist.run(user.token, marketId);
        watched = false;
      } else {
        stmtInsertWatchlist.run(user.token, marketId, Date.now());
        watched = true;
      }
      return json(res, 200, {
        ok: true,
        watched,
        marketIds: getWatchlistIds(user.token),
      });
    }

    if (req.method === "GET" && pathname.startsWith("/api/markets/")) {
      const id = pathname.replace("/api/markets/", "").trim();
      const token = url.searchParams.get("token") ?? undefined;
      const tfRaw = (url.searchParams.get("tf") ?? "ALL").toUpperCase();
      const timeframe: ChartTimeframe =
        tfRaw === "1H" || tfRaw === "6H" || tfRaw === "24H" ? tfRaw : "ALL";
      const detail = getMarketDetail(id, token, timeframe);
      if (!detail) return json(res, 404, { error: "Market not found" });
      return json(res, 200, detail);
    }

    // --- USER PROFILE, PORTFOLIO & DEMOGRAPHICS ---
    if (req.method === "GET" && pathname === "/api/profile") {
      const token = url.searchParams.get("token") ?? "";
      if (!token) return json(res, 400, { error: "Token required" });
      return json(res, 200, getUserPortfolio(token));
    }

    if (req.method === "POST" && pathname === "/api/profile/demographics") {
      const body = await readBody<{
        token: string;
        city?: string;
        ageBand?: AgeBand;
        localeType?: LocaleType;
      }>(req);
      if (!body.token) return json(res, 400, { ok: false, reason: "Token required." });
      const user = getOrCreateUser(body.token);
      const city = body.city?.trim().slice(0, 32) || user.city;
      const state = resolveStateForCity(city);
      const ageBand = sanitizeAgeBand(body.ageBand ?? user.ageBand);
      const localeType = sanitizeLocale(body.localeType ?? user.localeType);

      db.prepare("UPDATE users SET city = ?, state = ?, age_band = ?, locale_type = ? WHERE token = ?").run(
        city,
        state,
        ageBand,
        localeType,
        user.token,
      );
      db.prepare(
        "UPDATE ballots SET city = ?, state = ?, age_band = ?, locale_type = ? WHERE voter_token = ? AND settled_brier IS NULL",
      ).run(city, state, ageBand, localeType, user.token);
      invalidateMarketCache();

      return json(res, 200, { ok: true, profile: getUserPortfolio(user.token) });
    }

    // --- WEBAUTHN PASSKEY IDENTITY VERIFICATION (OPTIONAL VERIFIED HUMAN HARDWARE BINDING) ---
    if (req.method === "POST" && pathname === "/api/webauthn/register/options") {
      if (!checkIpRateLimit(req, 20, "webauthn_reg_opt")) {
        return json(res, 429, { ok: false, error: "Too many passkey requests. Please wait." });
      }
      const body = await readBody<{ token?: string }>(req);
      const token = typeof body.token === "string" ? body.token.trim() : "";
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(token)) {
        return json(res, 400, { ok: false, error: "Valid session token required." });
      }
      const user = getOrCreateUser(token);
      const rpId = resolveRpIdFromRequest(req);
      const challenge = issueWebAuthnRegChallenge(user.token, rpId);
      const existingCreds = stmtSelectWebAuthnCredsByToken.all(user.token) as Array<{
        credential_id: string;
      }>;
      const userIdB64Url = crypto
        .createHash("sha256")
        .update(`webauthn-user:${user.token}`)
        .digest("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "")
        .slice(0, 32);

      return json(res, 200, {
        ok: true,
        challenge,
        rp: { id: rpId, name: "Oracle Arena Civic Forecasting" },
        user: {
          id: userIdB64Url,
          name: `${user.handle}@oracle-arena`,
          displayName: `${user.handle} (Verified Human)`,
        },
        excludeCredentials: existingCreds.map((c) => ({
          id: c.credential_id,
          type: "public-key",
        })),
      });
    }

    if (req.method === "POST" && pathname === "/api/webauthn/register/verify") {
      if (!checkIpRateLimit(req, 20, "webauthn_reg_verify")) {
        return json(res, 429, { ok: false, error: "Too many passkey verification attempts." });
      }
      const body = await readBody<{
        token?: string;
        credentialId?: string;
        clientDataJSONB64?: string;
        authenticatorDataB64?: string;
        publicKeySpkiB64?: string;
        publicKeyAlg?: number;
        transports?: string[];
        deviceLabel?: string;
      }>(req);

      const token = typeof body.token === "string" ? body.token.trim() : "";
      if (
        !/^[a-zA-Z0-9_-]{8,64}$/.test(token) ||
        !body.credentialId ||
        !body.clientDataJSONB64 ||
        !body.publicKeySpkiB64
      ) {
        return json(res, 400, { ok: false, error: "Missing required WebAuthn attestation fields." });
      }

      const user = getOrCreateUser(token);
      const verified = verifyWebAuthnRegistration({
        token: user.token,
        credentialId: body.credentialId,
        clientDataJSONB64: body.clientDataJSONB64,
        authenticatorDataB64: body.authenticatorDataB64,
        publicKeySpkiB64: body.publicKeySpkiB64,
        publicKeyAlg: body.publicKeyAlg,
      });
      if (!verified.ok) {
        return json(res, 400, { ok: false, error: verified.error });
      }

      const safeTransports = Array.isArray(body.transports)
        ? body.transports.filter((t) => typeof t === "string").slice(0, 6)
        : [];
      const safeLabel =
        typeof body.deviceLabel === "string" && body.deviceLabel.trim()
          ? body.deviceLabel.trim().slice(0, 48)
          : "Device Passkey";
      const now = Date.now();

      const existingOwner = db
        .prepare("SELECT voter_token FROM webauthn_credentials WHERE credential_id = ?")
        .get(body.credentialId) as { voter_token: string } | undefined;
      if (existingOwner && existingOwner.voter_token !== user.token) {
        return json(res, 409, {
          ok: false,
          error: "This passkey is already bound to another forecaster profile.",
        });
      }

      stmtInsertWebAuthnCred.run(
        body.credentialId,
        user.token,
        verified.publicKeySpkiB64,
        verified.publicKeyAlg,
        JSON.stringify(safeTransports),
        safeLabel,
        now,
        now,
      );

      db.prepare(
        `UPDATE users
         SET webauthn_verified = 1,
             tier = 'verified',
             badge = CASE WHEN tier = 'guest' THEN 'Passkey Verified Human (1.0x)' ELSE badge END,
             accuracy_pct = MAX(accuracy_pct, 78.0)
         WHERE token = ?`,
      ).run(user.token);

      db.prepare(
        "UPDATE ballots SET trust_tier = 'verified', weight = MAX(weight, 1.0), webauthn_verified = 1 WHERE voter_token = ?",
      ).run(user.token);

      awardUserBadge(user.token, "Passkey Verified", false);
      invalidateMarketCache();

      return json(res, 200, {
        ok: true,
        deviceLabel: safeLabel,
        user: getOrCreateUser(user.token),
      });
    }

    if (req.method === "POST" && pathname === "/api/webauthn/assert/options") {
      const body = await readBody<{ token?: string; marketId?: string; outcomeId?: string }>(req);
      const token = typeof body.token === "string" ? body.token.trim() : "";
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(token) || !body.marketId || !body.outcomeId) {
        return json(res, 400, { ok: false, error: "Valid token, marketId, and outcomeId required." });
      }
      const creds = stmtSelectWebAuthnCredsByToken.all(token) as Array<{
        credential_id: string;
        transports: string;
      }>;
      if (creds.length === 0) {
        return json(res, 404, { ok: false, error: "No enrolled passkey for this profile." });
      }
      const rpId = resolveRpIdFromRequest(req);
      const challenge = issueWebAuthnAssertChallenge({
        token,
        rpId,
        marketId: body.marketId,
        outcomeId: body.outcomeId,
      });
      return json(res, 200, {
        ok: true,
        challenge,
        rpId,
        allowCredentials: creds.map((c) => {
          let transports: string[] = [];
          try {
            const parsed = JSON.parse(c.transports);
            if (Array.isArray(parsed)) transports = parsed;
          } catch {
            transports = [];
          }
          return { id: c.credential_id, type: "public-key", transports };
        }),
      });
    }

    if (req.method === "POST" && pathname === "/api/webauthn/disable") {
      const body = await readBody<{ token?: string }>(req);
      const token = typeof body.token === "string" ? body.token.trim() : "";
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(token)) {
        return json(res, 400, { ok: false, error: "Valid session token required." });
      }
      const user = getOrCreateUser(token);
      stmtDeleteWebAuthnCredsByToken.run(user.token);
      const row = db
        .prepare("SELECT phone_masked, neon_user_id FROM users WHERE token = ?")
        .get(user.token) as { phone_masked: string | null; neon_user_id: string | null } | undefined;
      const stillHasOtherVerification = Boolean(row?.phone_masked || row?.neon_user_id);
      if (stillHasOtherVerification) {
        db.prepare("UPDATE users SET webauthn_verified = 0 WHERE token = ?").run(user.token);
      } else {
        db.prepare(
          "UPDATE users SET webauthn_verified = 0, tier = 'guest', badge = 'Guest Observer (0.25x)' WHERE token = ?",
        ).run(user.token);
      }
      invalidateMarketCache();
      return json(res, 200, { ok: true, user: getOrCreateUser(user.token) });
    }

    // --- CAST OR REVISE FORECAST (ADAPTIVE PoW + HARDWARE INTEGRITY HASH + WEBAUTHN + IP CLUSTER CROSS-CHECK) ---
    if (req.method === "POST" && pathname === "/api/cast") {
      const body = await readBody<{
        marketId: string;
        outcomeId: string;
        token: string;
        city?: string;
        confidencePct?: number;
        nonce: number;
        challenge?: string;
        challengeExpiresAt?: number;
        challengeSig?: string;
        difficultyBits?: number;
        deviceFingerprint?: string;
        hardwareProof?: IncomingHardwareProof;
        passkeyAssertion?: IncomingPasskeyAssertion;
      }>(req);

      if (!body.marketId || !body.outcomeId || !body.token || typeof body.nonce !== "number") {
        return json(res, 400, { ok: false, reason: "Missing required ballot fields." });
      }

      // Per-voter rate limit (30/min per voter token) + high CGNAT-safe IP ceiling so Indian telecom NAT IPs don't collide
      if (
        !checkRateBucket(`cast-voter:${body.token.slice(0, 64)}`, 30) ||
        !checkRateBucket(`cast-ip:${getClientIp(req)}`, 20_000)
      ) {
        return json(res, 429, {
          ok: false,
          reason: "Rate limit exceeded. Please wait before submitting another forecast.",
        });
      }

      // Verify server-issued signed challenge if provided (anti-precomputation + anti-replay + difficulty binding)
      const requiredBits =
        typeof body.difficultyBits === "number" && Number.isFinite(body.difficultyBits)
          ? Math.max(12, Math.min(16, Math.round(body.difficultyBits)))
          : 12;
      let powPayload = `${body.marketId}:${body.outcomeId}:${body.token}:${body.nonce}`;
      if (body.challenge) {
        if (
          typeof body.challengeExpiresAt !== "number" ||
          typeof body.challengeSig !== "string" ||
          !verifyPowChallenge(
            body.challenge,
            body.challengeExpiresAt,
            body.challengeSig,
            requiredBits,
          )
        ) {
          return json(res, 403, {
            ok: false,
            reason: "Challenge expired or already used. Please try submitting again.",
          });
        }
        powPayload = `${body.challenge}:${body.marketId}:${body.outcomeId}:${body.token}:${body.nonce}`;
      }

      // Verify Adaptive Proof-of-Work (12-bit normal, 13-14 bit during high same-IP density)
      const digestBuf = crypto.createHash("sha256").update(powPayload).digest();
      const digest = digestBuf.toString("hex");

      if (!hasLeadingZeroBitsBuf(digestBuf, requiredBits)) {
        db.prepare("UPDATE markets SET sybils_blocked = sybils_blocked + 1 WHERE id = ?").run(
          body.marketId,
        );
        return json(res, 403, {
          ok: false,
          reason: `Anti-Sybil ${requiredBits}-bit Proof-of-Work challenge failed.`,
        });
      }

      const marketMeta = getMarketMetaFast(body.marketId);
      if (!marketMeta || marketMeta.status !== "open") {
        return json(res, 400, { ok: false, reason: "Market is closed or already settled." });
      }

      const hoursLeft = (Date.parse(marketMeta.closes_at) - Date.now()) / 3600_000;
      const blackoutActive =
        marketMeta.blackout_active === 1 ||
        (marketMeta.category === "elections" && hoursLeft > 0 && hoursLeft <= 48);
      if (blackoutActive) {
        return json(res, 403, {
          ok: false,
          reason: "Forecasting is paused during the ECI Section 126 quiet window.",
        });
      }

      if (!marketMeta.outcomes.has(body.outcomeId)) {
        return json(res, 400, { ok: false, reason: "Selected outcome is invalid." });
      }

      const confidencePct = Math.max(50, Math.min(99, Math.round(Number(body.confidencePct ?? 72))));
      const now = Date.now();

      // Privacy-preserving 3-factor + Hardware Integrity HMAC hashes (raw IPs & device IDs are never stored)
      const clientIp = normalizeClientIp(getClientIp(req));
      const ipHash = hmacIntegrity("ip", clientIp);
      const subnetHash = hmacIntegrity("subnet", extractSubnetBucket(clientIp));
      const cleanDeviceSignal = sanitizeDeviceSignal(body.deviceFingerprint);
      const deviceHash = cleanDeviceSignal ? hmacIntegrity("device", cleanDeviceSignal) : null;

      // Verify optional Web Crypto ECDSA P-256 Hardware Integrity Proof
      let hardwareKeyVerified = false;
      let hardwareKeyHash: string | null = null;
      let hardwareIdHash: string | null = null;
      let hardwareIntegrityHashStored: string | null = null;
      let hardwareRotationEpoch: number | null = null;

      if (body.hardwareProof) {
        const hwCheck = verifyHardwareBallotProof({
          proof: body.hardwareProof,
          marketId: body.marketId,
          outcomeId: body.outcomeId,
          token: body.token,
          challenge: body.challenge,
          deviceFingerprint: cleanDeviceSignal,
        });
        if (!hwCheck.verified) {
          db.prepare("UPDATE markets SET sybils_blocked = sybils_blocked + 1 WHERE id = ?").run(
            body.marketId,
          );
          return json(res, 403, {
            ok: false,
            reason: `Hardware Integrity verification failed: ${hwCheck.reason || "invalid signature"}.`,
            integrityFlag: "invalid_hardware_signature",
          });
        }
        hardwareKeyVerified = true;
        hardwareKeyHash = hmacIntegrity("hwkey", hwCheck.publicKeySpkiB64!);
        hardwareIdHash = hmacIntegrity("hwid", hwCheck.deviceId!);
        hardwareIntegrityHashStored = hmacIntegrity("hwhash", hwCheck.hardwareIntegrityHash!);
        hardwareRotationEpoch = hwCheck.rotationEpoch ?? null;
      }

      // Verify optional WebAuthn Passkey Assertion (cryptographically binds ballot to physical authenticator)
      let passkeyVerifiedOnBallot = false;
      if (body.passkeyAssertion && body.passkeyAssertion.credentialId) {
        const storedCred = stmtSelectWebAuthnCredById.get(
          body.passkeyAssertion.credentialId,
          body.token,
        ) as
          | {
              credential_id: string;
              voter_token: string;
              public_key_spki: string;
              public_key_alg: number;
              sign_count: number;
            }
          | undefined;
        if (!storedCred) {
          return json(res, 403, {
            ok: false,
            reason: "Passkey credential not recognized for this profile.",
          });
        }
        const assertRes = verifyWebAuthnAssertion({
          token: body.token,
          marketId: body.marketId,
          outcomeId: body.outcomeId,
          assertion: body.passkeyAssertion,
          storedCredential: storedCred,
        });
        if (!assertRes.ok) {
          db.prepare("UPDATE markets SET sybils_blocked = sybils_blocked + 1 WHERE id = ?").run(
            body.marketId,
          );
          return json(res, 403, {
            ok: false,
            reason: `Passkey verification failed: ${assertRes.error}`,
            integrityFlag: "invalid_passkey_assertion",
          });
        }
        stmtUpdateWebAuthnSignCount.run(assertRes.newSignCount, now, storedCred.credential_id);
        passkeyVerifiedOnBallot = true;
      }

      // Single atomic SQLite transaction (1 WAL commit + anti-manipulation verification)
      let revised = false;
      let weight = 0.25;
      let integrityFlag = "clean";
      let integrityNote: string | null = null;
      let city = "Lucknow";
      let state = "Uttar Pradesh";
      let finalUser!: UserProfile;
      let blockedResponse: { httpStatus: number; reason: string; flag: string } | null = null;

      db.exec("BEGIN IMMEDIATE");
      try {
        const user = getOrCreateUser(body.token, body.city);
        const isPasskeyActive = passkeyVerifiedOnBallot || Boolean(user.webauthnVerified);
        const existing = stmtGetExistingBallot.get(body.marketId, user.token) as
          | { id: number; outcome_id: string }
          | undefined;
        city = body.city?.trim().slice(0, 32) || user.city || "Lucknow";
        state = resolveStateForCity(city);

        if (existing) {
          revised = true;
          weight = user.tier === "verified" || isPasskeyActive ? 1.0 : 0.25;
          integrityFlag = passkeyVerifiedOnBallot
            ? "passkey_hardware_bound"
            : hardwareKeyVerified
              ? "hardware_signed"
              : "clean";
          integrityNote = passkeyVerifiedOnBallot
            ? "Revised ballot cryptographically bound to your WebAuthn Passkey."
            : hardwareKeyVerified
              ? "Hardware Integrity Hash verified (ECDSA P-256)."
              : null;
          stmtUpdateBallot.run(
            body.outcomeId,
            weight,
            confidencePct,
            user.accuracyPct >= 85 ? 1 : 0,
            city,
            state,
            user.ageBand,
            user.localeType,
            now,
            ipHash,
            subnetHash,
            deviceHash,
            body.outcomeId,
            integrityFlag,
            hardwareKeyHash,
            hardwareIdHash,
            hardwareIntegrityHashStored,
            hardwareRotationEpoch,
            passkeyVerifiedOnBallot ? 1 : 0,
            existing.id,
          );
        } else {
          // New ballot on this market: run Per-User, Per-Hardware-Key, Per-Device & Per-IP Anti-Manipulation Shield
          const identityRow = stmtSelectUserIdentityHashes.get(user.token) as
            | { phone_hash: string | null; neon_user_id: string | null }
            | undefined;
          const phoneHash = identityRow?.phone_hash ?? null;
          const neonUserId = identityRow?.neon_user_id ?? null;

          const sameIdentityBallot =
            phoneHash || neonUserId
              ? (stmtFindSameIdentityBallot.get(
                  body.marketId,
                  user.token,
                  phoneHash,
                  phoneHash,
                  neonUserId,
                  neonUserId,
                ) as { id: number; outcome_id: string } | undefined)
              : undefined;

          const sameDeviceRow = deviceHash
            ? (stmtCountSameDeviceOtherVoters.get(body.marketId, deviceHash, user.token) as
                | { cnt: number }
                | undefined)
            : undefined;

          const sameHardwareRow =
            hardwareKeyHash || hardwareIdHash
              ? (stmtCountSameHardwareOtherVoters.get(
                  body.marketId,
                  user.token,
                  hardwareKeyHash,
                  hardwareKeyHash,
                  hardwareIdHash,
                  hardwareIdHash,
                ) as { cnt: number } | undefined)
              : undefined;

          const sameIpRow = stmtCountSameIpOtherVoters.get(body.marketId, ipHash, user.token) as
            | {
                verified_cnt: number | null;
                guest_cnt: number | null;
                hw_signed_cnt: number | null;
              }
            | undefined;

          const subnetBurstRow = stmtCountSubnetRecentGuests.get(
            body.marketId,
            subnetHash,
            now - 10 * 60_000,
          ) as { cnt: number } | undefined;

          const decision = evaluateBallotIntegrity({
            tier: user.tier,
            existingSameIdentityBallotId: sameIdentityBallot?.id ?? null,
            sameDeviceOtherVoterCount: Number(sameDeviceRow?.cnt ?? 0),
            sameHardwareKeyOtherVoterCount: Number(sameHardwareRow?.cnt ?? 0),
            sameIpOtherVerifiedCount: Number(sameIpRow?.verified_cnt ?? 0),
            sameIpOtherGuestCount: Number(sameIpRow?.guest_cnt ?? 0),
            sameIpOtherSignedHardwareCount: Number(sameIpRow?.hw_signed_cnt ?? 0),
            subnetRecentGuestCount: Number(subnetBurstRow?.cnt ?? 0),
            hardwareKeyVerified,
            webauthnPasskeyVerified: isPasskeyActive,
          });

          if (decision.action === "block") {
            db.prepare("UPDATE markets SET sybils_blocked = sybils_blocked + 1 WHERE id = ?").run(
              body.marketId,
            );
            blockedResponse = {
              httpStatus: decision.httpStatus,
              reason: decision.reason,
              flag: decision.flag,
            };
          } else if (decision.action === "unify_update") {
            revised = true;
            weight = decision.weight;
            integrityFlag = decision.flag;
            integrityNote = decision.note;
            stmtUpdateBallot.run(
              body.outcomeId,
              weight,
              confidencePct,
              user.accuracyPct >= 85 ? 1 : 0,
              city,
              state,
              user.ageBand,
              user.localeType,
              now,
              ipHash,
              subnetHash,
              deviceHash,
              body.outcomeId,
              integrityFlag,
              hardwareKeyHash,
              hardwareIdHash,
              hardwareIntegrityHashStored,
              hardwareRotationEpoch,
              passkeyVerifiedOnBallot ? 1 : 0,
              decision.existingBallotId,
            );
          } else {
            revised = false;
            weight = decision.weight;
            integrityFlag = decision.flag;
            integrityNote = decision.note;
            stmtInsertBallot.run(
              body.marketId,
              body.outcomeId,
              user.token,
              isPasskeyActive ? "verified" : user.tier,
              weight,
              confidencePct,
              user.accuracyPct >= 85 ? 1 : 0,
              city,
              state,
              user.ageBand,
              user.localeType,
              now,
              now,
              ipHash,
              subnetHash,
              deviceHash,
              integrityFlag,
              hardwareKeyHash,
              hardwareIdHash,
              hardwareIntegrityHashStored,
              hardwareRotationEpoch,
              isPasskeyActive ? 1 : 0,
            );
          }
        }

        if (!blockedResponse) {
          stmtUpdateUserAfterCast.run(city, state, user.token);
          if (hardwareKeyHash) {
            stmtBindUserHardwareKey.run(hardwareKeyHash, user.token);
          }
          const closeMs = new Date(marketMeta.closes_at).getTime();
          const isEarlyVote = !revised && Number.isFinite(closeMs) && closeMs - now >= 24 * 3600_000;
          const badgeState = awardUserBadge(
            user.token,
            revised ? "Active Reviser" : isEarlyVote ? "Early Bird" : "Civic Voter",
            !revised,
          );
          const refreshedUser = getOrCreateUser(user.token, city);
          finalUser = {
            ...refreshedUser,
            city,
            state,
            streakDays: badgeState.streakDays,
            badges: deriveRecognitionBadges({
              token: user.token,
              storedBadges: badgeState.badges,
              tier: refreshedUser.tier,
              rep: refreshedUser.rep,
              accuracyPct: refreshedUser.accuracyPct,
              avgBrier: refreshedUser.avgBrier,
              streakDays: badgeState.streakDays,
            }),
          };
        }
        db.exec("COMMIT");
      } catch (txErr) {
        try {
          db.exec("ROLLBACK");
        } catch {
          // Already rolled back
        }
        throw txErr;
      }

      if (blockedResponse) {
        softInvalidateMarketCache(body.marketId);
        return json(res, blockedResponse.httpStatus, {
          ok: false,
          reason: blockedResponse.reason,
          integrityFlag: blockedResponse.flag,
        });
      }

      // Non-blocking bounded cloud queue (never stalls HTTP write path under 10k concurrent voters)
      enqueueNeonLiveEvent({
        eventType: "forecast",
        marketId: body.marketId,
        outcomeId: body.outcomeId,
        city,
        actorLabel: finalUser.handle,
        summary: `${revised ? "Revised" : "Cast"} ${confidencePct}% forecast from ${city}, ${state}`,
      });

      // Soft burst-coalescing cache refresh + coalesced SSE snapshot broadcast
      softInvalidateMarketCache(body.marketId);
      scheduleMarketTickBroadcast(body.marketId, {
        outcomeId: body.outcomeId,
        handle: finalUser.handle,
        confidencePct,
        city,
        state,
        tier: finalUser.tier,
        revised,
      });

      return json(res, 200, {
        ok: true,
        revised,
        weightApplied: weight,
        integrityFlag,
        integrityNote,
        hardwareKeyVerified,
        passkeyVerifiedOnBallot,
        confidencePct,
        powHash: digest.slice(0, 12),
        user: finalUser,
      });
    }

    // --- MARKET SETTLEMENT ENGINE (ADMIN AUTHENTICATED, BRIER SCORING & REP PAYOUT) ---
    if (req.method === "POST" && /^\/api\/markets\/[^/]+\/settle$/.test(pathname)) {
      if (!requireAdmin(req, res)) return;
      const marketId = pathname.split("/")[3];
      const body = await readBody<{ winningOutcomeId: string; settlementNote?: string }>(req);

      const marketRow = db
        .prepare("SELECT id, status, closes_at FROM markets WHERE id = ?")
        .get(marketId) as { id: string; status: string; closes_at: string } | undefined;
      if (!marketRow) return json(res, 404, { ok: false, reason: "Market not found." });
      if (marketRow.status === "settled") {
        return json(res, 409, { ok: false, reason: "Market is already settled." });
      }

      const validOutcome = db
        .prepare("SELECT id, label FROM outcomes WHERE market_id = ? AND id = ?")
        .get(marketId, body.winningOutcomeId) as { id: string; label: string } | undefined;
      if (!validOutcome) {
        return json(res, 400, { ok: false, reason: "Invalid winning outcome." });
      }

      const now = Date.now();
      const note =
        body.settlementNote?.trim().slice(0, 300) ||
        `Officially resolved to ${validOutcome.label}.`;

      const ballots = db
        .prepare(
          "SELECT id, voter_token, outcome_id, confidence_pct, stake_rep, created_at FROM ballots WHERE market_id = ?",
        )
        .all(marketId) as Array<{
        id: number;
        voter_token: string;
        outcome_id: string;
        confidence_pct: number;
        stake_rep: number;
        created_at: number;
      }>;

      const earliest = ballots.reduce((min, b) => Math.min(min, b.created_at), now);
      const span = Math.max(60_000, now - earliest);

      const updateBallot = db.prepare(
        "UPDATE ballots SET settled_brier = ?, settled_payout = ? WHERE id = ?",
      );
      const touchedUsers = new Set<string>();

      for (const b of ballots) {
        const isCorrect = b.outcome_id === validOutcome.id;
        const earlyBonusRatio = Math.max(0, Math.min(1, 1 - (b.created_at - earliest) / span));
        const graded = computeForecastSkillDelta({
          confidencePct: Number(b.confidence_pct || 70),
          isCorrect,
          earlyBonusRatio,
        });
        updateBallot.run(graded.brier, graded.skillDelta, b.id);

        const userRow = db
          .prepare("SELECT token FROM users WHERE token = ?")
          .get(b.voter_token) as { token: string } | undefined;
        if (userRow) {
          db.prepare("UPDATE users SET rep = MAX(100, rep + ?) WHERE token = ?").run(
            graded.skillDelta,
            b.voter_token,
          );
          if (isCorrect) {
            awardUserBadge(b.voter_token, "Calibrated Call", false);
          }
          touchedUsers.add(b.voter_token);
        }
      }

      // Recompute rolling Brier score and accuracy for every real user who participated
      for (const uTok of touchedUsers) {
        const agg = db
          .prepare(
            "SELECT AVG(settled_brier) as avg_b, COUNT(*) as cnt FROM ballots WHERE voter_token = ? AND settled_brier IS NOT NULL",
          )
          .get(uTok) as { avg_b: number | null; cnt: number };
        if (agg.avg_b !== null && agg.cnt > 0) {
          const acc = brierToAccuracyPct(agg.avg_b);
          const isSuper = acc >= 85 && agg.cnt >= 2 ? 1 : 0;
          db.prepare(
            "UPDATE users SET avg_brier = ?, accuracy_pct = ?, is_superforecaster = ? WHERE token = ?",
          ).run(Math.round(agg.avg_b * 10000) / 10000, acc, isSuper, uTok);
        }
      }

      db.prepare(
        "UPDATE markets SET status = 'settled', winning_outcome_id = ?, settled_at = ?, settlement_note = ?, blackout_active = 0 WHERE id = ?",
      ).run(validOutcome.id, now, note, marketId);

      await recordNeonLiveEvent({
        eventType: "settlement",
        marketId,
        outcomeId: validOutcome.id,
        actorLabel: "Settlement Desk",
        summary: `Resolved market to ${validOutcome.label} (${ballots.length} ballots graded)`,
      }).catch(() => {});

      invalidateMarketCache();
      broadcastSse("settled", {
        marketId,
        winningOutcomeId: validOutcome.id,
        winningLabel: validOutcome.label,
        at: now,
      });

      return json(res, 200, {
        ok: true,
        settledBallots: ballots.length,
        winningOutcome: validOutcome.label,
      });
    }

    // --- COMMUNITY MARKET PROPOSALS ---
    if (req.method === "GET" && pathname === "/api/proposals") {
      return json(res, 200, { proposals: getProposals() });
    }

    if (req.method === "POST" && pathname === "/api/proposals") {
      if (!checkIpRateLimit(req, 10)) {
        return json(res, 429, { ok: false, reason: "Too many proposals submitted recently." });
      }
      const body = await readBody<{
        token: string;
        category: CategoryId;
        question: string;
        blurb: string;
        resolutionOracle: string;
        resolutionRule: string;
        options: string[];
        daysOpen?: number;
        nonce: number;
      }>(req);

      if (
        !body.token ||
        !body.question?.trim() ||
        !body.resolutionOracle?.trim() ||
        !Array.isArray(body.options) ||
        body.options.length < 2 ||
        typeof body.nonce !== "number"
      ) {
        return json(res, 400, {
          ok: false,
          reason: "Question, official resolution source, and at least 2 options are required.",
        });
      }

      const digest = crypto
        .createHash("sha256")
        .update(`propose:${body.token}:${body.nonce}`)
        .digest("hex");
      if (!digest.startsWith("000")) {
        return json(res, 403, { ok: false, reason: "Anti-Spam 12-bit PoW failed." });
      }

      if (containsProhibitedContent(`${body.question} ${body.blurb}`)) {
        return json(res, 400, { ok: false, reason: "Proposal blocked by community safety guard." });
      }

      const user = getOrCreateUser(body.token);
      const cleanOpts = body.options
        .map((o) => o.trim().slice(0, 48))
        .filter(Boolean)
        .slice(0, 4);
      if (cleanOpts.length < 2) {
        return json(res, 400, { ok: false, reason: "Provide at least 2 distinct options." });
      }

      const id = `prop-${Date.now().toString(36)}`;
      const days = Math.max(1, Math.min(365, Math.round(Number(body.daysOpen ?? 14))));
      const closesAt = new Date(Date.now() + days * 86400_000).toISOString();

      db.prepare(
        `INSERT INTO market_proposals (id, proposer_token, proposer_handle, category, question, blurb, resolution_oracle, resolution_rule, options_json, closes_at, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      ).run(
        id,
        user.token,
        user.handle,
        sanitizeCategory(body.category),
        body.question.trim().slice(0, 140),
        (body.blurb?.trim() || "Community-proposed market pending verification.").slice(0, 220),
        body.resolutionOracle.trim().slice(0, 100),
        (body.resolutionRule?.trim() || "Resolves strictly per designated official source.").slice(0, 220),
        JSON.stringify(cleanOpts),
        closesAt,
        Date.now(),
      );

      broadcastSse("proposal", { id, at: Date.now() });
      return json(res, 200, { ok: true, id, proposals: getProposals() });
    }

    if (req.method === "POST" && /^\/api\/proposals\/[^/]+\/(approve|reject)$/.test(pathname)) {
      if (!requireAdmin(req, res)) return;
      const parts = pathname.split("/");
      const propId = parts[3];
      const action = parts[4];

      const prop = db
        .prepare("SELECT * FROM market_proposals WHERE id = ?")
        .get(propId) as
        | {
            id: string;
            proposer_handle: string;
            category: CategoryId;
            question: string;
            blurb: string;
            resolution_oracle: string;
            resolution_rule: string;
            options_json: string;
            closes_at: string;
            status: string;
          }
        | undefined;
      if (!prop) return json(res, 404, { ok: false, reason: "Proposal not found." });
      if (prop.status !== "pending") {
        return json(res, 409, { ok: false, reason: "Proposal already reviewed." });
      }

      if (action === "reject") {
        db.prepare("UPDATE market_proposals SET status = 'rejected' WHERE id = ?").run(propId);
        return json(res, 200, { ok: true, proposals: getProposals() });
      }

      const marketId = `cm-${Date.now().toString(36)}`;
      const opts = parseBadges(prop.options_json);
      db.prepare(
        `INSERT INTO markets (id, category, question, blurb, closes_at, status, sponsored, sponsor, stake, league, is_hot_battle, resolution_oracle, resolution_rule, sybils_blocked, sort_order)
         VALUES (?, ?, ?, ?, ?, 'open', 0, NULL, 50, ?, 0, ?, ?, 0, 50)`,
      ).run(
        marketId,
        prop.category,
        prop.question,
        `${prop.blurb} (Proposed by @${prop.proposer_handle})`,
        prop.closes_at,
        "Community League",
        prop.resolution_oracle,
        prop.resolution_rule,
      );

      const colors = ["#0d9488", "#ea580c", "#0284c7", "#d97706"];
      opts.forEach((opt, idx) => {
        db.prepare(
          "INSERT INTO outcomes (market_id, id, label, color, sort_order) VALUES (?, ?, ?, ?, ?)",
        ).run(marketId, `opt-${idx + 1}`, opt, colors[idx % colors.length], idx + 1);
      });
      db.prepare("INSERT INTO reactions (market_id, emoji, label, count) VALUES (?, '🔥', 'Momentum Shift', 1)").run(
        marketId,
      );
      db.prepare("INSERT INTO reactions (market_id, emoji, label, count) VALUES (?, '📊', 'Data Drop', 1)").run(
        marketId,
      );

      db.prepare("UPDATE market_proposals SET status = 'approved' WHERE id = ?").run(propId);
      invalidateMarketCache();
      broadcastSse("market_created", { marketId });
      return json(res, 200, { ok: true, marketId, proposals: getProposals() });
    }

    // --- OTP HUMAN VERIFICATION (NO HARDCODED 123456 BYPASS) ---
    if (req.method === "POST" && pathname === "/api/otp/request") {
      if (!checkIpRateLimit(req, 10, "otp")) {
        return json(res, 429, { ok: false, reason: "Too many OTP requests. Try again shortly." });
      }
      const body = await readBody<{ token: string; phone: string }>(req);
      const digits = (body.phone ?? "").replace(/\D/g, "");
      if (digits.length < 10) {
        return json(res, 400, { ok: false, reason: "Enter a valid 10-digit Indian mobile number." });
      }
      const code = String(crypto.randomInt(100000, 999999));
      pendingOtps.set(body.token, {
        code,
        phone: digits,
        expiresAt: Date.now() + 300_000,
        attempts: 0,
      });

      const isSandbox = !process.env.SMS_PROVIDER_KEY && process.env.NODE_ENV !== "production";
      return json(res, 200, {
        ok: true,
        maskedPhone: `+91-XXXXXX${digits.slice(-4)}`,
        ...(isSandbox ? { sandboxOtp: code } : {}),
      });
    }

    if (req.method === "POST" && pathname === "/api/otp/verify") {
      if (!checkIpRateLimit(req, 15, "otp_verify")) {
        return json(res, 429, { ok: false, reason: "Too many verification attempts from this IP. Try again shortly." });
      }
      const body = await readBody<{ token: string; code: string; handle?: string; city?: string }>(req);
      const entry = pendingOtps.get(body.token);
      if (!entry || entry.expiresAt < Date.now()) {
        pendingOtps.delete(body.token);
        return json(res, 400, { ok: false, reason: "OTP expired or not requested." });
      }
      entry.attempts += 1;
      if (entry.attempts > 5) {
        pendingOtps.delete(body.token);
        return json(res, 429, { ok: false, reason: "Too many invalid attempts. Request a new OTP." });
      }
      const provided = String(body.code ?? "").trim();
      const a = Buffer.from(provided);
      const b = Buffer.from(entry.code);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return json(res, 400, { ok: false, reason: "Invalid 6-digit OTP code." });
      }

      pendingOtps.delete(body.token);
      const user = getOrCreateUser(body.token, body.city);
      const cleanCity = body.city?.trim().slice(0, 32) || user.city;
      const cleanState = resolveStateForCity(cleanCity);
      const cleanHandle =
        body.handle?.trim().replace(/[^a-zA-Z0-9_]/g, "").slice(0, 20) ||
        `Verified_${entry.phone.slice(-4)}`;
      const masked = `+91-XXXXXX${entry.phone.slice(-4)}`;
      const phoneHash = hmacIntegrity("phone", entry.phone);

      db.prepare(
        `UPDATE users SET tier = 'verified', phone_masked = ?, phone_hash = ?, handle = ?, city = ?, state = ?, badge = 'Verified Human (1.0x)', accuracy_pct = MAX(accuracy_pct, 78.0) WHERE token = ?`,
      ).run(masked, phoneHash, cleanHandle, cleanCity, cleanState, user.token);

      db.prepare(
        "UPDATE ballots SET trust_tier = 'verified', weight = 1.0, city = ?, state = ? WHERE voter_token = ?",
      ).run(cleanCity, cleanState, user.token);
      awardUserBadge(user.token, "OTP Verified", false);
      invalidateMarketCache();

      broadcastSse("verified", { handle: cleanHandle, at: Date.now() });
      return json(res, 200, { ok: true, user: getOrCreateUser(user.token) });
    }

    // --- DEBATES & REACTIONS ---
    if (req.method === "POST" && pathname === "/api/debate") {
      if (!checkIpRateLimit(req, 20, "debate")) {
        return json(res, 429, { ok: false, reason: "Rate limit exceeded for debate posts. Please wait a minute." });
      }
      const body = await readBody<{
        marketId: string;
        token: string;
        outcomeId: string;
        body: string;
      }>(req);
      if (
        !body.marketId ||
        !/^[a-zA-Z0-9_-]{1,80}$/.test(body.marketId) ||
        !body.outcomeId ||
        !/^[a-zA-Z0-9_-]{1,64}$/.test(body.outcomeId) ||
        !body.body?.trim()
      ) {
        return json(res, 400, { ok: false, reason: "Valid market, outcome, and rationale are required." });
      }
      if (containsProhibitedContent(body.body)) {
        return json(res, 400, { ok: false, reason: "Blocked by community safety guard." });
      }
      const validOutcome = db
        .prepare("SELECT 1 FROM outcomes WHERE market_id = ? AND id = ?")
        .get(body.marketId, body.outcomeId);
      if (!validOutcome) {
        return json(res, 400, { ok: false, reason: "Outcome does not belong to the specified market." });
      }
      const user = getOrCreateUser(body.token);
      db.prepare(
        `INSERT INTO debates (market_id, handle, badge, accuracy_pct, tier, outcome_id, body, upvotes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      ).run(
        body.marketId,
        user.handle,
        user.badge,
        user.accuracyPct,
        user.tier,
        body.outcomeId,
        body.body.trim().slice(0, 400),
        Date.now(),
      );
      invalidateMarketCache(body.marketId);
      broadcastSse("debate", { marketId: body.marketId, handle: user.handle });
      return json(res, 200, { ok: true });
    }

    if (req.method === "POST" && pathname === "/api/react") {
      if (!checkIpRateLimit(req, 45, "react")) {
        return json(res, 429, { ok: false, reason: "Too many reactions in a short window." });
      }
      const body = await readBody<{ marketId: string; emoji: string }>(req);
      if (
        !body.marketId ||
        !/^[a-zA-Z0-9_-]{1,80}$/.test(body.marketId) ||
        typeof body.emoji !== "string" ||
        body.emoji.trim().length === 0 ||
        body.emoji.length > 16
      ) {
        return json(res, 400, { ok: false, reason: "Invalid reaction payload." });
      }
      const updateResult = db
        .prepare("UPDATE reactions SET count = count + 1 WHERE market_id = ? AND emoji = ?")
        .run(body.marketId, body.emoji.trim());
      const updated = db
        .prepare("SELECT emoji, label, count FROM reactions WHERE market_id = ? ORDER BY count DESC")
        .all(body.marketId);
      if (updateResult.changes > 0) {
        invalidateMarketCache(body.marketId);
        broadcastSse("reaction", { marketId: body.marketId, reactions: updated });
      }
      return json(res, 200, { ok: true, reactions: updated });
    }

    // --- NEWS & FACT-CHECK ---
    if (req.method === "GET" && pathname === "/api/news") {
      const marketId = url.searchParams.get("marketId") ?? "up-election-2027";
      const q = (url.searchParams.get("q") ?? "").slice(0, 200);
      const includeGrounding = url.searchParams.get("ground") === "1";
      const forceRefresh = url.searchParams.get("refresh") === "1";
      if ((includeGrounding || forceRefresh) && !checkIpRateLimit(req, 15, "news_grounding")) {
        return json(res, 429, { error: "Rate limit exceeded for live news grounding refresh." });
      }
      const detail = getMarketDetail(marketId);
      if (!detail) return json(res, 404, { error: "Market not found" });
      const sorted = [...detail.market.outcomes].sort((a, b) => b.pct - a.pct);
      const leader = sorted[0];
      const result = await runFactCheck({
        marketId,
        marketQuestion: detail.market.question,
        leaderLabel: detail.market.blackoutMasked ? "Masked (Sec. 126)" : (leader?.label ?? "Leader"),
        leaderPct: detail.market.blackoutMasked ? 0 : (leader?.pct ?? 50),
        superLeaderPct: detail.market.blackoutMasked ? 0 : (leader?.superPct ?? 50),
        oracleName: detail.market.resolutionOracle,
        oracleRule: detail.market.resolutionRule,
        queryText: q,
        includeGrounding,
        forceRefresh,
      });
      return json(res, 200, result);
    }

    // --- LIVE GOOGLE SEARCH GROUNDING (gemini-4-hydrogen + googleSearch) ---
    if (req.method === "POST" && pathname === "/api/search-grounding") {
      if (!checkIpRateLimit(req, 15, "search_grounding")) {
        return json(res, 429, { ok: false, error: "Rate limit exceeded for search grounding requests." });
      }
      const body = await readBody<{
        marketId?: string;
        query?: string;
        refresh?: boolean;
      }>(req);
      const marketId = (body.marketId ?? "up-election-2027").trim();
      const detail = getMarketDetail(marketId);
      if (!detail) return json(res, 404, { ok: false, error: "Market not found" });

      const outcome = await fetchSearchGroundedBrief({
        marketId,
        question: detail.market.question,
        oracleName: detail.market.resolutionOracle,
        oracleRule: detail.market.resolutionRule,
        queryText: (body.query ?? "").slice(0, 200),
        forceRefresh: Boolean(body.refresh),
      });

      if (!outcome.brief) {
        return json(res, 502, {
          ok: false,
          error: outcome.error || "Could not retrieve Google Search grounding brief.",
        });
      }

      return json(res, 200, { ok: true, brief: outcome.brief });
    }

    // --- SPONSORED CAMPAIGNS (ADMIN AUTHENTICATED) ---
    if (req.method === "POST" && pathname === "/api/sponsored") {
      if (!requireAdmin(req, res)) return;
      const body = await readBody<{
        brandName: string;
        question: string;
        targetRegion: string;
        options: string[];
      }>(req);

      if (
        !body.brandName?.trim() ||
        !body.question?.trim() ||
        !Array.isArray(body.options) ||
        body.options.length < 2
      ) {
        return json(res, 400, { ok: false, reason: "Brand, question, and at least 2 options are required." });
      }

      const id = `sp-${Date.now().toString(36)}`;
      db.prepare(
        `INSERT INTO sponsored_campaigns (id, brand_name, question, target_region, budget_inr, created_at)
         VALUES (?, ?, ?, ?, 420000, ?)`,
      ).run(id, body.brandName.trim(), body.question.trim(), body.targetRegion || "Pan-India", Date.now());

      db.prepare(
        `INSERT INTO markets (id, category, question, blurb, closes_at, status, sponsored, sponsor, stake, league, is_hot_battle, resolution_oracle, resolution_rule, sybils_blocked, sort_order)
         VALUES (?, 'sponsored', ?, ?, ?, 'open', 1, ?, 25, 'Ask India Pulse', 0, 'Verified Consumer Pulse Panel', 'Aggregates 1-person-1-vote responses across target regions.', 0, 40)`,
      ).run(
        id,
        body.question.trim(),
        `Sponsored Ask India survey in ${body.targetRegion || "Pan-India"} by ${body.brandName.trim()}.`,
        new Date(Date.now() + 14 * 86400_000).toISOString(),
        body.brandName.trim(),
      );

      const colors = ["#0d9488", "#ea580c", "#0284c7", "#d97706"];
      body.options.slice(0, 4).forEach((opt, idx) => {
        db.prepare(
          "INSERT INTO outcomes (market_id, id, label, color, sort_order) VALUES (?, ?, ?, ?, ?)",
        ).run(id, `opt-${idx + 1}`, opt.trim(), colors[idx % colors.length], idx + 1);
      });

      db.prepare("INSERT INTO reactions (market_id, emoji, label, count) VALUES (?, '🔥', 'Momentum Shift', 1)").run(id);
      db.prepare("INSERT INTO reactions (market_id, emoji, label, count) VALUES (?, '📊', 'Data Drop', 1)").run(id);

      invalidateMarketCache();
      broadcastSse("market_created", { marketId: id });
      return json(res, 200, { ok: true, marketId: id });
    }

    // --- ANONYMOUS PUBLIC WALL (12-BIT PoW) ---
    if (req.method === "GET" && pathname === "/api/wall") {
      const marketId = url.searchParams.get("marketId") || undefined;
      const verifiedOnly = url.searchParams.get("verifiedOnly") === "1";
      const sort = url.searchParams.get("sort") === "calibrated" ? "calibrated" : "latest";
      return json(res, 200, { posts: getWallPosts(marketId, verifiedOnly, sort) });
    }

    if (req.method === "GET" && pathname === "/api/social-pulse") {
      const marketId = url.searchParams.get("marketId") || undefined;
      const scopeParam = url.searchParams.get("scope") === "community" ? "community" : "market";
      if (marketId && !/^[a-zA-Z0-9_-]{1,80}$/.test(marketId)) {
        return json(res, 400, { error: "Invalid marketId" });
      }
      return json(res, 200, getSocialPulse(marketId, scopeParam));
    }

    if (req.method === "POST" && pathname === "/api/wall") {
      const body = await readBody<{
        token: string;
        marketId?: string | null;
        attachMyCall?: boolean;
        tone?: WallPost["tone"];
        body: string;
        nonce: number;
      }>(req);

      if (!body.token || !body.body?.trim() || typeof body.nonce !== "number") {
        return json(res, 400, { ok: false, reason: "Thought cannot be empty." });
      }
      if (containsProhibitedContent(body.body)) {
        return json(res, 400, {
          ok: false,
          reason: "Blocked by Community Standards guard (hate speech / violence prohibited).",
        });
      }

      const powInput = `wall:${body.token}:${body.nonce}`;
      const digest = crypto.createHash("sha256").update(powInput).digest("hex");
      if (!digest.startsWith("000")) {
        return json(res, 403, { ok: false, reason: "Anti-Spam 12-bit PoW failed." });
      }

      const now = Date.now();
      const lastAt = wallCooldown.get(body.token) ?? 0;
      if (now - lastAt < 8000) {
        return json(res, 429, {
          ok: false,
          reason: "Slow-Mode Shield: Please wait 8 seconds between anonymous wall posts.",
        });
      }

      const norm = normalizeSlogan(body.body);
      if (norm.length >= 12) {
        const dup = db
          .prepare("SELECT id FROM wall_posts WHERE normalized_body = ? AND created_at > ? LIMIT 1")
          .get(norm, now - 60_000);
        if (dup) {
          if (body.marketId) {
            db.prepare("UPDATE markets SET sybils_blocked = sybils_blocked + 1 WHERE id = ?").run(
              body.marketId,
            );
          }
          return json(res, 429, {
            ok: false,
            reason: "Duplicate Slogan Shield: Identical copy-paste slogan throttled for 60s.",
          });
        }
      }

      wallCooldown.set(body.token, now);
      const user = getOrCreateUser(body.token);
      let outcomeId: string | null = null;
      if (body.attachMyCall && body.marketId) {
        const ballot = db
          .prepare("SELECT outcome_id FROM ballots WHERE market_id = ? AND voter_token = ?")
          .get(body.marketId, user.token) as { outcome_id: string } | undefined;
        if (ballot) outcomeId = ballot.outcome_id;
      }

      const credibilityTag =
        user.tier === "verified"
          ? user.accuracyPct >= 85
            ? "Top 5% Calibrated Voice"
            : "Verified Human (1.0x)"
          : "Anonymous Citizen";

      const accRank = user.tier === "verified" ? user.accuracyPct : 55.0;
      const badgeUpdate = awardUserBadge(user.token, "Wall Voice", false);

      db.prepare(
        `INSERT INTO wall_posts (market_id, outcome_id, city, trust_tier, credibility_tag, accuracy_rank, author_badges, streak_days, is_pinned_pulse, group_name, normalized_body, tone, body, agree_count, sharp_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?, 1, 0, ?)`,
      ).run(
        body.marketId || null,
        outcomeId,
        user.city || "India",
        user.tier,
        credibilityTag,
        accRank,
        JSON.stringify(badgeUpdate.badges.slice(0, 3)),
        badgeUpdate.streakDays,
        norm,
        body.tone ?? "open",
        body.body.trim().slice(0, 500),
        now,
      );

      await recordNeonLiveEvent({
        eventType: "wall_post",
        marketId: body.marketId || "global",
        outcomeId,
        city: user.city || "India",
        actorLabel: credibilityTag,
        summary: body.body.trim().slice(0, 180),
      }).catch(() => {});

      broadcastSse("wall_post", { marketId: body.marketId || null, at: now });
      return json(res, 200, { ok: true, posts: getWallPosts() });
    }

    if (req.method === "POST" && /^\/api\/wall\/\d+\/react$/.test(pathname)) {
      const postId = Number(pathname.split("/")[3]);
      const body = await readBody<{ kind: "agree" | "sharp" | "flag" }>(req);
      if (body.kind === "sharp") {
        db.prepare("UPDATE wall_posts SET sharp_count = sharp_count + 1 WHERE id = ?").run(postId);
      } else if (body.kind === "flag") {
        db.prepare("UPDATE wall_posts SET flag_count = flag_count + 1 WHERE id = ?").run(postId);
      } else {
        db.prepare("UPDATE wall_posts SET agree_count = agree_count + 1 WHERE id = ?").run(postId);
      }
      broadcastSse("wall_post", { postId, kind: body.kind, at: Date.now() });
      return json(res, 200, { ok: true });
    }

    // --- COMMUNITY GROUPS & MASKED ROOMS ---
    if (req.method === "GET" && pathname === "/api/groups") {
      const token = url.searchParams.get("token") ?? undefined;
      return json(res, 200, { groups: getGroups(token) });
    }

    if (req.method === "POST" && pathname === "/api/groups") {
      const body = await readBody<{
        token: string;
        name: string;
        topic: string;
        description: string;
        isPrivate?: boolean;
        isBurnRoom?: boolean;
        marketId?: string | null;
      }>(req);

      if (!body.token || !body.name?.trim() || !body.description?.trim()) {
        return json(res, 400, { ok: false, reason: "Group name and description are required." });
      }

      const user = getOrCreateUser(body.token);
      const groupId = `grp-${Date.now().toString(36)}`;
      const inviteCode = body.isPrivate ? crypto.randomBytes(3).toString("hex").toUpperCase() : null;
      const roomMask = deriveRoomMask(groupId, user.token);
      const now = Date.now();
      const expiresAt = body.isBurnRoom ? now + 86400_000 : null;

      db.prepare(
        `INSERT INTO groups (id, name, topic, description, is_private, is_burn_room, expires_at, invite_code, market_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        groupId,
        body.name.trim().slice(0, 60),
        body.topic?.trim() || "General",
        body.description.trim().slice(0, 200),
        body.isPrivate ? 1 : 0,
        body.isBurnRoom ? 1 : 0,
        expiresAt,
        inviteCode,
        body.marketId || null,
        now,
      );

      db.prepare("INSERT INTO group_members (group_id, voter_token, room_mask, joined_at) VALUES (?, ?, ?, ?)").run(
        groupId,
        user.token,
        roomMask,
        now,
      );

      db.prepare(
        `INSERT INTO group_messages (group_id, room_mask, trust_tier, market_id, body, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(
        groupId,
        roomMask,
        user.tier,
        body.marketId || null,
        body.isBurnRoom
          ? "24h Burn Room active. All messages auto-purge after 24 hours; zero usernames."
          : "Room created. All members speak safely behind rotating per-room masks (no usernames).",
        now,
      );

      broadcastSse("group_created", { groupId });
      return json(res, 200, { ok: true, groupId, inviteCode, roomMask, groups: getGroups(user.token) });
    }

    if (req.method === "POST" && /^\/api\/groups\/[^/]+\/publish-pulse$/.test(pathname)) {
      const groupId = pathname.split("/")[3];
      const body = await readBody<{ token: string; summary: string; marketId?: string | null }>(req);
      if (!body.summary?.trim()) {
        return json(res, 400, { ok: false, reason: "Group consensus summary is required." });
      }
      const grp = db.prepare("SELECT name, market_id FROM groups WHERE id = ?").get(groupId) as
        | { name: string; market_id: string | null }
        | undefined;
      if (!grp) return json(res, 404, { ok: false, reason: "Group not found." });
      const user = getOrCreateUser(body.token || "guest");
      const now = Date.now();
      db.prepare(
        `INSERT INTO wall_posts (market_id, outcome_id, city, trust_tier, credibility_tag, accuracy_rank, is_pinned_pulse, group_name, normalized_body, tone, body, agree_count, sharp_count, created_at)
         VALUES (?, NULL, ?, ?, ?, ?, 1, ?, ?, 'insight', ?, 1, 1, ?)`,
      ).run(
        body.marketId || grp.market_id || null,
        user.city || "India",
        user.tier,
        `${grp.name} · Group Consensus`,
        Math.max(80, user.accuracyPct),
        grp.name,
        normalizeSlogan(body.summary),
        `Group Consensus Summary: ${body.summary.trim().slice(0, 320)}`,
        now,
      );
      broadcastSse("wall_post", { pinned: true, groupName: grp.name, at: now });
      return json(res, 200, { ok: true });
    }

    if (req.method === "POST" && /^\/api\/groups\/[^/]+\/join$/.test(pathname)) {
      const groupId = pathname.split("/")[3];
      const body = await readBody<{ token: string; inviteCode?: string }>(req);
      const grp = db.prepare("SELECT is_private, invite_code FROM groups WHERE id = ?").get(groupId) as
        | { is_private: number; invite_code: string | null }
        | undefined;
      if (!grp) return json(res, 404, { ok: false, reason: "Group not found." });
      if (grp.is_private === 1 && grp.invite_code && body.inviteCode?.trim().toUpperCase() !== grp.invite_code) {
        return json(res, 403, { ok: false, reason: "Invalid private room invite code." });
      }
      const user = getOrCreateUser(body.token);
      const roomMask = deriveRoomMask(groupId, user.token);
      db.prepare("INSERT OR IGNORE INTO group_members (group_id, voter_token, room_mask, joined_at) VALUES (?, ?, ?, ?)").run(
        groupId,
        user.token,
        roomMask,
        Date.now(),
      );
      return json(res, 200, { ok: true, roomMask, groups: getGroups(user.token) });
    }

    if (req.method === "GET" && /^\/api\/groups\/[^/]+\/messages$/.test(pathname)) {
      purgeExpiredBurnRooms();
      const groupId = pathname.split("/")[3];
      const messages = db
        .prepare(
          `SELECT id, group_id as groupId, room_mask as roomMask, trust_tier as trustTier, market_id as marketId, body, created_at as createdAt
           FROM group_messages WHERE group_id = ? ORDER BY created_at ASC LIMIT 80`,
        )
        .all(groupId) as GroupMessage[];
      return json(res, 200, { messages });
    }

    if (req.method === "POST" && /^\/api\/groups\/[^/]+\/messages$/.test(pathname)) {
      const groupId = pathname.split("/")[3];
      const body = await readBody<{ token: string; body: string; marketId?: string | null }>(req);
      if (!body.token || !body.body?.trim()) {
        return json(res, 400, { ok: false, reason: "Message cannot be empty." });
      }
      if (containsProhibitedContent(body.body)) {
        return json(res, 400, { ok: false, reason: "Message blocked by safety guard." });
      }
      const user = getOrCreateUser(body.token);
      let member = db
        .prepare("SELECT room_mask FROM group_members WHERE group_id = ? AND voter_token = ?")
        .get(groupId, user.token) as { room_mask: string } | undefined;

      if (!member) {
        const grp = db.prepare("SELECT is_private FROM groups WHERE id = ?").get(groupId) as
          | { is_private: number }
          | undefined;
        if (!grp) return json(res, 404, { ok: false, reason: "Group not found." });
        if (grp.is_private === 1) {
          return json(res, 403, { ok: false, reason: "Join this private room with an invite code first." });
        }
        const roomMask = deriveRoomMask(groupId, user.token);
        db.prepare("INSERT OR IGNORE INTO group_members (group_id, voter_token, room_mask, joined_at) VALUES (?, ?, ?, ?)").run(
          groupId,
          user.token,
          roomMask,
          Date.now(),
        );
        member = { room_mask: roomMask };
      }

      const now = Date.now();
      db.prepare(
        `INSERT INTO group_messages (group_id, room_mask, trust_tier, market_id, body, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(groupId, member.room_mask, user.tier, body.marketId || null, body.body.trim().slice(0, 400), now);

      broadcastSse("group_msg", { groupId, at: now });
      return json(res, 200, { ok: true });
    }

    if (req.method === "GET" && /^\/api\/groups\/[^/]+\/leaderboard$/.test(pathname)) {
      const groupId = pathname.split("/")[3];
      const token = url.searchParams.get("token") ?? "";
      const rows = db
        .prepare(
          `SELECT gm.room_mask, gm.voter_token, u.tier, u.accuracy_pct, u.streak_days,
                  (SELECT COUNT(*) FROM ballots b WHERE b.voter_token = gm.voter_token) as calls_cnt
           FROM group_members gm
           LEFT JOIN users u ON u.token = gm.voter_token
           WHERE gm.group_id = ?
           ORDER BY COALESCE(u.accuracy_pct, 72.5) DESC`,
        )
        .all(groupId) as Array<{
        room_mask: string;
        voter_token: string;
        tier: "guest" | "verified" | null;
        accuracy_pct: number | null;
        streak_days: number | null;
        calls_cnt: number;
      }>;

      const list: GroupLeaderboardMember[] = rows.map((r) => ({
        roomMask: r.room_mask,
        trustTier: r.tier ?? "guest",
        accuracyPct: Math.round((r.accuracy_pct ?? 72.5) * 10) / 10,
        callsCount: r.calls_cnt,
        streakDays: r.streak_days ?? 1,
        isMe: r.voter_token === token,
      }));
      return json(res, 200, { members: list });
    }

    // --- UP CONSTITUENCIES ---
    if (req.method === "GET" && pathname === "/api/constituencies") {
      const marketId = url.searchParams.get("marketId") ?? "up-election-2027";
      const token = url.searchParams.get("token") ?? "";
      const rows = db
        .prepare(
          `SELECT constituency_id, outcome_id, SUM(weight) as w_sum, COUNT(*) as cnt
           FROM constituency_votes WHERE market_id = ?
           GROUP BY constituency_id, outcome_id`,
        )
        .all(marketId) as Array<{ constituency_id: string; outcome_id: string; w_sum: number; cnt: number }>;

      const myMap = new Map<string, string>();
      if (token) {
        const mine = db
          .prepare("SELECT constituency_id, outcome_id FROM constituency_votes WHERE market_id = ? AND voter_token = ?")
          .all(marketId, token) as Array<{ constituency_id: string; outcome_id: string }>;
        for (const r of mine) myMap.set(r.constituency_id, r.outcome_id);
      }

      const seats: ConstituencySeat[] = UP_CONSTITUENCIES.map((s) => {
        const seatRows = rows.filter((r) => r.constituency_id === s.id);
        const totalW = seatRows.reduce((acc, r) => acc + Number(r.w_sum || 0), 0);
        const totalVotes = seatRows.reduce((acc, r) => acc + Number(r.cnt || 0), 0);
        const shares: Record<string, number> = {};
        let leaderId = "bjp";
        let best = -1;
        for (const r of seatRows) {
          const pct = totalW > 0 ? Math.round((Number(r.w_sum) / totalW) * 1000) / 10 : 0;
          shares[r.outcome_id] = pct;
          if (pct > best) {
            best = pct;
            leaderId = r.outcome_id;
          }
        }
        return {
          id: s.id,
          seatNo: s.seatNo,
          name: s.name,
          zone: s.zone,
          district: s.district,
          totalVotes,
          shares,
          leaderId,
          myVoteId: myMap.get(s.id) ?? null,
        };
      });
      return json(res, 200, { seats });
    }

    if (req.method === "POST" && pathname === "/api/constituencies/vote") {
      const body = await readBody<{
        constituencyId: string;
        marketId?: string;
        outcomeId: string;
        token: string;
      }>(req);
      if (!body.constituencyId || !body.outcomeId || !body.token) {
        return json(res, 400, { ok: false, reason: "Missing constituency vote fields." });
      }
      const user = getOrCreateUser(body.token);
      const marketId = body.marketId || "up-election-2027";
      const weight = user.tier === "verified" ? 1.0 : 0.5;
      db.prepare(
        `INSERT INTO constituency_votes (constituency_id, market_id, outcome_id, voter_token, weight, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(constituency_id, voter_token) DO UPDATE SET outcome_id = excluded.outcome_id, weight = excluded.weight`,
      ).run(body.constituencyId, marketId, body.outcomeId, user.token, weight, Date.now());
      broadcastSse("constituency_tick", { constituencyId: body.constituencyId, outcomeId: body.outcomeId });
      return json(res, 200, { ok: true });
    }

    // --- VERIFIABLE CALIBRATION LEDGER (DATABASE-BACKED, NO FABRICATED CLAIMS) ---
    if (req.method === "GET" && (pathname === "/api/ledger" || pathname === "/api/comparator")) {
      return json(res, 200, { records: getCalibrationLedger() });
    }

    // --- ECI SECTION 126 48-HOUR BLACKOUT TOGGLE (ADMIN AUTHENTICATED, TRUE TALLY MASKING) ---
    if (req.method === "POST" && /^\/api\/markets\/[^/]+\/blackout$/.test(pathname)) {
      if (!requireAdmin(req, res)) return;
      const marketId = pathname.split("/")[3];
      const body = await readBody<{ active: boolean }>(req);
      db.prepare("UPDATE markets SET blackout_active = ? WHERE id = ?").run(body.active ? 1 : 0, marketId);
      invalidateMarketCache(marketId);
      broadcastSse("blackout", { marketId, blackoutActive: Boolean(body.active), at: Date.now() });
      return json(res, 200, { ok: true, blackoutActive: Boolean(body.active) });
    }

    // --- CSV / JSON DATA EXPORT (Historical Consensus + City Breakdown) ---
    if (req.method === "GET" && pathname.startsWith("/api/export/")) {
      const id = pathname.replace("/api/export/", "").trim();
      const format = url.searchParams.get("format") ?? "csv";
      const dataset = url.searchParams.get("dataset") ?? "history";
      const rawTf = (url.searchParams.get("tf") ?? "24H").toUpperCase();
      const tf: ChartTimeframe =
        rawTf === "1H" || rawTf === "6H" || rawTf === "24H" || rawTf === "ALL" ? rawTf : "24H";

      const detail = getMarketDetail(id, undefined, tf);
      if (!detail) return json(res, 404, { error: "Market not found" });
      if (detail.market.blackoutMasked) {
        return json(res, 403, { error: "Export paused during ECI Section 126 blackout." });
      }

      const safeId = sanitizeFilename(id);

      if (format === "json") {
        res.writeHead(200, {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="${safeId}-consensus-${tf.toLowerCase()}.json"`,
        });
        return res.end(
          JSON.stringify(
            {
              market: detail.market,
              timeframe: tf,
              chart: detail.chart,
              demographics: detail.demographics,
              cities: detail.cities,
            },
            null,
            2,
          ),
        );
      }

      if (dataset === "cities") {
        const headers = [
          "City",
          "State",
          "TotalVotes",
          "VerifiedPct",
          "DominantOutcome",
          "DivergencePct",
        ];
        const rows = detail.cities.map((c) =>
          [
            c.city,
            c.state,
            c.totalVotes,
            c.verifiedSharePct,
            c.dominantOutcomeId,
            c.divergencePct,
          ]
            .map(escapeCsvCell)
            .join(","),
        );
        res.writeHead(200, {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${safeId}-city-sentiment.csv"`,
        });
        return res.end("\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n") + "\r\n");
      }

      const historyCsv = buildConsensusHistoryCsv({
        marketId: detail.market.id,
        question: detail.market.question,
        timeframe: tf,
        outcomes: detail.market.outcomes,
        points: detail.chart,
      });
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeId}-consensus-${tf.toLowerCase()}.csv"`,
      });
      return res.end("\uFEFF" + historyCsv);
    }

    // --- ASK INDIA: COMMUNITY CUSTOM POLL REQUESTS & POPULARITY VOTING ---
    const ASK_INDIA_THRESHOLD = 25;
    const ASK_INDIA_ALLOWED_CATEGORIES = new Set([
      "elections",
      "states",
      "economy",
      "cricket",
      "football",
      "shares",
      "academic",
      "world",
    ]);

    const listAskIndiaQuestions = (viewerToken: string) => {
      const rows = db
        .prepare(
          `
          SELECT
            q.id,
            q.question,
            q.category,
            q.options_json,
            q.author_handle,
            q.author_city,
            q.base_votes,
            q.created_at,
            (SELECT COUNT(*) FROM ask_india_votes v WHERE v.question_id = q.id) AS live_votes,
            EXISTS(
              SELECT 1 FROM ask_india_votes v2
              WHERE v2.question_id = q.id AND v2.voter_token = ?
            ) AS my_voted
          FROM ask_india_questions q
          ORDER BY (q.base_votes + live_votes) DESC, q.created_at DESC
          LIMIT 60
        `,
        )
        .all(viewerToken) as Array<{
        id: string;
        question: string;
        category: string;
        options_json: string;
        author_handle: string;
        author_city: string;
        base_votes: number;
        created_at: number;
        live_votes: number;
        my_voted: number;
      }>;

      return rows.map((r) => {
        let parsedOptions: string[] = ["Yes", "No", "Undecided"];
        try {
          const arr = JSON.parse(r.options_json);
          if (Array.isArray(arr) && arr.length >= 2) {
            parsedOptions = arr.map((x) => String(x)).slice(0, 4);
          }
        } catch {
          // fallback to defaults
        }
        const totalVotes = Number(r.base_votes) + Number(r.live_votes);
        return {
          id: r.id,
          question: r.question,
          category: ASK_INDIA_ALLOWED_CATEGORIES.has(r.category) ? r.category : "elections",
          options: parsedOptions,
          authorHandle: r.author_handle,
          authorCity: r.author_city,
          votes: totalVotes,
          threshold: ASK_INDIA_THRESHOLD,
          isTopRequested: totalVotes >= ASK_INDIA_THRESHOLD,
          myVoted: Boolean(r.my_voted),
          createdAt: Number(r.created_at),
        };
      });
    };

    if (req.method === "GET" && pathname === "/api/ask-india") {
      const rawToken = (url.searchParams.get("token") ?? "").trim();
      const viewerToken = /^[a-zA-Z0-9_-]{8,64}$/.test(rawToken) ? rawToken : "";
      return json(res, 200, {
        ok: true,
        threshold: ASK_INDIA_THRESHOLD,
        questions: listAskIndiaQuestions(viewerToken),
      });
    }

    if (req.method === "POST" && pathname === "/api/ask-india") {
      if (!checkIpRateLimit(req, 8, "ask_india_create")) {
        return json(res, 429, { error: "Too many poll submissions. Please wait a minute." });
      }
      const body = await readBody<{
        token?: string;
        question?: string;
        category?: string;
        options?: string[];
        nonce?: number;
        deviceSignal?: string;
      }>(req);

      const voterToken = (body.token ?? "").trim();
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(voterToken)) {
        return json(res, 400, { error: "Valid session token is required." });
      }

      if (typeof body.nonce !== "number" || !Number.isFinite(body.nonce)) {
        return json(res, 403, { error: "Anti-Spam 12-bit Proof-of-Work nonce is required." });
      }
      {
        const digest = crypto
          .createHash("sha256")
          .update(`ask:create:${voterToken}:${body.nonce}`)
          .digest("hex");
        if (!digest.startsWith("000")) {
          return json(res, 403, { error: "Anti-Spam 12-bit Proof-of-Work verification failed." });
        }
      }

      const cleanQuestion = (body.question ?? "").replace(/\s+/g, " ").trim();
      if (cleanQuestion.length < 12 || cleanQuestion.length > 160) {
        return json(res, 400, {
          error: "Question must be between 12 and 160 characters.",
        });
      }

      const rawCategory = (body.category ?? "elections").trim().toLowerCase();
      const category = ASK_INDIA_ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : "elections";

      const rawOptions = Array.isArray(body.options) ? body.options : [];
      const sanitizedOptions = rawOptions
        .map((o) => String(o ?? "").replace(/\s+/g, " ").trim().slice(0, 42))
        .filter((o) => o.length >= 1);
      const uniqueOptions = Array.from(new Set(sanitizedOptions)).slice(0, 4);
      const finalOptions = uniqueOptions.length >= 2 ? uniqueOptions : ["Yes", "No", "Undecided"];

      if (containsProhibitedContent(`${cleanQuestion} ${finalOptions.join(" ")}`)) {
        return json(res, 400, {
          error: "Question contains restricted or unsafe terms. Please revise neutrally.",
        });
      }

      const author = getOrCreateUser(voterToken);
      const newId = `ask-${crypto.randomBytes(6).toString("hex")}`;
      const createdAt = Date.now();
      const ipHash = hmacIntegrity("ip", normalizeClientIp(getClientIp(req)));
      const cleanDev = sanitizeDeviceSignal(body.deviceSignal);
      const deviceHash = cleanDev ? hmacIntegrity("dev", cleanDev) : null;

      db.prepare(
        `
        INSERT INTO ask_india_questions
          (id, voter_token, author_handle, author_city, category, question, options_json, base_votes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
      `,
      ).run(
        newId,
        voterToken,
        author.handle,
        author.city || "India",
        category,
        cleanQuestion,
        JSON.stringify(finalOptions),
        createdAt,
      );

      // Author automatically casts the opening upvote
      db.prepare(
        `
        INSERT OR IGNORE INTO ask_india_votes (question_id, voter_token, ip_hash, device_hash, created_at)
        VALUES (?, ?, ?, ?, ?)
      `,
      ).run(newId, voterToken, ipHash, deviceHash, createdAt);

      const questions = listAskIndiaQuestions(voterToken);
      const created = questions.find((q) => q.id === newId) ?? null;
      return json(res, 201, {
        ok: true,
        threshold: ASK_INDIA_THRESHOLD,
        question: created,
        questions,
      });
    }

    if (req.method === "POST" && pathname === "/api/ask-india/vote") {
      if (!checkIpRateLimit(req, 40, "ask_india_vote")) {
        return json(res, 429, { error: "Voting too fast. Please pause briefly." });
      }
      const body = await readBody<{
        token?: string;
        questionId?: string;
        nonce?: number;
        deviceSignal?: string;
      }>(req);
      const voterToken = (body.token ?? "").trim();
      const questionId = (body.questionId ?? "").trim();

      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(voterToken)) {
        return json(res, 400, { error: "Valid session token is required." });
      }
      if (!/^[a-zA-Z0-9_-]{4,64}$/.test(questionId)) {
        return json(res, 400, { error: "Invalid question ID." });
      }

      if (typeof body.nonce !== "number" || !Number.isFinite(body.nonce)) {
        return json(res, 403, { error: "Anti-Spam 12-bit Proof-of-Work nonce is required." });
      }
      {
        const digest = crypto
          .createHash("sha256")
          .update(`ask:${questionId}:${voterToken}:${body.nonce}`)
          .digest("hex");
        if (!digest.startsWith("000")) {
          return json(res, 403, { error: "Anti-Spam 12-bit Proof-of-Work verification failed." });
        }
      }

      const exists = db
        .prepare("SELECT id FROM ask_india_questions WHERE id = ?")
        .get(questionId) as { id: string } | undefined;
      if (!exists) {
        return json(res, 404, { error: "Requested poll question not found." });
      }

      const voter = getOrCreateUser(voterToken);
      const ipHash = hmacIntegrity("ip", normalizeClientIp(getClientIp(req)));
      const cleanDev = sanitizeDeviceSignal(body.deviceSignal);
      const deviceHash = cleanDev ? hmacIntegrity("dev", cleanDev) : null;

      const already = db
        .prepare(
          "SELECT 1 as found FROM ask_india_votes WHERE question_id = ? AND voter_token = ?",
        )
        .get(questionId, voterToken) as { found: number } | undefined;

      if (already) {
        db.prepare(
          "DELETE FROM ask_india_votes WHERE question_id = ? AND voter_token = ?",
        ).run(questionId, voterToken);
      } else {
        // Anti-Sybil guard: block token rotation from the same physical device or guest IP cluster
        if (voter.tier === "guest" && !voter.webauthnVerified) {
          if (deviceHash) {
            const sameDev = db
              .prepare(
                "SELECT COUNT(*) as cnt FROM ask_india_votes WHERE question_id = ? AND device_hash = ? AND voter_token != ?",
              )
              .get(questionId, deviceHash, voterToken) as { cnt: number };
            if (sameDev.cnt > 0) {
              return json(res, 409, {
                error:
                  "This device already upvoted this question. Verify your account if sharing a family device.",
              });
            }
          }
          const sameIp = db
            .prepare(
              "SELECT COUNT(*) as cnt FROM ask_india_votes WHERE question_id = ? AND ip_hash = ? AND voter_token != ?",
            )
            .get(questionId, ipHash, voterToken) as { cnt: number };
          if (sameIp.cnt >= 3) {
            return json(res, 429, {
              error:
                "Shared network limit reached (max 3 guest upvotes per IP on one question). Verify via Passkey or Account to upvote.",
            });
          }
        }

        db.prepare(
          "INSERT OR IGNORE INTO ask_india_votes (question_id, voter_token, ip_hash, device_hash, created_at) VALUES (?, ?, ?, ?, ?)",
        ).run(questionId, voterToken, ipHash, deviceHash, Date.now());
      }

      const questions = listAskIndiaQuestions(voterToken);
      const updated = questions.find((q) => q.id === questionId) ?? null;
      return json(res, 200, {
        ok: true,
        threshold: ASK_INDIA_THRESHOLD,
        question: updated,
        questions,
      });
    }

    // --- DYNAMIC SERVER-SIDE OPENGRAPH SOCIAL SHARE CARD (1200x630 SVG) ---
    if (req.method === "GET" && pathname.startsWith("/api/og/")) {
      const rawSlug = decodeURIComponent(pathname.slice("/api/og/".length)).replace(
        /\.(svg|png)$/i,
        "",
      );
      const safeMarketId = /^[a-zA-Z0-9_-]{2,80}$/.test(rawSlug) ? rawSlug : "pm-india-2029";
      const snap = computeSingleBaseMarket(safeMarketId) ?? computeSingleBaseMarket("pm-india-2029");
      if (!snap) {
        return json(res, 404, { error: "Market not found" });
      }
      const escapeXml = (s: string) =>
        s
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&apos;");
      const sorted = [...snap.outcomes].sort((a, b) => b.pct - a.pct).slice(0, 4);
      const barsXml = sorted
        .map((o, idx) => {
          const y = 260 + idx * 78;
          const barW = Math.max(28, Math.round((o.pct / 100) * 760));
          const partySuffix = o.party ? ` · ${o.party}` : "";
          return `
            <g transform="translate(72, ${y})">
              <text x="0" y="0" fill="#e8f4fa" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="800">${escapeXml(
                o.label,
              )}<tspan fill="#7a9bb0" font-size="18" font-weight="600">${escapeXml(
                partySuffix,
              )}</tspan></text>
              <text x="1056" y="0" text-anchor="end" fill="${escapeXml(
                o.color,
              )}" font-family="monospace" font-size="26" font-weight="800">${o.pct.toFixed(
                1,
              )}%</text>
              <rect x="0" y="14" width="1056" height="22" rx="11" fill="#152a3a" />
              <rect x="0" y="14" width="${barW}" height="22" rx="11" fill="${escapeXml(
                o.color,
              )}" />
            </g>
          `;
        })
        .join("\n");

      const svgCard = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#040d14" />
      <stop offset="100%" stop-color="#0f1f2c" />
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)" />
  <rect x="28" y="28" width="1144" height="574" rx="24" fill="#0a1620" stroke="#1c3548" stroke-width="2" />
  <text x="72" y="92" fill="#38bdf8" font-family="monospace" font-size="20" font-weight="800" letter-spacing="2">ORACLE ARENA · LIVE CIVIC CONSENSUS</text>
  <text x="1128" y="92" text-anchor="end" fill="#22d3ee" font-family="monospace" font-size="20" font-weight="700">${snap.verifiedPct}% VERIFIED · ${snap.totalRawVotes.toLocaleString(
        "en-IN",
      )} VOTES</text>
  <text x="72" y="156" fill="#e8f4fa" font-family="system-ui, -apple-system, sans-serif" font-size="36" font-weight="900">${escapeXml(
        snap.question.slice(0, 68),
      )}${snap.question.length > 68 ? "…" : ""}</text>
  <text x="72" y="196" fill="#7a9bb0" font-family="system-ui, -apple-system, sans-serif" font-size="20">${escapeXml(
        snap.league,
      )} · Zero-Money Brier &amp; Census MRP Consensus</text>
  ${barsXml}
  <text x="72" y="576" fill="#7a9bb0" font-family="monospace" font-size="17">12-bit SHA-256 PoW · ECDSA Hardware Integrity · ECI Sec 126 Compliant</text>
</svg>`;

      res.writeHead(200, {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=30",
        "X-Content-Type-Options": "nosniff",
      });
      return res.end(svgCard);
    }

    // --- SERVE STATIC PRODUCTION ASSETS (WITH STRICT PATH CONFINEMENT & DYNAMIC OG META INJECTION) ---
    const distDir = path.resolve(process.cwd(), "dist");
    if (fs.existsSync(distDir)) {
      const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
      const resolvedPath = path.resolve(distDir, rel);
      const isContained =
        resolvedPath === distDir || resolvedPath.startsWith(distDir + path.sep);
      const target =
        isContained && fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile()
          ? resolvedPath
          : path.join(distDir, "index.html");

      if (fs.existsSync(target) && fs.statSync(target).isFile()) {
        const ext = path.extname(target);
        const securityHeaders: Record<string, string> = {
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "strict-origin-when-cross-origin",
        };

        if (ext === ".html") {
          let html = fs.readFileSync(target, "utf8");
          const requestedPollId = (url.searchParams.get("poll") ?? "").trim();
          const pollSnap =
            (/^[a-zA-Z0-9_-]{2,80}$/.test(requestedPollId)
              ? computeSingleBaseMarket(requestedPollId)
              : null) ?? computeSingleBaseMarket("pm-india-2029");
          if (pollSnap) {
            const escAttr = (s: string) =>
              s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
            const top2 = [...pollSnap.outcomes]
              .sort((a, b) => b.pct - a.pct)
              .slice(0, 2)
              .map((o) => `${o.label} ${o.pct.toFixed(1)}%`)
              .join(" vs ");
            const dynamicTitle = `${pollSnap.question} · Oracle Arena`;
            const dynamicDesc = `Live Consensus (${pollSnap.totalRawVotes.toLocaleString(
              "en-IN",
            )} votes · ${pollSnap.verifiedPct}% verified): ${top2}. Cast your verified civic forecast.`;
            const ogImg = `/api/og/${encodeURIComponent(pollSnap.id)}.svg`;
            html = html
              .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escAttr(dynamicTitle)}</title>`)
              .replace(
                /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
                `<meta property="og:title" content="${escAttr(dynamicTitle)}" />`,
              )
              .replace(
                /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
                `<meta property="og:description" content="${escAttr(dynamicDesc)}" />`,
              )
              .replace(
                /<\/head>/i,
                `  <meta property="og:image" content="${escAttr(ogImg)}" />\n  <meta name="twitter:card" content="summary_large_image" />\n  <meta name="twitter:image" content="${escAttr(ogImg)}" />\n</head>`,
              );
          }
          res.writeHead(200, {
            ...securityHeaders,
            "Content-Type": "text/html; charset=utf-8",
          });
          return res.end(html);
        }

        const mime =
          ext === ".js"
            ? "application/javascript"
            : ext === ".css"
              ? "text/css"
              : ext === ".jpg" || ext === ".jpeg"
                ? "image/jpeg"
                : ext === ".png"
                  ? "image/png"
                  : ext === ".svg"
                    ? "image/svg+xml"
                    : "application/octet-stream";
        res.writeHead(200, { ...securityHeaders, "Content-Type": mime });
        return fs.createReadStream(target).pipe(res);
      }
    }

    json(res, 404, { error: "Not found" });
  } catch (err) {
    console.error("API error:", err);
    json(res, 500, { error: "Internal server error" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[API] Oracle Arena server listening on http://127.0.0.1:${PORT}`);
});
