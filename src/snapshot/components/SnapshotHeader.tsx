import {
  ArrowUpRight,
  ChevronDown,
  Clock,
  RefreshCw,
  Star,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  autoUpdate,
  flip,
  FloatingPortal,
  offset,
  shift,
  useFloating,
} from '@floating-ui/react';
import {
  WatchlistPopoverSheet,
  type WatchlistEntryItem,
} from '../../components/terminal/WatchlistPopoverSheet';
import type { DataFreshnessState } from '../../types/valuation';
import type { TrustTransparencyInfo } from '../types/snapshot';

export interface SnapshotHeaderMetric {
  label: string;
  value: string;
  tone?: 'positive' | 'negative' | 'neutral';
  isBadge?: boolean;
}

interface SnapshotHeaderProps {
  name: string;
  symbol: string;
  categoryBadge: string;
  subCategory?: string;
  freshnessState: DataFreshnessState;
  freshnessLabel: string;
  trust: TrustTransparencyInfo;
  metrics: SnapshotHeaderMetric[];
  isTracked: boolean;
  onToggleWatchlist?: () => void;
  watchlistTitle: string;
  watchlistItems: WatchlistEntryItem[];
  activeWatchlistId: string;
  canRemoveWatchlistItem: boolean;
  hasRemovedSeeds?: boolean;
  onSelectWatchlistItem: (id: string) => void;
  onRemoveWatchlistItem: (id: string) => void;
  onOpenChartFromWatchlist: (id: string) => void;
  onOpenAddWatchlist: () => void;
  onRestoreWatchlistDefaults?: () => void;
  onOpenTerminal: () => void;
  onRefreshLive?: () => void;
  refreshing?: boolean;
}

export function SnapshotHeader({
  name,
  symbol,
  categoryBadge,
  subCategory,
  freshnessState,
  freshnessLabel,
  trust,
  metrics,
  isTracked,
  onToggleWatchlist,
  watchlistTitle,
  watchlistItems,
  activeWatchlistId,
  canRemoveWatchlistItem,
  hasRemovedSeeds,
  onSelectWatchlistItem,
  onRemoveWatchlistItem,
  onOpenChartFromWatchlist,
  onOpenAddWatchlist,
  onRestoreWatchlistDefaults,
  onOpenTerminal,
  onRefreshLive,
  refreshing = false,
}: SnapshotHeaderProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const statusBtnRef = useRef<HTMLButtonElement | null>(null);

  const { refs: statusRefs, floatingStyles: statusStyles } = useFloating({
    open: statusOpen,
    elements: { reference: statusBtnRef.current },
    placement: 'bottom-start',
    whileElementsMounted: autoUpdate,
    middleware: [offset(8), flip(), shift({ padding: 12 })],
  });

  useEffect(() => {
    if (!statusOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStatusOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        statusRefs.floating.current &&
        !statusRefs.floating.current.contains(target) &&
        (!statusBtnRef.current || !statusBtnRef.current.contains(target))
      ) {
        setStatusOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [statusOpen, statusRefs.floating]);

  return (
    <header className="border-b border-[var(--border-divider)] bg-[var(--bg-header)]/65 py-4 transition-colors md:py-5">
      <div className="axiom-container flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        {/* Left: Prominent Asset Name + [ ★ | ⌄ ] + Status Pill */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="min-w-0 text-[22px] font-semibold tracking-tight text-[var(--ink-primary)] sm:text-[26px] sm:leading-tight">
              {name}
            </h1>

            {/* Split Watchlist Control [ ★ | ⌄ ] */}
            <div ref={anchorRef} className="relative inline-flex shrink-0 items-center">
              <div className="inline-flex h-8 items-center overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)]">
                {onToggleWatchlist ? (
                  <>
                    <button
                      type="button"
                      onClick={onToggleWatchlist}
                      aria-label={isTracked ? 'Remove from watchlist' : 'Add to watchlist'}
                      aria-pressed={isTracked}
                      title={
                        isTracked
                          ? 'Saved in Watchlist (click to remove)'
                          : 'Save to Watchlist'
                      }
                      className="flex h-8 w-8 items-center justify-center text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                    >
                      <Star
                        className="watchlist-star h-3.5 w-3.5"
                        fill={isTracked ? 'currentColor' : 'none'}
                        aria-hidden="true"
                      />
                    </button>
                    <span
                      aria-hidden="true"
                      className="h-4 w-px bg-[var(--border-divider)]"
                    />
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={() => setDropdownOpen((prev) => !prev)}
                  aria-expanded={dropdownOpen}
                  aria-haspopup="dialog"
                  aria-label="Open watchlist menu"
                  title="Switch tracked asset"
                  className={`flex h-8 w-7 items-center justify-center transition-colors ${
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
                pinned={false}
                title={watchlistTitle}
                items={watchlistItems}
                activeId={activeWatchlistId}
                canRemove={canRemoveWatchlistItem}
                hasRemovedSeeds={hasRemovedSeeds}
                onSelect={onSelectWatchlistItem}
                onRemove={onRemoveWatchlistItem}
                onOpenChart={onOpenChartFromWatchlist}
                onOpenAdd={onOpenAddWatchlist}
                onTogglePin={() => setDropdownOpen(false)}
                onRestoreDefaults={onRestoreWatchlistDefaults}
              />
            </div>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)]">
            <span className="font-mono font-medium text-[var(--ink-secondary)]">
              {symbol}
            </span>
            <span aria-hidden="true">·</span>
            <span>{categoryBadge}</span>
            {subCategory ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{subCategory}</span>
              </>
            ) : null}
            <span aria-hidden="true">·</span>
            <button
              ref={statusBtnRef}
              type="button"
              onClick={() => setStatusOpen((prev) => !prev)}
              aria-expanded={statusOpen}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
              style={
                freshnessState === 'available'
                  ? { color: 'var(--pos-ink)' }
                  : freshnessState === 'illustrative' || freshnessState === 'unavailable'
                    ? { color: 'var(--neg-ink)' }
                    : { color: 'var(--ink-secondary)' }
              }
            >
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>{freshnessLabel}</span>
            </button>
          </div>
        </div>

        {/* Right: 4-Metric Horizontal Strip (2x2 on mobile) + Compact Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end">
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:flex-wrap sm:items-center sm:gap-0">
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

              return (
                <div key={m.label} className="flex items-center">
                  {idx > 0 ? (
                    <span
                      aria-hidden="true"
                      className="mx-4 hidden h-9 w-px bg-[var(--border-divider)] sm:block xl:mx-5"
                    />
                  ) : null}
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                      {m.label}
                    </div>
                    <div className="mt-0.5 flex items-center">
                      {m.isBadge ? (
                        <span
                          className="inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-sm font-semibold tabular-nums"
                          style={toneStyle}
                        >
                          {m.value}
                        </span>
                      ) : (
                        <span
                          className="whitespace-nowrap font-mono text-xl font-semibold tracking-tight tabular-nums sm:text-[24px] sm:leading-tight"
                          style={toneStyle}
                        >
                          {m.value}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {onRefreshLive ? (
              <button
                type="button"
                onClick={onRefreshLive}
                disabled={refreshing}
                aria-label="Refresh live quotes"
                title="Refresh market data"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
            ) : null}
            <button
              type="button"
              onClick={onOpenTerminal}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-solid-ink)] transition-opacity hover:opacity-90"
            >
              <span>Open in Terminal</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Data Status Transparency Popover */}
      {statusOpen ? (
        <FloatingPortal>
          <div
            ref={statusRefs.setFloating}
            role="dialog"
            aria-label="Data freshness and source details"
            style={statusStyles}
            className="z-[70] w-[320px] max-w-[calc(100vw-24px)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-4 text-xs shadow-xl"
          >
            <div className="font-semibold text-[var(--ink-primary)]">
              {trust.freshnessLabel}
            </div>
            <p className="mt-1 leading-relaxed text-[var(--ink-secondary)]">
              {trust.freshnessDetail}
            </p>
            <dl className="mt-3 space-y-1.5 border-t border-[var(--border-divider)] pt-2.5 font-mono text-[11px]">
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--ink-muted)]">Market feed</dt>
                <dd className="text-right text-[var(--ink-primary)]">
                  {trust.marketDataProvider}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--ink-muted)]">Reporting period</dt>
                <dd className="text-right text-[var(--ink-primary)]">
                  {trust.reportingPeriod}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--ink-muted)]">Updated</dt>
                <dd className="text-right text-[var(--ink-primary)]">
                  {trust.marketObservationTime}
                </dd>
              </div>
            </dl>
            {trust.unavailableFields.length > 0 ? (
              <p className="mt-2 text-[11px] text-[var(--ink-muted)]">
                Unavailable: {trust.unavailableFields.join(', ')}
              </p>
            ) : null}
          </div>
        </FloatingPortal>
      ) : null}
    </header>
  );
}
