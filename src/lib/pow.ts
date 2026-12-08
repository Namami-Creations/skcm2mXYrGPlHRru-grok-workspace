// Adaptive Proof-of-Work, voter token management & privacy-preserving device entropy signal.
// Blocks automated bot floods, incognito double-voting, and rapid multi-device brigades
// while remaining instant for real human voters on phones and desktops.

const TOKEN_STORAGE_KEY = "oa_voter_token_v1";

function generateVoterToken(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `oa_${hex}`;
}

export function getOrInitToken(): string {
  try {
    const existing = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const fresh = generateVoterToken();
    localStorage.setItem(TOKEN_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return generateVoterToken();
  }
}

export function setLocalVoterToken(token: string): void {
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(token)) return;
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function resetLocalVoterToken(): string {
  const fresh = generateVoterToken();
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, fresh);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  return fresh;
}

function hasLeadingZeroBits(bytes: Uint8Array, bits: number): boolean {
  const fullBytes = Math.floor(bits / 8);
  const remBits = bits % 8;
  for (let i = 0; i < fullBytes; i++) {
    if (bytes[i] !== 0) return false;
  }
  if (remBits > 0) {
    const mask = (0xff << (8 - remBits)) & 0xff;
    if ((bytes[fullBytes] & mask) !== 0) return false;
  }
  return true;
}

async function solvePrefixedPow(
  prefix: string,
  difficultyBits = 12,
): Promise<{ nonce: number; hash: string }> {
  const enc = new TextEncoder();
  const safeBits = Math.max(8, Math.min(18, Math.round(difficultyBits)));
  let nonce = 0;
  while (nonce < 800_000) {
    const payload = `${prefix}:${nonce}`;
    const buf = await crypto.subtle.digest("SHA-256", enc.encode(payload));
    const bytes = new Uint8Array(buf);
    if (hasLeadingZeroBits(bytes, safeBits)) {
      const hex = Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      return { nonce, hash: hex };
    }
    nonce += 1;
  }
  throw new Error("Proof-of-Work solver timed out");
}

export async function solveBallotPow(
  marketId: string,
  outcomeId: string,
  token: string,
  challenge?: string,
  difficultyBits = 12,
): Promise<{ nonce: number; hash: string }> {
  const prefix = challenge
    ? `${challenge}:${marketId}:${outcomeId}:${token}`
    : `${marketId}:${outcomeId}:${token}`;
  return solvePrefixedPow(prefix, difficultyBits);
}

export async function solveProposalPow(token: string): Promise<{ nonce: number; hash: string }> {
  return solvePrefixedPow(`propose:${token}`, 12);
}

export async function solveWallPow(token: string): Promise<{ nonce: number; hash: string }> {
  return solvePrefixedPow(`wall:${token}`, 12);
}

export async function solveAskIndiaPow(
  token: string,
  actionScope: string,
): Promise<{ nonce: number; hash: string }> {
  return solvePrefixedPow(`ask:${actionScope}:${token}`, 12);
}

let cachedDeviceSignalPromise: Promise<string> | null = null;

function readWebGlRenderer(): string {
  try {
    if (typeof document === "undefined") return "no-dom";
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl") ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (!gl) return "no-gl";
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    if (!dbg) return String(gl.getParameter(gl.RENDERER) ?? "gl");
    const vendor = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) ?? "");
    const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? "");
    return `${vendor}|${renderer}`.slice(0, 120);
  } catch {
    return "gl-err";
  }
}

/**
 * Computes a deterministic, non-PII 32-hex-char device entropy digest using Web Crypto SHA-256.
 * No personal identifiers (no IP, name, phone, email) are collected, and the server re-salts
 * this digest with a private HMAC key before storing or comparing against duplicate poll attempts.
 */
export function getDeviceIntegritySignal(): Promise<string> {
  if (cachedDeviceSignalPromise) return cachedDeviceSignalPromise;
  cachedDeviceSignalPromise = (async () => {
    try {
      const nav = typeof navigator !== "undefined" ? navigator : null;
      const scr = typeof screen !== "undefined" ? screen : null;
      const tz =
        typeof Intl !== "undefined"
          ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
          : "UTC";
      const traits = [
        nav?.platform ?? "unknown",
        String(nav?.hardwareConcurrency ?? 0),
        String((nav as (Navigator & { deviceMemory?: number }) | null)?.deviceMemory ?? 0),
        String(nav?.maxTouchPoints ?? 0),
        nav?.language ?? "en",
        scr ? `${scr.width}x${scr.height}x${scr.colorDepth}` : "0x0x0",
        tz,
        readWebGlRenderer(),
      ].join("::");
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(`civic-device-v1::${traits}`),
      );
      return Array.from(new Uint8Array(digest))
        .slice(0, 16)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      return "00000000000000000000000000000000";
    }
  })();
  return cachedDeviceSignalPromise;
}
