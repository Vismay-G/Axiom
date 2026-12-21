import type {
  AnalysisSubTab,
  AssetScenarioState,
  AssetWorkspace,
  CryptoAssumptions,
  CryptoProfile,
  CryptoValuationResult,
  DataFreshnessState,
  DcfAssumptions,
  MutualFundProfile,
  ScheduleOverrides,
  SipAssumptions,
  SipProjectionResult,
  TickerProfile,
  TornadoShockMap,
  ValuationMethodology,
  ValuationResult,
  WaccInputs,
} from '../../types/valuation';

export type DataClassification =
  | 'REPORTED'
  | 'CALCULATED'
  | 'ESTIMATED'
  | 'INTERPRETED'
  | 'UNAVAILABLE';

export type SnapshotAssetCategory =
  | 'indian_equity'
  | 'global_equity'
  | 'bank_nbfc'
  | 'etf'
  | 'mutual_fund'
  | 'crypto';

export type AssessmentTone =
  | 'positive'
  | 'negative'
  | 'neutral'
  | 'caution'
  | 'unavailable';

export interface SnapshotClaim {
  id: string;
  text: string;
  dataKind: DataClassification;
  evidenceRefs: string[];
  reportingPeriod?: string;
  provider?: string;
}

export interface SnapshotAssessmentCard {
  id: 'health' | 'growth' | 'profitability' | 'valuation';
  title: string;
  assessment: string;
  tone: AssessmentTone;
  supportingMetric: string;
  comparisonValue?: string;
  shortExplanation: string;
  whyDetail: string;
  reportingPeriod: string;
  provider: string;
  observationTimestamp: string;
  dataKind: DataClassification;
  dataQuality: DataFreshnessState;
  evidenceRefs: string[];
}

export interface SnapshotPoint {
  id: string;
  title: string;
  summary: string;
  dataKind: DataClassification;
  reportingPeriod: string;
  evidenceRefs: string[];
  underlyingNumbers: Array<{ label: string; value: string }>;
}

export interface MoneyBreakdown {
  currencySymbol: string;
  baseUnit: number; // 100
  revenueFormatted: string;
  netProfitPer100: number | null;
  operatingProfitPer100: number | null;
  reinvestmentPer100: number | null;
  reinvestmentEstimated: boolean;
  isLoss: boolean;
  headline: string;
  explanation: string;
  reportingPeriod: string;
  dataKind: DataClassification;
}

export interface SnapshotValuationBlock {
  status: 'valid' | 'suppressed' | 'not_applicable';
  suppressionReason?: string;
  methodologyLabel: string;
  methodology?: ValuationMethodology;
  currentPrice: number;
  currentPriceFormatted: string;
  estimatedValue: number | null;
  estimatedValueFormatted: string | null;
  differencePct: number | null;
  differencePerShareFormatted: string | null;
  positionVerdict: string;
  hasCustomAssumptions: boolean;
  customAssumptionNotes: string[];
  keyAssumptions: Array<{ label: string; value: string; note?: string }>;
  calculationTimestamp: string;
  howCalculated: string;
  whatCouldChange: string[];
  disclaimer: string;
  dataKind: DataClassification;
}

export interface TrustTransparencyInfo {
  freshnessState: DataFreshnessState;
  freshnessLabel: string;
  freshnessDetail: string;
  marketDataProvider: string;
  financialStatementProvider: string;
  reportingPeriod: string;
  marketObservationTime: string;
  apiRetrievalTime: string;
  modelCalculationTime: string;
  methodology: string;
  reportedFields: string[];
  estimatedFields: string[];
  unavailableFields: string[];
  assumptionsSummary: Array<{ label: string; value: string }>;
  sourceLinks: Array<{ label: string; url: string }>;
}

export interface SnapshotValuationInsightItem {
  id: 'implied_growth' | 'scenario_range' | 'prob_weighted' | 'top_driver';
  label: string;
  value: string;
  sublabel: string;
  targetTab: AnalysisSubTab;
}

export interface SnapshotValuationInsightsBlock {
  available: boolean;
  items: SnapshotValuationInsightItem[];
}

export interface EquitySnapshotModel {
  kind: 'equity';
  workspace: Extract<AssetWorkspace, 'indian_stocks' | 'global_stocks'>;
  category: SnapshotAssetCategory;
  symbol: string;
  name: string;
  exchange: string;
  sector: string;
  industry: string;
  currency: string;
  currencySymbol: string;
  spotPrice: number;
  spotPriceFormatted: string;
  dayChangePct: number;
  lastTimestampLabel: string;
  isDelayedQuote: boolean;
  summaryClaims: SnapshotClaim[];
  summaryWordCount: number;
  assessmentCards: SnapshotAssessmentCard[];
  moneyBreakdown: MoneyBreakdown | null;
  bankNotice: string | null;
  valuation: SnapshotValuationBlock;
  valuationInsights: SnapshotValuationInsightsBlock;
  strengths: SnapshotPoint[];
  risks: SnapshotPoint[];
  trust: TrustTransparencyInfo;
  rawTicker: TickerProfile;
  rawValuation: ValuationResult;
  rawAssumptions: DcfAssumptions;
  rawWacc: WaccInputs;
  rawOverrides: ScheduleOverrides;
  rawScenarioState?: AssetScenarioState;
  rawTornadoShocks?: TornadoShockMap;
}

export interface FundGrowthIllustration {
  available: boolean;
  baseAmount: number;
  baseAmountFormatted: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  startNav: number;
  endNav: number;
  endingValue: number | null;
  endingValueFormatted: string | null;
  returnPct: number | null;
  explanation: string;
  dataKind: DataClassification;
}

export interface FundSnapshotModel {
  kind: 'fund';
  workspace: 'mutual_funds';
  category: 'mutual_fund' | 'etf';
  id: string;
  symbol: string;
  name: string;
  amc: string;
  fundCategory: string;
  plan: MutualFundProfile['plan'];
  currency: string;
  currencySymbol: string;
  latestNav: number;
  latestNavFormatted: string;
  navDate: string;
  dayChangePct: number;
  summaryClaims: SnapshotClaim[];
  performance: Array<{
    period: '1Y' | '3Y' | '5Y';
    cagrPct: number | null;
    formatted: string;
    dataKind: DataClassification;
  }>;
  growthIllustration: FundGrowthIllustration;
  termsExplained: Array<{ term: string; explanation: string }>;
  strengths: SnapshotPoint[];
  risks: SnapshotPoint[];
  futureDataRequirements: string[];
  trust: TrustTransparencyInfo;
  rawFund: MutualFundProfile;
  rawSip: SipAssumptions;
  rawProjection: SipProjectionResult;
}

export interface CryptoSnapshotModel {
  kind: 'crypto';
  workspace: 'crypto';
  category: 'crypto';
  symbol: string;
  name: string;
  currency: string;
  currencySymbol: string;
  spotPrice: number;
  spotPriceFormatted: string;
  dayChangePct: number;
  lastTimestampLabel: string;
  summaryClaims: SnapshotClaim[];
  keyMetrics: Array<{
    id: string;
    label: string;
    value: string;
    plainExplanation: string;
    dataKind: DataClassification;
    evidenceRef: string;
  }>;
  scenarios: Array<{
    id: 'conservative' | 'base' | 'bull';
    label: string;
    targetMarketCapFormatted: string;
    supplyDilutionPct: number;
    impliedPriceFormatted: string;
    changeFromSpotPct: number;
    note: string;
  }>;
  strengths: SnapshotPoint[];
  risks: SnapshotPoint[];
  termsExplained: Array<{ term: string; explanation: string }>;
  trust: TrustTransparencyInfo;
  rawToken: CryptoProfile;
  rawAssumptions: CryptoAssumptions;
  rawValuation: CryptoValuationResult;
}

export type SnapshotModel =
  | EquitySnapshotModel
  | FundSnapshotModel
  | CryptoSnapshotModel;
