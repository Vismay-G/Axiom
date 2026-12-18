import { Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { MutualFundProfile } from '../types/valuation';
import { WatchlistRowShell } from './WatchlistRowShell';

interface MutualFundWatchlistCardProps {
  funds: MutualFundProfile[];
  activeId: string;
  onSelectFund: (id: string) => void;
  onOpenNavChart: (fund: MutualFundProfile) => void;
  onRemoveFund: (fund: MutualFundProfile) => boolean | void;
  onOpenSearch: () => void;
}

function buildNavSparkPath(fund: MutualFundProfile): string {
  const pts =
    fund.history.length >= 3
      ? fund.history.slice(-18).map((p) => p.nav)
      : [fund.latestNav * 0.96, fund.latestNav * 0.98, fund.latestNav];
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

export function MutualFundWatchlistCard({
  funds,
  activeId,
  onSelectFund,
  onOpenNavChart,
  onRemoveFund,
  onOpenSearch,
}: MutualFundWatchlistCardProps) {
  const canRemove = funds.length > 1;

  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="micro-label">AMFI & Global ETFs</span>
          <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
            Funds Watchlist
          </h2>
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
          {funds.map((fund) => {
            const isPositive = fund.dayChangePct >= 0;
            const sparkPath = buildNavSparkPath(fund);
            const sparkColor = isPositive ? '#10B981' : '#EF4444';

            return (
              <WatchlistRowShell
                key={fund.id}
                isActive={fund.id === activeId}
                canRemove={canRemove}
                removeLabel={`Remove ${fund.name} from watchlist`}
                ringLayoutId="mf-watchlist-active-ring"
                onSelect={() => onSelectFund(fund.id)}
                onRemove={() => onRemoveFund(fund)}
              >
                {() => (
                  <>
                    <div className="relative z-10 min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-mono text-[12.5px] font-bold text-[var(--ink-primary)]">
                          {fund.source === 'amfi' ? fund.amc.split(' ')[0] : fund.symbol}
                        </span>
                        <span className="shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[var(--ink-muted)]">
                          {fund.plan}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[var(--ink-muted)]">
                        {fund.name}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenNavChart(fund);
                      }}
                      title={`Expand ${fund.name} NAV chart`}
                      className="relative z-10 -my-1 -mr-1 flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-2 py-1 transition-colors hover:bg-black/[0.04] [[data-theme=dark]_&]:hover:bg-white/[0.06]"
                    >
                      <div className="hidden shrink-0 sm:block">
                        <svg width="38" height="16" viewBox="0 0 38 16" aria-hidden="true">
                          <motion.path
                            key={`${fund.id}-${fund.latestNav}`}
                            d={sparkPath}
                            fill="none"
                            stroke={sparkColor}
                            strokeWidth={1.85}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            initial={{ pathLength: 0, opacity: 0.35 }}
                            animate={{ pathLength: 1, opacity: 1 }}
                            transition={{ duration: 0.55, ease: 'easeOut' }}
                          />
                        </svg>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="font-mono text-[13px] font-semibold text-[var(--ink-primary)]">
                          {fund.currencySymbol}
                          {fund.latestNav.toLocaleString('en-US', {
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
                          {isPositive ? '▲' : '▼'} {Math.abs(fund.dayChangePct).toFixed(2)}%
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
