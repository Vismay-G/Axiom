import { Coins, Globe2, IndianRupee, PieChart } from 'lucide-react';
import { motion } from 'motion/react';
import type { AssetWorkspace } from '../types/valuation';

interface WorkspaceSwitcherProps {
  activeWorkspace: AssetWorkspace;
  onSelectWorkspace: (workspace: AssetWorkspace) => void;
  contextSymbol?: string;
  contextBadge?: string;
}

const WORKSPACES: ReadonlyArray<{
  id: AssetWorkspace;
  label: string;
  mobileLabel: string;
  badge: string;
  icon: typeof IndianRupee;
}> = [
  {
    id: 'indian_stocks',
    label: 'Indian Stocks',
    mobileLabel: 'India',
    badge: 'NSE / BSE',
    icon: IndianRupee,
  },
  {
    id: 'global_stocks',
    label: 'Foreign Stocks',
    mobileLabel: 'Global',
    badge: 'US / Global',
    icon: Globe2,
  },
  {
    id: 'mutual_funds',
    label: 'Mutual Funds',
    mobileLabel: 'Funds',
    badge: 'AMFI & ETFs',
    icon: PieChart,
  },
  {
    id: 'crypto',
    label: 'Crypto',
    mobileLabel: 'Crypto',
    badge: 'Tokens',
    icon: Coins,
  },
];

export function WorkspaceSwitcher({
  activeWorkspace,
  onSelectWorkspace,
  contextSymbol,
  contextBadge,
}: WorkspaceSwitcherProps) {
  return (
    <nav
      aria-label="Asset Class Workspaces"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-divider)] bg-[var(--bg-header)] px-3 py-2 transition-colors duration-200 md:px-4"
    >
      <div
        role="tablist"
        aria-label="Select Asset Class"
        className="grid w-full grid-cols-4 items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5 md:flex md:w-auto md:flex-nowrap"
      >
        {WORKSPACES.map((ws) => {
          const Icon = ws.icon;
          const isActive = activeWorkspace === ws.id;
          return (
            <button
              key={ws.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectWorkspace(ws.id)}
              className={`relative inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-[9px] px-2 py-1 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] md:px-3 ${
                isActive
                  ? 'text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId="workspace-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 rounded-[9px] bg-[var(--accent-solid-bg)]"
                />
              ) : null}
              <Icon
                className={`relative z-10 block h-3.5 w-3.5 shrink-0 ${
                  isActive ? 'text-[var(--accent-solid-ink)]' : ''
                }`}
                aria-hidden="true"
              />
              <span
                className={`relative z-10 font-sans text-xs font-semibold leading-none whitespace-nowrap ${
                  isActive ? 'text-[var(--accent-solid-ink)]' : ''
                }`}
              >
                <span className="md:hidden">{ws.mobileLabel}</span>
                <span className="hidden md:inline">
                  {ws.label}
                  <span className="hidden opacity-75 xl:inline"> · {ws.badge}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {contextSymbol ? (
        <div className="hidden items-center gap-1.5 font-mono text-xs text-[var(--ink-muted)] lg:flex">
          <span className="font-semibold text-[var(--ink-primary)]">
            {contextSymbol}
          </span>
          {contextBadge ? (
            <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
              {contextBadge}
            </span>
          ) : null}
        </div>
      ) : null}
    </nav>
  );
}
