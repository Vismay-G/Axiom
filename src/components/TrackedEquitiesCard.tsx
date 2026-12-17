import { Plus } from 'lucide-react';
import { motion } from 'motion/react';
import type { TickerProfile } from '../types/valuation';
import { LearnSubtitle } from './TermPopover';

interface TrackedEquitiesCardProps {
  tickers: TickerProfile[];
  activeSymbol: string;
  onSelectTicker: (symbol: string) => void;
  onOpenSearch: () => void;
}

function buildSparklinePath(ticker: TickerProfile): string {
  const hist = ticker.historical;
  let series: number[] = [];
  if (hist.length >= 3) {
    series = hist.map((h) => h.ebit || h.revenue || h.netIncome);
  }
  const base = series.length >= 3 ? series : [100, 102, 101, 104, 103];
  const last = base[base.length - 1] || 100;
  const tilt = ticker.dayChangePct >= 0 ? 1.035 : 0.965;
  const pts = [...base, last * tilt];

  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(1e-6, max - min);
  const w = 38;
  const h = 16;

  return pts
    .map((val, idx) => {
      const x = (idx / Math.max(1, pts.length - 1)) * w;
      const y = h - 2 - ((val - min) / span) * (h - 4);
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

export function TrackedEquitiesCard({
  tickers,
  activeSymbol,
  onSelectTicker,
  onOpenSearch,
}: TrackedEquitiesCardProps) {
  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="micro-label">Tracked Equities</span>
          <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
            Watchlist
          </h2>
          <LearnSubtitle text="Pick a stock to value or add any global/Indian company." />
        </div>
        <button
          type="button"
          onClick={onOpenSearch}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add</span>
        </button>
      </div>

      <div className="space-y-1.5">
        {tickers.map((ticker) => {
          const isActive = ticker.symbol === activeSymbol;
          const isPositive = ticker.dayChangePct >= 0;
          const sparkPath = buildSparklinePath(ticker);
          const sparkColor = isPositive ? '#10B981' : '#EF4444';

          return (
            <motion.button
              key={ticker.symbol}
              type="button"
              whileHover={{ y: -1.5 }}
              transition={{ type: 'spring', stiffness: 440, damping: 30 }}
              onClick={() => onSelectTicker(ticker.symbol)}
              className={`relative flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left transition-colors ${
                isActive
                  ? 'bg-[var(--bg-hover)]'
                  : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId="watchlist-active-ring"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-[var(--accent-solid-bg)] opacity-85"
                />
              ) : (
                <span className="pointer-events-none absolute inset-0 rounded-2xl border border-transparent" />
              )}

              <div className="relative z-10 min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="whitespace-nowrap font-mono text-[13px] font-bold text-[var(--ink-primary)]">
                    {ticker.symbol}
                  </span>
                </div>
                <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[var(--ink-muted)]">
                  <span className="shrink-0 font-mono text-[10px] font-semibold">
                    {ticker.exchange}
                  </span>
                  <span>·</span>
                  <span className="truncate">{ticker.name}</span>
                </p>
              </div>

              {/* Compact Inline Animated SVG Sparkline */}
              <svg
                width="38"
                height="16"
                viewBox="0 0 38 16"
                className="relative z-10 hidden shrink-0 sm:block"
                aria-hidden="true"
              >
                <motion.path
                  key={`${ticker.symbol}-${ticker.spotPrice}`}
                  d={sparkPath}
                  fill="none"
                  stroke={sparkColor}
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0, opacity: 0.35 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.6, ease: 'easeOut' }}
                />
              </svg>

              <div className="relative z-10 flex shrink-0 flex-col items-end gap-1">
                <span className="font-mono text-[13px] font-semibold text-[var(--ink-primary)]">
                  {ticker.currencySymbol}
                  {ticker.spotPrice.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>

                <span
                  className="inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-semibold"
                  style={{
                    color: isPositive ? 'var(--pos-ink)' : 'var(--neg-ink)',
                    backgroundColor: isPositive ? 'var(--pos-bg)' : 'var(--neg-bg)',
                    borderColor: isPositive
                      ? 'var(--pos-border)'
                      : 'var(--neg-border)',
                  }}
                >
                  {isPositive ? '▲' : '▼'} {Math.abs(ticker.dayChangePct).toFixed(2)}%
                </span>
              </div>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}
