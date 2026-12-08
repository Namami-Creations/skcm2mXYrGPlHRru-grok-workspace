import { useCallback, useEffect, useMemo, useState } from "react";
import * as d3 from "d3";
import {
  ArrowRight,
  MessageSquare,
  Minus,
  Radio,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import type {
  SentimentPolarity,
  SocialPulseSummary,
} from "@/lib/sentimentAnalyzer";
import type { Language } from "@/lib/types";

type SegmentDatum = {
  id: SentimentPolarity;
  label: string;
  labelHi: string;
  count: number;
  pct: number;
  color: string;
};

function relativeAge(ts: number): string {
  const mins = Math.max(1, Math.round((Date.now() - ts) / 60_000));
  if (mins < 60) return `${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.round(hrs / 24)}d`;
}

export function SocialPulse({
  marketId,
  refreshSignal,
  lang,
  onNavigateChaupal,
  onNavigateDebate,
}: {
  marketId: string;
  refreshSignal: number;
  lang: Language;
  onNavigateChaupal?: () => void;
  onNavigateDebate?: () => void;
}) {
  const [scope, setScope] = useState<"market" | "community">("market");
  const [data, setData] = useState<SocialPulseSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [hoveredSeg, setHoveredSeg] = useState<SentimentPolarity | null>(null);

  const loadPulse = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (marketId) params.set("marketId", marketId);
      params.set("scope", scope);
      const res = await fetch(`/api/social-pulse?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as SocialPulseSummary;
      setData(json);
    } catch {
      // Keep last snapshot while offline
    } finally {
      setLoading(false);
    }
  }, [marketId, scope]);

  useEffect(() => {
    void loadPulse();
  }, [loadPulse, refreshSignal]);

  const segments = useMemo<SegmentDatum[]>(() => {
    if (!data) return [];
    return [
      {
        id: "positive",
        label: "Positive",
        labelHi: "सकारात्मक",
        count: data.positiveCount,
        pct: data.positivePct,
        color: "#16a34a",
      },
      {
        id: "neutral",
        label: "Neutral",
        labelHi: "तटस्थ",
        count: data.neutralCount,
        pct: data.neutralPct,
        color: "#0284c7",
      },
      {
        id: "negative",
        label: "Negative",
        labelHi: "नकारात्मक",
        count: data.negativeCount,
        pct: data.negativePct,
        color: "#e11d48",
      },
    ];
  }, [data]);

  // D3 Pie & Arc geometry for Sentiment Donut Ring
  const donutSize = 148;
  const outerR = 62;
  const innerR = 40;

  const d3Arcs = useMemo(() => {
    const activeSegs = segments.filter((s) => s.count > 0);
    const pieGen = d3
      .pie<SegmentDatum>()
      .value((d) => d.count)
      .sort(null)
      .padAngle(0.03);

    const arcGen = d3
      .arc<d3.PieArcDatum<SegmentDatum>>()
      .innerRadius(innerR)
      .outerRadius(outerR)
      .cornerRadius(4);

    const hoverArcGen = d3
      .arc<d3.PieArcDatum<SegmentDatum>>()
      .innerRadius(innerR - 1)
      .outerRadius(outerR + 4)
      .cornerRadius(4);

    return pieGen(activeSegs).map((slice) => ({
      data: slice.data,
      path: arcGen(slice) ?? "",
      hoverPath: hoverArcGen(slice) ?? "",
    }));
  }, [segments]);

  // D3 Linear scale for the proportional sentiment ratio bar
  const barSegments = useMemo(() => {
    const barW = 300;
    const xScale = d3.scaleLinear().domain([0, 100]).range([0, barW]);
    let cursor = 0;
    return segments.map((seg) => {
      const x = xScale(cursor);
      const w = Math.max(0, xScale(seg.pct));
      cursor += seg.pct;
      return { ...seg, x, w };
    });
  }, [segments]);

  const activeHovered = hoveredSeg ? segments.find((s) => s.id === hoveredSeg) ?? null : null;

  const polarityLabel = (p: SentimentPolarity) => {
    if (p === "positive") return lang === "hi" ? "सकारात्मक" : "Positive";
    if (p === "negative") return lang === "hi" ? "नकारात्मक" : "Negative";
    return lang === "hi" ? "तटस्थ" : "Neutral";
  };

  return (
    <section
      aria-label="SocialPulse Sentiment Analysis"
      className="apple-surface flex flex-col justify-between rounded-xl border border-line/90 p-3.5 sm:p-4"
    >
      <div>
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <Radio className="size-4 text-primary" />
            <h3 className="font-mono text-xs font-bold tracking-wider text-fg uppercase">
              {lang === "hi" ? "सोशल पल्स भावना (SocialPulse)" : "SocialPulse"}
            </h3>
            {data && (
              <span className="font-mono text-[10px] text-muted tabular-nums">
                · {data.wallCount} {lang === "hi" ? "वॉल" : "wall"} / {data.debateCount}{" "}
                {lang === "hi" ? "बहस" : "debates"}
              </span>
            )}
          </div>

          <div className="flex rounded-md border border-line bg-bg p-0.5 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => setScope("market")}
              className={`rounded-xs px-2.5 py-0.5 font-semibold whitespace-nowrap transition-colors ${
                scope === "market" ? "bg-primary text-white" : "text-muted hover:text-fg"
              }`}
            >
              {lang === "hi" ? "यह पोल" : "This Poll"}
            </button>
            <button
              type="button"
              onClick={() => setScope("community")}
              className={`rounded-xs px-2.5 py-0.5 font-semibold whitespace-nowrap transition-colors ${
                scope === "community" ? "bg-primary text-white" : "text-muted hover:text-fg"
              }`}
            >
              {lang === "hi" ? "पूरा समुदाय" : "Community"}
            </button>
          </div>
        </div>

        {loading && !data ? (
          <div className="mt-4 space-y-3">
            <div className="h-32 animate-pulse rounded-md bg-track/50" />
            <div className="h-16 animate-pulse rounded-md bg-track/40" />
          </div>
        ) : !data || data.totalAnalyzed === 0 ? (
          <div className="mt-4 rounded-md border border-dashed border-line bg-bg/60 p-5 text-center font-mono text-xs text-muted">
            {lang === "hi"
              ? "अभी तक कोई सामुदायिक पोस्ट या बहस दर्ज नहीं हुई है।"
              : "No recent community wall posts or debates yet. Share the first ground insight in Jan Chaupal."}
          </div>
        ) : (
          <>
            {/* Main D3 Donut + Ratio Breakdown */}
            <div className="mt-3 grid grid-cols-1 items-center gap-4 border-b border-line pb-3 sm:grid-cols-12">
              {/* D3 Sentiment Donut Ring */}
              <div className="relative flex flex-col items-center justify-center sm:col-span-5">
                <svg
                  viewBox={`0 0 ${donutSize} ${donutSize}`}
                  className="size-36 select-none overflow-visible"
                  role="img"
                  aria-label={`D3 sentiment ratio donut: ${data.positivePct}% positive, ${data.neutralPct}% neutral, ${data.negativePct}% negative`}
                >
                  <g transform={`translate(${donutSize / 2}, ${donutSize / 2})`}>
                    <circle
                      r={(outerR + innerR) / 2}
                      fill="none"
                      stroke="var(--color-track)"
                      strokeWidth={outerR - innerR}
                      opacity="0.35"
                    />
                    {d3Arcs.map((arc) => {
                      const isHovered = hoveredSeg === arc.data.id;
                      const isDimmed = hoveredSeg !== null && !isHovered;
                      return (
                        <path
                          key={arc.data.id}
                          d={isHovered ? arc.hoverPath : arc.path}
                          fill={arc.data.color}
                          opacity={isDimmed ? 0.35 : 1}
                          className="cursor-pointer transition-opacity duration-150"
                          onMouseEnter={() => setHoveredSeg(arc.data.id)}
                          onMouseLeave={() => setHoveredSeg(null)}
                        />
                      );
                    })}
                    <text
                      y="-4"
                      textAnchor="middle"
                      fill="var(--color-fg)"
                      fontSize="16"
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {activeHovered
                        ? `${activeHovered.pct.toFixed(0)}%`
                        : `${data.netScore >= 0 ? "+" : ""}${data.netScore}`}
                    </text>
                    <text
                      y="12"
                      textAnchor="middle"
                      fill="var(--color-muted)"
                      fontSize="9"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {activeHovered
                        ? activeHovered.label.toUpperCase()
                        : lang === "hi"
                          ? "नेट स्कोर"
                          : "NET PULSE"}
                    </text>
                  </g>
                </svg>

                <p className="mt-1 font-mono text-[10px] text-muted tabular-nums">
                  {data.totalAnalyzed} {lang === "hi" ? "विश्लेषित संकेत" : "signals analyzed"}
                  {scope === "market" && data.scope === "community"
                    ? " · community fallback"
                    : ""}
                </p>
              </div>

              {/* Sentiment Ratios & D3 Proportional Bar */}
              <div className="space-y-2.5 sm:col-span-7">
                {/* D3 Proportional Ratio Bar */}
                <div>
                  <div className="mb-1 flex items-center justify-between font-mono text-[10px] text-muted">
                    <span className="font-semibold uppercase tracking-wider text-fg">
                      {lang === "hi" ? "भावना अनुपात" : "Sentiment Split"}
                    </span>
                    <span className="tabular-nums">
                      {polarityLabel(data.dominantPolarity)} {lang === "hi" ? "प्रमुख" : "leaning"}
                    </span>
                  </div>
                  <svg
                    viewBox="0 0 300 10"
                    className="h-2.5 w-full overflow-hidden rounded-full bg-track"
                    aria-hidden="true"
                  >
                    {barSegments.map((seg) => (
                      <rect
                        key={`bar-${seg.id}`}
                        x={seg.x}
                        y={0}
                        width={seg.w}
                        height={10}
                        fill={seg.color}
                        opacity={hoveredSeg && hoveredSeg !== seg.id ? 0.35 : 1}
                        onMouseEnter={() => setHoveredSeg(seg.id)}
                        onMouseLeave={() => setHoveredSeg(null)}
                      />
                    ))}
                  </svg>
                </div>

                {/* Aligned Positive / Neutral / Negative Rows */}
                <div className="divide-y divide-line/70 font-mono text-xs">
                  {segments.map((seg) => {
                    const Icon =
                      seg.id === "positive"
                        ? ThumbsUp
                        : seg.id === "negative"
                          ? ThumbsDown
                          : Minus;
                    return (
                      <div
                        key={seg.id}
                        onMouseEnter={() => setHoveredSeg(seg.id)}
                        onMouseLeave={() => setHoveredSeg(null)}
                        className={`flex cursor-default items-center justify-between py-1.5 transition-opacity ${
                          hoveredSeg && hoveredSeg !== seg.id ? "opacity-45" : "opacity-100"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Icon className="size-3.5 shrink-0" style={{ color: seg.color }} />
                          <span className="font-semibold text-fg">
                            {lang === "hi" ? seg.labelHi : seg.label}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-2 tabular-nums">
                          <span className="text-[10px] text-muted">
                            {seg.count} {seg.count === 1 ? "post" : "posts"}
                          </span>
                          <span className="w-11 text-right font-extrabold" style={{ color: seg.color }}>
                            {seg.pct.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Latest Classified Community & Debate Signals */}
            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-muted">
                <span className="font-bold uppercase tracking-wider text-fg">
                  {lang === "hi" ? "ताज़ा विश्लेषण पोस्ट" : "Recent Classified Signals"}
                </span>
                <span>{lang === "hi" ? "स्रोत · भावना" : "Source · Sentiment"}</span>
              </div>

              <div className="divide-y divide-line/60">
                {data.recentSignals.slice(0, 3).map((sig) => {
                  const toneColor =
                    sig.polarity === "positive"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : sig.polarity === "negative"
                        ? "text-crimson"
                        : "text-cyan";
                  return (
                    <div key={sig.id} className="py-2">
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span className="truncate text-muted">
                          <strong className="text-fg">{sig.authorLabel}</strong> ·{" "}
                          {sig.source === "wall" ? "Jan Chaupal" : "Debate"} ·{" "}
                          {relativeAge(sig.createdAt)}
                        </span>
                        <span className={`shrink-0 font-bold ${toneColor}`}>
                          {polarityLabel(sig.polarity)}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-muted">
                        {sig.snippet}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Direct Navigation Links to Dedicated Community & Debate Pages */}
      {(onNavigateChaupal || onNavigateDebate) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 font-mono text-[11px]">
          {onNavigateChaupal && (
            <button
              type="button"
              onClick={onNavigateChaupal}
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <span>{lang === "hi" ? "जन चौपाल खोलें" : "Open Jan Chaupal"}</span>
              <ArrowRight className="size-3" />
            </button>
          )}
          {onNavigateDebate && (
            <button
              type="button"
              onClick={onNavigateDebate}
              className="inline-flex items-center gap-1 font-semibold text-muted hover:text-fg hover:underline"
            >
              <MessageSquare className="size-3" />
              <span>{lang === "hi" ? "बहस व रैंक देखें" : "Join Debate & Rank"}</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
