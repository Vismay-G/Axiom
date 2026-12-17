import {
  Briefcase,
  Calculator,
  Newspaper,
  SlidersHorizontal,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { AppTab } from '../types/valuation';

interface LeftIconRailProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenSettings: () => void;
  backendOnline: boolean;
  latencyMs: number | null;
  isWakingEngine: boolean;
}

export function LeftIconRail({
  activeTab,
  onSelectTab,
  onOpenSettings,
  backendOnline,
  latencyMs,
  isWakingEngine,
}: LeftIconRailProps) {
  const navItems: {
    id: AppTab;
    label: string;
    icon: typeof Calculator;
    disabled?: boolean;
    badge?: string;
  }[] = [
    { id: 'dcf', label: 'DCF Engine', icon: Calculator },
    {
      id: 'portfolio',
      label: 'Portfolio Optimizer (v2 Coming Soon)',
      icon: Briefcase,
      disabled: true,
      badge: 'v2',
    },
    {
      id: 'news',
      label: 'Live Market News (v2 Coming Soon)',
      icon: Newspaper,
      disabled: true,
      badge: 'v2',
    },
  ];

  return (
    <aside className="hidden w-16 shrink-0 flex-col items-center justify-between border-r border-[var(--border-hairline)] bg-[var(--bg-panel)] py-4 sm:flex">
      <div className="flex flex-col items-center gap-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <div key={item.id} className="group relative flex items-center">
              <button
                type="button"
                disabled={item.disabled}
                onClick={() => !item.disabled && onSelectTab(item.id)}
                aria-label={item.label}
                className={`relative flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                  isActive
                    ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)] shadow-sm'
                    : item.disabled
                      ? 'cursor-not-allowed border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-muted)] opacity-55'
                      : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.badge ? (
                  <span className="absolute -bottom-1 -right-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-1 font-mono text-[8px] font-bold text-[var(--ink-muted)]">
                    {item.badge}
                  </span>
                ) : null}
              </button>

              <div className="pointer-events-none absolute left-14 z-40 whitespace-nowrap rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                {item.label}
              </div>
            </div>
          );
        })}

        <div className="my-1 h-px w-6 bg-[var(--border-hairline)]" />

        <div className="group relative flex items-center">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Model Settings & Reset"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <div className="pointer-events-none absolute left-14 z-40 whitespace-nowrap rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 py-1.5 text-[11px] font-medium text-[var(--ink-primary)] opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
            Model Settings / Reset
          </div>
        </div>
      </div>

      {/* Bottom Footer: Version Tag + Pulsing Status Dot + Vertical Mono Indicator */}
      <div className="flex flex-col items-center gap-2.5">
        <span className="font-mono text-[10px] font-semibold text-[var(--ink-muted)]">
          v1.0.3
        </span>

        <span
          className="font-mono text-[9px] uppercase tracking-widest text-[var(--ink-muted)]"
          style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
        >
          {isWakingEngine
            ? 'WAKING ENGINE'
            : backendOnline && latencyMs !== null
              ? `LIVE ${latencyMs}MS`
              : 'CLIENT ENGINE'}
        </span>

        <div
          className="flex items-center justify-center"
          title={
            isWakingEngine
              ? 'Waking valuation engine...'
              : backendOnline
                ? 'Live Market Proxy Online'
                : 'Zero-Lag Client Engine Active'
          }
        >
          <motion.span
            animate={{ opacity: [1, 0.35, 1] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            className="h-2.5 w-2.5 rounded-full"
            style={{
              backgroundColor: backendOnline
                ? 'var(--pos-color)'
                : 'var(--ink-primary)',
            }}
          />
        </div>
      </div>
    </aside>
  );
}
