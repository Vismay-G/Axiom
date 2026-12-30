import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

export interface TerminalSubNavItem<T extends string> {
  id: T;
  label: string;
}

interface TerminalSubNavProps<T extends string> {
  items: ReadonlyArray<TerminalSubNavItem<T>>;
  activeId: T;
  onSelect: (id: T) => void;
  layoutId?: string;
  onOpenMobileAssumptions?: () => void;
  assumptionsLabel?: string;
}

const PHONE_VISIBLE_COUNT = 3;
const TABLET_VISIBLE_COUNT = 6;

export function TerminalSubNav<T extends string>({
  items,
  activeId,
  onSelect,
  layoutId = 'terminal-subnav-underline',
  onOpenMobileAssumptions,
  assumptionsLabel = 'Assumptions',
}: TerminalSubNavProps<T>) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  const hasOverflow = items.length > 4;
  const activeIdx = Math.max(
    0,
    items.findIndex((i) => i.id === activeId),
  );
  const activeItem = items[activeIdx];
  const phoneActiveInMore = hasOverflow && activeIdx >= PHONE_VISIBLE_COUNT;
  const tabletActiveInMore = hasOverflow && activeIdx >= TABLET_VISIBLE_COUNT;

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent | globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMoreOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [moreOpen]);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onSelect(items[(idx + 1) % items.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onSelect(items[(idx - 1 + items.length) % items.length].id);
    }
  };

  return (
    <div className="border-b border-[var(--border-divider)] bg-[var(--bg-panel)]">
      <div className="flex h-[38px] items-center justify-between gap-2 px-3">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <div
            role="tablist"
            aria-label="Terminal workspace sections"
            className="no-scrollbar flex min-w-0 flex-nowrap items-center gap-1 overflow-x-auto"
          >
            {items.map((item, idx) => {
              const active = item.id === activeId;
              const visibilityClass = !hasOverflow
                ? 'flex'
                : idx >= TABLET_VISIBLE_COUNT
                  ? 'hidden lg:flex'
                  : idx >= PHONE_VISIBLE_COUNT
                    ? 'hidden sm:flex'
                    : 'flex';
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  onClick={() => onSelect(item.id)}
                  onKeyDown={(e) => handleKeyDown(e, idx)}
                  className={`relative h-[38px] shrink-0 items-center px-2 text-[12px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] ${visibilityClass} ${
                    active
                      ? 'font-semibold text-[var(--ink-primary)]'
                      : 'font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span className="whitespace-nowrap">{item.label}</span>
                  {active ? (
                    <motion.span
                      layoutId={layoutId}
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-x-1 bottom-0 h-[2px] bg-[var(--ink-primary)]"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Overflow menu sits OUTSIDE overflow-x-auto tablist so it is never clipped */}
          {hasOverflow ? (
            <div
              ref={moreRef}
              className={`relative shrink-0 ${
                items.length > TABLET_VISIBLE_COUNT ? 'lg:hidden' : 'sm:hidden'
              }`}
            >
              <button
                type="button"
                onClick={() => setMoreOpen((p) => !p)}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                aria-label="More workspace sections"
                className={`relative flex h-[38px] items-center gap-1 px-2 text-[12px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] ${
                  phoneActiveInMore
                    ? 'font-semibold text-[var(--ink-primary)]'
                    : 'font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                } ${
                  !tabletActiveInMore && phoneActiveInMore
                    ? 'sm:font-medium sm:text-[var(--ink-muted)]'
                    : ''
                }`}
              >
                <span className="max-w-[96px] truncate sm:hidden">
                  {phoneActiveInMore && activeItem ? activeItem.label : 'More'}
                </span>
                <span className="hidden max-w-[120px] truncate sm:inline">
                  {tabletActiveInMore && activeItem ? activeItem.label : 'More'}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                    moreOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
                {phoneActiveInMore ? (
                  <span
                    className={`absolute inset-x-1 bottom-0 h-[2px] bg-[var(--ink-primary)] ${
                      tabletActiveInMore ? '' : 'sm:hidden'
                    }`}
                  />
                ) : null}
              </button>

              {moreOpen ? (
                <div
                  role="menu"
                  aria-label="More sections"
                  className="axiom-thin-scroll absolute right-0 top-[38px] z-50 max-h-[65vh] w-44 overflow-y-auto rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1 shadow-xl sm:left-0 sm:right-auto"
                >
                  {items.slice(PHONE_VISIBLE_COUNT).map((item, sliceIdx) => {
                    const active = item.id === activeId;
                    const tabletInline =
                      sliceIdx + PHONE_VISIBLE_COUNT < TABLET_VISIBLE_COUNT;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        aria-current={active ? 'page' : undefined}
                        onClick={() => {
                          onSelect(item.id);
                          setMoreOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-[5px] px-2.5 py-2 text-left text-[12px] transition-colors hover:bg-[var(--bg-hover)] ${
                          tabletInline ? 'sm:hidden' : ''
                        } ${
                          active
                            ? 'bg-[var(--bg-hover)] font-semibold text-[var(--ink-primary)]'
                            : 'font-medium text-[var(--ink-secondary)]'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {active ? (
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ink-primary)]"
                            aria-hidden="true"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {onOpenMobileAssumptions ? (
          <button
            type="button"
            onClick={onOpenMobileAssumptions}
            className="hidden shrink-0 items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)] sm:inline-flex 2xl:hidden"
          >
            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
            <span>{assumptionsLabel}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
