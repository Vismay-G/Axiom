import type {
  AssetWorkspace,
  DcfAssumptions,
  ScheduleOverrides,
  ValuationMethodology,
  WaccInputs,
} from '../types/valuation';

export type WatchlistDisplayMode = 'symbol' | 'symbol_name';
export type WatchlistMetricMode = 'pct' | 'price_pct';
export type DensityMode = 'compact' | 'comfortable';
export type NumberFormatMode = 'standard' | 'indian' | 'compact';

export interface WatchlistInstrumentRef {
  id: string; // canonical key e.g. "RELIANCE.NS", "AAPL", "AMFI:122639", "BTC-USD"
  symbol: string;
  name: string;
  assetClass: AssetWorkspace;
  exchange?: string;
  addedAt: string;
  note?: string;
}

export interface CustomWatchlist {
  id: string;
  name: string;
  description?: string;
  icon?: string; // emoji or lucide key
  pinned?: boolean;
  collapsed?: boolean;
  order: number;
  items: WatchlistInstrumentRef[];
  createdAt: string;
  updatedAt: string;
}

export type SmartRuleField =
  | 'spotPrice'
  | 'marketCap'
  | 'dayChangePct'
  | 'weeklyReturnPct'
  | 'monthlyReturnPct'
  | 'peRatio'
  | 'pbRatio'
  | 'roePct'
  | 'rocePct'
  | 'debtToEquity'
  | 'dividendYieldPct'
  | 'priceVsFairValuePct'
  | 'distFrom52wHighPct'
  | 'distFrom52wLowPct'
  | 'relativeVolume'
  | 'activityScore'
  | 'sentimentScore'
  | 'upcomingEarningsDays'
  | 'upcomingDividendDays'
  | 'conviction'
  | 'researchStatus'
  | 'assetClass'
  | 'exchange'
  | 'sector'
  | 'industry'
  | 'country'
  | 'inPortfolio';

export type SmartRuleOperator =
  | 'gt'
  | 'lt'
  | 'eq'
  | 'between'
  | 'contains'
  | 'available'
  | 'unavailable'
  | 'within_days';

export interface SmartRuleCondition {
  id: string;
  field: SmartRuleField;
  operator: SmartRuleOperator;
  value?: string | number | boolean;
  valueTo?: number;
}

export interface SmartRuleGroup {
  id: string;
  logic: 'AND' | 'OR';
  conditions: SmartRuleCondition[];
}

export type SmartUniverseScope =
  | { kind: 'all_supported' }
  | { kind: 'favorites' }
  | { kind: 'portfolio' }
  | { kind: 'watchlist'; watchlistId: string }
  | { kind: 'selected'; ids: string[] };

export interface SmartWatchlist {
  id: string;
  name: string;
  description?: string;
  templateId?: string;
  logic: 'AND' | 'OR';
  groups: SmartRuleGroup[];
  universe: SmartUniverseScope;
  collapsed?: boolean;
  pinned?: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface SmartEvaluatedCandidate {
  id: string;
  symbol: string;
  name: string;
  assetClass: AssetWorkspace;
  exchange?: string;
  sector?: string;
  industry?: string;
  country?: string;
  spotPrice: number | null;
  currencySymbol: string;
  dayChangePct: number | null;
  weeklyReturnPct: number | null;
  monthlyReturnPct: number | null;
  marketCap: number | null;
  peRatio: number | null;
  pbRatio: number | null;
  roePct: number | null;
  rocePct: number | null;
  debtToEquity: number | null;
  dividendYieldPct: number | null;
  savedFairValue: number | null;
  priceVsFairValuePct: number | null; // negative means below fair value
  distFrom52wHighPct: number | null; // negative e.g. -5 means 5% below high
  distFrom52wLowPct: number | null; // positive e.g. +8 means 8% above low
  relativeVolume: number | null;
  activityScore: number | null;
  sentimentScore: number | null;
  upcomingEarningsDays: number | null;
  upcomingDividendDays: number | null;
  conviction: number | null;
  researchStatus: string | null;
  inPortfolio: boolean;
  isFavorite: boolean;
  watchlistIds: string[];
  isRecentlyViewed: boolean;
  dataSourceLabel: string;
}

export interface SmartMatchResult {
  candidate: SmartEvaluatedCandidate;
  matched: boolean;
  reasons: string[];
  missingFields: SmartRuleField[];
}

export interface SmartEvaluationSummary {
  watchlistId: string;
  universeLabel: string;
  evaluatedCount: number;
  matchedCount: number;
  missingDataCount: number;
  lastRefreshedAt: string;
  results: SmartMatchResult[];
}

/* ── Personal Research Profile ────────────────────────────────────────── */

export const DEFAULT_RESEARCH_STATUSES = [
  'Unreviewed',
  'Researching',
  'Watching',
  'Interested',
  'Waiting for Price',
  'Invested',
  'Avoid',
  'Archived',
] as const;

export interface ResearchProfile {
  instrumentId: string; // canonical uppercase ID
  symbol: string;
  name: string;
  assetClass: AssetWorkspace;
  status: string;
  conviction: number | null; // 1..5 personal conviction (separate from data confidence)
  targetEntryPrice: number | null;
  personalFairValue: number | null;
  targetExitPrice: number | null;
  horizon: string; // e.g. "3-5 years"
  thesis: string;
  keyRisks: string;
  rationale: string;
  nextReviewDate: string | null; // YYYY-MM-DD
  syncReviewToCalendar: boolean;
  preferredModelId: string | null;
  updatedAt: string;
}

/* ── Saved Valuation Models ───────────────────────────────────────────── */

export interface SavedModelVersion {
  version: number;
  savedAt: string;
  note?: string;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  overrides: ScheduleOverrides;
  calculatedFairValue: number;
  spotPriceAtValuation: number;
  impliedUpsidePct: number;
  effectiveDiscountRate: number;
}

export interface SavedValuationModel {
  id: string;
  instrumentId: string; // canonical symbol e.g. "RELIANCE.NS"
  name: string;
  description?: string;
  modelType: ValuationMethodology;
  currency: string;
  currencySymbol: string;
  valuationDate: string; // YYYY-MM-DD
  engineVersion: string;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  overrides: ScheduleOverrides;
  snapshotSpotPrice: number;
  calculatedFairValue: number;
  effectiveDiscountRate: number;
  impliedUpsidePct: number;
  historicalRefSummary?: {
    ltmRevenue: number;
    ltmEbit: number;
    ltmNetIncome: number;
    totalDebt: number;
    cashAndInvestments: number;
    dilutedShares: number;
  };
  isPreferred: boolean;
  archived: boolean;
  linkedNoteIds: string[];
  versions: SavedModelVersion[];
  createdAt: string;
  updatedAt: string;
}

/* ── Research Notes Workspace ─────────────────────────────────────────── */

export type NoteColorLabel = 'none' | 'slate' | 'emerald' | 'amber' | 'rose';

export interface NoteFolder {
  id: string;
  name: string;
  parentId: string | null;
  order: number;
  createdAt: string;
}

export interface NoteLinkRef {
  kind:
    | 'instrument'
    | 'portfolio'
    | 'watchlist'
    | 'model'
    | 'simulation'
    | 'event'
    | 'news'
    | 'note';
  id: string;
  label: string;
  assetClass?: AssetWorkspace;
}

export interface NoteRevision {
  id: string;
  savedAt: string;
  title: string;
  html: string;
  plainText: string;
}

export interface NoteTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  isBuiltIn: boolean;
  defaultTitle: string;
  html: string;
  tags: string[];
}

export interface ResearchNote {
  id: string;
  title: string;
  html: string;
  plainText: string;
  folderId: string | null;
  tags: string[];
  colorLabel: NoteColorLabel;
  pinned: boolean;
  favorite: boolean;
  archived: boolean;
  trashedAt: string | null;
  links: NoteLinkRef[];
  mentionedSymbols: string[];
  revisions: NoteRevision[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

/* ── Personal Activity Timeline ───────────────────────────────────────── */

export type ActivityEventCategory =
  | 'watchlist'
  | 'note'
  | 'research'
  | 'valuation'
  | 'alert'
  | 'portfolio'
  | 'review'
  | 'market';

export interface ActivityTimelineEvent {
  id: string; // deterministic or unique dedup key
  dedupKey?: string;
  instrumentId: string; // canonical symbol/id
  category: ActivityEventCategory;
  title: string;
  detail?: string;
  timestamp: string; // ISO
  source: 'personal' | 'market';
  linkTarget?: {
    kind: 'note' | 'model' | 'watchlist' | 'calendar' | 'portfolio' | 'news' | 'alert';
    id: string;
  };
}

/* ── Workspace Layout & Customization ─────────────────────────────────── */

export type LayoutPresetId = 'investor' | 'analyst' | 'market_monitor' | 'researcher' | 'minimal' | 'custom';

export interface SidebarGroupConfig {
  id: string;
  label: string;
  visible: boolean;
  collapsed: boolean;
}

export interface DesktopLayoutState {
  secondarySidebarVisible: boolean;
  secondarySidebarWidth: number; // 180..320
  inspectorVisible: boolean;
  inspectorWidth: number; // 240..400
  sidebarGroups: SidebarGroupConfig[];
}

export interface MobileLayoutState {
  sidebarDrawerOpen: boolean;
  inspectorDrawerOpen: boolean;
}

export interface CustomLayoutPreset {
  id: string;
  name: string;
  layout: DesktopLayoutState;
  createdAt: string;
}

export interface WorkspacePreferences {
  desktop: DesktopLayoutState;
  activePresetId: LayoutPresetId;
  customPresets: CustomLayoutPreset[];
  watchlistDisplayMode: WatchlistDisplayMode;
  watchlistMetricMode: WatchlistMetricMode;
  density: DensityMode;
  numberFormat: NumberFormatMode;
  defaultWorkspace: AssetWorkspace;
  defaultExperience: 'snapshot' | 'terminal';
  restorePreviousSession: boolean;
  defaultBenchmark: 'NIFTY50' | 'SENSEX' | 'SP500' | 'BTC' | 'PORTFOLIO';
  defaultCurrency: 'INR' | 'USD';
  marketFooterIndex: 'NIFTY50' | 'SENSEX' | 'SP500' | 'BTC' | 'PORTFOLIO';
  customResearchStatuses: string[];
  recentInstrumentIds: string[];
  recentCommands: string[];
  recentSearches: string[];
  visibleTableColumns: Record<string, string[]>;
  expandedSidebarGroups: Record<string, boolean>;
}

export interface AxiomWorkspaceBackupV1 {
  schema: 'axiom_workspace_backup';
  version: 1;
  exportedAt: string;
  favorites: WatchlistInstrumentRef[];
  watchlists: CustomWatchlist[];
  smartWatchlists: SmartWatchlist[];
  researchProfiles: ResearchProfile[];
  savedModels: SavedValuationModel[];
  notes: ResearchNote[];
  folders: NoteFolder[];
  customTemplates: NoteTemplate[];
  activityEvents: ActivityTimelineEvent[];
  preferences: WorkspacePreferences;
}
