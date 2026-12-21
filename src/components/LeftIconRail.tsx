import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useBackClose } from '../hooks/useBackClose';
import {
  getVisibleNavModules,
  type NavModuleConfig,
} from '../navigation/modules';
import type {
  AppTab,
  AssetWorkspace,
  ExperienceMode,
} from '../types/valuation';

export const APP_VERSION_LABEL = 'v3.1.1';

interface LeftIconRailProps {
  id?: string;
  activeTab: AppTab;
  activeWorkspace: AssetWorkspace;
  experienceMode: ExperienceMode;
  desktopExpanded: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectTab: (tab: AppTab) => void;
  onOpenSettings: () => void;
  backendOnline: boolean;
  latencyMs: number | null;
  isWakingEngine: boolean;
}

interface FloatingTooltipState {
  label: string;
  top: number;
  left: number;
}

export function LeftIconRail({
  id = 'axiom-primary-sidebar',
  activeTab,
  activeWorkspace,
  experienceMode,
  desktopExpanded,
  mobileOpen,
  onCloseMobile,
  onSelectTab,
  onOpenSettings,
  backendOnline,
  latencyMs,
  isWakingEngine,
}: LeftIconRailProps) {
  const [tooltip, setTooltip] = useState<FloatingTooltipState | null>(null);

  // Android hardware Back button / edge gesture closes mobile drawer
  useBackClose(mobileOpen, onCloseMobile);

  // Clear floating tooltip when desktop sidebar expands
  useEffect(() => {
    if (desktopExpanded) setTooltip(null);
  }, [desktopExpanded]);

  // Escape key & viewport breakpoint cleanup + background scroll lock while mobile drawer is open
  useEffect(() => {
    if (!mobileOpen || typeof document === 'undefined') return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile();
      }
    };

    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(min-width: 640px)')
        : null;
    const onBreakpoint = () => {
      if (mq?.matches) onCloseMobile();
    };

    window.addEventListener('keydown', onKeyDown);
    mq?.addEventListener('change', onBreakpoint);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      mq?.removeEventListener('change', onBreakpoint);
    };
  }, [mobileOpen, onCloseMobile]);

  const navCtx = { activeWorkspace, experienceMode };
  const primaryModules = getVisibleNavModules(navCtx, 'primary');
  const utilityModules = getVisibleNavModules(navCtx, 'utility');

  const isModuleActive = (mod: NavModuleConfig) => {
    if (mod.destination.kind === 'tab') {
      return activeTab === mod.destination.tab;
    }
    return false;
  };

  const handleActivate = (mod: NavModuleConfig, closeDrawer = false) => {
    if (mod.destination.kind === 'tab') {
      onSelectTab(mod.destination.tab);
    } else if (mod.destination.action === 'settings') {
      onOpenSettings();
    }
    if (closeDrawer) {
      onCloseMobile();
    }
  };

  const statusText = isWakingEngine
    ? 'SYNC'
    : backendOnline
      ? 'LIVE'
      : 'IDLE';
  const statusLongText = isWakingEngine
    ? 'Connecting...'
    : backendOnline
      ? 'Engine Live'
      : 'Offline Fallback';
  const statusTitle = isWakingEngine
    ? 'Waking market data server'
    : backendOnline
      ? `Market data connected (${latencyMs ?? '--'}ms)`
      : 'Using local fallback market data';

  const showTooltipFromEvent = (
    target: HTMLElement,
    label: string
  ) => {
    if (desktopExpanded) return;
    const rect = target.getBoundingClientRect();
    setTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  };

  return (
    <>
      {/* Desktop / Tablet Collapsible Sidebar (>=640px) */}
      <aside
        id={id}
        aria-label="Primary navigation"
        className={`sticky top-[var(--axiom-header-h,3.5rem)] hidden h-[calc(100vh-var(--axiom-header-h,3.5rem))] shrink-0 flex-col border-r border-[var(--border-divider)] bg-[var(--bg-header)] transition-[width,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:flex supports-[height:100dvh]:h-[calc(100dvh-var(--axiom-header-h,3.5rem))] ${
          desktopExpanded ? 'w-[212px]' : 'w-[68px]'
        }`}
      >
        <nav
          aria-label="Modules"
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden px-2.5 py-3"
        >
          {primaryModules.map((mod) => {
            const Icon = mod.icon;
            const active = isModuleActive(mod);
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => handleActivate(mod, false)}
                onMouseEnter={(e) => showTooltipFromEvent(e.currentTarget, mod.tooltip)}
                onMouseLeave={() => setTooltip(null)}
                onFocus={(e) => showTooltipFromEvent(e.currentTarget, mod.tooltip)}
                onBlur={() => setTooltip(null)}
                aria-label={mod.label}
                aria-current={active ? 'page' : undefined}
                title={!desktopExpanded ? mod.tooltip : undefined}
                className={`flex h-11 w-full shrink-0 items-center rounded-xl px-[15px] text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] ${
                  desktopExpanded ? 'gap-3' : 'gap-0'
                } ${
                  active
                    ? 'bg-[var(--accent-solid-bg)] font-semibold text-[var(--accent-solid-ink)]'
                    : 'font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span
                  aria-hidden={!desktopExpanded}
                  className={`truncate whitespace-nowrap text-[13px] transition-opacity duration-150 motion-reduce:transition-none ${
                    desktopExpanded ? 'opacity-100' : 'w-0 overflow-hidden opacity-0'
                  }`}
                >
                  {mod.label}
                </span>
              </button>
            );
          })}

          {utilityModules.length > 0 ? (
            <div
              role="separator"
              className="my-2 h-px w-full shrink-0 bg-[var(--border-divider)]"
            />
          ) : null}

          {utilityModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => handleActivate(mod, false)}
                onMouseEnter={(e) => showTooltipFromEvent(e.currentTarget, mod.tooltip)}
                onMouseLeave={() => setTooltip(null)}
                onFocus={(e) => showTooltipFromEvent(e.currentTarget, mod.tooltip)}
                onBlur={() => setTooltip(null)}
                aria-label={mod.label}
                title={!desktopExpanded ? mod.tooltip : undefined}
                className={`flex h-11 w-full shrink-0 items-center rounded-xl px-[15px] text-left font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] ${
                  desktopExpanded ? 'gap-3' : 'gap-0'
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span
                  aria-hidden={!desktopExpanded}
                  className={`truncate whitespace-nowrap text-[13px] transition-opacity duration-150 motion-reduce:transition-none ${
                    desktopExpanded ? 'opacity-100' : 'w-0 overflow-hidden opacity-0'
                  }`}
                >
                  {mod.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Status & Version Footer */}
        <div
          title={statusTitle}
          className="shrink-0 border-t border-[var(--border-divider)] px-2.5 py-3"
        >
          {desktopExpanded ? (
            <div className="flex items-center justify-between gap-2 px-1.5">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    isWakingEngine
                      ? 'animate-ping bg-[var(--ink-primary)]'
                      : backendOnline
                        ? 'animate-pulse bg-[var(--pos-color)]'
                        : 'bg-[var(--ink-muted)]'
                  }`}
                />
                <span className="truncate whitespace-nowrap text-[11px] font-medium text-[var(--ink-secondary)]">
                  {statusLongText}
                </span>
              </div>
              <span className="shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--ink-muted)]">
                {APP_VERSION_LABEL}
              </span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums text-[var(--ink-muted)]">
                {APP_VERSION_LABEL}
              </span>
              <div className="flex items-center gap-1 font-mono text-[9px] font-semibold tracking-wider text-[var(--ink-muted)]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isWakingEngine
                      ? 'animate-ping bg-[var(--ink-primary)]'
                      : backendOnline
                        ? 'animate-pulse bg-[var(--pos-color)]'
                        : 'bg-[var(--ink-muted)]'
                  }`}
                />
                <span>{statusText}</span>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Non-clipped Floating Tooltip for Collapsed Desktop Rail */}
      {!desktopExpanded && tooltip ? (
        <div
          role="tooltip"
          style={{ top: tooltip.top, left: tooltip.left }}
          className="pointer-events-none fixed z-40 hidden -translate-y-1/2 whitespace-nowrap rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] shadow-md sm:block"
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
              transition={{ duration: 0.18 }}
              onClick={onCloseMobile}
              style={{ top: 'var(--axiom-header-h, 56px)' }}
              className="fixed inset-x-0 bottom-0 z-30 bg-black/45 backdrop-blur-[1px] sm:hidden"
            />

            <motion.aside
              id={`${id}-mobile`}
              role="dialog"
              aria-modal="true"
              aria-label="Mobile navigation"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              style={{
                top: 'var(--axiom-header-h, 56px)',
                paddingLeft: 'env(safe-area-inset-left, 0px)',
                paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
              }}
              className="fixed bottom-0 left-0 z-[35] flex w-[min(272px,82vw)] flex-col border-r border-[var(--border-divider)] bg-[var(--bg-header)] shadow-2xl sm:hidden"
            >
              <nav
                aria-label="Mobile modules"
                className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-3"
              >
                <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                  Navigation
                </div>

                {primaryModules.map((mod) => {
                  const Icon = mod.icon;
                  const active = isModuleActive(mod);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => handleActivate(mod, true)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-[44px] w-full shrink-0 items-center gap-3 rounded-xl px-3 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] ${
                        active
                          ? 'bg-[var(--accent-solid-bg)] font-semibold text-[var(--accent-solid-ink)]'
                          : 'font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                      <span className="truncate text-sm">{mod.label}</span>
                    </button>
                  );
                })}

                {utilityModules.length > 0 ? (
                  <div
                    role="separator"
                    className="my-2 h-px w-full shrink-0 bg-[var(--border-divider)]"
                  />
                ) : null}

                {utilityModules.map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => handleActivate(mod, true)}
                      className="flex min-h-[44px] w-full shrink-0 items-center gap-3 rounded-xl px-3 text-left font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)]"
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                      <span className="truncate text-sm">{mod.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="shrink-0 border-t border-[var(--border-divider)] px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        isWakingEngine
                          ? 'animate-ping bg-[var(--ink-primary)]'
                          : backendOnline
                            ? 'animate-pulse bg-[var(--pos-color)]'
                            : 'bg-[var(--ink-muted)]'
                      }`}
                    />
                    <span className="truncate text-xs font-medium text-[var(--ink-secondary)]">
                      {statusLongText}
                    </span>
                  </div>
                  <span className="shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--ink-muted)]">
                    {APP_VERSION_LABEL}
                  </span>
                </div>
              </div>
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>
    </>
  );
}
