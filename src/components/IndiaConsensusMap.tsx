import { useEffect, useMemo, useState } from "react";
import * as d3 from "d3";
import {
  ArrowRight,
  Award,
  Globe2,
  Landmark,
  ShieldCheck,
  Users,
  Vote,
  X,
} from "lucide-react";
import { CandidateAvatar } from "@/components/CandidateAvatar";
import { PartyLogoBadge } from "@/components/PartyLogoBadge";
import {
  INDIA_STATES_GEOJSON,
  INDIA_STATE_POLITICS,
  PARTY_COLOR_MAP,
  STATE_POLITICS_BY_NAME,
} from "@/lib/indiaStatesData";
import type { Language, MarketSummary } from "@/lib/types";

type PartyHighlightFilter = "ALL" | "BJP" | "INC" | "TVK" | "AAP" | "TDP" | "JMM" | "JKNC" | "REGIONAL";

const REGIONAL_PARTY_CODES = new Set(["NPP", "ZPM", "NDPP", "SKM", "AINRC"]);

function parseCandidateRole(role: string, fallbackLabel: string): {
  candidateName: string;
  statusTag: string | null;
} {
  const parts = role
    .split("·")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return {
      statusTag: parts[0],
      candidateName: parts.slice(1).join(" · "),
    };
  }
  return {
    statusTag: null,
    candidateName: role.trim() || fallbackLabel,
  };
}

export function IndiaConsensusMap({
  markets,
  lang = "en",
  onOpenPoll,
}: {
  markets: MarketSummary[];
  lang?: Language;
  onOpenPoll: (pollId: string) => void;
}) {
  const [partyFilter, setPartyFilter] = useState<PartyHighlightFilter>("ALL");
  const [hoveredState, setHoveredState] = useState<string | null>(null);
  const [selectedState, setSelectedState] = useState<string>("Uttar Pradesh");
  const [popupStateName, setPopupStateName] = useState<string | null>(null);

  useEffect(() => {
    if (!popupStateName) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopupStateName(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [popupStateName]);

  const marketById = useMemo(() => new Map(markets.map((m) => [m.id, m])), [markets]);

  // All 31 legislative states/UTs (28 States + Delhi, J&K, Puducherry)
  const legislativeStates = useMemo(
    () => INDIA_STATE_POLITICS.filter((s) => s.hasLegislature),
    [],
  );

  // Party seat/state tallies across the 31 legislative states/UTs
  const partyTallies = useMemo(() => {
    const groups: Array<{
      id: PartyHighlightFilter;
      label: string;
      partyKey: string;
      color: string;
      count: number;
    }> = [
      { id: "BJP", label: "BJP", partyKey: "BJP", color: PARTY_COLOR_MAP.BJP, count: 0 },
      { id: "INC", label: "INC", partyKey: "INC", color: PARTY_COLOR_MAP.INC, count: 0 },
      { id: "TVK", label: "TVK", partyKey: "TVK", color: PARTY_COLOR_MAP.TVK, count: 0 },
      { id: "AAP", label: "AAP", partyKey: "AAP", color: PARTY_COLOR_MAP.AAP, count: 0 },
      { id: "TDP", label: "TDP", partyKey: "TDP", color: PARTY_COLOR_MAP.TDP, count: 0 },
      { id: "JMM", label: "JMM", partyKey: "JMM", color: PARTY_COLOR_MAP.JMM, count: 0 },
      { id: "JKNC", label: "JKNC", partyKey: "JKNC", color: PARTY_COLOR_MAP.JKNC, count: 0 },
      {
        id: "REGIONAL",
        label: "Regional",
        partyKey: "NPP",
        color: PARTY_COLOR_MAP.NPP,
        count: 0,
      },
    ];
    const byId = new Map(groups.map((g) => [g.id, g]));
    for (const st of legislativeStates) {
      const targetId: PartyHighlightFilter = REGIONAL_PARTY_CODES.has(st.rulingParty)
        ? "REGIONAL"
        : ((st.rulingParty as PartyHighlightFilter) in Object.fromEntries(groups.map((g) => [g.id, true]))
            ? (st.rulingParty as PartyHighlightFilter)
            : "REGIONAL");
      const entry = byId.get(targetId);
      if (entry) entry.count += 1;
    }
    return groups;
  }, [legislativeStates]);

  // National 2029 General Election polling overview (real SQLite-backed markets)
  const pm2029Poll = marketById.get("pm-india-2029") ?? null;
  const lokSabha2029Poll = marketById.get("lok-sabha-2029-majority") ?? null;
  const ndaFacePoll = marketById.get("pm-2029-nda-face") ?? null;
  const oppFacePoll = marketById.get("pm-2029-opposition-face") ?? null;

  const totalStateCmVotes = useMemo(() => {
    let total = 0;
    for (const st of legislativeStates) {
      if (st.pollId) {
        total += marketById.get(st.pollId)?.totalRawVotes ?? 0;
      }
    }
    return total;
  }, [legislativeStates, marketById]);

  const activeStateName = hoveredState ?? selectedState;
  const activePolitics = STATE_POLITICS_BY_NAME.get(activeStateName) ?? null;
  const activeStatePoll = activePolitics?.pollId
    ? (marketById.get(activePolitics.pollId) ?? null)
    : null;

  const popupPolitics = popupStateName ? (STATE_POLITICS_BY_NAME.get(popupStateName) ?? null) : null;
  const popupStatePoll = popupPolitics?.pollId
    ? (marketById.get(popupPolitics.pollId) ?? null)
    : null;

  const popupCandidates = useMemo(() => {
    if (!popupPolitics) return [];
    const pollOutcomeById = new Map(
      (popupStatePoll?.outcomes ?? []).map((o) => [o.id, o]),
    );
    const totalSeedWeight = Math.max(
      1,
      popupPolitics.contenders.reduce((acc, c) => acc + c.seedWeight, 0),
    );
    return popupPolitics.contenders
      .map((c) => {
        const live = pollOutcomeById.get(c.id);
        const parsed = parseCandidateRole(c.role, c.label);
        return {
          id: c.id,
          label: lang === "hi" ? c.labelHi : c.label,
          party: c.party,
          color: live?.color ?? c.color,
          candidateName: parsed.candidateName,
          statusTag: parsed.statusTag,
          pct: live ? live.pct : Number(((c.seedWeight / totalSeedWeight) * 100).toFixed(1)),
          rawVotes: live?.rawVotes ?? null,
        };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [popupPolitics, popupStatePoll, lang]);

  // D3 Mercator Projection for all 32 polygons (31 legislative states/UTs + Ladakh UT)
  const projectedFeatures = useMemo(() => {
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

    return INDIA_STATES_GEOJSON.features.map((feat) => {
      const path = pathGen(feat as unknown as d3.GeoPermissibleObjects) ?? "";
      const [cx, cy] = pathGen.centroid(feat as unknown as d3.GeoPermissibleObjects);
      const [ox, oy] = feat.properties.labelOffset ?? [0, 0];
      return {
        feature: feat,
        path,
        cx: Number.isFinite(cx) ? cx + ox : 0,
        cy: Number.isFinite(cy) ? cy + oy : 0,
      };
    });
  }, []);

  const matchesFilter = (rulingParty: string, hasLegislature: boolean): boolean => {
    if (partyFilter === "ALL") return true;
    if (!hasLegislature) return false;
    if (partyFilter === "REGIONAL") return REGIONAL_PARTY_CODES.has(rulingParty);
    return rulingParty === partyFilter;
  };

  return (
    <section
      aria-label="India Consensus Map — National Ruling Party & Polling Overview"
      className="apple-surface rounded-xl border border-line/90 p-4 sm:p-5"
    >
      {/* Top Header + National Counters */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <Globe2 className="size-4 text-primary" />
            <h2 className="font-bold tracking-wider text-fg uppercase">
              {lang === "hi"
                ? "इंडिया कंसेंसस मैप · 31 राज्य/UT सत्तारूढ़ दल व राष्ट्रीय सर्वेक्षण"
                : "India Consensus Map · 31 States & UTs Ruling Party Overview"}
            </h2>
            <span className="text-muted">·</span>
            <span className="font-semibold text-primary tabular-nums">
              {legislativeStates.length} Legislative States/UTs
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            {lang === "hi"
              ? "D3 मानचित्र पर सभी 31 विधानसभा राज्यों/UT के वर्तमान सत्तारूढ़ दल का रंग, मुख्यमंत्री और 2029 राष्ट्रीय चुनाव का लाइव ओवरव्यू।"
              : "D3 national political overview displaying ruling party colors across all 31 legislative states & UTs, paired with live 2029 General Election polling."}
          </p>
        </div>

        {/* Instant National Telemetry Strip */}
        <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
          <div className="rounded-lg border border-line bg-bg/80 px-2.5 py-1.5">
            <span className="text-[10px] text-muted">STATE CM BALLOTS</span>
            <p className="font-extrabold text-fg">{totalStateCmVotes.toLocaleString("en-IN")}</p>
          </div>
          {pm2029Poll && (
            <div className="rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1.5">
              <span className="text-[10px] text-primary">PM 2029 VOTERS</span>
              <p className="font-extrabold text-fg">
                {pm2029Poll.totalRawVotes.toLocaleString("en-IN")}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Ruling Party Filter Bar (with Party Logos + State Counts) */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
        <button
          type="button"
          onClick={() => setPartyFilter("ALL")}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold transition-all ${
            partyFilter === "ALL"
              ? "border-primary bg-primary text-white shadow-2xs"
              : "border-line bg-bg text-fg hover:border-primary/60"
          }`}
        >
          <Landmark className="size-3.5" />
          <span>All 31 States/UTs</span>
        </button>

        {partyTallies.map((item) => {
          const active = partyFilter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setPartyFilter(active ? "ALL" : item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 font-semibold transition-all ${
                active
                  ? "border-fg bg-surface-elevated text-fg ring-1 ring-primary"
                  : "border-line bg-bg text-fg hover:border-primary/60"
              }`}
            >
              <PartyLogoBadge party={item.partyKey} color={item.color} size="xs" />
              <span>{item.label}</span>
              <span className="text-muted tabular-nums">({item.count})</span>
            </button>
          );
        })}
      </div>

      {/* Proportional 31-State National Footprint Strip */}
      <div className="mt-3">
        <div
          className="flex h-2.5 w-full overflow-hidden rounded-full border border-line bg-track"
          aria-label="Proportional distribution of 31 legislative states and UTs by ruling party"
        >
          {partyTallies.map((item) => {
            const pct = (item.count / Math.max(1, legislativeStates.length)) * 100;
            const dimmed = partyFilter !== "ALL" && partyFilter !== item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={`${item.label}: ${item.count} of ${legislativeStates.length} states/UTs`}
                onClick={() => setPartyFilter(partyFilter === item.id ? "ALL" : item.id)}
                className="h-full transition-opacity duration-200"
                style={{
                  width: `${pct}%`,
                  backgroundColor: item.color,
                  opacity: dimmed ? 0.25 : 1,
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Main 12-Column Grid: D3 India Ruling Party Map (7 cols) + National Polling Overview & State Inspector (5 cols) */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        {/* D3 India Choropleth */}
        <div className="relative flex flex-col justify-between rounded-xl border border-line/80 bg-bg/60 p-3 lg:col-span-7">
          <div className="relative flex items-center justify-center">
            <svg
              viewBox="0 0 560 600"
              role="img"
              aria-label="IndiaConsensusMap D3 visualization of ruling party colors across all 31 states and UTs"
              className="h-[390px] w-full max-w-[530px] select-none sm:h-[470px]"
            >
              <defs>
                <filter id="consensus-map-shadow" x="-10%" y="-10%" width="120%" height="120%">
                  <feDropShadow dx="0" dy="1.5" stdDeviation="2.5" floodOpacity="0.3" />
                </filter>
              </defs>

              {projectedFeatures.map(({ feature, path, cx, cy }) => {
                const stateName = feature.properties.name;
                const pol = STATE_POLITICS_BY_NAME.get(stateName);
                const isActive = activeStateName === stateName || popupStateName === stateName;
                const highlighted = pol
                  ? matchesFilter(pol.rulingParty, pol.hasLegislature)
                  : partyFilter === "ALL";
                const fillColor = pol?.partyColor ?? "#64748b";

                return (
                  <g
                    key={feature.id}
                    role="button"
                    tabIndex={0}
                    aria-label={
                      pol
                        ? `${stateName}: Ruled by ${pol.rulingPartyFull}, Chief Minister ${pol.chiefMinister}. Click to view CM candidates.`
                        : stateName
                    }
                    onMouseEnter={() => setHoveredState(stateName)}
                    onMouseLeave={() => setHoveredState(null)}
                    onFocus={() => setHoveredState(stateName)}
                    onClick={() => {
                      setSelectedState(stateName);
                      setPopupStateName(stateName);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedState(stateName);
                        setPopupStateName(stateName);
                      }
                    }}
                    className="cursor-pointer outline-none"
                    filter={isActive ? "url(#consensus-map-shadow)" : undefined}
                  >
                    <path
                      d={path}
                      fill={fillColor}
                      fillOpacity={highlighted ? (isActive ? 1 : 0.9) : 0.18}
                      stroke={isActive ? "var(--color-fg)" : "var(--color-surface)"}
                      strokeWidth={isActive ? 2.4 : 1.35}
                      strokeLinejoin="round"
                      className="transition-all duration-200"
                    />
                    <text
                      x={cx}
                      y={cy}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={feature.properties.isSmall ? "7.8" : "9.5"}
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                      fill={highlighted ? "#ffffff" : "var(--color-muted)"}
                      style={{
                        pointerEvents: "none",
                        textShadow: highlighted ? "0 1px 2.5px rgba(0,0,0,0.58)" : "none",
                      }}
                    >
                      {feature.properties.code}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Interactive State-Click Popup: Current CM Candidates & Respective Party Logos */}
            {popupPolitics && (
              <div
                className="absolute inset-0 z-20 flex items-center justify-center rounded-lg bg-bg/55 p-2.5 backdrop-blur-[2px] sm:p-4"
                onClick={() => setPopupStateName(null)}
              >
                <div
                  role="dialog"
                  aria-label={`${popupPolitics.name} CM candidates and party logos`}
                  onClick={(e) => e.stopPropagation()}
                  className="apple-surface flex max-h-full w-full max-w-[390px] flex-col overflow-hidden rounded-xl border-2 border-primary/60 shadow-2xl"
                >
                  {/* Popup Header */}
                  <div className="flex items-start justify-between gap-2 border-b border-line bg-surface-elevated/90 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-primary">
                        <span>{popupPolitics.code}</span>
                        <span>·</span>
                        <span>{popupPolitics.region}</span>
                        {popupPolitics.assemblySeats > 0 && (
                          <>
                            <span>·</span>
                            <span className="tabular-nums">{popupPolitics.assemblySeats} Seats</span>
                          </>
                        )}
                      </div>
                      <h4 className="mt-0.5 truncate text-base font-extrabold text-fg">
                        {lang === "hi" ? popupPolitics.nameHi : popupPolitics.name}
                      </h4>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <PartyLogoBadge
                          party={popupPolitics.rulingParty}
                          color={popupPolitics.partyColor}
                          size="xs"
                          showLabel
                        />
                        <span className="text-muted">·</span>
                        <span className="truncate font-semibold text-fg">
                          CM: {popupPolitics.chiefMinister}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPopupStateName(null)}
                      aria-label={`Close ${popupPolitics.name} CM candidates popup`}
                      className="flex size-7 shrink-0 items-center justify-center rounded-md border border-line bg-bg text-muted transition-colors hover:border-primary hover:text-fg"
                    >
                      <X className="size-4" />
                    </button>
                  </div>

                  {/* Popup Body: Current CM Candidates & Respective Party Logos */}
                  <div className="overflow-y-auto px-3.5 py-3">
                    {popupCandidates.length > 0 ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between font-mono text-[10px] text-muted">
                          <span className="font-bold tracking-wider uppercase text-fg">
                            {lang === "hi"
                              ? "वर्तमान मुख्यमंत्री दावेदार व दल"
                              : "Current CM Candidates & Party Logos"}
                          </span>
                          {popupStatePoll && (
                            <span className="tabular-nums">
                              {popupStatePoll.totalRawVotes.toLocaleString("en-IN")} votes
                            </span>
                          )}
                        </div>

                        <div className="space-y-2">
                          {popupCandidates.map((cand) => (
                            <div
                              key={cand.id}
                              className="rounded-lg border border-line/80 bg-bg/85 p-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2">
                                  <PartyLogoBadge
                                    party={cand.party}
                                    color={cand.color}
                                    size="md"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <p className="truncate text-xs font-extrabold text-fg">
                                        {cand.candidateName}
                                      </p>
                                      {cand.statusTag && (
                                        <span
                                          className="rounded border px-1 py-0.2 font-mono text-[9px] font-bold uppercase"
                                          style={{
                                            borderColor: `${cand.color}55`,
                                            color: cand.color,
                                            backgroundColor: `${cand.color}14`,
                                          }}
                                        >
                                          {cand.statusTag}
                                        </span>
                                      )}
                                    </div>
                                    <p className="truncate font-mono text-[10px] text-muted">
                                      {cand.party} · {cand.label}
                                    </p>
                                  </div>
                                </div>

                                <div className="shrink-0 text-right font-mono tabular-nums">
                                  <p className="text-xs font-extrabold" style={{ color: cand.color }}>
                                    {cand.pct.toFixed(1)}%
                                  </p>
                                  {cand.rawVotes !== null && (
                                    <p className="text-[9px] text-muted">{cand.rawVotes} votes</p>
                                  )}
                                </div>
                              </div>

                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-track">
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{
                                    width: `${Math.max(4, cand.pct)}%`,
                                    backgroundColor: cand.color,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="rounded-lg border border-line bg-bg/80 p-3 font-mono text-xs text-muted">
                        {popupPolitics.name} is a Union Territory without a Legislative Assembly.
                        Click any of the 31 legislative states/UTs to view its CM candidates and
                        party logos.
                      </p>
                    )}
                  </div>

                  {/* Popup Footer CTA */}
                  {popupPolitics.pollId && (
                    <div className="border-t border-line bg-surface/90 px-3.5 py-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          const targetPollId = popupPolitics.pollId!;
                          setPopupStateName(null);
                          onOpenPoll(targetPollId);
                        }}
                        className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 font-mono text-xs font-bold text-white transition-all hover:brightness-110 active:scale-[0.99]"
                      >
                        <Vote className="size-3.5" />
                        <span>Vote in {popupPolitics.name} CM Poll</span>
                        <ArrowRight className="size-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line/80 pt-2 font-mono text-[10px] text-muted">
            <span>
              Click any state/UT to open its CM candidates & party logos popup.
            </span>
            <span className="tabular-nums">31 Legislative States/UTs + Ladakh UT</span>
          </div>
        </div>

        {/* Right Side: Selected State Card + Live 2029 General Election Overview */}
        <div className="flex flex-col justify-between gap-3 lg:col-span-5">
          {/* Card 1: Selected State Executive & Live CM Poll */}
          <div className="rounded-xl border border-line/80 bg-bg/65 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-bold tracking-wider text-primary uppercase">
                  {hoveredState ? "Hovering State / UT" : "Selected State / UT"}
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
                <div className="shrink-0 text-right">
                  <PartyLogoBadge
                    party={activePolitics.rulingParty}
                    color={activePolitics.partyColor}
                    size="md"
                    showLabel
                  />
                  {activePolitics.assemblySeats > 0 && (
                    <p className="mt-0.5 font-mono text-[10px] text-muted tabular-nums">
                      {activePolitics.assemblySeats} Seats · {activePolitics.region}
                    </p>
                  )}
                </div>
              )}
            </div>

            {activePolitics && (
              <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-lg border border-line/70 bg-surface/80 p-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-mono text-[9px] font-semibold text-muted uppercase">
                    Chief Minister
                  </p>
                  <p className="mt-0.5 truncate font-bold text-fg">
                    {activePolitics.chiefMinister}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="font-mono text-[9px] font-semibold text-muted uppercase">
                    Governing Front
                  </p>
                  <p
                    className="mt-0.5 truncate font-bold"
                    style={{ color: activePolitics.partyColor }}
                  >
                    {activePolitics.rulingCoalition}
                  </p>
                </div>
              </div>
            )}

            {activeStatePoll ? (
              <div className="mt-2.5 space-y-2">
                <div className="flex items-center justify-between font-mono text-[10px] text-muted">
                  <span className="font-bold uppercase">Live State CM Race</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <ShieldCheck className="size-3 text-primary" />
                    {activeStatePoll.totalRawVotes} votes ({activeStatePoll.verifiedPct}% verified)
                  </span>
                </div>
                <div className="space-y-1.5 font-mono text-[11px]">
                  {[...activeStatePoll.outcomes]
                    .sort((a, b) => b.pct - a.pct)
                    .slice(0, 3)
                    .map((o) => (
                      <div key={o.id} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-fg">{o.label}</span>
                          <span className="shrink-0 font-bold text-fg tabular-nums">
                            {o.pct.toFixed(1)}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-track">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(3, o.pct)}%`,
                              backgroundColor: o.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                </div>
                {activePolitics?.pollId && (
                  <button
                    type="button"
                    onClick={() => onOpenPoll(activePolitics.pollId!)}
                    className="mt-1 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 font-mono text-xs font-bold text-white transition-all hover:brightness-110 active:scale-[0.99]"
                  >
                    <Vote className="size-3.5" />
                    <span>Vote in {activePolitics.name} CM Poll</span>
                    <ArrowRight className="size-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-2.5 font-mono text-[11px] text-muted">
                {activePolitics && !activePolitics.hasLegislature
                  ? "Union Territory without a Legislative Assembly. Click any of the 31 legislative states/UTs to view its CM poll."
                  : "Select a state on the map to inspect its live CM poll."}
              </p>
            )}
          </div>

          {/* Card 2: Instant 2029 General Election National Polling Overview */}
          <div className="rounded-xl border border-line/80 bg-bg/65 p-3.5">
            <div className="flex items-center justify-between gap-2 border-b border-line/70 pb-2">
              <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-primary uppercase">
                <Award className="size-3.5" />
                <span>2029 General Election · National Overview</span>
              </div>
              {pm2029Poll && (
                <button
                  type="button"
                  onClick={() => onOpenPoll(pm2029Poll.id)}
                  className="font-mono text-[10px] font-bold text-primary hover:underline"
                >
                  Open PM Poll →
                </button>
              )}
            </div>

            {pm2029Poll && (
              <div className="mt-2.5 space-y-2">
                <p className="font-mono text-[10px] font-semibold text-muted">
                  Top PM 2029 Contenders ({pm2029Poll.totalRawVotes.toLocaleString("en-IN")} voters)
                </p>
                <div className="space-y-1.5">
                  {[...pm2029Poll.outcomes]
                    .sort((a, b) => b.pct - a.pct)
                    .slice(0, 4)
                    .map((c) => (
                      <div key={c.id} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <CandidateAvatar outcome={c} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate font-bold text-fg">{c.label}</p>
                            <p className="truncate font-mono text-[9px] text-muted">
                              {c.party}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right font-mono tabular-nums">
                          <p className="font-extrabold" style={{ color: c.color }}>
                            {c.pct.toFixed(1)}%
                          </p>
                          <p className="text-[9px] text-muted">{c.rawVotes} votes</p>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Quick Jump Chips for the 2029 General Election Poll Suite */}
            <div className="mt-3 space-y-1.5 border-t border-line/70 pt-2.5">
              <p className="font-mono text-[9px] font-bold tracking-wider text-muted uppercase">
                2029 General Election Markets
              </p>
              <div className="grid gap-1.5">
                {[lokSabha2029Poll, ndaFacePoll, oppFacePoll]
                  .filter((p): p is MarketSummary => Boolean(p))
                  .map((poll) => {
                    const top = [...poll.outcomes].sort((a, b) => b.pct - a.pct)[0];
                    return (
                      <button
                        key={poll.id}
                        type="button"
                        onClick={() => onOpenPoll(poll.id)}
                        className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface/80 px-2.5 py-1.5 text-left font-mono text-[10px] transition-colors hover:border-primary"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-fg">{poll.question}</p>
                          <p className="truncate text-[9px] text-muted">
                            Lead:{" "}
                            <strong style={{ color: top?.color }}>
                              {top?.label} ({top?.pct.toFixed(1)}%)
                            </strong>
                          </p>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 font-bold text-primary tabular-nums">
                          <Users className="size-3" />
                          {poll.totalRawVotes}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
