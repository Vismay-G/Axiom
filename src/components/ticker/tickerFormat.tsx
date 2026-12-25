import type { MarketStatusCode, SentimentLabel } from '../../intelligence/types';

export function formatQuotePrice(
  value: number | null | undefined,
  currencySymbol: string,
  displayCurrency?: 'INR' | 'USD',
  sourceCurrency?: string,
  usdToInr?: number | null,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  let converted = value;
  let sym = currencySymbol;
  if (displayCurrency === 'INR' && sourceCurrency === 'USD' && usdToInr && usdToInr > 0) {
    converted = value * usdToInr;
    sym = '₹';
  } else if (displayCurrency === 'USD' && sourceCurrency === 'INR' && usdToInr && usdToInr > 0) {
    converted = value / usdToInr;
    sym = '$';
  }
  const abs = Math.abs(converted);
  const decimals = abs >= 100 ? 2 : abs >= 1 ? 2 : 4;
  const locale = sym === '₹' ? 'en-IN' : 'en-US';
  return `${sym}${converted.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatCompactNumber(val: number | null | undefined, prefix = ''): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const abs = Math.abs(val);
  const sign = val < 0 ? '−' : '';
  if (abs >= 1e12) return `${sign}${prefix}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${prefix}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${prefix}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${prefix}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${prefix}${abs.toFixed(0)}`;
}

export function formatSignedPct(val: number | null | undefined, suffix = '%'): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const arrow = val > 0.005 ? '▲ ' : val < -0.005 ? '▼ ' : '';
  const sign = val > 0 ? '+' : val < 0 ? '−' : '';
  return `${arrow}${sign}${Math.abs(val).toFixed(2)}${suffix}`;
}

export function toneStyle(val: number | null | undefined): {
  color: string;
  bg: string;
  border: string;
} {
  if (val === null || val === undefined || !Number.isFinite(val) || Math.abs(val) < 0.01) {
    return {
      color: 'var(--ink-secondary)',
      bg: 'var(--bg-surface)',
      border: 'var(--border-strong)',
    };
  }
  if (val > 0) {
    return {
      color: 'var(--pos-ink)',
      bg: 'var(--pos-bg)',
      border: 'var(--pos-border)',
    };
  }
  return {
    color: 'var(--neg-ink)',
    bg: 'var(--neg-bg)',
    border: 'var(--neg-border)',
  };
}

export function sentimentStyle(label: SentimentLabel | 'No Recent News'): {
  color: string;
  bg: string;
  border: string;
} {
  if (label === 'Strongly Positive' || label === 'Positive') {
    return { color: 'var(--pos-ink)', bg: 'var(--pos-bg)', border: 'var(--pos-border)' };
  }
  if (label === 'Strongly Negative' || label === 'Negative') {
    return { color: 'var(--neg-ink)', bg: 'var(--neg-bg)', border: 'var(--neg-border)' };
  }
  if (label === 'Mixed' || label === 'Uncertain') {
    return {
      color: '#B45309',
      bg: 'rgba(217, 119, 6, 0.13)',
      border: 'rgba(217, 119, 6, 0.35)',
    };
  }
  return {
    color: 'var(--ink-secondary)',
    bg: 'var(--bg-surface)',
    border: 'var(--border-strong)',
  };
}

export function statusDotColor(status: MarketStatusCode): string {
  switch (status) {
    case 'open':
    case 'always_open':
      return '#16A34A';
    case 'pre_market':
    case 'post_market':
    case 'delayed':
      return '#D97706';
    case 'unavailable':
      return '#DC2626';
    default:
      return '#64748B';
  }
}

export function CompactSparkline({
  points,
  positive,
  width = 56,
  height = 20,
}: {
  points: number[];
  positive: boolean;
  width?: number;
  height?: number;
}) {
  if (!points || points.length < 2) {
    return <span className="font-mono text-[10px] text-[var(--ink-muted)]">—</span>;
  }
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(1e-6, max - min);
  const d = points
    .map((v, i) => {
      const x = (i / (points.length - 1)) * width;
      const y = height - 2 - ((v - min) / span) * (height - 4);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="block shrink-0"
      aria-hidden="true"
    >
      <path
        d={d}
        fill="none"
        stroke={positive ? 'var(--pos-color)' : 'var(--neg-color)'}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
