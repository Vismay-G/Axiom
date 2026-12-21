import { SlidersHorizontal } from 'lucide-react';
import { motion } from 'motion/react';
import type { KeyboardEvent } from 'react';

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

export function TerminalSubNav<T extends string>({
  items,
  activeId,
  onSelect,
  layoutId = 'terminal-subnav-underline',
  onOpenMobileAssumptions,
  assumptionsLabel = 'Assumptions',
}: TerminalSubNavProps<T>) {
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
    <div className="border-b border-[var(--border-divider)] bg-[var(--bg-canvas)]">
      <div className="axiom-container flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Terminal workspace sections"
          className="flex min-w-0 flex-wrap items-center gap-1 sm:gap-2"
        >
          {items.map((item, idx) => {
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => onSelect(item.id)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
                className={`relative flex min-h-[44px] items-center px-2.5 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] sm:px-3.5 sm:text-sm ${
                  active
                    ? 'font-bold text-[var(--ink-primary)]'
                    : 'font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span className="whitespace-nowrap">{item.label}</span>
                {active ? (
                  <motion.span
                    layoutId={layoutId}
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-full bg-[var(--ink-primary)]"
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        {onOpenMobileAssumptions ? (
          <button
            type="button"
            onClick={onOpenMobileAssumptions}
            className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)] sm:inline-flex lg:hidden"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{assumptionsLabel}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
