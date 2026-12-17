import { Plus, X } from 'lucide-react';
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { useState } from 'react';
import type { TickerProfile } from '../types/valuation';
import { LearnSubtitle } from './TermPopover';

interface TrackedEquitiesCardProps {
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

interface WatchlistRowProps {
  ticker: TickerProfile;
  isActive: boolean;
  canRemove: boolean;
  onSelectTicker: (symbol: string) => void;
  onRemoveTicker: (ticker: TickerProfile) => boolean | void;
  onOpenPriceChart: (ticker: TickerProfile) => void;
}

function WatchlistRow({
  ticker,
  isActive,
  canRemove,
  onSelectTicker,
  onRemoveTicker,
  onOpenPriceChart,
}: WatchlistRowProps) {
  const isPresent = useIsPresent();
  const [isRemoving, setIsRemoving] = useState(false);
  const isExiting = !isPresent || isRemoving;

  const isPositive = ticker.dayChangePct >= 0;
  const sparkPath = buildSparklinePath(ticker);
  const sparkColor = isPositive ? '#10B981' : '#EF4444';

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{
        opacity: 0,
        height: 0,
        paddingTop: 0,
        paddingBottom: 0,
        transition: { duration: 0.18, ease: 'easeOut' },
      }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className={`overflow-hidden px-1.5 pt-1.5 pb-1 last:pb-0 ${
        isExiting ? 'pointer-events-none' : ''
      }`}
    >
      <div
        role="button"
        tabIndex={isExiting ? -1 : 0}
        onClick={() => {
          if (!isExiting) onSelectTicker(ticker.symbol);
        }}
        onKeyDown={(e) => {
          if (isExiting) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectTicker(ticker.symbol);
          }
        }}
        className={`group relative flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left transition-[colors,transform] duration-150 hover:-translate-y-0.5 ${
          isActive
            ? 'bg-[var(--bg-hover)]'
            : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
        }`}
      >
        {isActive && !isExiting ? (
          <motion.span
            layoutId="watchlist-active-ring"
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-[var(--accent-solid-bg)] opacity-85"
          />
        ) : (
          <span className="pointer-events-none absolute inset-0 rounded-2xl border border-transparent" />
        )}

        {/* Hover-Reveal Remove (×) Button */}
        {canRemove ? (
          <button
            type="button"
            disabled={isExiting}
            onClick={(e) => {
              e.stopPropagation();
              if (isExiting) return;
              const accepted = onRemoveTicker(ticker);
              if (accepted !== false) {
                setIsRemoving(true);
              }
            }}
            title="Remove from watchlist"
            aria-label={`Remove ${ticker.symbol} from watchlist`}
            className={`absolute -right-1.5 -top-1.5 z-20 flex h-5 w-5 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] text-[var(--ink-muted)] shadow-sm transition-all duration-150 hover:border-[var(--neg-border)] hover:bg-[var(--neg-bg)] hover:text-[var(--neg-color)] ${
              isExiting
                ? 'pointer-events-none opacity-0'
                : 'opacity-0 group-hover:opacity-100 focus:opacity-100 [@media(pointer:coarse)]:opacity-75'
            }`}
          >
            <X className="h-3 w-3" />
          </button>
        ) : null}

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

        {/* Clickable Mini Sparkline → Interactive Price History Modal */}
        <button
          type="button"
          disabled={isExiting}
          onClick={(e) => {
            e.stopPropagation();
            if (!isExiting) onOpenPriceChart(ticker);
          }}
          title="View price chart"
          aria-label={`View price chart for ${ticker.symbol}`}
          className="group/spark relative z-10 hidden shrink-0 rounded-xl border border-transparent px-1.5 py-1 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel)] sm:block"
        >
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
          <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[9.5px] font-medium text-[var(--ink-primary)] opacity-0 shadow-md transition-opacity group-hover/spark:opacity-100">
            View price chart
          </span>
        </button>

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
              borderColor: isPositive ? 'var(--pos-border)' : 'var(--neg-border)',
            }}
          >
            {isPositive ? '▲' : '▼'} {Math.abs(ticker.dayChangePct).toFixed(2)}%
          </span>
        </div>
      </div>
    </motion.div>
  );
}

export function TrackedEquitiesCard({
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
          <span className="micro-label">Tracked Equities</span>
          <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
            Watchlist
          </h2>
          <LearnSubtitle text="Pick a stock to value, or click any mini sparkline to inspect its price chart." />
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

      <div>
        <AnimatePresence initial={false}>
          {tickers.map((ticker) => (
            <WatchlistRow
              key={ticker.symbol}
              ticker={ticker}
              isActive={ticker.symbol === activeSymbol}
              canRemove={canRemove}
              onSelectTicker={onSelectTicker}
              onRemoveTicker={onRemoveTicker}
              onOpenPriceChart={onOpenPriceChart}
            />
          ))}
        </AnimatePresence>
      </div>
    </section>
  );
}
