import {
  createInternalNeonAuth,
  type VanillaBetterAuthClient,
} from "@neon/auth";
import { BetterAuthVanillaAdapter } from "@neon/auth/vanilla/adapters";
import { createRealtimeClient, type RealtimeClient } from "@neon/realtime/client";

export interface PublicNeonConfig {
  branch: string;
  authBaseUrl: string | null;
  realtimeUrl: string | null;
  functionHelloUrl: string | null;
  services: {
    postgres: boolean;
    auth: boolean;
    aiGateway: boolean;
    objectStorage: boolean;
    functions: boolean;
    realtime: boolean;
  };
}

export interface NeonAuthSessionUser {
  id: string;
  email: string;
  name: string;
}

let configPromise: Promise<PublicNeonConfig | null> | null = null;
let neonAuthBundleCache: {
  adapter: VanillaBetterAuthClient;
  getJWTToken: () => Promise<string | null>;
} | null = null;
let realtimeClientCache: RealtimeClient | null = null;

function fetchNeonPublicConfig(): Promise<PublicNeonConfig | null> {
  if (!configPromise) {
    configPromise = fetch("/api/neon/config")
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as PublicNeonConfig;
      })
      .catch(() => null);
  }
  return configPromise;
}

async function getNeonAuthBundle() {
  if (neonAuthBundleCache) return neonAuthBundleCache;
  const cfg = await fetchNeonPublicConfig();
  if (!cfg?.authBaseUrl) return null;
  neonAuthBundleCache = createInternalNeonAuth(cfg.authBaseUrl, {
    adapter: BetterAuthVanillaAdapter(),
  });
  return neonAuthBundleCache;
}

export async function getNeonAuthClient(): Promise<VanillaBetterAuthClient | null> {
  const bundle = await getNeonAuthBundle();
  return bundle?.adapter ?? null;
}

export async function getNeonRealtimeClient(): Promise<RealtimeClient | null> {
  if (realtimeClientCache) return realtimeClientCache;
  const cfg = await fetchNeonPublicConfig();
  if (!cfg?.realtimeUrl) return null;
  realtimeClientCache = createRealtimeClient({ url: cfg.realtimeUrl });
  return realtimeClientCache;
}

export async function getNeonBearerToken(): Promise<string | null> {
  const bundle = await getNeonAuthBundle();
  if (!bundle) return null;
  try {
    return await bundle.getJWTToken();
  } catch {
    return null;
  }
}
