import type { MarketSummary } from "@/lib/types";

export type WatchlistMilestoneKind =
  | "outcome_flip"
  | "verified_threshold"
  | "momentum_shift"
  | "settled";

export type WatchlistMilestoneAlert = {
  id: string;
  milestoneKey: string;
  kind: WatchlistMilestoneKind;
  marketId: string;
  marketQuestion: string;
  title: string;
  message: string;
  createdAt: number;
};

export type WatchlistMarketSnapshot = {
  marketId: string;
  leaderId: string | null;
  leaderLabel: string;
  leaderPct: number;
  totalRawVotes: number;
  verifiedVotes: number;
  verifiedPct: number;
  status: "open" | "settled";
};

const VERIFIED_VOTE_MILESTONES = [
  50, 100, 150, 200, 250, 500, 750, 1_000, 1_500, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000,
];

const VERIFIED_RATIO_MILESTONES = [75, 80, 85, 90, 95];

export function createWatchlistSnapshot(market: MarketSummary): WatchlistMarketSnapshot {
  const ranked = [...market.outcomes].sort((a, b) => b.pct - a.pct);
  const leader = ranked[0] ?? null;
  const verifiedVotes = Math.round((market.totalRawVotes * market.verifiedPct) / 100);
  return {
    marketId: market.id,
    leaderId: leader?.id ?? null,
    leaderLabel: leader?.label ?? "",
    leaderPct: leader?.pct ?? 0,
    totalRawVotes: market.totalRawVotes,
    verifiedVotes,
    verifiedPct: market.verifiedPct,
    status: market.status,
  };
}

function getLiveStepForCount(count: number): number {
  if (count < 100) return 10;
  if (count < 500) return 25;
  if (count < 1_000) return 50;
  if (count < 5_000) return 100;
  return 500;
}

/**
 * Compares previous snapshots against updated markets and emits milestone alerts
 * exclusively for markets currently bookmarked in the user's Watchlist.
 */
export function detectWatchlistMilestones(params: {
  prevSnapshots: Map<string, WatchlistMarketSnapshot>;
  nextMarkets: MarketSummary[];
  watchlistIds: Set<string>;
  seenMilestoneKeys: Set<string>;
}): WatchlistMilestoneAlert[] {
  const { prevSnapshots, nextMarkets, watchlistIds, seenMilestoneKeys } = params;
  const alerts: WatchlistMilestoneAlert[] = [];
  const now = Date.now();

  for (const market of nextMarkets) {
    const nextSnap = createWatchlistSnapshot(market);
    const prevSnap = prevSnapshots.get(market.id);

    // Always advance snapshot map so future diffs are accurate even if user bookmarks later
    prevSnapshots.set(market.id, nextSnap);

    if (!prevSnap || !watchlistIds.has(market.id) || market.blackoutMasked) {
      continue;
    }

    // 1. Outcome Flip (New #1 leader on a watched poll)
    if (
      prevSnap.leaderId &&
      nextSnap.leaderId &&
      prevSnap.leaderId !== nextSnap.leaderId &&
      nextSnap.totalRawVotes >= prevSnap.totalRawVotes
    ) {
      const key = `${market.id}:flip:${prevSnap.leaderId}->${nextSnap.leaderId}:${Math.floor(now / 60_000)}`;
      if (!seenMilestoneKeys.has(key)) {
        seenMilestoneKeys.add(key);
        alerts.push({
          id: `${key}-${now}`,
          milestoneKey: key,
          kind: "outcome_flip",
          marketId: market.id,
          marketQuestion: market.question,
          title: "Watchlist Outcome Flip",
          message: `${nextSnap.leaderLabel} overtook ${prevSnap.leaderLabel} to lead at ${nextSnap.leaderPct.toFixed(1)}%.`,
          createdAt: now,
        });
      }
    } else if (
      // 2. Significant lead swing (>= 2.0 pts) on a watched poll
      prevSnap.leaderId &&
      prevSnap.leaderId === nextSnap.leaderId &&
      Math.abs(nextSnap.leaderPct - prevSnap.leaderPct) >= 2.0
    ) {
      const direction = nextSnap.leaderPct > prevSnap.leaderPct ? "surged" : "slipped";
      const delta = Math.abs(nextSnap.leaderPct - prevSnap.leaderPct).toFixed(1);
      const bucket = Math.round(nextSnap.leaderPct / 2);
      const key = `${market.id}:swing:${nextSnap.leaderId}:${direction}:${bucket}`;
      if (!seenMilestoneKeys.has(key)) {
        seenMilestoneKeys.add(key);
        alerts.push({
          id: `${key}-${now}`,
          milestoneKey: key,
          kind: "momentum_shift",
          marketId: market.id,
          marketQuestion: market.question,
          title: "Watchlist Momentum Shift",
          message: `${nextSnap.leaderLabel} ${direction} by ${delta} pts to ${nextSnap.leaderPct.toFixed(1)}%.`,
          createdAt: now,
        });
      }
    }

    // 3. Verified Votes Milestone (major thresholds or adaptive live milestones)
    if (nextSnap.verifiedVotes > prevSnap.verifiedVotes) {
      const crossedMajor = [...VERIFIED_VOTE_MILESTONES]
        .reverse()
        .find((m) => prevSnap.verifiedVotes < m && nextSnap.verifiedVotes >= m);

      const step = getLiveStepForCount(nextSnap.verifiedVotes);
      const crossedStep =
        Math.floor(nextSnap.verifiedVotes / step) > Math.floor(prevSnap.verifiedVotes / step)
          ? Math.floor(nextSnap.verifiedVotes / step) * step
          : null;

      const milestoneCount = crossedMajor ?? crossedStep;
      if (milestoneCount !== null) {
        const key = `${market.id}:verified_votes:${milestoneCount}`;
        if (!seenMilestoneKeys.has(key)) {
          seenMilestoneKeys.add(key);
          alerts.push({
            id: `${key}-${now}`,
            milestoneKey: key,
            kind: "verified_threshold",
            marketId: market.id,
            marketQuestion: market.question,
            title: "Verified Vote Milestone",
            message: `Crossed ${milestoneCount.toLocaleString("en-IN")} verified votes (${nextSnap.verifiedPct}% verified · ${nextSnap.totalRawVotes.toLocaleString("en-IN")} total).`,
            createdAt: now,
          });
        }
      }
    }

    // 4. Verified Ratio Milestone (e.g., poll crosses 80% or 90% verified share)
    if (nextSnap.verifiedPct > prevSnap.verifiedPct) {
      const crossedRatio = [...VERIFIED_RATIO_MILESTONES]
        .reverse()
        .find((pct) => prevSnap.verifiedPct < pct && nextSnap.verifiedPct >= pct);
      if (crossedRatio !== undefined) {
        const key = `${market.id}:verified_ratio:${crossedRatio}`;
        if (!seenMilestoneKeys.has(key)) {
          seenMilestoneKeys.add(key);
          alerts.push({
            id: `${key}-${now}`,
            milestoneKey: key,
            kind: "verified_threshold",
            marketId: market.id,
            marketQuestion: market.question,
            title: "Verification Quality Milestone",
            message: `Verified share reached ${nextSnap.verifiedPct}% (${nextSnap.verifiedVotes.toLocaleString("en-IN")} verified voters).`,
            createdAt: now,
          });
        }
      }
    }

    // 5. Watchlist Market Settled
    if (prevSnap.status === "open" && nextSnap.status === "settled") {
      const key = `${market.id}:settled`;
      if (!seenMilestoneKeys.has(key)) {
        seenMilestoneKeys.add(key);
        alerts.push({
          id: `${key}-${now}`,
          milestoneKey: key,
          kind: "settled",
          marketId: market.id,
          marketQuestion: market.question,
          title: "Watchlist Poll Settled",
          message: `Official outcome verified. Check final consensus and Brier skill scores.`,
          createdAt: now,
        });
      }
    }
  }

  return alerts;
}
