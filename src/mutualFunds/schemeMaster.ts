import type {
  MfBroadCategory,
  MfOptionType,
  MfPlanType,
  MfSchemeMaster,
  MfStructure,
} from './types';

export interface CuratedIndianFundRef {
  schemeCode: string;
  amc: string;
  displayName: string;
  benchmarkHint: string;
  benchmarkSymbol: string | null;
  isPassive?: boolean;
}

/**
 * Representative Indian mutual funds used for discovery shortcuts & verification.
 * Intentionally contains ZERO fabricated AUM, expense ratios, managers, or holdings.
 */
export const REPRESENTATIVE_INDIAN_FUNDS: readonly CuratedIndianFundRef[] = [
  {
    schemeCode: '122639',
    amc: 'PPFAS Mutual Fund',
    displayName: 'Parag Parikh Flexi Cap Fund',
    benchmarkHint: 'NIFTY 500 (price proxy: ^CRSLDX)',
    benchmarkSymbol: '^CRSLDX',
  },
  {
    schemeCode: '119827',
    amc: 'SBI Mutual Fund',
    displayName: 'SBI Nifty Index Fund',
    benchmarkHint: 'NIFTY 50 (price proxy: ^NSEI)',
    benchmarkSymbol: '^NSEI',
    isPassive: true,
  },
  {
    schemeCode: '118989',
    amc: 'HDFC Mutual Fund',
    displayName: 'HDFC Mid Cap Fund',
    benchmarkHint: 'NIFTY Midcap 150',
    benchmarkSymbol: 'NIFTYMIDCAP150.NS',
  },
  {
    schemeCode: '152324',
    amc: 'Bandhan Mutual Fund',
    displayName: 'Bandhan Multi Asset Allocation Fund',
    benchmarkHint: 'NIFTY 500 (equity proxy)',
    benchmarkSymbol: '^CRSLDX',
  },
  {
    schemeCode: '118955',
    amc: 'HDFC Mutual Fund',
    displayName: 'HDFC Flexi Cap Fund',
    benchmarkHint: 'NIFTY 500 (price proxy: ^CRSLDX)',
    benchmarkSymbol: '^CRSLDX',
  },
  {
    schemeCode: '120425',
    amc: 'ICICI Prudential Mutual Fund',
    displayName: 'ICICI Prudential Floating Interest Rates Fund',
    benchmarkHint: 'N/A (debt benchmark unavailable)',
    benchmarkSymbol: null,
  },
  {
    schemeCode: '118778',
    amc: 'Nippon India Mutual Fund',
    displayName: 'Nippon India Small Cap Fund',
    benchmarkHint: 'NIFTY Smallcap 250',
    benchmarkSymbol: 'NIFTYSMLCAP250.NS',
  },
  {
    schemeCode: '127042',
    amc: 'Motilal Oswal Mutual Fund',
    displayName: 'Motilal Oswal Midcap Fund',
    benchmarkHint: 'NIFTY Midcap 150',
    benchmarkSymbol: 'NIFTYMIDCAP150.NS',
  },
];

export const BENCHMARK_PROXY_OPTIONS: ReadonlyArray<{
  label: string;
  symbol: string;
  isTri: boolean;
  note: string;
}> = [
  { label: 'NIFTY 50 (Price Index)', symbol: '^NSEI', isTri: false, note: 'Price return only — excludes dividends (TRI unavailable from free source).' },
  { label: 'NIFTY 500 (Price Index)', symbol: '^CRSLDX', isTri: false, note: 'Price return only — excludes dividends.' },
  { label: 'NIFTY Midcap 150 (Price)', symbol: 'NIFTYMIDCAP150.NS', isTri: false, note: 'Price index proxy via Yahoo Finance.' },
  { label: 'NIFTY Smallcap 250 (Price)', symbol: 'NIFTYSMLCAP250.NS', isTri: false, note: 'Price index proxy via Yahoo Finance.' },
  { label: 'NIFTY Bank (Price Index)', symbol: '^NSEBANK', isTri: false, note: 'Price return only — excludes dividends.' },
  { label: 'SENSEX (Price Index)', symbol: '^BSESN', isTri: false, note: 'Price return only — excludes dividends.' },
  { label: 'S&P 500 (Price Index)', symbol: '^GSPC', isTri: false, note: 'US price return only (INR FX unadjusted unless converted).' },
  { label: 'Gold Futures (GC=F)', symbol: 'GC=F', isTri: false, note: 'Commodity spot proxy in USD.' },
];

export const EQUITY_CATEGORY_LABELS = [
  'Large Cap',
  'Mid Cap',
  'Small Cap',
  'Flexi Cap',
  'Multi Cap',
  'Large & Mid Cap',
  'ELSS',
  'Focused',
  'Value',
  'Contra',
  'Dividend Yield',
  'Sectoral / Thematic',
] as const;

export const DEBT_CATEGORY_LABELS = [
  'Liquid',
  'Overnight',
  'Money Market',
  'Corporate Bond',
  'Banking & PSU',
  'Credit Risk',
  'Floater',
  'Gilt',
  'Short Duration',
  'Medium Duration',
  'Long Duration',
] as const;

export const HYBRID_OTHER_CATEGORY_LABELS = [
  'Aggressive Hybrid',
  'Conservative Hybrid',
  'Balanced Advantage',
  'Multi Asset Allocation',
  'Arbitrage',
  'Equity Savings',
  'Index Fund',
  'ETF',
  'International',
  'Fund of Funds',
  'Gold',
] as const;

export function classifyPlanType(rawPlan: string | undefined, schemeName: string): MfPlanType {
  const txt = `${rawPlan || ''} ${schemeName}`;
  if (/\bdirect\b/i.test(txt)) return 'Direct';
  if (/\bregular\b|\bretail\b/i.test(txt)) return 'Regular';
  if (/\betf\b|exchange traded fund/i.test(schemeName)) return 'ETF';
  return 'Regular';
}

export function classifyOptionType(rawOption: string | undefined, schemeName: string): MfOptionType {
  const txt = `${rawOption || ''} ${schemeName}`.toLowerCase();
  if (/reinvest/.test(txt) && /idcw|dividend/.test(txt)) return 'IDCW Reinvestment';
  if (/payout/.test(txt) && /idcw|dividend/.test(txt)) return 'IDCW Payout';
  if (/idcw|dividend/.test(txt)) return 'IDCW';
  if (/growth/.test(txt)) return 'Growth';
  return 'Unknown';
}

export function classifyStructure(rawHeader: string, schemeName: string): MfStructure {
  const h = rawHeader.toLowerCase();
  const n = schemeName.toLowerCase();
  if (/\betf\b|exchange traded fund/.test(h) || /\betf\b|exchange traded fund/.test(n)) return 'ETF';
  if (/fund of funds|\bfof\b/.test(h) || /fund of funds|\bfof\b/.test(n)) return 'Fund of Funds';
  if (/index fund/.test(h) || /\bindex fund\b/.test(n)) return 'Index Fund';
  if (/close[\s-]*ended/.test(h)) return 'Close-Ended';
  if (/interval/.test(h)) return 'Interval';
  if (/open[\s-]*ended/.test(h)) return 'Open-Ended';
  return 'Unknown';
}

export function parseAmfiCategory(rawCategory: string): {
  broadCategory: MfBroadCategory;
  category: string;
  subcategory: string;
} {
  const clean = (rawCategory || '').trim();
  if (!clean) {
    return { broadCategory: 'Other', category: 'Unclassified', subcategory: 'Unclassified' };
  }
  const parts = clean.split(/\s*-\s*/).map((s) => s.trim()).filter(Boolean);
  const head = parts[0] || clean;
  const sub = parts.slice(1).join(' - ') || head;
  const lc = clean.toLowerCase();

  let broadCategory: MfBroadCategory = 'Other';
  if (/gold|silver|commodity/.test(lc)) broadCategory = 'Gold / Commodity';
  else if (/index|etf/.test(lc)) broadCategory = 'Index / ETF';
  else if (/overseas|international|fof|fund of funds/.test(lc)) broadCategory = 'International / FoF';
  else if (/solution|children|retirement/.test(lc)) broadCategory = 'Solution Oriented';
  else if (/hybrid|arbitrage|multi asset|balanced advantage|equity savings/.test(lc)) broadCategory = 'Hybrid';
  else if (/debt|liquid|overnight|gilt|money market|floater|bond|duration|credit risk|banking and psu/.test(lc))
    broadCategory = 'Debt';
  else if (/equity|elss|flexi|mid cap|small cap|large cap|multi cap|focused|value|contra|dividend yield|sectoral|thematic/.test(lc))
    broadCategory = 'Equity';

  return {
    broadCategory,
    category: head.replace(/\s*Scheme\s*$/i, '').trim() || clean,
    subcategory: sub.replace(/\s*Fund\s*$/i, '').trim() || sub,
  };
}

export function stripPlanOptionSuffix(schemeName: string): string {
  return schemeName
    .replace(/\s*[-–(]\s*(direct|regular)\s*(plan)?\s*[-–)]?.*$/i, '')
    .replace(/\s*[-–]\s*(growth|idcw|dividend)\s*(option|payout|reinvestment)?\s*$/i, '')
    .replace(/\s*\(\s*(growth|idcw|dividend|direct|regular)[^)]*\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeDisplayName(schemeName: string, schemeCode?: string): string {
  const stripped = stripPlanOptionSuffix(schemeName);
  if (stripped && !/^\d+$/.test(stripped) && !/^AMFI:\d+$/i.test(stripped)) {
    return stripped;
  }
  if (schemeName && !/^\d+$/.test(schemeName.trim())) {
    return schemeName.trim();
  }
  return schemeCode ? `Mutual Fund Scheme (Ref #${schemeCode})` : 'Unnamed Mutual Fund Scheme';
}

/**
 * Generates a conservative scheme family identifier linking Direct/Regular & Growth/IDCW
 * variants of the SAME underlying portfolio while avoiding accidental merges of
 * economically distinct schemes (e.g. HDFC Mid Cap vs HDFC Large & Mid Cap).
 */
export function normalizeSchemeFamilyKey(
  amc: string,
  schemeName: string,
  subcategory?: string,
): string {
  const cleanAmc = (amc || 'unknown')
    .toLowerCase()
    .replace(/\b(mutual fund|asset management|amc|india|limited|ltd|pvt)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
  const base = stripPlanOptionSuffix(schemeName)
    .toLowerCase()
    .replace(/\b(formerly known as|erstwhile|plan|option|series\s+[a-z0-9]+)\b/g, (m) =>
      m.startsWith('series') ? m : '',
    )
    .replace(/\s*[-–/&]+\s*/g, ' ')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, '-')
    .trim();
  const sub = (subcategory || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return `${cleanAmc || 'amc'}::${base || 'scheme'}${sub ? `::${sub}` : ''}`;
}

/**
 * Pairs verified scheme variants (Direct/Regular × Growth/IDCW) strictly within
 * the same scheme family key and AMC.
 */
export function findSchemeVariants(
  schemes: MfSchemeMaster[],
  target: MfSchemeMaster,
): {
  sameFamily: MfSchemeMaster[];
  pairedDirect: MfSchemeMaster | null;
  pairedRegular: MfSchemeMaster | null;
} {
  const sameFamily = schemes.filter(
    (s) =>
      s.schemeFamilyKey === target.schemeFamilyKey &&
      s.amc.toLowerCase() === target.amc.toLowerCase(),
  );
  const matchingOption = sameFamily.filter((s) => s.option === target.option);
  const pairedDirect =
    matchingOption.find((s) => s.plan === 'Direct') ||
    (target.plan === 'Direct' ? target : null);
  const pairedRegular =
    matchingOption.find((s) => s.plan === 'Regular') ||
    (target.plan === 'Regular' ? target : null);
  return { sameFamily, pairedDirect, pairedRegular };
}

export function isNavDateSynchronized(
  dateA: string | null | undefined,
  dateB: string | null | undefined,
): { synced: boolean; lagDays: number | null; note: string } {
  if (!dateA || !dateB) {
    return { synced: false, lagDays: null, note: 'Comparison date unavailable.' };
  }
  const msA = Date.parse(dateA.slice(0, 10));
  const msB = Date.parse(dateB.slice(0, 10));
  if (!Number.isFinite(msA) || !Number.isFinite(msB)) {
    return { synced: false, lagDays: null, note: 'Invalid date format.' };
  }
  const diffDays = Math.round((msB - msA) / 86_400_000);
  if (diffDays === 0) {
    return { synced: true, lagDays: 0, note: `Synchronized on ${formatDdMmmYyyy(dateA)}` };
  }
  return {
    synced: false,
    lagDays: Math.abs(diffDays),
    note: `Date mismatch: ${formatDdMmmYyyy(dateA)} vs ${formatDdMmmYyyy(dateB)} (${Math.abs(diffDays)}d gap).`,
  };
}

export function suggestBenchmarkForCategory(category: string, schemeName: string): string | null {
  const txt = `${category} ${schemeName}`.toLowerCase();
  if (/nifty\s*50\b(?!0)/.test(txt)) return '^NSEI';
  if (/nifty\s*500\b|flexi\s*cap|multi\s*cap|elss|focused|value|contra|dividend\s*yield/.test(txt))
    return '^CRSLDX';
  if (/mid\s*cap/.test(txt)) return 'NIFTYMIDCAP150.NS';
  if (/small\s*cap/.test(txt)) return 'NIFTYSMLCAP250.NS';
  if (/bank/.test(txt) && !/banking\s*&?\s*psu/.test(txt)) return '^NSEBANK';
  if (/sensex|bse/.test(txt)) return '^BSESN';
  if (/large\s*cap/.test(txt)) return '^NSEI';
  if (/s&p\s*500|us\s*equity|nasdaq/.test(txt)) return '^GSPC';
  if (/gold/.test(txt)) return 'GC=F';
  return null;
}

export function isPassiveFund(schemeName: string, category: string): boolean {
  return /\b(index\s+fund|etf|exchange\s+traded|bees|nifty\s+\d+\s+index|sensex\s+index)\b/i.test(
    `${schemeName} ${category}`,
  );
}

/* ── Financial Formatters (per v3.8.0 spec) ─────────────────────────────── */

export function formatNav(value: number | null | undefined, currencySymbol = '₹'): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${currencySymbol}${value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}`;
}

export function formatInrGrouped(value: number | null | undefined, decimals = 2): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '−' : '';
  return `${sign}₹${Math.abs(value).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatInrCompact(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '−' : '';
  const abs = Math.abs(value);
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`;
  return `${sign}₹${abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatAumFromCrores(crores: number | null | undefined): string {
  if (crores == null || !Number.isFinite(crores)) return 'Unavailable';
  return `₹${crores.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr`;
}

export function formatPct2(value: number | null | undefined, signed = false): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const sign = signed && value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toFixed(2)}%`;
}

export function formatPp(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toFixed(2)} pp`;
}

export function formatRatio(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return value.toFixed(2);
}

export function formatDdMmmYyyy(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const clean = isoDate.slice(0, 10);
  const ms = Date.parse(clean);
  if (!Number.isFinite(ms)) return isoDate;
  return new Date(ms).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatFundAge(inceptionDate: string | null | undefined, asOfDate?: string): string {
  if (!inceptionDate) return 'Unavailable';
  const start = Date.parse(inceptionDate.slice(0, 10));
  const end = asOfDate ? Date.parse(asOfDate.slice(0, 10)) : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 'Unavailable';
  const totalDays = (end - start) / 86_400_000;
  const years = Math.floor(totalDays / 365.25);
  const months = Math.floor((totalDays - years * 365.25) / 30.4375);
  if (years === 0) return `${Math.max(1, months)} mo`;
  if (months === 0) return `${years} yr`;
  return `${years}y ${months}m`;
}
