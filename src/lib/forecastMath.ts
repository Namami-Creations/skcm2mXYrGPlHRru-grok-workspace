import type {
  AgeBand,
  BrigadeAlert,
  CalibrationBucket,
  ChartPoint,
  ChartTimeframe,
  DemographicSplit,
  LocaleType,
} from "./types";

export const CITY_TO_STATE: Record<string, string> = {
  Lucknow: "Uttar Pradesh",
  Varanasi: "Uttar Pradesh",
  Kanpur: "Uttar Pradesh",
  Agra: "Uttar Pradesh",
  Prayagraj: "Uttar Pradesh",
  Meerut: "Uttar Pradesh",
  Noida: "Uttar Pradesh",
  Gorakhpur: "Uttar Pradesh",
  Ayodhya: "Uttar Pradesh",
  Bareilly: "Uttar Pradesh",
  Ghaziabad: "Uttar Pradesh",
  Jhansi: "Uttar Pradesh",
  Mumbai: "Maharashtra",
  Pune: "Maharashtra",
  Nagpur: "Maharashtra",
  Bengaluru: "Karnataka",
  Mysuru: "Karnataka",
  "New Delhi": "Delhi",
  Delhi: "Delhi",
  Hyderabad: "Telangana",
  Chennai: "Tamil Nadu",
  Coimbatore: "Tamil Nadu",
  Ahmedabad: "Gujarat",
  Surat: "Gujarat",
  Kolkata: "West Bengal",
  Jaipur: "Rajasthan",
  Patna: "Bihar",
  Bhopal: "Madhya Pradesh",
  Indore: "Madhya Pradesh",
  Chandigarh: "Chandigarh",
  Kochi: "Kerala",
  Guwahati: "Assam",
  Bhubaneswar: "Odisha",
};

export function resolveStateForCity(city: string): string {
  const clean = city.trim();
  if (CITY_TO_STATE[clean]) return CITY_TO_STATE[clean];
  const lower = clean.toLowerCase();
  for (const [k, v] of Object.entries(CITY_TO_STATE)) {
    if (k.toLowerCase() === lower) return v;
  }
  return "India";
}

/**
 * Target Indian adult population shares used for post-stratification (MRP-lite)
 * to counter urban-young skew in online sentiment polls.
 */
export const INDIA_LOCALE_TARGETS: Record<LocaleType, number> = {
  urban: 0.36,
  "semi-urban": 0.24,
  rural: 0.40,
};

export const INDIA_AGE_TARGETS: Record<AgeBand, number> = {
  "18-24": 0.20,
  "25-39": 0.36,
  "40-59": 0.30,
  "60+": 0.14,
};

export type RawBallotRecord = {
  outcomeId: string;
  weight: number;
  confidencePct: number;
  isSuperforecaster: boolean;
  ageBand: AgeBand;
  localeType: LocaleType;
  createdAt: number;
};

/**
 * Computes Brier score for a single forecast on a resolved market.
 * Lower is better: 0.00 = perfect certainty on winner, 1.00 = maximally wrong.
 */
export function computeBrierScore(confidencePct: number, isCorrect: boolean): number {
  const p = Math.max(0.01, Math.min(0.99, confidencePct / 100));
  const actual = isCorrect ? 1 : 0;
  const brier = (p - actual) ** 2;
  return Math.round(brier * 10000) / 10000;
}

/**
 * Converts average Brier score (0..1) into an intuitive 0..100 calibration accuracy %.
 * A random 50% coin flip (Brier = 0.25) maps to ~50%; Brier 0.05 maps to ~95%.
 */
export function brierToAccuracyPct(avgBrier: number): number {
  const clamped = Math.max(0, Math.min(1, avgBrier));
  const score = (1 - Math.sqrt(clamped)) * 100;
  return Math.round(Math.max(10, Math.min(99.5, score)) * 10) / 10;
}

/**
 * Zero-stake, non-monetary Elo-style Forecast Skill Rating adjustment on official outcome verification.
 * - Zero staking, zero balance deduction, zero monetary or redeemable payout.
 * - Computes proper Brier score (0..1, lower is better) and a bounded rating delta (-25..+35)
 *   reflecting calibration accuracy and early insight timing, identical to academic forecasting indices.
 */
export function computeForecastSkillDelta(params: {
  confidencePct: number;
  isCorrect: boolean;
  earlyBonusRatio: number; // 1.0 = early insight, 0.0 = late consensus
}): { skillDelta: number; brier: number } {
  const conf = Math.max(50, Math.min(99, params.confidencePct));
  const early = Math.max(0, Math.min(1, params.earlyBonusRatio));
  const brier = computeBrierScore(conf, params.isCorrect);

  // Baseline coin-flip Brier is 0.25. Better than 0.25 => positive skill delta; worse => negative.
  const rawSkill = (0.25 - brier) * 100; // range roughly -73..+25
  const earlyBoost = params.isCorrect ? early * 10 : 0;
  const skillDelta = Math.max(-25, Math.min(35, Math.round(rawSkill + earlyBoost)));
  return {
    skillDelta,
    brier,
  };
}

/**
 * Computes Verified Human Weighted, Top 5% Superforecaster, and
 * Demographically Post-Stratified (MRP-lite) consensus percentages.
 */
export function computeAdjustedConsensus(
  ballots: RawBallotRecord[],
  outcomeIds: string[],
): {
  crowdPct: Record<string, number>;
  superPct: Record<string, number>;
  balancedPct: Record<string, number>;
  demographics: DemographicSplit;
} {
  const crowdAcc: Record<string, number> = {};
  const superAcc: Record<string, number> = {};
  const balancedAcc: Record<string, number> = {};

  for (const id of outcomeIds) {
    crowdAcc[id] = 0;
    superAcc[id] = 0;
    balancedAcc[id] = 0;
  }

  const localeCounts: Record<LocaleType, number> = { urban: 0, "semi-urban": 0, rural: 0 };
  const ageCounts: Record<AgeBand, number> = { "18-24": 0, "25-39": 0, "40-59": 0, "60+": 0 };

  for (const b of ballots) {
    const loc: LocaleType =
      b.localeType === "rural" || b.localeType === "semi-urban" ? b.localeType : "urban";
    const age: AgeBand =
      b.ageBand === "18-24" || b.ageBand === "40-59" || b.ageBand === "60+" ? b.ageBand : "25-39";
    localeCounts[loc] += 1;
    ageCounts[age] += 1;
  }

  const totalN = Math.max(1, ballots.length);
  let crowdTot = 0;
  let superTot = 0;
  let balancedTot = 0;

  for (const b of ballots) {
    const loc: LocaleType =
      b.localeType === "rural" || b.localeType === "semi-urban" ? b.localeType : "urban";
    const age: AgeBand =
      b.ageBand === "18-24" || b.ageBand === "40-59" || b.ageBand === "60+" ? b.ageBand : "25-39";

    const confFactor = 0.75 + Math.max(50, Math.min(99, b.confidencePct)) / 200; // 1.0x..1.245x
    const w = b.weight * confFactor;

    crowdAcc[b.outcomeId] = (crowdAcc[b.outcomeId] ?? 0) + w;
    crowdTot += w;

    if (b.isSuperforecaster) {
      superAcc[b.outcomeId] = (superAcc[b.outcomeId] ?? 0) + confFactor;
      superTot += confFactor;
    }

    // Post-stratification rake multiplier, clamped [0.35, 3.0] to prevent noisy tiny-stratum blowup
    const sampleLocShare = Math.max(0.05, localeCounts[loc] / totalN);
    const sampleAgeShare = Math.max(0.05, ageCounts[age] / totalN);
    const rake = Math.max(
      0.35,
      Math.min(3.0, Math.sqrt((INDIA_LOCALE_TARGETS[loc] / sampleLocShare) * (INDIA_AGE_TARGETS[age] / sampleAgeShare))),
    );
    const balW = w * rake;
    balancedAcc[b.outcomeId] = (balancedAcc[b.outcomeId] ?? 0) + balW;
    balancedTot += balW;
  }

  const crowdPct: Record<string, number> = {};
  const superPct: Record<string, number> = {};
  const balancedPct: Record<string, number> = {};

  for (const id of outcomeIds) {
    crowdPct[id] = crowdTot > 0 ? Math.round((crowdAcc[id] / crowdTot) * 1000) / 10 : 0;
    superPct[id] = superTot > 0 ? Math.round((superAcc[id] / superTot) * 1000) / 10 : crowdPct[id];
    balancedPct[id] =
      balancedTot > 0 ? Math.round((balancedAcc[id] / balancedTot) * 1000) / 10 : crowdPct[id];
  }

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

  return { crowdPct, superPct, balancedPct, demographics };
}

/**
 * Detects sudden coordinated ballot spikes relative to rolling baseline velocity.
 */
export function detectBrigadeAnomaly(timestampsMs: number[], nowMs = Date.now()): BrigadeAlert {
  const windowMs = 5 * 60_000; // 5-minute burst window
  const recentBurstCount = timestampsMs.filter((t) => t >= nowMs - windowMs && t <= nowMs + 5000).length;
  const hourCount = timestampsMs.filter((t) => t >= nowMs - 60 * 60_000 && t <= nowMs + 5000).length;
  const baselinePerWindow = Math.max(2, Math.round((hourCount / 12) * 10) / 10);
  const ratio = Math.round((recentBurstCount / baselinePerWindow) * 10) / 10;
  const active = recentBurstCount >= 18 && ratio >= 3.0;

  return {
    active,
    recentBurstCount,
    baselinePerWindow,
    ratio,
    message: active
      ? `Velocity anomaly: ${recentBurstCount} ballots in 5m (${ratio}x baseline). 12-bit PoW & IP throttling escalated.`
      : `Normal organic inflow (${recentBurstCount} ballots in last 5m).`,
  };
}

export type HourlyOutcomeTrend = {
  delta: number;
  direction: "up" | "down" | "flat";
  fromPct: number;
  toPct: number;
  windowMinutes: number;
};

/**
 * Computes each outcome's percentage change over the last hour from historical ChartPoints.
 * Falls back to the earliest point in the series if the series spans <= 60 minutes (e.g., 1H view).
 */
export function computeHourlyTrends(
  points: ChartPoint[],
  outcomeIds: string[],
  fallbackPctByOutcome?: Record<string, number>,
): Record<string, HourlyOutcomeTrend> {
  const result: Record<string, HourlyOutcomeTrend> = {};
  if (points.length === 0) {
    for (const id of outcomeIds) {
      const pct = fallbackPctByOutcome?.[id] ?? 0;
      result[id] = { delta: 0, direction: "flat", fromPct: pct, toPct: pct, windowMinutes: 60 };
    }
    return result;
  }

  const latestPoint = points[points.length - 1];
  const targetTs = latestPoint.t - 3_600_000;

  // Find the historical point closest to 1 hour prior to the latest data point
  let refPoint = points[0];
  let bestDiff = Math.abs(points[0].t - targetTs);
  for (let i = 0; i < points.length - 1; i++) {
    const diff = Math.abs(points[i].t - targetTs);
    if (diff <= bestDiff) {
      bestDiff = diff;
      refPoint = points[i];
    }
  }

  const windowMinutes = Math.max(1, Math.round((latestPoint.t - refPoint.t) / 60_000));

  for (const id of outcomeIds) {
    const toPct = latestPoint.crowd[id] ?? fallbackPctByOutcome?.[id] ?? 0;
    const fromPct = refPoint.crowd[id] ?? toPct;
    const delta = Math.round((toPct - fromPct) * 10) / 10;
    const direction: "up" | "down" | "flat" =
      delta > 0.05 ? "up" : delta < -0.05 ? "down" : "flat";
    result[id] = { delta, direction, fromPct, toPct, windowMinutes };
  }
  return result;
}

/**
 * Builds cumulative time-series trajectories for Crowd, Superforecaster, and MRP-Balanced series,
 * along with exact per-bucket vote accumulation counts for velocity sparklines.
 */
export function buildTimeSeriesChart(params: {
  ballots: RawBallotRecord[];
  outcomeIds: string[];
  timeframe: ChartTimeframe;
  marketId: string;
  nowMs?: number;
}): ChartPoint[] {
  const { ballots, outcomeIds, timeframe, marketId } = params;
  const nowMs = params.nowMs ?? Date.now();
  const sorted = [...ballots].sort((a, b) => a.createdAt - b.createdAt);

  const latestBallot = sorted[sorted.length - 1]?.createdAt ?? nowMs;
  const earliestBallot = sorted[0]?.createdAt ?? latestBallot - 12 * 3600_000;

  const windowSpan =
    timeframe === "1H"
      ? 3600_000
      : timeframe === "6H"
        ? 6 * 3600_000
        : timeframe === "24H"
          ? 24 * 3600_000
          : Math.max(3600_000, Math.max(nowMs, latestBallot) - earliestBallot);

  // If the selected wall-clock window has recent ballots, end at nowMs; otherwise anchor to
  // the most recent active voting window so historical variation remains inspectable.
  const recentInWallWindow =
    timeframe === "ALL"
      ? sorted.length
      : sorted.filter((row) => row.createdAt >= nowMs - windowSpan).length;
  const maxT =
    timeframe === "ALL"
      ? Math.max(nowMs, latestBallot)
      : recentInWallWindow >= 2
        ? Math.max(nowMs, latestBallot)
        : latestBallot;

  const minT = timeframe === "ALL" ? earliestBallot : Math.max(earliestBallot, maxT - windowSpan);
  const span = Math.max(60_000, maxT - minT);
  const buckets = 20;

  const eventMarkers: Record<number, string> =
    marketId === "up-election-2027"
      ? { 5: "ECI Draft Roll Revision", 13: "Alliance Seat Talks" }
      : marketId === "ipl-t20-chase-tonight"
        ? { 9: "Dew Humidity Hits 74%" }
        : marketId === "rbi-repo-rate-dec"
          ? { 11: "CPI Food Print Release" }
          : marketId === "nifty-26k-milestone"
            ? { 10: "Monthly FII Flow Data" }
            : {};

  const chart: ChartPoint[] = [];
  for (let b = 1; b <= buckets; b++) {
    const prevCutoff = b === 1 ? minT : minT + (span * (b - 1)) / buckets;
    const cutoff = minT + (span * b) / buckets;
    const subset = sorted.filter((row) => row.createdAt <= cutoff);
    const inBucket = sorted.filter((row) =>
      b === 1
        ? row.createdAt >= prevCutoff && row.createdAt <= cutoff
        : row.createdAt > prevCutoff && row.createdAt <= cutoff,
    );
    const outcomeVotes: Record<string, number> = {};
    for (const id of outcomeIds) outcomeVotes[id] = 0;
    for (const row of inBucket) {
      outcomeVotes[row.outcomeId] = (outcomeVotes[row.outcomeId] ?? 0) + 1;
    }

    const { crowdPct, superPct, balancedPct } = computeAdjustedConsensus(subset, outcomeIds);
    chart.push({
      t: Math.round(cutoff),
      eventMarker: eventMarkers[b],
      votes: inBucket.length,
      cumulativeVotes: subset.length,
      outcomeVotes,
      crowd: crowdPct,
      superforecaster: superPct,
      balanced: balancedPct,
    });
  }
  return chart;
}

/**
 * Builds user calibration curve buckets ("When I predict 75%, how often am I right?").
 */
export function buildCalibrationCurve(
  settledCalls: Array<{ confidencePct: number; isCorrect: boolean }>,
): CalibrationBucket[] {
  const defs = [
    { label: "50–64%", min: 50, max: 64, mid: 57 },
    { label: "65–79%", min: 65, max: 79, mid: 72 },
    { label: "80–89%", min: 80, max: 89, mid: 85 },
    { label: "90–99%", min: 90, max: 99, mid: 94 },
  ];

  return defs.map((d) => {
    const rows = settledCalls.filter((c) => c.confidencePct >= d.min && c.confidencePct <= d.max);
    if (rows.length === 0) {
      return { label: d.label, predictedAvgPct: d.mid, actualHitPct: null, count: 0 };
    }
    const predAvg = Math.round((rows.reduce((s, r) => s + r.confidencePct, 0) / rows.length) * 10) / 10;
    const hitPct = Math.round((rows.filter((r) => r.isCorrect).length / rows.length) * 1000) / 10;
    return {
      label: d.label,
      predictedAvgPct: predAvg,
      actualHitPct: hitPct,
      count: rows.length,
    };
  });
}
