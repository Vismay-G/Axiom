import {
  ArrowUpRight,
  Bookmark,
  Check,
  Clock,
  RefreshCw,
  Share2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { DataFreshnessState } from '../../types/valuation';

interface SnapshotHeaderProps {
  name: string;
  symbol: string;
  categoryBadge: string;
  subCategory?: string;
  priceFormatted: string;
  priceLabel: string;
  dayChangePct: number;
  timestampLabel: string;
  freshnessState: DataFreshnessState;
  freshnessLabel: string;
  isTracked: boolean;
  onToggleWatchlist?: () => void;
  onShare: () => void;
  shareCopied: boolean;
  onOpenTerminal: () => void;
  onRefreshLive?: () => void;
  refreshing?: boolean;
}

export function SnapshotHeader({
  name,
  symbol,
  categoryBadge,
  subCategory,
  priceFormatted,
  priceLabel,
  dayChangePct,
  timestampLabel,
  freshnessState,
  freshnessLabel,
  isTracked,
  onToggleWatchlist,
  onShare,
  shareCopied,
  onOpenTerminal,
  onRefreshLive,
  refreshing = false,
}: SnapshotHeaderProps) {
  const isPositive = dayChangePct >= 0;

  return (
    <section className="axiom-card rounded-3xl p-4 sm:p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        {/* Left: Identity */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
              {symbol}
            </span>
            <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--ink-secondary)]">
              {categoryBadge}
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold"
              style={
                freshnessState === 'available'
                  ? {
                      color: 'var(--pos-ink)',
                      backgroundColor: 'var(--pos-bg)',
                      borderColor: 'var(--pos-border)',
                    }
                  : {
                      color: 'var(--ink-secondary)',
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-strong)',
                    }
              }
            >
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>{freshnessLabel}</span>
            </span>
          </div>

          <h1 className="mt-2.5 text-xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-2xl">
            {name}
          </h1>

          {subCategory ? (
            <p className="mt-1 text-xs text-[var(--ink-muted)] sm:text-sm">
              {subCategory}
            </p>
          ) : null}

          {/* Action Chips */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            {onToggleWatchlist ? (
              <button
                type="button"
                onClick={onToggleWatchlist}
                aria-pressed={isTracked}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors ${
                  isTracked
                    ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                    : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Bookmark
                  className={`h-3.5 w-3.5 ${isTracked ? 'fill-current' : ''}`}
                  aria-hidden="true"
                />
                <span>{isTracked ? 'In Watchlist' : 'Add to Watchlist'}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onShare}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              {shareCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--pos-color)]" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />
                  <span>Share</span>
                </>
              )}
            </button>

            {onRefreshLive ? (
              <button
                type="button"
                onClick={onRefreshLive}
                disabled={refreshing}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{refreshing ? 'Refreshing' : 'Refresh'}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onOpenTerminal}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
            >
              <span>Open in Terminal</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Right: Price / NAV & Daily Change */}
        <div className="flex shrink-0 flex-col gap-1.5 border-t border-[var(--border-hairline)] pt-3 md:items-end md:border-t-0 md:pt-0 md:text-right">
          <div className="flex flex-wrap items-baseline justify-between gap-3 md:flex-col md:items-end md:gap-1">
            <div>
              <div className="micro-label">{priceLabel}</div>
              <div className="mt-1 font-mono text-2xl font-bold tracking-tight text-[var(--ink-primary)] tabular-nums sm:text-3xl">
                {priceFormatted}
              </div>
            </div>

            <span
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums"
              style={{
                color: isPositive ? 'var(--pos-ink)' : 'var(--neg-ink)',
                backgroundColor: isPositive ? 'var(--pos-bg)' : 'var(--neg-bg)',
                borderColor: isPositive ? 'var(--pos-border)' : 'var(--neg-border)',
              }}
            >
              {isPositive ? (
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
              ) : (
                <TrendingDown className="h-3 w-3" aria-hidden="true" />
              )}
              <span>
                {isPositive ? '+' : ''}
                {dayChangePct.toFixed(2)}% today
              </span>
            </span>
          </div>

          <span className="font-mono text-[11px] text-[var(--ink-muted)]">
            As of {timestampLabel}
          </span>
        </div>
      </div>
    </section>
  );
}
