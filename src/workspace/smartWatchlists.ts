import { makeId } from './watchlists';
import type {
  CustomWatchlist,
  SmartEvaluatedCandidate,
  SmartEvaluationSummary,
  SmartMatchResult,
  SmartRuleCondition,
  SmartRuleField,
  SmartRuleGroup,
  SmartRuleOperator,
  SmartWatchlist,
} from './types';

export const SMART_WATCHLISTS_KEY = 'axiom_smart_watchlists_v1';

export interface SmartFieldMeta {
  field: SmartRuleField;
  label: string;
  type: 'number' | 'string' | 'boolean' | 'days';
  unit?: string;
}

export const SMART_RULE_FIELDS: readonly SmartFieldMeta[] = [
  { field: 'spotPrice', label: 'Current Price', type: 'number' },
  { field: 'marketCap', label: 'Market Cap ($B)', type: 'number', unit: 'B' },
  { field: 'dayChangePct', label: 'Daily Change %', type: 'number', unit: '%' },
  { field: 'weeklyReturnPct', label: 'Weekly Return %', type: 'number', unit: '%' },
  { field: 'monthlyReturnPct', label: 'Monthly Return %', type: 'number', unit: '%' },
  { field: 'peRatio', label: 'P/E Ratio', type: 'number', unit: 'x' },
  { field: 'pbRatio', label: 'P/B Ratio', type: 'number', unit: 'x' },
  { field: 'roePct', label: 'ROE %', type: 'number', unit: '%' },
  { field: 'rocePct', label: 'ROCE %', type: 'number', unit: '%' },
  { field: 'debtToEquity', label: 'Debt-to-Equity', type: 'number', unit: 'x' },
  { field: 'dividendYieldPct', label: 'Dividend Yield %', type: 'number', unit: '%' },
  { field: 'priceVsFairValuePct', label: 'Price vs Saved Fair Value %', type: 'number', unit: '%' },
  { field: 'distFrom52wHighPct', label: 'Distance from 52W High %', type: 'number', unit: '%' },
  { field: 'distFrom52wLowPct', label: 'Distance from 52W Low %', type: 'number', unit: '%' },
  { field: 'relativeVolume', label: 'Relative Volume', type: 'number', unit: 'x' },
  { field: 'activityScore', label: 'Activity Score', type: 'number' },
  { field: 'sentimentScore', label: 'News Sentiment', type: 'number' },
  { field: 'upcomingEarningsDays', label: 'Upcoming Earnings (Days)', type: 'days', unit: 'd' },
  { field: 'upcomingDividendDays', label: 'Upcoming Dividend (Days)', type: 'days', unit: 'd' },
  { field: 'conviction', label: 'Personal Conviction', type: 'number' },
  { field: 'researchStatus', label: 'Research Status', type: 'string' },
  { field: 'assetClass', label: 'Asset Class', type: 'string' },
  { field: 'exchange', label: 'Exchange', type: 'string' },
  { field: 'sector', label: 'Sector', type: 'string' },
  { field: 'industry', label: 'Industry', type: 'string' },
  { field: 'country', label: 'Country', type: 'string' },
  { field: 'inPortfolio', label: 'In Portfolio', type: 'boolean' },
];

export const SMART_OPERATORS: ReadonlyArray<{ value: SmartRuleOperator; label: string }> = [
  { value: 'gt', label: 'Greater than' },
  { value: 'lt', label: 'Less than' },
  { value: 'eq', label: 'Equal to' },
  { value: 'between', label: 'Between' },
  { value: 'contains', label: 'Contains' },
  { value: 'available', label: 'Is available' },
  { value: 'unavailable', label: 'Is unavailable' },
  { value: 'within_days', label: 'Within next N days' },
];

const FIELD_LABEL = new Map<SmartRuleField, string>(
  SMART_RULE_FIELDS.map((f) => [f.field, f.label]),
);

function getCandidateFieldValue(
  candidate: SmartEvaluatedCandidate,
  field: SmartRuleField,
): string | number | boolean | null | undefined {
  switch (field) {
    case 'spotPrice':
      return candidate.spotPrice;
    case 'marketCap':
      return candidate.marketCap;
    case 'dayChangePct':
      return candidate.dayChangePct;
    case 'weeklyReturnPct':
      return candidate.weeklyReturnPct;
    case 'monthlyReturnPct':
      return candidate.monthlyReturnPct;
    case 'peRatio':
      return candidate.peRatio;
    case 'pbRatio':
      return candidate.pbRatio;
    case 'roePct':
      return candidate.roePct;
    case 'rocePct':
      return candidate.rocePct;
    case 'debtToEquity':
      return candidate.debtToEquity;
    case 'dividendYieldPct':
      return candidate.dividendYieldPct;
    case 'priceVsFairValuePct':
      return candidate.priceVsFairValuePct;
    case 'distFrom52wHighPct':
      return candidate.distFrom52wHighPct;
    case 'distFrom52wLowPct':
      return candidate.distFrom52wLowPct;
    case 'relativeVolume':
      return candidate.relativeVolume;
    case 'activityScore':
      return candidate.activityScore;
    case 'sentimentScore':
      return candidate.sentimentScore;
    case 'upcomingEarningsDays':
      return candidate.upcomingEarningsDays;
    case 'upcomingDividendDays':
      return candidate.upcomingDividendDays;
    case 'conviction':
      return candidate.conviction;
    case 'researchStatus':
      return candidate.researchStatus;
    case 'assetClass':
      return candidate.assetClass;
    case 'exchange':
      return candidate.exchange;
    case 'sector':
      return candidate.sector;
    case 'industry':
      return candidate.industry;
    case 'country':
      return candidate.country;
    case 'inPortfolio':
      return candidate.inPortfolio;
  }
}

export interface ConditionEvalResult {
  passed: boolean;
  missing: boolean;
  reason?: string;
}

export function evaluateCondition(
  candidate: SmartEvaluatedCandidate,
  condition: SmartRuleCondition,
): ConditionEvalResult {
  const raw = getCandidateFieldValue(candidate, condition.field);
  const label = FIELD_LABEL.get(condition.field) || condition.field;
  const isMissing =
    raw === null ||
    raw === undefined ||
    (typeof raw === 'number' && !Number.isFinite(raw)) ||
    (typeof raw === 'string' && raw.trim() === '');

  if (condition.operator === 'available') {
    return {
      passed: !isMissing,
      missing: false,
      reason: !isMissing ? `${label} is available` : undefined,
    };
  }
  if (condition.operator === 'unavailable') {
    return {
      passed: isMissing,
      missing: false,
      reason: isMissing ? `${label} is unavailable` : undefined,
    };
  }

  // Strictly NEVER coerce missing values to zero
  if (isMissing) {
    return { passed: false, missing: true };
  }

  const target = condition.value;
  switch (condition.operator) {
    case 'gt': {
      const n = Number(raw);
      const t = Number(target);
      if (!Number.isFinite(n) || !Number.isFinite(t)) return { passed: false, missing: true };
      const passed = n > t;
      return { passed, missing: false, reason: passed ? `${label} (${round2(n)}) > ${t}` : undefined };
    }
    case 'lt': {
      const n = Number(raw);
      const t = Number(target);
      if (!Number.isFinite(n) || !Number.isFinite(t)) return { passed: false, missing: true };
      const passed = n < t;
      return { passed, missing: false, reason: passed ? `${label} (${round2(n)}) < ${t}` : undefined };
    }
    case 'between': {
      const n = Number(raw);
      const lo = Number(target);
      const hi = Number(condition.valueTo);
      if (!Number.isFinite(n) || !Number.isFinite(lo) || !Number.isFinite(hi)) {
        return { passed: false, missing: true };
      }
      const min = Math.min(lo, hi);
      const max = Math.max(lo, hi);
      const passed = n >= min && n <= max;
      return {
        passed,
        missing: false,
        reason: passed ? `${label} (${round2(n)}) between ${min} and ${max}` : undefined,
      };
    }
    case 'within_days': {
      const days = Number(raw);
      const horizon = Number(target);
      if (!Number.isFinite(days) || !Number.isFinite(horizon)) {
        return { passed: false, missing: true };
      }
      const passed = days >= 0 && days <= horizon;
      return {
        passed,
        missing: false,
        reason: passed ? `${label}: in ${Math.round(days)}d (≤ ${horizon}d)` : undefined,
      };
    }
    case 'eq': {
      if (typeof raw === 'boolean') {
        const expected = target === true || target === 'true';
        const passed = raw === expected;
        return { passed, missing: false, reason: passed ? `${label} is ${expected ? 'Yes' : 'No'}` : undefined };
      }
      if (typeof raw === 'number' && target !== '' && Number.isFinite(Number(target))) {
        const passed = Math.abs(raw - Number(target)) < 1e-6;
        return { passed, missing: false, reason: passed ? `${label} = ${target}` : undefined };
      }
      const passed = String(raw).toLowerCase() === String(target ?? '').toLowerCase();
      return { passed, missing: false, reason: passed ? `${label} = ${String(raw)}` : undefined };
    }
    case 'contains': {
      const needle = String(target ?? '').trim().toLowerCase();
      if (!needle) return { passed: true, missing: false, reason: `${label}: ${String(raw)}` };
      const passed = String(raw).toLowerCase().includes(needle);
      return { passed, missing: false, reason: passed ? `${label} contains "${String(target)}"` : undefined };
    }
  }
}

function round2(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

function evaluateGroup(
  candidate: SmartEvaluatedCandidate,
  group: SmartRuleGroup,
): { matched: boolean; reasons: string[]; missingFields: SmartRuleField[] } {
  if (group.conditions.length === 0) {
    return { matched: false, reasons: [], missingFields: [] };
  }
  const results = group.conditions.map((c) => ({
    condition: c,
    res: evaluateCondition(candidate, c),
  }));
  const missingFields = results
    .filter((r) => r.res.missing)
    .map((r) => r.condition.field);
  const reasons = results
    .filter((r) => r.res.passed && r.res.reason)
    .map((r) => r.res.reason as string);
  const matched =
    group.logic === 'AND'
      ? results.every((r) => r.res.passed)
      : results.some((r) => r.res.passed);
  return { matched, reasons, missingFields };
}

export function filterUniverseCandidates(
  candidates: SmartEvaluatedCandidate[],
  scope: SmartWatchlist['universe'],
  watchlists: CustomWatchlist[],
): { pool: SmartEvaluatedCandidate[]; label: string } {
  switch (scope.kind) {
    case 'favorites':
      return {
        pool: candidates.filter((c) => c.isFavorite),
        label: 'Favorites',
      };
    case 'portfolio':
      return {
        pool: candidates.filter((c) => c.inPortfolio),
        label: 'Portfolio Holdings',
      };
    case 'watchlist': {
      const wl = watchlists.find((w) => w.id === scope.watchlistId);
      const ids = new Set((wl?.items || []).map((i) => i.id.toUpperCase()));
      return {
        pool: candidates.filter((c) => ids.has(c.id.toUpperCase())),
        label: wl ? `Watchlist: ${wl.name}` : 'Selected Watchlist',
      };
    }
    case 'selected': {
      const ids = new Set(scope.ids.map((id) => id.toUpperCase()));
      return {
        pool: candidates.filter((c) => ids.has(c.id.toUpperCase())),
        label: `Selected (${scope.ids.length})`,
      };
    }
    case 'all_supported':
    default:
      return {
        pool: candidates,
        label: `Supported Workspace Universe (${candidates.length})`,
      };
  }
}

export function evaluateSmartWatchlist(
  smartList: SmartWatchlist,
  candidates: SmartEvaluatedCandidate[],
  watchlists: CustomWatchlist[],
): SmartEvaluationSummary {
  const { pool, label } = filterUniverseCandidates(
    candidates,
    smartList.universe,
    watchlists,
  );
  const results: SmartMatchResult[] = [];
  let missingDataCount = 0;

  for (const candidate of pool) {
    // Special case: templateId 'recently_viewed'
    if (smartList.templateId === 'recently_viewed' && smartList.groups.length === 0) {
      results.push({
        candidate,
        matched: candidate.isRecentlyViewed,
        reasons: candidate.isRecentlyViewed ? ['Viewed recently in this workspace'] : [],
        missingFields: [],
      });
      continue;
    }

    if (smartList.groups.length === 0) {
      results.push({ candidate, matched: false, reasons: [], missingFields: [] });
      continue;
    }

    const groupResults = smartList.groups.map((g) => evaluateGroup(candidate, g));
    const matched =
      smartList.logic === 'AND'
        ? groupResults.every((r) => r.matched)
        : groupResults.some((r) => r.matched);
    const missingFields = Array.from(
      new Set(groupResults.flatMap((r) => r.missingFields)),
    );
    if (missingFields.length > 0) missingDataCount += 1;
    const reasons = Array.from(new Set(groupResults.flatMap((r) => r.reasons)));
    results.push({ candidate, matched, reasons, missingFields });
  }

  return {
    watchlistId: smartList.id,
    universeLabel: label,
    evaluatedCount: pool.length,
    matchedCount: results.filter((r) => r.matched).length,
    missingDataCount,
    lastRefreshedAt: new Date().toISOString(),
    results,
  };
}

export interface SmartTemplateDef {
  templateId: string;
  name: string;
  description: string;
  logic: 'AND' | 'OR';
  groups: SmartRuleGroup[];
}

export const SMART_WATCHLIST_TEMPLATES: readonly SmartTemplateDef[] = [
  {
    templateId: 'reporting_soon',
    name: 'Reporting Soon',
    description: 'Instruments with earnings scheduled within the next 14 days.',
    logic: 'AND',
    groups: [
      { id: 'g1', logic: 'AND', conditions: [{ id: 'c1', field: 'upcomingEarningsDays', operator: 'within_days', value: 14 }] },
    ],
  },
  {
    templateId: 'upcoming_dividends',
    name: 'Upcoming Dividends',
    description: 'Securities with an ex-dividend or payout event in the next 30 days.',
    logic: 'AND',
    groups: [
      { id: 'g1', logic: 'AND', conditions: [{ id: 'c1', field: 'upcomingDividendDays', operator: 'within_days', value: 30 }] },
    ],
  },
  {
    templateId: 'below_fair_value',
    name: 'Below Saved Fair Value',
    description: 'Trading below your saved preferred intrinsic value (or active DCF model).',
    logic: 'AND',
    groups: [
      { id: 'g1', logic: 'AND', conditions: [{ id: 'c1', field: 'priceVsFairValuePct', operator: 'lt', value: 0 }] },
    ],
  },
  {
    templateId: 'above_fair_value',
    name: 'Above Saved Fair Value',
    description: 'Trading above your saved intrinsic value estimate.',
    logic: 'AND',
    groups: [
      { id: 'g1', logic: 'AND', conditions: [{ id: 'c1', field: 'priceVsFairValuePct', operator: 'gt', value: 0 }] },
    ],
  },
  {
    templateId: 'near_52w_high',
    name: 'Near 52-Week High',
    description: 'Within 5% of the 52-week high.',
    logic: 'AND',
    groups: [
      { id: 'g1', logic: 'AND', conditions: [{ id: 'c1', field: 'distFrom52wHighPct', operator: 'gt', value: -5 }] },
    ],
  },
  {
    templateId: 'near_52w_low',
    name: 'Near 52-Week Low',
    description: 'Within 10% above the 52-week low.',
    logic: 'AND',
    groups: [
      { id: 'g1', logic: 'AND', conditions: [{ id: 'c1', field: 'distFrom52wLowPct', operator: 'lt', value: 10 }] },
    ],
  },
  {
    templateId: 'unusual_volume',
    name: 'Unusual Volume',
    description: 'Relative volume above 1.5× normal average.',
    logic: 'AND',
    groups: [
      { id: 'g1', logic: 'AND', conditions: [{ id: 'c1', field: 'relativeVolume', operator: 'gt', value: 1.5 }] },
    ],
  },
  {
    templateId: 'high_dividend_yield',
    name: 'High Dividend Yield',
    description: 'Dividend yield greater than 2.5%.',
    logic: 'AND',
    groups: [
      { id: 'g1', logic: 'AND', conditions: [{ id: 'c1', field: 'dividendYieldPct', operator: 'gt', value: 2.5 }] },
    ],
  },
  {
    templateId: 'positive_momentum',
    name: 'Positive Momentum',
    description: 'Daily gain above +1%.',
    logic: 'AND',
    groups: [
      { id: 'g1', logic: 'AND', conditions: [{ id: 'c1', field: 'dayChangePct', operator: 'gt', value: 1 }] },
    ],
  },
  {
    templateId: 'negative_momentum',
    name: 'Negative Momentum',
    description: 'Daily decline below -1%.',
    logic: 'AND',
    groups: [
      { id: 'g1', logic: 'AND', conditions: [{ id: 'c1', field: 'dayChangePct', operator: 'lt', value: -1 }] },
    ],
  },
  {
    templateId: 'high_activity',
    name: 'High Activity',
    description: 'Ticker activity score of 65 or above.',
    logic: 'AND',
    groups: [
      { id: 'g1', logic: 'AND', conditions: [{ id: 'c1', field: 'activityScore', operator: 'gt', value: 64.9 }] },
    ],
  },
  {
    templateId: 'under_research',
    name: 'Under Research',
    description: 'Personal research status set to Researching.',
    logic: 'AND',
    groups: [
      { id: 'g1', logic: 'AND', conditions: [{ id: 'c1', field: 'researchStatus', operator: 'eq', value: 'Researching' }] },
    ],
  },
  {
    templateId: 'high_conviction',
    name: 'High Conviction',
    description: 'Personal conviction rated 4 or 5 out of 5.',
    logic: 'AND',
    groups: [
      { id: 'g1', logic: 'AND', conditions: [{ id: 'c1', field: 'conviction', operator: 'gt', value: 3 }] },
    ],
  },
  {
    templateId: 'recently_viewed',
    name: 'Recently Viewed',
    description: 'Instruments recently opened in the Research Terminal.',
    logic: 'AND',
    groups: [],
  },
];

export function createSmartWatchlistFromTemplate(
  template: SmartTemplateDef,
  order = 0,
): SmartWatchlist {
  const now = new Date().toISOString();
  return {
    id: makeId('swl'),
    name: template.name,
    description: template.description,
    templateId: template.templateId,
    logic: template.logic,
    groups: template.groups.map((g) => ({
      ...g,
      id: makeId('grp'),
      conditions: g.conditions.map((c) => ({ ...c, id: makeId('cond') })),
    })),
    universe: { kind: 'all_supported' },
    collapsed: true,
    pinned: false,
    order,
    createdAt: now,
    updatedAt: now,
  };
}

export function loadSmartWatchlists(): SmartWatchlist[] {
  try {
    const raw = localStorage.getItem(SMART_WATCHLISTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SmartWatchlist[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fall through
  }
  const defaults = [
    createSmartWatchlistFromTemplate(SMART_WATCHLIST_TEMPLATES[2], 0), // Below Saved Fair Value
    createSmartWatchlistFromTemplate(SMART_WATCHLIST_TEMPLATES[0], 1), // Reporting Soon
    createSmartWatchlistFromTemplate(SMART_WATCHLIST_TEMPLATES[12], 2), // High Conviction
  ];
  saveSmartWatchlists(defaults);
  return defaults;
}

export function saveSmartWatchlists(lists: SmartWatchlist[]): void {
  try {
    localStorage.setItem(SMART_WATCHLISTS_KEY, JSON.stringify(lists));
  } catch {
    // Ignore quota errors
  }
}
