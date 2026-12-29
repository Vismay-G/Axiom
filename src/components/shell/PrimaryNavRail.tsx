import {
  Info,
  Moon,
  PanelLeft,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type MouseEvent } from 'react';
import { useBackClose } from '../../hooks/useBackClose';
import { APP_VERSION_LABEL } from '../LeftIconRail';
import {
  getVisibleNavModules,
  type NavModuleConfig,
} from '../../navigation/modules';
import type {
  AppTab,
  AssetWorkspace,
  ExperienceMode,
  ThemeMode,
} from '../../types/valuation';

interface PrimaryNavRailProps {
  activeTab: AppTab;
  activeWorkspace: AssetWorkspace;
  experienceMode: ExperienceMode;
  theme: ThemeMode;
  unreadAlertsCount: number;
  secondarySidebarVisible: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectTab: (tab: AppTab, experienceMode?: ExperienceMode) => void;
  onOpenAlerts: () => void;
  onOpenCustomize: () => void;
  onOpenAbout: () => void;
  onToggleTheme: (event?: MouseEvent<HTMLButtonElement>) => void;
  onToggleSecondarySidebar: () => void;
  onGoHome: () => void;
}

interface FloatingTooltip {
  label: string;
  top: number;
  left: number;
}

export function PrimaryNavRail({
  activeTab,
  activeWorkspace,
  experienceMode,
  theme,
  unreadAlertsCount,
  secondarySidebarVisible,
  mobileOpen,
  onCloseMobile,
  onSelectTab,
  onOpenAlerts,
  onOpenCustomize,
  onOpenAbout,
  onToggleTheme,
  onToggleSecondarySidebar,
  onGoHome,
}: PrimaryNavRailProps) {
  const [tooltip, setTooltip] = useState<FloatingTooltip | null>(null);
  useBackClose(mobileOpen, onCloseMobile);

  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen, onCloseMobile]);

  const navCtx = { activeWorkspace, experienceMode };
  const primaryModules = getVisibleNavModules(navCtx, 'primary');
  const utilityModules = getVisibleNavModules(navCtx, 'utility');

  const isActive = (mod: NavModuleConfig) => {
    if (mod.destination.kind !== 'tab') return false;
    if (mod.destination.tab !== activeTab) return false;
    if (mod.destination.experienceMode) {
      return mod.destination.experienceMode === experienceMode;
    }
    return true;
  };

  const activate = (mod: NavModuleConfig, closeDrawer = false) => {
    if (mod.destination.kind === 'tab') {
      onSelectTab(mod.destination.tab, mod.destination.experienceMode);
    } else if (mod.destination.action === 'alerts') {
      onOpenAlerts();
    } else if (mod.destination.action === 'customize') {
      onOpenCustomize();
    } else if (mod.destination.action === 'about') {
      onOpenAbout();
    } else {
      onSelectTab('settings');
    }
    if (closeDrawer) onCloseMobile();
  };

  const showTip = (el: HTMLElement, label: string) => {
    const r = el.getBoundingClientRect();
    setTooltip({ label, top: r.top + r.height / 2, left: r.right + 10 });
  };

  const axiomLogo = (
    <span
      className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-[7px] bg-[#171717]"
      aria-hidden="true"
    >
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" className="h-7 w-7">
        <rect width="32" height="32" rx="8" fill="#171717" />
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
  );

  return (
    <>
      {/* Desktop Compact Persistent Icon Rail (52px) */}
      <aside
        aria-label="Primary navigation"
        className="no-print sticky top-0 hidden h-screen w-[52px] shrink-0 flex-col items-center border-r border-[var(--border-divider)] bg-[var(--bg-rail)] py-2.5 sm:flex supports-[height:100dvh]:h-[100dvh]"
      >
        <button
          type="button"
          onClick={onGoHome}
          onMouseEnter={(e) => showTip(e.currentTarget, `AXIOM ${APP_VERSION_LABEL} — Home`)}
          onMouseLeave={() => setTooltip(null)}
          onFocus={(e) => showTip(e.currentTarget, `AXIOM ${APP_VERSION_LABEL} — Home`)}
          onBlur={() => setTooltip(null)}
          aria-label="AXIOM Home"
          className="mb-3 flex h-9 w-9 items-center justify-center rounded-[7px] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)]"
        >
          {axiomLogo}
        </button>

        <nav aria-label="Primary modules" className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto overflow-x-hidden py-0.5">
          {primaryModules.map((mod) => {
            const Icon = mod.icon;
            const active = isActive(mod);
            const showAlertBadge = mod.id === 'alerts' && unreadAlertsCount > 0;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => {
                  setTooltip(null);
                  activate(mod, false);
                }}
                onMouseEnter={(e) => showTip(e.currentTarget, mod.tooltip)}
                onMouseLeave={() => setTooltip(null)}
                onFocus={(e) => showTip(e.currentTarget, mod.tooltip)}
                onBlur={() => setTooltip(null)}
                aria-label={mod.label}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-9 w-9 items-center justify-center rounded-[7px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink-primary)] ${
                  active
                    ? 'bg-[var(--bg-selected)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute -left-[8px] top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-[var(--ink-primary)]"
                  />
                ) : null}
                <Icon className="h-[17px] w-[17px]" strokeWidth={active ? 2 : 1.75} aria-hidden="true" />
                {showAlertBadge ? (
                  <span
                    aria-label={`${unreadAlertsCount} unread alerts`}
                    className="absolute right-1 top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[var(--neg-color)] px-1 font-mono text-[8.5px] font-bold text-white"
                  >
                    {unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="mt-2 flex flex-col items-center gap-1 border-t border-[var(--border-divider)] pt-2">
          <button
            type="button"
            onClick={(e) => onToggleTheme(e)}
            onMouseEnter={(e) =>
              showTip(e.currentTarget, theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode')
            }
            onMouseLeave={() => setTooltip(null)}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="flex h-9 w-9 items-center justify-center rounded-[7px] text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink-primary)]"
          >
            {theme === 'dark' ? (
              <Sun className="h-[17px] w-[17px]" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Moon className="h-[17px] w-[17px]" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleSecondarySidebar}
            onMouseEnter={(e) =>
              showTip(e.currentTarget, secondarySidebarVisible ? 'Collapse sidebar' : 'Expand sidebar')
            }
            onMouseLeave={() => setTooltip(null)}
            aria-label={secondarySidebarVisible ? 'Collapse sidebar' : 'Expand sidebar'}
            aria-pressed={secondarySidebarVisible}
            className={`hidden h-9 w-9 items-center justify-center rounded-[7px] transition-colors lg:flex ${
              secondarySidebarVisible
                ? 'text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
                : 'text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <PanelLeft className="h-[17px] w-[17px]" strokeWidth={1.75} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenCustomize}
            onMouseEnter={(e) => showTip(e.currentTarget, 'Customize workspace layout')}
            onMouseLeave={() => setTooltip(null)}
            aria-label="Customize workspace"
            className="flex h-9 w-9 items-center justify-center rounded-[7px] text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <SlidersHorizontal className="h-[17px] w-[17px]" strokeWidth={1.75} aria-hidden="true" />
          </button>

          {utilityModules.map((mod) => {
            const Icon = mod.icon;
            const active = isActive(mod);
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => {
                  setTooltip(null);
                  activate(mod, false);
                }}
                onMouseEnter={(e) => showTip(e.currentTarget, mod.tooltip)}
                onMouseLeave={() => setTooltip(null)}
                aria-label={mod.label}
                aria-current={active ? 'page' : undefined}
                className={`flex h-9 w-9 items-center justify-center rounded-[7px] transition-colors ${
                  active
                    ? 'bg-[var(--bg-selected)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Icon className="h-[17px] w-[17px]" strokeWidth={1.75} aria-hidden="true" />
              </button>
            );
          })}

          <button
            type="button"
            onClick={onOpenAbout}
            onMouseEnter={(e) => showTip(e.currentTarget, `About AXIOM ${APP_VERSION_LABEL}`)}
            onMouseLeave={() => setTooltip(null)}
            aria-label="Application information"
            className="flex h-7 w-9 items-center justify-center rounded-[5px] text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <Info className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <span className="font-mono text-[9px] font-medium tabular-nums text-[var(--ink-muted)]">
            {APP_VERSION_LABEL}
          </span>
        </div>
      </aside>

      {/* Non-clipped Floating Tooltip */}
      {tooltip ? (
        <div
          role="tooltip"
          style={{ top: tooltip.top, left: tooltip.left }}
          className="pointer-events-none fixed z-50 hidden -translate-y-1/2 whitespace-nowrap rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2 py-1 text-[11.5px] font-medium text-[var(--ink-primary)] shadow-md sm:block"
        >
          {tooltip.label}
        </div>
      ) : null}

      {/* Mobile Overlay Navigation Drawer (<640px) */}
      <AnimatePresence>
        {mobileOpen ? (
          <>
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={onCloseMobile}
              className="fixed inset-0 z-40 bg-black/45 sm:hidden"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Mobile navigation"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-y-0 left-0 z-50 flex w-[min(272px,82vw)] flex-col border-r border-[var(--border-divider)] bg-[var(--bg-rail)] shadow-2xl sm:hidden"
            >
              <div className="flex h-12 items-center justify-between border-b border-[var(--border-divider)] px-3">
                <div className="flex items-center gap-2">
                  {axiomLogo}
                  <span className="font-mono text-[13px] font-bold tracking-[0.12em] text-[var(--ink-primary)]">
                    AXIOM
                  </span>
                  <span className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--ink-muted)]">
                    {APP_VERSION_LABEL}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Close navigation"
                  className="axiom-icon-btn"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2">
                {primaryModules.map((mod) => {
                  const Icon = mod.icon;
                  const active = isActive(mod);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => activate(mod, true)}
                      className={`flex min-h-[42px] items-center justify-between gap-2.5 rounded-[7px] px-3 text-left text-[13px] transition-colors ${
                        active
                          ? 'bg-[var(--bg-selected)] font-semibold text-[var(--ink-primary)]'
                          : 'font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-[17px] w-[17px]" strokeWidth={1.75} />
                        <span>{mod.label}</span>
                      </span>
                      {mod.id === 'alerts' && unreadAlertsCount > 0 ? (
                        <span className="rounded-full bg-[var(--neg-color)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          {unreadAlertsCount}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
                <div className="my-2 h-px bg-[var(--border-divider)]" />
                {utilityModules.map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => activate(mod, true)}
                      className="flex min-h-[42px] items-center gap-2.5 rounded-[7px] px-3 text-left text-[13px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                    >
                      <Icon className="h-[17px] w-[17px]" strokeWidth={1.75} />
                      <span>{mod.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={(e) => {
                    onToggleTheme(e);
                    onCloseMobile();
                  }}
                  className="flex min-h-[42px] items-center gap-2.5 rounded-[7px] px-3 text-left text-[13px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                >
                  {theme === 'dark' ? <Sun className="h-[17px] w-[17px]" /> : <Moon className="h-[17px] w-[17px]" />}
                  <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                </button>
              </nav>
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>
    </>
  );
}
