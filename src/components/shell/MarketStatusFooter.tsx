import { ChevronDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { resolveMarketStatus } from '../../intelligence/marketStatus';
import type { MarketIndicatorItem } from '../../intelligence/types';
import type { WorkspacePreferences } from '../../workspace/types';

interface MarketStatusFooterProps {
  selectedIndex: WorkspacePreferences['marketFooterIndex'];
  onChangeIndex: (next: WorkspacePreferences['marketFooterIndex']) => void;
  indicators: MarketIndicatorItem[];
  btcFallback?: { price: number; changePct: number; sparkline: number[] };
  portfolioSummary?: { label: string; valueText: string; changePct: number | null };
  fetchedAt?: string | null;
}

const INDEX_OPTIONS: ReadonlyArray<{
  id: WorkspacePreferences['marketFooterIndex'];
  label: string;
  symbolMatch: string[];
  market: 'IN' | 'US' | 'CRYPTO' | 'GLOBAL';
  nextOpen: string;
}> = [
  { id: 'NIFTY50', label: 'NIFTY 50', symbolMatch: ['^NSEI', 'NIFTY'], market: 'IN', nextOpen: 'Opens 9:15 AM IST' },
  { id: 'SENSEX', label: 'SENSEX', symbolMatch: ['^BSESN', 'SENSEX'], market: 'IN', nextOpen: 'Opens 9:15 AM IST' },
  { id: 'SP500', label: 'S&P 500', symbolMatch: ['^GSPC', 'S&P', 'SPX'], market: 'US', nextOpen: 'Opens 9:30 AM ET' },
  { id: 'BTC', label: 'Bitcoin', symbolMatch: ['BTC-USD', 'BITCOIN'], market: 'CRYPTO', nextOpen: '24/7 Market' },
  { id: 'PORTFOLIO', label: 'Portfolio', symbolMatch: [], market: 'GLOBAL', nextOpen: 'Local Ledger' },
];

export function MarketStatusFooter({
  selectedIndex,
  onChangeIndex,
  indicators,
  btcFallback,
  portfolioSummary,
  fetchedAt,
}: MarketStatusFooterProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const meta = INDEX_OPTIONS.find((o) => o.id === selectedIndex) || INDEX_OPTIONS[0];

  const matchedIndicator = useMemo(() => {
    if (selectedIndex === 'PORTFOLIO') return null;
    return (
      indicators.find((item) =>
        meta.symbolMatch.some(
          (m) =>
            item.symbol.toUpperCase() === m.toUpperCase() ||
            item.name.toUpperCase().includes(m.toUpperCase()),
        ),
      ) || null
    );
  }, [indicators, meta.symbolMatch, selectedIndex]);

  const statusInfo = useMemo(() => {
    if (selectedIndex === 'PORTFOLIO') {
      return { code: 'always_open', label: 'Local Ledger' };
    }
    return resolveMarketStatus({
      country: meta.market,
      isCrypto: meta.market === 'CRYPTO',
      providerState: matchedIndicator?.marketState,
      marketTimeIso: matchedIndicator?.marketTime,
    });
  }, [matchedIndicator?.marketState, matchedIndicator?.marketTime, meta.market, selectedIndex]);

  const isOpen = statusInfo.code === 'open' || statusInfo.code === 'always_open';

  let valueText = '—';
  let changePct: number | null = null;
  let sparkline: number[] = [];

  if (selectedIndex === 'PORTFOLIO') {
    valueText = portfolioSummary?.valueText || 'No holdings';
    changePct = portfolioSummary?.changePct ?? null;
  } else if (matchedIndicator && matchedIndicator.price !== null) {
    valueText = matchedIndicator.price.toLocaleString('en-US', {
      minimumFractionDigits: matchedIndicator.price >= 1000 ? 0 : 2,
      maximumFractionDigits: 2,
    });
    changePct = matchedIndicator.changePct;
    sparkline = matchedIndicator.sparkline || [];
  } else if (selectedIndex === 'BTC' && btcFallback) {
    valueText = `$${btcFallback.price.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
    changePct = btcFallback.changePct;
    sparkline = btcFallback.sparkline || [];
  }

  const isPos = (changePct ?? 0) >= 0;
  const strokeColor = changePct === null ? 'var(--ink-muted)' : isPos ? 'var(--pos-color)' : 'var(--neg-color)';

  const sparkPath = useMemo(() => {
    if (sparkline.length < 2) return '';
    const min = Math.min(...sparkline);
    const max = Math.max(...sparkline);
    const span = Math.max(1e-6, max - min);
    return sparkline
      .map((v, i) => {
        const x = (i / (sparkline.length - 1)) * 184;
        const y = 26 - ((v - min) / span) * 22;
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [sparkline]);

  const freshnessLabel = fetchedAt
    ? new Date(fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div className="relative shrink-0 border-t border-[var(--border-divider)] bg-[var(--bg-sidebar)] p-2">
      <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5">
        <div className="flex items-center justify-between gap-1 text-[10.5px]">
          <span className="flex min-w-0 items-center gap-1.5 font-medium text-[var(--ink-primary)]">
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{
                backgroundColor: isOpen ? 'var(--pos-color)' : 'var(--ink-muted)',
              }}
            />
            <span className="truncate">{statusInfo.label}</span>
          </span>
          <span className="shrink-0 truncate text-[10px] text-[var(--ink-muted)]">
            {isOpen && freshnessLabel ? freshnessLabel : meta.nextOpen}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((p) => !p)}
          aria-expanded={menuOpen}
          aria-label="Select footer benchmark"
          className="mt-1.5 flex w-full items-center justify-between gap-1 rounded-[5px] py-0.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--ink-secondary)]">
              {meta.id === 'NIFTY50' ? 'N50' : meta.id === 'SENSEX' ? 'BSX' : meta.id === 'SP500' ? 'SPX' : meta.id === 'BTC' ? 'BTC' : 'PF'}
            </span>
            <span className="truncate text-[11px] font-medium text-[var(--ink-secondary)]">
              {meta.label}
            </span>
          </span>
          <ChevronDown className="h-3 w-3 shrink-0 text-[var(--ink-muted)]" />
        </button>

        <div className="mt-1 flex items-baseline justify-between gap-2 font-mono tabular-nums">
          <span className="text-[13px] font-semibold text-[var(--ink-primary)]">{valueText}</span>
          {changePct !== null ? (
            <span
              className="text-[11px] font-medium"
              style={{ color: strokeColor }}
            >
              {isPos ? '+' : ''}
              {changePct.toFixed(2)}%
            </span>
          ) : (
            <span className="text-[10.5px] text-[var(--ink-muted)]">—</span>
          )}
        </div>

        {sparkPath ? (
          <svg
            viewBox="0 0 184 28"
            className="mt-1.5 block h-7 w-full"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d={sparkPath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="1.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
        ) : null}
      </div>

      {menuOpen ? (
        <div
          role="menu"
          className="absolute bottom-[calc(100%+4px)] left-2 right-2 z-40 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1 shadow-lg"
        >
          {INDEX_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="menuitem"
              onClick={() => {
                onChangeIndex(opt.id);
                setMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-[5px] px-2 py-1.5 text-left text-[12px] transition-colors ${
                opt.id === selectedIndex
                  ? 'bg-[var(--bg-selected)] font-semibold text-[var(--ink-primary)]'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <span>{opt.label}</span>
              <span className="text-[10px] text-[var(--ink-muted)]">{opt.market}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
