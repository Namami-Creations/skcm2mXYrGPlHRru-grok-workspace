import crypto from "node:crypto";
import type http from "node:http";

export type IncomingHardwareProof = {
  deviceId?: string;
  rotatingId?: string;
  rotationEpoch?: number;
  publicKeySpkiB64?: string;
  hardwareIntegrityHash?: string;
  signatureB64?: string;
};

export type IncomingPasskeyAssertion = {
  credentialId?: string;
  clientDataJSONB64?: string;
  authenticatorDataB64?: string;
  signatureB64?: string;
  assertionChallenge?: string;
};

const ROTATION_INTERVAL_MS = 24 * 60 * 60 * 1000;

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, "utf8");
  const b = Buffer.from(bHex, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Verifies a client-signed Web Crypto ECDSA P-256 Hardware Integrity Proof.
 * Recomputes the Hardware Integrity Hash server-side and verifies the IEEE-P1363 ECDSA signature.
 */
export function verifyHardwareBallotProof(params: {
  proof?: IncomingHardwareProof | null;
  marketId: string;
  outcomeId: string;
  token: string;
  challenge?: string;
  deviceFingerprint: string | null;
}): {
  verified: boolean;
  deviceId?: string;
  rotatingId?: string;
  rotationEpoch?: number;
  publicKeySpkiB64?: string;
  hardwareIntegrityHash?: string;
  reason?: string;
} {
  const p = params.proof;
  if (!p) return { verified: false, reason: "Missing hardware proof" };

  const deviceId = typeof p.deviceId === "string" ? p.deviceId.trim().toLowerCase() : "";
  const rotatingId = typeof p.rotatingId === "string" ? p.rotatingId.trim().toLowerCase() : "";
  const rotationEpoch = Number(p.rotationEpoch);
  const publicKeySpkiB64 = typeof p.publicKeySpkiB64 === "string" ? p.publicKeySpkiB64.trim() : "";
  const hardwareIntegrityHash =
    typeof p.hardwareIntegrityHash === "string" ? p.hardwareIntegrityHash.trim().toLowerCase() : "";
  const signatureB64 = typeof p.signatureB64 === "string" ? p.signatureB64.trim() : "";

  if (!/^[a-f0-9]{24,64}$/.test(deviceId)) {
    return { verified: false, reason: "Invalid hardware device ID format" };
  }
  if (!/^[a-f0-9]{16,64}$/.test(rotatingId)) {
    return { verified: false, reason: "Invalid rotating hardware token format" };
  }
  if (!/^[a-f0-9]{64}$/.test(hardwareIntegrityHash)) {
    return { verified: false, reason: "Invalid Hardware Integrity Hash format" };
  }
  const nowEpoch = Math.floor(Date.now() / ROTATION_INTERVAL_MS);
  if (!Number.isInteger(rotationEpoch) || Math.abs(rotationEpoch - nowEpoch) > 1) {
    return { verified: false, reason: "Stale hardware token rotation epoch" };
  }
  if (publicKeySpkiB64.length < 60 || publicKeySpkiB64.length > 512) {
    return { verified: false, reason: "Invalid SPKI public key length" };
  }
  if (signatureB64.length < 40 || signatureB64.length > 256) {
    return { verified: false, reason: "Invalid hardware signature length" };
  }

  const challengePart = params.challenge || "direct";
  const fp = params.deviceFingerprint || "00000000000000000000000000000000";

  const expectedHash = crypto
    .createHash("sha256")
    .update(
      [
        "hw-integrity-v1",
        deviceId,
        rotatingId,
        String(rotationEpoch),
        publicKeySpkiB64,
        fp,
        params.marketId,
        params.outcomeId,
        challengePart,
      ].join("|"),
    )
    .digest("hex");

  if (!timingSafeHexEqual(expectedHash, hardwareIntegrityHash)) {
    return { verified: false, reason: "Hardware Integrity Hash mismatch" };
  }

  try {
    const spkiBuf = Buffer.from(publicKeySpkiB64, "base64");
    const pubKey = crypto.createPublicKey({ key: spkiBuf, format: "der", type: "spki" });
    if (pubKey.asymmetricKeyType !== "ec") {
      return { verified: false, reason: "Expected ECDSA P-256 hardware key" };
    }

    const canonicalPayload = [
      challengePart,
      params.marketId,
      params.outcomeId,
      params.token,
      deviceId,
      rotatingId,
      String(rotationEpoch),
      hardwareIntegrityHash,
    ].join(":");

    const sigBuf = Buffer.from(signatureB64, "base64");
    const valid = crypto.verify(
      "sha256",
      Buffer.from(canonicalPayload, "utf8"),
      { key: pubKey, dsaEncoding: "ieee-p1363" },
      sigBuf,
    );

    if (!valid) {
      return { verified: false, reason: "Invalid ECDSA hardware signature" };
    }

    return {
      verified: true,
      deviceId,
      rotatingId,
      rotationEpoch,
      publicKeySpkiB64,
      hardwareIntegrityHash,
    };
  } catch {
    return { verified: false, reason: "Failed to parse hardware public key or signature" };
  }
}

// --- WebAuthn (Passkey) Challenge Stores & Cryptographic Verification ---

type RegChallengeEntry = {
  challenge: string;
  rpId: string;
  expiresAt: number;
};

type AssertChallengeEntry = {
  challenge: string;
  rpId: string;
  marketId: string;
  outcomeId: string;
  expiresAt: number;
};

const pendingWebAuthnReg = new Map<string, RegChallengeEntry>();
const pendingWebAuthnAssert = new Map<string, AssertChallengeEntry>();

const webAuthnGc = setInterval(() => {
  const now = Date.now();
  for (const [k, v] of pendingWebAuthnReg) {
    if (v.expiresAt < now) pendingWebAuthnReg.delete(k);
  }
  for (const [k, v] of pendingWebAuthnAssert) {
    if (v.expiresAt < now) pendingWebAuthnAssert.delete(k);
  }
}, 60_000);
webAuthnGc.unref?.();

function toBase64Url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function resolveRpIdFromRequest(req: http.IncomingMessage): string {
  const originHeader = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
  if (originHeader) {
    try {
      const parsed = new URL(originHeader);
      if (parsed.hostname && /^[a-z0-9.-]+$/i.test(parsed.hostname)) {
        return parsed.hostname.toLowerCase();
      }
    } catch {
      // Fallback to host header
    }
  }
  const forwardedHost = (req.headers["x-forwarded-host"] as string | undefined)
    ?.split(",")[0]
    ?.trim();
  const host = (forwardedHost || req.headers.host || "localhost").split(":")[0].trim().toLowerCase();
  return /^[a-z0-9.-]+$/i.test(host) ? host : "localhost";
}

export function issueWebAuthnRegChallenge(token: string, rpId: string): string {
  const challenge = toBase64Url(crypto.randomBytes(32));
  if (pendingWebAuthnReg.size >= 10_000) pendingWebAuthnReg.clear();
  pendingWebAuthnReg.set(token, {
    challenge,
    rpId,
    expiresAt: Date.now() + 120_000,
  });
  return challenge;
}

export function issueWebAuthnAssertChallenge(params: {
  token: string;
  rpId: string;
  marketId: string;
  outcomeId: string;
}): string {
  const challenge = toBase64Url(crypto.randomBytes(32));
  if (pendingWebAuthnAssert.size >= 10_000) pendingWebAuthnAssert.clear();
  pendingWebAuthnAssert.set(`${params.token}:${challenge}`, {
    challenge,
    rpId: params.rpId,
    marketId: params.marketId,
    outcomeId: params.outcomeId,
    expiresAt: Date.now() + 120_000,
  });
  return challenge;
}

function originMatchesRpId(origin: string, rpId: string): boolean {
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    return host === rpId || host.endsWith(`.${rpId}`);
  } catch {
    return false;
  }
}

export function verifyWebAuthnRegistration(params: {
  token: string;
  credentialId: string;
  clientDataJSONB64: string;
  authenticatorDataB64?: string;
  publicKeySpkiB64: string;
  publicKeyAlg?: number;
}): { ok: true; publicKeySpkiB64: string; publicKeyAlg: number } | { ok: false; error: string } {
  const pending = pendingWebAuthnReg.get(params.token);
  if (!pending || pending.expiresAt < Date.now()) {
    pendingWebAuthnReg.delete(params.token);
    return { ok: false, error: "Passkey registration challenge expired. Please try again." };
  }
  pendingWebAuthnReg.delete(params.token);

  if (!/^[a-zA-Z0-9_-]{12,512}$/.test(params.credentialId)) {
    return { ok: false, error: "Invalid WebAuthn credential ID." };
  }

  let clientData: { type?: string; challenge?: string; origin?: string };
  try {
    const raw = Buffer.from(params.clientDataJSONB64, "base64").toString("utf8");
    clientData = JSON.parse(raw) as { type?: string; challenge?: string; origin?: string };
  } catch {
    return { ok: false, error: "Invalid clientDataJSON payload." };
  }

  if (clientData.type !== "webauthn.create") {
    return { ok: false, error: "Invalid WebAuthn ceremony type." };
  }
  if (!clientData.challenge || !timingSafeHexEqual(clientData.challenge, pending.challenge)) {
    return { ok: false, error: "Passkey challenge mismatch." };
  }
  if (!clientData.origin || !originMatchesRpId(clientData.origin, pending.rpId)) {
    return { ok: false, error: "Passkey origin does not match this host." };
  }

  if (params.authenticatorDataB64) {
    try {
      const authData = Buffer.from(params.authenticatorDataB64, "base64");
      if (authData.length < 37) {
        return { ok: false, error: "Malformed authenticatorData." };
      }
      const expectedRpHash = crypto.createHash("sha256").update(pending.rpId).digest();
      const gotRpHash = authData.subarray(0, 32);
      if (!crypto.timingSafeEqual(expectedRpHash, gotRpHash)) {
        return { ok: false, error: "Authenticator RP ID hash mismatch." };
      }
      const flags = authData[32];
      if ((flags & 0x01) === 0) {
        return { ok: false, error: "User presence was not verified by authenticator." };
      }
    } catch {
      return { ok: false, error: "Could not verify authenticatorData." };
    }
  }

  // Validate SPKI public key cryptographically
  try {
    const spkiBuf = Buffer.from(params.publicKeySpkiB64, "base64");
    const pubKey = crypto.createPublicKey({ key: spkiBuf, format: "der", type: "spki" });
    if (pubKey.asymmetricKeyType !== "ec" && pubKey.asymmetricKeyType !== "rsa") {
      return { ok: false, error: "Unsupported passkey algorithm (ES256 / RS256 required)." };
    }
  } catch {
    return { ok: false, error: "Invalid passkey public key format." };
  }

  return {
    ok: true,
    publicKeySpkiB64: params.publicKeySpkiB64,
    publicKeyAlg: typeof params.publicKeyAlg === "number" ? params.publicKeyAlg : -7,
  };
}

export function verifyWebAuthnAssertion(params: {
  token: string;
  marketId: string;
  outcomeId: string;
  assertion: IncomingPasskeyAssertion;
  storedCredential: {
    credential_id: string;
    public_key_spki: string;
    public_key_alg: number;
    sign_count: number;
  };
}): { ok: true; newSignCount: number } | { ok: false; error: string } {
  const a = params.assertion;
  if (
    !a.credentialId ||
    !a.clientDataJSONB64 ||
    !a.authenticatorDataB64 ||
    !a.signatureB64 ||
    !a.assertionChallenge
  ) {
    return { ok: false, error: "Incomplete WebAuthn assertion." };
  }

  const key = `${params.token}:${a.assertionChallenge}`;
  const pending = pendingWebAuthnAssert.get(key);
  if (!pending || pending.expiresAt < Date.now()) {
    pendingWebAuthnAssert.delete(key);
    return { ok: false, error: "Passkey signing challenge expired." };
  }
  pendingWebAuthnAssert.delete(key);

  if (pending.marketId !== params.marketId || pending.outcomeId !== params.outcomeId) {
    return { ok: false, error: "Passkey assertion does not match this poll selection." };
  }

  let clientDataBuf: Buffer;
  let clientData: { type?: string; challenge?: string; origin?: string };
  try {
    clientDataBuf = Buffer.from(a.clientDataJSONB64, "base64");
    clientData = JSON.parse(clientDataBuf.toString("utf8")) as {
      type?: string;
      challenge?: string;
      origin?: string;
    };
  } catch {
    return { ok: false, error: "Malformed passkey clientDataJSON." };
  }

  if (clientData.type !== "webauthn.get") {
    return { ok: false, error: "Invalid WebAuthn assertion type." };
  }
  if (!clientData.challenge || !timingSafeHexEqual(clientData.challenge, pending.challenge)) {
    return { ok: false, error: "Passkey assertion challenge mismatch." };
  }
  if (!clientData.origin || !originMatchesRpId(clientData.origin, pending.rpId)) {
    return { ok: false, error: "Passkey assertion origin mismatch." };
  }

  try {
    const authDataBuf = Buffer.from(a.authenticatorDataB64, "base64");
    if (authDataBuf.length < 37) {
      return { ok: false, error: "Malformed assertion authenticatorData." };
    }
    const expectedRpHash = crypto.createHash("sha256").update(pending.rpId).digest();
    const gotRpHash = authDataBuf.subarray(0, 32);
    if (!crypto.timingSafeEqual(expectedRpHash, gotRpHash)) {
      return { ok: false, error: "Passkey RP ID hash mismatch." };
    }
    const flags = authDataBuf[32];
    if ((flags & 0x01) === 0) {
      return { ok: false, error: "Authenticator user presence flag missing." };
    }

    const newSignCount = authDataBuf.readUInt32BE(33);
    if (
      params.storedCredential.sign_count > 0 &&
      newSignCount > 0 &&
      newSignCount <= params.storedCredential.sign_count
    ) {
      return { ok: false, error: "Cloned authenticator counter detected." };
    }

    const clientDataHash = crypto.createHash("sha256").update(clientDataBuf).digest();
    const signedBytes = Buffer.concat([authDataBuf, clientDataHash]);
    const pubKey = crypto.createPublicKey({
      key: Buffer.from(params.storedCredential.public_key_spki, "base64"),
      format: "der",
      type: "spki",
    });
    const sigBuf = Buffer.from(a.signatureB64, "base64");
    const valid = crypto.verify("sha256", signedBytes, pubKey, sigBuf);
    if (!valid) {
      return { ok: false, error: "Passkey cryptographic signature invalid." };
    }

    return { ok: true, newSignCount };
  } catch {
    return { ok: false, error: "Failed to verify passkey assertion." };
  }
}
