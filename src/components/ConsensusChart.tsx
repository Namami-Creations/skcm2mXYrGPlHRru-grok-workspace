import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Award,
  BarChart3,
  Download,
  Flame,
  LineChart,
  Minus,
  Pin,
  RefreshCw,
  Scale,
  Sparkles,
  Users,
} from "lucide-react";
import {
  ConvictionStreamFunnel,
  InteractiveConsensusDonut,
} from "@/components/DonutCharts";
import { computeHourlyTrends, type HourlyOutcomeTrend } from "@/lib/forecastMath";
import type { CsvUpdateStatus } from "@/lib/consensusPollingService";
import type {
  BrigadeAlert,
  ChartPoint,
  ChartTimeframe,
  Language,
  Outcome,
  UiMode,
} from "@/lib/types";

type ChartMode = "trajectory" | "breakdown" | "swing";
const TIMEFRAMES: ChartTimeframe[] = ["1H", "6H", "24H", "ALL"];

function formatTickTime(ts: number, tf: ChartTimeframe): string {
  const d = new Date(ts);
  if (tf === "ALL") {
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  }
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function HourlyTrendArrow({
  trend,
  compact = false,
}: {
  trend?: HourlyOutcomeTrend;
  compact?: boolean;
}) {
  if (!trend) return null;
  const formattedDelta =
    trend.delta > 0 ? `+${trend.delta.toFixed(1)}%` : `${trend.delta.toFixed(1)}%`;
  const titleText =
    trend.direction === "up"
      ? `Up ${formattedDelta} over the last hour (${trend.fromPct.toFixed(1)}% → ${trend.toPct.toFixed(1)}%)`
      : trend.direction === "down"
        ? `Down ${formattedDelta} over the last hour (${trend.fromPct.toFixed(1)}% → ${trend.toPct.toFixed(1)}%)`
        : `Unchanged (${formattedDelta}) over the last hour`;

  if (trend.direction === "up") {
    return (
      <span
        title={titleText}
        aria-label={titleText}
        className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[10px] font-bold text-emerald-600 tabular-nums dark:text-emerald-400"
      >
        <ArrowUp className="size-3 stroke-[2.5]" aria-hidden="true" />
        {!compact && <span>{formattedDelta}</span>}
      </span>
    );
  }
  if (trend.direction === "down") {
    return (
      <span
        title={titleText}
        aria-label={titleText}
        className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[10px] font-bold text-crimson tabular-nums"
      >
        <ArrowDown className="size-3 stroke-[2.5]" aria-hidden="true" />
        {!compact && <span>{formattedDelta}</span>}
      </span>
    );
  }
  return (
    <span
      title={titleText}
      aria-label={titleText}
      className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[10px] font-medium text-muted tabular-nums"
    >
      <Minus className="size-2.5" aria-hidden="true" />
      {!compact && <span>0.0%</span>}
    </span>
  );
}

function SemiCircleTachometer({
  value,
  max = 100,
  label,
  sublabel,
  color,
  unit = "%",
}: {
  value: number;
  max?: number;
  label: string;
  sublabel: string;
  color: string;
  unit?: string;
}) {
  const clamped = Math.max(0, Math.min(max, value));
  const ratio = clamped / max;
  const angle = -180 + ratio * 180;
  const rad = (angle * Math.PI) / 180;
  const cx = 60;
  const cy = 54;
  const r = 42;
  const nx = cx + (r - 6) * Math.cos(rad);
  const ny = cy + (r - 6) * Math.sin(rad);

  return (
    <div className="flex flex-col items-center justify-between rounded-lg border border-line bg-bg/70 p-2.5">
      <svg viewBox="0 0 120 64" className="h-14 w-28 overflow-visible">
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="var(--color-track)"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${Math.PI * r}`}
          strokeDashoffset={`${Math.PI * r * (1 - ratio)}`}
        />
        <line
          x1={cx}
          y1={cy}
          x2={nx}
          y2={ny}
          stroke="var(--color-fg)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx={cx} cy={cy} r="3.5" fill={color} />
      </svg>
      <div className="text-center font-mono">
        <p className="text-sm font-bold tabular-nums text-fg">
          {value.toFixed(1)}
          <span className="text-[10px] text-muted">{unit}</span>
        </p>
        <p className="text-[10px] uppercase tracking-wider text-muted">{label}</p>
        <p className="text-[10px] font-medium" style={{ color }}>
          {sublabel}
        </p>
      </div>
    </div>
  );
}

export function ConsensusChart({
  outcomes,
  points,
  timeframe,
  onChangeTimeframe,
  brigadeAlert,
  blackoutMasked,
  velocityPerMin,
  volume24h,
  totalRawVotes,
  verifiedPct,
  sybilsBlocked,
  reactions,
  onReact,
  onExportCsv,
  csvUpdateStatus,
  mode,
  lang,
}: {
  outcomes: Outcome[];
  points: ChartPoint[];
  timeframe: ChartTimeframe;
  onChangeTimeframe: (tf: ChartTimeframe) => void;
  brigadeAlert?: BrigadeAlert;
  blackoutMasked?: boolean;
  velocityPerMin: number;
  volume24h: number[];
  totalRawVotes: number;
  verifiedPct: number;
  sybilsBlocked: number;
  reactions: Array<{ emoji: string; label: string; count: number }>;
  onReact: (emoji: string) => void;
  onExportCsv?: () => void;
  csvUpdateStatus?: CsvUpdateStatus;
  mode: UiMode;
  lang: Language;
}) {
  const [chartMode, setChartMode] = useState<ChartMode>("trajectory");
  const [showSuperLayer, setShowSuperLayer] = useState(true);
  const [showBalancedLayer, setShowBalancedLayer] = useState(false);
  const [soloId, setSoloId] = useState<string | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [selectedEventIdx, setSelectedEventIdx] = useState<number | null>(null);
  const [hoveredBarId, setHoveredBarId] = useState<string | null>(null);
  const [hoveredSwingId, setHoveredSwingId] = useState<string | null>(null);
  const [hoveredBucketIdx, setHoveredBucketIdx] = useState<number | null>(null);

  const ranked = useMemo(() => [...outcomes].sort((a, b) => b.pct - a.pct), [outcomes]);
  const leader = ranked[0];
  const runnerUp = ranked[1];
  const leadMargin = leader && runnerUp ? Math.max(0, leader.pct - runnerUp.pct) : 0;

  const hourlyTrends = useMemo(() => {
    const fallbackMap: Record<string, number> = {};
    for (const o of outcomes) fallbackMap[o.id] = o.pct;
    return computeHourlyTrends(
      points,
      outcomes.map((o) => o.id),
      fallbackMap,
    );
  }, [points, outcomes]);

  const superGap = leader ? Math.abs(leader.pct - leader.superPct) : 0;
  const hasAlphaDivergence = superGap >= 2.5;
  const baselinePoint = points[0];
  const maxHist = Math.max(1, ...volume24h);
  const labelOf = (o: Outcome) => (lang === "hi" && o.labelHi ? o.labelHi : o.label);

  // SVG Time-Series Geometry
  const svgW = 680;
  const svgH = 236;
  const padL = 38;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const yMax = useMemo(() => {
    let maxVal = 55;
    for (const pt of points) {
      for (const o of outcomes) {
        maxVal = Math.max(
          maxVal,
          pt.crowd[o.id] ?? 0,
          showSuperLayer ? pt.superforecaster[o.id] ?? 0 : 0,
          showBalancedLayer ? pt.balanced[o.id] ?? 0 : 0,
        );
      }
    }
    return Math.min(100, Math.ceil(maxVal / 10) * 10 + 5);
  }, [points, outcomes, showSuperLayer, showBalancedLayer]);

  const xOf = (idx: number) =>
    points.length <= 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;
  const yOf = (val: number) => padT + plotH - (Math.max(0, Math.min(yMax, val)) / yMax) * plotH;

  const eventPins = useMemo(
    () =>
      points
        .map((pt, idx) => (pt.eventMarker ? { idx, t: pt.t, label: pt.eventMarker } : null))
        .filter((x): x is { idx: number; t: number; label: string } => x !== null),
    [points],
  );

  const activeIdx = hoverIdx !== null ? hoverIdx : points.length - 1;
  const activePoint = points[activeIdx];
  const activeEvent =
    selectedEventIdx !== null
      ? eventPins.find((e) => e.idx === selectedEventIdx)
      : eventPins[eventPins.length - 1] ?? null;

  if (blackoutMasked) {
    return (
      <div className="rounded-lg border border-gold/40 bg-surface p-5 text-center">
        <Scale className="mx-auto size-6 text-gold" />
        <p className="mt-2 font-mono text-xs font-bold uppercase text-fg">
          Probability Trajectory Masked — ECI Section 126 Compliance
        </p>
        <p className="mx-auto mt-1 max-w-md text-xs text-muted">
          Historical probability curves and turnout charts automatically resume after the statutory 48-hour quiet window ends.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-3.5 sm:p-4">
      {/* Brigade / Coordinated Burst Alert Banner */}
      {brigadeAlert?.active && (
        <div className="mb-3 flex items-start gap-2.5 rounded-lg border border-accent/50 bg-accent/10 px-3 py-2 text-xs">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-accent" />
          <div>
            <span className="font-mono text-[11px] font-bold uppercase text-accent">
              Brigade Velocity Anomaly ({brigadeAlert.ratio}x Baseline)
            </span>
            <p className="text-muted">{brigadeAlert.message}</p>
          </div>
        </div>
      )}

      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <LineChart className="size-4 text-primary" />
          <h3 className="font-mono text-xs font-bold tracking-wider text-fg uppercase">
            {lang === "hi" ? "संभावना ग्राफ व रुझान" : "Probability Trajectory & Consensus"}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          {/* Timeframe Selector */}
          <div className="flex rounded-md border border-line bg-bg p-0.5">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onChangeTimeframe(tf)}
                className={`rounded-xs px-2 py-0.5 font-semibold transition-colors ${
                  timeframe === tf ? "bg-primary text-white" : "text-muted hover:text-fg"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Layer Toggles */}
          <button
            type="button"
            onClick={() => setShowSuperLayer((v) => !v)}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 transition-colors ${
              showSuperLayer
                ? "border-cyan bg-cyan/15 font-semibold text-cyan"
                : "border-line bg-bg text-muted hover:text-fg"
            }`}
            title="Overlay Top 5% most accurate forecasters"
          >
            <Sparkles className="size-3" />
            {lang === "hi" ? "शीर्ष 5%" : "Top 5%"}
          </button>

          <button
            type="button"
            onClick={() => setShowBalancedLayer((v) => !v)}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 transition-colors ${
              showBalancedLayer
                ? "border-primary bg-primary/15 font-semibold text-primary"
                : "border-line bg-bg text-muted hover:text-fg"
            }`}
            title="Overlay demographic-balanced national consensus"
          >
            <Users className="size-3" />
            {lang === "hi" ? "संतुलित राय" : "Balanced"}
          </button>

          {/* Chart View Switcher */}
          <div className="flex rounded-md border border-line bg-bg p-0.5">
            {(
              [
                ["trajectory", "Line", LineChart],
                ["breakdown", "Donut & Bars", BarChart3],
                ["swing", "Swing", Activity],
              ] as const
            ).map(([id, text, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setChartMode(id)}
                className={`flex items-center gap-1 rounded-xs px-2 py-0.5 transition-colors ${
                  chartMode === id ? "bg-primary font-bold text-white" : "text-muted hover:text-fg"
                }`}
              >
                <Icon className="size-3" />
                <span className="hidden sm:inline">{text}</span>
              </button>
            ))}
          </div>

          {/* Export Historical Consensus CSV with Silent Background Update Indicator */}
          {onExportCsv && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onExportCsv}
                disabled={points.length === 0}
                title={
                  csvUpdateStatus?.updateAvailable
                    ? `Updated historical consensus available (${csvUpdateStatus.summary}) — click to download latest ${timeframe} CSV (Shortcut: E)`
                    : `Export ${timeframe} historical consensus CSV (Shortcut: E)`
                }
                className={`flex items-center gap-1 rounded-md border px-2 py-1 font-semibold whitespace-nowrap transition-colors disabled:opacity-40 ${
                  csvUpdateStatus?.updateAvailable
                    ? "border-accent bg-accent/15 text-accent hover:bg-accent hover:text-white"
                    : "border-primary/50 bg-primary/10 text-primary hover:bg-primary hover:text-white"
                }`}
              >
                {csvUpdateStatus?.updateAvailable ? (
                  <RefreshCw className="size-3" />
                ) : (
                  <Download className="size-3" />
                )}
                <span>{lang === "hi" ? "CSV निर्यात" : "Export CSV"}</span>
              </button>
              {csvUpdateStatus?.updateAvailable && (
                <button
                  type="button"
                  onClick={onExportCsv}
                  title={`Historical data shifted since last download: ${csvUpdateStatus.summary}`}
                  className="inline-flex items-center gap-1 font-mono text-[10px] font-bold whitespace-nowrap text-accent hover:underline"
                >
                  <span>{lang === "hi" ? "नया अपडेट उपलब्ध" : "Update Available"}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Leader Summary & Smart-Money Divergence Strip */}
      {leader && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/80 bg-bg/70 px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <Award className="size-4 shrink-0 text-primary" />
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="font-mono text-[10px] uppercase text-muted">Leader</span>
              <span className="font-bold text-fg">{labelOf(leader)}</span>
              <HourlyTrendArrow trend={hourlyTrends[leader.id]} />
              <span className="font-mono text-sm font-bold tabular-nums" style={{ color: leader.color }}>
                {leader.pct.toFixed(1)}%
              </span>
              <span className="font-mono text-[11px] text-muted tabular-nums">
                · +{leadMargin.toFixed(1)} pts margin · MRP {leader.balancedPct.toFixed(1)}%
              </span>
            </div>
          </div>

          {hasAlphaDivergence && (
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-cyan">
              <Flame className="size-3.5 shrink-0" />
              <span>
                Top 5% Superforecasters: <strong>{leader.superPct.toFixed(1)}%</strong> (
                {superGap.toFixed(1)} pt gap)
              </span>
            </div>
          )}
        </div>
      )}

      {/* Pro Desk Telemetry Tachometers */}
      {mode === "terminal" && (
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <SemiCircleTachometer
            value={leader?.pct ?? 50}
            label="Consensus Bias"
            sublabel={leadMargin > 12 ? "Decisive Lead" : "Contested Race"}
            color="#ea580c"
            unit="%"
          />
          <SemiCircleTachometer
            value={Math.min(100, velocityPerMin)}
            label="Turnout Velocity"
            sublabel={lang === "hi" ? "लाइव जनमत फ़ीड" : "Live Consensus Feed"}
            color="#0284c7"
            unit=" / min"
          />
          <div className="relative flex flex-col justify-between rounded-lg border border-line bg-bg/70 p-2.5 font-mono">
            <div className="flex items-center justify-between text-[10px] text-muted">
              <span className="uppercase tracking-wider">24h Ballot Velocity</span>
              <span className="font-bold text-primary tabular-nums">
                {totalRawVotes.toLocaleString("en-IN")} total
              </span>
            </div>
            <div
              className="relative my-1.5 flex h-12 items-end gap-1"
              onMouseLeave={() => setHoveredBucketIdx(null)}
            >
              {volume24h.map((v, idx) => (
                <div
                  key={idx}
                  onMouseEnter={() => setHoveredBucketIdx(idx)}
                  style={{ height: `${Math.max(12, Math.round((v / maxHist) * 100))}%` }}
                  className={`flex-1 cursor-pointer rounded-t-xs transition-colors ${
                    hoveredBucketIdx === idx ? "bg-primary" : "bg-primary/65 hover:bg-primary"
                  }`}
                />
              ))}
              {hoveredBucketIdx !== null && volume24h[hoveredBucketIdx] !== undefined && (
                <div
                  role="tooltip"
                  className="animate-tooltip-enter pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md border border-line bg-surface px-2 py-1 text-[10px] font-bold text-fg shadow-md tabular-nums"
                >
                  {volume24h[hoveredBucketIdx].toLocaleString("en-IN")} votes ·{" "}
                  {hoveredBucketIdx === volume24h.length - 1
                    ? "Now"
                    : `-${volume24h.length - 1 - hoveredBucketIdx}h`}
                </div>
              )}
            </div>
            <div className="flex justify-between text-[9px] text-muted">
              <span>-12h</span>
              <span className="text-primary">Real Influx</span>
              <span>Now</span>
            </div>
          </div>
        </div>
      )}

      {/* PRIMARY VIEW: Interactive Multi-Line Time-Series Probability Chart */}
      {chartMode === "trajectory" && (
        <div className="mt-3 rounded-lg border border-line/80 bg-bg/70 p-3">
          {/* Live Hover Readout Bar */}
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
            <div className="flex flex-wrap items-center gap-3">
              {ranked.map((o) => {
                const crowdVal = activePoint?.crowd[o.id] ?? o.pct;
                const superVal = activePoint?.superforecaster[o.id] ?? o.superPct;
                const balVal = activePoint?.balanced[o.id] ?? o.balancedPct;
                const isSelected = soloId === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setSoloId(isSelected ? null : o.id)}
                    className={`flex items-center gap-1.5 rounded px-1.5 py-0.5 transition-opacity ${
                      soloId && !isSelected ? "opacity-35" : "opacity-100"
                    }`}
                  >
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: o.color }}
                    />
                    <span className="font-semibold text-fg">{o.id.toUpperCase()}</span>
                    <HourlyTrendArrow trend={hourlyTrends[o.id]} />
                    <span className="font-bold tabular-nums" style={{ color: o.color }}>
                      {crowdVal.toFixed(1)}%
                    </span>
                    {showSuperLayer && (
                      <span className="text-[10px] text-cyan tabular-nums">
                        (T5 {superVal.toFixed(0)}%)
                      </span>
                    )}
                    {showBalancedLayer && (
                      <span className="text-[10px] text-primary tabular-nums">
                        [MRP {balVal.toFixed(0)}%]
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {activePoint && (
              <span className="text-[10px] text-muted tabular-nums">
                {hoverIdx !== null ? formatTickTime(activePoint.t, timeframe) : "Latest"} ·{" "}
                {timeframe}
              </span>
            )}
          </div>

          {/* Interactive SVG Chart + Floating Exact-Vote Hover Tooltip */}
          <div className="relative w-full">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="h-56 w-full select-none sm:h-64"
              onMouseLeave={() => setHoverIdx(null)}
              onMouseMove={(e) => {
                if (points.length < 2) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = ((e.clientX - rect.left) / rect.width) * svgW;
                const clamped = Math.max(padL, Math.min(svgW - padR, relX));
                const idx = Math.round(((clamped - padL) / plotW) * (points.length - 1));
                setHoverIdx(Math.max(0, Math.min(points.length - 1, idx)));
              }}
            >
              {/* Horizontal Grid Lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const val = Math.round(yMax * frac);
                const y = yOf(val);
                return (
                  <g key={frac}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="var(--color-line)"
                      strokeDasharray={frac === 0 ? undefined : "3 4"}
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 3}
                      textAnchor="end"
                      fill="var(--color-muted)"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {val}%
                    </text>
                  </g>
                );
              })}

              {/* X-Axis Labels */}
              {points.length > 1 &&
                [0, Math.floor((points.length - 1) / 2), points.length - 1].map((idx) => (
                  <text
                    key={`x-${idx}`}
                    x={xOf(idx)}
                    y={svgH - 8}
                    textAnchor={idx === 0 ? "start" : idx === points.length - 1 ? "end" : "middle"}
                    fill="var(--color-muted)"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {idx === points.length - 1 ? "NOW" : formatTickTime(points[idx].t, timeframe)}
                  </text>
                ))}

              {/* Event Marker Vertical Pins */}
              {eventPins.map((ev) => {
                const ex = xOf(ev.idx);
                const isSelected = activeEvent?.idx === ev.idx;
                return (
                  <g
                    key={`ev-${ev.idx}`}
                    className="cursor-pointer"
                    onClick={() => setSelectedEventIdx(ev.idx)}
                  >
                    <line
                      x1={ex}
                      y1={padT}
                      x2={ex}
                      y2={svgH - padB}
                      stroke="var(--color-gold)"
                      strokeWidth={isSelected ? "1.8" : "1"}
                      strokeDasharray="4 3"
                      opacity={isSelected ? 0.9 : 0.5}
                    />
                    <circle
                      cx={ex}
                      cy={padT + 4}
                      r={isSelected ? 5.5 : 4}
                      fill="var(--color-gold)"
                      stroke="var(--color-surface)"
                      strokeWidth="1.5"
                    />
                  </g>
                );
              })}

              {/* Outcome Probability Lines */}
              {ranked.map((o) => {
                const isFaded = soloId !== null && soloId !== o.id;
                const crowdPath = points
                  .map((pt, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(pt.crowd[o.id] ?? 0).toFixed(1)}`)
                  .join(" ");
                const superPath = points
                  .map((pt, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(pt.superforecaster[o.id] ?? 0).toFixed(1)}`)
                  .join(" ");
                const balancedPath = points
                  .map((pt, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(pt.balanced[o.id] ?? 0).toFixed(1)}`)
                  .join(" ");

                return (
                  <g key={o.id} opacity={isFaded ? 0.2 : 1}>
                    {showSuperLayer && (
                      <path
                        d={superPath}
                        fill="none"
                        stroke={o.color}
                        strokeWidth="1.5"
                        strokeDasharray="5 4"
                        opacity="0.7"
                      />
                    )}
                    {showBalancedLayer && (
                      <path
                        d={balancedPath}
                        fill="none"
                        stroke={o.color}
                        strokeWidth="1.5"
                        strokeDasharray="2 3"
                        opacity="0.7"
                      />
                    )}
                    <path
                      d={crowdPath}
                      fill="none"
                      stroke={o.color}
                      strokeWidth="2.6"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}

              {/* Hover Crosshair & Dots */}
              {activePoint && (
                <g>
                  <line
                    x1={xOf(activeIdx)}
                    y1={padT}
                    x2={xOf(activeIdx)}
                    y2={svgH - padB}
                    stroke="var(--color-fg)"
                    strokeOpacity="0.28"
                    strokeWidth="1"
                  />
                  {ranked.map((o) => {
                    if (soloId && soloId !== o.id) return null;
                    return (
                      <circle
                        key={`dot-${o.id}`}
                        cx={xOf(activeIdx)}
                        cy={yOf(activePoint.crowd[o.id] ?? 0)}
                        r="4.5"
                        fill={o.color}
                        stroke="var(--color-surface)"
                        strokeWidth="2"
                      />
                    );
                  })}
                </g>
              )}
            </svg>

            {/* Floating Hover Popup Tooltip showing Exact Vote Counts & Shares */}
            {hoverIdx !== null && activePoint && (() => {
              const xPct = (xOf(activeIdx) / svgW) * 100;
              const flipLeft = xPct > 56;
              const isLatest = activeIdx === points.length - 1;
              return (
                <div
                  role="tooltip"
                  className="animate-tooltip-enter pointer-events-none absolute top-2 z-30 w-56 rounded-lg border border-line bg-surface/98 p-2.5 font-mono text-[11px] shadow-lg backdrop-blur-xs sm:w-64"
                  style={
                    flipLeft
                      ? { right: `${Math.max(2, 100 - xPct + 2)}%` }
                      : { left: `${Math.min(72, Math.max(4, xPct + 2))}%` }
                  }
                >
                  <div className="flex items-center justify-between gap-2 border-b border-line pb-1 text-[10px]">
                    <span className="font-bold text-fg">
                      {isLatest
                        ? lang === "hi"
                          ? "लाइव अभी"
                          : "Live Now"
                        : formatTickTime(activePoint.t, timeframe)}
                    </span>
                    <span className="text-muted tabular-nums">
                      {totalRawVotes.toLocaleString("en-IN")} {lang === "hi" ? "वोट" : "votes"}
                    </span>
                  </div>

                  {activePoint.eventMarker && (
                    <p className="mt-1 text-[10px] font-semibold text-gold">
                      ★ {activePoint.eventMarker}
                    </p>
                  )}

                  <div className="mt-1.5 space-y-1">
                    {ranked
                      .filter((o) => !soloId || soloId === o.id)
                      .map((o) => {
                        const val = activePoint.crowd[o.id] ?? o.pct;
                        const countAtPoint = isLatest
                          ? o.rawVotes
                          : Math.round((val / 100) * totalRawVotes);
                        return (
                          <div
                            key={o.id}
                            className="flex items-center justify-between gap-2 tabular-nums"
                          >
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span
                                className="size-2 shrink-0 rounded-full"
                                style={{ backgroundColor: o.color }}
                              />
                              <span className="truncate font-semibold text-fg">{labelOf(o)}</span>
                            </div>
                            <div className="flex shrink-0 items-baseline gap-1.5">
                              <span className="text-[10px] text-muted">
                                {isLatest ? "" : "~"}
                                {countAtPoint.toLocaleString("en-IN")}
                              </span>
                              <span className="font-extrabold" style={{ color: o.color }}>
                                {val.toFixed(1)}%
                              </span>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Clickable Event Marker Annotations */}
          {eventPins.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line/70 pt-2 font-mono text-[10px]">
              <span className="flex items-center gap-1 font-bold uppercase text-gold">
                <Pin className="size-3" /> News Catalysts:
              </span>
              {eventPins.map((ev) => {
                const isSel = activeEvent?.idx === ev.idx;
                return (
                  <button
                    key={ev.idx}
                    type="button"
                    onClick={() => {
                      setSelectedEventIdx(ev.idx);
                      setHoverIdx(ev.idx);
                    }}
                    className={`rounded border px-2 py-0.5 text-left transition-colors ${
                      isSel
                        ? "border-gold bg-gold/15 font-semibold text-fg"
                        : "border-line bg-surface text-muted hover:text-fg"
                    }`}
                  >
                    {ev.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-muted">
            <span>
              {lang === "hi" ? "ठोस रेखा = जनता की राय" : "Solid = Public Mood"}
              {showSuperLayer
                ? lang === "hi"
                  ? " · डैश = शीर्ष 5% विशेषज्ञ"
                  : " · Dashed = Top 5% Experts"
                : ""}
              {showBalancedLayer
                ? lang === "hi"
                  ? " · बिंदु = संतुलित जनमत"
                  : " · Dotted = Balanced Mood"
                : ""}
            </span>
            <span className="font-semibold text-primary">
              {lang === "hi" ? "लाइव जनमत फ़ीड" : "Live Consensus Feed"}
            </span>
          </div>
        </div>
      )}

      {/* SECONDARY VIEW: Interactive Donut + Moving Race Bars */}
      {chartMode === "breakdown" && (
        <div className="mt-3 grid gap-3 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-5">
            <InteractiveConsensusDonut
              outcomes={outcomes}
              totalCalls={totalRawVotes}
              soloId={soloId}
              onSelectOutcome={setSoloId}
              lang={lang}
            />
          </div>

          <div className="flex min-w-0 flex-col justify-between rounded-lg border border-line/80 bg-bg/75 p-3 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 pb-2 font-mono text-[10px] text-muted">
              <span className="font-bold uppercase tracking-wider text-fg">
                Live Share Bars · Raw vs Top 5% vs MRP
              </span>
              {showSuperLayer && <span className="text-cyan">◆ Top 5% Superforecasters</span>}
            </div>

            <div className="my-2 flex-1 space-y-3">
              {ranked.map((o, idx) => {
                const isFaded = soloId !== null && soloId !== o.id;
                const startVal = baselinePoint?.crowd[o.id] ?? o.pct;
                const swing = Math.round((o.pct - startVal) * 10) / 10;
                const isBarHovered = hoveredBarId === o.id;
                const barWidthPct = Math.max(2.5, Math.min(100, o.pct));
                const insideLabel = barWidthPct >= 26;
                return (
                  <div
                    key={o.id}
                    className="relative"
                    onMouseEnter={() => setHoveredBarId(o.id)}
                    onMouseLeave={() => setHoveredBarId(null)}
                  >
                    <button
                      type="button"
                      onClick={() => setSoloId(soloId === o.id ? null : o.id)}
                      className={`block w-full text-left transition-opacity duration-300 ${
                        isFaded ? "opacity-30" : "opacity-100"
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between font-mono text-[11px]">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="text-[10px] font-bold text-muted">#{idx + 1}</span>
                          <span className="truncate font-bold text-fg">{labelOf(o)}</span>
                          <HourlyTrendArrow trend={hourlyTrends[o.id]} />
                        </div>
                        <div className="flex shrink-0 items-center gap-2 tabular-nums">
                          <span className="text-[10px] text-muted">
                            {o.rawVotes.toLocaleString("en-IN")} {lang === "hi" ? "वोट" : "votes"}
                          </span>
                          <span
                            className={`text-[10px] font-semibold ${
                              swing >= 0 ? "text-primary" : "text-crimson"
                            }`}
                          >
                            {swing >= 0 ? `+${swing.toFixed(1)}%` : `${swing.toFixed(1)}%`}
                          </span>
                          <span className="text-xs font-extrabold" style={{ color: o.color }}>
                            {o.pct.toFixed(1)}%
                          </span>
                        </div>
                      </div>

                      <div className="relative h-7 w-full overflow-hidden rounded-md border border-line bg-surface">
                        <div
                          className="liquid-shimmer relative flex h-full items-center justify-end pr-2 transition-[width] duration-700 ease-out"
                          style={{ width: `${barWidthPct}%`, backgroundColor: o.color }}
                        >
                          {insideLabel && (
                            <span className="whitespace-nowrap font-mono text-[10px] font-extrabold text-white tabular-nums">
                              {o.pct.toFixed(1)}% · {o.rawVotes.toLocaleString("en-IN")}
                            </span>
                          )}
                        </div>
                        {!insideLabel && (
                          <span
                            className="pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap pl-2 font-mono text-[10px] font-bold text-fg transition-[left] duration-700 ease-out tabular-nums"
                            style={{ left: `${barWidthPct}%` }}
                          >
                            {o.pct.toFixed(1)}% · {o.rawVotes.toLocaleString("en-IN")}
                          </span>
                        )}
                        {showSuperLayer && (
                          <div
                            className="pointer-events-none absolute top-0 bottom-0 z-10 flex items-center transition-[left] duration-700"
                            style={{ left: `${Math.min(96, Math.max(2, o.superPct))}%` }}
                          >
                            <div className="h-full w-0.5 bg-fg/70" />
                            <span className="-ml-1.5 text-[10px] text-cyan">◆</span>
                          </div>
                        )}
                      </div>
                    </button>

                    {isBarHovered && (
                      <div
                        role="tooltip"
                        className="animate-tooltip-enter pointer-events-none absolute right-0 bottom-full z-30 mb-1.5 w-60 rounded-lg border border-line bg-surface p-2.5 font-mono text-[10px] shadow-lg tabular-nums"
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-line pb-1">
                          <span className="truncate font-bold text-fg">{labelOf(o)}</span>
                          <span className="font-extrabold" style={{ color: o.color }}>
                            {o.pct.toFixed(1)}%
                          </span>
                        </div>
                        <div className="mt-1.5 space-y-0.5 text-muted">
                          <div className="flex justify-between">
                            <span>Exact Votes</span>
                            <span className="font-bold text-fg">
                              {o.rawVotes.toLocaleString("en-IN")} /{" "}
                              {totalRawVotes.toLocaleString("en-IN")}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>Top 5% Experts</span>
                            <span className="font-bold text-cyan">{o.superPct.toFixed(1)}%</span>
                          </div>
                          <div className="flex justify-between">
                            <span>MRP Balanced</span>
                            <span className="font-bold text-primary">
                              {o.balancedPct.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TERTIARY VIEW: Opening-to-Now Momentum Swing */}
      {chartMode === "swing" && (
        <div className="mt-3 space-y-2.5 rounded-lg border border-line/80 bg-bg/75 p-3">
          {ranked.map((o) => {
            const startVal = baselinePoint?.crowd[o.id] ?? o.pct;
            const swing = Math.round((o.pct - startVal) * 10) / 10;
            const barWidth = Math.min(100, Math.abs(swing) * 6 + 14);
            const isHovered = hoveredSwingId === o.id;
            return (
              <div
                key={o.id}
                onMouseEnter={() => setHoveredSwingId(o.id)}
                onMouseLeave={() => setHoveredSwingId(null)}
                className="relative rounded-md border border-line/70 bg-surface p-2.5 font-mono text-xs transition-colors hover:border-primary/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-bold text-fg">{labelOf(o)}</span>
                    <HourlyTrendArrow trend={hourlyTrends[o.id]} />
                    <span className="text-[10px] text-muted tabular-nums">
                      {o.rawVotes.toLocaleString("en-IN")} {lang === "hi" ? "वोट" : "votes"}
                    </span>
                  </div>
                  <span
                    className={
                      swing >= 0
                        ? "shrink-0 font-bold text-primary tabular-nums"
                        : "shrink-0 font-bold text-crimson tabular-nums"
                    }
                  >
                    {swing >= 0 ? `+${swing.toFixed(1)} pts Surge` : `${swing.toFixed(1)} pts Drop`}
                  </span>
                </div>
                <div className="relative mt-1.5 h-4 w-full overflow-hidden rounded-full bg-track">
                  <div
                    className="flex h-full items-center justify-end rounded-full pr-2 transition-[width] duration-500 ease-out"
                    style={{
                      width: `${barWidth}%`,
                      backgroundColor: swing >= 0 ? o.color : "#e11d48",
                    }}
                  >
                    <span className="text-[9px] font-bold text-white tabular-nums">
                      {o.pct.toFixed(1)}%
                    </span>
                  </div>
                </div>

                {isHovered && (
                  <div
                    role="tooltip"
                    className="animate-tooltip-enter pointer-events-none absolute right-2 bottom-full z-30 mb-1.5 w-56 rounded-lg border border-line bg-surface p-2.5 text-[10px] shadow-lg tabular-nums"
                  >
                    <p className="font-bold text-fg">{labelOf(o)}</p>
                    <div className="mt-1 space-y-0.5 text-muted">
                      <div className="flex justify-between">
                        <span>Exact Votes</span>
                        <span className="font-bold text-fg">
                          {o.rawVotes.toLocaleString("en-IN")} /{" "}
                          {totalRawVotes.toLocaleString("en-IN")}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Window Open → Now</span>
                        <span className="font-bold text-fg">
                          {startVal.toFixed(1)}% → {o.pct.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Conviction Verification Funnel */}
      <div className="mt-3">
        <ConvictionStreamFunnel
          totalRawVotes={totalRawVotes}
          verifiedPct={verifiedPct}
          sybilsBlocked={sybilsBlocked}
        />
      </div>

      {/* Live Pulse Reactions */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {reactions.map((r) => (
            <button
              key={r.emoji}
              type="button"
              onClick={() => onReact(r.emoji)}
              className="flex items-center gap-1.5 rounded-md border border-line bg-bg px-2.5 py-1 font-mono text-[11px] text-fg transition-colors hover:border-primary/60 hover:bg-primary/10"
            >
              <span>{r.emoji}</span>
              <span className="text-muted">{r.label}</span>
              <span className="font-bold text-primary tabular-nums">{r.count}</span>
            </button>
          ))}
        </div>

        {soloId && (
          <button
            type="button"
            onClick={() => setSoloId(null)}
            className="font-mono text-[11px] text-primary underline hover:text-fg"
          >
            Reset Filter
          </button>
        )}
      </div>
    </div>
  );
}
