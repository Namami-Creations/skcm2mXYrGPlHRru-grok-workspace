import { useId, useMemo, useState } from "react";
import * as d3 from "d3";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Flame,
  Gauge,
  Minus,
  Scale,
  Zap,
} from "lucide-react";
import type {
  ChartPoint,
  ChartTimeframe,
  Language,
  Outcome,
} from "@/lib/types";

type VelocityBucket = {
  idx: number;
  label: string;
  timestamp: number | null;
  votes: number;
  ratePerMin: number;
  ratePerHour: number;
  outcomeVotes: Record<string, number>;
};

function formatBucketLabel(ts: number, tf: ChartTimeframe): string {
  const d = new Date(ts);
  if (tf === "ALL") {
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  }
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function OutcomeD3Sparkline({
  values,
  color,
  width = 128,
  height = 28,
}: {
  values: number[];
  color: string;
  width?: number;
  height?: number;
}) {
  const gradId = useId();
  const safeValues = values.length >= 2 ? values : [0, values[0] ?? 0];

  const { linePath, areaPath, lastX, lastY } = useMemo(() => {
    const padX = 2;
    const padY = 3;
    const maxVal = Math.max(1, d3.max(safeValues) ?? 1);

    const xScale = d3
      .scaleLinear()
      .domain([0, safeValues.length - 1])
      .range([padX, width - padX]);

    const yScale = d3
      .scaleLinear()
      .domain([0, maxVal])
      .range([height - padY, padY]);

    const lineGen = d3
      .line<number>()
      .x((_, i) => xScale(i))
      .y((d) => yScale(d))
      .curve(d3.curveMonotoneX);

    const areaGen = d3
      .area<number>()
      .x((_, i) => xScale(i))
      .y0(height - padY)
      .y1((d) => yScale(d))
      .curve(d3.curveMonotoneX);

    return {
      linePath: lineGen(safeValues) ?? "",
      areaPath: areaGen(safeValues) ?? "",
      lastX: xScale(safeValues.length - 1),
      lastY: yScale(safeValues[safeValues.length - 1] ?? 0),
    };
  }, [safeValues, width, height]);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-7 w-28 shrink-0 overflow-visible sm:w-32"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
      {linePath && (
        <path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      <circle cx={lastX} cy={lastY} r="2.4" fill={color} />
    </svg>
  );
}

export function VelocityAnalyticsPanel({
  outcomes,
  points,
  volume24h,
  velocityPerMin,
  totalRawVotes,
  timeframe,
  blackoutMasked,
  lang,
}: {
  outcomes: Outcome[];
  points: ChartPoint[];
  volume24h: number[];
  velocityPerMin: number;
  totalRawVotes: number;
  timeframe: ChartTimeframe;
  blackoutMasked?: boolean;
  lang: Language;
}) {
  const [seriesSource, setSeriesSource] = useState<"window" | "hourly12h">("window");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const mainGradId = useId();

  const labelOf = (o: Outcome) => (lang === "hi" && o.labelHi ? o.labelHi : o.label);
  const ranked = useMemo(() => [...outcomes].sort((a, b) => b.pct - a.pct), [outcomes]);

  // Build real time-bucketed accumulation series from ChartPoints (selected timeframe)
  // or 12h SQLite hourly histogram (`volume24h`).
  const buckets = useMemo<VelocityBucket[]>(() => {
    const hasPointVotes = points.some((pt) => (pt.votes ?? 0) > 0);
    const hasHourlyVolume = volume24h.some((v) => v > 0);

    if (seriesSource === "window" && points.length >= 2 && hasPointVotes) {
      const spanMs = Math.max(60_000, points[points.length - 1].t - points[0].t);
      const bucketMinutes = Math.max(1, spanMs / Math.max(1, points.length - 1) / 60_000);
      return points.map((pt, idx) => {
        const votes = pt.votes ?? 0;
        const ratePerMin = Math.round((votes / bucketMinutes) * 100) / 100;
        const ratePerHour = Math.round((votes / (bucketMinutes / 60)) * 10) / 10;
        return {
          idx,
          label: idx === points.length - 1 ? "Latest" : formatBucketLabel(pt.t, timeframe),
          timestamp: pt.t,
          votes,
          ratePerMin,
          ratePerHour,
          outcomeVotes: pt.outcomeVotes ?? {},
        };
      });
    }

    if (hasHourlyVolume) {
      const len = volume24h.length;
      return volume24h.map((v, idx) => {
        const outcomeVotes: Record<string, number> = {};
        for (const o of outcomes) {
          outcomeVotes[o.id] = Math.round((v * o.pct) / 100);
        }
        return {
          idx,
          label: idx === len - 1 ? "Latest 1h" : `-${len - 1 - idx}h`,
          timestamp: null,
          votes: v,
          ratePerMin: Math.round((v / 60) * 100) / 100,
          ratePerHour: v,
          outcomeVotes,
        };
      });
    }

    // Fallback when market has minimal historical buckets
    const len = Math.max(6, points.length || 6);
    return Array.from({ length: len }, (_, idx) => ({
      idx,
      label: idx === len - 1 ? "Now" : `T-${len - 1 - idx}`,
      timestamp: points[idx]?.t ?? null,
      votes: idx === len - 1 ? Math.max(0, Math.round(velocityPerMin)) : 0,
      ratePerMin: idx === len - 1 ? velocityPerMin : 0,
      ratePerHour: idx === len - 1 ? Math.round(velocityPerMin * 60) : 0,
      outcomeVotes: {},
    }));
  }, [seriesSource, points, volume24h, outcomes, timeframe, velocityPerMin]);

  // Velocity KPI summary via D3 statistics
  const stats = useMemo(() => {
    const counts = buckets.map((b) => b.votes);
    const ratesHr = buckets.map((b) => b.ratePerHour);
    const totalWindowVotes = d3.sum(counts);
    const meanVotes = d3.mean(counts) ?? 0;
    const meanRateHr = d3.mean(ratesHr) ?? 0;
    const peakVotes = d3.max(counts) ?? 0;
    const peakIdx = counts.indexOf(peakVotes);
    const surgeRatio = meanVotes > 0 ? Math.round((peakVotes / meanVotes) * 10) / 10 : 1;

    // Compare final 25% of buckets against earlier 75% to determine momentum state
    const splitAt = Math.max(1, Math.floor(counts.length * 0.75));
    const earlyAvg = d3.mean(counts.slice(0, splitAt)) ?? 0;
    const recentAvg = d3.mean(counts.slice(splitAt)) ?? 0;
    const accelPct =
      earlyAvg > 0
        ? Math.round(((recentAvg - earlyAvg) / earlyAvg) * 100)
        : recentAvg > 0
          ? 100
          : 0;

    const momentum: "accelerating" | "steady" | "cooling" =
      accelPct >= 18 ? "accelerating" : accelPct <= -18 ? "cooling" : "steady";

    return {
      totalWindowVotes,
      meanVotes,
      meanRateHr,
      peakVotes,
      peakLabel: buckets[peakIdx]?.label ?? "Now",
      surgeRatio,
      accelPct,
      momentum,
    };
  }, [buckets]);

  // Main D3 Sparkline geometry
  const svgW = 640;
  const svgH = 116;
  const padL = 8;
  const padR = 8;
  const padT = 14;
  const padB = 22;

  const mainD3 = useMemo(() => {
    const count = Math.max(2, buckets.length);
    const maxY = Math.max(1, d3.max(buckets, (b) => b.votes) ?? 1);

    const xScale = d3
      .scaleLinear()
      .domain([0, count - 1])
      .range([padL, svgW - padR]);

    const yScale = d3
      .scaleLinear()
      .domain([0, maxY * 1.15])
      .range([svgH - padB, padT]);

    const lineGen = d3
      .line<VelocityBucket>()
      .x((_, i) => xScale(i))
      .y((b) => yScale(b.votes))
      .curve(d3.curveMonotoneX);

    const areaGen = d3
      .area<VelocityBucket>()
      .x((_, i) => xScale(i))
      .y0(svgH - padB)
      .y1((b) => yScale(b.votes))
      .curve(d3.curveMonotoneX);

    const surgeThreshold = Math.max(2, stats.meanVotes * 1.45);
    const surgePoints = buckets
      .map((b, i) => ({ ...b, x: xScale(i), y: yScale(b.votes) }))
      .filter((b) => b.votes >= surgeThreshold);

    return {
      xScale,
      yScale,
      linePath: lineGen(buckets) ?? "",
      areaPath: areaGen(buckets) ?? "",
      meanY: yScale(stats.meanVotes),
      surgePoints,
    };
  }, [buckets, stats.meanVotes]);

  if (blackoutMasked) {
    return (
      <div className="rounded-lg border border-line bg-surface p-4 text-center">
        <Scale className="mx-auto size-5 text-gold" />
        <p className="mt-1.5 font-mono text-xs font-bold uppercase text-fg">
          Velocity Analytics Paused — ECI Section 126 Quiet Window
        </p>
        <p className="mt-1 text-xs text-muted">
          Vote accumulation sparklines resume automatically when the compliance blackout ends.
        </p>
      </div>
    );
  }

  const activeIdx = hoverIdx !== null ? hoverIdx : buckets.length - 1;
  const activeBucket = buckets[activeIdx];
  const activeX = mainD3.xScale(activeIdx);
  const activeY = mainD3.yScale(activeBucket?.votes ?? 0);

  return (
    <section
      aria-label="Velocity Analytics"
      className="apple-surface rounded-xl border border-line/90 p-3.5 sm:p-4"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <Zap className="size-4 text-primary" />
          <h3 className="font-mono text-xs font-bold tracking-wider text-fg uppercase">
            {lang === "hi" ? "वोट गति विश्लेषण (Velocity Analytics)" : "Velocity Analytics"}
          </h3>
          <span className="hidden font-mono text-[11px] text-muted sm:inline">
            ·{" "}
            {lang === "hi"
              ? "समय के साथ वोट संग्रहण दर"
              : "Vote accumulation rate & momentum"}
          </span>
        </div>

        {/* Source Switcher: Active Timeframe Buckets vs 12h Hourly Pace */}
        <div className="flex rounded-md border border-line bg-bg p-0.5 font-mono text-[11px]">
          <button
            type="button"
            onClick={() => {
              setSeriesSource("window");
              setHoverIdx(null);
            }}
            className={`rounded-xs px-2.5 py-0.5 font-semibold whitespace-nowrap transition-colors ${
              seriesSource === "window" ? "bg-primary text-white" : "text-muted hover:text-fg"
            }`}
          >
            {timeframe} {lang === "hi" ? "विंडो" : "Window"}
          </button>
          <button
            type="button"
            onClick={() => {
              setSeriesSource("hourly12h");
              setHoverIdx(null);
            }}
            className={`rounded-xs px-2.5 py-0.5 font-semibold whitespace-nowrap transition-colors ${
              seriesSource === "hourly12h" ? "bg-primary text-white" : "text-muted hover:text-fg"
            }`}
          >
            {lang === "hi" ? "12 घंटे दर" : "12h Hourly"}
          </button>
        </div>
      </div>

      {/* 4-Column Tabular KPI Strip (Hairline Dividers, Zero Nested Card Clutter) */}
      <div className="mt-3 grid grid-cols-2 divide-y divide-line border-b border-line pb-3 font-mono sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="pb-2 sm:pr-3 sm:pb-0">
          <p className="text-[10px] uppercase tracking-wider text-muted">
            {lang === "hi" ? "लाइव वेग" : "Live Rate"}
          </p>
          <p className="mt-0.5 text-base font-extrabold text-fg tabular-nums">
            {velocityPerMin.toFixed(1)}
            <span className="ml-1 text-[10px] font-medium text-muted">votes/min</span>
          </p>
        </div>

        <div className="pb-2 pl-3 sm:px-3 sm:pb-0">
          <p className="text-[10px] uppercase tracking-wider text-muted">
            {lang === "hi" ? "पीक सर्ज" : "Peak Surge"}
          </p>
          <p className="mt-0.5 text-base font-extrabold text-fg tabular-nums">
            {stats.peakVotes.toLocaleString("en-IN")}
            <span className="ml-1.5 text-[10px] font-semibold text-primary">
              {stats.surgeRatio.toFixed(1)}x avg
            </span>
          </p>
        </div>

        <div className="pt-2 sm:px-3 sm:pt-0">
          <p className="text-[10px] uppercase tracking-wider text-muted">
            {lang === "hi" ? "औसत गति" : "Avg Pace"}
          </p>
          <p className="mt-0.5 text-base font-extrabold text-fg tabular-nums">
            {stats.meanRateHr.toFixed(1)}
            <span className="ml-1 text-[10px] font-medium text-muted">votes/hr</span>
          </p>
        </div>

        <div className="pt-2 pl-3 sm:pt-0">
          <p className="text-[10px] uppercase tracking-wider text-muted">
            {lang === "hi" ? "मोमेंटम संकेत" : "Momentum"}
          </p>
          <div className="mt-0.5 flex items-center gap-1 text-sm font-extrabold tabular-nums">
            {stats.momentum === "accelerating" ? (
              <>
                <Flame className="size-3.5 shrink-0 text-primary" />
                <span className="text-primary">
                  {lang === "hi" ? "तेज़ी" : "Accelerating"}
                </span>
                <span className="text-[10px] text-muted">
                  (+{Math.abs(stats.accelPct)}%)
                </span>
              </>
            ) : stats.momentum === "cooling" ? (
              <>
                <ArrowDownRight className="size-3.5 shrink-0 text-crimson" />
                <span className="text-crimson">{lang === "hi" ? "धीमा" : "Cooling"}</span>
                <span className="text-[10px] text-muted">({stats.accelPct}%)</span>
              </>
            ) : (
              <>
                <Gauge className="size-3.5 shrink-0 text-cyan" />
                <span className="text-cyan">{lang === "hi" ? "स्थिर" : "Steady"}</span>
                <span className="text-[10px] text-muted">
                  ({stats.accelPct >= 0 ? `+${stats.accelPct}` : stats.accelPct}%)
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Primary D3 Vote Accumulation Sparkline */}
      <div className="mt-3">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
          <div className="flex items-center gap-2 text-muted">
            <Activity className="size-3.5 text-primary" />
            <span className="font-semibold text-fg">
              {lang === "hi" ? "कुल वोट संचय स्पार्कलाइन" : "Aggregate Vote Accumulation Curve"}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {stats.totalWindowVotes.toLocaleString("en-IN")} /{" "}
              {totalRawVotes.toLocaleString("en-IN")} {lang === "hi" ? "वोट" : "votes"}
            </span>
          </div>

          {activeBucket && (
            <div className="flex items-center gap-2 text-[10px] tabular-nums">
              <span className="font-bold text-fg">{activeBucket.label}</span>
              <span className="text-muted">·</span>
              <span className="font-bold text-primary">
                {activeBucket.votes.toLocaleString("en-IN")} votes
              </span>
              <span className="text-muted">({activeBucket.ratePerHour.toFixed(1)}/hr)</span>
            </div>
          )}
        </div>

        <div className="relative w-full rounded-md border border-line/70 bg-bg/60 px-2 py-1.5">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="h-28 w-full select-none"
            role="img"
            aria-label="D3 vote accumulation velocity sparkline"
            onMouseLeave={() => setHoverIdx(null)}
            onMouseMove={(e) => {
              if (buckets.length < 2) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = ((e.clientX - rect.left) / rect.width) * svgW;
              const clamped = Math.max(padL, Math.min(svgW - padR, relX));
              const idx = Math.round(
                ((clamped - padL) / (svgW - padL - padR)) * (buckets.length - 1),
              );
              setHoverIdx(Math.max(0, Math.min(buckets.length - 1, idx)));
            }}
          >
            <defs>
              <linearGradient id={mainGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.32" />
                <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Baseline Mean Dashed Reference Line */}
            <line
              x1={padL}
              y1={mainD3.meanY}
              x2={svgW - padR}
              y2={mainD3.meanY}
              stroke="var(--color-muted)"
              strokeDasharray="4 4"
              strokeWidth="1"
              opacity="0.5"
            />
            <text
              x={svgW - padR - 2}
              y={Math.max(11, mainD3.meanY - 4)}
              textAnchor="end"
              fill="var(--color-muted)"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              avg {stats.meanVotes.toFixed(1)}
            </text>

            {/* D3 Area + Line Paths */}
            {mainD3.areaPath && <path d={mainD3.areaPath} fill={`url(#${mainGradId})`} />}
            {mainD3.linePath && (
              <path
                d={mainD3.linePath}
                fill="none"
                stroke="var(--color-primary)"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Surge Peak Markers (>= 1.45x mean) */}
            {mainD3.surgePoints.map((sp) => (
              <circle
                key={`surge-${sp.idx}`}
                cx={sp.x}
                cy={sp.y}
                r="3.2"
                fill="var(--color-accent)"
                stroke="var(--color-surface)"
                strokeWidth="1.2"
              />
            ))}

            {/* Hover Scrubber Crosshair */}
            {activeBucket && (
              <g>
                <line
                  x1={activeX}
                  y1={padT}
                  x2={activeX}
                  y2={svgH - padB}
                  stroke="var(--color-fg)"
                  strokeOpacity="0.25"
                  strokeWidth="1"
                />
                <circle
                  cx={activeX}
                  cy={activeY}
                  r="4"
                  fill="var(--color-primary)"
                  stroke="var(--color-surface)"
                  strokeWidth="1.8"
                />
              </g>
            )}

            {/* X-Axis Timestamps */}
            {buckets.length > 1 &&
              [0, Math.floor((buckets.length - 1) / 2), buckets.length - 1].map((idx) => (
                <text
                  key={`vx-${idx}`}
                  x={mainD3.xScale(idx)}
                  y={svgH - 5}
                  textAnchor={
                    idx === 0 ? "start" : idx === buckets.length - 1 ? "end" : "middle"
                  }
                  fill="var(--color-muted)"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {buckets[idx]?.label}
                </text>
              ))}
          </svg>

          {/* Interactive Hover Tooltip */}
          {hoverIdx !== null && activeBucket && (() => {
            const xPct = (activeX / svgW) * 100;
            const flipLeft = xPct > 58;
            const ratioVsMean =
              stats.meanVotes > 0
                ? Math.round((activeBucket.votes / stats.meanVotes) * 10) / 10
                : 1;
            return (
              <div
                role="tooltip"
                className="animate-tooltip-enter pointer-events-none absolute top-2 z-20 w-48 rounded-md border border-line bg-surface/98 px-2.5 py-2 font-mono text-[10px] shadow-md tabular-nums"
                style={
                  flipLeft
                    ? { right: `${Math.max(2, 100 - xPct + 2)}%` }
                    : { left: `${Math.min(68, Math.max(3, xPct + 2))}%` }
                }
              >
                <div className="flex items-center justify-between border-b border-line pb-1 font-bold text-fg">
                  <span>{activeBucket.label}</span>
                  <span className="text-primary">{activeBucket.votes} votes</span>
                </div>
                <div className="mt-1 space-y-0.5 text-muted">
                  <div className="flex justify-between">
                    <span>Rate</span>
                    <span className="font-semibold text-fg">
                      {activeBucket.ratePerHour.toFixed(1)}/hr · {activeBucket.ratePerMin.toFixed(2)}/m
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Vs. Baseline</span>
                    <span
                      className={
                        ratioVsMean >= 1.45
                          ? "font-bold text-accent"
                          : "font-semibold text-fg"
                      }
                    >
                      {ratioVsMean.toFixed(1)}x avg
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Per-Outcome D3 Momentum Sparklines */}
      <div className="mt-3 border-t border-line pt-3">
        <div className="mb-2 flex items-center justify-between font-mono text-[10px] text-muted">
          <span className="font-bold uppercase tracking-wider text-fg">
            {lang === "hi" ? "विकल्प-वार वोट गति" : "Outcome Velocity Sparklines"}
          </span>
          <span>
            {lang === "hi" ? "स्पार्कलाइन · विंडो वोट · गति" : "D3 Trend · Window Votes · Pace"}
          </span>
        </div>

        <div className="divide-y divide-line/70">
          {ranked.map((o) => {
            const series = buckets.map((b) => b.outcomeVotes[o.id] ?? 0);
            const sumOutcomeVotes = d3.sum(series);
            const mid = Math.max(1, Math.floor(series.length / 2));
            const firstHalf = d3.mean(series.slice(0, mid)) ?? 0;
            const secondHalf = d3.mean(series.slice(mid)) ?? 0;
            const paceDiff = Math.round((secondHalf - firstHalf) * 10) / 10;
            const isRising = paceDiff > 0.15;
            const isFalling = paceDiff < -0.15;

            return (
              <div
                key={o.id}
                className="flex items-center justify-between gap-3 py-2 font-mono text-xs"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: o.color }}
                  />
                  <span className="truncate font-semibold text-fg">{labelOf(o)}</span>
                  <span className="hidden text-[10px] text-muted tabular-nums sm:inline">
                    {o.pct.toFixed(1)}%
                  </span>
                </div>

                <OutcomeD3Sparkline values={series} color={o.color} />

                <div className="flex w-28 shrink-0 items-center justify-end gap-2 text-right tabular-nums sm:w-36">
                  <span className="text-[11px] font-bold text-fg">
                    {sumOutcomeVotes.toLocaleString("en-IN")}
                    <span className="ml-0.5 text-[10px] font-normal text-muted">v</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${
                      isRising
                        ? "text-emerald-600 dark:text-emerald-400"
                        : isFalling
                          ? "text-crimson"
                          : "text-muted"
                    }`}
                  >
                    {isRising ? (
                      <ArrowUpRight className="size-3" />
                    ) : isFalling ? (
                      <ArrowDownRight className="size-3" />
                    ) : (
                      <Minus className="size-3" />
                    )}
                    <span>
                      {isRising
                        ? lang === "hi"
                          ? "बढ़त"
                          : "Surge"
                        : isFalling
                          ? lang === "hi"
                            ? "धीमा"
                            : "Easing"
                          : lang === "hi"
                            ? "स्थिर"
                            : "Steady"}
                    </span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
