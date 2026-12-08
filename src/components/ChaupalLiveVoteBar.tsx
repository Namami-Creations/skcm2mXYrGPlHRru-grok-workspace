import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  ShieldCheck,
  Users,
  Vote,
} from "lucide-react";
import { APPLE_EASE } from "@/components/PageTransition";
import type { Language, MarketDetailResponse, MarketSummary } from "@/lib/types";

const CONFIDENCE_PRESETS = [60, 75, 90] as const;

export function ChaupalLiveVoteBar({
  activeMarket,
  markets,
  detail,
  castingOutcomeId,
  castMessage,
  recentSurgeId,
  lang,
  onSelectMarket,
  onCast,
}: {
  activeMarket: MarketSummary | null;
  markets: MarketSummary[];
  detail: MarketDetailResponse | null;
  castingOutcomeId: string | null;
  castMessage: string | null;
  recentSurgeId: string | null;
  lang: Language;
  onSelectMarket: (marketId: string) => void;
  onCast: (outcomeId: string, confidencePct: number) => void;
}) {
  const [compact, setCompact] = useState(false);
  const [confidencePct, setConfidencePct] = useState<number>(75);
  const [hoveredOutcomeId, setHoveredOutcomeId] = useState<string | null>(null);

  const sortedOutcomes = useMemo(() => {
    if (!activeMarket) return [];
    return [...activeMarket.outcomes].sort((a, b) => b.pct - a.pct);
  }, [activeMarket]);

  // Compute recent momentum delta per outcome from real chart history when available
  const outcomeDeltas = useMemo(() => {
    const map = new Map<string, number>();
    if (!activeMarket || !detail || detail.market.id !== activeMarket.id) return map;
    const pts = detail.chart;
    if (pts.length < 2) return map;
    const prev = pts[Math.max(0, pts.length - 4)];
    const latest = pts[pts.length - 1];
    for (const o of activeMarket.outcomes) {
      const a = prev.crowd[o.id];
      const b = latest.crowd[o.id];
      if (typeof a === "number" && typeof b === "number") {
        map.set(o.id, Number((b - a).toFixed(1)));
      }
    }
    return map;
  }, [activeMarket, detail]);

  if (!activeMarket) return null;

  const shortOutcomeLabel = (label: string) => {
    const idx = label.indexOf(" (");
    const base = idx > 0 ? label.slice(0, idx) : label;
    return base.length > 22 ? `${base.slice(0, 21)}…` : base;
  };

  const leader = sortedOutcomes[0];
  const runnerUp = sortedOutcomes[1];
  const leadMargin =
    leader && runnerUp ? Number((leader.pct - runnerUp.pct).toFixed(1)) : 0;
  const maxPct = Math.max(1, ...sortedOutcomes.map((o) => o.pct));
  const totalRaw = Math.max(
    activeMarket.totalRawVotes,
    sortedOutcomes.reduce((sum, o) => sum + o.rawVotes, 0),
  );
  const isLocked = activeMarket.status !== "open" || activeMarket.blackoutMasked;
  const userVotedId = activeMarket.myOutcomeId ?? null;

  return (
    <section
      aria-label="Jan Chaupal Live Voting Bar Graph"
      className="apple-surface sticky top-14 z-20 rounded-xl border border-line/90 p-3.5 sm:top-16 sm:p-4"
    >
      {/* Top Bar: Poll Title + Live Tally + Compact Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-muted">
            <span className="inline-flex items-center gap-1.5 font-bold text-primary">
              <BarChart3 className="size-3.5 shrink-0" />
              <span>{lang === "hi" ? "लाइव वोटिंग बार ग्राफ" : "Live Voting Bar Graph"}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-semibold text-fg tabular-nums">
              <Users className="size-3 text-muted" />
              {totalRaw.toLocaleString("en-IN")} {lang === "hi" ? "वोट" : "votes"}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-primary tabular-nums">
              <ShieldCheck className="size-3" />
              {activeMarket.verifiedPct}% {lang === "hi" ? "सत्यापित" : "verified"}
            </span>
            {leader && !activeMarket.blackoutMasked && (
              <>
                <span aria-hidden="true" className="hidden sm:inline">
                  ·
                </span>
                <span className="hidden font-semibold text-fg tabular-nums sm:inline">
                  {shortOutcomeLabel(leader.label)} +{leadMargin.toFixed(1)}%{" "}
                  {lang === "hi" ? "बढ़त" : "lead"}
                </span>
              </>
            )}
          </div>

          <h2 className="mt-1 truncate text-sm font-bold tracking-tight text-fg sm:text-base">
            {lang === "hi" && activeMarket.questionHi
              ? activeMarket.questionHi
              : activeMarket.question}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Confidence Quick Selector (when expanded & poll open) */}
          {!compact && !isLocked && (
            <div
              className="hidden items-center gap-1 rounded-lg border border-line bg-bg p-0.5 font-mono text-[10px] sm:flex"
              aria-label="Quick vote confidence"
            >
              <span className="px-1.5 font-semibold text-muted">
                {lang === "hi" ? "भरोसा" : "Conf"}
              </span>
              {CONFIDENCE_PRESETS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setConfidencePct(pct)}
                  className={`rounded-md px-2 py-1 font-bold tabular-nums transition-colors ${
                    confidencePct === pct
                      ? "bg-primary text-white shadow-2xs"
                      : "text-muted hover:text-fg"
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setCompact((v) => !v)}
            aria-expanded={!compact}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-line bg-bg px-2.5 py-1 font-mono text-[11px] font-semibold text-fg whitespace-nowrap transition-colors hover:border-primary hover:text-primary"
          >
            {compact ? (
              <>
                <ChevronDown className="size-3.5" />
                <span>{lang === "hi" ? "बार खोलें" : "Expand Bars"}</span>
              </>
            ) : (
              <>
                <ChevronUp className="size-3.5" />
                <span>{lang === "hi" ? "संक्षिप्त" : "Compact"}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Quick Poll Switcher Ribbon (switch polls without leaving Jan Chaupal) */}
      {!compact && markets.length > 1 && (
        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
          {markets.slice(0, 6).map((m) => {
            const isSelected = m.id === activeMarket.id;
            const shortTitle =
              (lang === "hi" && m.questionHi ? m.questionHi : m.question).slice(0, 38) +
              ((lang === "hi" && m.questionHi ? m.questionHi : m.question).length > 38 ? "…" : "");
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMarket(m.id)}
                className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-all ${
                  isSelected
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-line bg-bg/70 text-muted hover:border-primary/40 hover:text-fg"
                }`}
              >
                {shortTitle}
              </button>
            );
          })}
        </div>
      )}

      {/* Compact Mode: Single Live Proportional Stacked Bar + Inline Outcome Readout */}
      {compact ? (
        <div className="mt-2.5 space-y-2">
          <div
            className="flex h-3 w-full overflow-hidden rounded-md bg-track"
            role="img"
            aria-label="Compact live voting distribution bar"
          >
            {sortedOutcomes.map((o) => (
              <motion.div
                key={o.id}
                initial={false}
                animate={{ width: `${Math.max(2, o.pct)}%` }}
                transition={{ duration: 0.45, ease: APPLE_EASE }}
                style={{ backgroundColor: o.color }}
                className="h-full border-r border-surface/40 last:border-r-0"
                title={`${o.label}: ${o.pct.toFixed(1)}% (${o.rawVotes.toLocaleString("en-IN")} votes)`}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums">
            {sortedOutcomes.map((o) => (
              <span key={o.id} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block size-2 rounded-xs"
                  style={{ backgroundColor: o.color }}
                />
                <span className="font-semibold text-fg">
                  {shortOutcomeLabel(lang === "hi" && o.labelHi ? o.labelHi : o.label)}
                </span>
                <span className="font-bold text-primary">{o.pct.toFixed(1)}%</span>
                <span className="text-muted">({o.rawVotes.toLocaleString("en-IN")})</span>
              </span>
            ))}
          </div>
        </div>
      ) : activeMarket.blackoutMasked ? (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2.5 font-mono text-xs text-fg">
          <Lock className="size-4 shrink-0 text-gold" />
          <span>
            {lang === "hi"
              ? "ECI धारा 126 शांत अवधि सक्रिय है — वोटिंग जारी है, लाइव प्रतिशत अस्थायी रूप से छिपाए गए हैं।"
              : "ECI Section 126 Quiet Period active — civic discussion stays open while live vote percentages are masked."}
          </span>
        </div>
      ) : (
        /* Full Interactive Live Bar Graph + Direct 1-Tap Voting Right Inside Jan Chaupal */
        <div className="mt-3 space-y-2">
          {sortedOutcomes.map((o, idx) => {
            const isUserChoice = userVotedId === o.id;
            const isCasting = castingOutcomeId === o.id;
            const isSurging = recentSurgeId === o.id;
            const isHovered = hoveredOutcomeId === o.id;
            const delta = outcomeDeltas.get(o.id) ?? 0;
            const relativeBarWidth = Math.max(4, (o.pct / maxPct) * 100);

            return (
              <div
                key={o.id}
                onMouseEnter={() => setHoveredOutcomeId(o.id)}
                onMouseLeave={() => setHoveredOutcomeId(null)}
                className={`group rounded-lg border px-3 py-2 transition-all duration-200 ${
                  isUserChoice
                    ? "border-primary/60 bg-primary/[0.05]"
                    : isHovered
                      ? "border-line bg-surface-elevated/60"
                      : "border-line/70 bg-bg/50"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* Left: Rank + Outcome Name + Stance */}
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-muted tabular-nums">
                      0{idx + 1}
                    </span>
                    <span
                      className="size-2.5 shrink-0 rounded-xs"
                      style={{ backgroundColor: o.color }}
                    />
                    <span className="truncate text-xs font-bold text-fg sm:text-sm">
                      {lang === "hi" && o.labelHi ? o.labelHi : o.label}
                    </span>
                    {isUserChoice && (
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-primary">
                        <CheckCircle2 className="size-3" />
                        <span>{lang === "hi" ? "आपका वोट" : "Your Vote"}</span>
                      </span>
                    )}
                  </div>

                  {/* Right: Live Count + Trend + Percentage + Direct Vote CTA */}
                  <div className="flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums">
                    <span className="text-[11px] text-muted">
                      {o.rawVotes.toLocaleString("en-IN")}{" "}
                      <span className="hidden sm:inline">
                        {lang === "hi" ? "वोट" : "votes"}
                      </span>
                    </span>

                    {Math.abs(delta) >= 0.1 && (
                      <span
                        className={`hidden items-center gap-0.5 text-[11px] font-semibold sm:inline-flex ${
                          delta > 0 ? "text-primary" : "text-crimson"
                        }`}
                        title="Recent shift"
                      >
                        {delta > 0 ? (
                          <ArrowUpRight className="size-3" />
                        ) : (
                          <ArrowDownRight className="size-3" />
                        )}
                        {delta > 0 ? "+" : ""}
                        {delta.toFixed(1)}%
                      </span>
                    )}

                    <span className="min-w-[46px] text-right text-sm font-extrabold text-fg">
                      {o.pct.toFixed(1)}%
                    </span>

                    {!isLocked && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        disabled={Boolean(castingOutcomeId)}
                        onClick={() => onCast(o.id, confidencePct)}
                        className={`inline-flex min-h-7 items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
                          isUserChoice
                            ? "border border-primary/50 bg-primary/15 text-primary hover:bg-primary hover:text-white"
                            : "border border-line bg-surface text-fg hover:border-primary hover:bg-primary hover:text-white"
                        } disabled:opacity-50`}
                      >
                        <Vote className="size-3" />
                        <span>
                          {isCasting
                            ? "..."
                            : isUserChoice
                              ? lang === "hi"
                                ? "बदलें"
                                : "Update"
                              : lang === "hi"
                                ? "वोट करें"
                                : "Vote"}
                        </span>
                      </motion.button>
                    )}
                  </div>
                </div>

                {/* Live Animated Horizontal Bar */}
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="relative h-2.5 flex-1 overflow-hidden rounded-sm bg-track">
                    <motion.div
                      initial={false}
                      animate={{ width: `${Math.min(100, o.pct)}%` }}
                      transition={{ duration: 0.5, ease: APPLE_EASE }}
                      style={{ backgroundColor: o.color }}
                      className={`h-full rounded-sm ${isSurging ? "liquid-shimmer" : ""}`}
                    />
                    {/* Subtle peak reference hairline showing relative dominance */}
                    {idx > 0 && relativeBarWidth < 98 && (
                      <div
                        className="pointer-events-none absolute top-0 bottom-0 w-px bg-fg/10"
                        style={{ left: `${Math.min(100, leader?.pct ?? 100)}%` }}
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Live Feedback Toast / Line inside Bar Graph */}
          <AnimatePresence>
            {castMessage && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: APPLE_EASE }}
                className="flex items-center justify-between gap-2 border-t border-line pt-2 font-mono text-[11px] text-primary"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Activity className="size-3.5 shrink-0" />
                  {castMessage}
                </span>
                <span className="text-muted">
                  {lang === "hi" ? "चैट के साथ लाइव सिंक" : "Synced live with chat"}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
