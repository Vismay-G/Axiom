import type { ManualCalendarEvent } from '../calendar/types';
import type {
  AssetWorkspace,
  DcfAssumptions,
  ScheduleOverrides,
  TickerProfile,
  ValuationResult,
  WaccInputs,
} from '../types/valuation';
import { canonicalInstrumentId, makeId } from './watchlists';
import type {
  ActivityEventCategory,
  ActivityTimelineEvent,
  ResearchProfile,
  SavedModelVersion,
  SavedValuationModel,
} from './types';

export const ENGINE_VERSION = 'v4.0.0';

export function createEmptyResearchProfile(
  instrumentId: string,
  symbol: string,
  name: string,
  assetClass: AssetWorkspace,
): ResearchProfile {
  return {
    instrumentId: canonicalInstrumentId(instrumentId),
    symbol,
    name,
    assetClass,
    status: 'Unreviewed',
    conviction: null,
    targetEntryPrice: null,
    personalFairValue: null,
    targetExitPrice: null,
    horizon: '',
    thesis: '',
    keyRisks: '',
    rationale: '',
    nextReviewDate: null,
    syncReviewToCalendar: true,
    preferredModelId: null,
    updatedAt: new Date().toISOString(),
  };
}

export function researchProfilesToCalendarEvents(
  profiles: ResearchProfile[],
): ManualCalendarEvent[] {
  const events: ManualCalendarEvent[] = [];
  for (const p of profiles) {
    if (!p.syncReviewToCalendar || !p.nextReviewDate) continue;
    events.push({
      id: `research_review_${p.instrumentId}`,
      title: `Review ${p.symbol} thesis`,
      description: p.thesis
        ? p.thesis.slice(0, 180)
        : `Scheduled personal research review for ${p.name} (${p.status}).`,
      startDate: p.nextReviewDate,
      endDate: p.nextReviewDate,
      allDay: true,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      category: 'reminder',
      symbol: p.symbol,
      recurrence: 'none',
      reminderLeadMinutes: 1440,
      currency: p.assetClass === 'indian_stocks' || p.assetClass === 'mutual_funds' ? 'INR' : 'USD',
      notes: p.keyRisks || undefined,
      completedDates: [],
      skippedDates: [],
      createdAt: p.updatedAt,
      updatedAt: p.updatedAt,
    });
  }
  return events;
}

export function createSavedValuationModel(params: {
  ticker: TickerProfile;
  name: string;
  description?: string;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  overrides: ScheduleOverrides;
  valuation: ValuationResult;
  isPreferred?: boolean;
}): SavedValuationModel {
  const now = new Date().toISOString();
  const valuationDate = now.slice(0, 10);
  const firstVersion: SavedModelVersion = {
    version: 1,
    savedAt: now,
    note: 'Initial saved snapshot',
    assumptions: { ...params.assumptions },
    waccInputs: { ...params.waccInputs },
    overrides: { ...params.overrides },
    calculatedFairValue: params.valuation.bridge.intrinsicPerShare,
    spotPriceAtValuation: params.ticker.spotPrice,
    impliedUpsidePct: params.valuation.upsidePct,
    effectiveDiscountRate: params.valuation.effectiveDiscountRate,
  };
  return {
    id: makeId('mdl'),
    instrumentId: canonicalInstrumentId(params.ticker.symbol),
    name: params.name.trim() || 'Base Case',
    description: params.description?.trim() || undefined,
    modelType: params.valuation.methodology,
    currency: params.ticker.currency,
    currencySymbol: params.ticker.currencySymbol,
    valuationDate,
    engineVersion: ENGINE_VERSION,
    assumptions: { ...params.assumptions },
    waccInputs: { ...params.waccInputs },
    overrides: { ...params.overrides },
    snapshotSpotPrice: params.ticker.spotPrice,
    calculatedFairValue: params.valuation.bridge.intrinsicPerShare,
    effectiveDiscountRate: params.valuation.effectiveDiscountRate,
    impliedUpsidePct: params.valuation.upsidePct,
    historicalRefSummary: {
      ltmRevenue: params.ticker.ltmRevenue,
      ltmEbit: params.ticker.ltmEbit,
      ltmNetIncome: params.ticker.ltmNetIncome,
      totalDebt: params.ticker.totalDebt,
      cashAndInvestments: params.ticker.cashAndInvestments,
      dilutedShares: params.ticker.dilutedShares,
    },
    isPreferred: Boolean(params.isPreferred),
    archived: false,
    linkedNoteIds: [],
    versions: [firstVersion],
    createdAt: now,
    updatedAt: now,
  };
}

export function appendModelVersion(
  model: SavedValuationModel,
  params: {
    assumptions: DcfAssumptions;
    waccInputs: WaccInputs;
    overrides: ScheduleOverrides;
    valuation: ValuationResult;
    spotPrice: number;
    note?: string;
  },
): SavedValuationModel {
  const now = new Date().toISOString();
  const nextVersionNum = (model.versions[model.versions.length - 1]?.version ?? 0) + 1;
  const entry: SavedModelVersion = {
    version: nextVersionNum,
    savedAt: now,
    note: params.note,
    assumptions: { ...params.assumptions },
    waccInputs: { ...params.waccInputs },
    overrides: { ...params.overrides },
    calculatedFairValue: params.valuation.bridge.intrinsicPerShare,
    spotPriceAtValuation: params.spotPrice,
    impliedUpsidePct: params.valuation.upsidePct,
    effectiveDiscountRate: params.valuation.effectiveDiscountRate,
  };
  return {
    ...model,
    valuationDate: now.slice(0, 10),
    assumptions: { ...params.assumptions },
    waccInputs: { ...params.waccInputs },
    overrides: { ...params.overrides },
    snapshotSpotPrice: params.spotPrice,
    calculatedFairValue: params.valuation.bridge.intrinsicPerShare,
    effectiveDiscountRate: params.valuation.effectiveDiscountRate,
    impliedUpsidePct: params.valuation.upsidePct,
    versions: [...model.versions, entry],
    updatedAt: now,
  };
}

export interface ModelAssumptionDiffItem {
  label: string;
  valueA: string;
  valueB: string;
  changed: boolean;
}

export function compareTwoModels(
  a: SavedValuationModel,
  b: SavedValuationModel,
): ModelAssumptionDiffItem[] {
  const fmtPct = (v: number) => `${v.toFixed(2)}%`;
  const rows: Array<{ label: string; a: string; b: string }> = [
    { label: 'Model Type', a: a.modelType === 'residual_income' ? 'Residual Income' : 'FCFF DCF', b: b.modelType === 'residual_income' ? 'Residual Income' : 'FCFF DCF' },
    { label: a.modelType === 'residual_income' ? 'Book Growth' : 'Revenue Growth', a: fmtPct(a.assumptions.revenueGrowth), b: fmtPct(b.assumptions.revenueGrowth) },
    { label: a.modelType === 'residual_income' ? 'ROE' : 'EBIT Margin', a: fmtPct(a.modelType === 'residual_income' ? a.assumptions.roe : a.assumptions.ebitMargin), b: fmtPct(b.modelType === 'residual_income' ? b.assumptions.roe : b.assumptions.ebitMargin) },
    { label: a.modelType === 'residual_income' ? 'Cost of Equity' : 'WACC', a: fmtPct(a.effectiveDiscountRate), b: fmtPct(b.effectiveDiscountRate) },
    { label: 'Terminal Growth', a: fmtPct(a.assumptions.terminalGrowth), b: fmtPct(b.assumptions.terminalGrowth) },
    { label: 'Forecast Horizon', a: `${a.assumptions.horizonYears}Y`, b: `${b.assumptions.horizonYears}Y` },
    { label: 'Fair Value', a: `${a.currencySymbol}${a.calculatedFairValue.toFixed(2)}`, b: `${b.currencySymbol}${b.calculatedFairValue.toFixed(2)}` },
    { label: 'Spot at Save', a: `${a.currencySymbol}${a.snapshotSpotPrice.toFixed(2)}`, b: `${b.currencySymbol}${b.snapshotSpotPrice.toFixed(2)}` },
    { label: 'Implied Upside', a: `${a.impliedUpsidePct >= 0 ? '+' : ''}${a.impliedUpsidePct.toFixed(1)}%`, b: `${b.impliedUpsidePct >= 0 ? '+' : ''}${b.impliedUpsidePct.toFixed(1)}%` },
  ];
  return rows.map((r) => ({
    label: r.label,
    valueA: r.a,
    valueB: r.b,
    changed: r.a !== r.b,
  }));
}

export function createActivityEvent(params: {
  instrumentId: string;
  category: ActivityEventCategory;
  title: string;
  detail?: string;
  source?: 'personal' | 'market';
  dedupKey?: string;
  timestamp?: string;
  linkTarget?: ActivityTimelineEvent['linkTarget'];
}): ActivityTimelineEvent {
  const ts = params.timestamp || new Date().toISOString();
  const id = params.dedupKey
    ? `act_${canonicalInstrumentId(params.instrumentId)}_${params.dedupKey}`
    : makeId('act');
  return {
    id,
    dedupKey: params.dedupKey,
    instrumentId: canonicalInstrumentId(params.instrumentId),
    category: params.category,
    title: params.title,
    detail: params.detail,
    timestamp: ts,
    source: params.source || 'personal',
    linkTarget: params.linkTarget,
  };
}

export function appendActivityDeduped(
  events: ActivityTimelineEvent[],
  next: ActivityTimelineEvent,
  maxItems = 500,
): ActivityTimelineEvent[] {
  const exists = events.some(
    (e) =>
      e.id === next.id ||
      (Boolean(next.dedupKey) &&
        e.dedupKey === next.dedupKey &&
        e.instrumentId === next.instrumentId),
  );
  if (exists) return events;
  return [next, ...events]
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, maxItems);
}
