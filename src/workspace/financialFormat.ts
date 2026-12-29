/**
 * Centralized financial formatting utilities for AXIOM UI 2.0.
 *
 * Units contract:
 * - Equity API (`api/ticker/[symbol].ts`) and `seedTickers.ts` store `marketCap`,
 *   `ltmRevenue`, `ltmEbit`, `ltmNetIncome`, `totalDebt`, `cashAndInvestments`,
 *   and `dilutedShares` already scaled to `unitLabel` ('Cr' = 1e7 INR, 'M' = 1e6 local).
 * - Crypto API (`api/crypto/[symbol].ts`) and `seedCrypto.ts` store raw USD figures.
 */

export function formatRawInrMarketCap(rawInr: number, compact = false): string {
  if (!Number.isFinite(rawInr) || rawInr <= 0) return '—';
  const crores = rawInr / 1e7;
  if (compact && crores >= 100_000) {
    return `₹${(crores / 100_000).toFixed(2)} Lakh Cr`;
  }
  return `₹${Math.round(crores).toLocaleString('en-IN')} Cr`;
}

export function formatScaledMarketCap(
  scaledValue: number | null | undefined,
  unitLabel: 'Cr' | 'M',
  currencySymbol: string,
  compact = false,
): string {
  if (scaledValue == null || !Number.isFinite(scaledValue) || scaledValue <= 0) {
    return '—';
  }
  if (unitLabel === 'Cr') {
    if (compact && scaledValue >= 100_000) {
      return `${currencySymbol}${(scaledValue / 100_000).toFixed(2)} Lakh Cr`;
    }
    return `${currencySymbol}${Math.round(scaledValue).toLocaleString('en-IN')} Cr`;
  }
  // Global equities stored in Millions ('M')
  if (scaledValue >= 1_000_000) {
    return `${currencySymbol}${(scaledValue / 1_000_000).toFixed(2)}T`;
  }
  if (scaledValue >= 1_000) {
    return `${currencySymbol}${(scaledValue / 1_000).toFixed(1)}B`;
  }
  return `${currencySymbol}${scaledValue.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}M`;
}

export function formatPriceValue(
  value: number | null | undefined,
  currencySymbol: string,
  decimals = 2,
): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const locale = currencySymbol === '₹' ? 'en-IN' : 'en-US';
  return `${currencySymbol}${value.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatSignedPriceChange(
  absChange: number | null | undefined,
  pctChange: number | null | undefined,
  currencySymbol: string,
  decimals = 2,
): { absText: string; pctText: string; isPositive: boolean } {
  if (absChange == null || !Number.isFinite(absChange) || pctChange == null || !Number.isFinite(pctChange)) {
    return { absText: '—', pctText: '—', isPositive: true };
  }
  const isPositive = pctChange >= 0;
  const sign = isPositive ? '+' : '−';
  const locale = currencySymbol === '₹' ? 'en-IN' : 'en-US';
  const absText = `${sign}${currencySymbol}${Math.abs(absChange).toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
  const pctText = `${sign}${Math.abs(pctChange).toFixed(2)}%`;
  return { absText, pctText, isPositive };
}

export function formatCompactSupply(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value <= 0) return '—';
  if (value >= 1e12) return `${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return value.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

export function formatNavValue(
  nav: number | null | undefined,
  currencySymbol: string,
  isAmfi: boolean,
): string {
  if (nav == null || !Number.isFinite(nav) || nav <= 0) return '—';
  const decimals = isAmfi ? 4 : 2;
  return `${currencySymbol}${nav.toLocaleString(currencySymbol === '₹' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function humanizeFieldKey(key: string): string {
  const map: Record<string, string> = {
    da: 'D&A',
    capex: 'CapEx',
    nwcChange: 'Working Capital Change',
    businessSummary: 'Company description',
    bookValue: 'Book value',
    annualStatements: 'Annual financial statements',
    expenseRatio: 'Expense ratio',
    fundManager: 'Fund manager',
    benchmarkReturn: 'Benchmark return',
    portfolioHoldings: 'Portfolio holdings',
    riskRating: 'Risk rating',
    shares: 'Shares outstanding',
    revenue: 'Revenue',
    ebit: 'EBIT',
    netIncome: 'Net income',
    fxConversionFailed: 'FX rate conversion',
    aum: 'AUM',
    dividendYield: 'Dividend yield',
    roce: 'ROCE',
  };
  if (map[key]) return map[key];
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}
