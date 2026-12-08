import { useState } from "react";
import {
  ArrowLeft,
  ArrowUpCircle,
  Award,
  Compass,
  Download,
  EyeOff,
  Keyboard,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Terminal,
  TrendingUp,
} from "lucide-react";
import { ChaupalLiveVoteBar } from "@/components/ChaupalLiveVoteBar";
import { CommunityWallPanel } from "@/components/CommunityWallPanel";
import { DebatePanel } from "@/components/DebatePanel";
import { GeoPanel } from "@/components/GeoPanel";
import { IndiaConsensusMap } from "@/components/IndiaConsensusMap";
import { ConsensusChartSkeleton } from "@/components/LoadingSkeletons";
import { MotionSection } from "@/components/PageTransition";
import { RecognitionBadgeStrip } from "@/components/RecognitionBadges";
import { StateCmPollsMatrix } from "@/components/StateCmPollsMatrix";
import { TerminalProPanel } from "@/components/TerminalProPanel";
import type { CsvUpdateStatus } from "@/lib/consensusPollingService";
import {
  computeForecasterProgress,
  type StoredLevelUpFlag,
} from "@/lib/forecasterMilestones";
import type {
  ChartTimeframe,
  Language,
  LeaderboardEntry,
  MarketDetailResponse,
  MarketSummary,
  UserProfile,
} from "@/lib/types";

const TIMEFRAMES: ChartTimeframe[] = ["1H", "6H", "24H", "ALL"];

function PollContextSelect({
  markets,
  selectedId,
  onSelect,
  lang,
  label,
}: {
  markets: MarketSummary[];
  selectedId: string;
  onSelect: (marketId: string) => void;
  lang: Language;
  label: string;
}) {
  return (
    <label className="flex min-w-0 items-center gap-2 font-mono text-xs">
      <span className="shrink-0 text-[10px] font-bold tracking-wider text-muted uppercase">
        {label}
      </span>
      <select
        value={selectedId}
        onChange={(e) => onSelect(e.target.value)}
        className="max-w-[260px] truncate rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs font-semibold text-fg outline-none transition-colors focus:border-primary sm:max-w-sm"
      >
        {markets.map((m) => (
          <option key={m.id} value={m.id}>
            {lang === "hi" && m.questionHi ? m.questionHi : m.question}
          </option>
        ))}
      </select>
    </label>
  );
}

export function JanChaupalPage({
  token,
  activeMarket,
  markets,
  detail,
  wallTick,
  groupTick,
  castingOutcomeId,
  castMessage,
  recentSurgeId,
  lang,
  onSelectMarket,
  onCast,
  onBackToForecast,
}: {
  token: string;
  activeMarket: MarketSummary | null;
  markets: MarketSummary[];
  detail: MarketDetailResponse | null;
  wallTick: number;
  groupTick: number;
  castingOutcomeId: string | null;
  castMessage: string | null;
  recentSurgeId: string | null;
  lang: Language;
  onSelectMarket: (marketId: string) => void;
  onCast: (outcomeId: string, confidencePct: number) => void;
  onBackToForecast: () => void;
}) {
  const totalVoices = markets.reduce((sum, m) => sum + m.totalRawVotes, 0);

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-3 py-4 pb-20 sm:px-5 lg:pb-8">
      {/* Dedicated Page Header */}
      <MotionSection>
        <div className="apple-surface rounded-xl border border-line/90 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 font-mono text-[11px] font-bold tracking-wider text-primary uppercase">
                <EyeOff className="size-3.5" />
                <span>
                  {lang === "hi" ? "जन चौपाल · सामुदायिक मंच" : "Jan Chaupal · Civic Town Square"}
                </span>
              </div>
              <h1 className="mt-1 text-xl font-extrabold tracking-tight text-fg sm:text-2xl">
                {lang === "hi"
                  ? "बिना शोर के सत्यापित जमीनी राय और गुमनाम चर्चा"
                  : "Anonymous Ground Reports & Verified Civic Rooms"}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
                {lang === "hi"
                  ? "पृष्ठ बदले बिना नीचे लाइव वोटिंग बार ग्राफ देखें, सीधे वोट करें और जमीनी चर्चा में जुड़ें।"
                  : "Watch live vote bars move in real time, cast your stance directly from this screen, and debate ground shifts without switching pages."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeMarket && markets.length > 0 && (
                <PollContextSelect
                  markets={markets}
                  selectedId={activeMarket.id}
                  onSelect={onSelectMarket}
                  lang={lang}
                  label={lang === "hi" ? "पोल संदर्भ" : "Poll Context"}
                />
              )}
              <button
                type="button"
                onClick={onBackToForecast}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-bg px-3 py-1.5 font-mono text-xs font-semibold text-fg whitespace-nowrap transition-colors hover:border-primary hover:text-primary"
              >
                <ArrowLeft className="size-3.5" />
                <span>{lang === "hi" ? "पोल पर वापस" : "Live Forecast"}</span>
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3 font-mono text-[11px] text-muted tabular-nums">
            <span className="font-semibold text-fg">{markets.length} Active Polls</span>
            <span aria-hidden="true">·</span>
            <span>{totalVoices.toLocaleString("en-IN")} Civic Ballots Cast</span>
            <span aria-hidden="true">·</span>
            <span>12-bit PoW Anti-Bot Protected</span>
            <span aria-hidden="true">·</span>
            <span className="text-primary">Zero Monetary Staking</span>
          </div>
        </div>
      </MotionSection>

      {/* Live Voting Bar Graph Dock: Watch Live Votes & Vote Directly While Chatting */}
      <MotionSection delay={0.05}>
        <ChaupalLiveVoteBar
          activeMarket={activeMarket}
          markets={markets}
          detail={detail}
          castingOutcomeId={castingOutcomeId}
          castMessage={castMessage}
          recentSurgeId={recentSurgeId}
          lang={lang}
          onSelectMarket={onSelectMarket}
          onCast={onCast}
        />
      </MotionSection>

      {/* Dedicated Full-Width Community Wall & Rooms */}
      <MotionSection delay={0.1}>
        <CommunityWallPanel
          token={token}
          activeMarket={activeMarket ?? undefined}
          markets={markets}
          wallTick={wallTick}
          groupTick={groupTick}
          lang={lang}
        />
      </MotionSection>
    </div>
  );
}

export function CityGeoPage({
  activeMarket,
  markets,
  detail,
  isLoading,
  token,
  lang,
  onSelectMarket,
  onOpenStatePoll,
  onBackToForecast,
}: {
  activeMarket: MarketSummary | null;
  markets: MarketSummary[];
  detail: MarketDetailResponse | null;
  isLoading: boolean;
  token: string;
  lang: Language;
  onSelectMarket: (marketId: string) => void;
  onOpenStatePoll: (pollId: string) => void;
  onBackToForecast: () => void;
}) {
  const [mapViewMode, setMapViewMode] = useState<"consensus" | "sentiment">("consensus");
  const matchedDetail =
    detail && activeMarket && detail.market.id === activeMarket.id ? detail : null;
  const cities = matchedDetail ? matchedDetail.cities : [];
  const demographics = matchedDetail ? matchedDetail.demographics : undefined;
  const topDivergent = [...cities].sort(
    (a, b) => Math.abs(b.divergencePct) - Math.abs(a.divergencePct),
  )[0];

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-3 py-4 pb-20 sm:px-5 lg:pb-8">
      {/* Dedicated Page Header */}
      <MotionSection>
        <div className="apple-surface rounded-xl border border-line/90 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 font-mono text-[11px] font-bold tracking-wider text-primary uppercase">
                <Compass className="size-3.5" />
                <span>{lang === "hi" ? "शहर व भूगोल रडार" : "City & Geo Intelligence"}</span>
              </div>
              <h1 className="mt-1 text-xl font-extrabold tracking-tight text-fg sm:text-2xl">
                {lang === "hi"
                  ? "शहर-वार जनमत विचलन और निर्वाचन क्षेत्र मानचित्र"
                  : "Regional Divergence, Constituency Map & MRP Strata"}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
                {lang === "hi"
                  ? "देखें कि किस शहर और क्षेत्र में जनमत राष्ट्रीय औसत से कितना अलग है और शहरी बनाम ग्रामीण संतुलन क्या कहता है।"
                  : "Compare city-by-city voter divergence against national consensus, explore constituency micro-polls, and inspect census-balanced MRP demographics."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeMarket && markets.length > 0 && (
                <PollContextSelect
                  markets={markets}
                  selectedId={activeMarket.id}
                  onSelect={onSelectMarket}
                  lang={lang}
                  label={lang === "hi" ? "सक्रिय पोल" : "Active Poll"}
                />
              )}
              <button
                type="button"
                onClick={onBackToForecast}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 font-mono text-xs font-bold text-white whitespace-nowrap transition-all hover:brightness-110 active:scale-[0.98]"
              >
                <TrendingUp className="size-3.5" />
                <span>{lang === "hi" ? "इस पोल पर वोट करें" : "Vote on This Poll"}</span>
              </button>
            </div>
          </div>

          {/* 4-Column Regional Summary Strip */}
          <div className="mt-4 grid grid-cols-2 divide-y divide-line border-t border-line pt-3 font-mono sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="pb-2 sm:pr-3 sm:pb-0">
              <p className="text-[10px] tracking-wider text-muted uppercase">Cities Reporting</p>
              <p className="mt-0.5 text-base font-extrabold text-fg tabular-nums">
                {cities.length}
              </p>
            </div>
            <div className="pb-2 pl-3 sm:px-3 sm:pb-0">
              <p className="text-[10px] tracking-wider text-muted uppercase">Top Divergence Hub</p>
              <p className="mt-0.5 truncate text-sm font-extrabold text-fg tabular-nums">
                {topDivergent
                  ? `${topDivergent.city} (${topDivergent.divergencePct >= 0 ? "+" : ""}${topDivergent.divergencePct.toFixed(1)}%)`
                  : "—"}
              </p>
            </div>
            <div className="pt-2 sm:px-3 sm:pt-0">
              <p className="text-[10px] tracking-wider text-muted uppercase">Urban / Rural Split</p>
              <p className="mt-0.5 text-sm font-extrabold text-fg tabular-nums">
                {demographics
                  ? `${demographics.locale.urban}% / ${demographics.locale.rural}%`
                  : "—"}
              </p>
            </div>
            <div className="pt-2 pl-3 sm:pt-0">
              <p className="text-[10px] tracking-wider text-muted uppercase">Verified Share</p>
              <p className="mt-0.5 text-base font-extrabold text-primary tabular-nums">
                {activeMarket ? `${activeMarket.verifiedPct}%` : "—"}
              </p>
            </div>
          </div>

          {/* Segmented D3 India Map Lens Switcher (Eliminates Duplicate Map Stacking) */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/80 pt-3 font-mono text-xs">
            <span className="text-[11px] font-bold tracking-wider text-muted uppercase">
              {lang === "hi" ? "मानचित्र दृश्य चुनें" : "Interactive India Map Lens"}
            </span>
            <div
              role="group"
              aria-label="India map view selector"
              className="inline-flex items-center gap-1 rounded-lg border border-line bg-bg p-0.5 font-mono text-[11px]"
            >
              <button
                type="button"
                aria-pressed={mapViewMode === "consensus"}
                onClick={() => setMapViewMode("consensus")}
                className={`rounded-md px-3 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                  mapViewMode === "consensus"
                    ? "bg-primary text-white shadow-2xs"
                    : "text-muted hover:text-fg"
                }`}
              >
                {lang === "hi"
                  ? "31-राज्य सत्तारूढ़ दल व CM मानचित्र"
                  : "31-State Ruling Party & CM Map"}
              </button>
              <button
                type="button"
                aria-pressed={mapViewMode === "sentiment"}
                onClick={() => setMapViewMode("sentiment")}
                className={`rounded-md px-3 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                  mapViewMode === "sentiment"
                    ? "bg-primary text-white shadow-2xs"
                    : "text-muted hover:text-fg"
                }`}
              >
                {lang === "hi"
                  ? "सक्रिय पोल राज्य भावना हीटमैप"
                  : "Active Poll Sentiment Heatmap"}
              </button>
            </div>
          </div>
        </div>
      </MotionSection>

      {/* National 31-State/UT Ruling Party Map & 2029 Polling Overview (D3) */}
      {mapViewMode === "consensus" && (
        <MotionSection delay={0.05}>
          <IndiaConsensusMap
            markets={markets}
            lang={lang}
            onOpenPoll={onOpenStatePoll}
          />
        </MotionSection>
      )}

      {/* Dedicated Full-Width Geo Panel (Active Poll State Heatmap + City Radar + Constituencies) */}
      <MotionSection delay={0.09}>
        {isLoading || !activeMarket || !matchedDetail ? (
          <ConsensusChartSkeleton />
        ) : (
          <GeoPanel
            cities={matchedDetail.cities}
            outcomes={activeMarket.outcomes}
            markets={markets}
            demographics={matchedDetail.demographics}
            marketId={activeMarket.id}
            category={activeMarket.category}
            blackoutMasked={activeMarket.blackoutMasked}
            token={token}
            lang={lang}
            showHeatmap={mapViewMode === "sentiment"}
            onOpenStatePoll={onOpenStatePoll}
          />
        )}
      </MotionSection>

      {/* All-States CM Chair Polls Explorer (All 28 States + 3 Legislative UTs) */}
      <MotionSection delay={0.12}>
        <StateCmPollsMatrix
          markets={markets}
          lang={lang}
          onOpenStatePoll={onOpenStatePoll}
        />
      </MotionSection>
    </div>
  );
}

export function DebateRankPage({
  activeMarket,
  markets,
  detail,
  isLoading,
  leaderboard,
  token,
  user,
  userVoteCount,
  levelUpFlag,
  lang,
  onSelectMarket,
  onPosted,
  onOpenProfile,
  onBackToForecast,
}: {
  activeMarket: MarketSummary | null;
  markets: MarketSummary[];
  detail: MarketDetailResponse | null;
  isLoading: boolean;
  leaderboard: LeaderboardEntry[];
  token: string;
  user: UserProfile | null;
  userVoteCount: number;
  levelUpFlag: StoredLevelUpFlag | null;
  lang: Language;
  onSelectMarket: (marketId: string) => void;
  onPosted: () => void;
  onOpenProfile: () => void;
  onBackToForecast: () => void;
}) {
  const progress = computeForecasterProgress({
    voteCount: userVoteCount,
    rep: user?.rep ?? 1000,
  });

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-3 py-4 pb-20 sm:px-5 lg:pb-8">
      {/* Dedicated Page Header */}
      <MotionSection>
        <div className="apple-surface rounded-xl border border-line/90 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 font-mono text-[11px] font-bold tracking-wider text-primary uppercase">
                <MessageSquare className="size-3.5" />
                <span>
                  {lang === "hi" ? "बहस व रैंक बोर्ड" : "Debate & Forecaster Leaderboard"}
                </span>
              </div>
              <h1 className="mt-1 text-xl font-extrabold tracking-tight text-fg sm:text-2xl">
                {lang === "hi"
                  ? "तथ्य-आधारित पूर्वानुमान तर्क और शीर्ष विश्लेषक रैंकिंग"
                  : "Verified Forecaster Rationales & National Brier Rankings"}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
                {lang === "hi"
                  ? "प्रत्येक तर्क के साथ विश्लेषक की सटीकता और बैज देखें, अपना पक्ष रखें और लीडरबोर्ड में अपनी रैंक बढ़ाएं।"
                  : "Read data-backed prediction rationales tagged with verified calibration accuracy and track Top Forecaster & Early Bird leaders."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeMarket && markets.length > 0 && (
                <PollContextSelect
                  markets={markets}
                  selectedId={activeMarket.id}
                  onSelect={onSelectMarket}
                  lang={lang}
                  label={lang === "hi" ? "बहस विषय" : "Debate Poll"}
                />
              )}
              <button
                type="button"
                onClick={onOpenProfile}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-primary/50 bg-primary/10 px-3 py-1.5 font-mono text-xs font-bold text-primary whitespace-nowrap transition-colors hover:bg-primary hover:text-white"
              >
                <Award className="size-3.5" />
                <span>{lang === "hi" ? "मेरी प्रोफ़ाइल व स्तर" : "My Profile & Milestones"}</span>
                {levelUpFlag && !levelUpFlag.acknowledged && (
                  <ArrowUpCircle className="size-3.5 shrink-0" />
                )}
              </button>
              <button
                type="button"
                onClick={onBackToForecast}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-bg px-3 py-1.5 font-mono text-xs font-semibold text-fg whitespace-nowrap transition-colors hover:border-primary"
              >
                <ArrowLeft className="size-3.5" />
                <span>{lang === "hi" ? "पोल बोर्ड" : "Forecast"}</span>
              </button>
            </div>
          </div>

          {/* Personal Standing Strip */}
          {user && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 font-mono text-[11px]">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-muted tabular-nums">
                <span className="font-bold text-fg">
                  Level {progress.level} · {progress.title}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Skill Rating <strong className="text-primary">{user.rep}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Accuracy <strong className="text-fg">{user.accuracyPct.toFixed(1)}%</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Avg Brier <strong className="text-fg">{user.avgBrier.toFixed(3)}</strong>
                </span>
                {user.civicIntegrity && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Civic Integrity{" "}
                      <strong className="text-primary">
                        {user.civicIntegrity.score}/100 ({user.civicIntegrity.tier})
                      </strong>
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                {user.badges.length > 0 && (
                  <RecognitionBadgeStrip badges={user.badges} maxVisible={3} />
                )}
                {levelUpFlag && (
                  <span className="inline-flex items-center gap-1 font-bold text-primary">
                    <ArrowUpCircle className="size-3.5" />
                    Level Up
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </MotionSection>

      {/* Dedicated Full-Width Debate + Leaderboard Grid */}
      <MotionSection delay={0.07}>
        {isLoading || !activeMarket || !detail || detail.market.id !== activeMarket.id ? (
          <ConsensusChartSkeleton />
        ) : (
          <DebatePanel
            marketId={activeMarket.id}
            outcomes={activeMarket.outcomes}
            debates={detail.debates}
            leaderboard={leaderboard}
            token={token}
            user={user}
            onPosted={onPosted}
          />
        )}
      </MotionSection>
    </div>
  );
}

export function ProDeskPage({
  activeMarket,
  markets,
  timeframe,
  sseLogs,
  adminToken,
  csvUpdateStatus,
  lang,
  onSelectMarket,
  onChangeTimeframe,
  onExportCsv,
  onAdminTokenChange,
  onOpenShortcuts,
  onCampaignCreated,
  onMarketUpdated,
  onBackToForecast,
}: {
  activeMarket: MarketSummary | null;
  markets: MarketSummary[];
  timeframe: ChartTimeframe;
  sseLogs: string[];
  adminToken: string | null;
  csvUpdateStatus: CsvUpdateStatus;
  lang: Language;
  onSelectMarket: (marketId: string) => void;
  onChangeTimeframe: (tf: ChartTimeframe) => void;
  onExportCsv: () => void;
  onAdminTokenChange: (token: string | null) => void;
  onOpenShortcuts: () => void;
  onCampaignCreated: (newMarketId: string) => void;
  onMarketUpdated: () => void;
  onBackToForecast: () => void;
}) {
  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-3 py-4 pb-20 sm:px-5 lg:pb-8">
      {/* Dedicated Page Header */}
      <MotionSection>
        <div className="apple-surface rounded-xl border border-line/90 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 font-mono text-[11px] font-bold tracking-wider text-primary uppercase">
                <Terminal className="size-3.5" />
                <span>
                  {lang === "hi"
                    ? "प्रो डेस्क · शोध व संचालन"
                    : "Pro Desk · Research, Exports & Governance"}
                </span>
              </div>
              <h1 className="mt-1 text-xl font-extrabold tracking-tight text-fg sm:text-2xl">
                {lang === "hi"
                  ? "डेटा निर्यात, लाइव वायर, ECI अनुपालन और आधिकारिक निपटान डेस्क"
                  : "Institutional Data Console, Compliance & Settlement Desk"}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
                {lang === "hi"
                  ? "ऐतिहासिक CSV/JSON डेटा डाउनलोड करें, सामुदायिक प्रस्तावों की समीक्षा करें, ECI धारा 126 शांत अवधि नियंत्रित करें और आधिकारिक परिणाम सत्यापित करें।"
                  : "Export historical consensus series, monitor live SSE wire events, moderate community poll proposals, enforce ECI Section 126 quiet windows, and settle verified outcomes."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onExportCsv}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-bold whitespace-nowrap transition-colors ${
                  csvUpdateStatus.updateAvailable
                    ? "border-accent bg-accent/15 text-accent hover:bg-accent hover:text-white"
                    : "border-primary/50 bg-primary/10 text-primary hover:bg-primary hover:text-white"
                }`}
              >
                {csvUpdateStatus.updateAvailable ? (
                  <RefreshCw className="size-3.5" />
                ) : (
                  <Download className="size-3.5" />
                )}
                <span>
                  {csvUpdateStatus.updateAvailable ? "Export Updated CSV" : "Export CSV"}
                </span>
              </button>
              <button
                type="button"
                onClick={onOpenShortcuts}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-bg px-3 py-1.5 font-mono text-xs font-semibold text-fg whitespace-nowrap transition-colors hover:border-primary"
              >
                <Keyboard className="size-3.5 text-primary" />
                <span>Shortcuts</span>
              </button>
              <button
                type="button"
                onClick={onBackToForecast}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-bg px-3 py-1.5 font-mono text-xs font-semibold text-fg whitespace-nowrap transition-colors hover:border-primary"
              >
                <ArrowLeft className="size-3.5" />
                <span>Forecast</span>
              </button>
            </div>
          </div>

          {/* Pro Desk Context Controls: Poll + Timeframe Selector */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            {activeMarket && markets.length > 0 && (
              <PollContextSelect
                markets={markets}
                selectedId={activeMarket.id}
                onSelect={onSelectMarket}
                lang={lang}
                label="Target Poll"
              />
            )}

            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="text-[10px] font-bold tracking-wider text-muted uppercase">
                Window
              </span>
              <div className="flex rounded-lg border border-line bg-bg p-0.5">
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => onChangeTimeframe(tf)}
                    className={`rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                      timeframe === tf ? "bg-primary text-white" : "text-muted hover:text-fg"
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
              <span className="hidden items-center gap-1 text-[11px] text-muted sm:inline-flex">
                <ShieldCheck className="size-3.5 text-primary" />
                Non-monetary research console
              </span>
            </div>
          </div>
        </div>
      </MotionSection>

      {/* Dedicated Full-Width Pro Desk Console */}
      <MotionSection delay={0.07}>
        {activeMarket ? (
          <TerminalProPanel
            market={activeMarket}
            timeframe={timeframe}
            sseLogs={sseLogs}
            adminToken={adminToken}
            onAdminTokenChange={onAdminTokenChange}
            onOpenShortcuts={onOpenShortcuts}
            onCampaignCreated={onCampaignCreated}
            onMarketUpdated={onMarketUpdated}
          />
        ) : (
          <ConsensusChartSkeleton />
        )}
      </MotionSection>
    </div>
  );
}
