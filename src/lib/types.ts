export type CategoryId =
  | "elections"
  | "states"
  | "cricket"
  | "economy"
  | "football"
  | "shares"
  | "academic"
  | "world"
  | "sponsored";

export type UiMode = "arena" | "terminal";
export type Language = "en" | "hi";
export type TrustTier = "guest" | "verified";
export type ChartTimeframe = "1H" | "6H" | "24H" | "ALL";
export type AgeBand = "18-24" | "25-39" | "40-59" | "60+";
export type LocaleType = "urban" | "semi-urban" | "rural";

export type Outcome = {
  id: string;
  label: string;
  labelHi?: string;
  party?: string;
  role?: string;
  avatarId?: string;
  color: string;
  rawVotes: number;
  weightedVotes: number;
  superforecasterVotes: number;
  pct: number;
  superPct: number;
  balancedPct: number;
};

export type MarketSummary = {
  id: string;
  category: CategoryId;
  question: string;
  questionHi?: string;
  blurb: string;
  blurbHi?: string;
  imageUrl?: string;
  closesAt: string;
  status: "open" | "settled";
  winningOutcomeId?: string | null;
  settledAt?: number | null;
  settlementNote?: string | null;
  blackoutActive?: boolean;
  blackoutMasked?: boolean;
  sponsored: boolean;
  sponsor: string | null;
  stake: number;
  league: string;
  isHotBattle?: boolean;
  resolutionOracle: string;
  resolutionRule: string;
  outcomes: Outcome[];
  totalWeightedVotes: number;
  totalRawVotes: number;
  verifiedPct: number;
  sybilsBlocked: number;
  myOutcomeId: string | null;
  myConfidencePct?: number | null;
  mySkillDelta?: number | null;
  mySettledBrier?: number | null;
};

export type ChartPoint = {
  t: number;
  eventMarker?: string;
  votes?: number;
  cumulativeVotes?: number;
  outcomeVotes?: Record<string, number>;
  crowd: Record<string, number>;
  superforecaster: Record<string, number>;
  balanced: Record<string, number>;
};

export type DemographicSplit = {
  locale: Record<LocaleType, number>;
  ageBand: Record<AgeBand, number>;
};

export type BrigadeAlert = {
  active: boolean;
  recentBurstCount: number;
  baselinePerWindow: number;
  ratio: number;
  message: string;
};

export type CityBreakdown = {
  city: string;
  state: string;
  totalVotes: number;
  verifiedSharePct: number;
  dominantOutcomeId: string;
  divergencePct: number;
  shares: Record<string, number>;
};

export type DebatePost = {
  id: number;
  marketId: string;
  handle: string;
  badge: string;
  accuracyPct: number;
  tier: TrustTier;
  outcomeId: string;
  body: string;
  upvotes: number;
  createdAt: number;
};

export type NewsArticle = {
  id: string;
  source: string;
  domain: string;
  title: string;
  snippet: string;
  publishedAgo: string;
  url: string;
  tag: string;
  verifiedFacts: string[];
  isLiveRss?: boolean;
};

export type SearchGroundingSource = {
  title: string;
  uri: string;
  domain: string;
};

export type SearchGroundingBrief = {
  model: string;
  query: string;
  answer: string;
  sources: SearchGroundingSource[];
  searchQueries: string[];
  generatedAt: number;
};

export type FactCheckResult = {
  marketId: string;
  leaderLabel: string;
  leaderPct: number;
  divergenceLabel: string;
  confidencePct: number;
  oracleName: string;
  oracleRule: string;
  summary: string;
  articles: NewsArticle[];
  searchGrounding?: SearchGroundingBrief | null;
  groundingError?: string | null;
  checkedAt: number;
};

export type CivicIntegrityMetrics = {
  score: number;
  tier: "Exemplary" | "Trusted" | "Steady" | "Emerging";
  voteConsistencyPct: number;
  participationLongevityPct: number;
  earlyConsensusAccuracyPct: number;
};

export type LeaderboardEntry = {
  handle: string;
  badge: string;
  badges: string[];
  league: string;
  accuracyPct: number;
  avgBrier: number;
  rep: number;
  callsCount: number;
  settledCount: number;
  tier: TrustTier;
  civicIntegrity: CivicIntegrityMetrics;
};

export type RecentVoteRecord = {
  id: number | string;
  handle: string;
  city: string;
  state: string;
  tier: TrustTier;
  outcomeId: string;
  confidencePct: number;
  createdAt: number;
  revised?: boolean;
};

export type MarketDetailResponse = {
  market: MarketSummary;
  chart: ChartPoint[];
  timeframe: ChartTimeframe;
  cities: CityBreakdown[];
  demographics: DemographicSplit;
  brigadeAlert: BrigadeAlert;
  debates: DebatePost[];
  velocityPerMin: number;
  volume24h: number[];
  recentReactions: { emoji: string; label: string; count: number }[];
  recentVotes: RecentVoteRecord[];
};

export type UserProfile = {
  token: string;
  handle: string;
  tier: TrustTier;
  phoneMasked?: string;
  city: string;
  state?: string;
  ageBand: AgeBand;
  localeType: LocaleType;
  rep: number;
  accuracyPct: number;
  avgBrier: number;
  badge: string;
  powSolved: number;
  streakDays: number;
  badges: string[];
  civicIntegrity: CivicIntegrityMetrics;
  webauthnVerified?: boolean;
  webauthnCredentialCount?: number;
  hardwareKeyBound?: boolean;
};

export type PortfolioCall = {
  marketId: string;
  question: string;
  category: CategoryId;
  status: "open" | "settled";
  outcomeId: string;
  outcomeLabel: string;
  outcomeColor: string;
  winningOutcomeId: string | null;
  winningOutcomeLabel: string | null;
  confidencePct: number;
  currentMarketPct: number;
  settledBrier: number | null;
  skillDelta: number | null;
  createdAt: number;
  updatedAt: number;
};

export type CalibrationBucket = {
  label: string;
  predictedAvgPct: number;
  actualHitPct: number | null;
  count: number;
};

export type ProfilePortfolioResponse = {
  user: UserProfile;
  calls: PortfolioCall[];
  calibrationCurve: CalibrationBucket[];
  stats: {
    openCalls: number;
    settledCalls: number;
    wins: number;
    totalSkillDelta: number;
    avgBrier: number;
  };
};

export type MarketProposal = {
  id: string;
  proposerHandle: string;
  category: CategoryId;
  question: string;
  blurb: string;
  resolutionOracle: string;
  resolutionRule: string;
  options: string[];
  closesAt: string;
  status: "pending" | "approved" | "rejected";
  createdAt: number;
};

export type SentimentTone = "insight" | "shift" | "contrarian" | "open";

export type WallPost = {
  id: number;
  marketId: string | null;
  marketQuestion?: string;
  outcomeLabel?: string;
  outcomeColor?: string;
  city: string;
  trustTier: TrustTier;
  credibilityTag: string;
  accuracyRank: number;
  authorBadges?: string[];
  streakDays?: number;
  isPinnedPulse?: boolean;
  groupName?: string;
  tone: SentimentTone;
  body: string;
  agreeCount: number;
  sharpCount: number;
  createdAt: number;
};

export type CommunityGroup = {
  id: string;
  name: string;
  topic: string;
  description: string;
  isPrivate: boolean;
  isBurnRoom: boolean;
  expiresAt?: number | null;
  inviteCode?: string;
  memberCount: number;
  marketId: string | null;
  joined: boolean;
  myRoomMask?: string;
  createdAt: number;
};

export type GroupMessage = {
  id: number;
  groupId: string;
  roomMask: string;
  trustTier: TrustTier;
  marketId: string | null;
  body: string;
  createdAt: number;
};

export type GroupLeaderboardMember = {
  roomMask: string;
  trustTier: TrustTier;
  accuracyPct: number;
  callsCount: number;
  streakDays: number;
  isMe: boolean;
};

export type UPZone = "Purvanchal" | "Awadh" | "West UP" | "Bundelkhand" | "Rohilkhand";

export type ConstituencySeat = {
  id: string;
  seatNo: number;
  name: string;
  zone: UPZone;
  district: string;
  totalVotes: number;
  shares: Record<string, number>;
  leaderId: string;
  myVoteId: string | null;
};

export type CalibrationLedgerRecord = {
  id: string;
  question: string;
  category: string;
  status: "settled" | "live";
  crowdCall: string;
  superCall: string;
  balancedCall: string;
  officialOutcome: string;
  crowdBrier: number | null;
  superBrier: number | null;
  totalCalls: number;
  settledAt: number | null;
};

export type AdminAuthStatus = {
  configuredViaEnv: boolean;
  claimed: boolean;
  authenticated: boolean;
};

export type AskIndiaQuestion = {
  id: string;
  question: string;
  category: CategoryId;
  options: string[];
  authorHandle: string;
  authorCity: string;
  votes: number;
  threshold: number;
  isTopRequested: boolean;
  myVoted: boolean;
  createdAt: number;
};

