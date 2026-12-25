import type { AssetWorkspace } from '../types/valuation';

export type TickerSubTab =
  | 'overview'
  | 'news'
  | 'trending'
  | 'movers'
  | 'sectors'
  | 'events'
  | 'watchlist'
  | 'portfolio';

export type MarketFilterId =
  | 'all'
  | 'india'
  | 'us'
  | 'global'
  | 'crypto'
  | 'indices'
  | 'commodities';

export type TimeFilterId = '1H' | '4H' | 'TODAY' | '24H' | '7D' | '30D' | 'CUSTOM';

export type MarketStatusCode =
  | 'pre_market'
  | 'open'
  | 'post_market'
  | 'closed'
  | 'delayed'
  | 'last_session'
  | 'always_open'
  | 'unavailable';

export interface MarketIndicatorItem {
  id: string;
  symbol: string;
  name: string;
  group: 'india' | 'us' | 'crypto' | 'commodities' | 'fx';
  workspace: AssetWorkspace | 'index' | 'commodity' | 'fx';
  currency: string;
  currencySymbol: string;
  price: number | null;
  change: number | null;
  changePct: number | null;
  prevClose: number | null;
  sparkline: number[];
  marketState?: string;
  marketStatus: MarketStatusCode;
  marketStatusLabel: string;
  marketTime?: string;
  exchangeTimezone?: string;
  isAvailable: boolean;
  note?: string;
  isMetricOnly?: boolean; // e.g. Total Crypto MCap, BTC Dominance
  formattedValue?: string;
}

export interface CryptoGlobalStats {
  totalMarketCapUsd: number | null;
  totalVolume24hUsd: number | null;
  btcDominancePct: number | null;
  marketCapChange24hPct: number | null;
  updatedAt: string | null;
  source: string;
  available: boolean;
}

export interface UniverseQuoteItem {
  symbol: string;
  name: string;
  exchange: string;
  workspace: AssetWorkspace;
  sector: string;
  industry?: string;
  country: 'IN' | 'US' | 'GLOBAL' | 'CRYPTO';
  currency: string;
  currencySymbol: string;
  price: number;
  prevClose: number;
  open: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  change: number;
  changePct: number;
  change1hPct?: number | null;
  change7dPct?: number | null;
  volume: number | null;
  avgVolume: number | null; // 20D/3M baseline excluding current session when available
  avgVolumeSource?: 'historical_20d' | 'yahoo_3m_avg' | 'yahoo_10d_avg' | 'unavailable';
  relativeVolume: number | null;
  turnover: number | null;
  marketCap: number | null;
  week52High: number | null;
  week52Low: number | null;
  gapPct: number | null;
  intradayReversalPct: number | null;
  benchmarkSymbol?: string;
  benchmarkChangePct?: number | null;
  marketState?: string;
  marketTime?: string;
  exchangeTimezone?: string;
  sparkline: number[];
  isCrypto?: boolean;
  isStablecoin?: boolean;
  stablecoinDeviationPct?: number | null;
  usdToInr?: number | null;
  isStale?: boolean;
  dataDelayNote?: string;
  source: string;
}

export interface MarketIntelPayload {
  indicators: MarketIndicatorItem[];
  cryptoGlobal: CryptoGlobalStats;
  quotes: UniverseQuoteItem[];
  universes: {
    india: { label: string; count: number; benchmark: string; benchmarkChangePct: number | null };
    us: { label: string; count: number; benchmark: string; benchmarkChangePct: number | null };
    crypto: { label: string; count: number; benchmark: string; benchmarkChangePct: number | null };
  };
  usdToInr: number | null;
  source: string;
  fetchedAt: string;
  partialErrors: string[];
  isDelayed: boolean;
}

export interface SectorSummaryItem {
  id: string;
  name: string;
  market: 'india' | 'us';
  indexSymbol?: string;
  isOfficialIndex: boolean;
  methodology: string;
  constituentCount: number;
  totalSampleCount: number;
  changePct: number;
  returns?: Partial<Record<'1D' | '1W' | '1M' | '3M' | 'YTD' | '1Y', number | null>>;
  advances: number;
  declines: number;
  unchanged: number;
  relativeVolume: number | null;
  avgSentiment: number | null;
  newsCount: number;
  topGainer: { symbol: string; name: string; changePct: number } | null;
  topLoser: { symbol: string; name: string; changePct: number } | null;
  mostActive: { symbol: string; name: string; relativeVolume: number | null; changePct: number } | null;
  constituents: UniverseQuoteItem[];
  timestamp: string;
}

export interface MarketEventItem {
  id: string;
  title: string;
  category:
    | 'earnings'
    | 'rbi'
    | 'fed'
    | 'inflation'
    | 'budget'
    | 'regulatory'
    | 'dividend'
    | 'split'
    | 'bonus'
    | 'buyback'
    | 'corporate'
    | 'crypto_protocol';
  group: 'just_announced' | 'today' | 'upcoming' | 'completed';
  date: string; // ISO date or datetime
  timezone: string;
  source: string;
  sourceUrl?: string;
  isConfirmed: boolean;
  affectedSymbols: string[];
  market: 'india' | 'us' | 'global' | 'crypto';
  detail?: string;
  actual?: string;
  expected?: string;
}

/* ── News Engine 2.0 ─────────────────────────────────────────────────── */

export type NewsEventCategory =
  | 'corporate_announcement'
  | 'earnings'
  | 'mergers_acquisitions'
  | 'product_launch'
  | 'management_change'
  | 'leadership_resignation'
  | 'regulatory'
  | 'government_policy'
  | 'interest_rates'
  | 'inflation'
  | 'rbi'
  | 'federal_reserve'
  | 'legal'
  | 'credit_rating'
  | 'dividend'
  | 'stock_split'
  | 'bonus_issue'
  | 'buyback'
  | 'ipo'
  | 'institutional_activity'
  | 'crypto'
  | 'geopolitical'
  | 'commodity';

export type SentimentLabel =
  | 'Strongly Positive'
  | 'Positive'
  | 'Neutral'
  | 'Negative'
  | 'Strongly Negative'
  | 'Mixed'
  | 'Uncertain';

export type SecurityRelevanceKind = 'direct' | 'indirect' | 'sector' | 'macro';

export interface SecurityMapping {
  symbol: string;
  name: string;
  workspace: AssetWorkspace;
  relevance: SecurityRelevanceKind;
  confidence: number; // 0-100
  matchedTerm: string;
  reason: string;
  isUserOverride?: boolean;
  instrumentSentiment?: {
    label: SentimentLabel;
    score: number; // -100 to +100
    reason: string;
  };
}

export interface SentimentResult {
  score: number; // -100 to +100
  label: SentimentLabel;
  confidence: number; // 0-100
  isOpinionOrForecast: boolean;
  hasNegation: boolean;
  hasUncertainty: boolean;
  hasContradiction: boolean;
  drivers: string[];
  engine: 'deterministic_financial_rules';
}

export interface NormalizedNewsArticle {
  id: string;
  title: string;
  description: string;
  source: string;
  sourceQuality: number; // 0-100
  sourceTier: 'primary' | 'major_wire' | 'specialist' | 'aggregator';
  url: string;
  publishedAt: string;
  publishedAtMs: number;
  dateUncertain?: boolean;
  retrievedAt: string;
  market: 'india' | 'global' | 'crypto';
  assetClass: 'equity' | 'crypto' | 'macro' | 'commodity' | 'fund';
  countries: string[];
  sectors: string[];
  eventCategories: NewsEventCategory[];
  securities: SecurityMapping[];
  sentiment: SentimentResult;
  relevanceScore: number; // 0-100
  confidence: number; // 0-100
  clusterId: string;
  isSyndicated: boolean;
  syndicatedCount: number;
  isBreaking: boolean;
  relatedTickers?: string[];
  metrics?: Array<{ value: string; label: string }>;
  readMinutes: number;
}

/* ── Activity & Trending Engine ──────────────────────────────────────── */

export type ActivityClassification =
  | 'Exceptional Activity'
  | 'High Activity'
  | 'Elevated Activity'
  | 'Normal Activity'
  | 'Low Activity';

export type DirectionalSignal =
  | 'Positive momentum'
  | 'Negative momentum'
  | 'Neutral movement'
  | 'Mixed signals'
  | 'Insufficient evidence';

export interface ActivityWeights {
  momentum: number; // default 0.25
  relativeVolume: number; // default 0.20
  abnormalNews: number; // default 0.20
  benchmarkRelative: number; // default 0.15
  materialEvent: number; // default 0.10
  sectorRelative: number; // default 0.10
}

export interface ActivityComponent {
  key: keyof ActivityWeights;
  label: string;
  rawDisplay: string;
  score: number | null; // 0-100 or null when unavailable
  weight: number;
  effectiveWeight: number;
  available: boolean;
  note?: string;
}

export interface CatalystItem {
  id: string;
  kind: 'confirmed' | 'possible';
  summary: string;
  sourceLabel: string;
  sourceUrl?: string;
  timestamp?: string;
  category?: string;
}

export interface TrendingSecurity {
  rank: number;
  quote: UniverseQuoteItem;
  activityScore: number | null; // null if below minimum component coverage
  activityLabel: ActivityClassification | 'Insufficient Data';
  directionalSignal: DirectionalSignal;
  sentimentScore: number | null;
  sentimentLabel: SentimentLabel | 'No Recent News';
  confidence: number; // 0-100 evidence quality (NOT price probability)
  newsCount: number;
  independentSources: number;
  breakingCount: number;
  benchmarkRelativePp: number | null;
  sectorRelativePp: number | null;
  components: ActivityComponent[];
  unavailableComponents: string[];
  primaryCatalyst: string;
  catalysts: CatalystItem[];
  reasons: string[];
  articles: NormalizedNewsArticle[];
  isNear52wHigh: boolean;
  isNear52wLow: boolean;
  marketStatus: MarketStatusCode;
  marketStatusLabel: string;
  universeId: 'india' | 'us' | 'crypto';
}

export interface MarketBreadth {
  advances: number;
  declines: number;
  unchanged: number;
  total: number;
  adRatio: number | null;
  advancePct: number;
  universeLabel: string;
  highs52w: number;
  lows52w: number;
  unusualVolumeCount: number;
}

export interface MarketBriefItem {
  id: string;
  label: string;
  text: string;
  tone: 'positive' | 'negative' | 'neutral' | 'warning';
  linkSymbol?: string;
  linkUrl?: string;
  targetTab?: TickerSubTab;
}

export interface DailyMarketBrief {
  id: 'india' | 'global' | 'crypto' | 'portfolio';
  title: string;
  generatedAt: string;
  freshnessLabel: string;
  sourceNote: string;
  headline: string;
  items: MarketBriefItem[];
  engine: 'deterministic_structured';
}

/* ── Alert Engine ────────────────────────────────────────────────────── */

export type AlertType =
  | 'price_above'
  | 'price_below'
  | 'pct_move'
  | 'new_52w_high'
  | 'new_52w_low'
  | 'rel_volume'
  | 'activity_score'
  | 'momentum_change'
  | 'news_material'
  | 'news_earnings'
  | 'news_regulatory'
  | 'news_neg_sentiment'
  | 'news_pos_sentiment'
  | 'news_keyword'
  | 'portfolio_move'
  | 'portfolio_contribution'
  | 'watchlist_announcement'
  | 'valuation_threshold';

export interface AlertRule {
  id: string;
  label: string;
  type: AlertType;
  symbol?: string; // optional for keyword / portfolio rules
  keyword?: string;
  threshold?: number;
  enabled: boolean;
  cooldownMinutes: number;
  quietStart?: string; // HH:MM
  quietEnd?: string; // HH:MM
  lastTriggeredAt?: number;
  lastConditionMet?: boolean;
  createdAt: string;
}

export interface AlertEvent {
  id: string;
  ruleId: string;
  ruleLabel: string;
  type: AlertType;
  symbol?: string;
  message: string;
  observedValue?: string;
  timestamp: string;
  read: boolean;
  sourceUrl?: string;
}

export interface TickerStripConfig {
  enabled: boolean;
  source: 'indices' | 'watchlist' | 'portfolio' | 'trending' | 'crypto' | 'custom';
  staticMode: boolean;
  speedSeconds: number; // animation duration
  customSymbols: string[];
}

export interface TickerPreferences {
  subTab: TickerSubTab;
  market: MarketFilterId;
  timeRange: TimeFilterId;
  currencyDisplay: 'INR' | 'USD';
  minLiquidityVolume: number;
  visibleColumns: string[];
  refreshSeconds: number;
  browserNotifications: boolean;
  strip: TickerStripConfig;
}
