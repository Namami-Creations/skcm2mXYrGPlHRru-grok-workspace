// Web Authentication API (WebAuthn / Passkey) client for optional Verified Human device binding.
// Never stores biometric data or personal identifiers; only public keys & signed challenges cross the wire.

import type { UserProfile } from "@/lib/types";

export type PasskeyAssertionPayload = {
  credentialId: string;
  clientDataJSONB64: string;
  authenticatorDataB64: string;
  signatureB64: string;
  assertionChallenge: string;
};

function base64UrlToUint8Array(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64url.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function arrayBufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator !== "undefined" &&
    typeof navigator.credentials?.create === "function" &&
    typeof navigator.credentials?.get === "function"
  );
}


export async function registerPasskeyForUser(token: string): Promise<{
  ok: boolean;
  user?: UserProfile;
  deviceLabel?: string;
  error?: string;
}> {
  if (!isWebAuthnSupported()) {
    return {
      ok: false,
      error: "This browser does not support WebAuthn passkeys. Try Chrome, Safari, or Edge.",
    };
  }

  try {
    const optRes = await fetch("/api/webauthn/register/options", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    const optData = (await optRes.json()) as {
      ok?: boolean;
      error?: string;
      challenge?: string;
      rp?: { id: string; name: string };
      user?: { id: string; name: string; displayName: string };
      excludeCredentials?: Array<{ id: string; type: "public-key" }>;
    };
    if (!optRes.ok || !optData.ok || !optData.challenge || !optData.rp || !optData.user) {
      return { ok: false, error: optData.error || "Could not start passkey registration." };
    }

    const publicKey: PublicKeyCredentialCreationOptions = {
      challenge: base64UrlToUint8Array(optData.challenge) as BufferSource,
      rp: optData.rp,
      user: {
        id: base64UrlToUint8Array(optData.user.id) as BufferSource,
        name: optData.user.name,
        displayName: optData.user.displayName,
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 }, // ES256 (P-256 ECDSA)
        { type: "public-key", alg: -257 }, // RS256
      ],
      timeout: 60_000,
      attestation: "none",
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
      },
      excludeCredentials: (optData.excludeCredentials ?? []).map((c) => ({
        id: base64UrlToUint8Array(c.id) as BufferSource,
        type: "public-key" as const,
      })),
    };

    const cred = (await navigator.credentials.create({
      publicKey,
    })) as PublicKeyCredential | null;

    if (!cred) {
      return { ok: false, error: "Passkey creation was cancelled." };
    }

    const response = cred.response as AuthenticatorAttestationResponse;
    const spkiBuf = typeof response.getPublicKey === "function" ? response.getPublicKey() : null;
    const publicKeyAlg =
      typeof response.getPublicKeyAlgorithm === "function"
        ? response.getPublicKeyAlgorithm()
        : -7;
    const transports =
      typeof response.getTransports === "function" ? response.getTransports() : [];

    if (!spkiBuf) {
      return {
        ok: false,
        error: "Your browser did not expose a WebAuthn SPKI public key. Please update your browser.",
      };
    }

    const platformLabel =
      transports.includes("internal")
        ? "Device Passkey (Biometric / TPM)"
        : transports.includes("usb") || transports.includes("nfc")
          ? "Hardware Security Key"
          : "WebAuthn Passkey";

    const verifyRes = await fetch("/api/webauthn/register/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token,
        credentialId: arrayBufferToBase64Url(cred.rawId),
        clientDataJSONB64: arrayBufferToBase64(response.clientDataJSON),
        authenticatorDataB64:
          typeof response.getAuthenticatorData === "function"
            ? arrayBufferToBase64(response.getAuthenticatorData())
            : undefined,
        publicKeySpkiB64: arrayBufferToBase64(spkiBuf),
        publicKeyAlg,
        transports,
        deviceLabel: platformLabel,
      }),
    });

    const verifyData = (await verifyRes.json()) as {
      ok?: boolean;
      error?: string;
      user?: UserProfile;
      deviceLabel?: string;
    };
    if (!verifyRes.ok || !verifyData.ok) {
      return { ok: false, error: verifyData.error || "Passkey verification failed." };
    }

    return {
      ok: true,
      user: verifyData.user,
      deviceLabel: verifyData.deviceLabel || platformLabel,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes("notallowed") || msg.toLowerCase().includes("cancel")) {
      return {
        ok: false,
        error:
          "Passkey prompt was cancelled or blocked by embedded iframe permissions. Open the app in a full browser tab to enroll your device passkey.",
      };
    }
    if (msg.toLowerCase().includes("security") || msg.toLowerCase().includes("publickey-credentials")) {
      return {
        ok: false,
        error:
          "Passkey enrollment requires a secure top-level window (HTTPS or localhost). Open in a dedicated tab to enable passkeys.",
      };
    }
    return { ok: false, error: `Could not register passkey: ${msg}` };
  }
}

export async function signBallotWithPasskey(params: {
  token: string;
  marketId: string;
  outcomeId: string;
}): Promise<PasskeyAssertionPayload | null> {
  if (!isWebAuthnSupported()) return null;
  try {
    const optRes = await fetch("/api/webauthn/assert/options", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: params.token,
        marketId: params.marketId,
        outcomeId: params.outcomeId,
      }),
    });
    const optData = (await optRes.json()) as {
      ok?: boolean;
      challenge?: string;
      rpId?: string;
      allowCredentials?: Array<{ id: string; type: "public-key"; transports?: string[] }>;
    };
    if (!optRes.ok || !optData.ok || !optData.challenge || !optData.allowCredentials?.length) {
      return null;
    }

    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: base64UrlToUint8Array(optData.challenge) as BufferSource,
        rpId: optData.rpId,
        timeout: 45_000,
        userVerification: "preferred",
        allowCredentials: optData.allowCredentials.map((c) => ({
          id: base64UrlToUint8Array(c.id) as BufferSource,
          type: "public-key" as const,
          transports: c.transports as AuthenticatorTransport[] | undefined,
        })),
      },
    })) as PublicKeyCredential | null;

    if (!assertion) return null;
    const resp = assertion.response as AuthenticatorAssertionResponse;
    return {
      credentialId: arrayBufferToBase64Url(assertion.rawId),
      clientDataJSONB64: arrayBufferToBase64(resp.clientDataJSON),
      authenticatorDataB64: arrayBufferToBase64(resp.authenticatorData),
      signatureB64: arrayBufferToBase64(resp.signature),
      assertionChallenge: optData.challenge,
    };
  } catch {
    return null;
  }
}

export async function disablePasskeyForUser(token: string): Promise<{
  ok: boolean;
  user?: UserProfile;
  error?: string;
}> {
  const res = await fetch("/api/webauthn/disable", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  const data = (await res.json()) as { ok?: boolean; user?: UserProfile; error?: string };
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.error || "Could not disable passkey binding." };
  }
  return { ok: true, user: data.user };
}
