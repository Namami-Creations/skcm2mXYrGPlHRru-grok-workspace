import { useMemo, useState } from "react";
import * as d3 from "d3";
import {
  ArrowRight,
  Compass,
  Flame,
  Globe2,
  Landmark,
  MapPin,
  ShieldCheck,
  Vote,
} from "lucide-react";
import {
  INDIA_STATES_GEOJSON,
  INDIA_STATE_POLITICS,
  PARTY_LEGEND,
  STATE_POLITICS_BY_NAME,
} from "@/lib/indiaStatesData";
import type { CityBreakdown, Language, MarketSummary, Outcome } from "@/lib/types";

type StateAggregate = {
  state: string;
  totalVotes: number;
  verifiedSharePct: number;
  shares: Record<string, number>;
  dominantOutcomeId: string;
  dominantPct: number;
  divergencePct: number;
  cities: CityBreakdown[];
};

type HeatmapColorMode = "ruling-party" | "consensus" | "divergence";

export function GeographicSentimentHeatmap({
  cities,
  outcomes,
  markets = [],
  selectedCity,
  onSelectCity,
  onOpenStatePoll,
  lang = "en",
}: {
  cities: CityBreakdown[];
  outcomes: Outcome[];
  markets?: MarketSummary[];
  selectedCity?: string;
  onSelectCity?: (city: string) => void;
  onOpenStatePoll?: (pollId: string) => void;
  lang?: Language;
}) {
  const [colorMode, setColorMode] = useState<HeatmapColorMode>("consensus");
  const [hoveredState, setHoveredState] = useState<string | null>(null);
  const [pinnedState, setPinnedState] = useState<string | null>(null);

  const outcomeMap = useMemo(() => new Map(outcomes.map((o) => [o.id, o])), [outcomes]);
  const marketById = useMemo(() => new Map(markets.map((m) => [m.id, m])), [markets]);
  const nationalLeader = useMemo(
    () => [...outcomes].sort((a, b) => b.pct - a.pct)[0] ?? null,
    [outcomes],
  );

  // Count states ruled by each party for transparent summary legend
  const rulingPartyCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of INDIA_STATE_POLITICS) {
      if (!s.hasLegislature) continue;
      const key = ["BJP", "INC", "TVK", "AAP", "TDP", "JMM", "JKNC"].includes(s.rulingParty)
        ? s.rulingParty
        : "NPP";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, []);

  // Aggregate real city-level polling records into state-level consensus metrics
  const stateMap = useMemo(() => {
    const grouped = new Map<string, CityBreakdown[]>();
    for (const c of cities) {
      const normalized =
        c.state === "Chandigarh"
          ? "Punjab"
          : c.state === "New Delhi" || c.state === "NCR"
            ? "Delhi"
            : c.state;
      const arr = grouped.get(normalized) ?? [];
      arr.push(c);
      grouped.set(normalized, arr);
    }

    const result = new Map<string, StateAggregate>();
    for (const [state, stateCities] of grouped.entries()) {
      const totalVotes = stateCities.reduce((sum, c) => sum + c.totalVotes, 0);
      const safeTotal = Math.max(1, totalVotes);

      const shares: Record<string, number> = {};
      for (const o of outcomes) {
        const weightedPct = stateCities.reduce(
          (sum, c) => sum + (c.shares[o.id] ?? 0) * c.totalVotes,
          0,
        );
        shares[o.id] = Number((weightedPct / safeTotal).toFixed(1));
      }

      let dominantOutcomeId = outcomes[0]?.id ?? "";
      let dominantPct = -1;
      for (const o of outcomes) {
        const val = shares[o.id] ?? 0;
        if (val > dominantPct) {
          dominantPct = val;
          dominantOutcomeId = o.id;
        }
      }

      const verifiedSharePct = Math.round(
        stateCities.reduce((sum, c) => sum + c.verifiedSharePct * c.totalVotes, 0) / safeTotal,
      );

      const divergencePct = Number(
        (
          stateCities.reduce((sum, c) => sum + c.divergencePct * c.totalVotes, 0) / safeTotal
        ).toFixed(1),
      );

      result.set(state, {
        state,
        totalVotes,
        verifiedSharePct,
        shares,
        dominantOutcomeId,
        dominantPct: Math.max(0, dominantPct),
        divergencePct,
        cities: [...stateCities].sort((a, b) => b.totalVotes - a.totalVotes),
      });
    }
    return result;
  }, [cities, outcomes]);

  const reportingStates = useMemo(
    () => [...stateMap.values()].sort((a, b) => b.totalVotes - a.totalVotes),
    [stateMap],
  );

  // Sync default selected state with selectedCity if available
  const cityState = useMemo(() => {
    if (!selectedCity) return null;
    const match = cities.find((c) => c.city === selectedCity);
    return match ? (match.state === "Chandigarh" ? "Punjab" : match.state) : null;
  }, [cities, selectedCity]);

  const activeStateName =
    hoveredState ?? pinnedState ?? cityState ?? reportingStates[0]?.state ?? "Uttar Pradesh";
  const activeStateData = stateMap.get(activeStateName) ?? null;
  const activePolitics = STATE_POLITICS_BY_NAME.get(activeStateName) ?? null;
  const activeStatePoll =
    activePolitics?.pollId ? (marketById.get(activePolitics.pollId) ?? null) : null;

  // D3 Mercator projection + GeoPath generator fitted cleanly to a crisp 560x600 SVG canvas
  const { projectedFeatures } = useMemo(() => {
    const projection = d3
      .geoMercator()
      .fitExtent(
        [
          [16, 14],
          [544, 586],
        ],
        INDIA_STATES_GEOJSON as unknown as d3.GeoPermissibleObjects,
      );
    const pathGen = d3.geoPath(projection);

    const features = INDIA_STATES_GEOJSON.features.map((feat) => {
      const d = pathGen(feat as unknown as d3.GeoPermissibleObjects) ?? "";
      const [cx, cy] = pathGen.centroid(feat as unknown as d3.GeoPermissibleObjects);
      const [ox, oy] = feat.properties.labelOffset ?? [0, 0];
      return {
        feature: feat,
        path: d,
        cx: Number.isFinite(cx) ? cx + ox : 0,
        cy: Number.isFinite(cy) ? cy + oy : 0,
      };
    });

    return { projectedFeatures: features };
  }, []);

  // D3 Divergence Color Scale
  const divergenceScale = useMemo(
    () =>
      d3
        .scaleLinear<string>()
        .domain([-20, 0, 20])
        .range(["#e11d48", "#cbd5e1", "#0d9488"])
        .clamp(true),
    [],
  );

  const getStateFill = (
    stateName: string,
  ): { fill: string; isReporting: boolean; hasSolidFill: boolean } => {
    if (colorMode === "ruling-party") {
      const pol = STATE_POLITICS_BY_NAME.get(stateName);
      return {
        fill: pol?.partyColor ?? "#94a3b8",
        isReporting: Boolean(stateMap.get(stateName)),
        hasSolidFill: true,
      };
    }

    const agg = stateMap.get(stateName);
    if (!agg) {
      return { fill: "var(--color-track)", isReporting: false, hasSolidFill: false };
    }
    if (colorMode === "divergence") {
      return { fill: divergenceScale(agg.divergencePct), isReporting: true, hasSolidFill: true };
    }
    const leadColor = outcomeMap.get(agg.dominantOutcomeId)?.color ?? "#0d9488";
    const intensity = d3.scaleLinear().domain([20, 75]).range([0.36, 0.96]).clamp(true)(
      agg.dominantPct,
    );
    const blended = d3.interpolateRgb("#e2eceb", leadColor)(intensity);
    return { fill: blended, isReporting: true, hasSolidFill: true };
  };

  return (
    <section
      aria-label="India Political Map and Geographic Sentiment Heatmap"
      className="apple-surface rounded-xl border border-line/90 p-4 sm:p-5"
    >
      {/* Header + 3-Way Map Mode Switcher */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <Globe2 className="size-4 text-primary" />
            <h2 className="font-bold tracking-wider text-fg uppercase">
              {lang === "hi"
                ? "भारत राजनीतिक मानचित्र व राज्य जनमत हीटमैप"
                : "India Political Map & State Sentiment Heatmap"}
            </h2>
            <span className="text-muted">·</span>
            <span className="font-semibold text-primary tabular-nums">
              {colorMode === "ruling-party"
                ? lang === "hi"
                  ? "28 राज्य + 4 केंद्र शासित प्रदेश"
                  : "28 States + 4 UTs Mapped"
                : `${reportingStates.length} ${lang === "hi" ? "राज्य सक्रिय" : "States Reporting"}`}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            {colorMode === "ruling-party"
              ? lang === "hi"
                ? "प्रत्येक राज्य उसके वर्तमान सत्तारूढ़ दल के रंग में रंगा है — मुख्यमंत्री, गठबंधन व राज्य CM पोल में वोट करने के लिए किसी भी राज्य पर क्लिक करें।"
                : "Every Indian state is colored by its current ruling political party. Click any state to inspect its incumbent Chief Minister, contending parties, and vote in that state's CM poll."
              : lang === "hi"
                ? "D3 जियो-प्रोजेक्शन द्वारा भारतीय राज्यों का लाइव जनमत रंग मानचित्र — किसी भी राज्य पर क्लिक कर शहर-वार आंकड़े देखें।"
                : "Real-time D3 choropleth coloring Indian states by live poll consensus leader or national divergence."}
          </p>
        </div>

        {/* Interactive 3-Mode Control */}
        <div
          role="group"
          aria-label="India map color mode"
          className="flex flex-wrap rounded-lg border border-line bg-bg p-0.5 font-mono text-[11px]"
        >
          <button
            type="button"
            aria-pressed={colorMode === "ruling-party"}
            onClick={() => setColorMode("ruling-party")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold whitespace-nowrap transition-colors ${
              colorMode === "ruling-party"
                ? "bg-primary text-white shadow-2xs"
                : "text-muted hover:text-fg"
            }`}
          >
            <Landmark className="size-3.5" />
            <span>{lang === "hi" ? "सत्तारूढ़ दल" : "Ruling Party"}</span>
          </button>
          <button
            type="button"
            aria-pressed={colorMode === "consensus"}
            onClick={() => setColorMode("consensus")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold whitespace-nowrap transition-colors ${
              colorMode === "consensus"
                ? "bg-primary text-white shadow-2xs"
                : "text-muted hover:text-fg"
            }`}
          >
            <Compass className="size-3.5" />
            <span>{lang === "hi" ? "लाइव जनमत" : "Live Consensus"}</span>
          </button>
          <button
            type="button"
            aria-pressed={colorMode === "divergence"}
            onClick={() => setColorMode("divergence")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold whitespace-nowrap transition-colors ${
              colorMode === "divergence"
                ? "bg-primary text-white shadow-2xs"
                : "text-muted hover:text-fg"
            }`}
          >
            <Flame className="size-3.5" />
            <span>{lang === "hi" ? "विचलन" : "Divergence"}</span>
          </button>
        </div>
      </div>

      {/* Main 12-Column Grid: Crisp D3 India Map (7 cols) + State Politics & Live CM Poll Inspector (5 cols) */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        {/* D3 Projected India Choropleth */}
        <div className="flex flex-col justify-between rounded-xl border border-line/80 bg-bg/60 p-3 lg:col-span-7">
          <div className="relative flex items-center justify-center">
            <svg
              viewBox="0 0 560 600"
              role="img"
              aria-label="Interactive D3 map of Indian states with clear state boundaries and ruling political party colors"
              className="h-[390px] w-full max-w-[530px] select-none sm:h-[475px]"
            >
              <defs>
                <linearGradient id="divergence-heatmap-legend" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#e11d48" />
                  <stop offset="50%" stopColor="#cbd5e1" />
                  <stop offset="100%" stopColor="#0d9488" />
                </linearGradient>
                <filter id="active-state-glow" x="-10%" y="-10%" width="120%" height="120%">
                  <feDropShadow dx="0" dy="1.5" stdDeviation="2.5" floodOpacity="0.28" />
                </filter>
              </defs>

              {projectedFeatures.map(({ feature, path, cx, cy }) => {
                const stateName = feature.properties.name;
                const { fill, hasSolidFill } = getStateFill(stateName);
                const isActive = activeStateName === stateName;
                const agg = stateMap.get(stateName);
                const pol = STATE_POLITICS_BY_NAME.get(stateName);

                const ariaSummary =
                  colorMode === "ruling-party" && pol
                    ? `${stateName}: Ruled by ${pol.rulingPartyFull}, Chief Minister ${pol.chiefMinister}`
                    : agg
                      ? `${stateName}: ${outcomeMap.get(agg.dominantOutcomeId)?.label ?? agg.dominantOutcomeId} leads at ${agg.dominantPct.toFixed(1)}% (${agg.totalVotes} votes)`
                      : `${stateName}: awaiting regional ballots`;

                return (
                  <g
                    key={feature.id}
                    role="button"
                    tabIndex={0}
                    aria-label={ariaSummary}
                    onMouseEnter={() => setHoveredState(stateName)}
                    onMouseLeave={() => setHoveredState(null)}
                    onFocus={() => setHoveredState(stateName)}
                    onClick={() => {
                      setPinnedState(stateName);
                      const topCity = agg?.cities[0];
                      if (topCity && onSelectCity) {
                        onSelectCity(topCity.city);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setPinnedState(stateName);
                        const topCity = agg?.cities[0];
                        if (topCity && onSelectCity) {
                          onSelectCity(topCity.city);
                        }
                      }
                    }}
                    className="cursor-pointer outline-none"
                    filter={isActive ? "url(#active-state-glow)" : undefined}
                  >
                    <path
                      d={path}
                      fill={fill}
                      fillOpacity={hasSolidFill ? (isActive ? 1 : 0.88) : isActive ? 0.85 : 0.55}
                      stroke={isActive ? "var(--color-fg)" : "var(--color-surface)"}
                      strokeWidth={isActive ? 2.3 : 1.35}
                      strokeLinejoin="round"
                      strokeDasharray={hasSolidFill ? undefined : "2.5 2"}
                      className="transition-all duration-200"
                    />
                    <text
                      x={cx}
                      y={cy}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={feature.properties.isSmall ? "7.8" : "9.5"}
                      fontWeight={hasSolidFill ? "800" : "600"}
                      fontFamily="JetBrains Mono, monospace"
                      fill={hasSolidFill ? "#ffffff" : "var(--color-muted)"}
                      style={{
                        pointerEvents: "none",
                        textShadow: hasSolidFill ? "0 1px 2.5px rgba(0,0,0,0.58)" : "none",
                      }}
                    >
                      {feature.properties.code}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Map Color Legend Bar */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line/80 pt-2.5 font-mono text-[10px] text-muted">
            {colorMode === "ruling-party" ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                {PARTY_LEGEND.map((item) => {
                  const cnt = rulingPartyCounts.get(item.code) ?? 0;
                  return (
                    <span key={item.code} className="inline-flex items-center gap-1.5 text-fg">
                      <span
                        className="inline-block size-2.5 rounded-xs"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="font-semibold">{item.name}</span>
                      <span className="text-muted tabular-nums">({cnt})</span>
                    </span>
                  );
                })}
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <span className="inline-block size-2.5 rounded-xs bg-[#64748b]" />
                  <span>UT Admin (1)</span>
                </span>
              </div>
            ) : colorMode === "consensus" ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {outcomes.slice(0, 5).map((o) => (
                  <span key={o.id} className="inline-flex items-center gap-1.5 text-fg">
                    <span
                      className="inline-block size-2.5 rounded-xs"
                      style={{ backgroundColor: o.color }}
                    />
                    <span className="max-w-[120px] truncate font-semibold">{o.label}</span>
                  </span>
                ))}
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <span className="inline-block size-2.5 rounded-xs border border-dashed border-muted bg-track" />
                  <span>Awaiting ballots</span>
                </span>
              </div>
            ) : (
              <div className="flex w-full items-center gap-2">
                <span className="font-semibold text-crimson">-20 pts Below Natl</span>
                <svg viewBox="0 0 180 10" className="h-2.5 flex-1 rounded-xs">
                  <rect width="180" height="10" rx="3" fill="url(#divergence-heatmap-legend)" />
                </svg>
                <span className="font-semibold text-primary">+20 pts Above Natl</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Selected State Ruling Party + Live CM Poll Card + Quick State Directory */}
        <div className="flex flex-col justify-between gap-3 lg:col-span-5">
          {/* Active State Political & Polling Inspector */}
          <div className="rounded-xl border border-line/80 bg-bg/60 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-bold tracking-wider text-primary uppercase">
                  {hoveredState
                    ? lang === "hi"
                      ? "चयनित राज्य पूर्वावलोकन"
                      : "Hover State Readout"
                    : lang === "hi"
                      ? "सक्रिय राज्य प्रोफ़ाइल"
                      : "Selected State Profile"}
                </p>
                <h3 className="mt-0.5 text-lg font-extrabold tracking-tight text-fg">
                  {activeStateName}
                  {activePolitics && (
                    <span className="ml-1.5 font-mono text-xs font-semibold text-muted">
                      ({activePolitics.code})
                    </span>
                  )}
                </h3>
              </div>

              {activePolitics && (
                <div className="shrink-0 text-right font-mono text-xs">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-extrabold text-white"
                    style={{ backgroundColor: activePolitics.partyColor }}
                  >
                    {activePolitics.rulingParty}
                  </span>
                  {activePolitics.assemblySeats > 0 && (
                    <p className="mt-1 text-[10px] text-muted tabular-nums">
                      {activePolitics.assemblySeats} Assembly Seats
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Incumbent Chief Minister & Ruling Coalition Strip */}
            {activePolitics && (
              <div className="mt-2.5 rounded-lg border border-line/70 bg-surface/80 p-2.5">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono text-[9px] font-semibold tracking-wider text-muted uppercase">
                      {lang === "hi" ? "वर्तमान मुख्यमंत्री" : "Current Chief Minister"}
                    </p>
                    <p className="mt-0.5 truncate font-bold text-fg">
                      {activePolitics.chiefMinister}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="font-mono text-[9px] font-semibold tracking-wider text-muted uppercase">
                      {lang === "hi" ? "सत्तारूढ़ दल / गठबंधन" : "Ruling Party / Coalition"}
                    </p>
                    <p
                      className="mt-0.5 truncate font-bold"
                      style={{ color: activePolitics.partyColor }}
                    >
                      {activePolitics.rulingCoalition}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* State CM Chair Live Poll Standings (when in Ruling Party mode OR when poll exists) */}
            {colorMode === "ruling-party" && activeStatePoll ? (
              <div className="mt-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                  <span className="font-bold tracking-wider text-muted uppercase">
                    {lang === "hi" ? "राज्य CM चेयर लाइव पोल" : "State CM Chair Live Poll"}
                  </span>
                  <span className="font-semibold text-fg tabular-nums">
                    {activeStatePoll.totalRawVotes.toLocaleString("en-IN")} votes ·{" "}
                    <span className="text-primary">{activeStatePoll.verifiedPct}% verified</span>
                  </span>
                </div>

                <div className="space-y-1.5 font-mono text-xs">
                  {[...activeStatePoll.outcomes]
                    .sort((a, b) => b.pct - a.pct)
                    .map((o) => (
                      <div key={o.id} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate font-semibold text-fg">
                            {lang === "hi" && o.labelHi ? o.labelHi : o.label}
                          </span>
                          <span className="shrink-0 font-bold text-fg tabular-nums">
                            {o.pct.toFixed(1)}% ({o.rawVotes})
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-xs bg-track">
                          <div
                            className="h-full rounded-xs transition-all duration-300"
                            style={{
                              width: `${Math.max(2, o.pct)}%`,
                              backgroundColor: o.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                </div>

                {onOpenStatePoll && activePolitics?.pollId && (
                  <button
                    type="button"
                    onClick={() => onOpenStatePoll(activePolitics.pollId!)}
                    className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 font-mono text-xs font-bold text-white transition-all hover:brightness-110 active:scale-[0.99]"
                  >
                    <Vote className="size-3.5" />
                    <span>
                      {lang === "hi"
                        ? `${activePolitics.nameHi} CM पोल में वोट करें`
                        : `Vote in ${activePolitics.name} CM Poll`}
                    </span>
                    <ArrowRight className="size-3.5" />
                  </button>
                )}
              </div>
            ) : activeStateData ? (
              <div className="mt-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-y border-line/70 py-2 font-mono text-xs">
                  <span className="text-muted">
                    Lead:{" "}
                    <strong className="text-fg">
                      {outcomeMap.get(activeStateData.dominantOutcomeId)?.label ??
                        activeStateData.dominantOutcomeId}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-primary tabular-nums">
                    <ShieldCheck className="size-3" />
                    {activeStateData.verifiedSharePct}% verified ·{" "}
                    {activeStateData.divergencePct >= 0 ? "+" : ""}
                    {activeStateData.divergencePct.toFixed(1)} pts
                  </span>
                </div>

                <div className="space-y-1.5 font-mono text-xs">
                  {[...outcomes]
                    .sort(
                      (a, b) =>
                        (activeStateData.shares[b.id] ?? 0) - (activeStateData.shares[a.id] ?? 0),
                    )
                    .slice(0, 5)
                    .map((o) => {
                      const pct = activeStateData.shares[o.id] ?? 0;
                      return (
                        <div key={o.id} className="space-y-0.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="truncate font-semibold text-fg">{o.label}</span>
                            <span className="font-bold text-fg tabular-nums">
                              {pct.toFixed(1)}%
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-xs bg-track">
                            <div
                              className="h-full rounded-xs transition-all duration-300"
                              style={{
                                width: `${Math.max(2, pct)}%`,
                                backgroundColor: o.color,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                </div>

                <div className="border-t border-line/70 pt-2">
                  <p className="font-mono text-[10px] tracking-wider text-muted uppercase">
                    Reporting Cities ({activeStateData.cities.length})
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {activeStateData.cities.map((c) => (
                      <button
                        key={c.city}
                        type="button"
                        onClick={() => onSelectCity?.(c.city)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                          selectedCity === c.city
                            ? "border-primary bg-primary text-white"
                            : "border-line bg-surface text-fg hover:border-primary"
                        }`}
                      >
                        <MapPin className="size-3" />
                        <span>{c.city}</span>
                        <span className="opacity-75 tabular-nums">({c.totalVotes})</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-3 rounded-lg border border-dashed border-line bg-surface/60 p-3 font-mono text-xs text-muted">
                {activePolitics && !activePolitics.hasLegislature
                  ? `${activePolitics.name} is a Union Territory without a Legislative Assembly. Select any state to vote in its CM poll.`
                  : lang === "hi"
                    ? "इस सक्रिय पोल के लिए राज्यवार आंकड़े एकत्र किए जा रहे हैं।"
                    : "No ballots recorded for this state on the currently selected poll yet."}
                {nationalLeader && colorMode !== "ruling-party" && (
                  <p className="mt-1.5 text-[11px] text-fg">
                    National leader:{" "}
                    <strong>
                      {nationalLeader.label} ({nationalLeader.pct.toFixed(1)}%)
                    </strong>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* All-States Quick List (Ruling Party & CM in ruling-party mode, or Active States Leaderboard in consensus mode) */}
          <div className="rounded-xl border border-line/80 bg-bg/60 p-3.5">
            <div className="flex items-center justify-between border-b border-line/70 pb-2 font-mono text-[10px] font-bold tracking-wider text-muted uppercase">
              <span>
                {colorMode === "ruling-party"
                  ? "All States · Incumbent CM & Party"
                  : "Active States Leaderboard"}
              </span>
              <span>{colorMode === "ruling-party" ? "Ruling · Seats" : "Lead · Delta"}</span>
            </div>
            <div className="mt-2 max-h-56 divide-y divide-line/60 overflow-y-auto font-mono text-xs">
              {colorMode === "ruling-party"
                ? INDIA_STATE_POLITICS.filter((s) => s.hasLegislature).map((st) => {
                    const isSelected = activeStateName === st.name;
                    return (
                      <button
                        key={st.code}
                        type="button"
                        onClick={() => setPinnedState(st.name)}
                        className={`flex w-full items-center justify-between gap-2 px-1.5 py-2 text-left transition-colors ${
                          isSelected ? "bg-primary/10 text-fg" : "hover:bg-surface/80"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-fg">{st.name}</p>
                          <p className="truncate text-[10px] text-muted">
                            CM: {st.chiefMinister}
                          </p>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <p className="flex items-center justify-end gap-1.5 font-bold text-fg">
                            <span
                              className="inline-block size-2 rounded-xs"
                              style={{ backgroundColor: st.partyColor }}
                            />
                            <span>{st.rulingParty}</span>
                          </p>
                          <p className="text-[10px] text-muted">{st.assemblySeats} seats</p>
                        </div>
                      </button>
                    );
                  })
                : reportingStates.map((st) => {
                    const lead = outcomeMap.get(st.dominantOutcomeId);
                    const isSelected = activeStateName === st.state;
                    return (
                      <button
                        key={st.state}
                        type="button"
                        onClick={() => {
                          setPinnedState(st.state);
                          const topCity = st.cities[0];
                          if (topCity && onSelectCity) onSelectCity(topCity.city);
                        }}
                        className={`flex w-full items-center justify-between gap-2 px-1.5 py-2 text-left transition-colors ${
                          isSelected ? "bg-primary/10 text-fg" : "hover:bg-surface/80"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-fg">{st.state}</p>
                          <p className="text-[10px] text-muted tabular-nums">
                            {st.totalVotes} votes · {st.cities.length}{" "}
                            {st.cities.length === 1 ? "city" : "cities"}
                          </p>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <p className="flex items-center justify-end gap-1.5 font-bold text-fg">
                            <span
                              className="inline-block size-2 rounded-xs"
                              style={{ backgroundColor: lead?.color ?? "#0d9488" }}
                            />
                            <span>{st.dominantPct.toFixed(1)}%</span>
                          </p>
                          <p
                            className={`text-[10px] font-semibold ${
                              st.divergencePct >= 0 ? "text-primary" : "text-crimson"
                            }`}
                          >
                            {st.divergencePct >= 0 ? "+" : ""}
                            {st.divergencePct.toFixed(1)} pts
                          </p>
                        </div>
                      </button>
                    );
                  })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
