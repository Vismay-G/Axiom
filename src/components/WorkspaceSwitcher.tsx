import { Coins, Globe2, IndianRupee, PieChart } from 'lucide-react';
import { motion } from 'motion/react';
import type { AssetWorkspace } from '../types/valuation';

interface WorkspaceSwitcherProps {
  activeWorkspace: AssetWorkspace;
  onSelectWorkspace: (workspace: AssetWorkspace) => void;
}

const WORKSPACES: ReadonlyArray<{
  id: AssetWorkspace;
  label: string;
  badge: string;
  icon: typeof IndianRupee;
}> = [
  { id: 'indian_stocks', label: 'Indian Stocks', badge: 'NSE / BSE', icon: IndianRupee },
  { id: 'global_stocks', label: 'Foreign Stocks', badge: 'US / Global', icon: Globe2 },
  { id: 'mutual_funds', label: 'Mutual Funds', badge: 'AMFI & ETFs', icon: PieChart },
  { id: 'crypto', label: 'Crypto', badge: 'Tokens', icon: Coins },
];

export function WorkspaceSwitcher({
  activeWorkspace,
  onSelectWorkspace,
}: WorkspaceSwitcherProps) {
  return (
    <nav
      aria-label="Asset Class Workspaces"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-divider)] bg-[var(--bg-header)] px-4 py-2 transition-colors duration-300"
    >
      <div
        role="tablist"
        aria-label="Select Asset Class"
        className="flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar max-w-full rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1"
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
              className={`relative inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full px-3.5 whitespace-nowrap ${
                isActive
                  ? 'text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId="workspace-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-[var(--accent-solid-bg)]"
                />
              ) : null}
              <Icon
                className={`relative z-10 block h-[14px] w-[14px] shrink-0 ${
                  isActive ? 'text-[var(--accent-solid-ink)]' : ''
                }`}
                aria-hidden="true"
              />
              <span
                className={`relative z-10 font-sans text-[13px] font-semibold leading-none whitespace-nowrap ${
                  isActive ? 'text-[var(--accent-solid-ink)]' : ''
                }`}
              >
                {ws.label} · {ws.badge}
              </span>
            </button>
          );
        })}
      </div>

      <span className="hidden font-mono text-[11px] text-[var(--ink-muted)] lg:inline">
        Isolated Watchlists &amp; Valuation Engines
      </span>
    </nav>
  );
}
