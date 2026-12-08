import { useMemo, useState } from "react";
import { ArrowRight, Landmark, Search, Users, Vote } from "lucide-react";
import {
  INDIA_STATE_POLITICS,
  type IndiaRegion,
} from "@/lib/indiaStatesData";
import type { Language, MarketSummary } from "@/lib/types";

const REGIONS: Array<"All" | IndiaRegion> = [
  "All",
  "North",
  "West",
  "Central",
  "East",
  "South",
  "Northeast",
];

export function StateCmPollsMatrix({
  markets,
  lang = "en",
  onOpenStatePoll,
}: {
  markets: MarketSummary[];
  lang?: Language;
  onOpenStatePoll: (pollId: string) => void;
}) {
  const [regionFilter, setRegionFilter] = useState<"All" | IndiaRegion>("All");
  const [partyFilter, setPartyFilter] = useState<string>("All");
  const [query, setQuery] = useState("");

  const marketById = useMemo(() => new Map(markets.map((m) => [m.id, m])), [markets]);

  const legislativeStates = useMemo(
    () => INDIA_STATE_POLITICS.filter((s) => s.hasLegislature && Boolean(s.pollId)),
    [],
  );

  const partyOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const st of legislativeStates) {
      counts.set(st.rulingParty, (counts.get(st.rulingParty) ?? 0) + 1);
    }
    return ["All", ...[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p)];
  }, [legislativeStates]);

  const filteredStates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return legislativeStates.filter((st) => {
      if (regionFilter !== "All" && st.region !== regionFilter) return false;
      if (partyFilter !== "All" && st.rulingParty !== partyFilter) return false;
      if (q) {
        const hay = `${st.name} ${st.chiefMinister} ${st.rulingParty} ${st.rulingPartyFull} ${st.capital} ${st.contenders.map((c) => c.label).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [legislativeStates, regionFilter, partyFilter, query]);

  return (
    <section
      aria-label="All Indian States Chief Minister Polls"
      className="apple-surface rounded-xl border border-line/90 p-4 sm:p-5"
    >
      {/* Header + Search + Filters */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <Landmark className="size-4 text-primary" />
            <h2 className="font-bold tracking-wider text-fg uppercase">
              {lang === "hi"
                ? "सभी राज्यों के मुख्यमंत्री (CM) पोल — राज्य-वार"
                : "All-States CM Chair Polls — State by State"}
            </h2>
            <span className="text-muted">·</span>
            <span className="font-semibold text-primary tabular-nums">
              {filteredStates.length} / {legislativeStates.length}{" "}
              {lang === "hi" ? "राज्य व UT" : "States & UTs"}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            {lang === "hi"
              ? "हर राज्य के वर्तमान मुख्यमंत्री, सत्तारूढ़ दल और मुख्यमंत्री पद के दावेदार दलों का लाइव जनमत देखें व वोट करें।"
              : "Explore every Indian state's current Chief Minister, ruling party, and contending political parties running for the CM chair. Tap any state to cast a live vote."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={lang === "hi" ? "राज्य, CM या दल खोजें..." : "Search state, CM, party..."}
              className="w-48 rounded-lg border border-line bg-bg py-1.5 pr-2.5 pl-8 text-xs text-fg outline-none focus:border-primary sm:w-56"
            />
          </div>

          <select
            aria-label="Filter states by ruling party"
            value={partyFilter}
            onChange={(e) => setPartyFilter(e.target.value)}
            className="rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs font-semibold text-fg outline-none focus:border-primary"
          >
            {partyOptions.map((p) => (
              <option key={p} value={p}>
                {p === "All" ? "All Ruling Parties" : `Ruled by ${p}`}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Region Filter Strip */}
      <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[11px]">
        {REGIONS.map((reg) => (
          <button
            key={reg}
            type="button"
            onClick={() => setRegionFilter(reg)}
            className={`rounded-md border px-2.5 py-1 font-semibold transition-colors ${
              regionFilter === reg
                ? "border-primary bg-primary text-white"
                : "border-line bg-bg text-muted hover:border-primary/60 hover:text-fg"
            }`}
          >
            {reg}
          </button>
        ))}
      </div>

      {/* State-by-State CM Poll Grid */}
      {filteredStates.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-line bg-bg/60 p-6 text-center font-mono text-xs text-muted">
          No states matched your current filter. Clear the search or select All regions.
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredStates.map((st) => {
            const poll = st.pollId ? marketById.get(st.pollId) : undefined;
            const rankedOutcomes = poll
              ? [...poll.outcomes].sort((a, b) => b.pct - a.pct)
              : [];
            const leader = rankedOutcomes[0];

            return (
              <article
                key={st.code}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-line/85 bg-bg/75 transition-all hover:border-primary/70 hover:shadow-sm"
              >
                {/* Top Ruling Party Color Bar */}
                <div className="h-1.5 w-full" style={{ backgroundColor: st.partyColor }} />

                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    {/* State Header + Ruling Party Tag */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-extrabold text-fg">
                          {lang === "hi" ? st.nameHi : st.name}
                        </h3>
                        <p className="font-mono text-[10px] text-muted">
                          {st.region} · {st.assemblySeats} Assembly Seats
                        </p>
                      </div>
                      <span
                        className="shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-extrabold text-white"
                        style={{ backgroundColor: st.partyColor }}
                      >
                        {st.rulingParty}
                      </span>
                    </div>

                    {/* Incumbent CM Info */}
                    <div className="mt-2 rounded-lg border border-line/70 bg-surface/75 px-2.5 py-1.5 text-[11px]">
                      <span className="font-mono text-[9px] font-semibold tracking-wider text-muted uppercase">
                        {lang === "hi" ? "वर्तमान CM:" : "Ruling CM:"}
                      </span>{" "}
                      <strong className="text-fg">{st.chiefMinister}</strong>
                      <span className="text-muted"> ({st.rulingCoalition})</span>
                    </div>

                    {/* Contending Parties Live Share Bars */}
                    <div className="mt-2.5 space-y-1.5 font-mono text-[11px]">
                      {rankedOutcomes.length > 0
                        ? rankedOutcomes.slice(0, 3).map((o) => (
                            <div key={o.id} className="space-y-0.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate font-semibold text-fg">
                                  {lang === "hi" && o.labelHi ? o.labelHi : o.label}
                                </span>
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
                          ))
                        : st.contenders.slice(0, 3).map((c) => (
                            <div key={c.id} className="flex items-center justify-between gap-2 text-muted">
                              <span className="truncate">{c.label}</span>
                              <span>{c.party}</span>
                            </div>
                          ))}
                    </div>
                  </div>

                  {/* Card Footer: Voter Count + Vote CTA */}
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 pt-2.5 font-mono text-[10px]">
                    <div className="flex items-center gap-1.5 text-muted tabular-nums">
                      <Users className="size-3 text-primary" />
                      <span>
                        {poll ? `${poll.totalRawVotes.toLocaleString("en-IN")} votes` : "Live Poll"}
                      </span>
                      {leader && (
                        <>
                          <span>·</span>
                          <span className="max-w-[90px] truncate font-semibold text-fg">
                            {leader.party ?? leader.label}
                          </span>
                        </>
                      )}
                    </div>

                    {st.pollId && (
                      <button
                        type="button"
                        onClick={() => onOpenStatePoll(st.pollId!)}
                        className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-[10px] font-bold text-white transition-all hover:brightness-110 active:scale-[0.98]"
                      >
                        <Vote className="size-3" />
                        <span>{lang === "hi" ? "वोट करें" : "Vote CM"}</span>
                        <ArrowRight className="size-3" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
