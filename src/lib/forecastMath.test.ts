import test from "node:test";
import assert from "node:assert/strict";
import {
  brierToAccuracyPct,
  buildCalibrationCurve,
  buildTimeSeriesChart,
  computeAdjustedConsensus,
  computeBrierScore,
  computeForecastSkillDelta,
  detectBrigadeAnomaly,
  resolveStateForCity,
  type RawBallotRecord,
} from "./forecastMath";

test("resolveStateForCity maps Indian cities to correct states", () => {
  assert.equal(resolveStateForCity("Lucknow"), "Uttar Pradesh");
  assert.equal(resolveStateForCity("Mumbai"), "Maharashtra");
  assert.equal(resolveStateForCity("Bengaluru"), "Karnataka");
  assert.equal(resolveStateForCity("new delhi"), "Delhi");
  assert.equal(resolveStateForCity("UnknownTown"), "India");
});

test("computeBrierScore and brierToAccuracyPct follow proper calibration bounds", () => {
  assert.equal(computeBrierScore(90, true), 0.01);
  assert.equal(computeBrierScore(90, false), 0.81);
  assert.equal(computeBrierScore(50, true), 0.25);

  assert.equal(brierToAccuracyPct(0.01), 90);
  assert.equal(brierToAccuracyPct(0.25), 50);
  assert.ok(brierToAccuracyPct(0.0001) <= 99.5);
});

test("computeForecastSkillDelta awards bounded Elo-style rating delta with zero staking", () => {
  const earlyWin = computeForecastSkillDelta({
    confidencePct: 90,
    isCorrect: true,
    earlyBonusRatio: 1.0,
  });
  const lateWin = computeForecastSkillDelta({
    confidencePct: 60,
    isCorrect: true,
    earlyBonusRatio: 0.1,
  });
  const miss = computeForecastSkillDelta({
    confidencePct: 80,
    isCorrect: false,
    earlyBonusRatio: 0.8,
  });

  assert.ok(earlyWin.skillDelta > lateWin.skillDelta);
  assert.ok(earlyWin.skillDelta > 0 && earlyWin.skillDelta <= 35);
  assert.ok(miss.skillDelta < 0 && miss.skillDelta >= -25);
  assert.equal(miss.brier, 0.64);
});

test("computeAdjustedConsensus applies demographic post-stratification against urban skew", () => {
  const ballots: RawBallotRecord[] = [
    // 8 urban young voters backing A
    ...Array.from({ length: 8 }, (_, i) => ({
      outcomeId: "a",
      weight: 1.0,
      confidencePct: 75,
      isSuperforecaster: i === 0,
      ageBand: "18-24" as const,
      localeType: "urban" as const,
      createdAt: 1000 + i * 1000,
    })),
    // 2 rural 40-59 voters backing B
    ...Array.from({ length: 2 }, (_, i) => ({
      outcomeId: "b",
      weight: 1.0,
      confidencePct: 75,
      isSuperforecaster: true,
      ageBand: "40-59" as const,
      localeType: "rural" as const,
      createdAt: 10_000 + i * 1000,
    })),
  ];

  const result = computeAdjustedConsensus(ballots, ["a", "b"]);
  assert.equal(result.crowdPct.a, 80);
  assert.equal(result.crowdPct.b, 20);
  // Rural underrepresented group gets raked upward in balancedPct
  assert.ok(result.balancedPct.b > result.crowdPct.b, "Rural share should increase under post-stratification");
  assert.ok(result.superPct.b > result.crowdPct.b, "Superforecaster share should reflect 2/3 B");
  assert.equal(result.demographics.locale.urban, 80);
  assert.equal(result.demographics.locale.rural, 20);
});

test("detectBrigadeAnomaly triggers on sudden burst and stays calm on organic flow", () => {
  const now = 1_700_000_000_000;
  const organic = [now - 50 * 60_000, now - 30 * 60_000, now - 10 * 60_000, now - 60_000];
  assert.equal(detectBrigadeAnomaly(organic, now).active, false);

  const brigade = Array.from({ length: 24 }, (_, i) => now - i * 5000);
  const alert = detectBrigadeAnomaly(brigade, now);
  assert.equal(alert.active, true);
  assert.ok(alert.ratio >= 3.0);
});

test("buildTimeSeriesChart generates 20 points with event markers and balanced series", () => {
  const now = 1_700_000_000_000;
  const ballots: RawBallotRecord[] = Array.from({ length: 20 }, (_, i) => ({
    outcomeId: i % 2 === 0 ? "bjp" : "sp",
    weight: 1.0,
    confidencePct: 70,
    isSuperforecaster: i % 4 === 0,
    ageBand: "25-39",
    localeType: i % 3 === 0 ? "rural" : "urban",
    createdAt: now - (20 - i) * 300_000,
  }));

  const chart = buildTimeSeriesChart({
    ballots,
    outcomeIds: ["bjp", "sp"],
    timeframe: "6H",
    marketId: "up-election-2027",
    nowMs: now,
  });

  assert.equal(chart.length, 20);
  assert.equal(chart[4].eventMarker, "ECI Draft Roll Revision");
  assert.ok(chart[19].crowd.bjp >= 45 && chart[19].crowd.bjp <= 55);
  assert.ok(typeof chart[19].balanced.bjp === "number");
});

test("buildCalibrationCurve buckets confidence vs actual hit rate", () => {
  const curve = buildCalibrationCurve([
    { confidencePct: 70, isCorrect: true },
    { confidencePct: 75, isCorrect: true },
    { confidencePct: 75, isCorrect: false },
    { confidencePct: 92, isCorrect: true },
  ]);
  const b65 = curve.find((b) => b.label === "65–79%");
  const b90 = curve.find((b) => b.label === "90–99%");
  assert.equal(b65?.count, 3);
  assert.equal(b65?.actualHitPct, 66.7);
  assert.equal(b90?.count, 1);
  assert.equal(b90?.actualHitPct, 100);
});
