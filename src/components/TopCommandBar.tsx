import {
  BookOpen,
  Check,
  Download,
  Moon,
  MoreHorizontal,
  Newspaper,
  Search,
  Share2,
  Smartphone,
  Sparkles,
  Sun,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { useBackClose } from '../hooks/useBackClose';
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
  canInstallApp?: boolean;
  onInstallApp?: () => void;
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
  canInstallApp = false,
  onInstallApp,
}: TopCommandBarProps) {
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  useBackClose(moreMenuOpen, () => setMoreMenuOpen(false));

  const isWorkspaceTab = activeTab === 'dcf';
  const isEquityDcf =
    isWorkspaceTab &&
    (activeWorkspace === 'indian_stocks' || activeWorkspace === 'global_stocks');

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [moreMenuOpen]);

  useEffect(() => {
    setMoreMenuOpen(false);
  }, [activeTab, activeWorkspace]);

  return (
    <header className="axiom-header-safe sticky top-0 z-30 flex w-full shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-2 border-b border-[var(--border-divider)] bg-[var(--bg-header)] pb-2 transition-colors duration-300 md:flex-nowrap md:gap-2.5 md:pb-0">
      {/* Left: Brand Badge + Desktop Breadcrumb */}
      <div className="order-1 flex shrink-0 items-center gap-2.5">
        <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1 pl-1.5 pr-2.5 md:gap-2 md:pr-3">
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#111113]"
            aria-hidden="true"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 32 32"
              fill="none"
              className="h-6 w-6"
            >
              <rect width="32" height="32" rx="8" fill="#111113" />
              <path
                d="M15.05 6.85C15.5 6.08 16.5 6.08 16.95 6.85L20.05 12.05C20.22 12.34 20.2 12.7 20 12.97L16.75 17.28C16.52 17.58 16.06 17.55 15.88 17.22L14.88 15.42C14.38 14.52 13.43 13.96 12.4 13.96H11.25C10.95 13.96 10.77 13.63 10.93 13.38L15.05 6.85Z"
                fill="#FFFFFF"
              />
              <path
                d="M9.68 16.35C10.22 15.46 11.5 15.46 12.04 16.35L13.92 19.45C14.08 19.72 13.89 20.06 13.58 20.06H12.22C11.56 20.06 10.94 20.39 10.57 20.94L7.48 25.55C7.27 25.86 6.92 26.05 6.54 26.05H5.75C4.88 26.05 4.35 25.1 4.8 24.36L9.68 16.35Z"
                fill="#FFFFFF"
              />
              <path
                d="M8.55 26.05C8.26 26.05 8.1 25.72 8.27 25.48L11.02 21.62C11.42 21.05 12.08 20.72 12.78 20.72H14.12C14.52 20.72 14.9 20.53 15.13 20.2L20.12 13.28C20.34 12.97 20.79 12.98 20.99 13.3L21.32 13.82C21.48 14.08 21.47 14.41 21.29 14.66L16.22 21.68C15.79 22.27 15.1 22.62 14.37 22.62H13.18C12.78 22.62 12.41 22.82 12.19 23.15L10.65 25.45C10.38 25.83 9.95 26.05 9.48 26.05H8.55Z"
                fill="#10B981"
              />
              <path
                d="M21.64 15.52C21.84 15.23 22.28 15.24 22.46 15.54L27.14 23.42C27.74 24.43 27.01 26.05 25.68 26.05H22.65C21.74 26.05 20.9 25.57 20.44 24.79L18.42 21.34C18.28 21.1 18.29 20.8 18.45 20.57L21.64 15.52Z"
                fill="#FFFFFF"
              />
            </svg>
          </span>
          <span className="font-mono text-[12px] font-bold tracking-widest text-[var(--ink-primary)] md:text-[13px]">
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

      {/* Center (Desktop) / Full-Width Second Row (Mobile): Command Search Trigger */}
      <button
        type="button"
        onClick={onOpenSearch}
        className="group order-3 flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] md:order-2 md:w-auto md:max-w-md md:flex-1"
      >
        <span className="flex min-w-0 items-center gap-2 text-[13px] text-[var(--ink-muted)] group-hover:text-[var(--ink-secondary)]">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Search markets...</span>
        </span>
        <span
          title="Quick Search (Alt+A or Ctrl/Cmd+K)"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-black/10 bg-black/[0.03] px-2.5 py-1 text-[var(--ink-muted)] [[data-theme=dark]_&]:border-white/10 [[data-theme=dark]_&]:bg-white/[0.04]"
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

      {/* Right Controls */}
      <div className="order-2 ml-auto flex shrink-0 items-center gap-1.5 md:order-3 md:ml-0 md:gap-2">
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
          className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium transition-all sm:hidden ${
            activeTab === 'news'
              ? 'bg-[var(--accent-solid-bg)] font-bold text-[var(--accent-solid-ink)]'
              : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
          }`}
        >
          <Newspaper className="h-3.5 w-3.5" />
        </button>

        {/* Pro Mode Toggle Pill (Default ON; OFF activates Learner Mode across all 4 workspaces) */}
        {isWorkspaceTab ? (
          <button
            type="button"
            onClick={onToggleProMode}
            aria-pressed={isProMode}
            title={
              isProMode
                ? 'Pro Mode active — click to switch to Learner Mode'
                : 'Learner Mode active — click to return to Pro Mode'
            }
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs transition-all md:px-3 ${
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

        {/* Mobile Workspace Overflow Menu (Share & Export .xlsx across all 4 workspaces) */}
        {isWorkspaceTab ? (
          <div ref={moreMenuRef} className="relative md:hidden">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              aria-label="More actions"
              aria-expanded={moreMenuOpen}
              aria-haspopup="menu"
              title="Share & Export"
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                moreMenuOpen
                  ? 'border-[var(--accent-solid-bg)] bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            <AnimatePresence>
              {moreMenuOpen ? (
                <motion.div
                  role="menu"
                  initial={{ opacity: 0, y: -4, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 top-10 z-50 w-44 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1.5 shadow-2xl"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onShareModel();
                      setMoreMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    {shareCopied ? (
                      <Check className="h-3.5 w-3.5 text-[var(--pos-ink)]" />
                    ) : (
                      <Share2 className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                    )}
                    <span>{shareCopied ? 'Link Copied' : 'Share'}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    disabled={isExporting}
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onExportXlsx();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                    <span>{isExporting ? 'Exporting...' : 'Export .xlsx'}</span>
                  </button>

                  {canInstallApp && onInstallApp ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onInstallApp();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                    >
                      <Smartphone className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                      <span>Install App</span>
                    </button>
                  ) : null}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        ) : null}

        {/* Desktop Share & Export Actions (All 4 workspaces) + Equity Copilot */}
        {isWorkspaceTab ? (
          <>
            {canInstallApp && onInstallApp ? (
              <button
                type="button"
                onClick={onInstallApp}
                title="Install AXIOM App"
                className="hidden h-8 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)] md:inline-flex"
              >
                <Smartphone className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                <span>Install App</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onShareModel}
              className="hidden h-8 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)] md:inline-flex"
            >
              {shareCopied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                  <span>Share</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onExportXlsx}
              disabled={isExporting}
              className="hidden h-8 items-center gap-1.5 rounded-full bg-[var(--accent-solid-bg)] px-3.5 text-xs font-bold text-[var(--accent-solid-ink)] transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 md:inline-flex"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isExporting ? 'Exporting...' : 'Export .XLSX'}</span>
            </button>

            {isEquityDcf ? (
              <button
                type="button"
                onClick={onToggleCopilot}
                className={`hidden h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-all md:inline-flex ${
                  copilotOpen
                    ? 'bg-[var(--accent-solid-bg)] font-bold text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)] hover:opacity-90'
                    : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Copilot</span>
              </button>
            ) : null}
          </>
        ) : null}
      </div>
    </header>
  );
}
