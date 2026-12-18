import { Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { TickerProfile } from '../types/valuation';
import { LearnSubtitle } from './TermPopover';
import { WatchlistRowShell } from './WatchlistRowShell';

interface TrackedEquitiesCardProps {
  title?: string;
  subtitle?: string;
  tickers: TickerProfile[];
  activeSymbol: string;
  onSelectTicker: (symbol: string) => void;
  onRemoveTicker: (ticker: TickerProfile) => boolean | void;
  onOpenPriceChart: (ticker: TickerProfile) => void;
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
  title = 'Watchlist',
  subtitle = 'Tracked Equities',
  tickers,
  activeSymbol,
  onSelectTicker,
  onRemoveTicker,
  onOpenPriceChart,
  onOpenSearch,
}: TrackedEquitiesCardProps) {
  const canRemove = tickers.length > 1;

  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="micro-label">{subtitle}</span>
          <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
            {title}
          </h2>
          <LearnSubtitle text="Click a ticker to switch · Click the sparkline or price to expand chart." />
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

      <div className="pt-2.5 pr-2.5">
        <AnimatePresence initial={false}>
          {tickers.map((ticker) => {
            const isPositive = ticker.dayChangePct >= 0;
            const sparkPath = buildSparklinePath(ticker);
            const sparkColor = isPositive ? '#10B981' : '#EF4444';

            return (
              <WatchlistRowShell
                key={ticker.symbol}
                isActive={ticker.symbol === activeSymbol}
                canRemove={canRemove}
                removeLabel={`Remove ${ticker.symbol} from watchlist`}
                ringLayoutId="watchlist-active-ring"
                onSelect={() => onSelectTicker(ticker.symbol)}
                onRemove={() => onRemoveTicker(ticker)}
              >
                {() => (
                  <>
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

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenPriceChart(ticker);
                      }}
                      title={`Expand ${ticker.symbol} price chart`}
                      className="relative z-10 -my-1 -mr-1 flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-2 py-1 transition-colors hover:bg-black/[0.04] [[data-theme=dark]_&]:hover:bg-white/[0.06]"
                    >
                      <div className="hidden shrink-0 sm:block">
                        <svg
                          width="38"
                          height="16"
                          viewBox="0 0 38 16"
                          className="block"
                          aria-hidden="true"
                        >
                          <motion.path
                            key={`${ticker.symbol}-${ticker.spotPrice}`}
                            d={sparkPath}
                            fill="none"
                            stroke={sparkColor}
                            strokeWidth={1.85}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            initial={{ pathLength: 0, opacity: 0.35 }}
                            animate={{ pathLength: 1, opacity: 1 }}
                            transition={{ duration: 0.6, ease: 'easeOut' }}
                          />
                        </svg>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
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
                            backgroundColor: isPositive
                              ? 'var(--pos-bg)'
                              : 'var(--neg-bg)',
                            borderColor: isPositive
                              ? 'var(--pos-border)'
                              : 'var(--neg-border)',
                          }}
                        >
                          {isPositive ? '▲' : '▼'}{' '}
                          {Math.abs(ticker.dayChangePct).toFixed(2)}%
                        </span>
                      </div>
                    </button>
                  </>
                )}
              </WatchlistRowShell>
            );
          })}
        </AnimatePresence>
      </div>
    </section>
  );
}
