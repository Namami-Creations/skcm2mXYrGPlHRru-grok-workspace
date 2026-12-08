import type { MarketSummary } from "@/lib/types";

export type MarketSortMode = "trending" | "deadline" | "participation";

export const MARKET_SORT_OPTIONS: Array<{
  id: MarketSortMode;
  label: string;
  labelHi: string;
  shortLabel: string;
  shortLabelHi: string;
}> = [
  {
    id: "trending",
    label: "Trending Momentum",
    labelHi: "ट्रेंडिंग मोमेंटम",
    shortLabel: "Trending",
    shortLabelHi: "ट्रेंडिंग",
  },
  {
    id: "deadline",
    label: "Closest Deadline",
    labelHi: "निकटतम समय-सीमा",
    shortLabel: "Deadline",
    shortLabelHi: "समय-सीमा",
  },
  {
    id: "participation",
    label: "High Voter Participation",
    labelHi: "अधिकतम मतदान",
    shortLabel: "Participation",
    shortLabelHi: "अधिक वोट",
  },
];

/**
 * Computes a deterministic momentum score for a poll using real engagement signals:
 * live SSE vote ticks, weighted voter participation, race tightness (competitiveness),
 * and hot-battle status. Settled polls always rank below open polls.
 */
export function computeTrendingMomentumScore(
  market: MarketSummary,
  recentTickCounts?: ReadonlyMap<string, number>,
): number {
  if (market.status !== "open") {
    return -1_000_000 + market.totalRawVotes;
  }

  const sortedOutcomes = [...market.outcomes].sort((a, b) => b.pct - a.pct);
  const top1 = sortedOutcomes[0]?.pct ?? 50;
  const top2 = sortedOutcomes[1]?.pct ?? 0;
  const gap = Math.abs(top1 - top2);
  // Closer battles (smaller margin between #1 and #2) carry higher debate/voting momentum
  const closenessBonus = Math.max(0, 60 - gap) * 1.4;
  const hotBattleBonus = market.isHotBattle ? 140 : 0;
  const liveSseTicks = recentTickCounts?.get(market.id) ?? 0;
  const liveSurgeBonus = liveSseTicks * 45;
  const verifiedQualityBonus = (market.verifiedPct / 100) * 30;

  return (
    hotBattleBonus +
    liveSurgeBonus +
    market.totalWeightedVotes * 0.9 +
    market.totalRawVotes * 0.35 +
    closenessBonus +
    verifiedQualityBonus
  );
}

/**
 * Parses a market's deadline timestamp safely.
 * Open polls with valid timestamps sort chronologically ascending (soonest first);
 * settled polls always appear after active open polls.
 */
export function getDeadlineSortValue(market: MarketSummary, nowMs: number): number {
  const parsed = Date.parse(market.closesAt);
  if (market.status !== "open") {
    return Number.MAX_SAFE_INTEGER - (Number.isFinite(parsed) ? 0 : 1);
  }
  if (!Number.isFinite(parsed)) {
    return Number.MAX_SAFE_INTEGER - 10;
  }
  // Open polls that are closest to closing (including imminent closing windows) come first
  return Math.max(0, parsed - nowMs);
}

export function sortMarkets(
  markets: MarketSummary[],
  sortMode: MarketSortMode,
  options?: {
    nowMs?: number;
    recentTickCounts?: ReadonlyMap<string, number>;
  },
): MarketSummary[] {
  const nowMs = options?.nowMs ?? Date.now();
  const recentTickCounts = options?.recentTickCounts;
  const list = [...markets];

  if (sortMode === "participation") {
    return list.sort((a, b) => {
      if (b.totalRawVotes !== a.totalRawVotes) return b.totalRawVotes - a.totalRawVotes;
      if (b.totalWeightedVotes !== a.totalWeightedVotes) {
        return b.totalWeightedVotes - a.totalWeightedVotes;
      }
      return b.verifiedPct - a.verifiedPct;
    });
  }

  if (sortMode === "deadline") {
    return list.sort((a, b) => {
      // Open polls always precede settled polls
      if (a.status !== b.status) return a.status === "open" ? -1 : 1;
      const da = getDeadlineSortValue(a, nowMs);
      const db = getDeadlineSortValue(b, nowMs);
      if (da !== db) return da - db;
      return b.totalRawVotes - a.totalRawVotes;
    });
  }

  // Default: "trending" — Trending Momentum
  return list.sort((a, b) => {
    const scoreA = computeTrendingMomentumScore(a, recentTickCounts);
    const scoreB = computeTrendingMomentumScore(b, recentTickCounts);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.totalRawVotes - a.totalRawVotes;
  });
}

export function formatDeadlineCompact(
  closesAt: string,
  status: MarketSummary["status"],
  nowMs: number,
  lang: "en" | "hi" = "en",
): string {
  if (status === "settled") return lang === "hi" ? "निपटारा" : "Settled";
  const target = Date.parse(closesAt);
  if (!Number.isFinite(target)) return lang === "hi" ? "लाइव" : "Live";
  const diffMs = target - nowMs;
  if (diffMs <= 0) return lang === "hi" ? "अंतिम चरण" : "Closing soon";
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 24) return lang === "hi" ? `${Math.max(1, hours)}घं शेष` : `${Math.max(1, hours)}h left`;
  const days = Math.floor(hours / 24);
  if (days < 60) return lang === "hi" ? `${days}दिन शेष` : `${days}d left`;
  const months = Math.round(days / 30);
  return lang === "hi" ? `${months}माह शेष` : `${months}mo left`;
}
