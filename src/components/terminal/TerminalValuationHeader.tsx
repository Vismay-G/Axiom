import { ArrowUpRight, ChevronDown, SlidersHorizontal, Star } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import {
  WatchlistPopoverSheet,
  type WatchlistEntryItem,
} from './WatchlistPopoverSheet';

export interface ValuationHeaderMetric {
  label: string;
  value: string;
  sublabel?: string;
  tone?: 'positive' | 'negative' | 'neutral';
  isBadge?: boolean;
  onClick?: () => void;
  clickTitle?: string;
}

interface TerminalValuationHeaderProps {
  title: string;
  subtitle: string;
  metrics: ValuationHeaderMetric[];
  isStarred: boolean;
  onToggleStar: () => void;
  watchlistTitle: string;
  watchlistItems: WatchlistEntryItem[];
  activeWatchlistId: string;
  canRemoveWatchlistItem: boolean;
  watchlistPinned: boolean;
  hasRemovedSeeds?: boolean;
  onSelectWatchlistItem: (id: string) => void;
  onRemoveWatchlistItem: (id: string) => void;
  onOpenChartFromWatchlist: (id: string) => void;
  onOpenAddWatchlist: () => void;
  onTogglePinWatchlist: () => void;
  onRestoreWatchlistDefaults?: () => void;
  onOpenMobileAssumptions?: () => void;
  mobileAssumptionsLabel?: string;
}

export function TerminalValuationHeader({
  title,
  subtitle,
  metrics,
  isStarred,
  onToggleStar,
  watchlistTitle,
  watchlistItems,
  activeWatchlistId,
  canRemoveWatchlistItem,
  watchlistPinned,
  hasRemovedSeeds,
  onSelectWatchlistItem,
  onRemoveWatchlistItem,
  onOpenChartFromWatchlist,
  onOpenAddWatchlist,
  onTogglePinWatchlist,
  onRestoreWatchlistDefaults,
  onOpenMobileAssumptions,
  mobileAssumptionsLabel = 'Assumptions',
}: TerminalValuationHeaderProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [showCompactSticky, setShowCompactSticky] = useState(false);
  const headerRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowCompactSticky(!entry.isIntersecting);
      },
      { threshold: 0, rootMargin: '-56px 0px 0px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const spotMetric = metrics[0];
  const fvMetric = metrics[1];
  const upsideMetric = metrics[2];

  return (
    <>
      <div
        ref={headerRef}
        className="border-b border-[var(--border-divider)] bg-[var(--bg-header)]/70 py-3.5 transition-colors md:py-4"
      >
        <div className="axiom-container flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
          {/* Left: Prominent Company Name + [ ★ | ⌄ ] Split Watchlist Control */}
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="min-w-0 text-lg font-bold tracking-tight text-[var(--ink-primary)] sm:text-[22px] sm:leading-tight">
                  {title}
                </h1>

                {/* Split Watchlist Control [ ★ | ⌄ ] */}
                <div ref={anchorRef} className="relative inline-flex shrink-0 items-center">
                  <div className="inline-flex h-8 items-center overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)]">
                    <button
                      type="button"
                      onClick={onToggleStar}
                      aria-label={isStarred ? 'Remove from watchlist' : 'Add to watchlist'}
                      aria-pressed={isStarred}
                      title={isStarred ? 'Saved in Watchlist (click to remove)' : 'Save to Watchlist'}
                      className="flex h-8 w-8 items-center justify-center text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)]"
                    >
                      <Star
                        className="watchlist-star h-3.5 w-3.5"
                        fill={isStarred ? 'currentColor' : 'none'}
                        aria-hidden="true"
                      />
                    </button>
                    <span aria-hidden="true" className="h-4 w-px bg-[var(--border-divider)]" />
                    <button
                      type="button"
                      onClick={() => setDropdownOpen((prev) => !prev)}
                      aria-expanded={dropdownOpen}
                      aria-haspopup="dialog"
                      aria-label="Open watchlist menu"
                      title="Browse Watchlist"
                      className={`flex h-8 w-7 items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] ${
                        dropdownOpen
                          ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                          : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-150 ${
                          dropdownOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <WatchlistPopoverSheet
                    open={dropdownOpen}
                    onClose={() => setDropdownOpen(false)}
                    anchorRef={anchorRef}
                    pinned={watchlistPinned}
                    title={watchlistTitle}
                    items={watchlistItems}
                    activeId={activeWatchlistId}
                    canRemove={canRemoveWatchlistItem}
                    hasRemovedSeeds={hasRemovedSeeds}
                    onSelect={onSelectWatchlistItem}
                    onRemove={onRemoveWatchlistItem}
                    onOpenChart={onOpenChartFromWatchlist}
                    onOpenAdd={onOpenAddWatchlist}
                    onTogglePin={() => {
                      onTogglePinWatchlist();
                      setDropdownOpen(false);
                    }}
                    onRestoreDefaults={onRestoreWatchlistDefaults}
                  />
                </div>
              </div>

              <p className="mt-1 truncate font-mono text-xs text-[var(--ink-muted)]">
                {subtitle}
              </p>
            </div>

            {onOpenMobileAssumptions ? (
              <button
                type="button"
                onClick={onOpenMobileAssumptions}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] lg:hidden"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{mobileAssumptionsLabel}</span>
              </button>
            ) : null}
          </div>

          {/* Right: Prominent Horizontal Metrics Strip (2x2 on Mobile, Divider-Separated Row on Desktop) */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-[var(--border-hairline)] pt-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-0 sm:border-t-0 sm:pt-0">
            {metrics.map((m, idx) => {
              const toneStyle =
                m.tone === 'positive'
                  ? {
                      color: 'var(--pos-ink)',
                      backgroundColor: m.isBadge ? 'var(--pos-bg)' : undefined,
                      borderColor: m.isBadge ? 'var(--pos-border)' : undefined,
                    }
                  : m.tone === 'negative'
                    ? {
                        color: 'var(--neg-ink)',
                        backgroundColor: m.isBadge ? 'var(--neg-bg)' : undefined,
                        borderColor: m.isBadge ? 'var(--neg-border)' : undefined,
                      }
                    : { color: 'var(--ink-primary)' };

              const inner = (
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[var(--ink-muted)]">
                    <span className="truncate">{m.label}</span>
                    {m.onClick ? (
                      <ArrowUpRight className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
                    ) : null}
                  </div>
                  <div className="mt-1 flex items-center">
                    {m.isBadge ? (
                      <span
                        className="inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-sm font-bold tabular-nums sm:text-base"
                        style={toneStyle}
                      >
                        {m.value}
                      </span>
                    ) : (
                      <span
                        className="whitespace-nowrap font-mono text-lg font-bold tracking-tight tabular-nums sm:text-[22px] sm:leading-tight"
                        style={toneStyle}
                      >
                        {m.value}
                      </span>
                    )}
                  </div>
                </div>
              );

              return (
                <div key={m.label} className="flex items-center">
                  {idx > 0 ? (
                    <span
                      aria-hidden="true"
                      className="mx-4 hidden h-9 w-px bg-[var(--border-divider)] sm:block xl:mx-5"
                    />
                  ) : null}
                  {m.onClick ? (
                    <button
                      type="button"
                      onClick={m.onClick}
                      title={m.clickTitle}
                      className="rounded-xl px-1.5 py-1 -mx-1.5 -my-1 text-left transition-colors hover:bg-[var(--bg-hover)]"
                    >
                      {inner}
                    </button>
                  ) : (
                    inner
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Compact Sticky Summary Strip when scrolled down (zero layout shift, respects sidebar width) */}
      <AnimatePresence>
        {showCompactSticky ? (
          <div
            style={{ top: 'var(--axiom-header-h, 56px)' }}
            className="sticky z-20 h-0 overflow-visible"
          >
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className="border-b border-[var(--border-divider)] bg-[var(--bg-header)]/95 py-2 shadow-sm backdrop-blur-md"
            >
              <div className="axiom-container flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="truncate text-xs font-bold text-[var(--ink-primary)] sm:text-sm">
                    {title}
                  </span>
                  <span className="hidden font-mono text-[11px] text-[var(--ink-muted)] sm:inline">
                    {subtitle}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums">
                  {spotMetric ? (
                    <span className="hidden text-[var(--ink-secondary)] sm:inline">
                      <span className="text-[var(--ink-muted)]">{spotMetric.label}: </span>
                      <strong className="text-[var(--ink-primary)]">{spotMetric.value}</strong>
                    </span>
                  ) : null}
                  {fvMetric ? (
                    <span>
                      <span className="text-[var(--ink-muted)]">{fvMetric.label}: </span>
                      <strong className="text-[var(--ink-primary)]">{fvMetric.value}</strong>
                    </span>
                  ) : null}
                  {upsideMetric ? (
                    <span
                      className="rounded-full border px-2 py-0.5 text-[11px] font-bold"
                      style={
                        upsideMetric.tone === 'positive'
                          ? {
                              color: 'var(--pos-ink)',
                              backgroundColor: 'var(--pos-bg)',
                              borderColor: 'var(--pos-border)',
                            }
                          : upsideMetric.tone === 'negative'
                            ? {
                                color: 'var(--neg-ink)',
                                backgroundColor: 'var(--neg-bg)',
                                borderColor: 'var(--neg-border)',
                              }
                            : {
                                color: 'var(--ink-primary)',
                                backgroundColor: 'var(--bg-surface)',
                                borderColor: 'var(--border-strong)',
                              }
                      }
                    >
                      {upsideMetric.value}
                    </span>
                  ) : null}
                  {onOpenMobileAssumptions ? (
                    <button
                      type="button"
                      onClick={onOpenMobileAssumptions}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[11px] font-semibold text-[var(--ink-primary)] lg:hidden"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      <span>Inputs</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
