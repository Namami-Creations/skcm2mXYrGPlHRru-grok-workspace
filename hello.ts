import { Pool } from "pg";
import { attachDatabasePool } from "@neon/functions";
import { createRemoteJWKSet, jwtVerify } from "jose";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
});
attachDatabasePool(pool);

const jwksUrl = process.env.NEON_AUTH_JWKS_URL;
const authBaseUrl = process.env.NEON_AUTH_BASE_URL;
const jwks = jwksUrl ? createRemoteJWKSet(new URL(jwksUrl)) : null;

async function resolveAuthenticatedUser(request: Request): Promise<{
  sub: string;
  email?: string;
  name?: string;
} | null> {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ") || !jwks || !authBaseUrl) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  try {
    const issuer = new URL(authBaseUrl).origin;
    const { payload } = await jwtVerify(token, jwks, { issuer });
    if (typeof payload.sub !== "string") return null;
    return {
      sub: payload.sub,
      email: typeof payload.email === "string" ? payload.email : undefined,
      name: typeof payload.name === "string" ? payload.name : undefined,
    };
  } catch {
    return null;
  }
}

export default async function hello(request: Request): Promise<Response> {
  try {
    const { rows } = await pool.query<{
      server_time: string;
      db_name: string;
      pg_version: string;
    }>(
      "SELECT NOW()::text AS server_time, current_database() AS db_name, version() AS pg_version",
    );

    let eventCount: number | null = null;
    try {
      const ev = await pool.query<{ cnt: number }>(
        "SELECT COUNT(*)::int AS cnt FROM neon_live_events",
      );
      eventCount = ev.rows[0]?.cnt ?? 0;
    } catch {
      eventCount = null;
    }

    const user = await resolveAuthenticatedUser(request);

    return Response.json({
      ok: true,
      service: "neon-function-hello",
      branch: process.env.NEON_BRANCH ?? "production",
      dbName: rows[0]?.db_name ?? null,
      serverTime: rows[0]?.server_time ?? null,
      eventCount,
      authenticatedUser: user,
    });
  } catch (err) {
    return Response.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Database query failed",
      },
      { status: 500 },
    );
  }
}
