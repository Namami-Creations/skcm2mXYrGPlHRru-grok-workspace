import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpCircle,
  Award,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  EyeOff,
  Flame,
  Globe,
  HelpCircle,
  Lock,
  MessageSquare,
  Moon,
  Newspaper,
  PlusCircle,
  Scale,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
  Trophy,
  UserCircle2,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import { Helmet } from "@dr.pogodin/react-helmet";
import { AskIndiaPanel } from "@/components/AskIndiaPanel";
import { ConsensusChart } from "@/components/ConsensusChart";
import { LiveArenaClash } from "@/components/LiveArenaClash";
import {
  ConsensusChartSkeleton,
  HeroArenaSkeleton,
  MarketDirectorySkeleton,
} from "@/components/LoadingSkeletons";
import {
  CityGeoPage,
  DebateRankPage,
  JanChaupalPage,
  ProDeskPage,
} from "@/components/DedicatedPages";
import { APPLE_EASE, PageTransition } from "@/components/PageTransition";
import { NewsWirePanel } from "@/components/NewsWirePanel";
import { BattlegroundModal } from "@/components/BattlegroundModal";
import { VerifyModal } from "@/components/VerifyModal";
import { TrustMethodologyModal } from "@/components/TrustMethodologyModal";
import { JournalistEmbedView } from "@/components/JournalistEmbedView";
import { PortfolioDrawer } from "@/components/PortfolioDrawer";
import { ProposeMarketModal } from "@/components/ProposeMarketModal";
import { ShortcutsModal } from "@/components/ShortcutsModal";
import {
  NeonAccountModal,
  type AccountModalInitialView,
} from "@/components/NeonAccountModal";
import { SiteInfoModal, type SiteInfoPage } from "@/components/SiteInfoModal";
import { SocialPulse } from "@/components/SocialPulse";
import { VelocityAnalyticsPanel } from "@/components/VelocityAnalyticsPanel";
import { WatchlistToastStack } from "@/components/WatchlistToastStack";
import { VoiceMicButton } from "@/components/VoiceMicButton";
import { downloadConsensusHistoryCsv } from "@/lib/csvExport";
import { useConsensusPolling } from "@/lib/consensusPollingService";
import {
  detectForecasterMilestones,
  readStoredLevelUpFlag,
  writeStoredLevelUpFlag,
  type ForecasterMilestoneAlert,
  type ForecasterMilestoneSnapshot,
  type StoredLevelUpFlag,
} from "@/lib/forecasterMilestones";
import {
  buildPageUrl,
  PAGE_ORDER,
  PAGE_ROUTES,
  parsePageFromLocation,
  type AppPageId,
} from "@/lib/routes";
import {
  formatDeadlineCompact,
  MARKET_SORT_OPTIONS,
  sortMarkets,
  type MarketSortMode,
} from "@/lib/marketSort";
import {
  detectWatchlistMilestones,
  type WatchlistMarketSnapshot,
  type WatchlistMilestoneAlert,
} from "@/lib/watchlistNotifications";
import {
  getNeonAuthClient,
  getNeonBearerToken,
  type NeonAuthSessionUser,
} from "@/lib/neonClient";
import { t } from "@/lib/i18n";
import {
  getDeviceIntegritySignal,
  getOrInitToken,
  resetLocalVoterToken,
  setLocalVoterToken,
  solveBallotPow,
} from "@/lib/pow";
import { signBallotWithHardwareKey } from "@/lib/hardwareIntegrity";
import { signBallotWithPasskey } from "@/lib/webauthnClient";
import type {
  CategoryId,
  ChartTimeframe,
  Language,
  LeaderboardEntry,
  MarketDetailResponse,
  MarketSummary,
  Outcome,
  RecentVoteRecord,
  UiMode,
  UserProfile,
} from "@/lib/types";

type ForecastSubView = "analytics" | "news";
type ConnectionState = "connected" | "reconnecting" | "offline";

const BOARD_CACHE_KEY = "oracle_arena_board_cache_v1";
const WATCHLIST_CACHE_KEY = "oracle_arena_watchlist_v1";

const CATEGORIES: Array<{ id: "all" | CategoryId; label: string; labelHi: string }> = [
  { id: "all", label: "All", labelHi: "सभी" },
  { id: "elections", label: "Politics & PM", labelHi: "राजनीति व PM" },
  { id: "states", label: "States CM", labelHi: "राज्य CM" },
  { id: "economy", label: "Economy", labelHi: "अर्थव्यवस्था" },
  { id: "cricket", label: "Cricket", labelHi: "क्रिकेट" },
  { id: "football", label: "Football", labelHi: "फुटबॉल" },
  { id: "shares", label: "Markets", labelHi: "शेयर बाज़ार" },
  { id: "academic", label: "Academic", labelHi: "शिक्षा" },
  { id: "world", label: "World & Wars", labelHi: "विश्व व युद्ध" },
  { id: "sponsored", label: "Ask India", labelHi: "आस्क इंडिया" },
];

function readCachedMarkets(): MarketSummary[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(BOARD_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { markets?: MarketSummary[] };
    return Array.isArray(parsed.markets) ? parsed.markets : [];
  } catch {
    return [];
  }
}

function readCachedWatchlist(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(WATCHLIST_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function formatCountdown(iso: string, nowMs: number): string {
  const diff = new Date(iso).getTime() - nowMs;
  if (!Number.isFinite(diff) || diff <= 0) return "Closed";
  const days = Math.floor(diff / 86_400_000);
  const hrs = Math.floor((diff % 86_400_000) / 3_600_000);
  const mins = Math.floor((diff % 3_600_000) / 60_000);
  if (days > 0) return `${days}d ${hrs}h left`;
  return `${hrs}h ${mins}m left`;
}

export function App() {
  const embedMatch =
    typeof window !== "undefined"
      ? window.location.pathname.match(/^\/embed\/([a-zA-Z0-9_-]+)/)
      : null;
  if (embedMatch?.[1]) {
    return <JournalistEmbedView marketId={embedMatch[1]} />;
  }

  const [token, setToken] = useState(() => getOrInitToken());
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [markets, setMarkets] = useState<MarketSummary[]>(() => readCachedMarkets());
  const [isBoardLoading, setIsBoardLoading] = useState<boolean>(
    () => readCachedMarkets().length === 0,
  );
  const [user, setUser] = useState<UserProfile | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("poll") || "pm-india-2029";
    }
    return "pm-india-2029";
  });
  const [timeframe, setTimeframe] = useState<ChartTimeframe>("24H");
  const [detail, setDetail] = useState<MarketDetailResponse | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState<boolean>(true);

  const location = useLocation();
  const navigate = useNavigate();

  const activePage: AppPageId = useMemo(
    () => parsePageFromLocation(location.pathname, location.search),
    [location.pathname, location.search],
  );

  // Track navigation direction across PAGE_ORDER for directional Apple-style slide transitions
  const prevPageIndexRef = useRef<number>(PAGE_ORDER.indexOf(activePage));
  const pageDirectionRef = useRef<number>(1);
  const currentPageIndex = PAGE_ORDER.indexOf(activePage);
  if (currentPageIndex !== prevPageIndexRef.current) {
    pageDirectionRef.current = currentPageIndex >= prevPageIndexRef.current ? 1 : -1;
    prevPageIndexRef.current = currentPageIndex;
  }
  const pageDirection = pageDirectionRef.current;

  const [forecastSubView, setForecastSubView] = useState<ForecastSubView>("analytics");
  const [mode, setMode] = useState<UiMode>(() =>
    activePage === "pro-desk" ? "terminal" : "arena",
  );
  const [lang, setLang] = useState<Language>(() => {
    if (typeof window !== "undefined" && localStorage.getItem("oracle_arena_lang") === "hi") {
      return "hi";
    }
    return "en";
  });
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [category, setCategory] = useState<"all" | CategoryId>("all");
  const [directoryTab, setDirectoryTab] = useState<"all" | "watchlist" | "ask-india">("all");
  const [askIndiaCount, setAskIndiaCount] = useState<number>(6);
  const [marketSort, setMarketSort] = useState<MarketSortMode>("trending");
  const [recentTickCounts, setRecentTickCounts] = useState<Map<string, number>>(() => new Map());
  const [watchlistIds, setWatchlistIds] = useState<string[]>(() => readCachedWatchlist());
  const [search, setSearch] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [connectionState, setConnectionState] = useState<ConnectionState>(() =>
    typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "connected",
  );

  const [castingOutcomeId, setCastingOutcomeId] = useState<string | null>(null);
  const [castMessage, setCastMessage] = useState<string | null>(null);
  const [recentSurgeId, setRecentSurgeId] = useState<string | null>(null);

  const [showMobilePicker, setShowMobilePicker] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [showTrustModal, setShowTrustModal] = useState(false);
  const [showPortfolio, setShowPortfolio] = useState(false);
  const [showProposeModal, setShowProposeModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [accountModalView, setAccountModalView] = useState<AccountModalInitialView>("signin");
  const [siteInfoPage, setSiteInfoPage] = useState<SiteInfoPage | null>(null);
  const [neonUser, setNeonUser] = useState<NeonAuthSessionUser | null>(null);

  const openAccountModal = useCallback((view: AccountModalInitialView) => {
    setAccountModalView(view);
    setShowAccountModal(true);
  }, []);

  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);
  const detailRefreshTimerRef = useRef<number | null>(null);
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const [sseLogs, setSseLogs] = useState<string[]>([]);
  const [wallTick, setWallTick] = useState(0);
  const [groupTick, setGroupTick] = useState(0);
  const [socialPulseTick, setSocialPulseTick] = useState(0);
  const [watchlistAlerts, setWatchlistAlerts] = useState<WatchlistMilestoneAlert[]>([]);
  const [forecasterAlerts, setForecasterAlerts] = useState<ForecasterMilestoneAlert[]>([]);
  const [levelUpFlag, setLevelUpFlag] = useState<StoredLevelUpFlag | null>(() =>
    readStoredLevelUpFlag(getOrInitToken()),
  );

  const marketSnapshotsRef = useRef<Map<string, WatchlistMarketSnapshot>>(new Map());
  const seenMilestonesRef = useRef<Set<string>>(new Set());
  const seenForecasterKeysRef = useRef<Set<string>>(new Set());
  const forecasterSnapRef = useRef<ForecasterMilestoneSnapshot | null>(null);
  const watchlistSetRef = useRef<Set<string>>(new Set(watchlistIds));

  const copy = t(lang);

  const navigateToPage = useCallback(
    (page: AppPageId, overridePollId?: string) => {
      const targetPoll = overridePollId ?? selectedId;
      if (overridePollId && overridePollId !== selectedId) {
        setSelectedId(overridePollId);
      }
      const nextUrl = buildPageUrl(page, targetPoll);
      if (location.pathname + location.search !== nextUrl) {
        navigate(nextUrl);
      }
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [selectedId, location.pathname, location.search, navigate],
  );

  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  // Sync mode, legacy /?group= deep links, and ?poll= query state when router location changes
  useEffect(() => {
    setMode(activePage === "pro-desk" ? "terminal" : "arena");
    const params = new URLSearchParams(location.search);
    if (location.pathname === "/" && params.get("group")) {
      navigate(`/chaupal${location.search}`, { replace: true });
      return;
    }
    const pollFromUrl = params.get("poll");
    if (pollFromUrl && pollFromUrl !== selectedIdRef.current) {
      setSelectedId(pollFromUrl);
    }
  }, [activePage, location.pathname, location.search, navigate]);

  useEffect(() => {
    watchlistSetRef.current = new Set(watchlistIds);
  }, [watchlistIds]);

  useEffect(() => {
    setLevelUpFlag(readStoredLevelUpFlag(token));
    forecasterSnapRef.current = null;
    seenForecasterKeysRef.current.clear();
  }, [token]);

  const userVoteCount = useMemo(() => {
    const votedMarkets = markets.filter((m) => m.myOutcomeId !== null).length;
    return Math.max(votedMarkets, user?.powSolved ?? 0);
  }, [markets, user?.powSolved]);

  useEffect(() => {
    if (!user) return;
    const { nextSnapshot, alerts, leveledUp, progress } = detectForecasterMilestones({
      prev: forecasterSnapRef.current,
      nextVoteCount: userVoteCount,
      nextRep: user.rep,
      seenKeys: seenForecasterKeysRef.current,
    });
    forecasterSnapRef.current = nextSnapshot;

    if (alerts.length > 0) {
      setForecasterAlerts((prev) => [...alerts, ...prev].slice(0, 4));
    }
    if (leveledUp) {
      const nextFlag: StoredLevelUpFlag = {
        level: progress.level,
        title: progress.title,
        reason: alerts[0]?.message || `Reached Level ${progress.level} (${progress.title})`,
        achievedAt: Date.now(),
        acknowledged: false,
      };
      writeStoredLevelUpFlag(tokenRef.current, nextFlag);
      setLevelUpFlag(nextFlag);
    }
  }, [user, userVoteCount]);

  const acknowledgeLevelUp = useCallback(() => {
    setLevelUpFlag((prev) => {
      if (!prev || prev.acknowledged) return prev;
      const updated: StoredLevelUpFlag = { ...prev, acknowledged: true };
      writeStoredLevelUpFlag(tokenRef.current, updated);
      return updated;
    });
  }, []);

  const evaluateWatchlistUpdates = useCallback((nextMarkets: MarketSummary[]) => {
    if (nextMarkets.length === 0) return;
    const triggered = detectWatchlistMilestones({
      prevSnapshots: marketSnapshotsRef.current,
      nextMarkets,
      watchlistIds: watchlistSetRef.current,
      seenMilestoneKeys: seenMilestonesRef.current,
    });
    if (triggered.length > 0) {
      setWatchlistAlerts((prev) => [...triggered, ...prev].slice(0, 6));
    }
  }, []);

  const dismissWatchlistAlert = useCallback((alertId: string) => {
    setWatchlistAlerts((prev) => prev.filter((a) => a.id !== alertId));
  }, []);

  const dismissForecasterAlert = useCallback((alertId: string) => {
    setForecasterAlerts((prev) => prev.filter((a) => a.id !== alertId));
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("oracle_arena_lang", lang);
  }, [lang]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onOnline = () => setConnectionState("connected");
    const onOffline = () => setConnectionState("offline");
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const loadBoard = useCallback(async (overrideToken?: string) => {
    const activeToken = overrideToken ?? tokenRef.current;
    try {
      const res = await fetch(`/api/board?token=${encodeURIComponent(activeToken)}`);
      if (!res.ok) return;
      const data = await res.json();
      const nextMarkets: MarketSummary[] = data.markets ?? [];
      if (Array.isArray(data.watchlist)) {
        const nextWatchlist = data.watchlist.filter((id: unknown): id is string => typeof id === "string");
        watchlistSetRef.current = new Set(nextWatchlist);
        setWatchlistIds(nextWatchlist);
        try {
          window.localStorage.setItem(WATCHLIST_CACHE_KEY, JSON.stringify(nextWatchlist));
        } catch {
          // Storage quota ignored
        }
      }
      evaluateWatchlistUpdates(nextMarkets);
      setMarkets(nextMarkets);
      if (data.user) setUser(data.user);
      setLeaderboard(data.leaderboard ?? []);
      try {
        window.sessionStorage.setItem(BOARD_CACHE_KEY, JSON.stringify({ markets: nextMarkets }));
      } catch {
        // Storage quota ignored
      }
    } catch {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setConnectionState("offline");
      }
    } finally {
      setIsBoardLoading(false);
    }
  }, [evaluateWatchlistUpdates]);

  const toggleWatchlist = useCallback(async (marketId: string) => {
    setWatchlistIds((prev) => {
      const exists = prev.includes(marketId);
      const next = exists ? prev.filter((id) => id !== marketId) : [marketId, ...prev];
      try {
        window.localStorage.setItem(WATCHLIST_CACHE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota
      }
      return next;
    });

    try {
      const res = await fetch("/api/watchlist/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: tokenRef.current, marketId }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; marketIds?: string[] };
      if (data.ok && Array.isArray(data.marketIds)) {
        setWatchlistIds(data.marketIds);
        try {
          window.localStorage.setItem(WATCHLIST_CACHE_KEY, JSON.stringify(data.marketIds));
        } catch {
          // Ignore storage quota
        }
      }
    } catch {
      // Optimistic local state retained when offline
    }
  }, []);

  const loadDetail = useCallback(
    async (id: string, tf: ChartTimeframe, overrideToken?: string, showSkeleton = false) => {
      const activeToken = overrideToken ?? tokenRef.current;
      if (showSkeleton) setIsDetailLoading(true);
      try {
        const res = await fetch(
          `/api/markets/${encodeURIComponent(id)}?token=${encodeURIComponent(activeToken)}&tf=${encodeURIComponent(tf)}`,
        );
        if (!res.ok) return;
        const data = (await res.json()) as MarketDetailResponse;
        setDetail(data);
      } catch {
        // Retain last good snapshot while offline
      } finally {
        setIsDetailLoading(false);
      }
    },
    [],
  );

  // Sync Neon Auth identity <-> persistent forecaster profile (cross-device + 1.0x Verified Account weight)
  const syncNeonAccountLink = useCallback(async () => {
    try {
      const jwt = await getNeonBearerToken();
      if (!jwt) return;
      const res = await fetch("/api/account/link", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({ token: tokenRef.current }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        voterToken?: string;
        user?: UserProfile;
      };
      if (data.ok && data.voterToken) {
        if (data.voterToken !== tokenRef.current) {
          setLocalVoterToken(data.voterToken);
          setToken(data.voterToken);
        }
        if (data.user) setUser(data.user);
        await loadBoard(data.voterToken);
      }
    } catch {
      // Non-blocking sync retry on next navigation
    }
  }, [loadBoard]);

  useEffect(() => {
    void loadBoard(token);
  }, [token, loadBoard]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const client = await getNeonAuthClient();
      if (!client) return;
      try {
        const res = await client.getSession();
        const u = res.data?.user;
        if (active && u) {
          setNeonUser({ id: u.id, email: u.email, name: u.name });
          void syncNeonAccountLink();
        }
      } catch {
        // No active Neon Auth session
      }
    })();
    return () => {
      active = false;
    };
  }, [syncNeonAccountLink]);

  // Keep ?poll= query param synced when user picks a different poll
  useEffect(() => {
    if (!selectedId) return;
    const canonicalPath = PAGE_ROUTES[activePage];
    const params = new URLSearchParams(window.location.search);
    if (location.pathname !== canonicalPath || params.get("poll") !== selectedId) {
      params.set("poll", selectedId);
      navigate(`${canonicalPath}?${params.toString()}`, { replace: true });
    }
  }, [selectedId, activePage, location.pathname, navigate]);

  // Fetch poll detail whenever selectedId, timeframe, or user token changes
  useEffect(() => {
    if (!selectedId) return;
    const switchingMarket = detail !== null && detail.market.id !== selectedId;
    void loadDetail(selectedId, timeframe, token, !detail || switchingMarket);
  }, [selectedId, timeframe, token, loadDetail]);

  // Zero-storm Real-Time SSE subscription:
  // Applies coalesced server snapshots directly in memory (0ms) and debounces chart/city refreshes.
  useEffect(() => {
    const es = new EventSource("/api/stream");

    es.onopen = () => {
      setConnectionState("connected");
    };

    es.onerror = () => {
      setConnectionState(typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "reconnecting");
    };

    es.addEventListener("tick", (evt) => {
      const msg = (evt as MessageEvent).data;
      try {
        const parsed = JSON.parse(msg) as {
          marketId: string;
          outcomeId?: string;
          handle?: string;
          city?: string;
          state?: string;
          tier?: "guest" | "verified";
          confidencePct?: number;
          revised?: boolean;
          at?: number;
          snapshot?: {
            outcomes: Outcome[];
            totalRawVotes: number;
            totalWeightedVotes: number;
            verifiedPct: number;
            sybilsBlocked: number;
          } | null;
        };

        if (parsed.marketId) {
          setRecentTickCounts((prev) => {
            const next = new Map(prev);
            next.set(parsed.marketId, (next.get(parsed.marketId) ?? 0) + 1);
            return next;
          });
        }

        if (parsed.marketId === selectedId && parsed.outcomeId) {
          setRecentSurgeId(parsed.outcomeId);
          window.setTimeout(() => setRecentSurgeId(null), 1200);
        }
        setSseLogs((prev) => [`[TICK] ${msg}`, ...prev].slice(0, 40));

        // 1. Patch markets & active detail directly in-memory without firing a refetch storm
        if (parsed.snapshot) {
          const snap = parsed.snapshot;
          setMarkets((prev) => {
            const nextList = prev.map((m) =>
              m.id === parsed.marketId
                ? {
                    ...m,
                    outcomes: snap.outcomes,
                    totalRawVotes: snap.totalRawVotes,
                    totalWeightedVotes: snap.totalWeightedVotes,
                    verifiedPct: snap.verifiedPct,
                    sybilsBlocked: snap.sybilsBlocked,
                  }
                : m,
            );
            evaluateWatchlistUpdates(nextList);
            return nextList;
          });
          if (parsed.marketId === selectedId) {
            const liveVote: RecentVoteRecord | null = parsed.outcomeId
              ? {
                  id: `live-${parsed.at ?? Date.now()}-${parsed.outcomeId}-${parsed.handle ?? "voter"}`,
                  handle: parsed.handle || "Civic Voter",
                  city: parsed.city || "India",
                  state: parsed.state || "India",
                  tier: parsed.tier === "verified" ? "verified" : "guest",
                  outcomeId: parsed.outcomeId,
                  confidencePct:
                    typeof parsed.confidencePct === "number" ? parsed.confidencePct : 75,
                  createdAt: parsed.at || Date.now(),
                  revised: Boolean(parsed.revised),
                }
              : null;

            setDetail((prev) => {
              if (!prev || prev.market.id !== parsed.marketId) return prev;
              const nextRecentVotes =
                liveVote && !prev.market.blackoutMasked
                  ? [
                      liveVote,
                      ...(prev.recentVotes ?? []).filter((v) => v.id !== liveVote.id),
                    ].slice(0, 18)
                  : prev.recentVotes ?? [];
              return {
                ...prev,
                market: {
                  ...prev.market,
                  outcomes: snap.outcomes,
                  totalRawVotes: snap.totalRawVotes,
                  totalWeightedVotes: snap.totalWeightedVotes,
                  verifiedPct: snap.verifiedPct,
                  sybilsBlocked: snap.sybilsBlocked,
                },
                recentVotes: nextRecentVotes,
              };
            });
          }
        }

        // 2. Debounce secondary chart/city/velocity detail refresh (max 1 request per 3.5s)
        if (parsed.marketId === selectedId && detailRefreshTimerRef.current === null) {
          detailRefreshTimerRef.current = window.setTimeout(() => {
            detailRefreshTimerRef.current = null;
            void loadDetail(selectedId, timeframe);
          }, 3500);
        }
      } catch {
        // Ignore malformed frame
      }
    });

    es.addEventListener("reaction", (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent).data);
        setSseLogs((prev) => [`[REACTION] ${(evt as MessageEvent).data}`, ...prev].slice(0, 40));
        if (parsed.marketId === selectedId) {
          setDetail((prev) => (prev ? { ...prev, recentReactions: parsed.reactions } : prev));
        }
      } catch {
        // Ignore malformed frame
      }
    });

    es.addEventListener("market_created", (evt) => {
      setSseLogs((prev) => [`[MARKET] ${(evt as MessageEvent).data}`, ...prev].slice(0, 40));
      void loadBoard();
    });

    es.addEventListener("settled", (evt) => {
      setSseLogs((prev) => [`[SETTLED] ${(evt as MessageEvent).data}`, ...prev].slice(0, 40));
      void loadBoard();
      void loadDetail(selectedId, timeframe);
    });

    es.addEventListener("blackout", (evt) => {
      setSseLogs((prev) => [`[SEC126] ${(evt as MessageEvent).data}`, ...prev].slice(0, 40));
      void loadBoard();
      void loadDetail(selectedId, timeframe);
    });

    es.addEventListener("proposal", (evt) => {
      setSseLogs((prev) => [`[PROPOSAL] ${(evt as MessageEvent).data}`, ...prev].slice(0, 40));
    });

    es.addEventListener("debate", () => {
      void loadDetail(selectedId, timeframe);
      setSocialPulseTick((v) => v + 1);
    });

    es.addEventListener("wall_post", () => {
      setWallTick((v) => v + 1);
      setSocialPulseTick((v) => v + 1);
    });

    es.addEventListener("group_created", () => {
      setGroupTick((v) => v + 1);
    });

    es.addEventListener("group_msg", () => {
      setGroupTick((v) => v + 1);
    });

    return () => {
      es.close();
      if (detailRefreshTimerRef.current !== null) {
        window.clearTimeout(detailRefreshTimerRef.current);
        detailRefreshTimerRef.current = null;
      }
    };
  }, [selectedId, timeframe, loadBoard, loadDetail, evaluateWatchlistUpdates]);

  // Background Consensus Polling Service:
  // Silently polls active consensus trajectory & board every 15s (pausing when hidden/offline)
  // to refresh CSV export availability and check bookmarked markets for milestones.
  const { csvUpdateStatus, markCsvDownloaded } = useConsensusPolling({
    marketId: selectedId,
    timeframe,
    token,
    currentDetail: detail,
    intervalMs: 15_000,
    enabled: Boolean(selectedId),
    onSilentDetailUpdate: (freshDetail) => {
      setDetail((prev) => {
        if (prev && prev.market.id !== freshDetail.market.id) return prev;
        return freshDetail;
      });
    },
    onSilentBoardUpdate: (freshBoard) => {
      if (Array.isArray(freshBoard.watchlist)) {
        const nextWatchlist = freshBoard.watchlist.filter(
          (id: unknown): id is string => typeof id === "string",
        );
        watchlistSetRef.current = new Set(nextWatchlist);
        setWatchlistIds(nextWatchlist);
      }
      evaluateWatchlistUpdates(freshBoard.markets);
      setMarkets(freshBoard.markets);
      if (freshBoard.user) setUser(freshBoard.user);
      if (Array.isArray(freshBoard.leaderboard)) setLeaderboard(freshBoard.leaderboard);
    },
  });

  const watchlistSet = useMemo(() => new Set(watchlistIds), [watchlistIds]);
  const watchedMarketsCount = useMemo(
    () => markets.filter((m) => watchlistSet.has(m.id)).length,
    [markets, watchlistSet],
  );

  const filteredMarkets = useMemo(() => {
    const hasQuery = search.trim().length > 0;
    const filtered = markets.filter((m) => {
      if (directoryTab === "watchlist" && !watchlistSet.has(m.id)) return false;
      if (category === "states") {
        // Show all 31 Indian State & UT CM polls (including UP Election 2027)
        if (m.category !== "states" && m.id !== "up-election-2027") return false;
      } else if (category !== "all") {
        if (m.category !== category) return false;
      } else if (!hasQuery && directoryTab === "all") {
        // Keep the default "All" directory scannable by showing national/domain flagship polls;
        // all 31 state CM polls are dedicated under the "States CM" tab and search!
        if (m.category === "states") return false;
      }
      if (hasQuery) {
        const q = search.trim().toLowerCase();
        return (
          m.question.toLowerCase().includes(q) ||
          (m.questionHi?.toLowerCase().includes(q) ?? false) ||
          m.blurb.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          m.outcomes.some(
            (o) =>
              o.label.toLowerCase().includes(q) ||
              (o.party?.toLowerCase().includes(q) ?? false),
          )
        );
      }
      return true;
    });
    return sortMarkets(filtered, marketSort, { nowMs, recentTickCounts });
  }, [markets, directoryTab, watchlistSet, category, search, marketSort, nowMs, recentTickCounts]);

  const activeMarket =
    detail?.market ?? markets.find((m) => m.id === selectedId) ?? markets[0] ?? null;

  async function handleCast(outcomeId: string, confidencePct: number) {
    if (!activeMarket || castingOutcomeId) return;
    setCastingOutcomeId(outcomeId);
    setCastMessage(null);
    try {
      // 1. Fetch short-lived signed adaptive server challenge + non-PII device integrity digest
      const [chRes, deviceFingerprint] = await Promise.all([
        fetch("/api/pow/challenge"),
        getDeviceIntegritySignal(),
      ]);
      const chData = chRes.ok
        ? ((await chRes.json()) as {
            ok?: boolean;
            challenge?: string;
            expiresAt?: number;
            sig?: string;
            difficultyBits?: number;
          })
        : null;

      const difficultyBits = chData?.difficultyBits ?? 12;
      const [pow, hardwareProof] = await Promise.all([
        solveBallotPow(
          activeMarket.id,
          outcomeId,
          token,
          chData?.challenge,
          difficultyBits,
        ),
        signBallotWithHardwareKey({
          marketId: activeMarket.id,
          outcomeId,
          token,
          challenge: chData?.challenge,
          deviceFingerprint,
        }),
      ]);

      // If the voter enabled optional WebAuthn Passkey verification, cryptographically bind this ballot
      const passkeyAssertion = user?.webauthnVerified
        ? await signBallotWithPasskey({
            token,
            marketId: activeMarket.id,
            outcomeId,
          })
        : null;

      const res = await fetch("/api/cast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          marketId: activeMarket.id,
          outcomeId,
          token,
          confidencePct,
          city: user?.city || "Lucknow",
          nonce: pow.nonce,
          challenge: chData?.challenge,
          challengeExpiresAt: chData?.expiresAt,
          challengeSig: chData?.sig,
          difficultyBits,
          deviceFingerprint,
          hardwareProof: hardwareProof ?? undefined,
          passkeyAssertion: passkeyAssertion ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setCastMessage(data.reason || "Could not record forecast.");
        return;
      }
      if (data.user) setUser(data.user);
      const appliedWeight = data.weightApplied ?? (user?.tier === "verified" ? 1.0 : 0.25);
      const integrityNote = typeof data.integrityNote === "string" && data.integrityNote ? ` ${data.integrityNote}` : "";
      setCastMessage(
        data.revised
          ? lang === "hi"
            ? `अनुमान अपडेट हुआ (${confidencePct}% विश्वास · सत्यापित).${integrityNote}`
            : `Forecast revised (${confidencePct}% certainty · verified).${integrityNote}`
          : lang === "hi"
            ? `अनुमान दर्ज हुआ (${appliedWeight}x मानव वेट · ${confidencePct}% विश्वास).${integrityNote}`
            : `Forecast recorded (${appliedWeight}x human weight · ${confidencePct}% certainty).${integrityNote}`,
      );
      await Promise.all([loadBoard(), loadDetail(activeMarket.id, timeframe)]);
    } catch {
      setCastMessage(
        lang === "hi"
          ? "नेटवर्क त्रुटि — कृपया पुनः प्रयास करें।"
          : "Network error — please try again.",
      );
    } finally {
      setCastingOutcomeId(null);
    }
  }

  async function handleReact(emoji: string) {
    if (!activeMarket) return;
    const res = await fetch("/api/react", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ marketId: activeMarket.id, emoji }),
    });
    if (res.ok) {
      const data = await res.json();
      setDetail((prev) => (prev ? { ...prev, recentReactions: data.reactions } : prev));
    }
  }

  const handleExportConsensusCsv = useCallback(() => {
    if (!activeMarket || activeMarket.blackoutMasked || !detail?.chart?.length) return;
    const filename = downloadConsensusHistoryCsv({
      marketId: activeMarket.id,
      question: activeMarket.question,
      timeframe,
      outcomes: activeMarket.outcomes,
      points: detail.chart,
    });
    markCsvDownloaded({
      marketId: activeMarket.id,
      timeframe,
      totalRawVotes: activeMarket.totalRawVotes,
      points: detail.chart,
    });
    setCastMessage(`Exported ${detail.chart.length} historical consensus points to ${filename}.`);
  }, [activeMarket, detail, timeframe, markCsvDownloaded]);

  // Global Keyboard Shortcuts (1–5 Pages, Esc Modals, J/K Markets, / Search, E Export CSV, T Pro Desk, ? Help)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const isTyping =
        target !== null &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (showMobilePicker) {
          e.preventDefault();
          setShowMobilePicker(false);
          return;
        }
        if (showShortcutsModal) {
          e.preventDefault();
          setShowShortcutsModal(false);
          return;
        }
        if (showShareModal) {
          e.preventDefault();
          setShowShareModal(false);
          return;
        }
        if (showVerifyModal) {
          e.preventDefault();
          setShowVerifyModal(false);
          return;
        }
        if (showTrustModal) {
          e.preventDefault();
          setShowTrustModal(false);
          return;
        }
        if (showPortfolio) {
          e.preventDefault();
          setShowPortfolio(false);
          return;
        }
        if (showProposeModal) {
          e.preventDefault();
          setShowProposeModal(false);
          return;
        }
        if (showAccountModal) {
          e.preventDefault();
          setShowAccountModal(false);
          return;
        }
        if (siteInfoPage) {
          e.preventDefault();
          setSiteInfoPage(null);
          return;
        }
        if (isTyping && target) {
          target.blur();
        }
        return;
      }

      if (isTyping) return;

      if (e.key === "?") {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
        return;
      }

      const anyModalOpen =
        showMobilePicker ||
        showShareModal ||
        showVerifyModal ||
        showTrustModal ||
        showPortfolio ||
        showProposeModal ||
        showShortcutsModal ||
        showAccountModal ||
        Boolean(siteInfoPage);
      if (anyModalOpen) return;

      if (e.key >= "1" && e.key <= "5") {
        const nextPage = PAGE_ORDER[Number(e.key) - 1];
        if (nextPage) {
          e.preventDefault();
          navigateToPage(nextPage);
        }
        return;
      }

      if (e.key === "/") {
        e.preventDefault();
        if (desktopSearchRef.current && desktopSearchRef.current.offsetParent !== null) {
          desktopSearchRef.current.focus();
          desktopSearchRef.current.select();
        } else {
          setShowMobilePicker(true);
          window.setTimeout(() => mobileSearchRef.current?.focus(), 80);
        }
        return;
      }

      if (
        (e.key === "j" || e.key === "J" || e.key === "k" || e.key === "K") &&
        filteredMarkets.length > 1
      ) {
        e.preventDefault();
        const curIdx = filteredMarkets.findIndex((m) => m.id === activeMarket?.id);
        const delta = e.key === "j" || e.key === "J" ? 1 : -1;
        const nextIdx =
          curIdx < 0 ? 0 : (curIdx + delta + filteredMarkets.length) % filteredMarkets.length;
        setSelectedId(filteredMarkets[nextIdx].id);
        setCastMessage(null);
        return;
      }

      if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        navigateToPage(activePage === "pro-desk" ? "forecast" : "pro-desk");
        return;
      }

      if (e.key === "e" || e.key === "E") {
        e.preventDefault();
        handleExportConsensusCsv();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    showMobilePicker,
    showShortcutsModal,
    showShareModal,
    showVerifyModal,
    showTrustModal,
    showPortfolio,
    showProposeModal,
    showAccountModal,
    siteInfoPage,
    filteredMarkets,
    activeMarket,
    activePage,
    navigateToPage,
    handleExportConsensusCsv,
  ]);

  const questionOf = (m: MarketSummary) =>
    lang === "hi" && m.questionHi ? m.questionHi : m.question;
  const blurbOf = (m: MarketSummary) => (lang === "hi" && m.blurbHi ? m.blurbHi : m.blurb);

  const seoMeta = useMemo(() => {
    const origin =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "https://oraclearena.in";

    if (activePage !== "forecast") {
      const pageTitles: Record<Exclude<AppPageId, "forecast">, { title: string; desc: string }> = {
        chaupal: {
          title: "Jan Chaupal — Verified Civic Town Square | Oracle Arena",
          desc: "Anonymous human-verified ground reports, sentiment discussions, and 24-hour civic burn rooms on Oracle Arena.",
        },
        geo: {
          title: "City & Geo Intelligence — Regional Sentiment Map | Oracle Arena",
          desc: "Explore city-by-city poll divergence, UP constituency radar, and census-balanced MRP demographic splits.",
        },
        debate: {
          title: "Debate & Forecaster Leaderboard | Oracle Arena",
          desc: "Read accuracy-badged prediction rationales and track India's Top Forecaster & Early Bird Brier leaderboard.",
        },
        "pro-desk": {
          title: "Pro Desk — Research Exports, Compliance & Settlement | Oracle Arena",
          desc: "Export historical consensus CSV/JSON datasets, monitor live SSE telemetry, and manage governance & settlements.",
        },
      };
      const meta = pageTitles[activePage];
      const pageUrl = `${origin}${buildPageUrl(activePage, activeMarket?.id)}`;
      return {
        title: meta.title,
        description: meta.desc,
        url: pageUrl,
        image: undefined as string | undefined,
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: meta.title,
          description: meta.desc,
          url: pageUrl,
        },
      };
    }

    if (!activeMarket) {
      const defaultTitle =
        lang === "hi"
          ? "Oracle Arena — भारत के लाइव जनमत सर्वेक्षण और पूर्वानुमान"
          : "Oracle Arena — India's Live Verified Civic Polls & Consensus";
      const defaultDesc =
        lang === "hi"
          ? "चुनाव, क्रिकेट, अर्थव्यवस्था और नीति पर भारत का रियल-टाइम जनमत सर्वेक्षण। देखें कितने लोगों ने वोट दिया और कौन आगे है।"
          : "Track live verified Indian public sentiment across elections, cricket, RBI policy, and markets. See how many people voted, who leads, and real-time voter rolls.";
      return {
        title: defaultTitle,
        description: defaultDesc,
        url: origin,
        image: undefined as string | undefined,
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "Oracle Arena",
          url: origin,
          description: defaultDesc,
        },
      };
    }

    const q = lang === "hi" && activeMarket.questionHi ? activeMarket.questionHi : activeMarket.question;
    const blurb = lang === "hi" && activeMarket.blurbHi ? activeMarket.blurbHi : activeMarket.blurb;
    const sortedOutcomes = [...activeMarket.outcomes].sort((a, b) => b.pct - a.pct);
    const leader = sortedOutcomes[0];
    const totalVoted = activeMarket.totalRawVotes.toLocaleString("en-IN");
    const pollUrl = `${origin}/?poll=${encodeURIComponent(activeMarket.id)}`;
    const image = activeMarket.imageUrl
      ? activeMarket.imageUrl.startsWith("http")
        ? activeMarket.imageUrl
        : `${origin}${activeMarket.imageUrl.startsWith("/") ? "" : "/"}${activeMarket.imageUrl}`
      : undefined;

    const title = activeMarket.blackoutMasked
      ? `${q} — Sec. 126 Quiet Window | Oracle Arena`
      : leader
        ? `${q} — ${leader.label} ${leader.pct.toFixed(1)}% (${totalVoted} voted) | Oracle Arena`
        : `${q} | Oracle Arena`;

    const rawDesc = activeMarket.blackoutMasked
      ? `${blurb} Live civic poll currently in ECI Section 126 quiet window on Oracle Arena.`
      : leader
        ? `${totalVoted} people voted live (${activeMarket.verifiedPct}% verified). Leading: ${leader.label} at ${leader.pct.toFixed(1)}% (${leader.rawVotes.toLocaleString("en-IN")} votes). ${blurb}`
        : blurb;
    const description = rawDesc.length > 160 ? `${rawDesc.slice(0, 157).trimEnd()}...` : rawDesc;

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: q,
      description,
      url: pollUrl,
      inLanguage: lang === "hi" ? "hi-IN" : "en-IN",
      isPartOf: {
        "@type": "WebSite",
        name: "Oracle Arena",
        url: origin,
      },
      mainEntity: {
        "@type": "Question",
        name: q,
        answerCount: activeMarket.outcomes.length,
        upvoteCount: activeMarket.totalRawVotes,
        ...(leader && !activeMarket.blackoutMasked
          ? {
              acceptedAnswer: {
                "@type": "Answer",
                text: `${leader.label} leads with ${leader.pct.toFixed(1)}% (${leader.rawVotes.toLocaleString("en-IN")} votes out of ${totalVoted} total).`,
                upvoteCount: leader.rawVotes,
              },
            }
          : {}),
      },
    };

    return { title, description, url: pollUrl, image, jsonLd };
  }, [activeMarket, activePage, lang]);

  const showDetailSkeleton =
    !activeMarket || !detail || detail.market.id !== activeMarket.id || isDetailLoading;

  return (
    <div className="apple-canvas min-h-dvh overflow-x-hidden bg-bg text-fg">
      <Helmet>
        <html lang={lang === "hi" ? "hi" : "en"} />
        <title>{seoMeta.title}</title>
        <meta name="description" content={seoMeta.description} />
        <link rel="canonical" href={seoMeta.url} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Oracle Arena" />
        <meta property="og:url" content={seoMeta.url} />
        <meta property="og:title" content={seoMeta.title} />
        <meta property="og:description" content={seoMeta.description} />
        {seoMeta.image && <meta property="og:image" content={seoMeta.image} />}
        <meta name="twitter:card" content={seoMeta.image ? "summary_large_image" : "summary"} />
        <meta name="twitter:title" content={seoMeta.title} />
        <meta name="twitter:description" content={seoMeta.description} />
        {seoMeta.image && <meta name="twitter:image" content={seoMeta.image} />}
        <script type="application/ld+json">{JSON.stringify(seoMeta.jsonLd)}</script>
      </Helmet>

      {/* Clean 3-Zone Frosted Glass Sticky Header */}
      <header className="apple-glass sticky top-0 z-30 border-b border-line/80">
        <div className="mx-auto flex h-13 max-w-[1440px] items-center justify-between gap-3 px-3 sm:h-14 sm:px-5">
          {/* Zone 1: Brand Wordmark */}
          <Link
            to={buildPageUrl("forecast", activeMarket?.id)}
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="flex min-w-0 items-center gap-2.5 text-left transition-opacity hover:opacity-90"
          >
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-white shadow-xs">
              <TrendingUp className="size-4" />
            </div>
            <span className="truncate text-sm font-extrabold tracking-tight text-fg sm:text-base">
              {copy.brandName}
            </span>
          </Link>

          {/* Zone 2: React Router Dedicated-Page Navigation with Framer Motion Sliding Underline */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 text-xs font-semibold lg:flex"
          >
            {(
              [
                ["forecast", copy.tabConsensus],
                ["chaupal", copy.tabWall],
                ["geo", copy.tabGeo],
                ["debate", copy.tabDebate],
                ["pro-desk", copy.proTerminal],
              ] as const
            ).map(([pageId, label]) => {
              const active = activePage === pageId;
              return (
                <Link
                  key={pageId}
                  to={buildPageUrl(pageId, activeMarket?.id)}
                  onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                  aria-current={active ? "page" : undefined}
                  className={`relative py-4 whitespace-nowrap transition-colors duration-200 ${
                    active ? "text-primary" : "text-muted hover:text-fg"
                  }`}
                >
                  {label}
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-underline"
                      transition={{ duration: 0.28, ease: APPLE_EASE }}
                      className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-primary"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Compact Utility Cluster */}
          <div className="flex items-center gap-1.5 font-mono text-xs">
            <button
              type="button"
              onClick={() => setShowPortfolio(true)}
              className="flex min-h-9 items-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1.5 font-bold text-primary transition-colors hover:bg-primary hover:text-white"
              title={
                levelUpFlag && !levelUpFlag.acknowledged
                  ? `Level Up! ${levelUpFlag.reason}`
                  : "Forecaster Skill Rating & Brier Track Record"
              }
            >
              <Award className="size-3.5" />
              <span className="tabular-nums">{user?.rep ?? 1000}</span>
              {levelUpFlag && !levelUpFlag.acknowledged && (
                <ArrowUpCircle className="size-3.5 shrink-0" aria-label="Level Up available" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowProposeModal(true)}
              className="hidden min-h-9 items-center gap-1 rounded-md border border-line bg-bg px-2.5 py-1.5 font-semibold text-fg transition-colors hover:border-primary lg:flex"
              title="Propose a new civic poll"
            >
              <PlusCircle className="size-3.5 text-primary" />
              <span>{copy.proposeMarket}</span>
            </button>

            <button
              type="button"
              onClick={() => openAccountModal(neonUser ? "profile" : "signin")}
              className="hidden min-h-9 items-center gap-1.5 rounded-md border border-line bg-bg px-2.5 py-1.5 font-semibold text-fg transition-colors hover:border-primary whitespace-nowrap sm:flex"
              title={neonUser ? `Account Settings (${neonUser.email})` : "Sign in or create account"}
            >
              {user?.tier === "verified" ? (
                <ShieldCheck className="size-3.5 text-primary" />
              ) : (
                <UserCircle2 className="size-3.5 text-primary" />
              )}
              <span>
                {neonUser
                  ? neonUser.name.split(" ")[0]
                  : user?.tier === "verified"
                    ? copy.verified1x
                    : "Sign In"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setLang(lang === "en" ? "hi" : "en")}
              aria-label="Toggle Hindi / English"
              className="flex min-h-9 items-center gap-1 rounded-md border border-line bg-bg px-2.5 py-1.5 font-semibold text-fg hover:border-primary"
            >
              <Globe className="size-3.5 text-primary" />
              <span>{lang === "en" ? "हिं" : "EN"}</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
              aria-label="Toggle dark mode"
              className="flex min-h-9 min-w-9 items-center justify-center rounded-md border border-line bg-bg text-fg hover:border-primary"
            >
              {theme === "light" ? (
                <Moon className="size-3.5 text-primary" />
              ) : (
                <Sun className="size-3.5 text-gold" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSiteInfoPage("help")}
              aria-label="Help, About and Privacy"
              title="Help, About & Privacy"
              className="hidden min-h-9 min-w-9 items-center justify-center rounded-md border border-line bg-bg text-muted hover:border-primary hover:text-primary md:flex"
            >
              <HelpCircle className="size-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Honest Offline / Reconnecting Banner (Shown ONLY when disconnected — zero fake status noise) */}
      {connectionState !== "connected" && (
        <div
          role="status"
          className="border-b border-gold/40 bg-gold/10 px-4 py-1.5 text-center font-mono text-[11px] font-semibold text-gold"
        >
          <span className="inline-flex items-center gap-1.5">
            <WifiOff className="size-3.5" />
            {connectionState === "offline" ? copy.offlineCached : copy.reconnecting}
          </span>
        </div>
      )}

      {/* React Router v7 Dedicated Page Routes with Directional Framer Motion Slide/Fade Transitions */}
      <AnimatePresence mode="wait" initial={false}>
        <Routes location={location} key={activePage}>
          {["/chaupal", "/jan-chaupal", "/wall"].map((routePath) => (
            <Route
              key={routePath}
              path={routePath}
              element={
                <PageTransition routeKey="chaupal" direction={pageDirection}>
                  <main>
                    <JanChaupalPage
                      token={token}
                      activeMarket={activeMarket}
                      markets={markets}
                      detail={detail}
                      wallTick={wallTick}
                      groupTick={groupTick}
                      castingOutcomeId={castingOutcomeId}
                      castMessage={castMessage}
                      recentSurgeId={recentSurgeId}
                      lang={lang}
                      onSelectMarket={(id) => setSelectedId(id)}
                      onCast={handleCast}
                      onBackToForecast={() => navigateToPage("forecast")}
                    />
                  </main>
                </PageTransition>
              }
            />
          ))}

          {["/geo", "/city-geo"].map((routePath) => (
            <Route
              key={routePath}
              path={routePath}
              element={
                <PageTransition routeKey="geo" direction={pageDirection}>
                  <main>
                    <CityGeoPage
                      activeMarket={activeMarket}
                      markets={markets}
                      detail={detail}
                      isLoading={showDetailSkeleton}
                      token={token}
                      lang={lang}
                      onSelectMarket={(id) => setSelectedId(id)}
                      onOpenStatePoll={(pollId) => {
                        navigateToPage("forecast", pollId);
                      }}
                      onBackToForecast={() => navigateToPage("forecast")}
                    />
                  </main>
                </PageTransition>
              }
            />
          ))}

          {["/debate", "/debate-rank", "/leaderboard"].map((routePath) => (
            <Route
              key={routePath}
              path={routePath}
              element={
                <PageTransition routeKey="debate" direction={pageDirection}>
                  <main>
                    <DebateRankPage
                      activeMarket={activeMarket}
                      markets={markets}
                      detail={detail}
                      isLoading={showDetailSkeleton}
                      leaderboard={leaderboard}
                      token={token}
                      user={user}
                      userVoteCount={userVoteCount}
                      levelUpFlag={levelUpFlag}
                      lang={lang}
                      onSelectMarket={(id) => setSelectedId(id)}
                      onPosted={() => {
                        if (activeMarket) void loadDetail(activeMarket.id, timeframe);
                        setSocialPulseTick((v) => v + 1);
                      }}
                      onOpenProfile={() => setShowPortfolio(true)}
                      onBackToForecast={() => navigateToPage("forecast")}
                    />
                  </main>
                </PageTransition>
              }
            />
          ))}

          {["/pro-desk", "/terminal"].map((routePath) => (
            <Route
              key={routePath}
              path={routePath}
              element={
                <PageTransition routeKey="pro-desk" direction={pageDirection}>
                  <main>
                    <ProDeskPage
                      activeMarket={activeMarket}
                      markets={markets}
                      timeframe={timeframe}
                      sseLogs={sseLogs}
                      adminToken={adminToken}
                      csvUpdateStatus={csvUpdateStatus}
                      lang={lang}
                      onSelectMarket={(id) => setSelectedId(id)}
                      onChangeTimeframe={(tf) => setTimeframe(tf)}
                      onExportCsv={handleExportConsensusCsv}
                      onAdminTokenChange={setAdminToken}
                      onOpenShortcuts={() => setShowShortcutsModal(true)}
                      onCampaignCreated={(newId) => {
                        void loadBoard().then(() => {
                          navigateToPage("forecast", newId);
                        });
                      }}
                      onMarketUpdated={() => {
                        void loadBoard();
                        if (activeMarket) void loadDetail(activeMarket.id, timeframe);
                      }}
                      onBackToForecast={() => navigateToPage("forecast")}
                    />
                  </main>
                </PageTransition>
              }
            />
          ))}

          {/* Main Forecast Homepage Workspace */}
          <Route
            path="/"
            element={
              <PageTransition routeKey="forecast" direction={pageDirection}>
                <main className="mx-auto grid max-w-[1440px] gap-4 px-3 py-3 pb-20 sm:px-5 sm:py-4 lg:grid-cols-12 lg:pb-6">
        {/* MOBILE COMPACT POLL SWITCHER (1 slim row so Active Poll & Vote CTA stay above the fold!) */}
        <div className="flex items-center gap-2 lg:hidden">
          <button
            type="button"
            onClick={() => setShowMobilePicker(true)}
            className="flex min-h-11 flex-1 items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-left transition-colors hover:border-primary"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Search className="size-4 shrink-0 text-primary" />
              <span className="truncate text-xs font-bold text-fg">
                {copy.switchPoll} ({filteredMarkets.length})
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1 font-mono text-[10px] font-semibold uppercase text-muted">
              {category === "all" ? (lang === "hi" ? "सभी" : "All") : category}
              <ChevronDown className="size-3.5" />
            </span>
          </button>

          {user?.tier !== "verified" && (
            <button
              type="button"
              onClick={() => setShowVerifyModal(true)}
              className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-accent/50 bg-accent/10 px-3 py-2 font-mono text-[11px] font-bold text-accent"
            >
              <ShieldCheck className="size-4" />
              <span>1.0x</span>
            </button>
          )}
        </div>

        {/* DESKTOP LEFT SIDEBAR: Market Directory */}
        <aside className="hidden space-y-3 lg:col-span-4 lg:block xl:col-span-3">
          <div className="apple-surface rounded-xl border border-line/90 p-3">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="font-bold uppercase tracking-wider text-fg">
                {directoryTab === "ask-india"
                  ? lang === "hi"
                    ? "आस्क इंडिया"
                    : "Ask India"
                  : copy.activeBattles}
              </span>
              <span className="font-semibold text-primary tabular-nums">
                {directoryTab === "ask-india"
                  ? `${askIndiaCount} ${lang === "hi" ? "अनुरोध" : "requests"}`
                  : `${filteredMarkets.length} ${copy.liveCountSuffix}`}
              </span>
            </div>

            {/* Market Directory Mode Tabs: All Polls vs Watchlist vs Ask India */}
            <div
              role="tablist"
              aria-label="Market directory view"
              className="mt-2.5 grid grid-cols-3 gap-1 rounded-md border border-line bg-bg p-0.5 font-mono text-[10px]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={directoryTab === "all"}
                onClick={() => setDirectoryTab("all")}
                className={`flex items-center justify-center gap-1 rounded px-1.5 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                  directoryTab === "all"
                    ? "bg-primary text-white"
                    : "text-muted hover:text-fg"
                }`}
              >
                <span>{lang === "hi" ? "सभी" : "Polls"}</span>
                <span className="text-[9px] opacity-85 tabular-nums">({markets.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={directoryTab === "watchlist"}
                onClick={() => setDirectoryTab("watchlist")}
                className={`flex items-center justify-center gap-1 rounded px-1.5 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                  directoryTab === "watchlist"
                    ? "bg-primary text-white"
                    : "text-muted hover:text-fg"
                }`}
              >
                <Bookmark
                  className={`size-2.5 shrink-0 ${
                    directoryTab === "watchlist" ? "fill-current" : ""
                  }`}
                />
                <span>{lang === "hi" ? "वॉच" : "Watch"}</span>
                <span className="text-[9px] opacity-85 tabular-nums">({watchedMarketsCount})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={directoryTab === "ask-india"}
                onClick={() => setDirectoryTab("ask-india")}
                className={`flex items-center justify-center gap-1 rounded px-1.5 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                  directoryTab === "ask-india"
                    ? "bg-primary text-white"
                    : "text-muted hover:text-fg"
                }`}
              >
                <Sparkles className="size-2.5 shrink-0" />
                <span>{lang === "hi" ? "आस्क" : "Ask India"}</span>
              </button>
            </div>

            {directoryTab !== "ask-india" && (
              <>
                <div className="mt-2 flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted" />
                    <input
                      ref={desktopSearchRef}
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={copy.searchPlaceholder}
                      className="w-full rounded-md border border-line bg-bg py-1.5 pr-2.5 pl-8 font-mono text-xs text-fg outline-none placeholder:text-muted focus:border-primary"
                    />
                  </div>
                  <VoiceMicButton lang={lang} compact onTranscript={(text) => setSearch(text)} />
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1 font-mono text-[10px]">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={`rounded-md border px-2 py-1 font-semibold transition-colors ${
                        category === c.id
                          ? "border-primary bg-primary text-white"
                          : "border-line bg-bg text-muted hover:text-fg"
                      }`}
                    >
                      {lang === "hi" ? c.labelHi : c.label}
                    </button>
                  ))}
                </div>

                {/* Market Directory Sort Controls */}
                <div className="mt-2.5 border-t border-line/80 pt-2.5">
                  <div className="flex items-center justify-between font-mono text-[10px] text-muted">
                    <span className="font-bold tracking-wider uppercase">
                      {lang === "hi" ? "क्रमबद्ध करें" : "Sort Polls"}
                    </span>
                    <span className="text-primary">
                      {
                        MARKET_SORT_OPTIONS.find((opt) => opt.id === marketSort)?.[
                          lang === "hi" ? "labelHi" : "label"
                        ]
                      }
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Sort polls"
                    className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg border border-line bg-bg p-0.5 font-mono text-[10px]"
                  >
                    {MARKET_SORT_OPTIONS.map((opt) => {
                      const active = marketSort === opt.id;
                      const Icon =
                        opt.id === "trending" ? Flame : opt.id === "deadline" ? Clock : Users;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          title={lang === "hi" ? opt.labelHi : opt.label}
                          onClick={() => setMarketSort(opt.id)}
                          className={`inline-flex items-center justify-center gap-1 rounded-md px-1.5 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                            active
                              ? "bg-primary text-white shadow-2xs"
                              : "text-muted hover:text-fg"
                          }`}
                        >
                          <Icon className="size-3 shrink-0" />
                          <span className="truncate">
                            {lang === "hi" ? opt.shortLabelHi : opt.shortLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="space-y-2">
            {directoryTab === "ask-india" ? (
              <AskIndiaPanel token={token} lang={lang} onCountChange={setAskIndiaCount} />
            ) : isBoardLoading && markets.length === 0 ? (
              <MarketDirectorySkeleton count={5} />
            ) : filteredMarkets.length === 0 ? (
              <div className="rounded-lg border border-dashed border-line bg-surface p-4 text-center font-mono text-xs text-muted">
                {directoryTab === "watchlist" ? (
                  <div className="space-y-2">
                    <Bookmark className="mx-auto size-5 text-muted" />
                    <p>
                      {lang === "hi"
                        ? "आपकी वॉचलिस्ट खाली है। किसी भी पोल को सेव करने के लिए 'Watch' दबाएं।"
                        : "Your watchlist is empty. Click Watch on any poll card to track it here."}
                    </p>
                    <button
                      type="button"
                      onClick={() => setDirectoryTab("all")}
                      className="rounded-md border border-primary/50 bg-primary/10 px-3 py-1.5 font-semibold text-primary hover:bg-primary hover:text-white"
                    >
                      {lang === "hi" ? "सभी पोल देखें" : "Browse All Polls"}
                    </button>
                  </div>
                ) : lang === "hi" ? (
                  "इस फ़िल्टर से कोई पोल नहीं मिला।"
                ) : (
                  "No live polls match this search or category."
                )}
              </div>
            ) : (
              filteredMarkets.map((m) => {
                const isSelected = activeMarket?.id === m.id;
                const isWatched = watchlistSet.has(m.id);
                const sorted = [...m.outcomes].sort((a, b) => b.pct - a.pct);
                const lead = sorted[0];
                const myVotedOutcome = m.myOutcomeId
                  ? m.outcomes.find((o) => o.id === m.myOutcomeId)
                  : null;
                return (
                  <div
                    key={m.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setSelectedId(m.id);
                      setCastMessage(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedId(m.id);
                        setCastMessage(null);
                      }
                    }}
                    className={`group block w-full cursor-pointer rounded-lg border p-3 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-primary active:scale-[0.995] ${
                      isSelected
                        ? "border-primary border-l-4 border-l-primary bg-surface-elevated shadow-2xs"
                        : "border-line bg-surface hover:border-primary/60 hover:bg-surface-elevated/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="truncate font-semibold tracking-wider text-muted uppercase">
                        {m.category}
                        {m.sponsored && m.sponsor ? ` · ${m.sponsor}` : ""}
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
                        {m.status === "settled" ? (
                          <span className="inline-flex items-center gap-1 font-bold text-primary">
                            <Trophy className="size-3" /> Verified
                          </span>
                        ) : m.blackoutMasked ? (
                          <span className="inline-flex items-center gap-1 font-bold text-gold">
                            <Lock className="size-3" /> Sec 126
                          </span>
                        ) : (
                          <span className="font-semibold text-fg tabular-nums">
                            {m.totalRawVotes.toLocaleString("en-IN")}{" "}
                            {lang === "hi" ? "वोट" : "voted"}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void toggleWatchlist(m.id);
                          }}
                          aria-pressed={isWatched}
                          aria-label={isWatched ? `Remove ${m.question} from watchlist` : `Watch ${m.question}`}
                          title={isWatched ? "Remove from Watchlist" : "Add to Watchlist"}
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                            isWatched
                              ? "border-primary bg-primary/15 text-primary"
                              : "border-line bg-bg text-muted hover:border-primary/60 hover:text-fg"
                          }`}
                        >
                          <Bookmark className={`size-2.5 ${isWatched ? "fill-current" : ""}`} />
                          <span>
                            {isWatched
                              ? lang === "hi"
                                ? "सेव्ड"
                                : "Watching"
                              : lang === "hi"
                                ? "वॉच"
                                : "Watch"}
                          </span>
                        </button>
                      </div>
                    </div>

                    <h2 className="mt-1.5 text-sm font-bold leading-snug text-fg text-balance group-hover:text-primary">
                      {questionOf(m)}
                    </h2>

                    {!m.blackoutMasked && (
                      <>
                        <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-track">
                          {sorted.map((o) => (
                            <div
                              key={o.id}
                              style={{ width: `${o.pct}%`, backgroundColor: o.color }}
                              className="h-full transition-all duration-300"
                            />
                          ))}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-[11px]">
                          <span className="truncate font-semibold tabular-nums" style={{ color: lead?.color }}>
                            {lead?.label} · {lead?.pct.toFixed(1)}%
                          </span>
                          {marketSort === "deadline" ? (
                            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-accent tabular-nums">
                              <Clock className="size-3" />
                              {formatDeadlineCompact(m.closesAt, m.status, nowMs, lang)}
                            </span>
                          ) : myVotedOutcome ? (
                            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-primary">
                              <CheckCircle2 className="size-3" />{" "}
                              {lang === "hi" ? "आपका वोट:" : "Voted:"}{" "}
                              <span className="max-w-24 truncate">{myVotedOutcome.label}</span>
                            </span>
                          ) : (
                            <span className="shrink-0 text-[10px] font-semibold text-primary group-hover:underline">
                              {lang === "hi" ? "वोट करें →" : "Vote Now →"}
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT MAIN WORKSPACE */}
        <section className="min-w-0 space-y-4 lg:col-span-8 xl:col-span-9">
          {!activeMarket && isBoardLoading && (
            <>
              <HeroArenaSkeleton />
              <ConsensusChartSkeleton />
            </>
          )}
          {activeMarket && (
            <>
              {/* Hero Market & Forecast Arena Card */}
              <div className="apple-surface overflow-hidden rounded-xl border border-line/90">
                {activeMarket.imageUrl && (
                  <div className="relative h-32 w-full overflow-hidden border-b border-line sm:h-44">
                    <img
                      src={activeMarket.imageUrl}
                      alt={activeMarket.question}
                      className="size-full object-cover object-top"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
                    <div className="absolute right-3 bottom-3 left-3 flex flex-wrap items-end justify-between gap-2 sm:right-4 sm:left-4">
                      <div className="max-w-2xl">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-teal-300">
                          {activeMarket.category}
                          {activeMarket.status === "settled"
                            ? " · Outcome Verified"
                            : activeMarket.blackoutMasked
                              ? " · ECI Sec. 126 Quiet Window"
                              : ` · ${formatCountdown(activeMarket.closesAt, nowMs)}`}
                        </p>
                        <h1 className="mt-0.5 text-base font-extrabold leading-tight text-white text-balance sm:text-xl">
                          {questionOf(activeMarket)}
                        </h1>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void toggleWatchlist(activeMarket.id)}
                          aria-pressed={watchlistSet.has(activeMarket.id)}
                          className={`flex min-h-8 shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-xs font-bold shadow-sm transition-colors ${
                            watchlistSet.has(activeMarket.id)
                              ? "bg-primary text-white"
                              : "bg-black/55 text-white backdrop-blur-xs hover:bg-black/75"
                          }`}
                        >
                          <Bookmark
                            className={`size-3.5 ${
                              watchlistSet.has(activeMarket.id) ? "fill-current" : ""
                            }`}
                          />
                          {watchlistSet.has(activeMarket.id)
                            ? lang === "hi"
                              ? "वॉचलिस्ट में"
                              : "Watching"
                            : lang === "hi"
                              ? "वॉच करें"
                              : "Watch"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowShareModal(true)}
                          className="flex min-h-8 shrink-0 items-center gap-1.5 rounded-md bg-white/95 px-3 py-1.5 font-mono text-xs font-bold text-[#0c2926] shadow-sm transition-colors hover:bg-white"
                        >
                          <Share2 className="size-3.5 text-primary" />
                          {copy.shareCard}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="p-3.5 sm:p-4">
                  {!activeMarket.imageUrl && (
                    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-[10px] font-semibold uppercase text-primary">
                          {activeMarket.category} · {formatCountdown(activeMarket.closesAt, nowMs)}
                        </p>
                        <h1 className="mt-1 text-lg font-extrabold leading-tight text-fg text-balance sm:text-xl">
                          {questionOf(activeMarket)}
                        </h1>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void toggleWatchlist(activeMarket.id)}
                          aria-pressed={watchlistSet.has(activeMarket.id)}
                          className={`flex min-h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                            watchlistSet.has(activeMarket.id)
                              ? "border-primary bg-primary text-white"
                              : "border-line bg-bg text-fg hover:border-primary"
                          }`}
                        >
                          <Bookmark
                            className={`size-3.5 ${
                              watchlistSet.has(activeMarket.id) ? "fill-current" : ""
                            }`}
                          />
                          {watchlistSet.has(activeMarket.id)
                            ? lang === "hi"
                              ? "वॉचलिस्ट में"
                              : "Watching"
                            : lang === "hi"
                              ? "वॉच करें"
                              : "Watch"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowShareModal(true)}
                          className="flex min-h-8 shrink-0 items-center gap-1.5 rounded-md border border-line bg-bg px-3 py-1.5 font-mono text-xs font-bold text-fg hover:border-primary"
                        >
                          <Share2 className="size-3.5 text-primary" />
                          {copy.shareCard}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Unboxed Typographic Metadata Strip + Fluid Quick-Switch Poll Stepper */}
                  <p className="text-xs leading-relaxed text-muted">{blurbOf(activeMarket)}</p>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3 font-mono text-[11px] text-muted tabular-nums">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <button
                        type="button"
                        onClick={() => setShowVerifyModal(true)}
                        className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                      >
                        <ShieldCheck className="size-3.5" />
                        {activeMarket.verifiedPct}% {copy.otpVerified}
                      </button>
                      <span>·</span>
                      <span className="font-semibold text-fg">
                        {activeMarket.totalRawVotes.toLocaleString("en-IN")}{" "}
                        {lang === "hi" ? "कुल वोट" : "Total Voted"}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" />
                        {activeMarket.status === "settled"
                          ? "Outcome Verified"
                          : formatCountdown(activeMarket.closesAt, nowMs)}
                      </span>
                      <span className="hidden sm:inline">·</span>
                      <button
                        type="button"
                        onClick={() => setShowTrustModal(true)}
                        className="hidden items-center gap-1 hover:text-primary hover:underline sm:inline-flex"
                      >
                        <Scale className="size-3" />
                        {activeMarket.resolutionOracle}
                      </button>
                    </div>

                    {filteredMarkets.length > 1 && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const idx = filteredMarkets.findIndex((m) => m.id === activeMarket.id);
                            const prevIdx =
                              idx <= 0 ? filteredMarkets.length - 1 : idx - 1;
                            const target = filteredMarkets[prevIdx];
                            if (target) {
                              setSelectedId(target.id);
                              setCastMessage(null);
                            }
                          }}
                          title="Previous Poll (Keyboard: K)"
                          className="inline-flex min-h-7 items-center gap-1 rounded border border-line bg-bg px-2 py-0.5 text-[10px] font-bold text-fg transition-colors hover:border-primary hover:text-primary active:scale-[0.98]"
                        >
                          {lang === "hi" ? "← पिछला" : "← Prev"}
                        </button>
                        <span className="px-1 text-[10px] font-semibold text-muted tabular-nums">
                          {Math.max(
                            1,
                            filteredMarkets.findIndex((m) => m.id === activeMarket.id) + 1,
                          )}
                          /{filteredMarkets.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const idx = filteredMarkets.findIndex((m) => m.id === activeMarket.id);
                            const nextIdx =
                              idx < 0 || idx >= filteredMarkets.length - 1 ? 0 : idx + 1;
                            const target = filteredMarkets[nextIdx];
                            if (target) {
                              setSelectedId(target.id);
                              setCastMessage(null);
                            }
                          }}
                          title="Next Poll (Keyboard: J)"
                          className="inline-flex min-h-7 items-center gap-1 rounded border border-line bg-bg px-2 py-0.5 text-[10px] font-bold text-fg transition-colors hover:border-primary hover:text-primary active:scale-[0.98]"
                        >
                          {lang === "hi" ? "अगला →" : "Next →"}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Interactive Live Voting Arena */}
                  <div className="mt-3">
                    <LiveArenaClash
                      market={activeMarket}
                      points={detail?.market.id === activeMarket.id ? detail.chart : []}
                      cities={detail?.market.id === activeMarket.id ? detail.cities : []}
                      recentVotes={
                        detail?.market.id === activeMarket.id ? (detail.recentVotes ?? []) : []
                      }
                      velocityPerMin={
                        detail?.market.id === activeMarket.id ? detail.velocityPerMin : 0
                      }
                      userCity={user?.city || "Lucknow"}
                      userHandle={user?.handle}
                      castingOutcomeId={castingOutcomeId}
                      recentSurgeId={recentSurgeId}
                      lang={lang}
                      onVote={(outcomeId, conf) => void handleCast(outcomeId, conf)}
                      onShareCall={() => setShowShareModal(true)}
                    />
                    {castMessage && (
                      <p className="mt-2.5 font-mono text-xs font-semibold text-primary">
                        {castMessage}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Forecast Workspace Sub-View Toggle (Consensus & Analytics vs News & Fact Check) */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 font-mono text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setForecastSubView("analytics")}
                    className={`flex min-h-9 items-center gap-1.5 rounded-md border px-3 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                      forecastSubView === "analytics"
                        ? "border-primary bg-primary text-white"
                        : "border-line bg-surface text-muted hover:text-fg"
                    }`}
                  >
                    <TrendingUp className="size-3.5" />
                    <span>
                      {lang === "hi" ? "जनमत, गति व सोशल पल्स" : "Consensus & Analytics"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForecastSubView("news")}
                    className={`flex min-h-9 items-center gap-1.5 rounded-md border px-3 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                      forecastSubView === "news"
                        ? "border-primary bg-primary text-white"
                        : "border-line bg-surface text-muted hover:text-fg"
                    }`}
                  >
                    <Newspaper className="size-3.5" />
                    <span>{copy.tabNews}</span>
                  </button>
                </div>

                {/* Quick Cross-Page Links */}
                <div className="hidden items-center gap-3 text-[11px] text-muted sm:flex">
                  <button
                    type="button"
                    onClick={() => navigateToPage("geo")}
                    className="whitespace-nowrap hover:text-primary hover:underline"
                  >
                    {copy.tabGeo} →
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateToPage("debate")}
                    className="whitespace-nowrap hover:text-primary hover:underline"
                  >
                    {copy.tabDebate} →
                  </button>
                </div>
              </div>

              {/* Forecast Analytics & News Content */}
              {forecastSubView === "analytics" &&
                (showDetailSkeleton ? (
                  <ConsensusChartSkeleton />
                ) : (
                  detail && (
                    <div className="space-y-4">
                      <ConsensusChart
                        outcomes={activeMarket.outcomes}
                        points={detail.chart}
                        timeframe={timeframe}
                        onChangeTimeframe={(tf) => setTimeframe(tf)}
                        brigadeAlert={detail.brigadeAlert}
                        blackoutMasked={activeMarket.blackoutMasked}
                        velocityPerMin={detail.velocityPerMin}
                        volume24h={detail.volume24h}
                        totalRawVotes={activeMarket.totalRawVotes}
                        verifiedPct={activeMarket.verifiedPct}
                        sybilsBlocked={activeMarket.sybilsBlocked}
                        reactions={detail.recentReactions}
                        onReact={(emoji) => void handleReact(emoji)}
                        onExportCsv={handleExportConsensusCsv}
                        csvUpdateStatus={csvUpdateStatus}
                        mode={mode}
                        lang={lang}
                      />

                      {/* Side-by-Side Real-Time Analytics Grid: Velocity Analytics + SocialPulse */}
                      <div className="grid gap-4 xl:grid-cols-2">
                        <VelocityAnalyticsPanel
                          outcomes={activeMarket.outcomes}
                          points={detail.chart}
                          volume24h={detail.volume24h}
                          velocityPerMin={detail.velocityPerMin}
                          totalRawVotes={activeMarket.totalRawVotes}
                          timeframe={timeframe}
                          blackoutMasked={activeMarket.blackoutMasked}
                          lang={lang}
                        />

                        <SocialPulse
                          marketId={activeMarket.id}
                          refreshSignal={socialPulseTick}
                          lang={lang}
                          onNavigateChaupal={() => navigateToPage("chaupal")}
                          onNavigateDebate={() => navigateToPage("debate")}
                        />
                      </div>
                    </div>
                  )
                ))}

              {forecastSubView === "news" && (
                <NewsWirePanel marketId={activeMarket.id} lang={lang} />
              )}
            </>
          )}
                </section>
              </main>
            </PageTransition>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>

      {/* Standard Site Footer (extra bottom clearance on mobile for 56px bottom nav) */}
      <footer className="mt-4 border-t border-line bg-surface/80 pb-20 lg:mt-8 lg:pb-0">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-fg">{copy.brandName}</span>
            <span aria-hidden="true">·</span>
            <span>Non-monetary civic forecasting & calibration research</span>
            <span aria-hidden="true">·</span>
            <span>© {new Date().getFullYear()}</span>
          </div>

          <nav
            aria-label="Footer links"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 font-medium"
          >
            <button
              type="button"
              onClick={() => setSiteInfoPage("about")}
              className="whitespace-nowrap transition-colors hover:text-fg hover:underline"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => setSiteInfoPage("help")}
              className="whitespace-nowrap transition-colors hover:text-fg hover:underline"
            >
              Help & FAQ
            </button>
            <button
              type="button"
              onClick={() => setShowTrustModal(true)}
              className="whitespace-nowrap transition-colors hover:text-fg hover:underline"
            >
              Methodology
            </button>
            <button
              type="button"
              onClick={() => setSiteInfoPage("privacy")}
              className="whitespace-nowrap transition-colors hover:text-fg hover:underline"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setSiteInfoPage("terms")}
              className="whitespace-nowrap transition-colors hover:text-fg hover:underline"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => setSiteInfoPage("contact")}
              className="whitespace-nowrap transition-colors hover:text-fg hover:underline"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => openAccountModal(neonUser ? "profile" : "preferences")}
              className="whitespace-nowrap transition-colors hover:text-fg hover:underline"
            >
              Account Settings
            </button>
            <button
              type="button"
              onClick={() => openAccountModal(neonUser ? "profile" : "signin")}
              className="whitespace-nowrap font-semibold text-primary hover:underline"
            >
              {neonUser ? `Signed in (${neonUser.name.split(" ")[0]})` : "Sign In / Sign Up"}
            </button>
          </nav>
        </div>
      </footer>

      {/* Fixed Mobile Bottom Navigation Bar (56px height, >=48px touch targets, < lg only) */}
      <nav
        aria-label="Mobile navigation"
        className="apple-glass fixed right-0 bottom-0 left-0 z-30 border-t border-line/80 lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid h-14 grid-cols-5">
          {(
            [
              ["forecast", copy.navForecast, TrendingUp],
              ["chaupal", copy.navChaupal, EyeOff],
              ["geo", copy.navGeo, Compass],
              ["debate", copy.navDebate, MessageSquare],
            ] as const
          ).map(([pageId, label, Icon]) => {
            const active = activePage === pageId && !showAccountModal;
            return (
              <Link
                key={pageId}
                to={buildPageUrl(pageId, activeMarket?.id)}
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                  active ? "text-primary" : "text-muted"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={{ duration: 0.24, ease: APPLE_EASE }}
                    className="absolute top-0 right-4 left-4 h-0.5 rounded-full bg-primary"
                  />
                )}
                <Icon className="size-4.5" />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => openAccountModal(neonUser ? "profile" : "signin")}
            className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
              showAccountModal ? "text-primary" : "text-muted"
            }`}
          >
            {user?.tier === "verified" ? (
              <ShieldCheck className="size-4.5 text-primary" />
            ) : (
              <UserCircle2 className="size-4.5" />
            )}
            <span className="truncate">
              {neonUser ? neonUser.name.split(" ")[0] : copy.navAccount}
            </span>
          </button>
        </div>
      </nav>

      {/* Mobile Poll Picker Bottom Sheet */}
      {showMobilePicker && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/55 backdrop-blur-xs lg:hidden"
          onClick={() => setShowMobilePicker(false)}
        >
          <div
            className="flex max-h-[82dvh] flex-col rounded-t-2xl border-t border-line bg-surface shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <h2 className="text-sm font-extrabold text-fg">{copy.activeBattles}</h2>
                <p className="font-mono text-[10px] text-muted">
                  {filteredMarkets.length} {copy.liveCountSuffix}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowMobilePicker(false);
                    setShowProposeModal(true);
                  }}
                  className="flex min-h-9 items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1 font-mono text-[11px] font-bold text-primary"
                >
                  <PlusCircle className="size-3.5" />
                  {copy.proposeMarket}
                </button>
                <button
                  type="button"
                  onClick={() => setShowMobilePicker(false)}
                  aria-label="Close poll picker"
                  className="flex min-h-9 min-w-9 items-center justify-center rounded-md border border-line text-muted"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            <div className="space-y-2.5 border-b border-line p-3.5">
              {/* Mobile All Polls vs Watchlist vs Ask India Tabs */}
              <div
                role="tablist"
                aria-label="Mobile poll directory view"
                className="grid grid-cols-3 gap-1 rounded-lg border border-line bg-bg p-0.5 font-mono text-[11px]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={directoryTab === "all"}
                  onClick={() => setDirectoryTab("all")}
                  className={`flex min-h-9 items-center justify-center gap-1 rounded-md font-semibold transition-colors ${
                    directoryTab === "all" ? "bg-primary text-white" : "text-muted"
                  }`}
                >
                  <span>{lang === "hi" ? "सभी" : "Polls"}</span>
                  <span className="text-[10px] opacity-85 tabular-nums">({markets.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={directoryTab === "watchlist"}
                  onClick={() => setDirectoryTab("watchlist")}
                  className={`flex min-h-9 items-center justify-center gap-1 rounded-md font-semibold transition-colors ${
                    directoryTab === "watchlist" ? "bg-primary text-white" : "text-muted"
                  }`}
                >
                  <Bookmark
                    className={`size-3 shrink-0 ${
                      directoryTab === "watchlist" ? "fill-current" : ""
                    }`}
                  />
                  <span>{lang === "hi" ? "वॉच" : "Watch"}</span>
                  <span className="text-[10px] opacity-85 tabular-nums">
                    ({watchedMarketsCount})
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={directoryTab === "ask-india"}
                  onClick={() => setDirectoryTab("ask-india")}
                  className={`flex min-h-9 items-center justify-center gap-1 rounded-md font-semibold transition-colors ${
                    directoryTab === "ask-india" ? "bg-primary text-white" : "text-muted"
                  }`}
                >
                  <Sparkles className="size-3 shrink-0" />
                  <span>{lang === "hi" ? "आस्क" : "Ask India"}</span>
                </button>
              </div>

              {directoryTab !== "ask-india" && (
                <>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute top-3 left-3 size-4 text-muted" />
                      <input
                        ref={mobileSearchRef}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={copy.searchPlaceholder}
                        className="w-full rounded-lg border border-line bg-bg py-2.5 pr-3 pl-9 font-mono text-xs text-fg outline-none focus:border-primary"
                      />
                    </div>
                    <VoiceMicButton lang={lang} compact onTranscript={(text) => setSearch(text)} />
                  </div>

                  <div className="scrollbar-none flex gap-1.5 overflow-x-auto pb-0.5 font-mono text-[11px]">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCategory(c.id)}
                        className={`min-h-8 shrink-0 rounded-md border px-2.5 py-1 font-semibold ${
                          category === c.id
                            ? "border-primary bg-primary text-white"
                            : "border-line bg-bg text-muted"
                        }`}
                      >
                        {lang === "hi" ? c.labelHi : c.label}
                      </button>
                    ))}
                  </div>

                  {/* Mobile Sort Controls */}
                  <div
                    role="group"
                    aria-label="Mobile sort polls"
                    className="grid grid-cols-3 gap-1 rounded-lg border border-line bg-bg p-0.5 font-mono text-[10px]"
                  >
                    {MARKET_SORT_OPTIONS.map((opt) => {
                      const active = marketSort === opt.id;
                      const Icon =
                        opt.id === "trending" ? Flame : opt.id === "deadline" ? Clock : Users;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setMarketSort(opt.id)}
                          className={`inline-flex min-h-8 items-center justify-center gap-1 rounded-md px-2 py-1 font-semibold whitespace-nowrap transition-colors ${
                            active ? "bg-primary text-white" : "text-muted"
                          }`}
                        >
                          <Icon className="size-3 shrink-0" />
                          <span className="truncate">
                            {lang === "hi" ? opt.shortLabelHi : opt.shortLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-3.5">
              {directoryTab === "ask-india" ? (
                <AskIndiaPanel token={token} lang={lang} onCountChange={setAskIndiaCount} />
              ) : isBoardLoading && markets.length === 0 ? (
                <MarketDirectorySkeleton count={4} />
              ) : filteredMarkets.length === 0 ? (
                <div className="rounded-lg border border-dashed border-line bg-bg p-5 text-center font-mono text-xs text-muted">
                  {directoryTab === "watchlist" ? (
                    <div className="space-y-2">
                      <Bookmark className="mx-auto size-5 text-muted" />
                      <p>
                        {lang === "hi"
                          ? "आपकी वॉचलिस्ट खाली है।"
                          : "No polls saved to your watchlist yet."}
                      </p>
                      <button
                        type="button"
                        onClick={() => setDirectoryTab("all")}
                        className="rounded-md border border-primary/50 bg-primary/10 px-3 py-1.5 font-semibold text-primary"
                      >
                        {lang === "hi" ? "सभी पोल देखें" : "Browse All Polls"}
                      </button>
                    </div>
                  ) : (
                    <span>
                      {lang === "hi"
                        ? "कोई पोल नहीं मिला।"
                        : "No live polls match this search or category."}
                    </span>
                  )}
                </div>
              ) : (
                filteredMarkets.map((m) => {
                  const isSel = activeMarket?.id === m.id;
                  const isWatched = watchlistSet.has(m.id);
                  const sorted = [...m.outcomes].sort((a, b) => b.pct - a.pct);
                  const lead = sorted[0];
                  return (
                    <div
                      key={m.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setSelectedId(m.id);
                        setCastMessage(null);
                        setShowMobilePicker(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId(m.id);
                          setCastMessage(null);
                          setShowMobilePicker(false);
                        }
                      }}
                      className={`block w-full cursor-pointer rounded-lg border p-3 text-left transition-colors ${
                        isSel ? "border-primary bg-surface-elevated" : "border-line bg-bg"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span className="truncate uppercase text-muted">
                          {m.category} · {m.totalRawVotes.toLocaleString("en-IN")}{" "}
                          {lang === "hi" ? "वोट" : "voted"}
                        </span>
                        <div className="flex shrink-0 items-center gap-2">
                          {m.status === "settled" ? (
                            <span className="font-bold text-primary">VERIFIED</span>
                          ) : m.blackoutMasked ? (
                            <span className="font-bold text-gold">SEC 126</span>
                          ) : (
                            <span className="font-bold tabular-nums" style={{ color: lead?.color }}>
                              {lead?.label} {lead?.pct.toFixed(0)}%
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void toggleWatchlist(m.id);
                            }}
                            aria-pressed={isWatched}
                            className={`inline-flex min-h-7 items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-bold ${
                              isWatched
                                ? "border-primary bg-primary/15 text-primary"
                                : "border-line bg-surface text-muted"
                            }`}
                          >
                            <Bookmark className={`size-3 ${isWatched ? "fill-current" : ""}`} />
                            <span>{isWatched ? "Watching" : "Watch"}</span>
                          </button>
                        </div>
                      </div>
                      <p className="mt-1 text-xs font-bold leading-snug text-fg">
                        {questionOf(m)}
                      </p>
                      {!m.blackoutMasked && (
                        <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-track">
                          {sorted.map((o) => (
                            <div
                              key={o.id}
                              style={{ width: `${o.pct}%`, backgroundColor: o.color }}
                              className="h-full"
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modals & Drawers */}
      {showShareModal && activeMarket && (
        <BattlegroundModal
          market={activeMarket}
          user={user}
          topCity={detail?.cities[0]}
          lang={lang}
          onClose={() => setShowShareModal(false)}
        />
      )}

      {showVerifyModal && user && (
        <VerifyModal
          user={user}
          onClose={() => setShowVerifyModal(false)}
          onOpenAccountSignIn={() => {
            setShowVerifyModal(false);
            openAccountModal("signup");
          }}
          onVerified={(updated) => {
            setUser(updated);
            void loadBoard();
            if (activeMarket) void loadDetail(activeMarket.id, timeframe);
          }}
        />
      )}

      {showTrustModal && <TrustMethodologyModal onClose={() => setShowTrustModal(false)} />}

      {showPortfolio && (
        <PortfolioDrawer
          token={token}
          levelUpFlag={levelUpFlag}
          onAcknowledgeLevelUp={acknowledgeLevelUp}
          onClose={() => {
            acknowledgeLevelUp();
            setShowPortfolio(false);
          }}
          onSelectMarket={(id) => {
            navigateToPage("forecast", id);
          }}
          onProfileUpdated={(updated) => {
            setUser(updated);
            void loadBoard();
            if (activeMarket) void loadDetail(activeMarket.id, timeframe);
          }}
        />
      )}

      {showProposeModal && (
        <ProposeMarketModal token={token} onClose={() => setShowProposeModal(false)} />
      )}

      {showShortcutsModal && <ShortcutsModal onClose={() => setShowShortcutsModal(false)} />}

      {showAccountModal && (
        <NeonAccountModal
          user={neonUser}
          localProfile={user}
          voterToken={token}
          initialView={accountModalView}
          lang={lang}
          theme={theme}
          mode={mode}
          onLangChange={setLang}
          onThemeChange={setTheme}
          onModeChange={(next) => {
            setMode(next);
            if (next === "terminal") navigateToPage("pro-desk");
            else if (activePage === "pro-desk") navigateToPage("forecast");
          }}
          onOpenShortcuts={() => setShowShortcutsModal(true)}
          onOpenPrivacyPolicy={() => {
            setShowAccountModal(false);
            setSiteInfoPage("privacy");
          }}
          onUserChange={(nextUser) => {
            setNeonUser(nextUser);
            if (nextUser) {
              void syncNeonAccountLink();
            }
          }}
          onLocalProfileUpdated={(updated) => {
            setUser(updated);
            void loadBoard();
            if (activeMarket) void loadDetail(activeMarket.id, timeframe);
          }}
          onAccountDeleted={() => {
            setNeonUser(null);
            setUser(null);
            setToken(resetLocalVoterToken());
            setCastMessage("Your account and local profile have been permanently deleted.");
          }}
          onClose={() => setShowAccountModal(false)}
        />
      )}

      {siteInfoPage && (
        <SiteInfoModal
          initialPage={siteInfoPage}
          neonUser={neonUser}
          onOpenAccountPrivacy={() => openAccountModal("privacy")}
          onOpenShortcuts={() => setShowShortcutsModal(true)}
          onClose={() => setSiteInfoPage(null)}
        />
      )}

      {/* Watchlist & Forecaster Milestone Toast Notifications */}
      <WatchlistToastStack
        alerts={watchlistAlerts}
        milestoneAlerts={forecasterAlerts}
        lang={lang}
        onInspectMarket={(marketId, alertId) => {
          navigateToPage("forecast", marketId);
          setCastMessage(null);
          dismissWatchlistAlert(alertId);
        }}
        onDismiss={dismissWatchlistAlert}
        onOpenProfile={(alertId) => {
          dismissForecasterAlert(alertId);
          setShowPortfolio(true);
        }}
        onDismissMilestone={dismissForecasterAlert}
      />

      {/* Persistent Desktop '?' Floating Action Button for Keyboard Shortcuts */}
      <button
        type="button"
        onClick={() => setShowShortcutsModal(true)}
        aria-label="Open keyboard shortcuts"
        title="Keyboard shortcuts (?)"
        className="group fixed right-5 bottom-5 z-40 hidden size-11 items-center justify-center rounded-full border border-primary/50 bg-surface font-mono text-base font-extrabold text-primary shadow-lg transition-all hover:scale-105 hover:bg-primary hover:text-white focus:outline-none focus:ring-2 focus:ring-primary/50 lg:flex"
      >
        <span>?</span>
        <span className="pointer-events-none absolute right-13 whitespace-nowrap rounded-md border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-fg opacity-0 shadow-md transition-opacity group-hover:opacity-100">
          Keyboard Shortcuts (?)
        </span>
      </button>
    </div>
  );
}
