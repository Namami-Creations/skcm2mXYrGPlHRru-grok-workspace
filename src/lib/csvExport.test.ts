import test from "node:test";
import assert from "node:assert/strict";
import { buildConsensusHistoryCsv, escapeCsvCell, sanitizeFilename } from "./csvExport.ts";
import type { ChartPoint, Outcome } from "./types.ts";

test("escapeCsvCell neutralizes spreadsheet formula injection and handles commas/quotes", () => {
  assert.equal(escapeCsvCell("=SUM(A1:A5)"), "'=SUM(A1:A5)");
  assert.equal(escapeCsvCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
  assert.equal(escapeCsvCell("-2+3"), "'-2+3");
  assert.equal(escapeCsvCell("@HYPERLINK"), "'@HYPERLINK");
  assert.equal(escapeCsvCell('Hello, "India"'), '"Hello, ""India"""');
  assert.equal(escapeCsvCell(42.5), "42.5");
  assert.equal(escapeCsvCell(null), "");
});

test("sanitizeFilename strips unsafe characters and path traversal", () => {
  assert.equal(sanitizeFilename("../up-election-2027"), "up-election-2027");
  assert.equal(sanitizeFilename("RBI / MPC 2026!"), "rbi-mpc-2026");
  assert.equal(sanitizeFilename("///"), "oracle-market");
});

test("buildConsensusHistoryCsv outputs full historical crowd, top 5%, MRP, and event markers", () => {
  const outcomes: Outcome[] = [
    {
      id: "hold",
      label: "Hold Steady",
      color: "#0d9488",
      pct: 64,
      superPct: 71,
      balancedPct: 62,
      rawVotes: 120,
      weightedVotes: 95,
      superforecasterVotes: 24,
    },
    {
      id: "cut",
      label: "Cut 25 bps",
      color: "#ea580c",
      pct: 36,
      superPct: 29,
      balancedPct: 38,
      rawVotes: 60,
      weightedVotes: 50,
      superforecasterVotes: 10,
    },
  ];

  const points: ChartPoint[] = [
    {
      t: Date.UTC(2026, 9, 1, 10, 0, 0),
      crowd: { hold: 58.2, cut: 41.8 },
      superforecaster: { hold: 65.0, cut: 35.0 },
      balanced: { hold: 57.5, cut: 42.5 },
    },
    {
      t: Date.UTC(2026, 9, 1, 12, 0, 0),
      crowd: { hold: 64.0, cut: 36.0 },
      superforecaster: { hold: 71.0, cut: 29.0 },
      balanced: { hold: 62.0, cut: 38.0 },
      eventMarker: "CPI print above 5.2%",
    },
  ];

  const csv = buildConsensusHistoryCsv({
    marketId: "rbi-mpc-2026",
    question: "Will RBI hold repo rate steady?",
    timeframe: "24H",
    outcomes,
    points,
  });

  const rows = csv.trim().split("\r\n");
  assert.equal(rows.length, 3);
  assert.ok(rows[0].includes("Hold Steady [Crowd %]"));
  assert.ok(rows[0].includes("Hold Steady [Top 5% Superforecasters %]"));
  assert.ok(rows[0].includes("Cut 25 bps [MRP Balanced %]"));
  assert.ok(rows[1].includes("2026-10-01T10:00:00.000Z"));
  assert.ok(rows[1].includes("58.2"));
  assert.ok(rows[2].includes("CPI print above 5.2%"));
  assert.ok(rows[2].includes("71"));
});
