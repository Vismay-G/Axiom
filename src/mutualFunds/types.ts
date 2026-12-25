export type MfPlanType = 'Direct' | 'Regular' | 'ETF' | 'Global Fund';

export type MfOptionType =
  | 'Growth'
  | 'IDCW Payout'
  | 'IDCW Reinvestment'
  | 'IDCW'
  | 'Unknown';

export type MfStructure =
  | 'Open-Ended'
  | 'Close-Ended'
  | 'Interval'
  | 'Index Fund'
  | 'ETF'
  | 'Fund of Funds'
  | 'Unknown';

export type MfStatus = 'Active' | 'Discontinued' | 'Merged' | 'Renamed' | 'Unknown';

export type MfCoverageState =
  | 'complete'
  | 'partial'
  | 'stale'
  | 'unavailable'
  | 'pending'
  | 'error';

export type MfBroadCategory =
  | 'Equity'
  | 'Debt'
  | 'Hybrid'
  | 'Solution Oriented'
  | 'Index / ETF'
  | 'International / FoF'
  | 'Gold / Commodity'
  | 'Other';

export interface MfSchemeMetadataOverride {
  schemeFamilyKey: string;
  amfiCode?: string;
  aumCrores?: number | null;
  expenseRatioPct?: number | null;
  exitLoad?: string | null;
  minLumpSum?: number | null;
  minSip?: number | null;
  riskometer?: string | null;
  lockInPeriod?: string | null;
  benchmark?: string | null;
  fundManager?: string | null;
  coManagers?: string[] | null;
  managerStartDate?: string | null;
  managerBackground?: string | null;
  otherManagedSchemes?: string[] | null;
  managerHistory?: Array<{
    name: string;
    startDate: string;
    endDate?: string | null;
    sourceUrl?: string;
  }>;
  investmentObjective?: string | null;
  portfolioTurnoverPct?: number | null;
  inceptionDate?: string | null;
  status?: MfStatus;
  renamedFrom?: string[];
  mergedInto?: string | null;
  terHistory?: Array<{ effectiveDate: string; terPct: number; plan: 'Direct' | 'Regular' }>;
  debtMetrics?: {
    ytmPct?: number | null;
    modifiedDurationYears?: number | null;
    macaulayDurationYears?: number | null;
    averageMaturityYears?: number | null;
    sovereignExposurePct?: number | null;
    effectiveDate?: string;
    sourceLabel?: string;
  } | null;
  sourceLabel: string;
  sourceUrl?: string;
  effectiveDate: string;
  updatedAt: string;
}

export interface MfSchemeMaster {
  id: string; // e.g. "AMFI:122639"
  schemeCode: string;
  schemeName: string; // Official raw name
  displayName: string; // Clean human-readable name (never raw AMFI code)
  amc: string;
  isinGrowth: string | null;
  isinReinvest: string | null;
  schemeFamilyKey: string; // Verified base family linking Direct/Regular/Growth/IDCW
  plan: MfPlanType;
  option: MfOptionType;
  broadCategory: MfBroadCategory;
  category: string;
  subcategory: string;
  structure: MfStructure;
  inceptionDate: string | null;
  status: MfStatus;
  benchmark: string | null;
  fundManager: string | null;
  aumCrores: number | null;
  expenseRatioPct: number | null;
  exitLoad: string | null;
  minLumpSum: number | null;
  minSip: number | null;
  riskometer: string | null;
  lockInPeriod: string | null;
  latestNav: number | null;
  navDate: string | null;
  currency: string;
  currencySymbol: string;
  source: 'amfi' | 'yahoo' | 'local';
  sourceUrl?: string;
  lastUpdated: string;
}

export interface MfDataCoverage {
  schemeIdentification: MfCoverageState;
  navHistory: MfCoverageState;
  navFromDate: string | null;
  navToDate: string | null;
  navObservations: number;
  benchmark: MfCoverageState;
  holdingsDisclosure: MfCoverageState;
  holdingsDate: string | null;
  holdingsAgeDays: number | null;
  holdingsResolvedWeightPct: number | null;
  holdingsUnresolvedWeightPct: number | null;
  expenseRatio: MfCoverageState;
  expenseRatioDate: string | null;
  fundManager: MfCoverageState;
  fundManagerDate: string | null;
  providerStatus: 'live' | 'cached' | 'delayed' | 'offline' | 'error';
  providerLabel: string;
  lastRefreshAt: string;
  missingFields: string[];
  notes: string[];
}

export type MfHoldingAssetClass =
  | 'Domestic equity'
  | 'International equity'
  | 'Corporate debt'
  | 'Government securities'
  | 'Treasury bill'
  | 'Commercial paper'
  | 'Certificate of deposit'
  | 'REIT'
  | 'InvIT'
  | 'ETF'
  | 'Mutual fund units'
  | 'Gold'
  | 'Cash'
  | 'TREPS / Reverse repo'
  | 'Net receivables'
  | 'Money market'
  | 'Derivatives'
  | 'Other investments';

export interface MfHoldingItem {
  id: string;
  instrumentName: string;
  issuer: string;
  isin: string | null;
  validIsin: boolean;
  canonicalId: string; // Verified ISIN or canonical symbol/name fallback
  resolvedSymbol: string | null; // e.g. HDFCBANK.NS or AMZN or AMFI:119827
  exchange: string | null;
  assetClass: MfHoldingAssetClass;
  industry: string | null;
  sector: string;
  country: string;
  currency: string;
  quantity: number | null;
  marketValue: number; // Accounting market value in snapshot currency
  weightPct: number; // Percentage of net assets (0..100)
  rating: string | null;
  maturity: string | null;
  marketCapBucket?: 'Large Cap' | 'Mid Cap' | 'Small Cap' | 'Unknown';
  isDerivative: boolean;
  derivativeNotional?: number | null;
  isCashEquivalent: boolean;
  isNestedFund: boolean;
  nestedSchemeFamilyKey?: string | null;
  resolutionConfidence: 'verified_isin' | 'exact_symbol' | 'manual' | 'unresolved';
  sourceLine?: number;
}

export interface MfPortfolioSnapshot {
  id: string;
  schemeFamilyKey: string;
  schemeCode?: string;
  schemeName: string;
  amc?: string;
  snapshotDate: string; // YYYY-MM-DD effective date
  publicationDate: string | null; // YYYY-MM-DD if known; null triggers conservative replay rule
  retrievedAt: string;
  currency: string;
  sourceName: string;
  sourceFormat: 'xlsx' | 'xls' | 'csv' | 'tsv' | 'pdf' | 'manual' | 'fixture';
  sourceReference: string;
  publishedTotalValue: number | null;
  detectedTotalValue: number;
  reconciliationDiff: number | null;
  reconciliationTolerance: number | null;
  isReconciled: boolean;
  publishedWeightTotalPct: number | null;
  detectedWeightTotalPct: number;
  resolvedWeightPct: number;
  unresolvedWeightPct: number;
  cashWeightPct: number;
  derivativeNotionalTotal: number;
  holdings: MfHoldingItem[];
  warnings: string[];
  notes?: string;
}

export type MfOverlapScope = 'total' | 'equity' | 'debt' | 'issuer' | 'sector';

export interface MfSharedSecurity {
  key: string;
  instrumentName: string;
  isin: string | null;
  resolvedSymbol: string | null;
  sector: string;
  assetClass: string;
  weightA: number; // % in fund A (scope-adjusted or total-asset basis)
  weightB: number; // % in fund B
  overlapWeight: number; // min(weightA, weightB)
  rawWeightA: number; // % of total fund assets A
  rawWeightB: number; // % of total fund assets B
}

export interface MfOverlapResult {
  fundA: { id: string; name: string; snapshotDate: string | null; coveragePct: number };
  fundB: { id: string; name: string; snapshotDate: string | null; coveragePct: number };
  scope: MfOverlapScope;
  includeCash: boolean;
  basisLabel: string; // e.g. "% of total fund assets" or "% of equity sleeve"
  weightedOverlapPct: number; // Confirmed sum of min(wA, wB)
  possibleAdditionalOverlapPct: number; // Bounded by min(uncoveredA, uncoveredB)
  jaccardSimilarityPct: number; // shared / union * 100
  sharedCount: number;
  uniqueACount: number;
  uniqueBCount: number;
  totalComparableCount: number;
  sharedSecurities: MfSharedSecurity[];
  uniqueA: MfHoldingItem[];
  uniqueB: MfHoldingItem[];
  sharedSectors: Array<{ sector: string; weightA: number; weightB: number; overlapWeight: number }>;
  sharedIssuers: Array<{ issuer: string; weightA: number; weightB: number; overlapWeight: number }>;
  dateMismatchDays: number | null;
  warnings: string[];
  dataCoverageStatus: MfCoverageState;
}

export interface LookThroughSourcePath {
  path: string[]; // e.g. ["Direct"] or ["Fund A", "ETF B"]
  sourceLabel: string;
  sourceType: 'direct' | 'fund' | 'nested_fund' | 'unresolved_fund';
  marketValue: number;
  effectiveWeightPct: number;
  fundWeightPct?: number;
  snapshotDate?: string | null;
  depth: number;
}

export interface LookThroughExposureRow {
  canonicalId: string;
  instrumentName: string;
  issuer: string;
  isin: string | null;
  resolvedSymbol: string | null;
  assetClass: string;
  sector: string;
  industry: string | null;
  country: string;
  currency: string;
  marketCapBucket: string;
  directValue: number;
  indirectValue: number;
  totalValue: number;
  effectiveWeightPct: number;
  directWeightPct: number;
  contributingFundsCount: number;
  largestSource: string;
  coverageStatus: 'direct' | 'disclosed' | 'unresolved' | 'mixed';
  isEstimated: boolean;
  sources: LookThroughSourcePath[];
}

export interface LookThroughDiversificationMetrics {
  holdingCount: number;
  largestPositionPct: number;
  largestPositionName: string;
  top5ConcentrationPct: number;
  top10ConcentrationPct: number;
  hhi: number; // 0..1
  effectiveHoldings: number;
  sectorConcentration: Array<{ sector: string; value: number; weightPct: number }>;
  countryConcentration: Array<{ country: string; value: number; weightPct: number }>;
  assetClassConcentration: Array<{ assetClass: string; value: number; weightPct: number }>;
  currencyConcentration: Array<{ currency: string; value: number; weightPct: number }>;
  marketCapConcentration: Array<{ bucket: string; value: number; weightPct: number }>;
}

export interface LookThroughResult {
  valuationDate: string;
  totalPortfolioValue: number;
  coveredValue: number;
  uncoveredValue: number;
  reconciledTotalValue: number;
  reconciliationDiff: number;
  hasEstimatedExposure: boolean;
  oldestDisclosureDate: string | null;
  newestDisclosureDate: string | null;
  maxDisclosureAgeDays: number | null;
  rows: LookThroughExposureRow[];
  directMetrics: LookThroughDiversificationMetrics;
  lookThroughMetrics: LookThroughDiversificationMetrics;
  observations: Array<{
    text: string;
    metric: string;
    severity: 'info' | 'notice';
    category: 'overlap' | 'sector' | 'concentration' | 'coverage' | 'freshness';
  }>;
  warnings: string[];
  cyclesDetected: string[];
}

export type HoldingChangeStatus =
  | 'New'
  | 'Exited'
  | 'Qty Increased'
  | 'Qty Decreased'
  | 'Weight Changed Only'
  | 'Unchanged'
  | 'Possible Corporate Action';

export interface MonthlyHoldingChange {
  canonicalId: string;
  instrumentName: string;
  isin: string | null;
  resolvedSymbol: string | null;
  sector: string;
  assetClass: string;
  prevQty: number | null;
  currQty: number | null;
  qtyChange: number | null;
  qtyChangePct: number | null;
  prevWeightPct: number;
  currWeightPct: number;
  weightChangePp: number;
  prevValue: number;
  currValue: number;
  status: HoldingChangeStatus;
  attributionNote: string;
}

export interface MonthlySnapshotDiff {
  schemeFamilyKey: string;
  prevDate: string;
  currDate: string;
  prevCashWeightPct: number;
  currCashWeightPct: number;
  cashChangePp: number;
  prevTop10Pct: number;
  currTop10Pct: number;
  top10ChangePp: number;
  newEntries: MonthlyHoldingChange[];
  exits: MonthlyHoldingChange[];
  qtyIncreases: MonthlyHoldingChange[];
  qtyDecreases: MonthlyHoldingChange[];
  weightOnlyChanges: MonthlyHoldingChange[];
  allChanges: MonthlyHoldingChange[];
  sectorRotation: Array<{
    sector: string;
    prevWeightPct: number;
    currWeightPct: number;
    changePp: number;
  }>;
  warnings: string[];
}

export interface RollingReturnPoint {
  date: string;
  startDate: string;
  fundReturnPct: number;
  benchmarkReturnPct: number | null;
  excessPp: number | null;
}

export interface RollingReturnBucket {
  label: string;
  minPct: number;
  maxPct: number;
  count: number;
  frequencyPct: number;
}

export interface RollingReturnStats {
  windowLabel: string;
  windowMonths: number;
  windowDays: number;
  annualized: boolean;
  observationCount: number;
  fromDate: string | null;
  toDate: string | null;
  meanPct: number | null;
  medianPct: number | null;
  maxPct: number | null;
  minPct: number | null;
  stdDevPct: number | null;
  positivePct: number | null;
  negativePct: number | null;
  benchmarkOutperformancePct: number | null;
  thresholdBeatPct: number | null;
  thresholdPct: number;
  points: RollingReturnPoint[];
  histogram: RollingReturnBucket[];
  methodologyNote: string;
}

export interface ExpenseDragInput {
  initialInvestment: number;
  monthlySip: number;
  annualStepUpPct: number;
  grossAnnualReturnPct: number;
  directTerPct: number;
  regularTerPct: number;
  horizonYears: number;
  contributionTiming: 'beginning' | 'end';
  terSchedule?: Array<{ effectiveYear: number; directTerPct: number; regularTerPct: number }>;
}

export interface ExpenseDragYear {
  year: number;
  contributions: number;
  grossValue: number;
  directValue: number;
  regularValue: number;
  directExpensesPaid: number;
  regularExpensesPaid: number;
  directLostCompounding: number;
  regularLostCompounding: number;
  wealthGap: number; // Direct - Regular
}

export interface ExpenseDragResult {
  totalContributions: number;
  grossFinalValue: number;
  directFinalValue: number;
  regularFinalValue: number;
  directExpensesDeducted: number;
  regularExpensesDeducted: number;
  directLostCompounding: number;
  regularLostCompounding: number;
  wealthDifference: number; // Direct - Regular
  directEffectiveAnnualReturnPct: number;
  regularEffectiveAnnualReturnPct: number;
  annualImpactGapPct: number;
  yearly: ExpenseDragYear[];
  methodologyNote: string;
}

export interface DirectVsRegularComparisonResult {
  directScheme: { id: string; name: string; latestNav: number | null; navDate: string | null; terPct: number | null };
  regularScheme: { id: string; name: string; latestNav: number | null; navDate: string | null; terPct: number | null };
  fromDate: string | null;
  toDate: string | null;
  totalContributions: number;
  directFinalValue: number | null;
  regularFinalValue: number | null;
  directGain: number | null;
  regularGain: number | null;
  directXirrPct: number | null;
  regularXirrPct: number | null;
  directAnnualizedPct: number | null;
  regularAnnualizedPct: number | null;
  wealthDifference: number | null;
  cagrDiffPp: number | null;
  isHistorical: boolean;
  warnings: string[];
  switchDisclosure: string;
}

export interface SipInstallmentRow {
  installmentNo: number;
  scheduledDate: string;
  actualNavDate: string;
  amount: number;
  nav: number;
  charge: number;
  netInvested: number;
  units: number;
  cumulativeUnits: number;
  cumulativeInvested: number;
  marketValue: number;
  status: 'Executed' | 'Skipped' | 'Paused' | 'Redemption' | 'Missing NAV';
}

export interface SipAnalysisSummary {
  totalInstallments: number;
  totalInvested: number;
  totalRedeemed: number;
  totalCharges: number;
  unitsAccumulated: number;
  avgAcquisitionCost: number | null;
  latestNav: number;
  latestNavDate: string;
  currentValue: number;
  absoluteProfit: number;
  absoluteReturnPct: number | null;
  xirrPct: number | null;
  benchmarkEquivalentValue: number | null;
  benchmarkXirrPct: number | null;
  maxDrawdownPct: number | null;
  installments: SipInstallmentRow[];
  series: Array<{ date: string; invested: number; value: number; benchmark?: number | null }>;
}

export interface MfInsight {
  id: string;
  title: string;
  detail: string;
  metric: string;
  calculatedAt: string;
  coverage: string;
  period: string;
  targetTab?: string;
}

export interface ScreenerPreset {
  id: string;
  name: string;
  createdAt: string;
  filters: {
    query: string;
    broadCategory: string;
    category: string;
    plan: string;
    option: string;
    minAum: string;
    maxTer: string;
    minAgeYears: string;
    maxMinSip: string;
    riskometer: string;
    sortBy: string;
    sortDir: 'asc' | 'desc';
  };
}
