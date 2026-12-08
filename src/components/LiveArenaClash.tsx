import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  Edit3,
  Flame,
  Lock,
  MapPin,
  Scale,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Trophy,
} from "lucide-react";
import { CandidateAvatar } from "@/components/CandidateAvatar";
import { LivePollStats } from "@/components/LivePollStats";
import { PartyLogoBadge } from "@/components/PartyLogoBadge";
import { t } from "@/lib/i18n";
import type {
  ChartPoint,
  CityBreakdown,
  Language,
  MarketSummary,
  Outcome,
  RecentVoteRecord,
} from "@/lib/types";

function formatRelativeAgo(tsMs: number, nowMs: number, lang: Language): string {
  const diffSec = Math.max(0, Math.floor((nowMs - tsMs) / 1000));
  if (diffSec < 12) return lang === "hi" ? "अभी" : "just now";
  if (diffSec < 60) return lang === "hi" ? `${diffSec}से पहले` : `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return lang === "hi" ? `${mins}मि पहले` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return lang === "hi" ? `${hrs}घं पहले` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return lang === "hi" ? `${days}दि पहले` : `${days}d ago`;
}

function ContenderGoalDonut({
  pct,
  color,
  isSurging,
}: {
  pct: number;
  color: string;
  isSurging: boolean;
}) {
  const r = 22;
  const cx = 28;
  const cy = 28;
  const circ = 2 * Math.PI * r;
  const goalProgress = Math.min(100, (pct / 50) * 100);
  const dashLen = (goalProgress / 100) * circ;

  return (
    <div className="relative flex size-14 shrink-0 items-center justify-center">
      <svg viewBox="0 0 56 56" className="size-14 overflow-visible">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--color-track)" strokeWidth="5.5" />
        {isSurging && (
          <circle
            cx={cx}
            cy={cy}
            r={r + 3.5}
            fill="none"
            stroke={color}
            strokeOpacity="0.45"
            strokeWidth="2"
            className="transition-opacity duration-300"
          />
        )}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeDasharray={`${dashLen} ${circ - dashLen}`}
          transform={`rotate(-90 ${cx} ${cy})`}
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <span
        className="absolute font-mono text-[11px] font-extrabold tabular-nums"
        style={{ color }}
      >
        {pct.toFixed(0)}%
      </span>
    </div>
  );
}

export function LiveArenaClash({
  market,
  points,
  cities = [],
  recentVotes = [],
  velocityPerMin = 0,
  userCity = "Lucknow",
  userHandle,
  castingOutcomeId,
  recentSurgeId,
  lang,
  onVote,
  onShareCall,
}: {
  market: MarketSummary;
  points: ChartPoint[];
  cities?: CityBreakdown[];
  recentVotes?: RecentVoteRecord[];
  velocityPerMin?: number;
  userCity?: string;
  userHandle?: string;
  castingOutcomeId: string | null;
  recentSurgeId: string | null;
  lang: Language;
  onVote: (outcomeId: string, confidencePct: number) => void;
  onShareCall?: () => void;
}) {
  const [confidencePct, setConfidencePct] = useState<number>(market.myConfidencePct ?? 75);
  const [revising, setRevising] = useState(false);
  const [showConvictionTuner, setShowConvictionTuner] = useState(false);
  const [rollFilter, setRollFilter] = useState<"all" | "verified">("all");
  const [expandRoll, setExpandRoll] = useState(false);
  const [highlightedOutcomeId, setHighlightedOutcomeId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const copy = t(lang);

  useEffect(() => {
    setConfidencePct(market.myConfidencePct ?? 75);
    setRevising(false);
  }, [market.id, market.myOutcomeId, market.myConfidencePct]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const outcomes = market.outcomes;
  const ranked = useMemo(
    () => [...outcomes].sort((a, b) => b.pct - a.pct || b.rawVotes - a.rawVotes),
    [outcomes],
  );
  const outcomeById = useMemo(() => new Map(outcomes.map((o) => [o.id, o])), [outcomes]);

  const first = ranked[0];
  const second = ranked[1];
  const labelOf = (o: Outcome) => (lang === "hi" && o.labelHi ? o.labelHi : o.label);

  const isSettled = market.status === "settled";
  const isMasked = Boolean(market.blackoutMasked);
  const hasCall = Boolean(market.myOutcomeId);
  const canCast = !isSettled && !isMasked && (!hasCall || revising) && !castingOutcomeId;

  const winningOutcome = market.winningOutcomeId
    ? outcomes.find((o) => o.id === market.winningOutcomeId)
    : null;
  const myOutcome = market.myOutcomeId
    ? outcomes.find((o) => o.id === market.myOutcomeId)
    : null;

  const myCityData = cities.find((c) => c.city.toLowerCase() === userCity.toLowerCase()) ?? cities[0];
  const myCityShare = myOutcome && myCityData ? (myCityData.shares[myOutcome.id] ?? null) : null;
  const myCityDiff =
    myOutcome && myCityShare !== null
      ? Math.round((myCityShare - myOutcome.pct) * 10) / 10
      : null;

  const totalVotes = market.totalRawVotes;
  const voteMargin = first && second ? Math.max(0, first.rawVotes - second.rawVotes) : 0;

  const filteredRoll = useMemo(() => {
    const base =
      rollFilter === "verified" ? recentVotes.filter((v) => v.tier === "verified") : recentVotes;
    return expandRoll ? base.slice(0, 18) : base.slice(0, 6);
  }, [recentVotes, rollFilter, expandRoll]);

  const totalFilteredRollCount =
    rollFilter === "verified"
      ? recentVotes.filter((v) => v.tier === "verified").length
      : recentVotes.length;

  // ECI Sec 126 Quiet Window Masked State
  if (isMasked) {
    return (
      <div className="rounded-lg border border-gold/50 bg-gold/10 p-4">
        <div className="flex items-start gap-3">
          <Scale className="mt-0.5 size-5 shrink-0 text-gold" />
          <div className="space-y-1.5">
            <h3 className="text-sm font-bold text-fg">{copy.blackoutBannerTitle}</h3>
            <p className="text-xs leading-relaxed text-muted">{copy.blackoutBannerDesc}</p>
            <div className="flex flex-wrap gap-3 pt-1 font-mono text-[11px] text-muted">
              {outcomes.map((o) => (
                <span key={o.id} className="inline-flex items-center gap-1.5 text-fg">
                  <Lock className="size-3 text-gold" />
                  {labelOf(o)} — Masked
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Granular Real-Time Live Poll Statistics & Animated Outcome Progress Bars */}
      <LivePollStats
        market={market}
        cities={cities}
        velocityPerMin={velocityPerMin}
        recentSurgeId={recentSurgeId}
        lang={lang}
        onHighlightOutcome={setHighlightedOutcomeId}
      />

      {/* Settled Outcome Banner */}
      {isSettled && winningOutcome && (
        <div className="rounded-lg border border-primary/40 bg-primary/10 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="size-4 text-primary" />
              <span className="font-mono text-xs font-bold text-primary">
                {lang === "hi" ? "आधिकारिक परिणाम सत्यापित" : "Outcome Verified · Official Result"}
              </span>
            </div>
            {market.settledAt && (
              <span className="font-mono text-[11px] text-muted tabular-nums">
                {new Date(market.settledAt).toLocaleDateString("en-IN")}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-sm font-bold text-fg">
            {lang === "hi" ? "विजेता परिणाम:" : "Official Result:"}{" "}
            <span style={{ color: winningOutcome.color }}>{labelOf(winningOutcome)}</span>
          </p>
          {market.settlementNote && (
            <p className="mt-1 text-xs text-muted">{market.settlementNote}</p>
          )}
          {myOutcome && (
            <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-primary/20 pt-2 font-mono text-[11px]">
              <span className="text-fg">
                Your Vote: <strong>{labelOf(myOutcome)}</strong> ({market.myConfidencePct ?? 70}% certainty)
              </span>
              {typeof market.mySettledBrier === "number" && (
                <span className="text-muted tabular-nums">
                  Brier: <strong className="text-fg">{market.mySettledBrier.toFixed(3)}</strong>
                </span>
              )}
              {typeof market.mySkillDelta === "number" && (
                <span
                  className={`font-bold tabular-nums ${
                    market.mySkillDelta >= 0 ? "text-primary" : "text-crimson"
                  }`}
                >
                  Skill Δ {market.mySkillDelta >= 0 ? "+" : ""}
                  {market.mySkillDelta}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Forecast Calibration Controls + Instant City Comparison Insight */}
      {!isSettled && (
        <div className="rounded-lg border border-line bg-bg/75 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <SlidersHorizontal className="size-3.5 text-primary" />
              <span className="font-bold text-fg">
                {hasCall && !revising
                  ? lang === "hi"
                    ? "आपका वोट दर्ज है"
                    : "Your Vote Is Recorded"
                  : revising
                    ? lang === "hi"
                      ? "अपना वोट व विश्वास स्तर बदलें"
                      : "Change Your Vote & Certainty"
                    : lang === "hi"
                      ? "1-टैप वोट तैयार · नीचे किसी भी विकल्प पर टैप करें"
                      : "1-Tap Vote Ready · Tap Any Contender Below to Cast"}
              </span>
            </div>

            {hasCall ? (
              <div className="flex items-center gap-2">
                {revising && (
                  <button
                    type="button"
                    onClick={() => setShowConvictionTuner((v) => !v)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1 font-mono text-[11px] font-semibold text-fg transition-colors hover:border-primary/60"
                  >
                    {lang === "hi" ? `विश्वास: ${confidencePct}%` : `Conviction: ${confidencePct}%`} ·{" "}
                    <span className="text-primary underline">
                      {showConvictionTuner
                        ? lang === "hi"
                          ? "छुपाएं"
                          : "Hide"
                        : lang === "hi"
                          ? "बदलें"
                          : "Tune"}
                    </span>
                  </button>
                )}
                {!revising && onShareCall && (
                  <button
                    type="button"
                    onClick={onShareCall}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-primary px-3 py-1 font-mono text-[11px] font-bold text-white transition-transform hover:brightness-110 active:scale-[0.98]"
                  >
                    <Share2 className="size-3" />
                    {copy.shareWhatsApp}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setRevising((v) => !v)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1 font-mono text-[11px] font-bold text-primary transition-colors hover:bg-primary hover:text-white"
                >
                  <Edit3 className="size-3" />
                  {revising
                    ? lang === "hi"
                      ? "रद्द करें"
                      : "Cancel"
                    : lang === "hi"
                      ? "बदलें"
                      : "Change Vote"}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowConvictionTuner((v) => !v)}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 font-mono text-[11px] font-semibold text-fg transition-colors hover:border-primary/60"
              >
                <span>
                  {lang === "hi" ? `विश्वास स्तर: ${confidencePct}%` : `Conviction: ${confidencePct}%`}
                </span>
                <span className="font-bold text-primary">
                  {showConvictionTuner
                    ? lang === "hi"
                      ? "▲ छुपाएं"
                      : "▲ Done"
                    : lang === "hi"
                      ? "▼ समायोजित करें"
                      : "▼ Adjust"}
                </span>
              </button>
            )}
          </div>

          {hasCall && !revising && myOutcome ? (
            <div className="mt-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <CheckCircle2 className="size-4 text-primary" />
                  <span className="text-muted">{lang === "hi" ? "आपने चुना:" : "You voted:"}</span>
                  <strong style={{ color: myOutcome.color }}>{labelOf(myOutcome)}</strong>
                  <span className="text-muted">·</span>
                  <span className="font-semibold text-fg tabular-nums">
                    {myOutcome.rawVotes.toLocaleString("en-IN")}{" "}
                    {lang === "hi" ? "वोट" : "votes"} ({myOutcome.pct.toFixed(1)}%)
                  </span>
                </div>
                <span className="text-[11px] text-muted tabular-nums">
                  {market.myConfidencePct ?? 75}% {lang === "hi" ? "विश्वास" : "certainty"} ·{" "}
                  {copy.topExperts}: {myOutcome.superPct.toFixed(1)}%
                </span>
              </div>

              {myCityData && myCityShare !== null && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-2 text-xs text-muted">
                  <MapPin className="size-3.5 shrink-0 text-primary" />
                  {lang === "hi" ? (
                    <span>
                      आप और <strong className="text-fg">{myCityData.city}</strong> के{" "}
                      <strong className="text-fg tabular-nums">{myCityShare.toFixed(0)}%</strong> मतदाता इसी पक्ष में हैं
                      {myCityDiff !== null && Math.abs(myCityDiff) >= 1
                        ? ` (पूरे भारत से ${myCityDiff > 0 ? "+" : ""}${myCityDiff.toFixed(1)} अंक)`
                        : "।"}
                    </span>
                  ) : (
                    <span>
                      You & <strong className="text-fg tabular-nums">{myCityShare.toFixed(0)}%</strong> of{" "}
                      <strong className="text-fg">{myCityData.city}</strong> voters chose this
                      {myCityDiff !== null && Math.abs(myCityDiff) >= 1
                        ? ` (${myCityDiff > 0 ? "+" : ""}${myCityDiff.toFixed(1)} pts vs All-India).`
                        : " — right in line with the national tally."}
                    </span>
                  )}
                </div>
              )}
            </div>
          ) : showConvictionTuner ? (
            <div className="mt-2.5 space-y-2 border-t border-line/60 pt-2.5">
              <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px]">
                {(
                  [
                    [60, copy.presetLean],
                    [75, copy.presetConfident],
                    [90, copy.presetStrong],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setConfidencePct(val)}
                    className={`min-h-[38px] rounded-md border px-2 py-1.5 font-semibold transition-all active:scale-[0.98] ${
                      confidencePct === val
                        ? "border-primary bg-primary text-white shadow-xs"
                        : "border-line bg-surface text-fg hover:border-primary/60"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={50}
                  max={99}
                  step={1}
                  aria-label="Forecast confidence percentage"
                  value={confidencePct}
                  onChange={(e) => setConfidencePct(Number(e.target.value))}
                  className="h-2 flex-1 cursor-pointer accent-primary"
                />
                <span className="w-11 text-right font-mono text-xs font-extrabold text-primary tabular-nums">
                  {confidencePct}%
                </span>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Per-Contender Live Voting Cards (Always Display Exact Vote Counts, Share %, Margin & Vote CTA) */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {ranked.map((o, idx) => {
          const isMine = market.myOutcomeId === o.id;
          const isWinner = isSettled && market.winningOutcomeId === o.id;
          const isBusy = castingOutcomeId === o.id;
          const isSurging = recentSurgeId === o.id;
          const isHighlighted = highlightedOutcomeId === o.id;
          const isLeader = idx === 0;
          const isChallenger = idx === 1;
          const label = labelOf(o);
          const baseline = points[0]?.crowd[o.id] ?? o.pct;
          const delta = Math.round((o.pct - baseline) * 10) / 10;
          const rawShareBar = totalVotes > 0 ? Math.max(2, (o.rawVotes / totalVotes) * 100) : 0;
          const behindLeader = first ? Math.max(0, first.rawVotes - o.rawVotes) : 0;

          return (
            <button
              key={o.id}
              type="button"
              disabled={!canCast}
              onClick={() => onVote(o.id, confidencePct)}
              className={`group relative overflow-hidden rounded-lg border p-3 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-primary active:scale-[0.99] ${
                isWinner
                  ? "border-primary bg-primary/10 ring-2 ring-primary/40"
                  : isMine
                    ? "border-primary bg-primary/5 ring-2 ring-primary/30"
                    : isSurging
                      ? "border-accent bg-accent/5 ring-2 ring-accent/30"
                      : isHighlighted
                        ? "border-primary bg-surface-elevated shadow-sm"
                        : "border-line bg-surface hover:border-primary/80 hover:bg-surface-elevated/60 hover:shadow-sm"
              } ${!canCast && !isMine && !isWinner ? "opacity-85" : "cursor-pointer"}`}
            >
              {isSurging && (
                <span
                  className="animate-float-up pointer-events-none absolute top-2 right-3 z-20 rounded-full px-2 py-0.5 font-mono text-[10px] font-extrabold text-white shadow"
                  style={{ backgroundColor: o.color }}
                >
                  +1 VOTE
                </span>
              )}

              <div className="relative z-10 flex items-start gap-3">
                {o.avatarId ? (
                  <div className="flex flex-col items-center gap-1">
                    <CandidateAvatar outcome={o} size="lg" />
                    <span
                      className="font-mono text-xs font-extrabold tabular-nums"
                      style={{ color: o.color }}
                    >
                      {o.pct.toFixed(1)}%
                    </span>
                  </div>
                ) : (
                  <ContenderGoalDonut pct={o.pct} color={o.color} isSurging={isSurging} />
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-sm font-extrabold text-fg">{label}</span>
                  </div>

                  {(o.party || o.role) && (
                    <div className="mt-1 space-y-0.5">
                      {o.party && (
                        <PartyLogoBadge
                          party={o.party}
                          color={o.color}
                          size="xs"
                          showLabel
                        />
                      )}
                      {o.role && (
                        <p className="truncate text-[11px] text-muted" title={o.role}>
                          {o.role}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Prominent Exact Vote Count + Live Rank */}
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono">
                    <span className="text-sm font-extrabold text-fg tabular-nums">
                      {o.rawVotes.toLocaleString("en-IN")}{" "}
                      <span className="text-[11px] font-semibold text-muted">
                        {lang === "hi" ? "वोट" : o.rawVotes === 1 ? "vote" : "votes"}
                      </span>
                    </span>
                    <span
                      className={`text-[10px] font-bold tabular-nums ${
                        delta >= 0 ? "text-primary" : "text-crimson"
                      }`}
                    >
                      {delta >= 0 ? `+${delta.toFixed(1)}%` : `${delta.toFixed(1)}%`}
                    </span>
                  </div>

                  {/* Proportion Bar */}
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-track">
                    <div
                      className="h-full rounded-full transition-all duration-700 ease-out"
                      style={{ width: `${rawShareBar}%`, backgroundColor: o.color }}
                    />
                  </div>

                  {/* Rank + Action / Margin Row */}
                  <div className="mt-2 flex items-center justify-between gap-1 font-mono text-[10px]">
                    <span className="truncate">
                      {isWinner ? (
                        <span className="inline-flex items-center gap-1 font-bold text-primary">
                          <Trophy className="size-3" /> WINNER
                        </span>
                      ) : isLeader ? (
                        <span className="inline-flex items-center gap-1 font-bold" style={{ color: o.color }}>
                          <Crown className="size-3" /> +{voteMargin.toLocaleString("en-IN")} lead
                        </span>
                      ) : isChallenger ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-accent tabular-nums">
                          <Flame className="size-3" /> -{behindLeader.toLocaleString("en-IN")} behind
                        </span>
                      ) : (
                        <span className="text-muted tabular-nums">
                          #{idx + 1} · -{behindLeader.toLocaleString("en-IN")}
                        </span>
                      )}
                    </span>

                    <span
                      className={`shrink-0 font-bold ${
                        isMine
                          ? "text-primary"
                          : canCast
                            ? "text-primary group-hover:underline"
                            : "text-muted"
                      }`}
                    >
                      {isBusy
                        ? lang === "hi"
                          ? "सत्यापन..."
                          : "Verifying..."
                        : isMine
                          ? revising
                            ? lang === "hi"
                              ? "बदलें"
                              : "Update"
                            : lang === "hi"
                              ? "आपका वोट ✓"
                              : "Voted ✓"
                          : canCast
                            ? lang === "hi"
                              ? "वोट करें →"
                              : "Vote →"
                            : `MRP ${o.balancedPct.toFixed(0)}%`}
                    </span>
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* LIVE VOTING ROLL: Real-Time "Who Voted & For Whom" Stream */}
      <div className="rounded-lg border border-line bg-bg/70">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-primary" />
            <div>
              <h3 className="text-xs font-extrabold text-fg">
                {lang === "hi"
                  ? "लाइव वोटिंग रोल — किसने किसे वोट दिया"
                  : "Live Voting Roll — Who Voted & For Whom"}
              </h3>
              <p className="font-mono text-[10px] text-muted">
                {lang === "hi"
                  ? `ताज़ा दर्ज मत (${totalVotes.toLocaleString("en-IN")} कुल मतदाताओं में से)`
                  : `Latest verified & public ballots out of ${totalVotes.toLocaleString("en-IN")} total voters`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-md border border-line bg-surface p-0.5 font-mono text-[10px]">
            <button
              type="button"
              onClick={() => setRollFilter("all")}
              className={`rounded px-2 py-1 font-semibold transition-colors ${
                rollFilter === "all" ? "bg-primary text-white" : "text-muted hover:text-fg"
              }`}
            >
              {lang === "hi" ? "सभी" : "All"} ({recentVotes.length})
            </button>
            <button
              type="button"
              onClick={() => setRollFilter("verified")}
              className={`rounded px-2 py-1 font-semibold transition-colors ${
                rollFilter === "verified" ? "bg-primary text-white" : "text-muted hover:text-fg"
              }`}
            >
              {lang === "hi" ? "सत्यापित" : "Verified"} (
              {recentVotes.filter((v) => v.tier === "verified").length})
            </button>
          </div>
        </div>

        {filteredRoll.length === 0 ? (
          <div className="px-4 py-5 text-center font-mono text-xs text-muted">
            {lang === "hi"
              ? "लाइव मत लोड हो रहे हैं — पहले मतदाता बनें!"
              : "Live voter stream ready — cast your vote above to appear here immediately."}
          </div>
        ) : (
          <ul className="divide-y divide-line/60">
            {filteredRoll.map((vote) => {
              const target = outcomeById.get(vote.outcomeId);
              const isMe =
                Boolean(userHandle) &&
                vote.handle.toLowerCase() === userHandle?.toLowerCase();
              return (
                <li
                  key={String(vote.id)}
                  className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3.5 py-2 text-xs transition-colors ${
                    isMe ? "bg-primary/5" : "hover:bg-surface/60"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: target?.color ?? "var(--color-primary)" }}
                    />
                    <span className="truncate font-bold text-fg">{vote.handle}</span>
                    {isMe && (
                      <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[9px] font-extrabold text-primary">
                        YOU
                      </span>
                    )}
                    {vote.tier === "verified" && (
                      <ShieldCheck
                        className="size-3.5 shrink-0 text-primary"
                        aria-label="Verified 1.0x Voter"
                      />
                    )}
                    <span className="hidden items-center gap-0.5 font-mono text-[10px] text-muted sm:inline-flex">
                      <MapPin className="size-3" />
                      {vote.city}
                      {vote.state && vote.state !== "India" ? `, ${vote.state}` : ""}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className="inline-flex items-center gap-1 text-muted">
                      <span className="hidden sm:inline">
                        {vote.revised
                          ? lang === "hi"
                            ? "बदला"
                            : "switched to"
                          : lang === "hi"
                            ? "वोट:"
                            : "voted"}
                      </span>
                      <ArrowRight className="size-3 text-muted" />
                    </span>
                    <strong
                      className="font-extrabold"
                      style={{ color: target?.color ?? "var(--color-fg)" }}
                    >
                      {target ? labelOf(target) : vote.outcomeId}
                    </strong>
                    <span className="text-[10px] text-muted tabular-nums">
                      ({vote.confidencePct}%)
                    </span>
                    <span className="text-[10px] text-muted tabular-nums">
                      · {formatRelativeAgo(vote.createdAt, nowMs, lang)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {totalFilteredRollCount > 6 && (
          <div className="border-t border-line px-3.5 py-2 text-center">
            <button
              type="button"
              onClick={() => setExpandRoll((v) => !v)}
              className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-primary hover:underline"
            >
              {expandRoll ? (
                <>
                  <ChevronUp className="size-3.5" />
                  {lang === "hi" ? "कम दिखाएं" : "Show fewer votes"}
                </>
              ) : (
                <>
                  <ChevronDown className="size-3.5" />
                  {lang === "hi"
                    ? `सभी ${totalFilteredRollCount} ताज़ा वोट देखें`
                    : `Show all ${totalFilteredRollCount} recent voters`}
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
