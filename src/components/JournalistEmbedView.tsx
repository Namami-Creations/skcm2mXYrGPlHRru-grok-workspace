import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Scale, ShieldCheck, Trophy } from "lucide-react";
import type { MarketDetailResponse } from "@/lib/types";

export function JournalistEmbedView({ marketId }: { marketId: string }) {
  const [detail, setDetail] = useState<MarketDetailResponse | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const requestedTheme = new URLSearchParams(window.location.search).get("theme");
    if (requestedTheme === "dark" || requestedTheme === "light") {
      document.documentElement.setAttribute("data-theme", requestedTheme);
    }
  }, []);

  const loadMarket = useCallback(() => {
    fetch(`/api/markets/${encodeURIComponent(marketId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setDetail(d);
      })
      .catch(() => {});
  }, [marketId]);

  useEffect(() => {
    loadMarket();
    const es = new EventSource("/api/stream");
    const refresh = () => loadMarket();
    es.addEventListener("tick", refresh);
    es.addEventListener("settled", refresh);
    es.addEventListener("blackout", refresh);
    return () => es.close();
  }, [loadMarket]);

  const market = detail?.market;

  if (!market) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg p-4 font-mono text-xs text-muted">
        Loading Oracle Arena Live Embed...
      </div>
    );
  }

  const ranked = [...market.outcomes].sort((a, b) => b.pct - a.pct);

  return (
    <div className="min-h-dvh bg-bg p-3 text-fg">
      <div className="mx-auto max-w-xl rounded-lg border border-primary/40 bg-surface p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
          <span className="font-bold uppercase tracking-wider text-primary">
            Oracle Arena · Live Consensus Embed
          </span>
          <span className="flex items-center gap-1 text-muted tabular-nums">
            <ShieldCheck className="size-3 text-primary" />
            {market.verifiedPct}% Human · {market.totalRawVotes} Calls
          </span>
        </div>

        <h1 className="mt-2 text-sm font-extrabold leading-snug text-fg sm:text-base">
          {market.question}
        </h1>

        {market.blackoutMasked ? (
          <div className="mt-3 flex items-center gap-2 rounded-md border border-gold/40 bg-gold/10 p-3 text-xs text-fg">
            <Scale className="size-4 shrink-0 text-gold" />
            <span>ECI Section 126 Quiet Window active — live tallies temporarily masked.</span>
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            {market.status === "settled" && market.winningOutcomeId && (
              <div className="flex items-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1.5 font-mono text-[11px] font-bold text-primary">
                <Trophy className="size-3.5" />
                Official Outcome:{" "}
                {market.outcomes.find((o) => o.id === market.winningOutcomeId)?.label ??
                  market.winningOutcomeId}
              </div>
            )}

            {ranked.slice(0, 4).map((o) => (
              <div key={o.id}>
                <div className="flex justify-between font-mono text-[11px]">
                  <span className="font-semibold text-fg">{o.label}</span>
                  <span className="font-bold tabular-nums" style={{ color: o.color }}>
                    {o.pct.toFixed(1)}%{" "}
                    <span className="font-normal text-muted">(MRP {o.balancedPct.toFixed(0)}%)</span>
                  </span>
                </div>
                <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-track">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(4, o.pct)}%`, backgroundColor: o.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-3 flex items-center justify-between border-t border-line pt-2 font-mono text-[10px]">
          <span className="text-muted">Zero-Money · 12-bit SHA-256 PoW · Brier Scored</span>
          <a
            href={`/?poll=${encodeURIComponent(market.id)}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 font-bold text-primary hover:underline"
          >
            Forecast Now <ArrowUpRight className="size-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
