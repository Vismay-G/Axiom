import { Pin, PinOff, Plus, RotateCcw, Search, X } from 'lucide-react';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useBackClose } from '../../hooks/useBackClose';

export interface WatchlistEntryItem {
  id: string;
  symbol: string;
  name: string;
  sublabel: string;
  badge?: string;
  priceText: string;
  dayChangePct: number;
  sparkline: number[];
}

interface WatchlistListContentProps {
  title: string;
  items: WatchlistEntryItem[];
  activeId: string;
  canRemove: boolean;
  pinned: boolean;
  hasRemovedSeeds?: boolean;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onOpenChart: (id: string) => void;
  onOpenAdd: () => void;
  onTogglePin: () => void;
  onRestoreDefaults?: () => void;
  onClose?: () => void;
  compactMaxHeightClass?: string;
}

function buildSparkPath(pts: number[], positive: boolean): string {
  const base = pts.length >= 3 ? pts : [100, 102, 101, 104];
  const last = base[base.length - 1] || 100;
  const arr = pts.length >= 3 ? pts : [...base, last * (positive ? 1.025 : 0.975)];
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  const span = Math.max(1e-6, max - min);
  const w = 36;
  const h = 14;
  return arr
    .map((val, idx) => {
      const x = (idx / Math.max(1, arr.length - 1)) * w;
      const y = h - 2 - ((val - min) / span) * (h - 4);
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

export function WatchlistListContent({
  title,
  items,
  activeId,
  canRemove,
  pinned,
  hasRemovedSeeds = false,
  onSelect,
  onRemove,
  onOpenChart,
  onOpenAdd,
  onTogglePin,
  onRestoreDefaults,
  onClose,
  compactMaxHeightClass = 'max-h-[320px]',
}: WatchlistListContentProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) return items;
    return items.filter(
      (item) =>
        item.symbol.toLowerCase().includes(clean) ||
        item.name.toLowerCase().includes(clean) ||
        item.sublabel.toLowerCase().includes(clean),
    );
  }, [items, query]);

  return (
    <div className="flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-[var(--ink-primary)]">{title}</h3>
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-muted)]">
            {items.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {hasRemovedSeeds && onRestoreDefaults ? (
            <button
              type="button"
              onClick={onRestoreDefaults}
              title="Restore default watchlist items"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onTogglePin}
            title={pinned ? 'Unpin Watchlist to dropdown' : 'Pin Watchlist above Assumptions'}
            aria-label={pinned ? 'Unpin Watchlist' : 'Pin Watchlist'}
            className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors ${
              pinned
                ? 'border-[var(--accent-solid-bg)] bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
            <span>{pinned ? 'Unpin' : 'Pin'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAdd}
            className="inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--accent-solid-bg)] px-2.5 text-[11px] font-bold text-[var(--accent-solid-ink)] transition-opacity hover:opacity-90"
          >
            <Plus className="h-3 w-3" />
            <span>Add</span>
          </button>

          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Watchlist"
              className="hidden h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] sm:inline-flex"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Filter Input */}
      <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5">
        <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter watchlist..."
          aria-label="Filter watchlist"
          className="w-full bg-transparent text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear filter"
            className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-3 w-3" />
          </button>
        ) : null}
      </div>

      {/* Items List */}
      <div className={`space-y-1 overflow-y-auto pr-0.5 ${compactMaxHeightClass}`}>
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-hairline)] p-4 text-center text-xs text-[var(--ink-muted)]">
            No matching items in watchlist.
          </div>
        ) : (
          filtered.map((item) => {
            const active = item.id.toUpperCase() === activeId.toUpperCase();
            const pos = item.dayChangePct >= 0;
            const sparkPath = buildSparkPath(item.sparkline, pos);
            const sparkColor = pos ? '#10B981' : '#EF4444';

            return (
              <div
                key={item.id}
                className={`group flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                  active
                    ? 'border-[var(--border-strong)] bg-[var(--bg-hover)]'
                    : 'border-transparent bg-transparent hover:border-[var(--border-hairline)] hover:bg-[var(--bg-surface)]'
                }`}
              >
                {/* Select Zone */}
                <button
                  type="button"
                  onClick={() => {
                    onSelect(item.id);
                    onClose?.();
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-mono text-xs font-bold text-[var(--ink-primary)]">
                      {item.symbol}
                    </span>
                    {item.badge ? (
                      <span className="shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-1 py-0.5 font-mono text-[9px] font-semibold text-[var(--ink-muted)]">
                        {item.badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--ink-muted)]">
                    {item.name}
                  </p>
                </button>

                {/* Chart & Price Zone */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenChart(item.id);
                    onClose?.();
                  }}
                  title={`Expand ${item.symbol} chart`}
                  className="flex shrink-0 items-center gap-2 rounded-lg px-1.5 py-1 transition-colors hover:bg-black/[0.04] [[data-theme=dark]_&]:hover:bg-white/[0.06]"
                >
                  <svg
                    width="36"
                    height="14"
                    viewBox="0 0 36 14"
                    className="hidden shrink-0 sm:block"
                    aria-hidden="true"
                  >
                    <path
                      d={sparkPath}
                      fill="none"
                      stroke={sparkColor}
                      strokeWidth={1.6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div className="text-right font-mono">
                    <div className="text-xs font-semibold text-[var(--ink-primary)]">
                      {item.priceText}
                    </div>
                    <div
                      className="text-[10px] font-semibold"
                      style={{ color: pos ? 'var(--pos-ink)' : 'var(--neg-ink)' }}
                    >
                      {pos ? '▲' : '▼'} {Math.abs(item.dayChangePct).toFixed(2)}%
                    </div>
                  </div>
                </button>

                {/* Remove Zone */}
                {canRemove ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemove(item.id);
                    }}
                    aria-label={`Remove ${item.symbol} from watchlist`}
                    title={`Remove ${item.symbol}`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] opacity-70 transition-colors hover:bg-[var(--neg-bg)] hover:text-[var(--neg-ink)] hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

interface WatchlistPopoverSheetProps extends Omit<WatchlistListContentProps, 'onClose' | 'pinned'> {
  open: boolean;
  onClose: () => void;
  anchorRef?: React.RefObject<HTMLElement | null>;
  pinned?: boolean;
}

export function WatchlistPopoverSheet({
  open,
  onClose,
  anchorRef,
  pinned = false,
  ...listProps
}: WatchlistPopoverSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );

  useBackClose(open, onClose);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        (!anchorRef?.current || !anchorRef.current.contains(target))
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, onClose, anchorRef]);

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 70 || info.velocity.y > 350) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        isMobile ? (
          <>
            <motion.div
              key="wl-mobile-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={onClose}
              className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px]"
            />
            <motion.div
              key="wl-mobile-sheet"
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-label="Watchlist"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 400, damping: 36 }}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.4 }}
              onDragEnd={handleDragEnd}
              style={{
                paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))',
              }}
              className="fixed inset-x-0 bottom-0 z-50 max-h-[82dvh] rounded-t-3xl border-t border-[var(--border-strong)] bg-[var(--bg-panel)] px-4 pt-2.5 shadow-2xl"
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)]" />
              <WatchlistListContent
                {...listProps}
                pinned={pinned}
                onClose={onClose}
                compactMaxHeightClass="max-h-[58dvh]"
              />
            </motion.div>
          </>
        ) : (
          <motion.div
            key="wl-desktop-popover"
            ref={panelRef}
            role="dialog"
            aria-label="Watchlist"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute left-0 top-full z-40 mt-2 w-[380px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-3.5 shadow-2xl"
          >
            <WatchlistListContent
              {...listProps}
              pinned={pinned}
              onClose={onClose}
              compactMaxHeightClass="max-h-[340px]"
            />
          </motion.div>
        )
      ) : null}
    </AnimatePresence>
  );
}
