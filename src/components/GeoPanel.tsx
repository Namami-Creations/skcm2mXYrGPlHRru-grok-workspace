import { useMemo, useState } from "react";
import { Compass, Flame, MapPin, Scale, ShieldCheck, Users } from "lucide-react";
import { CityBubbleAndArcRow } from "@/components/DonutCharts";
import { GeographicSentimentHeatmap } from "@/components/GeographicSentimentHeatmap";
import { IndiaConstituencyMap } from "@/components/IndiaConstituencyMap";
import { t } from "@/lib/i18n";
import type {
  CategoryId,
  CityBreakdown,
  DemographicSplit,
  Language,
  MarketSummary,
  Outcome,
} from "@/lib/types";

export function GeoPanel({
  cities,
  outcomes,
  markets = [],
  demographics,
  marketId,
  category,
  blackoutMasked,
  token,
  lang = "en",
  showHeatmap = true,
  onOpenStatePoll,
}: {
  cities: CityBreakdown[];
  outcomes: Outcome[];
  markets?: MarketSummary[];
  demographics?: DemographicSplit;
  marketId: string;
  category: CategoryId;
  blackoutMasked?: boolean;
  token: string;
  lang?: Language;
  showHeatmap?: boolean;
  onOpenStatePoll?: (pollId: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "divergent">("all");
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const copy = t(lang);

  const globalLeader = useMemo(() => [...outcomes].sort((a, b) => b.pct - a.pct)[0], [outcomes]);

  const filtered = useMemo(() => {
    return cities.filter((c) => {
      if (search.trim() && !c.city.toLowerCase().includes(search.trim().toLowerCase())) return false;
      if (filter === "divergent") {
        return (
          (globalLeader && c.dominantOutcomeId !== globalLeader.id) ||
          Math.abs(c.divergencePct) >= 3
        );
      }
      return true;
    });
  }, [cities, search, filter, globalLeader]);

  const active = cities.find((c) => c.city === selectedCity) ?? filtered[0] ?? cities[0];
  const showUpConstituencies = category === "elections" || marketId === "up-election-2027";

  if (blackoutMasked) {
    return (
      <div className="rounded-lg border border-gold/40 bg-surface p-5 text-center">
        <Scale className="mx-auto size-6 text-gold" />
        <p className="mt-2 font-mono text-xs font-bold uppercase text-fg">
          City & Constituency Breakdown Masked — ECI Section 126
        </p>
        <p className="mx-auto mt-1 max-w-md text-xs text-muted">
          Regional vote shares and seat-level micro-polls are masked during the statutory quiet window.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Real-Time D3 Indian States Political Map & Geographic Sentiment Heatmap */}
      {showHeatmap && (
        <GeographicSentimentHeatmap
          cities={cities}
          outcomes={outcomes}
          markets={markets}
          selectedCity={active?.city}
          onSelectCity={(city) => setSelectedCity(city)}
          onOpenStatePoll={onOpenStatePoll}
          lang={lang}
        />
      )}

      <div className="apple-surface rounded-xl border border-line/90 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Compass className="size-4 text-primary" />
            <h3 className="font-mono text-xs font-bold tracking-wider text-fg uppercase">
              {copy.cityRadarTitle}
            </h3>
            <span className="font-mono text-[10px] font-semibold text-primary">
              · {cities.length} Cities Active
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">{copy.cityRadarSub}</p>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search city..."
            className="w-36 rounded-md border border-line bg-bg px-2.5 py-1 text-fg outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={() => setFilter(filter === "all" ? "divergent" : "all")}
            className={`flex items-center gap-1 rounded-md border px-2.5 py-1 ${
              filter === "divergent"
                ? "border-accent bg-accent/15 font-bold text-accent"
                : "border-line bg-bg text-muted hover:text-fg"
            }`}
          >
            <Flame className="size-3" />
            Divergent
          </button>
        </div>
      </div>

      {/* Demographic Post-Stratification (MRP) Panel */}
      {demographics && (
        <div className="mt-3 rounded-lg border border-line/80 bg-bg/75 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase text-fg">
              <Users className="size-3.5 text-primary" />
              MRP Demographic Stratification (Census Re-Weighting)
            </div>
            <span className="font-mono text-[10px] text-muted">
              Balances urban tech skew toward India&apos;s voter strata
            </span>
          </div>

          <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
            {/* Locality Distribution */}
            <div className="space-y-1.5 font-mono text-[11px]">
              <p className="text-[10px] uppercase text-muted">Locality Sample Share</p>
              {(
                [
                  ["urban", "Urban Metro", "#0d9488"],
                  ["semi-urban", "Semi-Urban / Tier-2", "#0284c7"],
                  ["rural", "Rural / Block", "#ea580c"],
                ] as const
              ).map(([key, label, color]) => {
                const pct = demographics.locale[key] ?? 0;
                return (
                  <div key={key} className="space-y-0.5">
                    <div className="flex justify-between">
                      <span className="text-fg">{label}</span>
                      <span className="font-bold tabular-nums text-fg">{pct.toFixed(1)}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-track">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.max(3, pct)}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Age Band Distribution */}
            <div className="space-y-1.5 font-mono text-[11px]">
              <p className="text-[10px] uppercase text-muted">Age Band Sample Share</p>
              {(["18-24", "25-39", "40-59", "60+"] as const).map((band) => {
                const pct = demographics.ageBand[band] ?? 0;
                return (
                  <div key={band} className="flex items-center gap-2">
                    <span className="w-12 text-muted">{band}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-track">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(3, pct)}%` }}
                      />
                    </div>
                    <span className="w-11 text-right font-bold tabular-nums text-fg">
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* City Bubble Cluster + 240-Degree Arc Breakdown */}
      <CityBubbleAndArcRow
        cities={cities}
        outcomes={outcomes}
        selectedCity={active?.city}
        onSelectCity={(city) => setSelectedCity(city)}
      />

      {/* City Selector Chips */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {filtered.map((c) => {
          const isSelected = active?.city === c.city;
          const isContrarian = globalLeader && c.dominantOutcomeId !== globalLeader.id;
          return (
            <button
              key={c.city}
              type="button"
              onClick={() => setSelectedCity(c.city)}
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-xs transition-colors ${
                isSelected
                  ? "border-primary bg-primary font-bold text-white"
                  : isContrarian
                    ? "border-accent/50 bg-accent/10 text-accent"
                    : "border-line bg-bg text-fg hover:border-primary/50"
              }`}
            >
              <MapPin className="size-3" />
              <span>{c.city}</span>
              <span className={`text-[10px] ${isSelected ? "text-white/90" : "text-muted"}`}>
                {c.shares[c.dominantOutcomeId]?.toFixed(0)}%
              </span>
            </button>
          );
        })}
      </div>

      {/* Active City Deep-Dive */}
      {active && (
        <div className="mt-3 rounded-lg border border-line bg-bg/80 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="text-sm font-bold text-fg">
                {active.city}, {active.state}
              </span>
              <span className="text-muted">· {active.totalVotes} ballots</span>
              <span className="flex items-center gap-1 text-[11px] text-primary">
                <ShieldCheck className="size-3" />
                {active.verifiedSharePct}% OTP-Verified
              </span>
            </div>
            <span className="font-mono text-xs text-muted">
              Delta vs National:{" "}
              <strong className={active.divergencePct >= 0 ? "text-primary" : "text-accent"}>
                {active.divergencePct > 0 ? "+" : ""}
                {active.divergencePct} pts
              </strong>
            </span>
          </div>

          <div className="mt-2.5 flex h-3 w-full overflow-hidden rounded-xs bg-surface">
            {outcomes.map((o) => {
              const pct = active.shares[o.id] ?? 0;
              if (pct <= 0) return null;
              return (
                <div
                  key={o.id}
                  style={{ width: `${pct}%`, backgroundColor: o.color }}
                  title={`${o.label}: ${pct.toFixed(1)}%`}
                  className="h-full"
                />
              );
            })}
          </div>
        </div>
      )}

      {/* City Cards Grid */}
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((c) => {
          const dom = outcomes.find((o) => o.id === c.dominantOutcomeId);
          return (
            <div
              key={c.city}
              className="rounded-lg border border-line/70 bg-bg/70 p-3 font-mono text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-fg">
                  {c.city} <span className="font-normal text-muted">({c.state})</span>
                </span>
                <span className="text-[10px] text-muted">{c.totalVotes} calls</span>
              </div>
              <p className="mt-1 text-[11px] text-primary">
                Lead: {dom?.label ?? c.dominantOutcomeId} (
                {(c.shares[c.dominantOutcomeId] ?? 0).toFixed(1)}%)
              </p>
              <div className="mt-2 space-y-1">
                {outcomes.slice(0, 3).map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between text-[10px] text-muted"
                  >
                    <span className="truncate">{o.label}</span>
                    <span className="tabular-nums text-fg">
                      {(c.shares[o.id] ?? 0).toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* UP 403-Seat Explorer & 5-Zone Radar (scoped strictly to Election Markets) */}
      <IndiaConstituencyMap
        marketId={marketId}
        showUpConstituencies={showUpConstituencies}
        token={token}
        outcomes={outcomes}
        lang={lang}
      />
      </div>
    </div>
  );
}
