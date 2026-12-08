import type { SentimentTone } from "./types.ts";

export type SentimentPolarity = "positive" | "negative" | "neutral";

export type RawSocialTextItem = {
  id: string;
  source: "wall" | "debate";
  marketId: string | null;
  authorLabel: string;
  body: string;
  tone?: SentimentTone;
  createdAt: number;
};

export type SocialPulseSignal = {
  id: string;
  source: "wall" | "debate";
  marketId: string | null;
  authorLabel: string;
  snippet: string;
  polarity: SentimentPolarity;
  score: number;
  createdAt: number;
};

export type SocialPulseTimelineBucket = {
  idx: number;
  positivePct: number;
  neutralPct: number;
  negativePct: number;
  count: number;
};

export type SocialPulseSummary = {
  scope: "market" | "community";
  requestedMarketId: string | null;
  totalAnalyzed: number;
  wallCount: number;
  debateCount: number;
  positiveCount: number;
  negativeCount: number;
  neutralCount: number;
  positivePct: number;
  negativePct: number;
  neutralPct: number;
  netScore: number;
  dominantPolarity: SentimentPolarity;
  timeline: SocialPulseTimelineBucket[];
  recentSignals: SocialPulseSignal[];
  updatedAt: number;
};

const POSITIVE_LEXICON = new Set([
  "strong",
  "stronger",
  "growth",
  "delivery",
  "surge",
  "surging",
  "win",
  "winning",
  "wins",
  "glad",
  "bullish",
  "rally",
  "momentum",
  "confident",
  "confidence",
  "clean",
  "accurate",
  "verified",
  "real",
  "solid",
  "consolidation",
  "mobilization",
  "boost",
  "gain",
  "gains",
  "ahead",
  "leading",
  "lead",
  "clear",
  "pure",
  "good",
  "great",
  "better",
  "best",
  "positive",
  "support",
  "improving",
  "recovery",
  "boom",
  "stable",
  "fair",
  "honest",
  "high",
  "higher",
  "favorite",
  "favors",
  "favour",
  "cut",
  "relief",
  "optimistic",
  "upside",
  "breakout",
  "dominance",
  "dominant",
  "resilient",
]);

const NEGATIVE_LEXICON = new Set([
  "tired",
  "noise",
  "biased",
  "bias",
  "hard",
  "pressure",
  "risk",
  "risks",
  "drop",
  "dropping",
  "impossible",
  "volatility",
  "volatile",
  "cautious",
  "sticky",
  "decline",
  "declining",
  "doubt",
  "miss",
  "fear",
  "weak",
  "weakness",
  "paid",
  "fake",
  "spam",
  "loss",
  "losing",
  "lose",
  "down",
  "fall",
  "falling",
  "crash",
  "slump",
  "concern",
  "concerns",
  "worried",
  "worry",
  "inflation",
  "tight",
  "struggle",
  "struggling",
  "delay",
  "delayed",
  "negative",
  "bearish",
  "slow",
  "slowing",
  "stall",
  "stalled",
  "crisis",
  "heat",
  "anger",
  "frustrated",
  "bad",
  "worse",
  "worst",
  "skeptical",
  "overhyped",
  "uncertain",
  "drag",
  "terrible",
  "collapse",
  "collapsing",
  "scam",
  "fraud",
  "failure",
  "failed",
  "fail",
  "failing",
  "corrupt",
  "corruption",
  "unemployment",
  "backlash",
  "broken",
  "poor",
  "deficit",
  "shortage",
]);

const NEGATION_WORDS = new Set([
  "no",
  "not",
  "never",
  "haven't",
  "hasn't",
  "don't",
  "doesn't",
  "won't",
  "can't",
  "cannot",
  "hardly",
  "without",
]);

/**
 * Deterministic, transparent lexicon + negation + tone sentiment classifier
 * for Indian civic community posts and forecaster debate rationales.
 */
export function classifySentimentText(
  text: string,
  tone?: SentimentTone,
): { polarity: SentimentPolarity; score: number } {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  let rawScore = 0;
  for (let i = 0; i < tokens.length; i++) {
    const word = tokens[i];
    const prev = i > 0 ? tokens[i - 1] : "";
    const prev2 = i > 1 ? tokens[i - 2] : "";
    const negated = NEGATION_WORDS.has(prev) || NEGATION_WORDS.has(prev2);

    if (POSITIVE_LEXICON.has(word)) {
      rawScore += negated ? -1 : 1;
    } else if (NEGATIVE_LEXICON.has(word)) {
      rawScore += negated ? 0.6 : -1;
    }
  }

  // Slight prior from explicit community wall tone when text cues are subtle
  if (tone === "contrarian") rawScore -= 0.4;
  else if (tone === "insight") rawScore += 0.25;

  const rounded = Math.round(rawScore * 100) / 100;
  const polarity: SentimentPolarity =
    rounded >= 0.5 ? "positive" : rounded <= -0.5 ? "negative" : "neutral";
  return { polarity, score: rounded };
}

/**
 * Aggregates real wall posts and debate rationales into Positive / Neutral / Negative
 * sentiment ratios, net sentiment index, and chronological D3 trend buckets.
 */
export function aggregateSocialPulse(params: {
  items: RawSocialTextItem[];
  scope: "market" | "community";
  requestedMarketId: string | null;
}): SocialPulseSummary {
  const { items, scope, requestedMarketId } = params;
  const sortedDesc = [...items].sort((a, b) => b.createdAt - a.createdAt);

  let positiveCount = 0;
  let negativeCount = 0;
  let neutralCount = 0;
  let wallCount = 0;
  let debateCount = 0;

  const classified: SocialPulseSignal[] = sortedDesc.map((item) => {
    const { polarity, score } = classifySentimentText(item.body, item.tone);
    if (polarity === "positive") positiveCount += 1;
    else if (polarity === "negative") negativeCount += 1;
    else neutralCount += 1;

    if (item.source === "wall") wallCount += 1;
    else debateCount += 1;

    const cleanBody = item.body.replace(/\s+/g, " ").trim();
    return {
      id: item.id,
      source: item.source,
      marketId: item.marketId,
      authorLabel: item.authorLabel,
      snippet: cleanBody.length > 108 ? `${cleanBody.slice(0, 105).trimEnd()}...` : cleanBody,
      polarity,
      score,
      createdAt: item.createdAt,
    };
  });

  const totalAnalyzed = classified.length;
  const positivePct =
    totalAnalyzed > 0 ? Math.round((positiveCount / totalAnalyzed) * 1000) / 10 : 0;
  const negativePct =
    totalAnalyzed > 0 ? Math.round((negativeCount / totalAnalyzed) * 1000) / 10 : 0;
  const neutralPct =
    totalAnalyzed > 0
      ? Math.max(0, Math.round((100 - positivePct - negativePct) * 10) / 10)
      : 0;
  const netScore =
    totalAnalyzed > 0 ? Math.round(((positiveCount - negativeCount) / totalAnalyzed) * 100) : 0;

  const dominantPolarity: SentimentPolarity =
    positiveCount >= negativeCount && positiveCount >= neutralCount
      ? "positive"
      : negativeCount >= positiveCount && negativeCount >= neutralCount
        ? "negative"
        : "neutral";

  // Build up to 6 chronological buckets for D3 sentiment momentum ribbon
  const chronological = [...classified].reverse();
  const bucketCount = Math.min(6, Math.max(1, chronological.length));
  const timeline: SocialPulseTimelineBucket[] = [];
  if (chronological.length > 0) {
    const size = Math.ceil(chronological.length / bucketCount);
    for (let i = 0; i < chronological.length; i += size) {
      const slice = chronological.slice(i, i + size);
      const pos = slice.filter((s) => s.polarity === "positive").length;
      const neg = slice.filter((s) => s.polarity === "negative").length;
      const tot = slice.length;
      const pPct = Math.round((pos / tot) * 100);
      const nPct = Math.round((neg / tot) * 100);
      timeline.push({
        idx: timeline.length,
        positivePct: pPct,
        negativePct: nPct,
        neutralPct: Math.max(0, 100 - pPct - nPct),
        count: tot,
      });
    }
  }

  return {
    scope,
    requestedMarketId,
    totalAnalyzed,
    wallCount,
    debateCount,
    positiveCount,
    negativeCount,
    neutralCount,
    positivePct,
    negativePct,
    neutralPct,
    netScore,
    dominantPolarity,
    timeline,
    recentSignals: classified.slice(0, 4),
    updatedAt: Date.now(),
  };
}
