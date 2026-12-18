import { X } from 'lucide-react';
import { motion, useIsPresent } from 'motion/react';
import { useState, type ReactNode } from 'react';

interface WatchlistRowShellProps {
  isActive: boolean;
  canRemove: boolean;
  removeLabel: string;
  ringLayoutId: string;
  onSelect: () => void;
  onRemove: () => boolean | void;
  children: (isExiting: boolean) => ReactNode;
}

/**
 * Two-layer collapsing watchlist wrapper that guarantees non-overlapping,
 * non-bouncing exits and immediate pointer-events lock on rapid removals.
 */
export function WatchlistRowShell({
  isActive,
  canRemove,
  removeLabel,
  ringLayoutId,
  onSelect,
  onRemove,
  children,
}: WatchlistRowShellProps) {
  const isPresent = useIsPresent();
  const [isRemoving, setIsRemoving] = useState(false);
  const isExiting = !isPresent || isRemoving;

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
      className={`px-1.5 pt-1.5 pb-1 last:pb-0 ${
        isExiting ? 'pointer-events-none overflow-hidden' : 'overflow-visible'
      }`}
    >
      <div
        role="button"
        tabIndex={isExiting ? -1 : 0}
        onClick={() => {
          if (!isExiting) onSelect();
        }}
        onKeyDown={(e) => {
          if (isExiting) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect();
          }
        }}
        className={`group relative flex w-full cursor-pointer select-none [-webkit-touch-callout:none] items-center justify-between gap-2 overflow-visible rounded-2xl px-3 py-2.5 text-left transition-[colors,transform] duration-150 hover:-translate-y-0.5 ${
          isActive
            ? 'bg-[var(--bg-hover)]'
            : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
        }`}
      >
        {isActive && !isExiting ? (
          <motion.span
            layoutId={ringLayoutId}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-[var(--accent-solid-bg)] opacity-85"
          />
        ) : (
          <span className="pointer-events-none absolute inset-0 rounded-2xl border border-transparent" />
        )}

        {canRemove ? (
          <button
            type="button"
            disabled={isExiting}
            onClick={(e) => {
              e.stopPropagation();
              if (isExiting) return;
              const accepted = onRemove();
              if (accepted !== false) {
                setIsRemoving(true);
              }
            }}
            title="Remove from watchlist"
            aria-label={removeLabel}
            className={`absolute -right-2 -top-2 z-20 flex h-[22px] w-[22px] cursor-pointer items-center justify-center rounded-full border border-zinc-400/80 bg-white text-zinc-700 shadow-sm ring-2 ring-white transition-all duration-150 hover:border-rose-400 hover:bg-rose-50 hover:text-rose-600 active:scale-95 [[data-theme=dark]_&]:border-zinc-500/80 [[data-theme=dark]_&]:bg-[#2C2C32] [[data-theme=dark]_&]:text-zinc-100 [[data-theme=dark]_&]:shadow-md [[data-theme=dark]_&]:ring-[#1D1D21] [[data-theme=dark]_&]:hover:border-rose-400 [[data-theme=dark]_&]:hover:bg-rose-500/20 [[data-theme=dark]_&]:hover:text-rose-300 ${
              isExiting
                ? 'pointer-events-none opacity-0'
                : 'opacity-95 group-hover:opacity-100 focus:opacity-100'
            }`}
          >
            <X className="h-3 w-3" strokeWidth={2.25} />
          </button>
        ) : null}

        {children(isExiting)}
      </div>
    </motion.div>
  );
}
