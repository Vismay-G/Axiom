import {
  BookOpen,
  Check,
  Download,
  Moon,
  Search,
  Share2,
  Sparkles,
  Sun,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { ThemeMode, TickerProfile } from '../types/valuation';

interface TopCommandBarProps {
  activeTicker: TickerProfile;
  theme: ThemeMode;
  onToggleTheme: () => void;
  learnMode: boolean;
  onToggleLearnMode: () => void;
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
  theme,
  onToggleTheme,
  learnMode,
  onToggleLearnMode,
  onOpenSearch,
  onShareModel,
  shareCopied,
  onExportXlsx,
  isExporting,
  copilotOpen,
  onToggleCopilot,
  isWakingEngine,
}: TopCommandBarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-14 w-full shrink-0 items-center justify-between gap-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4">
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
          <span className="hidden xl:inline">VALUATION</span>
          <span className="hidden xl:inline">/</span>
          <span className="font-semibold text-[var(--ink-primary)]">
            {activeTicker.symbol}
          </span>
          <span className="hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--ink-muted)] 2xl:inline">
            {activeTicker.exchange}
          </span>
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
          <span className="truncate">
            Search company or ticker (Infosys, NVDA, RELIANCE.NS)...
          </span>
        </span>
        <span className="hidden shrink-0 items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-muted)] sm:inline-flex">
          ⌘K
        </span>
      </button>

      {/* Right: Cold-start, Benchmark Chip, Learn, Gliding Theme Pill, Share, Export, Copilot */}
      <div className="flex shrink-0 items-center gap-2">
        {isWakingEngine ? (
          <div className="hidden items-center gap-1.5 rounded-full border border-dashed border-[var(--ink-primary)] bg-[var(--bg-surface)] px-3 py-1 font-mono text-[11px] text-[var(--ink-primary)] lg:flex">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--ink-primary)]" />
            Waking valuation engine...
          </div>
        ) : null}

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

        {/* Learn Mode Toggle Pill */}
        <button
          type="button"
          onClick={onToggleLearnMode}
          aria-pressed={learnMode}
          title={learnMode ? 'Disable Learn Mode' : 'Enable Beginner Learn Mode'}
          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-all ${
            learnMode
              ? 'bg-[var(--accent-solid-bg)] font-bold text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)] hover:opacity-90'
              : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Learn</span>
        </button>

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
                onClick={() => {
                  if (!active) onToggleTheme();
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
                <Icon className="relative z-10 h-3.5 w-3.5" />
              </button>
            );
          })}
        </div>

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
      </div>
    </header>
  );
}
