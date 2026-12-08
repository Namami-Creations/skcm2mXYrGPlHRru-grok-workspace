import { useCallback, useEffect, useState } from "react";
import { CloudUpload, Download, Radio, Send, Sparkles, Zap } from "lucide-react";
import type { RealtimeClient, SealedLiveQuery } from "@neon/realtime/client";
import { RealtimeProvider, useLiveQuery } from "@neon/realtime-react";
import { getNeonBearerToken, getNeonRealtimeClient } from "@/lib/neonClient";
import type { ChartTimeframe, MarketSummary } from "@/lib/types";

interface NeonEventRow {
  id: number;
  event_type: string;
  market_id: string;
  outcome_id: string | null;
  city: string | null;
  actor_label: string;
  summary: string;
  created_at: string;
}

interface StoredSnapshot {
  id: string;
  market_id: string;
  object_key: string;
  content_type: string;
  size_bytes: number;
  uploaded_by: string;
  created_at: string;
  downloadUrl: string;
}

function RealtimeFeedBody({
  sealedQuery,
  refreshQuery,
}: {
  sealedQuery: SealedLiveQuery<NeonEventRow>;
  refreshQuery: () => Promise<SealedLiveQuery<NeonEventRow>>;
}) {
  const { data, status, error } = useLiveQuery(sealedQuery, { refreshQuery });
  const rows = data ?? [];

  if (error) {
    return (
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800">
        Live stream paused: {error.message}
      </div>
    );
  }

  if (status === "connecting" && rows.length === 0) {
    return <p className="text-xs text-muted">Connecting to live Postgres stream…</p>;
  }

  if (rows.length === 0) {
    return (
      <p className="text-xs text-muted">
        No cloud events yet for this market. Cast a forecast or post a note below.
      </p>
    );
  }

  return (
    <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
      {rows.slice(0, 8).map((row) => (
        <div
          key={row.id}
          className="rounded-lg border border-line bg-bg px-3 py-2 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-fg">{row.actor_label}</span>
            <span className="font-mono text-[10px] uppercase text-muted">
              {row.event_type}
            </span>
          </div>
          <p className="mt-0.5 text-fg/80">{row.summary}</p>
        </div>
      ))}
    </div>
  );
}

export function NeonWorkspaceSection({
  market,
  timeframe,
}: {
  market: MarketSummary;
  timeframe: ChartTimeframe;
}) {
  const [rtClient, setRtClient] = useState<RealtimeClient | null>(null);
  const [sealedQuery, setSealedQuery] = useState<SealedLiveQuery<NeonEventRow> | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [postingNote, setPostingNote] = useState(false);

  const [snapshots, setSnapshots] = useState<StoredSnapshot[]>([]);
  const [uploadingSnap, setUploadingSnap] = useState(false);
  const [snapNotice, setSnapNotice] = useState<string | null>(null);

  const [aiBrief, setAiBrief] = useState<string | null>(null);
  const [aiModel, setAiModel] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);

  const [fnResult, setFnResult] = useState<{
    branch?: string;
    serverTime?: string;
    eventCount?: number | null;
  } | null>(null);
  const [pingingFn, setPingingFn] = useState(false);

  const fetchSealed = useCallback(async (): Promise<SealedLiveQuery<NeonEventRow>> => {
    const res = await fetch("/api/neon/realtime/seal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ marketId: market.id }),
    });
    const data = await res.json();
    if (!res.ok || !data.query) {
      throw new Error(data.error || "Could not seal live query");
    }
    return data.query as SealedLiveQuery<NeonEventRow>;
  }, [market.id]);

  const loadSnapshots = useCallback(async () => {
    const res = await fetch(`/api/neon/storage/snapshots?marketId=${encodeURIComponent(market.id)}`);
    if (!res.ok) return;
    const data = await res.json();
    setSnapshots(data.snapshots ?? []);
  }, [market.id]);

  useEffect(() => {
    let active = true;
    setSealedQuery(null);
    void (async () => {
      try {
        const client = await getNeonRealtimeClient();
        if (!active || !client) {
          if (active) setRtClient(null);
          return;
        }
        const sealed = await fetchSealed();
        if (!active) return;
        setRtClient(client);
        setSealedQuery(sealed);
      } catch {
        // Realtime optional if unavailable
      }
    })();
    void loadSnapshots();
    setAiBrief(null);
    setAiError(null);
    return () => {
      active = false;
    };
  }, [fetchSealed, loadSnapshots]);

  async function handlePublishNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteInput.trim() || postingNote) return;
    setPostingNote(true);
    try {
      const jwt = await getNeonBearerToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (jwt) headers.Authorization = `Bearer ${jwt}`;
      const res = await fetch("/api/neon/events", {
        method: "POST",
        headers,
        body: JSON.stringify({
          eventType: "pulse",
          marketId: market.id,
          summary: noteInput.trim(),
        }),
      });
      if (res.ok) {
        setNoteInput("");
      }
    } finally {
      setPostingNote(false);
    }
  }

  async function handleUploadSnapshot(format: "csv" | "json") {
    setUploadingSnap(true);
    setSnapNotice(null);
    try {
      const jwt = await getNeonBearerToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (jwt) headers.Authorization = `Bearer ${jwt}`;
      const res = await fetch("/api/neon/storage/snapshot", {
        method: "POST",
        headers,
        body: JSON.stringify({ marketId: market.id, format, timeframe }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setSnapNotice(data.error || "Upload failed.");
        return;
      }
      setSnapNotice(`Archived ${format.toUpperCase()} snapshot to Neon Object Storage.`);
      await loadSnapshots();
    } finally {
      setUploadingSnap(false);
    }
  }

  async function handleGenerateAiBrief() {
    setLoadingAi(true);
    setAiError(null);
    try {
      const res = await fetch("/api/neon/ai/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marketId: market.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setAiError(data.error || "AI Gateway returned an error.");
        setAiModel(data.model || null);
        return;
      }
      setAiBrief(data.summary || "");
      setAiModel(data.model || null);
    } finally {
      setLoadingAi(false);
    }
  }

  async function handlePingEdgeFunction() {
    setPingingFn(true);
    try {
      const jwt = await getNeonBearerToken();
      const res = await fetch("/api/neon/function/ping", {
        headers: jwt ? { Authorization: `Bearer ${jwt}` } : undefined,
      });
      const data = await res.json();
      if (res.ok && data.payload && typeof data.payload === "object") {
        setFnResult(data.payload);
      }
    } finally {
      setPingingFn(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Live Postgres Stream via Neon Realtime */}
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-primary" />
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-fg">
              Live Civic Stream (Neon Realtime)
            </h3>
          </div>
          <button
            type="button"
            disabled={pingingFn}
            onClick={() => void handlePingEdgeFunction()}
            className="inline-flex items-center gap-1 rounded-md border border-line bg-bg px-2.5 py-1 font-mono text-[11px] font-semibold text-fg hover:border-primary"
          >
            <Zap className="h-3 w-3 text-amber-500" />
            {pingingFn ? "Checking…" : "Edge Sync"}
          </button>
        </div>

        {fnResult && (
          <div className="mb-3 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 font-mono text-[11px] text-fg/80">
            Branch <span className="font-semibold text-fg">{fnResult.branch}</span> ·{" "}
            {fnResult.eventCount ?? 0} persisted events · {fnResult.serverTime?.slice(0, 19)}
          </div>
        )}

        {rtClient && sealedQuery ? (
          <RealtimeProvider client={rtClient}>
            <RealtimeFeedBody sealedQuery={sealedQuery} refreshQuery={fetchSealed} />
          </RealtimeProvider>
        ) : (
          <p className="text-xs text-muted">Initializing live Postgres feed…</p>
        )}

        <form onSubmit={handlePublishNote} className="mt-3 flex gap-2">
          <input
            type="text"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Record a live market observation to Postgres…"
            maxLength={240}
            className="flex-1 rounded-md border border-line bg-bg px-3 py-1.5 text-xs text-fg outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={postingNote || !noteInput.trim()}
            className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            Post
          </button>
        </form>
      </div>

      {/* Cloud Research Snapshots (Neon Object Storage) + AI Gateway Brief */}
      <div className="space-y-4">
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CloudUpload className="h-4 w-4 text-sky-600" />
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-fg">
                Cloud Research Archive
              </h3>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={uploadingSnap}
                onClick={() => void handleUploadSnapshot("csv")}
                className="rounded-md bg-sky-600 px-2.5 py-1 font-mono text-[11px] font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
              >
                Save CSV
              </button>
              <button
                type="button"
                disabled={uploadingSnap}
                onClick={() => void handleUploadSnapshot("json")}
                className="rounded-md border border-line bg-bg px-2.5 py-1 font-mono text-[11px] font-semibold text-fg hover:border-primary disabled:opacity-50"
              >
                Save JSON
              </button>
            </div>
          </div>

          {snapNotice && (
            <p className="mb-2 text-[11px] font-medium text-sky-700">{snapNotice}</p>
          )}

          {snapshots.length === 0 ? (
            <p className="text-xs text-muted">
              Archive timestamped CSV or JSON consensus snapshots to private Neon Object Storage.
            </p>
          ) : (
            <div className="max-h-32 space-y-1.5 overflow-y-auto">
              {snapshots.slice(0, 5).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-line bg-bg px-2.5 py-1.5 text-[11px]"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-mono font-semibold text-fg">
                      {s.object_key.split("/").pop()}
                    </span>
                    <span className="ml-2 text-muted">
                      {(s.size_bytes / 1024).toFixed(1)} KB
                    </span>
                  </div>
                  <a
                    href={s.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-sky-600 hover:underline"
                  >
                    <Download className="h-3 w-3" />
                    Get
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-600" />
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-fg">
                AI Gateway Consensus Brief
              </h3>
            </div>
            <button
              type="button"
              disabled={loadingAi}
              onClick={() => void handleGenerateAiBrief()}
              className="rounded-md bg-violet-600 px-3 py-1 font-mono text-[11px] font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
            >
              {loadingAi ? "Generating…" : "Generate Brief"}
            </button>
          </div>
          {aiError && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800">
              {aiError}
              {aiModel ? ` (${aiModel})` : ""}
            </p>
          )}
          {aiBrief ? (
            <div className="whitespace-pre-line rounded-lg bg-bg p-3 text-xs leading-relaxed text-fg/85">
              {aiBrief}
            </div>
          ) : (
            !aiError && (
              <p className="text-xs text-muted">
                Generate a 3-point objective briefing via Neon AI Gateway for this market.
              </p>
            )
          )}
        </div>
      </div>
    </div>
  );
}
