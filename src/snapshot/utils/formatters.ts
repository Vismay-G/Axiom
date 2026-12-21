import { formatTokenPrice, formatUsdCompact } from '../../engine/crypto';
import { formatFundCurrency } from '../../engine/mutualFund';
import { formatCompactScale, formatMoney } from '../../engine/valuation';

export function formatSnapshotPrice(
  value: number,
  currencySymbol: string,
  kind: 'equity' | 'fund' | 'crypto' = 'equity',
): string {
  if (!Number.isFinite(value)) return 'Unavailable';
  if (kind === 'crypto') return formatTokenPrice(value);
  return formatMoney(value, currencySymbol, 2);
}

export function formatSignedPct(value: number | null, decimals = 1): string {
  if (value === null || !Number.isFinite(value)) return 'Unavailable';
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${Math.abs(value).toFixed(decimals)}%`;
}

export function formatPer100Amount(amount: number, currencySymbol: string): string {
  const abs = Math.abs(amount);
  const rounded = abs >= 10 ? abs.toFixed(1) : abs.toFixed(2);
  return `${currencySymbol}${rounded}`;
}

export function formatSnapshotDate(isoOrDate?: string): string {
  if (!isoOrDate) return 'Unavailable';
  const ms = Date.parse(isoOrDate);
  if (!Number.isFinite(ms)) return isoOrDate;
  const d = new Date(ms);
  const hasTime = isoOrDate.includes('T') && !isoOrDate.endsWith('T00:00:00.000Z');
  if (hasTime) {
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return 'Unavailable';
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export {
  formatCompactScale,
  formatFundCurrency,
  formatMoney,
  formatTokenPrice,
  formatUsdCompact,
};
