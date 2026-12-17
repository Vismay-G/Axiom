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
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex shrink-0 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1">
          <span className="h-2 w-2 rounded-full bg-[var(--ink-primary)]" />
          <span className="font-mono text-xs font-bold tracking-widest text-[var(--ink-primary)]">
            AXIOM
          </span>
        </div>

        <div className="hidden min-w-0 items-center gap-2 font-mono text-xs text-[var(--ink-muted)] md:flex">
          <span>VALUATION</span>
          <span>/</span>
          <span className="truncate font-semibold text-[var(--ink-primary)]">
            {activeTicker.symbol}
          </span>
          <span className="shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] text-[var(--ink-muted)]">
            {activeTicker.exchange}
          </span>
        </div>
      </div>

      {/* Center: Rounded-full Command Search Trigger */}
      <button
        type="button"
        onClick={onOpenSearch}
        className="group flex h-9 w-full max-w-md items-center justify-between gap-3 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
      >
        <span className="flex min-w-0 items-center gap-2 text-xs text-[var(--ink-muted)] group-hover:text-[var(--ink-secondary)]">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            Search company or ticker (Infosys, NVDA, RELIANCE.NS)...
          </span>
        </span>
        <span className="hidden shrink-0 items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-muted)] sm:inline-flex">
          ⌘K
        </span>
      </button>

      {/* Right: Cold-start, Benchmark Chip, Theme Toggle, Share, Export, Copilot */}
      <div className="flex shrink-0 items-center gap-2">
        {isWakingEngine ? (
          <div className="hidden items-center gap-1.5 rounded-full border border-dashed border-[var(--ink-primary)] bg-[var(--bg-surface)] px-3 py-1 font-mono text-[10px] text-[var(--ink-primary)] lg:flex">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--ink-primary)]" />
            Waking valuation engine...
          </div>
        ) : null}

        <div
          className="hidden items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[11px] xl:flex"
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
          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors ${
            learnMode
              ? 'bg-[var(--accent-solid-bg)] font-bold text-[var(--accent-solid-ink)]'
              : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Learn</span>
        </button>

        {/* Light / Dark Toggle Pill */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          {theme === 'dark' ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
          <span className="hidden font-mono text-[10px] uppercase tracking-wider 2xl:inline">
            {theme}
          </span>
        </button>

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
          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${
            copilotOpen
              ? 'bg-[var(--accent-solid-bg)] font-bold text-[var(--accent-solid-ink)]'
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
