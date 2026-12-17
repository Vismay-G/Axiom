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

export function TrackedEquitiesCard({
  tickers,
  activeSymbol,
  onSelectTicker,
  onOpenSearch,
}: TrackedEquitiesCardProps) {
  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="micro-label">Tracked Equities</span>
          <h2 className="mt-0.5 text-sm font-bold text-[var(--ink-primary)]">
            Watchlist
          </h2>
          <LearnSubtitle text="Pick a stock to value or add any global/Indian company." />
        </div>
        <button
          type="button"
          onClick={onOpenSearch}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          <Plus className="h-3 w-3" />
          <span>Add</span>
        </button>
      </div>

      <div className="space-y-1.5">
        {tickers.map((ticker) => {
          const isActive = ticker.symbol === activeSymbol;
          const isPositive = ticker.dayChangePct >= 0;

          return (
            <motion.button
              key={ticker.symbol}
              type="button"
              whileHover={{ y: -1 }}
              transition={{ duration: 0.12 }}
              onClick={() => onSelectTicker(ticker.symbol)}
              className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2 text-left transition-colors ${
                isActive
                  ? 'border-[var(--border-strong)] bg-[var(--bg-hover)]'
                  : 'border-transparent bg-[var(--bg-surface)] hover:border-[var(--border-hairline)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <div className="min-w-0 pr-2">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-mono text-xs font-bold text-[var(--ink-primary)]">
                    {ticker.symbol}
                  </span>
                  <span className="shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--ink-muted)]">
                    {ticker.exchange}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-[var(--ink-muted)]">
                  {ticker.name}
                </p>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="font-mono text-xs font-semibold text-[var(--ink-primary)]">
                  {ticker.currencySymbol}
                  {ticker.spotPrice.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>

                <span
                  className="inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold"
                  style={{
                    color: isPositive ? 'var(--pos-color)' : 'var(--neg-color)',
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
