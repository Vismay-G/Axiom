export type AppTab = 'dcf' | 'portfolio' | 'news' | 'calendar' | 'notes' | 'settings';
export type ExperienceMode = 'snapshot' | 'terminal';
export type AssetWorkspace = 'indian_stocks' | 'global_stocks' | 'mutual_funds' | 'crypto';
export type ThemeMode = 'dark' | 'light';
export type TerminalTab =
  | 'overview'
  | 'valuation'
  | 'analysis'
  | 'financials'
  | 'forecast'
  | 'peers'
  | 'prices'
  | 'news'
  | 'events'
  | 'activity'
  | 'notes';

export type DataFreshnessState =
  | 'available'
  | 'delayed'
  | 'stale'
  | 'partial'
  | 'unavailable'
  | 'illustrative';

export interface DataProvenance {
  quoteProvider: string;
  fundamentalsProvider?: string;
  quoteDelayNote?: string;
  marketTimestamp?: string;
  retrievedAt?: string;
  reportingPeriod?: string;
  isFallback?: boolean;
  isDelayed?: boolean;
  hasSyntheticPeers?: boolean;
  missingFields?: string[];
  estimatedFields?: string[];
  sourceLinks?: Array<{ label: string; url: string }>;
}

export interface SearchQuote {
  symbol: string;
  name: string;
  exchange: string;
  quoteType: string;
}

export type HorizonYears = 5 | 10;
export type TerminalMethod = 'gordon' | 'multiple';
export type ValuationMethodology = 'fcff' | 'residual_income';

export interface HistoricalYear {
  year: string;
  revenue: number;
  ebit: number;
  da: number;
  capex: number;
  nwcChange: number;
  netIncome: number;
  bookValue: number;
}

export interface PeerMultiple {
  ticker: string;
  name: string;
  exchange?: string;
  currency?: string;
  marketCap?: number | null;
  marketCapCurrency?: string;
  pe: number | null;
  forwardPe?: number | null;
  evEbitda: number | null;
  evSales: number | null;
  pb?: number | null;
  roe?: number | null;
  roce?: number | null;
  roa?: number | null;
  operatingMargin?: number | null;
  revenueGrowth?: number | null;
  periodLabel?: string;
  freshness?: 'live' | 'delayed' | 'cached' | 'illustrative';
  isSeed?: boolean;
}

export interface PeerComparisonResponse {
  symbol: string;
  industry: string;
  isBank: boolean;
  peers: PeerMultiple[];
  source: string;
  freshness: 'live' | 'delayed' | 'cached' | 'illustrative' | 'unavailable';
  retrievedAt: string;
  note?: string;
}

export interface WaccInputs {
  riskFreeRate: number; // % e.g. 6.85
  beta: number; // e.g. 1.08
  equityRiskPremium: number; // % e.g. 5.5
  preTaxCostOfDebt: number; // % e.g. 8.2
  debtToCapitalWeight: number; // % e.g. 16.0
}

export interface DcfAssumptions {
  revenueGrowth: number; // % (also Book Value / Asset growth in Residual Income mode)
  ebitMargin: number; // %
  taxRate: number; // %
  capexPctRev: number; // %
  daPctRev: number; // %
  nwcPctDeltaRev: number; // %
  terminalGrowth: number; // %
  exitMultiple: number; // EV/EBITDA multiple
  terminalMethod: TerminalMethod;
  horizonYears: HorizonYears;
  roe: number; // % used in Residual Income mode for Banks/NBFCs
  retentionRatio: number; // % used in Residual Income mode
  useCustomWacc: boolean;
  waccOverride: number; // % when user snaps via sensitivity matrix or shares ?wacc=
}

export interface TickerProfile {
  symbol: string;
  name: string;
  quoteType?: 'EQUITY' | 'ETF' | 'MUTUALFUND' | string;
  exchange: 'NSE' | 'BSE' | 'NASDAQ' | 'NYSE' | string;
  currency: 'INR' | 'USD' | string;
  currencySymbol: string;
  unitLabel: 'Cr' | 'M';
  sector: string;
  industry: string;
  spotPrice: number;
  dayChangePct: number;
  week52Low: number;
  week52High: number;
  dilutedShares: number; // in Cr (INR) or M (USD)
  cashAndInvestments: number;
  totalDebt: number;
  minorityInterest: number;
  preferredStock: number;
  currentBookValue: number;
  ltmRevenue: number;
  ltmEbit: number;
  ltmEbitda: number;
  ltmNetIncome: number;
  marketCap?: number | null;
  roePct?: number | null;
  roaPct?: number | null;
  rocePct?: number | null;
  operatingMarginPct?: number | null;
  revenueGrowthPct?: number | null;
  peRatio: number;
  trailingEps?: number | null;
  forwardPe?: number | null;
  dividendYieldPct?: number | null;
  evEbitdaRatio: number;
  evSalesRatio: number;
  pbRatio: number;
  sovereignBenchmarkLabel: string;
  sovereignBenchmarkYield: number;
  historical: HistoricalYear[];
  peers: PeerMultiple[];
  defaultAssumptions: DcfAssumptions;
  defaultWacc: WaccInputs;
  isSeed?: boolean;
  estimatedFields?: OverrideField[];
  lastUpdated?: string;
  businessSummary?: string;
  website?: string;
  marketState?: string;
  provenance?: DataProvenance;
}

export type OverrideField =
  | 'revenue'
  | 'ebit'
  | 'da'
  | 'capex'
  | 'nwcChange'
  | 'netIncome'
  | 'bookValue';

// Keyed by `${yearIndex}:${field}` e.g. "0:revenue", "2:capex"
export type ScheduleOverrides = Record<string, number>;

export interface ForecastRow {
  yearIndex: number; // 0-based
  label: string; // "Year 1" ... "Year 10"
  revenue: number;
  ebit: number;
  nopat: number;
  da: number;
  capex: number;
  nwcChange: number;
  fcff: number;
  discountFactor: number;
  pvFcff: number;
  cumulativePv: number;
  // Residual Income fields
  beginningBookValue: number;
  netIncome: number;
  equityCharge: number;
  excessReturn: number;
  pvExcessReturn: number;
  endingBookValue: number;
}

export interface EvEquityBridge {
  pvExplicit: number;
  pvTerminal: number;
  enterpriseValue: number;
  cashAndInvestments: number;
  totalDebt: number;
  minorityInterest: number;
  preferredStock: number;
  equityValue: number;
  dilutedShares: number;
  intrinsicPerShare: number;
  // Residual income bridge extras
  currentBookValue: number;
  pvExcessReturnsSum: number;
  pvTerminalExcessReturn: number;
}

export interface SensitivityCell {
  wacc: number;
  terminalGrowth: number;
  intrinsicPerShare: number;
  upsidePct: number;
  luminanceStep: 0 | 1 | 2 | 3 | 4;
  isCurrent: boolean;
  isPeakUpside: boolean;
  isInvalid: boolean;
}

export interface SensitivityMatrix {
  waccAxis: number[]; // 5 columns
  tgAxis: number[]; // 5 rows
  cells: SensitivityCell[][]; // [row][col]
  minPrice: number;
  maxPrice: number;
}

export interface ModelDiagnostics {
  tvShareOfEvPct: number;
  isTvHighRisk: boolean; // > 85%
  isConvergent: boolean; // terminalGrowth < discountRate
  methodology: ValuationMethodology;
  isFinancialSector: boolean;
  guardrailNote: string;
}

export interface ValuationResult {
  methodology: ValuationMethodology;
  costOfEquity: number;
  wacc: number;
  effectiveDiscountRate: number;
  rows: ForecastRow[];
  bridge: EvEquityBridge;
  upsidePct: number;
  impliedExitEvEbitda: number;
  impliedPb: number;
  diagnostics: ModelDiagnostics;
  sensitivity: SensitivityMatrix;
}

export interface SovereignYield {
  country: string;
  code: string;
  currency: string;
  yield5Y: number;
  yield10Y: number;
}

export interface CopilotActionResult {
  id: string;
  title: string;
  subtitle: string;
  summary: string;
  metrics: { label: string; value: string }[];
  suggestedPatch?: Partial<DcfAssumptions>;
  suggestedWaccPatch?: Partial<WaccInputs>;
}

export type GlossaryTermKey =
  | 'WACC'
  | 'NOPAT'
  | 'FCFF'
  | 'D&A'
  | 'CapEx'
  | 'ΔNWC'
  | 'Discount Factor'
  | 'Terminal Value'
  | 'Gordon Growth'
  | 'Exit EV/EBITDA'
  | 'Enterprise Value'
  | 'Equity Value'
  | 'Beta'
  | 'Risk-Free Rate'
  | 'ERP'
  | 'Cost of Debt'
  | 'Residual Income'
  | 'ROE'
  | 'Industry Model'
  | 'Valuation Football Field'
  | 'Reverse DCF'
  | 'Market-Implied Growth'
  | 'Scenario Analysis'
  | 'Probability-Weighted Fair Value'
  | 'Sensitivity Analysis'
  | 'Tornado Chart'
  | 'Percentage Points';

/* ── v3.2.0 Advanced Valuation & Risk Analysis ─────────────────────────── */

export type AnalysisSubTab = 'reverse_dcf' | 'scenarios' | 'sensitivity' | 'tornado';

export type ReverseDcfStatus =
  | 'solved'
  | 'impossible_below_min'
  | 'impossible_above_max'
  | 'ambiguous_multiple'
  | 'invalid_inputs'
  | 'non_convergent'
  | 'not_applicable';

export interface ReverseDcfTrajectoryPoint {
  label: string;
  kind: 'historical' | 'projected';
  historicalValue: number | null;
  baseValue: number | null;
  impliedValue: number | null;
}

export interface ReverseDcfResult {
  methodology: ValuationMethodology;
  solvedDriver: 'revenueGrowth' | 'roe';
  solvedMetricLabel: string;
  solvedRatePct: number | null;
  status: ReverseDcfStatus;
  statusMessage: string;
  targetPrice: number;
  spotPrice: number;
  historicalCagrPct: number | null;
  historicalCagrYears: number | null;
  historicalMetricLabel: string;
  baseForecastRatePct: number;
  diffVsBasePp: number | null;
  diffVsHistoricalPp: number | null;
  impliedTerminalMetric: number | null;
  impliedTerminalMetricLabel: string;
  reconstructedPrice: number | null;
  pricingResidual: number | null;
  pricingResidualPct: number | null;
  isMonotonic: boolean;
  isEconomicallyExtreme: boolean;
  extremeNote: string | null;
  overrideDisclosure: string | null;
  candidateRoots: number[];
  trajectory: ReverseDcfTrajectoryPoint[];
  narrative: string;
}

export type ScenarioId = 'bear' | 'base' | 'bull';

export interface ScenarioAssumptions {
  revenueGrowth: number;
  ebitMargin: number;
  wacc: number;
  terminalGrowth: number;
  taxRate: number;
  capexPctRev: number;
  daPctRev: number;
  nwcPctDeltaRev: number;
  exitMultiple: number;
  roe: number;
  retentionRatio: number;
}

export interface AssetScenarioState {
  bear: ScenarioAssumptions;
  base: ScenarioAssumptions;
  bull: ScenarioAssumptions;
  probabilities: Record<ScenarioId, number>;
  syncedBaseSnapshot: ScenarioAssumptions;
  customEdited: Record<ScenarioId, boolean>;
}

export interface ScenarioOutcome {
  id: ScenarioId;
  label: string;
  assumptions: ScenarioAssumptions;
  probability: number;
  enterpriseValue: number;
  equityValue: number;
  fairValuePerShare: number;
  upsidePct: number;
  valuation: ValuationResult;
  isValid: boolean;
  invalidReason?: string;
}

export interface ScenarioAnalysisResult {
  outcomes: Record<ScenarioId, ScenarioOutcome>;
  ordered: ScenarioOutcome[];
  probabilitySum: number;
  isProbabilityValid: boolean;
  weightedFairValue: number | null;
  expectedUpsidePct: number | null;
  minFairValue: number;
  maxFairValue: number;
  baseOutOfSync: boolean;
  overrideDisclosure: string | null;
}

export type SensitivityVariableKey =
  | 'wacc'
  | 'terminalGrowth'
  | 'revenueGrowth'
  | 'ebitMargin'
  | 'exitMultiple'
  | 'taxRate'
  | 'capexPctRev'
  | 'daPctRev'
  | 'nwcPctDeltaRev'
  | 'roe'
  | 'retentionRatio';

export type SensitivityGridSize = 3 | 5 | 7;
export type SensitivityDisplayMode = 'fair_value' | 'upside_pct';

export interface AdvancedSensitivityConfig {
  xVar: SensitivityVariableKey;
  yVar: SensitivityVariableKey;
  xStep: number;
  yStep: number;
  gridSize: SensitivityGridSize;
  displayMode: SensitivityDisplayMode;
}

export interface AdvancedSensitivityCell {
  xValue: number;
  yValue: number;
  fairValue: number;
  upsidePct: number;
  isBaseCenter: boolean;
  isPeakUpside: boolean;
  isInvalid: boolean;
  invalidReason?: string;
}

export interface AdvancedSensitivityResult {
  config: AdvancedSensitivityConfig;
  xLabel: string;
  yLabel: string;
  xUnit: '%' | 'x';
  yUnit: '%' | 'x';
  xAxis: number[];
  yAxis: number[];
  cells: AdvancedSensitivityCell[][];
  minPrice: number;
  maxPrice: number;
  validCount: number;
  totalCount: number;
  baseFairValue: number;
  summaryText: string;
  overrideDisclosure: string | null;
}

export type TornadoShockMap = Partial<Record<SensitivityVariableKey, number>>;
export type TornadoUnitMode = 'currency' | 'percent';

export interface TornadoBarItem {
  variable: SensitivityVariableKey;
  label: string;
  unit: '%' | 'x';
  baseInput: number;
  shockMagnitude: number;
  defaultShock: number;
  lowInput: number;
  highInput: number;
  lowValue: number | null;
  highValue: number | null;
  lowInvalidReason?: string;
  highInvalidReason?: string;
  minFairValue: number;
  maxFairValue: number;
  rangeAbs: number;
  rangePct: number;
  lowDeltaCurrency: number | null;
  highDeltaCurrency: number | null;
  lowDeltaPct: number | null;
  highDeltaPct: number | null;
  direction: 'positive' | 'negative' | 'same_side' | 'partial' | 'invalid';
}

export interface TornadoResult {
  baseFairValue: number;
  items: TornadoBarItem[];
  topDriver: TornadoBarItem | null;
  insightText: string;
  overrideDisclosure: string | null;
}

export interface PlainEnglishBlock {
  label: string;
  headline: string;
  detail: string;
  tone?: 'positive' | 'negative' | 'neutral';
}

export type ChartRange = '1D' | '1W' | '1M' | '6M' | '1Y' | '5Y' | 'MAX';

export interface ChartCandle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface PriceChartResponse {
  meta: {
    symbol: string;
    currency: string;
    currencySymbol: string;
    regularMarketPrice: number;
    previousClose: number;
    dayHigh: number;
    dayLow: number;
    fiftyTwoWeekHigh: number;
    fiftyTwoWeekLow: number;
  };
  quotes: ChartCandle[];
}

export interface EntryScorecard {
  signal:
    | 'Attractive Entry Zone'
    | 'Fairly Priced — Watchlist Hold'
    | 'Expensive — Wait for a Pullback'
    | 'High Caution / Speculative';
  signalTone: 'positive' | 'neutral' | 'negative';
  headline: string;
  whatsGood: string[];
  whatsBad: string[];
  blocks: PlainEnglishBlock[];
  disclaimer: string;
}

/* ── Mutual Funds & SIP Projector ─────────────────────────────────────── */

export type MutualFundPlan = 'Direct' | 'Regular' | 'ETF' | 'Global Fund';

export interface MutualFundNavPoint {
  date: string;
  nav: number;
}

export interface MutualFundProfile {
  id: string; // e.g. "AMFI:122639" or "SPY"
  source: 'amfi' | 'yahoo';
  schemeCode?: string;
  symbol: string;
  name: string;
  amc: string;
  category: string;
  plan: MutualFundPlan;
  currency: 'INR' | 'USD' | string;
  currencySymbol: string;
  latestNav: number;
  navDate: string;
  dayChangePct: number;
  cagr1Y: number | null;
  cagr3Y: number | null;
  cagr5Y: number | null;
  history: MutualFundNavPoint[];
  isSeed?: boolean;
  provenance?: DataProvenance;
}

export interface MutualFundSearchItem {
  id: string;
  source: 'amfi' | 'yahoo';
  symbol: string;
  schemeCode?: string;
  name: string;
  sublabel: string;
  plan: MutualFundPlan;
}

export interface SipAssumptions {
  monthlySip: number;
  initialLumpSum: number;
  annualStepUpPct: number;
  horizonYears: number;
  expectedCagrPct: number;
}

export interface SipYearlyPoint {
  year: number;
  label: string;
  invested: number;
  corpus: number;
  wealthGained: number;
}

export interface SipMatrixCell {
  horizonYears: number;
  cagrPct: number;
  finalCorpus: number;
  wealthGained: number;
  isCurrent: boolean;
}

export interface SipProjectionResult {
  totalInvested: number;
  wealthGained: number;
  finalCorpus: number;
  wealthMultiple: number;
  yearlySeries: SipYearlyPoint[];
  horizonAxis: number[];
  cagrAxis: number[];
  matrix: SipMatrixCell[][];
  whatsGood: string[];
  whatsBad: string[];
}

/* ── Crypto Valuation & Scenarios ─────────────────────────────────────── */

export type CryptoScenarioId = 'conservative' | 'base' | 'bull';

export interface CryptoProfile {
  symbol: string; // e.g. "BTC-USD"
  name: string;
  exchange: string;
  currency: string;
  currencySymbol: string;
  spotPrice: number;
  dayChangePct: number;
  marketCap: number;
  fdv: number;
  circulatingSupply: number;
  maxSupply: number | null; // null if uncapped
  volume24h: number;
  athPrice: number;
  drawdownFromAthPct: number; // negative % e.g. -24.5
  week52High: number;
  week52Low: number;
  sparkline: number[];
  isSeed?: boolean;
  lastUpdated?: string;
  provenance?: DataProvenance;
}

export interface CryptoAssumptions {
  scenario: CryptoScenarioId;
  targetMarketCapUsd: number; // in USD billions
  supplyDilutionPct: number; // % of locked supply unlocked (or extra inflation %)
}

export interface CryptoMatrixCell {
  targetMarketCapUsd: number; // USD billions
  supplyDilutionPct: number;
  impliedPrice: number;
  upsidePct: number;
  isCurrent: boolean;
}

export interface CryptoValuationResult {
  impliedPrice: number;
  upsidePct: number;
  impliedFdv: number;
  effectiveSupply: number;
  dilutionDragPct: number;
  circulatingPct: number | null;
  fdvToMcap: number;
  volumeToMcapPct: number;
  mcapAxis: number[]; // USD billions
  dilutionAxis: number[]; // %
  matrix: CryptoMatrixCell[][];
  whatsGood: string[];
  whatsBad: string[];
}

/* ── Live Financial News ──────────────────────────────────────────────── */

export type NewsCategory = 'all' | 'india' | 'global' | 'crypto';

export type NewsTopic =
  | 'EARNINGS'
  | 'MACRO'
  | 'MARKET RISK'
  | 'CRYPTO'
  | 'CORPORATE';

export interface NewsMetricCallout {
  value: string;
  label: string;
}

export interface NewsItem {
  id: string;
  title: string;
  url: string;
  publisher: string;
  publishedAt: string;
  retrievedAt?: string;
  dateUncertain?: boolean;
  category: Exclude<NewsCategory, 'all'>;
  snippet?: string;
  topic?: NewsTopic;
  metrics?: NewsMetricCallout[];
  readMinutes?: number;
  mentionedTickers?: string[];
  relatedTickers?: string[];
  sourceQuality?: number;
}

export interface MarketMoverItem {
  symbol: string;
  name: string;
  workspace: AssetWorkspace;
  price: number;
  currencySymbol: string;
  dayChangePct: number;
  sparkline: number[];
}

export interface MoversResponse {
  gainers: MarketMoverItem[];
  losers: MarketMoverItem[];
  quotesBySymbol: Record<string, MarketMoverItem>;
  fetchedAt: string;
  category?: string;
  segmentLabel?: string;
}
