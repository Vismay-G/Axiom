export type CalendarSubTab =
  | 'overview'
  | 'calendar'
  | 'income'
  | 'actions'
  | 'earnings'
  | 'economic'
  | 'recurring'
  | 'forecast';

export type CalendarViewMode = 'month' | 'week' | 'day' | 'agenda' | 'year';

export type CalendarMarketScope =
  | 'all'
  | 'india'
  | 'us'
  | 'global'
  | 'crypto'
  | 'my_portfolio'
  | 'virtual_portfolio'
  | 'watchlist'
  | 'custom';

export type EventCategory =
  | 'dividend'
  | 'earnings'
  | 'stock_split'
  | 'reverse_split'
  | 'bonus_issue'
  | 'rights_issue'
  | 'buyback'
  | 'merger'
  | 'demerger'
  | 'spinoff'
  | 'delisting'
  | 'symbol_change'
  | 'isin_change'
  | 'scheme_merger'
  | 'face_value_change'
  | 'sip'
  | 'scheduled_purchase'
  | 'scheduled_deposit'
  | 'swp'
  | 'stp'
  | 'interest_payment'
  | 'bond_coupon'
  | 'bond_maturity'
  | 'principal_repayment'
  | 'mf_idcw'
  | 'mf_lockin_expiry'
  | 'mf_exit_load'
  | 'mf_manager_change'
  | 'mf_expense_change'
  | 'mf_mandate_change'
  | 'mf_nfo'
  | 'economic'
  | 'crypto_unlock'
  | 'crypto_upgrade'
  | 'crypto_halving'
  | 'crypto_staking'
  | 'crypto_listing'
  | 'crypto_governance'
  | 'reminder';

export type EventStatus =
  | 'announced'
  | 'scheduled'
  | 'confirmed'
  | 'estimated'
  | 'pending'
  | 'completed'
  | 'received'
  | 'cancelled'
  | 'postponed'
  | 'revised';

export type DataConfidence = 'high' | 'medium' | 'low' | 'manual';

export interface EventRevision {
  revisedAt: string;
  field: string;
  previousValue: string | number | null | undefined;
  newValue: string | number | null | undefined;
  source: string;
  note?: string;
}

export interface FinancialEvent {
  eventId: string;
  providerEventId?: string;
  category: EventCategory;
  instrumentId?: string;
  symbol?: string;
  isin?: string;
  exchange?: string;
  schemeCode?: string;
  issuer?: string;
  sector?: string;
  assetClass?: 'Indian' | 'Foreign' | 'Fund' | 'Crypto' | 'FixedIncome' | 'Macro' | 'Other';
  market: 'india' | 'us' | 'global' | 'crypto';
  announcementDate?: string; // YYYY-MM-DD
  announcementTimestamp?: string; // ISO
  eventDate: string; // Primary display date YYYY-MM-DD
  endDate?: string; // Optional multi-day end date YYYY-MM-DD
  eventTimestamp?: string; // ISO datetime if known
  allDay?: boolean;
  timezone: string;
  exDate?: string;
  recordDate?: string;
  paymentDate?: string;
  effectiveDate?: string;
  applicationDeadline?: string;
  currency: string;
  amountPerUnit?: number;
  totalAmount?: number;
  ratio?: string;
  status: EventStatus;
  title: string;
  description: string;
  source: string;
  sourceUrl?: string;
  retrievedAt: string;
  lastUpdatedAt: string;
  portfolioRelevance: 'held' | 'virtual' | 'watchlist' | 'market' | 'personal';
  confidence: DataConfidence;
  revisions: EventRevision[];
  isManual?: boolean;
  isVirtual?: boolean;
  lifecycleStage?: 'announcement' | 'ex_date' | 'record_date' | 'payment_date' | 'effective_date' | 'event';
  metadata?: Record<string, unknown>;
}

export interface CalendarEventOccurrence {
  occurrenceId: string;
  event: FinancialEvent;
  date: string;
  stageLabel: string;
  stage: NonNullable<FinancialEvent['lifecycleStage']>;
}

export interface DividendMeta {
  symbol: string;
  issuer: string;
  currency: string;
  spotPrice: number | null;
  trailingAnnualDividendRate: number | null;
  indicatedDividendRate: number | null;
  trailingAnnualDividendYieldPct: number | null;
  indicatedDividendYieldPct: number | null;
  exDividendDate: string | null;
  dividendPaymentDate: string | null;
  payoutRatioPct: number | null;
  marketCap: number | null;
  sector: string | null;
}

export interface DividendEntitlementAccountRow {
  account: string;
  eligibleQty: number;
  costBasisPerShare: number | null;
  expectedGross: number;
  status: 'confirmed' | 'estimated' | 'unknown';
  reason: string;
}

export interface DividendEntitlementResult {
  eventId: string;
  symbol: string;
  exDate: string;
  recordDate?: string;
  paymentDate?: string;
  currency: string;
  dividendPerShare: number;
  settlementRule: string;
  eligibleQty: number;
  currentQty: number;
  expectedGrossDividend: number;
  actualReceived: number;
  status: 'received' | 'confirmed' | 'estimated' | 'overdue' | 'unknown';
  isSpecial: boolean;
  accountBreakdown: DividendEntitlementAccountRow[];
  auditNote: string;
}

export interface YieldMetrics {
  symbol: string;
  currency: string;
  spotPrice: number | null;
  trailingRegularAnnualDps: number;
  trailingSpecialAnnualDps: number;
  forwardAnnualDps: number | null;
  avgCostPerShare: number | null;
  trailingYieldPct: number | null;
  forwardYieldPct: number | null;
  yieldOnCostPct: number | null;
  includesSpecialNote: string | null;
}

export type IncomePeriodRange = '1M' | '3M' | '6M' | 'YTD' | 'FYTD' | '1Y' | '3Y' | '5Y' | 'MAX';

export interface IncomeRecord {
  id: string;
  date: string;
  account: string;
  portfolioId: string;
  portfolioName: string;
  isVirtual: boolean;
  symbol: string;
  name: string;
  sector: string;
  assetClass: string;
  currency: string;
  baseCurrency: string;
  incomeType:
    | 'equity_dividend'
    | 'etf_distribution'
    | 'mf_idcw'
    | 'bond_coupon'
    | 'interest'
    | 'reit_distribution'
    | 'invit_distribution'
    | 'staking_reward'
    | 'manual';
  grossBase: number;
  withholdingBase: number;
  netBase: number;
  grossNative: number;
  withholdingNative: number;
  netNative: number;
  fxRate: number | null;
  fxMissing: boolean;
  reinvested: boolean;
  isSpecial?: boolean;
  source: 'ledger' | 'virtual_ledger' | 'manual';
}

export interface IncomeGoal {
  id: string;
  name: string;
  targetMonthlyIncome: number;
  currency: string;
  assumedAnnualYieldPct: number;
  inflationPct: number;
  horizonYears: number;
  createdAt: string;
}

export type RecurrenceFrequency =
  | 'none'
  | 'daily'
  | 'weekly'
  | 'fortnightly'
  | 'monthly'
  | 'quarterly'
  | 'half_yearly'
  | 'annual';

export interface ManualCalendarEvent {
  id: string;
  title: string;
  description: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  time?: string; // HH:MM
  allDay: boolean;
  timezone: string;
  category: EventCategory;
  symbol?: string;
  portfolioId?: string;
  recurrence: RecurrenceFrequency;
  reminderLeadMinutes: number | null; // null = no reminder, 0 = at time, 15, 60, 1440, 4320, 10080
  expectedAmount?: number;
  currency: string;
  notes?: string;
  completedDates: string[];
  skippedDates: string[];
  createdAt: string;
  updatedAt: string;
}

export interface RecurringScheduleItem {
  id: string;
  portfolioId: string;
  portfolioName: string;
  isVirtual: boolean;
  symbol: string;
  displayName: string;
  investmentType:
    | 'mf_sip'
    | 'equity_recurring'
    | 'etf_recurring'
    | 'crypto_dca'
    | 'deposit'
    | 'swp'
    | 'stp'
    | 'virtual_recurring';
  amount: number;
  currency: string;
  frequency: RecurrenceFrequency;
  startDate: string;
  endDate?: string;
  dayOfMonth?: number; // 0 = follow startDate day
  annualStepUpPct: number;
  annualStepUpFixed: number;
  fundingSource: 'external' | 'portfolio_cash';
  status: 'active' | 'paused' | 'ended';
  skippedDates: string[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarPreferences {
  subTab: CalendarSubTab;
  viewMode: CalendarViewMode;
  marketScope: CalendarMarketScope;
  selectedPortfolioId: string; // 'all' | 'real:<id>' | 'virtual:<id>'
  selectedAccount: string; // 'all' | account name
  selectedAssetClass: string; // 'all' | 'Indian' | 'Foreign' | 'Fund' | 'Crypto' | 'FixedIncome'
  selectedExchange: string; // 'all' | 'NSE' | 'BSE' | 'US' | 'GLOBAL' | 'AMFI' | 'CRYPTO'
  selectedCategories: EventCategory[]; // empty = all
  reportingCurrency: 'INR' | 'USD';
  timezone: string;
  dateRangePreset: '30D' | '90D' | '6M' | '1Y' | 'FY' | 'CUSTOM';
  customFrom: string;
  customTo: string;
  reminderDefaultLeadMinutes: number;
  quietStart: string;
  quietEnd: string;
  browserNotifications: boolean;
}

export interface EconomicIndicatorMeta {
  key: string;
  label: string;
  country: 'India' | 'United States' | 'Global';
  unit: 'pct' | 'pp' | 'bps' | 'currency' | 'index' | 'count';
  explanation: string;
}
