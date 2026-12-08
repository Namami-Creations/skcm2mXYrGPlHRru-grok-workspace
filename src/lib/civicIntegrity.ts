import type { CivicIntegrityMetrics, TrustTier } from "./types.ts";

export type CivicIntegrityInput = {
  tier: TrustTier;
  accountAgeDays: number;
  streakDays: number;
  accuracyPct: number;
  avgBrier: number;
  totalCalls: number;
  settledCalls: number;
  totalRevisions: number;
  earlyCallsCount: number;
  earlyConsensusAlignedCount: number;
  avgConfidencePct: number;
  rep: number;
  webauthnVerified?: boolean;
  hardwareKeyBound?: boolean;
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getCivicIntegrityTier(score: number): CivicIntegrityMetrics["tier"] {
  if (score >= 88) return "Exemplary";
  if (score >= 74) return "Trusted";
  if (score >= 58) return "Steady";
  return "Emerging";
}

/**
 * Authoritative Civic Integrity score (0-100) weighing:
 * - Vote Consistency (35%): steady conviction without erratic flip-flop churn + calibrated confidence
 * - Participation Longevity (30%): account age, active forecasting streak, multi-market breadth & verification
 * - Early-Consensus Accuracy (35%): early ballot alignment with current/settled consensus & Brier calibration
 */
export function computeCivicIntegrity(input: CivicIntegrityInput): CivicIntegrityMetrics {
  const totalCalls = Math.max(0, input.totalCalls);
  const revisions = Math.max(0, input.totalRevisions);
  const earlyCalls = Math.max(0, input.earlyCallsCount);
  const alignedEarly = Math.max(0, Math.min(earlyCalls, input.earlyConsensusAlignedCount));

  // 1. Vote Consistency (0..100)
  const revisionRatio = totalCalls > 0 ? revisions / totalCalls : 0;
  const churnPenalty = Math.min(34, Math.round(revisionRatio * 24));
  const callDepthBonus = Math.min(18, Math.round(Math.log2(totalCalls + 1) * 5.2));
  const confDist =
    totalCalls > 0
      ? Math.abs(clamp(input.avgConfidencePct || 72, 50, 99) - 75)
      : 8;
  const calibrationDisciplineBonus = Math.max(0, Math.round(12 - confDist * 0.45));
  const consistencyBase = input.tier === "verified" ? 68 : 54;
  const voteConsistencyPct = clamp(
    Math.round(consistencyBase + callDepthBonus + calibrationDisciplineBonus - churnPenalty),
    20,
    99,
  );

  // 2. Participation Longevity (0..100)
  const safeAgeDays = Math.max(0, input.accountAgeDays);
  const ageComponent = Math.min(36, Math.round(Math.log1p(safeAgeDays) * 8.2));
  const streakComponent = Math.min(26, Math.round(Math.log1p(Math.max(1, input.streakDays)) * 10.5));
  const breadthComponent = Math.min(22, Math.round(Math.log1p(totalCalls) * 7.8));
  const verifiedBonus = input.tier === "verified" ? 15 : 0;
  const hardwareTrustBonus = (input.webauthnVerified ? 6 : 0) + (input.hardwareKeyBound ? 2 : 0);
  const participationLongevityPct = clamp(
    Math.round(14 + ageComponent + streakComponent + breadthComponent + verifiedBonus + hardwareTrustBonus),
    15,
    99,
  );

  // 3. Early-Consensus Accuracy (0..100)
  const safeBrier = clamp(Number.isFinite(input.avgBrier) ? input.avgBrier : 0.18, 0.01, 0.5);
  const brierScorePct = clamp((1 - safeBrier / 0.35) * 100, 15, 99);
  const accuracyComponent = clamp(input.accuracyPct || 72, 30, 99);
  const earlyRate = totalCalls > 0 ? earlyCalls / totalCalls : 0.35;
  const earlyAlignPct =
    earlyCalls > 0
      ? (alignedEarly / earlyCalls) * 100
      : clamp(accuracyComponent * 0.92, 40, 88);
  const earlyBonus = Math.round(earlyRate * 10);
  const repCalibrationBoost = clamp(Math.round((input.rep - 1000) / 45), -6, 8);

  const earlyConsensusAccuracyPct = clamp(
    Math.round(
      brierScorePct * 0.38 +
        accuracyComponent * 0.34 +
        earlyAlignPct * 0.28 +
        earlyBonus +
        repCalibrationBoost -
        4,
    ),
    18,
    99,
  );

  const score = clamp(
    Math.round(
      voteConsistencyPct * 0.35 +
        participationLongevityPct * 0.3 +
        earlyConsensusAccuracyPct * 0.35,
    ),
    15,
    99,
  );

  return {
    score,
    tier: getCivicIntegrityTier(score),
    voteConsistencyPct,
    participationLongevityPct,
    earlyConsensusAccuracyPct,
  };
}

export type IntegrityFlag =
  | "clean"
  | "passkey_hardware_bound"
  | "hardware_signed"
  | "hardware_cluster_verified"
  | "household_verified"
  | "shared_device_verified"
  | "ip_household_dampened"
  | "unsigned_ip_cluster_dampened"
  | "cgnat_dampened"
  | "burst_dampened"
  | "cross_device_unified";

export type BallotIntegrityDecision =
  | {
      action: "allow";
      weight: number;
      flag: IntegrityFlag;
      note: string | null;
    }
  | {
      action: "unify_update";
      existingBallotId: number;
      weight: number;
      flag: "cross_device_unified";
      note: string;
    }
  | {
      action: "block";
      httpStatus: 409 | 429;
      reason: string;
      flag:
        | "duplicate_device_guest"
        | "duplicate_hardware_key"
        | "shared_device_cap"
        | "ip_guest_cap"
        | "unsigned_ip_cluster_cap";
    };

export function evaluateBallotIntegrity(params: {
  tier: TrustTier;
  existingSameIdentityBallotId: number | null;
  sameDeviceOtherVoterCount: number;
  sameHardwareKeyOtherVoterCount?: number;
  sameIpOtherVerifiedCount: number;
  sameIpOtherGuestCount: number;
  sameIpOtherSignedHardwareCount?: number;
  subnetRecentGuestCount: number;
  hardwareKeyVerified?: boolean;
  webauthnPasskeyVerified?: boolean;
}): BallotIntegrityDecision {
  const hwCollisionCount = params.sameHardwareKeyOtherVoterCount ?? 0;
  const hwVerified = Boolean(params.hardwareKeyVerified);
  const passkeyVerified = Boolean(params.webauthnPasskeyVerified);

  // Layer 1: Same verified human switching across 2-3 devices (phone / laptop / tablet)
  if (params.existingSameIdentityBallotId !== null) {
    return {
      action: "unify_update",
      existingBallotId: params.existingSameIdentityBallotId,
      weight: 1.0,
      flag: "cross_device_unified",
      note: "Your verified account already voted on another device — updated your single unified ballot instead of double-counting.",
    };
  }

  // Layer 2A: Cryptographic Hardware Key / Persistent IndexedDB ID collision across voter tokens
  if (hwCollisionCount > 0) {
    if (params.tier === "guest" && !passkeyVerified) {
      return {
        action: "block",
        httpStatus: 409,
        flag: "duplicate_hardware_key",
        reason:
          "This device's Hardware Integrity Key already signed a ballot on this poll. Enable Passkey or OTP verification if sharing a household device.",
      };
    }
    if (hwCollisionCount >= 3) {
      return {
        action: "block",
        httpStatus: 429,
        flag: "shared_device_cap",
        reason:
          "Shared hardware device limit reached (max 3 distinct verified voters per device on one poll).",
      };
    }
    return {
      action: "allow",
      weight: passkeyVerified ? 0.95 : 0.85,
      flag: "shared_device_verified",
      note: "Shared physical device detected — accepted with Verified Human identity.",
    };
  }

  // Layer 2B: Same physical device entropy signal using a different token (Incognito / cleared cookies)
  if (params.sameDeviceOtherVoterCount > 0) {
    if (params.tier === "guest" && !passkeyVerified) {
      return {
        action: "block",
        httpStatus: 409,
        flag: "duplicate_device_guest",
        reason:
          "This device already cast a ballot on this poll. Verify with Passkey or OTP if you are a second family member sharing this device.",
      };
    }
    if (params.sameDeviceOtherVoterCount >= 3) {
      return {
        action: "block",
        httpStatus: 429,
        flag: "shared_device_cap",
        reason:
          "Shared-device limit reached (max 3 distinct verified voters per device on one poll) to protect ballot integrity.",
      };
    }
    return {
      action: "allow",
      weight: passkeyVerified ? 0.95 : 0.85,
      flag: "shared_device_verified",
      note: "Shared household device detected — accepted with Verified Human identity.",
    };
  }

  // Layer 3A: WebAuthn Passkey Cryptographically Bound Verified Human
  if (passkeyVerified) {
    const totalVerifiedOnIp = params.sameIpOtherVerifiedCount + 1;
    // Distinct passkey-bound hardware devices on the same IP/CGNAT get up to 5 full-weight slots
    if (totalVerifiedOnIp <= 5) {
      return {
        action: "allow",
        weight: 1.0,
        flag: "passkey_hardware_bound",
        note: "Ballot cryptographically bound to your WebAuthn Passkey (1.0x Verified Human).",
      };
    }
    const dampened = Math.max(
      0.65,
      Math.round((1 / Math.sqrt(totalVerifiedOnIp - 4)) * 100) / 100,
    );
    return {
      action: "allow",
      weight: dampened,
      flag: "cgnat_dampened",
      note: `High verified density on this IP — passkey-bound harmonic weight (${dampened}x) applied.`,
    };
  }

  // Layer 3B: Verified Human (OTP / Neon Account) on Same IP
  if (params.tier === "verified") {
    const totalVerifiedOnIp = params.sameIpOtherVerifiedCount + 1;
    if (totalVerifiedOnIp <= 3) {
      return {
        action: "allow",
        weight: 1.0,
        flag: totalVerifiedOnIp > 1 ? "household_verified" : hwVerified ? "hardware_signed" : "clean",
        note:
          totalVerifiedOnIp > 1
            ? `Household / shared Wi-Fi verified (${totalVerifiedOnIp}/3 full-weight slots on this IP).`
            : hwVerified
              ? "Hardware Integrity Hash verified (ECDSA P-256)."
              : null,
      };
    }
    const dampened = Math.max(
      0.55,
      Math.round((1 / Math.sqrt(totalVerifiedOnIp - 2)) * 100) / 100,
    );
    return {
      action: "allow",
      weight: dampened,
      flag: "cgnat_dampened",
      note: `High ballot density on this IP (${totalVerifiedOnIp} verified voters) — harmonic CGNAT weight (${dampened}x) applied.`,
    };
  }

  // Layer 4: Unverified Guest on Same IP — Cross-verify Hardware Integrity Hash against IP clustering
  const totalGuestsOnIp = params.sameIpOtherGuestCount + 1;
  if (totalGuestsOnIp > 3) {
    return {
      action: "block",
      httpStatus: 429,
      flag: "ip_guest_cap",
      reason:
        "Guest IP limit reached (3 unverified devices per IP on this poll). Enable Verified Human Passkey or OTP to cast a full 1.0x ballot.",
    };
  }

  // If this ballot comes from an IP cluster with existing ballots AND lacks a valid Hardware Integrity signature,
  // apply stricter IP-cluster protection (blocks unsigned script/bot bursts while keeping signed distinct devices smooth).
  if (totalGuestsOnIp > 1 && !hwVerified) {
    if (totalGuestsOnIp >= 3) {
      return {
        action: "block",
        httpStatus: 429,
        flag: "unsigned_ip_cluster_cap",
        reason:
          "Unsigned ballot cluster blocked on this IP. Use a standard browser with Hardware Integrity or enable Passkey verification.",
      };
    }
    return {
      action: "allow",
      weight: 0.14,
      flag: "unsigned_ip_cluster_dampened",
      note: "Shared IP cluster without hardware signature — reduced weight (0.14x). Enable Passkey or OTP for 1.0x weight.",
    };
  }

  let guestWeight =
    totalGuestsOnIp === 1
      ? 0.25
      : hwVerified
        ? // Cross-verified distinct ECDSA hardware device on shared Wi-Fi/CGNAT gets smoother household retention
          Math.round((0.25 / Math.pow(totalGuestsOnIp, 0.35)) * 100) / 100
        : Math.round((0.25 / Math.sqrt(totalGuestsOnIp)) * 100) / 100;

  let flag: IntegrityFlag =
    totalGuestsOnIp > 1
      ? hwVerified
        ? "hardware_cluster_verified"
        : "ip_household_dampened"
      : hwVerified
        ? "hardware_signed"
        : "clean";

  let note: string | null =
    totalGuestsOnIp > 1
      ? hwVerified
        ? `Distinct Hardware Integrity device verified on shared IP (${totalGuestsOnIp}/3 slots · ${guestWeight}x). Enable Passkey for 1.0x.`
        : `Shared Wi-Fi/IP detected (${totalGuestsOnIp}/3 guest slots · ${guestWeight}x). Verify via Passkey or OTP for 1.0x.`
      : hwVerified
        ? "Hardware Integrity Hash signed (ECDSA P-256)."
        : null;

  // Layer 5: Rapid subnet burst velocity shield
  if (params.subnetRecentGuestCount >= 6) {
    guestWeight = Math.max(0.08, Math.round(guestWeight * 0.5 * 100) / 100);
    flag = "burst_dampened";
    note = `Rapid ballot burst detected on this network — temporary anti-brigade dampening (${guestWeight}x) applied. Enable Passkey for 1.0x.`;
  }

  return {
    action: "allow",
    weight: guestWeight,
    flag,
    note,
  };
}
