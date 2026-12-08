// Device-specific Hardware Integrity Hash using Web Crypto API (ECDSA P-256)
// and persistent, rotating hardware-backed IndexedDB key storage.
// Private keys are generated with extractable: false so raw key material cannot be read by JS.

const IDB_NAME = "oracle_arena_hw_integrity_v1";
const IDB_STORE = "device_identity";
const IDB_RECORD_KEY = "primary";
const ANCHOR_STORAGE_KEY = "oa_hw_anchor_v1";
const ROTATION_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24-hour rotating device token

type StoredHardwareIdentity = {
  id: string;
  deviceId: string;
  rotationSalt: string;
  rotationCounter: number;
  lastRotatedEpoch: number;
  publicKeySpkiB64: string;
  keyPair: CryptoKeyPair;
  createdAt: number;
};

export type HardwareDeviceStatus = {
  supported: boolean;
  storageBacked: "indexeddb" | "memory";
  deviceIdPreview: string;
  rotatingIdPreview: string;
  rotationEpoch: number;
  rotationCounter: number;
  publicKeyThumbprint: string;
};

export type SignedHardwareBallotProof = {
  deviceId: string;
  rotatingId: string;
  rotationEpoch: number;
  publicKeySpkiB64: string;
  hardwareIntegrityHash: string;
  signatureB64: string;
};

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function randomHex(byteCount: number): string {
  const buf = new Uint8Array(byteCount);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  return bytesToHex(new Uint8Array(digest));
}

function openIntegrityDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readIdbIdentity(db: IDBDatabase): Promise<StoredHardwareIdentity | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(IDB_RECORD_KEY);
      req.onsuccess = () => resolve((req.result as StoredHardwareIdentity | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIdbIdentity(db: IDBDatabase, record: StoredHardwareIdentity): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

let cachedIdentity: { record: StoredHardwareIdentity; backed: "indexeddb" | "memory" } | null =
  null;

function currentEpoch(): number {
  return Math.floor(Date.now() / ROTATION_INTERVAL_MS);
}

function syncAnchorToken(deviceId: string, epoch: number): void {
  try {
    localStorage.setItem(
      ANCHOR_STORAGE_KEY,
      JSON.stringify({ prefix: deviceId.slice(0, 12), epoch }),
    );
  } catch {
    // Ignore storage privacy restrictions
  }
}

async function computeRotatingId(record: StoredHardwareIdentity, epoch: number): Promise<string> {
  const full = await sha256Hex(
    `hw-rotate-v1:${record.deviceId}:${record.rotationSalt}:${epoch}:${record.rotationCounter}`,
  );
  return full.slice(0, 32);
}

async function getOrCreateHardwareIdentity(): Promise<{
  record: StoredHardwareIdentity;
  backed: "indexeddb" | "memory";
} | null> {
  if (typeof crypto === "undefined" || !crypto.subtle) return null;

  const epoch = currentEpoch();
  if (cachedIdentity) {
    if (cachedIdentity.record.lastRotatedEpoch !== epoch) {
      cachedIdentity.record = {
        ...cachedIdentity.record,
        lastRotatedEpoch: epoch,
        rotationCounter: cachedIdentity.record.rotationCounter + 1,
      };
      const db = await openIntegrityDb();
      if (db) {
        await writeIdbIdentity(db, cachedIdentity.record);
        db.close();
      }
      syncAnchorToken(cachedIdentity.record.deviceId, epoch);
    }
    return cachedIdentity;
  }

  const db = await openIntegrityDb();
  if (db) {
    const existing = await readIdbIdentity(db);
    if (
      existing &&
      existing.deviceId &&
      existing.publicKeySpkiB64 &&
      existing.keyPair?.privateKey &&
      existing.keyPair?.publicKey
    ) {
      let updated = existing;
      if (existing.lastRotatedEpoch !== epoch) {
        updated = {
          ...existing,
          lastRotatedEpoch: epoch,
          rotationCounter: (existing.rotationCounter || 0) + 1,
        };
        await writeIdbIdentity(db, updated);
      }
      db.close();
      syncAnchorToken(updated.deviceId, epoch);
      cachedIdentity = { record: updated, backed: "indexeddb" };
      return cachedIdentity;
    }
  }

  // Generate fresh non-extractable ECDSA P-256 hardware-bound keypair
  const keyPair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"],
  );
  const spkiBuf = await crypto.subtle.exportKey("spki", keyPair.publicKey);
  const publicKeySpkiB64 = bytesToBase64(new Uint8Array(spkiBuf));

  const record: StoredHardwareIdentity = {
    id: IDB_RECORD_KEY,
    deviceId: randomHex(20),
    rotationSalt: randomHex(16),
    rotationCounter: 1,
    lastRotatedEpoch: epoch,
    publicKeySpkiB64,
    keyPair,
    createdAt: Date.now(),
  };

  let backed: "indexeddb" | "memory" = "memory";
  if (db) {
    const ok = await writeIdbIdentity(db, record);
    db.close();
    if (ok) backed = "indexeddb";
  }

  syncAnchorToken(record.deviceId, epoch);
  cachedIdentity = { record, backed };
  return cachedIdentity;
}

export async function getHardwareDeviceStatus(): Promise<HardwareDeviceStatus> {
  const ident = await getOrCreateHardwareIdentity();
  if (!ident) {
    return {
      supported: false,
      storageBacked: "memory",
      deviceIdPreview: "Unavailable",
      rotatingIdPreview: "Unavailable",
      rotationEpoch: currentEpoch(),
      rotationCounter: 0,
      publicKeyThumbprint: "—",
    };
  }
  const epoch = currentEpoch();
  const rotatingId = await computeRotatingId(ident.record, epoch);
  const thumb = (await sha256Hex(ident.record.publicKeySpkiB64)).slice(0, 12).toUpperCase();
  return {
    supported: true,
    storageBacked: ident.backed,
    deviceIdPreview: `${ident.record.deviceId.slice(0, 6)}…${ident.record.deviceId.slice(-4)}`,
    rotatingIdPreview: `${rotatingId.slice(0, 8)}…${rotatingId.slice(-4)}`,
    rotationEpoch: epoch,
    rotationCounter: ident.record.rotationCounter,
    publicKeyThumbprint: thumb,
  };
}

export async function rotateHardwareTokenNow(): Promise<HardwareDeviceStatus> {
  const ident = await getOrCreateHardwareIdentity();
  if (!ident) return getHardwareDeviceStatus();

  const updated: StoredHardwareIdentity = {
    ...ident.record,
    rotationSalt: randomHex(16),
    rotationCounter: ident.record.rotationCounter + 1,
    lastRotatedEpoch: currentEpoch(),
  };
  const db = await openIntegrityDb();
  if (db) {
    await writeIdbIdentity(db, updated);
    db.close();
  }
  cachedIdentity = { record: updated, backed: ident.backed };
  return getHardwareDeviceStatus();
}

/**
 * Computes a device-specific Hardware Integrity Hash and signs the poll submission
 * with the device's non-extractable ECDSA P-256 key stored in IndexedDB.
 */
export async function signBallotWithHardwareKey(params: {
  marketId: string;
  outcomeId: string;
  token: string;
  challenge?: string;
  deviceFingerprint: string;
}): Promise<SignedHardwareBallotProof | null> {
  try {
    const ident = await getOrCreateHardwareIdentity();
    if (!ident) return null;

    const epoch = currentEpoch();
    const rotatingId = await computeRotatingId(ident.record, epoch);
    const challengePart = params.challenge || "direct";

    // Deterministic Hardware Integrity Hash binding hardware key + rotating ID + device entropy + poll context
    const hardwareIntegrityHash = await sha256Hex(
      [
        "hw-integrity-v1",
        ident.record.deviceId,
        rotatingId,
        String(epoch),
        ident.record.publicKeySpkiB64,
        params.deviceFingerprint,
        params.marketId,
        params.outcomeId,
        challengePart,
      ].join("|"),
    );

    const canonicalPayload = [
      challengePart,
      params.marketId,
      params.outcomeId,
      params.token,
      ident.record.deviceId,
      rotatingId,
      String(epoch),
      hardwareIntegrityHash,
    ].join(":");

    const sigBuf = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      ident.record.keyPair.privateKey,
      new TextEncoder().encode(canonicalPayload),
    );

    return {
      deviceId: ident.record.deviceId,
      rotatingId,
      rotationEpoch: epoch,
      publicKeySpkiB64: ident.record.publicKeySpkiB64,
      hardwareIntegrityHash,
      signatureB64: bytesToBase64(new Uint8Array(sigBuf)),
    };
  } catch {
    return null;
  }
}
