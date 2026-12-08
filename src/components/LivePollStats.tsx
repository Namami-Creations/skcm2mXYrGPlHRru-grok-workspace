import { useEffect, useMemo, useRef, useState } from "react";
import { Crown, ShieldCheck, Swords, Users } from "lucide-react";
import { CandidateAvatar } from "@/components/CandidateAvatar";
import { PartyLogoBadge } from "@/components/PartyLogoBadge";
import type { CityBreakdown, Language, MarketSummary, Outcome } from "@/lib/types";

/**
 * Smoothly interpolates numeric KPI values over ~360ms using requestAnimationFrame
 * so real-time SSE votes and market switches animate cleanly without layout jitter.
 */
function useAnimatedNumber(target: number, durationMs = 360): number {
  const [display, setDisplay] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    const startVal = fromRef.current;
    if (startVal === target) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      fromRef.current = target;
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Ease-out cubic settling curve
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + (target - startVal) * eased;
      fromRef.current = next;
      setDisplay(next);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        fromRef.current = target;
        setDisplay(target);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

function AnimatedOutcomeRow({
  outcome,
  rank,
  totalVotes,
  leaderVotes,
  runnerUpVotes,
  verifiedPct,
  isMine,
  isSurging,
  isHovered,
  lang,
  onHover,
}: {
  outcome: Outcome;
  rank: number;
  totalVotes: number;
  leaderVotes: number;
  runnerUpVotes: number;
  verifiedPct: number;
  isMine: boolean;
  isSurging: boolean;
  isHovered: boolean;
  lang: Language;
  onHover: (id: string | null) => void;
}) {
  const animatedPct = useAnimatedNumber(outcome.pct, 420);
  const animatedVotes = useAnimatedNumber(outcome.rawVotes, 420);
  const label = lang === "hi" && outcome.labelHi ? outcome.labelHi : outcome.label;

  const isLeader = rank === 0;
  const marginVotes = isLeader
    ? Math.max(0, outcome.rawVotes - runnerUpVotes)
    : Math.max(0, leaderVotes - outcome.rawVotes);

  const widthPct = Math.max(0, Math.min(100, animatedPct));
  const labelFitsInside = widthPct >= 28;
  const estVerifiedVotes = Math.round((outcome.rawVotes * verifiedPct) / 100);
  const estUnverifiedVotes = Math.max(0, outcome.rawVotes - estVerifiedVotes);
  const rawSharePct = totalVotes > 0 ? (outcome.rawVotes / totalVotes) * 100 : 0;

  return (
    <div
      className="relative"
      onMouseEnter={() => onHover(outcome.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(outcome.id)}
      onBlur={() => onHover(null)}
      tabIndex={0}
      role="group"
      aria-label={`${label}: ${outcome.rawVotes.toLocaleString("en-IN")} votes, ${outcome.pct.toFixed(1)}%`}
    >
      {/* Top Row: Rank, Portrait/Color Dot, Outcome Name & Party, Exact Vote Count & Animated % */}
      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-[10px] font-bold text-muted tabular-nums">
            #{rank + 1}
          </span>
          {outcome.avatarId ? (
            <CandidateAvatar outcome={outcome} size="sm" />
          ) : (
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: outcome.color }}
            />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-bold text-fg">{label}</span>
              {outcome.party && (
                <span className="hidden sm:inline-flex">
                  <PartyLogoBadge
                    party={outcome.party}
                    color={outcome.color}
                    size="xs"
                    showLabel
                  />
                </span>
              )}
              {isMine && (
                <span className="shrink-0 font-mono text-[10px] font-bold text-primary">
                  · {lang === "hi" ? "आपका वोट" : "Your Vote"}
                </span>
              )}
            </div>
            {outcome.role && outcome.avatarId && (
              <p className="truncate text-[10px] text-muted">{outcome.role}</p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-baseline gap-2 font-mono tabular-nums">
          <span className="text-[11px] font-semibold text-muted">
            {Math.round(animatedVotes).toLocaleString("en-IN")}{" "}
            {lang === "hi" ? "वोट" : outcome.rawVotes === 1 ? "vote" : "votes"}
          </span>
          <span
            className="text-xs font-extrabold transition-transform duration-200"
            style={{
              color: outcome.color,
              transform: isSurging ? "scale(1.12)" : "scale(1)",
            }}
          >
            {animatedPct.toFixed(1)}%
          </span>
        </div>
      </div>

      {/* Animated Progress Bar Track with Sliding Animated Label */}
      <div
        className={`relative h-7 w-full overflow-hidden rounded-md border transition-colors duration-150 ${
          isHovered ? "border-primary/70 bg-surface" : "border-line/80 bg-surface"
        }`}
      >
        {/* Filled Progress Bar */}
        <div
          className={`relative flex h-full items-center justify-end pr-2 transition-[width] duration-700 ease-out ${
            isSurging ? "liquid-shimmer" : ""
          }`}
          style={{
            width: `${Math.max(widthPct, outcome.rawVotes > 0 ? 2.5 : 0)}%`,
            backgroundColor: outcome.color,
          }}
        >
          {labelFitsInside && (
            <span className="whitespace-nowrap font-mono text-[10px] font-extrabold text-white drop-shadow-xs tabular-nums">
              {animatedPct.toFixed(1)}% · {Math.round(animatedVotes).toLocaleString("en-IN")}
            </span>
          )}
        </div>

        {/* Outside Label anchored smoothly beside bar edge when bar is narrow */}
        {!labelFitsInside && (
          <span
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap pl-2 font-mono text-[10px] font-bold text-fg transition-[left] duration-700 ease-out tabular-nums"
            style={{ left: `${Math.max(widthPct, outcome.rawVotes > 0 ? 2.5 : 0)}%` }}
          >
            {animatedPct.toFixed(1)}% · {Math.round(animatedVotes).toLocaleString("en-IN")}
          </span>
        )}

        {/* Top 5% Superforecaster Benchmark Marker */}
        {outcome.superPct > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-fg/45 transition-[left] duration-700 ease-out"
            style={{ left: `${Math.min(98, Math.max(2, outcome.superPct))}%` }}
          />
        )}
      </div>

      {/* Interactive Hover / Focus Exact-Count Tooltip Popup */}
      {isHovered && (
        <div
          role="tooltip"
          className="animate-tooltip-enter pointer-events-none absolute right-0 bottom-full z-30 mb-2 w-64 rounded-lg border border-line bg-surface p-3 shadow-lg sm:w-72"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line pb-1.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: outcome.color }}
                />
                <span className="truncate text-xs font-extrabold text-fg">{label}</span>
              </div>
              {(outcome.party || outcome.role) && (
                <p className="mt-0.5 truncate font-mono text-[9px] text-muted">
                  {[outcome.party, outcome.role].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
            <span
              className="shrink-0 font-mono text-xs font-extrabold tabular-nums"
              style={{ color: outcome.color }}
            >
              {outcome.pct.toFixed(1)}%
            </span>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 font-mono text-[11px] tabular-nums">
            <div>
              <p className="text-[9px] text-muted">
                {lang === "hi" ? "सटीक वोट" : "Exact Votes"}
              </p>
              <p className="font-bold text-fg">
                {outcome.rawVotes.toLocaleString("en-IN")} / {totalVotes.toLocaleString("en-IN")}
              </p>
            </div>
            <div>
              <p className="text-[9px] text-muted">
                {lang === "hi" ? "कच्चा हिस्सा" : "Raw Vote Share"}
              </p>
              <p className="font-bold text-fg">{rawSharePct.toFixed(1)}%</p>
            </div>
            <div>
              <p className="text-[9px] text-muted">
                {lang === "hi" ? "सत्यापित / अतिथि" : "Est. Verified / Guest"}
              </p>
              <p className="font-semibold text-primary">
                {estVerifiedVotes.toLocaleString("en-IN")}{" "}
                <span className="text-muted">/ {estUnverifiedVotes.toLocaleString("en-IN")}</span>
              </p>
            </div>
            <div>
              <p className="text-[9px] text-muted">
                {lang === "hi" ? "शीर्ष 5% / संतुलित" : "Top 5% / Balanced"}
              </p>
              <p className="font-semibold text-fg">
                {outcome.superPct.toFixed(1)}%{" "}
                <span className="text-muted">/ {outcome.balancedPct.toFixed(1)}%</span>
              </p>
            </div>
          </div>

          <p className="mt-2 border-t border-line/70 pt-1.5 font-mono text-[10px] text-muted tabular-nums">
            {isLeader
              ? lang === "hi"
                ? `दूसरे स्थान से +${marginVotes.toLocaleString("en-IN")} वोट आगे`
                : `Leading #2 by +${marginVotes.toLocaleString("en-IN")} votes`
              : lang === "hi"
                ? `शीर्ष से -${marginVotes.toLocaleString("en-IN")} वोट पीछे`
                : `Trailing leader by -${marginVotes.toLocaleString("en-IN")} votes`}
          </p>
        </div>
      )}
    </div>
  );
}

export function LivePollStats({
  market,
  cities = [],
  velocityPerMin = 0,
  recentSurgeId = null,
  lang,
  onHighlightOutcome,
}: {
  market: MarketSummary;
  cities?: CityBreakdown[];
  velocityPerMin?: number;
  recentSurgeId?: string | null;
  lang: Language;
  onHighlightOutcome?: (outcomeId: string | null) => void;
}) {
  const [hoveredOutcomeId, setHoveredOutcomeId] = useState<string | null>(null);
  const [hoveredSegmentId, setHoveredSegmentId] = useState<string | null>(null);
  const [showRatioTooltip, setShowRatioTooltip] = useState(false);

  const ranked = useMemo(
    () => [...market.outcomes].sort((a, b) => b.pct - a.pct || b.rawVotes - a.rawVotes),
    [market.outcomes],
  );

  const leader = ranked[0];
  const runnerUp = ranked[1];
  const totalUniqueVoters = market.totalRawVotes;
  const verifiedRatioPct = Math.round(Math.max(0, Math.min(100, market.verifiedPct)) * 10) / 10;
  const unverifiedRatioPct = Math.round(Math.max(0, 100 - verifiedRatioPct) * 10) / 10;
  const verifiedVotersCount = Math.round((totalUniqueVoters * verifiedRatioPct) / 100);
  const unverifiedVotersCount = Math.max(0, totalUniqueVoters - verifiedVotersCount);

  const voteMargin = leader && runnerUp ? Math.max(0, leader.rawVotes - runnerUp.rawVotes) : 0;
  const pctMargin = leader && runnerUp ? Math.max(0, leader.pct - runnerUp.pct) : 0;

  const animatedTotalVoters = useAnimatedNumber(totalUniqueVoters, 380);
  const animatedVerifiedCount = useAnimatedNumber(verifiedVotersCount, 380);
  const animatedUnverifiedCount = useAnimatedNumber(unverifiedVotersCount, 380);
  const animatedVoteMargin = useAnimatedNumber(voteMargin, 380);

  const labelOf = (o: Outcome) => (lang === "hi" && o.labelHi ? o.labelHi : o.label);
  const isSettled = market.status === "settled";

  const handleRowHover = (id: string | null) => {
    setHoveredOutcomeId(id);
    onHighlightOutcome?.(id);
  };

  // Precompute cumulative positions for stacked segment tooltips
  const stackedSegments = useMemo(() => {
    let cursor = 0;
    return ranked.map((o) => {
      const width = Math.max(o.pct, o.rawVotes > 0 ? 1.5 : 0);
      const center = Math.min(86, Math.max(14, cursor + width / 2));
      cursor += width;
      return { outcome: o, width, center };
    });
  }, [ranked]);

  const hoveredSegment = stackedSegments.find((s) => s.outcome.id === hoveredSegmentId) ?? null;

  return (
    <div className="rounded-lg border border-line bg-bg/75 p-3.5">
      {/* Row 1: Granular Real-Time Metrics Strip (Hairline-Divided Grid, Zero Nested Card Clutter) */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-b border-line pb-3 sm:grid-cols-4">
        {/* Metric 1: Total Unique Voters */}
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-muted">
            <span>{lang === "hi" ? "कुल विशिष्ट मतदाता" : "Unique Voters"}</span>
            <Users className="size-3.5 shrink-0 text-primary" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-extrabold text-fg tabular-nums sm:text-2xl">
              {Math.round(animatedTotalVoters).toLocaleString("en-IN")}
            </span>
            {recentSurgeId && (
              <span className="font-mono text-[10px] font-bold text-primary">+1 live</span>
            )}
          </div>
          <p className="mt-0.5 truncate font-mono text-[10px] text-muted tabular-nums">
            {cities.length > 0
              ? lang === "hi"
                ? `${cities.length} भारतीय शहरों से`
                : `Across ${cities.length} Indian cities`
              : lang === "hi"
                ? "रियल-टाइम गणना"
                : "Live unique tally"}
          </p>
        </div>

        {/* Metric 2: Verified vs. Unverified Ratio (Interactive Split Bar + Hover Popup) */}
        <div
          className="relative min-w-0"
          onMouseEnter={() => setShowRatioTooltip(true)}
          onMouseLeave={() => setShowRatioTooltip(false)}
          onFocus={() => setShowRatioTooltip(true)}
          onBlur={() => setShowRatioTooltip(false)}
          tabIndex={0}
        >
          <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-muted">
            <span className="truncate">
              {lang === "hi" ? "सत्यापित बनाम अतिथि" : "Verified vs Guest"}
            </span>
            <ShieldCheck className="size-3.5 shrink-0 text-primary" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-xl font-extrabold text-primary sm:text-2xl">
              {verifiedRatioPct}%
            </span>
            <span className="text-xs font-semibold text-muted">: {unverifiedRatioPct}%</span>
          </div>
          {/* Mini Ratio Split Bar */}
          <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-track">
            <div
              className="h-full bg-primary transition-[width] duration-700 ease-out"
              style={{ width: `${verifiedRatioPct}%` }}
            />
            <div
              className="h-full bg-muted/40 transition-[width] duration-700 ease-out"
              style={{ width: `${unverifiedRatioPct}%` }}
            />
          </div>
          <p className="mt-1 truncate font-mono text-[10px] text-muted tabular-nums">
            {Math.round(animatedVerifiedCount).toLocaleString("en-IN")}{" "}
            {lang === "hi" ? "सत्यापित" : "verified"} ·{" "}
            {Math.round(animatedUnverifiedCount).toLocaleString("en-IN")}{" "}
            {lang === "hi" ? "अतिथि" : "guest"}
          </p>

          {showRatioTooltip && (
            <div
              role="tooltip"
              className="animate-tooltip-enter pointer-events-none absolute top-full left-0 z-30 mt-2 w-60 rounded-lg border border-line bg-surface p-2.5 font-mono text-[10px] shadow-lg"
            >
              <p className="font-bold text-fg">
                {lang === "hi" ? "मतदाता सत्यापन अनुपात" : "Voter Verification Ratio"}
              </p>
              <div className="mt-1.5 space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-primary">Verified Humans (1.0x)</span>
                  <span className="font-bold text-fg">
                    {verifiedVotersCount.toLocaleString("en-IN")} ({verifiedRatioPct}%)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Unverified Guests (0.25x)</span>
                  <span className="font-bold text-fg">
                    {unverifiedVotersCount.toLocaleString("en-IN")} ({unverifiedRatioPct}%)
                  </span>
                </div>
                <div className="flex justify-between border-t border-line/70 pt-1">
                  <span className="text-muted">Bots / Sybils Blocked</span>
                  <span className="font-bold text-accent">
                    {market.sybilsBlocked.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Metric 3: Leading / Winner */}
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-muted">
            <span>
              {isSettled
                ? lang === "hi"
                  ? "विजेता"
                  : "Winner"
                : lang === "hi"
                  ? "आगे चल रहे"
                  : "Leading"}
            </span>
            <Crown className="size-3.5 shrink-0" style={{ color: leader?.color }} />
          </div>
          <div className="mt-1 truncate">
            <span
              className="text-base font-extrabold sm:text-lg"
              style={{ color: leader?.color }}
            >
              {leader ? labelOf(leader) : "—"}
            </span>
          </div>
          <p className="mt-0.5 truncate font-mono text-[10px] text-muted tabular-nums">
            {leader
              ? `${leader.rawVotes.toLocaleString("en-IN")} ${lang === "hi" ? "वोट" : "votes"} · ${leader.pct.toFixed(1)}%`
              : "—"}
          </p>
        </div>

        {/* Metric 4: Lead Margin & Pace */}
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-muted">
            <span>{lang === "hi" ? "बढ़त का अंतर" : "Lead Margin"}</span>
            <Swords className="size-3.5 shrink-0 text-accent" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-xl font-extrabold text-fg sm:text-2xl">
              +{Math.round(animatedVoteMargin).toLocaleString("en-IN")}
            </span>
            <span className="text-[11px] font-bold text-primary">+{pctMargin.toFixed(1)}%</span>
          </div>
          <p className="mt-0.5 truncate font-mono text-[10px] text-muted tabular-nums">
            {velocityPerMin > 0
              ? `${velocityPerMin}/min · ${runnerUp ? `vs ${labelOf(runnerUp)}` : "live"}`
              : runnerUp
                ? lang === "hi"
                  ? `${labelOf(runnerUp)} से आगे`
                  : `Ahead of ${labelOf(runnerUp)}`
                : "Uncontested"}
          </p>
        </div>
      </div>

      {/* Row 2: Interactive Multi-Segment Overview Bar with Floating Hover Tooltip */}
      {stackedSegments.length > 0 && (
        <div className="relative mt-3">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-muted">
            <span className="font-semibold text-fg">
              {lang === "hi"
                ? "परिणामवार लाइव प्रतिशत विभाजन"
                : "Outcome Percentage Breakdown"}
            </span>
            <span>
              {lang === "hi"
                ? "सटीक वोट देखने के लिए बार पर होवर करें"
                : "Hover any bar for exact vote counts"}
            </span>
          </div>

          <div
            className="relative flex h-3.5 w-full overflow-hidden rounded-full border border-line bg-surface"
            onMouseLeave={() => setHoveredSegmentId(null)}
          >
            {stackedSegments.map(({ outcome, width }) => (
              <div
                key={outcome.id}
                onMouseEnter={() => {
                  setHoveredSegmentId(outcome.id);
                  onHighlightOutcome?.(outcome.id);
                }}
                onMouseLeave={() => onHighlightOutcome?.(null)}
                className={`h-full cursor-pointer transition-all duration-700 ease-out ${
                  hoveredSegmentId && hoveredSegmentId !== outcome.id ? "opacity-40" : "opacity-100"
                } ${recentSurgeId === outcome.id ? "liquid-shimmer" : ""}`}
                style={{ width: `${width}%`, backgroundColor: outcome.color }}
              />
            ))}
          </div>

          {/* Floating Tooltip Anchored Above Hovered Stacked Segment */}
          {hoveredSegment && (
            <div
              role="tooltip"
              className="animate-tooltip-enter pointer-events-none absolute bottom-full z-30 mb-2 -translate-x-1/2 rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[11px] shadow-lg"
              style={{ left: `${hoveredSegment.center}%` }}
            >
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: hoveredSegment.outcome.color }}
                />
                <span className="font-bold text-fg">{labelOf(hoveredSegment.outcome)}</span>
                <span
                  className="font-extrabold tabular-nums"
                  style={{ color: hoveredSegment.outcome.color }}
                >
                  {hoveredSegment.outcome.pct.toFixed(1)}%
                </span>
              </div>
              <p className="mt-0.5 whitespace-nowrap text-[10px] text-muted tabular-nums">
                {hoveredSegment.outcome.rawVotes.toLocaleString("en-IN")} /{" "}
                {totalUniqueVoters.toLocaleString("en-IN")}{" "}
                {lang === "hi" ? "वोट" : "votes"} · MRP{" "}
                {hoveredSegment.outcome.balancedPct.toFixed(1)}%
              </p>
            </div>
          )}
        </div>
      )}

      {/* Row 3: Per-Outcome Progress Bars with Animated Labels & Hover Popups */}
      <div className="mt-3 space-y-2.5">
        {ranked.map((outcome, idx) => (
          <AnimatedOutcomeRow
            key={outcome.id}
            outcome={outcome}
            rank={idx}
            totalVotes={totalUniqueVoters}
            leaderVotes={leader?.rawVotes ?? 0}
            runnerUpVotes={runnerUp?.rawVotes ?? 0}
            verifiedPct={verifiedRatioPct}
            isMine={market.myOutcomeId === outcome.id}
            isSurging={recentSurgeId === outcome.id}
            isHovered={hoveredOutcomeId === outcome.id}
            lang={lang}
            onHover={handleRowHover}
          />
        ))}
      </div>
    </div>
  );
}
