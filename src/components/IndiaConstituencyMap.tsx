import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, MapPin, Radar } from "lucide-react";
import type { ConstituencySeat, Language, Outcome, UPZone } from "@/lib/types";

const ZONES: UPZone[] = ["Purvanchal", "Awadh", "West UP", "Bundelkhand", "Rohilkhand"];

function ZoneSpiderRadar({
  seats,
  outcomes,
}: {
  seats: ConstituencySeat[];
  outcomes: Outcome[];
}) {
  const top2 = [...outcomes].sort((a, b) => b.pct - a.pct).slice(0, 2);
  const aId = top2[0]?.id ?? "bjp";
  const bId = top2[1]?.id ?? "sp";
  const aColor = top2[0]?.color ?? "#f97316";
  const bColor = top2[1]?.color ?? "#e11d48";

  const cx = 135;
  const cy = 115;
  const maxR = 72;

  const zoneAverages = useMemo(() => {
    return ZONES.map((zone) => {
      const zSeats = seats.filter((s) => s.zone === zone);
      if (zSeats.length === 0) return { zone, a: 40, b: 35 };
      const avgA = zSeats.reduce((sum, s) => sum + (s.shares[aId] ?? 0), 0) / zSeats.length;
      const avgB = zSeats.reduce((sum, s) => sum + (s.shares[bId] ?? 0), 0) / zSeats.length;
      return { zone, a: avgA, b: avgB };
    });
  }, [seats, aId, bId]);

  const pointAt = (idx: number, pct: number) => {
    const angle = (-90 + idx * (360 / ZONES.length)) * (Math.PI / 180);
    const r = (Math.min(70, Math.max(10, pct)) / 70) * maxR;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)] as const;
  };

  const polyA = zoneAverages.map((z, i) => pointAt(i, z.a).join(",")).join(" ");
  const polyB = zoneAverages.map((z, i) => pointAt(i, z.b).join(",")).join(" ");

  return (
    <div className="rounded-lg border border-line/80 bg-bg/80 p-3">
      <div className="flex items-center justify-between font-mono text-[10px]">
        <span className="flex items-center gap-1.5 font-bold uppercase text-fg">
          <Radar className="size-3.5 text-primary" />
          5-Zone UP Constituency Radar
        </span>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1" style={{ color: aColor }}>
            <span className="size-2 rounded-full" style={{ backgroundColor: aColor }} />
            {aId.toUpperCase()}
          </span>
          <span className="flex items-center gap-1" style={{ color: bColor }}>
            <span className="size-2 rounded-full" style={{ backgroundColor: bColor }} />
            {bId.toUpperCase()}
          </span>
        </div>
      </div>

      <div className="mt-1 flex items-center justify-center">
        <svg viewBox="0 0 270 230" className="h-52 w-full max-w-[270px]">
          {[22, 46, 72].map((ring) => (
            <polygon
              key={ring}
              points={ZONES.map((_, i) => {
                const ang = (-90 + i * 72) * (Math.PI / 180);
                return `${cx + ring * Math.cos(ang)},${cy + ring * Math.sin(ang)}`;
              }).join(" ")}
              fill="none"
              stroke="var(--color-line)"
              strokeWidth="1"
            />
          ))}

          {ZONES.map((z, i) => {
            const ang = (-90 + i * 72) * (Math.PI / 180);
            const lx = cx + (maxR + 18) * Math.cos(ang);
            const ly = cy + (maxR + 14) * Math.sin(ang);
            return (
              <g key={z}>
                <line
                  x1={cx}
                  y1={cy}
                  x2={cx + maxR * Math.cos(ang)}
                  y2={cy + maxR * Math.sin(ang)}
                  stroke="var(--color-line)"
                  strokeWidth="1"
                />
                <text
                  x={lx}
                  y={ly}
                  textAnchor="middle"
                  fill="var(--color-fg)"
                  fontSize="9"
                  fontWeight="bold"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {z}
                </text>
              </g>
            );
          })}

          <polygon points={polyA} fill={aColor} fillOpacity="0.24" stroke={aColor} strokeWidth="2" />
          <polygon points={polyB} fill={bColor} fillOpacity="0.22" stroke={bColor} strokeWidth="2" />
        </svg>
      </div>
    </div>
  );
}

export function IndiaConstituencyMap({
  marketId,
  showUpConstituencies,
  token,
  outcomes,
  lang,
}: {
  marketId: string;
  showUpConstituencies: boolean;
  token: string;
  outcomes: Outcome[];
  lang: Language;
}) {
  const [seats, setSeats] = useState<ConstituencySeat[]>([]);
  const [zoneFilter, setZoneFilter] = useState<"all" | UPZone>("all");
  const [seatQuery, setSeatQuery] = useState("");
  const [votingSeatId, setVotingSeatId] = useState<string | null>(null);

  const loadSeats = useCallback(async () => {
    if (!showUpConstituencies) return;
    const res = await fetch(
      `/api/constituencies?marketId=${encodeURIComponent("up-election-2027")}&token=${encodeURIComponent(token)}`,
    );
    if (res.ok) {
      const data = await res.json();
      setSeats(data.seats ?? []);
    }
  }, [token, showUpConstituencies]);

  useEffect(() => {
    void loadSeats();
  }, [loadSeats, marketId]);

  async function voteSeat(constituencyId: string, outcomeId: string) {
    setVotingSeatId(constituencyId);
    try {
      const res = await fetch("/api/constituencies/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          constituencyId,
          marketId: "up-election-2027",
          outcomeId,
          token,
        }),
      });
      if (res.ok) await loadSeats();
    } finally {
      setVotingSeatId(null);
    }
  }

  const filteredSeats = useMemo(() => {
    const q = seatQuery.trim().toLowerCase();
    return seats.filter((s) => {
      if (zoneFilter !== "all" && s.zone !== zoneFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.district.toLowerCase().includes(q) ||
        String(s.seatNo).includes(q)
      );
    });
  }, [seats, zoneFilter, seatQuery]);

  if (!showUpConstituencies) return null;

  const upCandidates = [
    { id: "bjp", label: "BJP", color: "#f97316" },
    { id: "sp", label: "SP", color: "#e11d48" },
    { id: "inc", label: "INC", color: "#0d9488" },
    { id: "bsp", label: "BSP", color: "#0284c7" },
  ];

  return (
    <div className="mt-4 space-y-3 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-fg">
          <MapPin className="size-4 text-primary" />
          <span>
            {lang === "hi"
              ? "यूपी 403-सीट निर्वाचन क्षेत्र एक्सप्लोरर व 5-ज़ोन रडार"
              : "UP Assembly Constituency Micro-Polls & 5-Zone Radar"}
          </span>
        </div>
        <span className="font-mono text-[10px] font-semibold text-primary">
          {seats.length} Key Assembly Seats Live
        </span>
      </div>

      <ZoneSpiderRadar seats={seats} outcomes={outcomes} />

      {/* UP Constituency Micro-Polls (Shown ONLY on Election Markets) */}
      <div className="rounded-lg border border-line/80 bg-bg/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1 font-mono text-[10px]">
              {(["all", ...ZONES] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoneFilter(z)}
                  className={`rounded-md border px-2 py-1 ${
                    zoneFilter === z
                      ? "border-primary bg-primary font-bold text-white"
                      : "border-line bg-surface text-muted hover:text-fg"
                  }`}
                >
                  {z === "all" ? "All Zones" : z}
                </button>
              ))}
            </div>

            <input
              value={seatQuery}
              onChange={(e) => setSeatQuery(e.target.value)}
              placeholder="Search seat (Varanasi, Amethi, Noida...)"
              className="w-full rounded-md border border-line bg-surface px-2.5 py-1 font-mono text-[11px] text-fg outline-none focus:border-primary sm:w-64"
            />
          </div>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredSeats.map((s) => {
              const leadMeta = upCandidates.find((c) => c.id === s.leaderId) ?? upCandidates[0];
              return (
                <div
                  key={s.id}
                  className="rounded-lg border border-line bg-surface p-2.5 font-mono text-xs"
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold text-muted">
                      #{s.seatNo} · {s.zone}
                    </span>
                    <span className="font-bold" style={{ color: leadMeta.color }}>
                      {leadMeta.label} {(s.shares[s.leaderId] ?? 0).toFixed(0)}%
                    </span>
                  </div>
                  <p className="mt-1 font-bold text-fg">{s.name}</p>
                  <p className="text-[10px] text-muted">
                    {s.district} · {s.totalVotes} seat calls
                  </p>

                  <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-track">
                    {upCandidates.map((c) => (
                      <div
                        key={c.id}
                        style={{ width: `${s.shares[c.id] ?? 0}%`, backgroundColor: c.color }}
                        className="h-full"
                      />
                    ))}
                  </div>

                  <div className="mt-2 grid grid-cols-4 gap-1">
                    {upCandidates.map((c) => {
                      const isMine = s.myVoteId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          disabled={votingSeatId === s.id}
                          onClick={() => void voteSeat(s.id, c.id)}
                          className={`flex items-center justify-center gap-0.5 rounded border py-0.5 text-[9px] font-bold transition-colors ${
                            isMine
                              ? "border-primary bg-primary text-white"
                              : "border-line bg-bg text-fg hover:border-primary/60"
                          }`}
                        >
                          {isMine && <Check className="size-2.5" />}
                          {c.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
    </div>
  );
}

