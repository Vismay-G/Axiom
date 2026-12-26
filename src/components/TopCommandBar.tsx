import {
  Check,
  ChevronRight,
  Download,
  Moon,
  MoreHorizontal,
  Search,
  Share2,
  Smartphone,
  Sparkles,
  Sun,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { useBackClose } from '../hooks/useBackClose';
import type {
  AppTab,
  AssetWorkspace,
  ExperienceMode,
  ThemeMode,
} from '../types/valuation';

interface TopCommandBarProps {
  activeTab: AppTab;
  experienceMode: ExperienceMode;
  onSelectExperienceMode: (mode: ExperienceMode) => void;
  activeWorkspace: AssetWorkspace;
  theme: ThemeMode;
  onToggleTheme: (event?: MouseEvent<HTMLButtonElement>) => void;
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
  desktopSidebarExpanded: boolean;
  mobileNavOpen: boolean;
  onToggleSidebar: () => void;
  sidebarId?: string;
}

export function TopCommandBar({
  activeTab,
  experienceMode,
  onSelectExperienceMode,
  activeWorkspace,
  theme,
  onToggleTheme,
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
  desktopSidebarExpanded,
  mobileNavOpen,
  onToggleSidebar,
  sidebarId = 'axiom-primary-sidebar',
}: TopCommandBarProps) {
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [isDesktopShell, setIsDesktopShell] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true,
  );
  useBackClose(moreMenuOpen, () => setMoreMenuOpen(false));

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 640px)');
    const sync = () => setIsDesktopShell(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el || typeof document === 'undefined') return;
    const updateHeightVar = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      if (h > 0) {
        document.documentElement.style.setProperty('--axiom-header-h', `${h}px`);
      }
    };
    updateHeightVar();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateHeightVar);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isWorkspaceTab = activeTab === 'dcf';
  const isTerminalMode = experienceMode === 'terminal';
  const isEquityDcf =
    isWorkspaceTab &&
    isTerminalMode &&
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
  }, [activeTab, activeWorkspace, experienceMode]);

  const showDesktopOverflow = Boolean(canInstallApp && onInstallApp);
  const sidebarExpandedNow = isDesktopShell ? desktopSidebarExpanded : mobileNavOpen;

  return (
    <header
      ref={headerRef}
      className={`axiom-header-safe sticky top-0 flex w-full shrink-0 flex-wrap items-center justify-between gap-x-1.5 gap-y-2 border-b border-[var(--border-divider)] bg-[var(--bg-header)] pb-2 transition-colors duration-200 min-[430px]:gap-x-2.5 md:h-14 md:flex-nowrap md:gap-3 md:pb-0 ${
        mobileNavOpen ? 'z-40' : 'z-30'
      }`}
    >
      {/* LEFT: Brand Sidebar Toggle + Primary Experience Segmented Selector */}
      <div className="order-1 flex min-w-0 shrink-0 items-center gap-1.5 min-[430px]:gap-2.5 md:gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-expanded={sidebarExpandedNow}
          aria-controls={isDesktopShell ? sidebarId : `${sidebarId}-mobile`}
          aria-label={sidebarExpandedNow ? 'Collapse navigation sidebar' : 'Expand navigation sidebar'}
          title={sidebarExpandedNow ? 'Collapse sidebar' : 'Expand sidebar'}
          className={`group -ml-1.5 flex h-9 shrink-0 items-center gap-1 rounded-xl px-1.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] min-[430px]:gap-2 min-[430px]:px-2 ${
            mobileNavOpen
              ? 'bg-[var(--bg-hover)]'
              : 'hover:bg-[var(--bg-hover)]'
          }`}
        >
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#111113] min-[430px]:h-7 min-[430px]:w-7"
            aria-hidden="true"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 32 32"
              fill="none"
              className="h-6 w-6 min-[430px]:h-7 min-[430px]:w-7"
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
          <span className="font-mono text-[11px] font-bold tracking-[0.06em] text-[var(--ink-primary)] min-[430px]:text-[13px] min-[430px]:tracking-[0.14em]">
            AXIOM
          </span>
          <ChevronRight
            aria-hidden="true"
            className={`h-3 w-3 shrink-0 text-[var(--ink-muted)] transition-transform duration-200 group-hover:text-[var(--ink-primary)] motion-reduce:transition-none min-[430px]:h-3.5 min-[430px]:w-3.5 ${
              sidebarExpandedNow ? 'rotate-180' : ''
            }`}
          />
        </button>

        <span
          aria-hidden="true"
          className="hidden h-4 w-px bg-[var(--border-divider)] sm:block"
        />

        {activeTab !== 'dcf' ? (
          <strong className="px-1 text-sm font-bold tracking-tight text-[var(--ink-primary)]">
            {activeTab === 'portfolio'
              ? 'Portfolio'
              : activeTab === 'calendar'
                ? 'Calendar'
                : 'Ticker'}
          </strong>
        ) : (
        <div
          role="tablist"
          aria-label="AXIOM Experience"
          className="grid h-8 shrink-0 grid-cols-2 items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5"
        >
          {(
            [
              { id: 'snapshot', label: 'Snapshot' },
              { id: 'terminal', label: 'Terminal' },
            ] as const
          ).map((mode) => {
            const active = activeTab === 'dcf' && experienceMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onSelectTab('dcf');
                  onSelectExperienceMode(mode.id);
                }}
                className={`relative flex h-7 min-w-[56px] items-center justify-center rounded-[9px] px-1.5 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] min-[390px]:min-w-[66px] min-[390px]:px-2 min-[390px]:text-[11.5px] min-[430px]:min-w-[74px] min-[430px]:px-2.5 min-[430px]:text-xs md:min-w-[86px] md:px-3 ${
                  active
                    ? 'text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="experience-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-[9px] bg-[var(--accent-solid-bg)]"
                  />
                ) : null}
                <span className="relative z-10 leading-none">{mode.label}</span>
              </button>
            );
          })}
        </div>
        )}
      </div>

      {/* CENTRE: Universal Market Search */}
      <button
        type="button"
        onClick={onOpenSearch}
        className="group order-3 flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-left transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] md:order-2 md:w-auto md:max-w-md md:flex-1"
      >
        <span className="flex min-w-0 items-center gap-2 text-[13px] text-[var(--ink-muted)] group-hover:text-[var(--ink-secondary)]">
          <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">Search markets...</span>
        </span>
        <span
          title="Quick Search (Alt+A or Ctrl/Cmd+K)"
          className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-black/10 bg-black/[0.03] px-2 py-1 text-[var(--ink-muted)] lg:inline-flex [[data-theme=dark]_&]:border-white/10 [[data-theme=dark]_&]:bg-white/[0.04]"
        >
          <svg
            width="13"
            height="13"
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

      {/* RIGHT: Theme + Primary Actions + Overflow */}
      <div className="order-2 ml-auto flex shrink-0 items-center gap-1 min-[430px]:gap-1.5 md:order-3 md:ml-0 md:gap-2">
        {isWakingEngine ? (
          <div className="hidden items-center gap-1.5 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--ink-secondary)] lg:flex">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--ink-primary)]" />
            <span>Connecting...</span>
          </div>
        ) : null}

        {/* Theme Switcher */}
        <div
          role="group"
          aria-label="Color Theme"
          className="flex h-8 items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5"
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
                className={`relative flex h-7 w-6 items-center justify-center rounded-[9px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] min-[430px]:w-7 ${
                  active
                    ? 'text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="theme-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-[9px] bg-[var(--accent-solid-bg)]"
                  />
                ) : null}
                <Icon className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
              </button>
            );
          })}
        </div>

        {/* Desktop Actions */}
        {isWorkspaceTab ? (
          <>
            <span
              aria-hidden="true"
              className="hidden h-4 w-px bg-[var(--border-divider)] md:block"
            />

            <button
              type="button"
              onClick={onShareModel}
              title="Share model link"
              aria-label="Share model link"
              className="axiom-btn hidden gap-1.5 border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] md:inline-flex lg:px-3"
            >
              {shareCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--pos-color)]" aria-hidden="true" />
                  <span className="hidden lg:inline">Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />
                  <span className="hidden lg:inline">Share</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onExportXlsx}
              disabled={isExporting}
              title="Export .XLSX workbook"
              className="axiom-btn hidden gap-1.5 bg-[var(--accent-solid-bg)] px-2.5 font-bold text-[var(--accent-solid-ink)] hover:opacity-90 disabled:opacity-60 md:inline-flex lg:px-3"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isExporting ? 'Exporting...' : (
                  <>
                    Export<span className="hidden lg:inline"> .XLSX</span>
                  </>
                )}
              </span>
            </button>

            {isEquityDcf ? (
              <button
                type="button"
                onClick={onToggleCopilot}
                aria-pressed={copilotOpen}
                title="Toggle Axiom Copilot"
                className={`axiom-btn hidden gap-1.5 px-2.5 font-semibold md:inline-flex lg:px-3 ${
                  copilotOpen
                    ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)] hover:opacity-90'
                    : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden lg:inline">Copilot</span>
              </button>
            ) : null}
          </>
        ) : null}

        {/* Overflow Menu (Mobile Share/Export + Desktop/Mobile Install App) */}
        {isWorkspaceTab || showDesktopOverflow ? (
          <div
            ref={moreMenuRef}
            className={`relative ${showDesktopOverflow ? 'block' : 'md:hidden'}`}
          >
            <button
              type="button"
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              aria-label="More options"
              aria-expanded={moreMenuOpen}
              aria-haspopup="menu"
              title="More options"
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] ${
                moreMenuOpen
                  ? 'border-[var(--accent-solid-bg)] bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>

            <AnimatePresence>
              {moreMenuOpen ? (
                <motion.div
                  role="menu"
                  initial={{ opacity: 0, y: -4, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.97 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 top-10 z-50 w-48 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1.5 shadow-xl"
                >
                  {isWorkspaceTab ? (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onShareModel();
                          setMoreMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)] md:hidden"
                      >
                        {shareCopied ? (
                          <Check className="h-3.5 w-3.5 text-[var(--pos-ink)]" aria-hidden="true" />
                        ) : (
                          <Share2 className="h-3.5 w-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />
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
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50 md:hidden"
                      >
                        <Download className="h-3.5 w-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />
                        <span>{isExporting ? 'Exporting...' : 'Export .xlsx'}</span>
                      </button>
                    </>
                  ) : null}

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
                      <Smartphone className="h-3.5 w-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />
                      <span>Install App</span>
                    </button>
                  ) : null}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        ) : null}
      </div>
    </header>
  );
}
