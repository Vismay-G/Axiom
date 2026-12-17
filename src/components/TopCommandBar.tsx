import {
  BookOpen,
  Check,
  Download,
  Moon,
  Newspaper,
  Search,
  Share2,
  Sparkles,
  Sun,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { MouseEvent } from 'react';
import type { AppTab, AssetWorkspace, ThemeMode, TickerProfile } from '../types/valuation';

interface TopCommandBarProps {
  activeTicker: TickerProfile;
  activeTab: AppTab;
  activeWorkspace: AssetWorkspace;
  breadcrumbSymbol: string;
  breadcrumbBadge: string;
  theme: ThemeMode;
  onToggleTheme: (event?: MouseEvent<HTMLButtonElement>) => void;
  isProMode: boolean;
  onToggleProMode: () => void;
  onSelectTab: (tab: AppTab) => void;
  onOpenSearch: () => void;
  onShareModel: () => void;
  shareCopied: boolean;
  onExportXlsx: () => void;
  isExporting: boolean;
  copilotOpen: boolean;
  onToggleCopilot: () => void;
  isWakingEngine: boolean;
}

export function TopCommandBar({
  activeTicker,
  activeTab,
  activeWorkspace,
  breadcrumbSymbol,
  breadcrumbBadge,
  theme,
  onToggleTheme,
  isProMode,
  onToggleProMode,
  onSelectTab,
  onOpenSearch,
  onShareModel,
  shareCopied,
  onExportXlsx,
  isExporting,
  copilotOpen,
  onToggleCopilot,
  isWakingEngine,
}: TopCommandBarProps) {
  const isEquityDcf =
    activeTab === 'dcf' &&
    (activeWorkspace === 'indian_stocks' || activeWorkspace === 'global_stocks');
  return (
    <header className="sticky top-0 z-30 flex h-14 w-full shrink-0 items-center justify-between gap-2.5 border-b border-[var(--border-divider)] bg-[var(--bg-header)] px-4 transition-colors duration-300">
      {/* Left: Brand Badge + Breadcrumb */}
      <div className="flex shrink-0 items-center gap-2.5">
        <div className="flex shrink-0 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1 pl-1.5 pr-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#111113]">
            <img
              src="/favicon.svg"
              alt="AXIOM logo"
              className="h-6 w-6"
            />
          </span>
          <span className="font-mono text-[13px] font-bold tracking-widest text-[var(--ink-primary)]">
            AXIOM
          </span>
        </div>

        <div className="hidden items-center gap-1.5 font-mono text-[13px] text-[var(--ink-muted)] md:flex">
          <span className="hidden xl:inline">
            {activeTab === 'news' ? 'MARKET' : 'VALUATION'}
          </span>
          <span className="hidden xl:inline">/</span>
          <span className="max-w-[140px] truncate font-semibold text-[var(--ink-primary)]">
            {activeTab === 'news' ? 'LIVE NEWS' : breadcrumbSymbol}
          </span>
          {activeTab !== 'news' ? (
            <span className="hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--ink-muted)] 2xl:inline">
              {breadcrumbBadge}
            </span>
          ) : null}
        </div>
      </div>

      {/* Center: Rounded-full Command Search Trigger */}
      <button
        type="button"
        onClick={onOpenSearch}
        className="group flex h-9 min-w-0 flex-1 max-w-md items-center justify-between gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
      >
        <span className="flex min-w-0 items-center gap-2 text-[13px] text-[var(--ink-muted)] group-hover:text-[var(--ink-secondary)]">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Search markets...</span>
        </span>
        <span
          title="Quick Search (Alt+A or Ctrl/Cmd+K)"
          className="hidden shrink-0 items-center gap-1.5 rounded-full border border-black/10 bg-black/[0.03] px-2.5 py-1 text-[var(--ink-muted)] [[data-theme=dark]_&]:border-white/10 [[data-theme=dark]_&]:bg-white/[0.04] sm:inline-flex"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="block shrink-0"
            aria-hidden="true"
          >
            <path d="M3.2 13.2 L7.4 2.8 L11.6 13.2" />
            <path d="M1.8 11.4 L6.4 7.4 L9.2 9.8 L14.2 4.6" />
          </svg>
          <span aria-hidden="true" className="text-[10px] leading-none opacity-65">
            ·
          </span>
          <span className="font-sans text-[11px] font-semibold leading-none">
            A
          </span>
        </span>
      </button>

      {/* Right: Cold-start, Benchmark Chip, Learn, Gliding Theme Pill, News shortcut, Share, Export, Copilot */}
      <div className="flex shrink-0 items-center gap-2">
        {isWakingEngine ? (
          <div className="hidden items-center gap-1.5 rounded-full border border-dashed border-[var(--ink-primary)] bg-[var(--bg-surface)] px-3 py-1 font-mono text-[11px] text-[var(--ink-primary)] lg:flex">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--ink-primary)]" />
            Waking valuation engine...
          </div>
        ) : null}

        {isEquityDcf ? (
          <div
            className="hidden items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs xl:flex"
            title="Sovereign 10Y Benchmark Yield"
          >
            <span className="text-[var(--ink-muted)]">
              {activeTicker.sovereignBenchmarkLabel}
            </span>
            <span className="font-semibold text-[var(--ink-primary)]">
              {activeTicker.sovereignBenchmarkYield.toFixed(2)}%
            </span>
          </div>
        ) : null}

        {/* Mobile Quick News toggle */}
        <button
          type="button"
          onClick={() => onSelectTab(activeTab === 'news' ? 'dcf' : 'news')}
          aria-pressed={activeTab === 'news'}
          title="Live Market News"
          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-all sm:hidden ${
            activeTab === 'news'
              ? 'bg-[var(--accent-solid-bg)] font-bold text-[var(--accent-solid-ink)]'
              : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
          }`}
        >
          <Newspaper className="h-3.5 w-3.5" />
        </button>

        {/* Pro Mode Toggle Pill (Default ON; OFF activates Learner Mode) */}
        {isEquityDcf ? (
          <button
            type="button"
            onClick={onToggleProMode}
            aria-pressed={isProMode}
            title={
              isProMode
                ? 'Pro Mode active — click to switch to Learner Mode'
                : 'Learner Mode active — click to return to Pro Mode'
            }
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs transition-all ${
              isProMode
                ? 'bg-[var(--accent-solid-bg)] font-bold text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)] hover:opacity-90'
                : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {isProMode ? (
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-emerald-400 [[data-theme=dark]_&]:bg-emerald-600"
              />
            ) : (
              <BookOpen className="h-3.5 w-3.5" />
            )}
            <span>Pro</span>
          </button>
        ) : null}

        {/* Gliding Shared-Element Light / Dark Segmented Pill */}
        <div
          role="group"
          aria-label="Color Theme"
          className="flex h-8 items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5"
        >
          {(
            [
              { id: 'dark', icon: Moon, label: 'Switch to Dark Mode' },
              { id: 'light', icon: Sun, label: 'Switch to Light Mode' },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => {
                  if (!active) onToggleTheme(e);
                }}
                aria-label={item.label}
                aria-pressed={active}
                title={item.label}
                className={`relative flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                  active
                    ? 'text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="theme-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[var(--accent-solid-bg)]"
                  />
                ) : null}
                <motion.span
                  key={`${item.id}-${active ? 'on' : 'off'}`}
                  initial={false}
                  animate={{
                    scale: active ? 1 : 0.92,
                    rotate: active ? 0 : item.id === 'dark' ? -12 : 12,
                  }}
                  transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                  className="relative z-10 flex items-center justify-center"
                >
                  <Icon className="h-3.5 w-3.5" />
                </motion.span>
              </button>
            );
          })}
        </div>

        {isEquityDcf ? (
          <>
            <button
              type="button"
              onClick={onShareModel}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              {shareCopied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                  <span className="hidden sm:inline">Share</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onExportXlsx}
              disabled={isExporting}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-solid-bg)] px-3.5 text-xs font-bold text-[var(--accent-solid-ink)] transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {isExporting ? 'Exporting...' : 'Export .XLSX'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleCopilot}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-all ${
                copilotOpen
                  ? 'bg-[var(--accent-solid-bg)] font-bold text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)] hover:opacity-90'
                  : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Copilot</span>
            </button>
          </>
        ) : null}
      </div>
    </header>
  );
}
