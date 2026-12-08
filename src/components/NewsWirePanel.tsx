import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { ExitPollComparatorPanel } from "@/components/ExitPollComparatorPanel";
import type { FactCheckResult, Language, SearchGroundingBrief } from "@/lib/types";

function renderFormattedBrief(answer: string) {
  const lines = answer
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-fg">
      {lines.map((line, idx) => {
        const isBullet = /^[-*•]\s+/.test(line);
        const cleanLine = line
          .replace(/^[-*•]\s+/, "")
          .replace(/\*\*(.+?)\*\*/g, "$1");
        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-0.5 text-primary">•</span>
              <span>{cleanLine}</span>
            </div>
          );
        }
        return <p key={idx}>{cleanLine}</p>;
      })}
    </div>
  );
}

export function NewsWirePanel({
  marketId,
  lang = "en",
}: {
  marketId: string;
  lang?: Language;
}) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<FactCheckResult | null>(null);
  const [loadingNews, setLoadingNews] = useState(false);

  const [brief, setBrief] = useState<SearchGroundingBrief | null>(null);
  const [groundingLoading, setGroundingLoading] = useState(false);
  const [groundingError, setGroundingError] = useState<string | null>(null);

  const fetchNews = useCallback(
    async (searchQuery: string) => {
      setLoadingNews(true);
      try {
        const res = await fetch(
          `/api/news?marketId=${encodeURIComponent(marketId)}&q=${encodeURIComponent(searchQuery)}`,
        );
        if (res.ok) {
          const data = (await res.json()) as FactCheckResult;
          setResult(data);
        }
      } finally {
        setLoadingNews(false);
      }
    },
    [marketId],
  );

  const fetchGroundedBrief = useCallback(
    async (searchQuery: string, forceRefresh = false) => {
      setGroundingLoading(true);
      setGroundingError(null);
      try {
        const res = await fetch("/api/search-grounding", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            marketId,
            query: searchQuery,
            refresh: forceRefresh,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok || !data.brief) {
          setBrief(null);
          setGroundingError(data.error || "Unable to fetch live Google Search grounding.");
          return;
        }
        setBrief(data.brief as SearchGroundingBrief);
      } catch {
        setBrief(null);
        setGroundingError("Network error while fetching Google Search grounding.");
      } finally {
        setGroundingLoading(false);
      }
    },
    [marketId],
  );

  useEffect(() => {
    setQuery("");
    setBrief(null);
    setGroundingError(null);
    void fetchNews("");
    void fetchGroundedBrief("", false);
  }, [marketId, fetchNews, fetchGroundedBrief]);

  function handleRunCheck(forceRefresh = false) {
    void fetchNews(query);
    void fetchGroundedBrief(query, forceRefresh);
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Newspaper className="size-4 text-primary" />
            <h3 className="font-mono text-xs font-bold tracking-wider text-fg uppercase">
              Live Google Search Grounding & News Wire
            </h3>
            <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary">
              GOOGLE SEARCH GROUNDED
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            Real-time Google Search web grounding + official resolution oracle rules side-by-side with crowd consensus.
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleRunCheck(true)}
          disabled={loadingNews || groundingLoading}
          className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 font-mono text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
        >
          <RefreshCw
            className={`size-3.5 ${loadingNews || groundingLoading ? "animate-spin" : ""}`}
          />
          Refresh Fact-Check
        </button>
      </div>

      {/* Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleRunCheck(false);
        }}
        className="mt-3 flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="absolute top-2.5 left-3 size-3.5 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask or search live web data (e.g. 'latest RBI MPC vote', 'UP 2027 poll updates', 'IPL dew stats')..."
            className="w-full rounded-md border border-line bg-bg py-2 pr-3 pl-9 font-mono text-xs text-fg outline-none focus:border-primary"
          />
        </div>
        <button
          type="submit"
          disabled={loadingNews || groundingLoading}
          className="rounded-md border border-line bg-bg px-3 font-mono text-xs font-semibold text-fg hover:border-primary disabled:opacity-50"
        >
          Search Web
        </button>
      </form>

      {/* Live Google Search Grounding Brief */}
      <div className="mt-3 rounded-lg border border-primary/40 bg-bg/90 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-2 font-mono text-[11px]">
          <span className="flex items-center gap-1.5 font-bold text-primary">
            <Sparkles className="size-3.5" />
            LIVE GOOGLE SEARCH BRIEFING
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] text-muted">
            <Globe className="size-3 text-cyan" />
            {brief
              ? `${brief.sources.length} Web Sources · ${new Date(brief.generatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`
              : groundingLoading
                ? "Searching live web..."
                : "Google Search Grounding"}
          </span>
        </div>

        {groundingLoading && !brief && (
          <div className="mt-3 space-y-2">
            <div className="h-3 w-11/12 animate-pulse rounded bg-track" />
            <div className="h-3 w-4/5 animate-pulse rounded bg-track" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-track" />
          </div>
        )}

        {groundingError && (
          <div className="mt-3 flex items-start gap-2 rounded-md border border-crimson/40 bg-crimson/10 p-2.5 text-xs text-fg">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-crimson" />
            <div>
              <p className="font-semibold text-crimson">Live Google Search Grounding Unavailable</p>
              <p className="mt-0.5 text-muted">{groundingError}</p>
            </div>
          </div>
        )}

        {brief && (
          <div className="mt-3 space-y-3">
            {renderFormattedBrief(brief.answer)}

            {brief.searchQueries.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-muted">
                <span className="font-semibold uppercase">Google Queries:</span>
                {brief.searchQueries.map((sq, i) => (
                  <span
                    key={i}
                    className="rounded border border-line bg-surface px-1.5 py-0.5 text-fg"
                  >
                    {sq}
                  </span>
                ))}
              </div>
            )}

            {brief.sources.length > 0 && (
              <div className="border-t border-line/70 pt-2.5">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
                  Verified Google Search Citations
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {brief.sources.map((src, idx) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 font-mono text-[10px] text-fg transition-colors hover:border-primary hover:text-primary"
                    >
                      <span className="font-bold text-primary">[{idx + 1}]</span>
                      <span className="truncate max-w-[220px]">{src.title}</span>
                      <span className="text-muted">({src.domain})</span>
                      <ExternalLink className="size-2.5 shrink-0 text-cyan" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Reality Check Verdict Matrix */}
      {result && (
        <>
          <div className="mt-3 rounded-lg border border-line bg-bg/80 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
              <span className="flex items-center gap-1.5 font-bold text-primary">
                <CheckCircle2 className="size-4" />
                CROWD CONSENSUS VS. OFFICIAL ORACLE
              </span>
              <span className="text-cyan">
                {result.divergenceLabel} · {result.confidencePct}% Grounded
              </span>
            </div>

            <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-line/70 bg-surface/60 p-2.5">
                <p className="font-mono text-[10px] uppercase text-muted">Market Consensus Leader</p>
                <p className="mt-1 text-sm font-bold text-primary">
                  {result.leaderLabel} ({result.leaderPct.toFixed(1)}%)
                </p>
                <p className="mt-1 text-xs text-muted">{result.summary}</p>
              </div>
              <div className="rounded-md border border-line/70 bg-surface/60 p-2.5">
                <p className="font-mono text-[10px] uppercase text-muted">Designated Verification Source</p>
                <p className="mt-1 text-sm font-bold text-fg">{result.oracleName}</p>
                <p className="mt-1 text-xs text-muted">{result.oracleRule}</p>
              </div>
            </div>
          </div>

          {/* Cited News Wire Articles */}
          <div className="mt-3 space-y-2.5">
            {result.articles.map((art) => (
              <div key={art.id} className="rounded-lg border border-line bg-bg/70 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-fg">{art.source}</span>
                    <a
                      href={art.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-cyan underline"
                    >
                      {art.domain}
                      <ExternalLink className="size-3" />
                    </a>
                    <span className="text-muted">· {art.publishedAgo}</span>
                  </div>
                  <span className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">
                    {art.tag}
                  </span>
                </div>

                <h4 className="mt-1.5 text-sm font-semibold text-fg">{art.title}</h4>
                <p className="mt-1 text-xs text-muted">{art.snippet}</p>

                <ul className="mt-2 space-y-1 border-t border-line/60 pt-2 font-mono text-[11px] text-primary/90">
                  {art.verifiedFacts.map((f, i) => (
                    <li key={i}>• {f}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Exit Poll & Pollster Accuracy Comparator */}
      <ExitPollComparatorPanel lang={lang} />
    </div>
  );
}
