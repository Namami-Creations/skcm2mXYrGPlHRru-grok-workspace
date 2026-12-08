import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ChartPoint,
  ChartTimeframe,
  LeaderboardEntry,
  MarketDetailResponse,
  MarketSummary,
  UserProfile,
} from "@/lib/types";

const CSV_SNAPSHOT_STORAGE_KEY = "oracle_arena_csv_download_snapshots_v1";

export type CsvDownloadSnapshot = {
  marketId: string;
  timeframe: ChartTimeframe;
  downloadedAt: number;
  totalRawVotes: number;
  pointCount: number;
  latestPointTs: number;
  latestCrowd: Record<string, number>;
  firstCrowd: Record<string, number>;
  cumulativeHash: string;
};

export type CsvUpdateStatus = {
  hasDownloaded: boolean;
  updateAvailable: boolean;
  maxShiftPts: number;
  voteDelta: number;
  newPointsCount: number;
  lastCheckedAt: number | null;
  lastDownloadedAt: number | null;
  summary: string;
};

function snapshotKey(marketId: string, timeframe: ChartTimeframe): string {
  return `${marketId}::${timeframe}`;
}

function buildPointsHash(points: ChartPoint[]): string {
  if (points.length === 0) return "empty";
  return points
    .map((pt) => {
      const crowdKeys = Object.keys(pt.crowd).sort();
      const vals = crowdKeys.map((k) => `${k}:${(pt.crowd[k] ?? 0).toFixed(1)}`).join(",");
      return `${pt.t}|${pt.votes ?? 0}|${vals}`;
    })
    .join(";");
}

function readStoredSnapshots(): Record<string, CsvDownloadSnapshot> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CSV_SNAPSHOT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, CsvDownloadSnapshot>) : {};
  } catch {
    return {};
  }
}

function writeStoredSnapshots(map: Record<string, CsvDownloadSnapshot>): void {
  if (typeof window === "undefined") return;
  try {
    // Keep at most 40 recent market+timeframe export records
    const entries = Object.entries(map)
      .sort((a, b) => b[1].downloadedAt - a[1].downloadedAt)
      .slice(0, 40);
    window.localStorage.setItem(CSV_SNAPSHOT_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Records the exact historical consensus state at the moment a user downloads a CSV export.
 */
export function recordCsvDownloadSnapshot(params: {
  marketId: string;
  timeframe: ChartTimeframe;
  totalRawVotes: number;
  points: ChartPoint[];
}): CsvDownloadSnapshot {
  const { marketId, timeframe, totalRawVotes, points } = params;
  const first = points[0];
  const latest = points[points.length - 1];
  const snapshot: CsvDownloadSnapshot = {
    marketId,
    timeframe,
    downloadedAt: Date.now(),
    totalRawVotes,
    pointCount: points.length,
    latestPointTs: latest?.t ?? Date.now(),
    latestCrowd: latest ? { ...latest.crowd } : {},
    firstCrowd: first ? { ...first.crowd } : {},
    cumulativeHash: buildPointsHash(points),
  };

  const all = readStoredSnapshots();
  all[snapshotKey(marketId, timeframe)] = snapshot;
  writeStoredSnapshots(all);
  return snapshot;
}

/**
 * Evaluates whether silently polled historical consensus data has shifted significantly
 * since the user's last CSV download for the same market and timeframe.
 */
export function evaluateCsvUpdateStatus(params: {
  marketId: string;
  timeframe: ChartTimeframe;
  totalRawVotes: number;
  points: ChartPoint[];
  lastCheckedAt: number | null;
  snapshotOverride?: CsvDownloadSnapshot | null;
}): CsvUpdateStatus {
  const { marketId, timeframe, totalRawVotes, points, lastCheckedAt, snapshotOverride } = params;
  const stored =
    snapshotOverride !== undefined
      ? snapshotOverride
      : readStoredSnapshots()[snapshotKey(marketId, timeframe)] ?? null;

  if (!stored) {
    return {
      hasDownloaded: false,
      updateAvailable: false,
      maxShiftPts: 0,
      voteDelta: 0,
      newPointsCount: 0,
      lastCheckedAt,
      lastDownloadedAt: null,
      summary: "",
    };
  }

  const latest = points[points.length - 1];
  const latestCrowd = latest?.crowd ?? {};
  const outcomeKeys = new Set([
    ...Object.keys(stored.latestCrowd),
    ...Object.keys(latestCrowd),
  ]);

  let maxShiftPts = 0;
  for (const k of outcomeKeys) {
    const prevVal = stored.latestCrowd[k] ?? 0;
    const nextVal = latestCrowd[k] ?? 0;
    const diff = Math.abs(nextVal - prevVal);
    if (diff > maxShiftPts) maxShiftPts = diff;
  }
  maxShiftPts = Math.round(maxShiftPts * 10) / 10;

  const voteDelta = Math.max(0, totalRawVotes - stored.totalRawVotes);
  const newPointsCount = points.filter((pt) => pt.t > stored.latestPointTs).length;
  const currentHash = buildPointsHash(points);
  const hashChanged = currentHash !== stored.cumulativeHash;

  // Significant shift threshold: >= 0.25 percentage points moved on any outcome,
  // OR >= 2 new ballots added, OR new historical time buckets arrived with data change.
  const updateAvailable =
    hashChanged &&
    (maxShiftPts >= 0.25 ||
      voteDelta >= 2 ||
      (newPointsCount >= 1 && (maxShiftPts >= 0.1 || voteDelta >= 1)) ||
      points.length !== stored.pointCount);

  const parts: string[] = [];
  if (maxShiftPts >= 0.1) parts.push(`${maxShiftPts.toFixed(1)} pts shift`);
  if (voteDelta > 0) parts.push(`+${voteDelta.toLocaleString("en-IN")} votes`);
  if (newPointsCount > 0 && parts.length === 0) {
    parts.push(`${newPointsCount} new intervals`);
  }

  return {
    hasDownloaded: true,
    updateAvailable,
    maxShiftPts,
    voteDelta,
    newPointsCount,
    lastCheckedAt,
    lastDownloadedAt: stored.downloadedAt,
    summary: parts.join(" · ") || "New historical consensus points",
  };
}

export type ConsensusBoardPollPayload = {
  markets: MarketSummary[];
  user?: UserProfile;
  watchlist?: string[];
  leaderboard?: LeaderboardEntry[];
};

/**
 * Background polling service hook that periodically checks for fresh consensus data
 * (pausing automatically while offline or when the browser tab is hidden) and silently
 * updates CSV export availability & watchlist state without triggering loading skeletons.
 */
export function useConsensusPolling(params: {
  marketId: string;
  timeframe: ChartTimeframe;
  token: string;
  currentDetail: MarketDetailResponse | null;
  intervalMs?: number;
  enabled?: boolean;
  onSilentDetailUpdate: (detail: MarketDetailResponse) => void;
  onSilentBoardUpdate: (payload: ConsensusBoardPollPayload) => void;
}) {
  const {
    marketId,
    timeframe,
    token,
    currentDetail,
    intervalMs = 15_000,
    enabled = true,
    onSilentDetailUpdate,
    onSilentBoardUpdate,
  } = params;

  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [downloadVersion, setDownloadVersion] = useState(0);
  const inFlightRef = useRef(false);
  const onDetailRef = useRef(onSilentDetailUpdate);
  const onBoardRef = useRef(onSilentBoardUpdate);
  onDetailRef.current = onSilentDetailUpdate;
  onBoardRef.current = onSilentBoardUpdate;

  const runSilentPoll = useCallback(async () => {
    if (!enabled || !marketId || inFlightRef.current) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;

    inFlightRef.current = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 9_000);

    try {
      const [detailRes, boardRes] = await Promise.all([
        fetch(
          `/api/markets/${encodeURIComponent(marketId)}?token=${encodeURIComponent(token)}&tf=${encodeURIComponent(timeframe)}`,
          { signal: controller.signal, cache: "no-store" },
        ),
        fetch(`/api/board?token=${encodeURIComponent(token)}`, {
          signal: controller.signal,
          cache: "no-store",
        }),
      ]);

      const checkedTs = Date.now();
      if (detailRes.ok) {
        const freshDetail = (await detailRes.json()) as MarketDetailResponse;
        if (freshDetail?.market?.id === marketId) {
          onDetailRef.current(freshDetail);
        }
      }
      if (boardRes.ok) {
        const freshBoard = (await boardRes.json()) as ConsensusBoardPollPayload;
        if (Array.isArray(freshBoard?.markets)) {
          onBoardRef.current(freshBoard);
        }
      }
      setLastCheckedAt(checkedTs);
    } catch {
      // Silent background poll — preserve existing UI state without interrupting user
    } finally {
      window.clearTimeout(timeoutId);
      inFlightRef.current = false;
    }
  }, [enabled, marketId, timeframe, token]);

  useEffect(() => {
    if (!enabled || !marketId) return;

    const timer = window.setInterval(() => {
      void runSilentPoll();
    }, intervalMs);

    const handleVisibilityOrOnline = () => {
      if (
        (typeof document === "undefined" || document.visibilityState === "visible") &&
        (typeof navigator === "undefined" || navigator.onLine)
      ) {
        void runSilentPoll();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityOrOnline);
    window.addEventListener("online", handleVisibilityOrOnline);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityOrOnline);
      window.removeEventListener("online", handleVisibilityOrOnline);
    };
  }, [enabled, marketId, intervalMs, runSilentPoll]);

  const markCsvDownloaded = useCallback(
    (payload: {
      marketId: string;
      timeframe: ChartTimeframe;
      totalRawVotes: number;
      points: ChartPoint[];
    }) => {
      recordCsvDownloadSnapshot(payload);
      setDownloadVersion((v) => v + 1);
    },
    [],
  );

  // Recompute CSV availability status whenever detail, timeframe, poll tick, or download version changes
  const csvUpdateStatus: CsvUpdateStatus = (() => {
    void downloadVersion;
    if (!currentDetail || currentDetail.market.id !== marketId || currentDetail.market.blackoutMasked) {
      return {
        hasDownloaded: false,
        updateAvailable: false,
        maxShiftPts: 0,
        voteDelta: 0,
        newPointsCount: 0,
        lastCheckedAt,
        lastDownloadedAt: null,
        summary: "",
      };
    }
    return evaluateCsvUpdateStatus({
      marketId,
      timeframe,
      totalRawVotes: currentDetail.market.totalRawVotes,
      points: currentDetail.chart,
      lastCheckedAt,
    });
  })();

  return {
    csvUpdateStatus,
    lastCheckedAt,
    markCsvDownloaded,
    triggerSilentCheck: runSilentPoll,
  };
}
