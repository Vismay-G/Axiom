import {
  ArrowDown,
  ArrowUp,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FilePlus2,
  Filter,
  Folder,
  FolderPlus,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Pin,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CalendarSubTab } from '../../calendar/types';
import type { MarketIndicatorItem, MarketFilterId, TickerSubTab } from '../../intelligence/types';
import type { AppTab, AssetWorkspace, ExperienceMode } from '../../types/valuation';
import type {
  CustomWatchlist,
  NoteFolder,
  ResearchNote,
  SavedValuationModel,
  SmartEvaluationSummary,
  SmartWatchlist,
  WatchlistInstrumentRef,
  WorkspacePreferences,
} from '../../workspace/types';
import { BUILT_IN_NOTE_TEMPLATES } from '../../workspace/notes';
import { formatShortcut } from '../../workspace/platform';
import { InstrumentLogo } from './InstrumentLogo';
import { MarketStatusFooter } from './MarketStatusFooter';

export interface LiveQuoteSnapshot {
  priceText: string;
  dayChangePct: number | null;
  hasAlert?: boolean;
  hasNote?: boolean;
}

export type SettingsSectionId =
  | 'general'
  | 'appearance'
  | 'markets'
  | 'formatting'
  | 'workspace'
  | 'shortcuts'
  | 'data'
  | 'about';

interface SecondarySidebarProps {
  activeTab: AppTab;
  activeWorkspace: AssetWorkspace;
  experienceMode: ExperienceMode;
  activeInstrumentId: string;
  quotesById: Record<string, LiveQuoteSnapshot>;
  favorites: WatchlistInstrumentRef[];
  watchlists: CustomWatchlist[];
  activeWatchlistId: string | null;
  smartWatchlists: SmartWatchlist[];
  smartSummaries: Record<string, SmartEvaluationSummary>;
  recentInstruments: WatchlistInstrumentRef[];
  savedModels: SavedValuationModel[];
  notes: ResearchNote[];
  folders: NoteFolder[];
  activeNoteFilter: { kind: string; value?: string };
  activeSettingsSection: SettingsSectionId;
  tickerSubTab?: TickerSubTab;
  tickerMarket?: MarketFilterId;
  calendarSubTab?: CalendarSubTab;
  calendarDate?: string;
  portfolioBooks?: {
    real: Array<{ id: string; name: string }>;
    virtual: Array<{ id: string; name: string; demo?: boolean }>;
  };
  unreadAlertsCount: number;
  upcomingEventsCount: number;
  prefs: WorkspacePreferences;
  marketIndicators: MarketIndicatorItem[];
  marketFetchedAt?: string | null;
  btcFallback?: { price: number; changePct: number; sparkline: number[] };
  onOpenCommandPalette: () => void;
  onSelectInstrument: (item: WatchlistInstrumentRef, watchlistId?: string) => void;
  onSelectTab: (tab: AppTab, experienceMode?: ExperienceMode) => void;
  onSelectWorkspace?: (ws: AssetWorkspace) => void;
  onOpenAlerts: () => void;
  onCreateWatchlist: () => void;
  onEditWatchlist: (wl: CustomWatchlist) => void;
  onDuplicateWatchlist: (id: string) => void;
  onDeleteWatchlist: (wl: CustomWatchlist) => void;
  onToggleWatchlistCollapse: (id: string) => void;
  onToggleWatchlistPin: (id: string) => void;
  onReorderWatchlist: (fromIdx: number, toIdx: number) => void;
  onMoveInstrument: (fromWlId: string, toWlId: string, instrumentId: string) => void;
  onReorderInstrument: (wlId: string, fromIdx: number, toIdx: number) => void;
  onRemoveInstrumentFromWatchlist: (wlId: string, instrumentId: string) => void;
  onExportWatchlist: (wl: CustomWatchlist) => void;
  onImportWatchlist: () => void;
  onOpenInstrumentMenu: (item: WatchlistInstrumentRef, watchlistId: string | null, rect: DOMRect) => void;
  onOpenSmartScreener: (swl: SmartWatchlist) => void;
  onCreateSmartWatchlist: () => void;
  onToggleSmartCollapse: (id: string) => void;
  onSelectNoteFilter: (filter: { kind: string; value?: string }) => void;
  onCreateNoteFromTemplate?: (templateId?: string) => void;
  onCreateFolder?: () => void;
  onSelectSettingsSection: (section: SettingsSectionId) => void;
  onSelectTickerSubTab?: (tab: TickerSubTab) => void;
  onSelectTickerMarket?: (market: MarketFilterId) => void;
  onSelectCalendarSubTab?: (tab: CalendarSubTab) => void;
  onChangeMarketFooterIndex: (idx: WorkspacePreferences['marketFooterIndex']) => void;
  onUpdatePrefs: (patch: Partial<WorkspacePreferences>) => void;
  onOpenSavedModel?: (model: SavedValuationModel) => void;
  onSelectNoteById?: (noteId: string) => void;
  onOpenPortfolioReal?: () => void;
  onOpenPortfolioVirtual?: (entry?: string) => void;
}

const SETTINGS_SECTIONS: ReadonlyArray<{ id: SettingsSectionId; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'markets', label: 'Market preferences' },
  { id: 'formatting', label: 'Financial formatting' },
  { id: 'workspace', label: 'Workspace & layouts' },
  { id: 'shortcuts', label: 'Keyboard shortcuts' },
  { id: 'data', label: 'Data management' },
  { id: 'about', label: 'About AXIOM' },
];

export function SecondarySidebar({
  activeTab,
  activeInstrumentId,
  quotesById,
  favorites,
  watchlists,
  activeWatchlistId,
  smartWatchlists,
  smartSummaries,
  recentInstruments,
  savedModels,
  notes,
  folders,
  activeNoteFilter,
  activeSettingsSection,
  tickerSubTab,
  tickerMarket,
  calendarSubTab,
  portfolioBooks,
  unreadAlertsCount,
  prefs,
  marketIndicators,
  marketFetchedAt,
  btcFallback,
  onOpenCommandPalette,
  onSelectInstrument,
  onSelectTab,
  onOpenAlerts,
  onCreateWatchlist,
  onEditWatchlist,
  onDuplicateWatchlist,
  onDeleteWatchlist,
  onToggleWatchlistCollapse,
  onToggleWatchlistPin,
  onReorderWatchlist,
  onMoveInstrument,
  onReorderInstrument,
  onExportWatchlist,
  onImportWatchlist,
  onOpenInstrumentMenu,
  onOpenSmartScreener,
  onCreateSmartWatchlist,
  onToggleSmartCollapse,
  onSelectNoteFilter,
  onCreateNoteFromTemplate,
  onCreateFolder,
  onSelectSettingsSection,
  onSelectTickerSubTab,
  onSelectTickerMarket,
  onSelectCalendarSubTab,
  onChangeMarketFooterIndex,
  onUpdatePrefs,
  onOpenSavedModel,
  onSelectNoteById,
  onOpenPortfolioReal,
  onOpenPortfolioVirtual,
}: SecondarySidebarProps) {
  const [watchlistFilter, setWatchlistFilter] = useState('');
  const [showWlFilter, setShowWlFilter] = useState(false);
  const [wlMenuOpenId, setWlMenuOpenId] = useState<string | null>(null);
  const wlMenuContainerRef = useRef<HTMLDivElement>(null);
  const [dragState, setDragState] = useState<{
    kind: 'instrument' | 'watchlist';
    id: string;
    fromWlId?: string;
    index: number;
  } | null>(null);

  useEffect(() => {
    if (!wlMenuOpenId) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wlMenuContainerRef.current && !wlMenuContainerRef.current.contains(e.target as Node)) {
        setWlMenuOpenId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setWlMenuOpenId(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [wlMenuOpenId]);

  const isGroupExpanded = (id: string, defaultOpen = true) => {
    const saved = prefs.expandedSidebarGroups[id];
    return saved !== undefined ? saved : defaultOpen;
  };

  const toggleGroup = (id: string, defaultOpen = true) => {
    const cur = isGroupExpanded(id, defaultOpen);
    onUpdatePrefs({
      expandedSidebarGroups: { ...prefs.expandedSidebarGroups, [id]: !cur },
    });
  };

  const activeNotesCount = useMemo(
    () => notes.filter((n) => !n.trashedAt && !n.archived).length,
    [notes],
  );
  const trashedNotesCount = useMemo(
    () => notes.filter((n) => Boolean(n.trashedAt)).length,
    [notes],
  );
  const allTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of notes) {
      if (n.trashedAt) continue;
      for (const t of n.tags) map.set(t, (map.get(t) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [notes]);

  const sortedWatchlists = useMemo(() => {
    const copy = watchlists.slice();
    copy.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return a.order - b.order;
    });
    return copy;
  }, [watchlists]);

  const filterNeedle = watchlistFilter.trim().toLowerCase();

  const renderInstrumentRow = (
    item: WatchlistInstrumentRef,
    opts: {
      watchlistId: string | null;
      index: number;
      total: number;
    },
  ) => {
    const upper = item.id.toUpperCase();
    const isActive =
      upper === activeInstrumentId.toUpperCase() &&
      (!opts.watchlistId || !activeWatchlistId || opts.watchlistId === activeWatchlistId);
    const quote = quotesById[upper] || quotesById[item.symbol.toUpperCase()];
    const pct = quote?.dayChangePct ?? null;
    const isPos = (pct ?? 0) >= 0;
    const displaySym = item.symbol.replace(/\.(NS|BO)$/i, '').replace(/-USD$/i, '');
    const rowTooltip = `${item.name} (${item.symbol})${quote?.priceText ? ` · ${quote.priceText}` : ''}`;

    return (
      <div
        key={`${opts.watchlistId || 'fav'}_${item.id}`}
        draggable={Boolean(opts.watchlistId)}
        title={rowTooltip}
        onDragStart={() => {
          if (!opts.watchlistId) return;
          setDragState({
            kind: 'instrument',
            id: item.id,
            fromWlId: opts.watchlistId,
            index: opts.index,
          });
        }}
        onDragOver={(e) => {
          if (dragState?.kind === 'instrument' && opts.watchlistId) {
            e.preventDefault();
          }
        }}
        onDrop={(e) => {
          if (!dragState || dragState.kind !== 'instrument' || !opts.watchlistId) return;
          e.preventDefault();
          if (dragState.fromWlId === opts.watchlistId) {
            onReorderInstrument(opts.watchlistId, dragState.index, opts.index);
          } else if (dragState.fromWlId) {
            onMoveInstrument(dragState.fromWlId, opts.watchlistId, dragState.id);
          }
          setDragState(null);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onOpenInstrumentMenu(item, opts.watchlistId, e.currentTarget.getBoundingClientRect());
        }}
        className={`group relative flex min-h-[29px] items-center justify-between gap-1 rounded-[5px] px-1.5 py-0.5 text-[11.5px] transition-colors ${
          isActive
            ? 'bg-[var(--bg-selected)] font-medium text-[var(--ink-primary)]'
            : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
        }`}
      >
        {isActive ? (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1 bottom-1 w-[2px] rounded-full bg-[var(--ink-primary)]"
          />
        ) : null}
        <button
          type="button"
          onClick={() => onSelectInstrument(item, opts.watchlistId || undefined)}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        >
          <InstrumentLogo symbol={item.symbol} name={item.name} assetClass={item.assetClass} size="xs" />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="flex items-center gap-1">
              <span className="truncate font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
                {displaySym}
              </span>
              {quote?.hasAlert ? (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--warn-color)]" title="Active alert" />
              ) : null}
              {quote?.hasNote || item.note ? (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ink-muted)]" title="Has research note" />
              ) : null}
            </div>
            {prefs.watchlistDisplayMode === 'symbol_name' ? (
              <div className="truncate text-[10px] font-normal text-[var(--ink-muted)]">
                {item.name}
              </div>
            ) : null}
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-0.5 pl-1">
          <div className="flex flex-col items-end leading-tight">
            <span
              className="font-mono text-[10.5px] font-medium tabular-nums"
              style={{
                color: pct === null ? 'var(--ink-muted)' : isPos ? 'var(--pos-ink)' : 'var(--neg-ink)',
              }}
            >
              {pct === null ? '—' : `${isPos ? '+' : ''}${pct.toFixed(2)}%`}
            </span>
            {prefs.watchlistMetricMode === 'price_pct' && quote?.priceText ? (
              <span className="font-mono text-[9.5px] tabular-nums text-[var(--ink-muted)]">
                {quote.priceText}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenInstrumentMenu(item, opts.watchlistId, e.currentTarget.getBoundingClientRect());
            }}
            aria-label={`More actions for ${item.symbol}`}
            className="flex h-5 w-4 shrink-0 items-center justify-center rounded-[4px] text-[var(--ink-muted)] opacity-60 transition-opacity hover:bg-[var(--bg-panel)] hover:text-[var(--ink-primary)] hover:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100"
          >
            <MoreHorizontal className="h-3 w-3" />
          </button>
        </div>
      </div>
    );
  };

  const contextTitle =
    activeTab === 'portfolio'
      ? 'Portfolio'
      : activeTab === 'news'
        ? 'Ticker'
        : activeTab === 'calendar'
          ? 'Calendar'
          : activeTab === 'notes'
            ? 'Research Notes'
            : activeTab === 'settings'
              ? 'Settings'
              : 'Research Desk';

  const miniCalendarDays = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const first = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return {
      label: now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      todayDate: now.getDate(),
      leading: first,
      days: Array.from({ length: daysInMonth }, (_, i) => i + 1),
    };
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--bg-sidebar)]">
      {/* Workspace Header */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-divider)] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-solid-bg)] font-mono text-[9.5px] font-bold text-[var(--accent-solid-ink)]">
            A
          </span>
          <span className="truncate text-[13px] font-semibold tracking-tight text-[var(--ink-primary)]">
            {contextTitle}
          </span>
        </div>
      </div>

      {/* Search or Jump Pill */}
      <div className="shrink-0 px-2.5 pt-2.5 pb-1.5">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex h-8 w-full items-center justify-between gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-left text-[12px] text-[var(--ink-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-secondary)]"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Search or jump to</span>
          </span>
          <kbd className="shrink-0 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1 py-0.5 font-mono text-[9.5px] font-medium text-[var(--ink-muted)]">
            {formatShortcut('K', true)}
          </kbd>
        </button>
      </div>

      {/* Contextual Body */}
      <div className="axiom-thin-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {activeTab === 'dcf' ? (
          <div className="space-y-3 pt-1">
            {/* Favorites */}
            <section>
              <button
                type="button"
                onClick={() => toggleGroup('favorites', true)}
                className="flex w-full items-center justify-between px-1.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                <span className="flex items-center gap-1">
                  {isGroupExpanded('favorites', true) ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronRight className="h-3 w-3" />
                  )}
                  <span>Favorites</span>
                </span>
                <span className="font-mono text-[10px]">{favorites.length}</span>
              </button>
              {isGroupExpanded('favorites', true) ? (
                favorites.length > 0 ? (
                  <div className="mt-0.5 space-y-0.5">
                    {favorites.map((item, idx) =>
                      renderInstrumentRow(item, {
                        watchlistId: null,
                        index: idx,
                        total: favorites.length,
                      }),
                    )}
                  </div>
                ) : (
                  <p className="px-2 py-1 text-[11px] text-[var(--ink-muted)]">
                    Star an asset to pin it here.
                  </p>
                )
              ) : null}
            </section>

            <div className="h-px bg-[var(--border-divider)]" />

            {/* Custom Watchlists */}
            <section>
              <div className="flex items-center justify-between px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => toggleGroup('watchlists', true)}
                  className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  {isGroupExpanded('watchlists', true) ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronRight className="h-3 w-3" />
                  )}
                  <span>Watchlists</span>
                </button>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setShowWlFilter((p) => !p)}
                    title="Filter watchlists"
                    aria-label="Filter watchlists"
                    className="flex h-5 w-5 items-center justify-center rounded-[4px] text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                  >
                    <Filter className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={onImportWatchlist}
                    title="Import watchlist JSON"
                    aria-label="Import watchlist JSON"
                    className="flex h-5 w-5 items-center justify-center rounded-[4px] text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                  >
                    <Upload className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={onCreateWatchlist}
                    title="Create custom watchlist"
                    aria-label="Create custom watchlist"
                    className="flex h-5 w-5 items-center justify-center rounded-[4px] text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {showWlFilter ? (
                <div className="px-1 pb-1.5">
                  <input
                    type="search"
                    value={watchlistFilter}
                    onChange={(e) => setWatchlistFilter(e.target.value)}
                    placeholder="Filter symbols..."
                    className="h-7 w-full rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 text-[11.5px] text-[var(--ink-primary)] outline-none focus:border-[var(--border-strong)]"
                  />
                </div>
              ) : null}

              {isGroupExpanded('watchlists', true) ? (
                <div className="mt-0.5 space-y-1">
                  {sortedWatchlists.map((wl, wlIdx) => {
                    const visibleItems = filterNeedle
                      ? wl.items.filter(
                          (it) =>
                            it.symbol.toLowerCase().includes(filterNeedle) ||
                            it.name.toLowerCase().includes(filterNeedle),
                        )
                      : wl.items;
                    const isOpen = filterNeedle ? visibleItems.length > 0 : !wl.collapsed;
                    const menuOpen = wlMenuOpenId === wl.id;
                    return (
                      <div
                        key={wl.id}
                        draggable
                        onDragStart={(e) => {
                          if ((e.target as HTMLElement).closest('button')) return;
                          setDragState({ kind: 'watchlist', id: wl.id, index: wlIdx });
                        }}
                        onDragOver={(e) => {
                          if (dragState) e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragState?.kind === 'watchlist') {
                            onReorderWatchlist(dragState.index, wlIdx);
                          } else if (dragState?.kind === 'instrument' && dragState.fromWlId && dragState.fromWlId !== wl.id) {
                            onMoveInstrument(dragState.fromWlId, wl.id, dragState.id);
                          }
                          setDragState(null);
                        }}
                        ref={menuOpen ? wlMenuContainerRef : undefined}
                        className="relative"
                      >
                        <div className="group flex h-[27px] items-center justify-between gap-1 rounded-[5px] px-1.5 hover:bg-[var(--bg-hover)]">
                          <button
                            type="button"
                            onClick={() => onToggleWatchlistCollapse(wl.id)}
                            title={wl.description ? `${wl.name} — ${wl.description}` : wl.name}
                            className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[12px] font-medium text-[var(--ink-primary)]"
                          >
                            {wl.icon ? (
                              <span className="shrink-0 text-[12px]">{wl.icon}</span>
                            ) : (
                              <TrendingUp className="h-3 w-3 shrink-0 text-[var(--ink-muted)]" />
                            )}
                            <span className="truncate">{wl.name}</span>
                            {wl.pinned ? <Pin className="h-2.5 w-2.5 shrink-0 text-[var(--ink-muted)]" /> : null}
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            <span className="font-mono text-[10.5px] tabular-nums text-[var(--ink-muted)]">
                              {wl.items.length}
                            </span>
                            <button
                              type="button"
                              onClick={() => setWlMenuOpenId(menuOpen ? null : wl.id)}
                              aria-label={`Watchlist options for ${wl.name}`}
                              className="flex h-5 w-5 items-center justify-center rounded-[4px] text-[var(--ink-muted)] opacity-60 transition-opacity hover:text-[var(--ink-primary)] hover:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100"
                            >
                              <MoreHorizontal className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleWatchlistCollapse(wl.id)}
                              aria-label={isOpen ? `Collapse ${wl.name}` : `Expand ${wl.name}`}
                              className="text-[var(--ink-muted)]"
                            >
                              {isOpen ? (
                                <ChevronDown className="h-3 w-3" />
                              ) : (
                                <ChevronRight className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                        </div>

                        {menuOpen ? (
                          <div
                            role="menu"
                            onPointerDown={(e) => e.stopPropagation()}
                            className="absolute right-1 top-7 z-40 w-44 rounded-[7px] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1 text-[11.5px] shadow-lg"
                          >
                            <button type="button" onClick={() => { onEditWatchlist(wl); setWlMenuOpenId(null); }} className="flex w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]"><Pencil className="h-3 w-3" />Rename / Edit</button>
                            <button type="button" onClick={() => { onToggleWatchlistPin(wl.id); setWlMenuOpenId(null); }} className="flex w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]"><Pin className="h-3 w-3" />{wl.pinned ? 'Unpin' : 'Pin watchlist'}</button>
                            {wlIdx > 0 ? <button type="button" onClick={() => { onReorderWatchlist(wlIdx, wlIdx - 1); setWlMenuOpenId(null); }} className="flex w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]"><ArrowUp className="h-3 w-3" />Move up</button> : null}
                            {wlIdx < sortedWatchlists.length - 1 ? <button type="button" onClick={() => { onReorderWatchlist(wlIdx, wlIdx + 1); setWlMenuOpenId(null); }} className="flex w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]"><ArrowDown className="h-3 w-3" />Move down</button> : null}
                            <button type="button" onClick={() => { onDuplicateWatchlist(wl.id); setWlMenuOpenId(null); }} className="flex w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]"><Copy className="h-3 w-3" />Duplicate</button>
                            <button type="button" onClick={() => { onExportWatchlist(wl); setWlMenuOpenId(null); }} className="flex w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]"><Download className="h-3 w-3" />Export JSON</button>
                            <div className="my-1 h-px bg-[var(--border-divider)]" />
                            <button type="button" onClick={() => { onDeleteWatchlist(wl); setWlMenuOpenId(null); }} className="flex w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left text-[var(--neg-ink)] hover:bg-[var(--neg-bg)]"><Trash2 className="h-3 w-3" />Delete</button>
                          </div>
                        ) : null}

                        {isOpen ? (
                          <div className="mt-0.5 space-y-0.5 pl-1.5">
                            {visibleItems.length > 0 ? (
                              visibleItems.map((it, idx) =>
                                renderInstrumentRow(it, {
                                  watchlistId: wl.id,
                                  index: idx,
                                  total: visibleItems.length,
                                }),
                              )
                            ) : (
                              <div className="px-2 py-1 text-[11px] text-[var(--ink-muted)]">
                                Empty watchlist
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </section>

            {/* Smart Watchlists */}
            <section>
              <div className="flex items-center justify-between px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => toggleGroup('smart_watchlists', true)}
                  className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  {isGroupExpanded('smart_watchlists', true) ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronRight className="h-3 w-3" />
                  )}
                  <span>Smart Lists</span>
                </button>
                <button
                  type="button"
                  onClick={onCreateSmartWatchlist}
                  title="New smart watchlist"
                  aria-label="New smart watchlist"
                  className="flex h-5 w-5 items-center justify-center rounded-[4px] text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              {isGroupExpanded('smart_watchlists', true) ? (
                <div className="space-y-0.5">
                  {smartWatchlists.map((swl) => {
                    const summary = smartSummaries[swl.id];
                    const matches = summary ? summary.results.filter((r) => r.matched) : [];
                    return (
                      <div key={swl.id}>
                        <div className="group flex h-[27px] items-center justify-between gap-1 rounded-[5px] px-1.5 text-[12px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]">
                          <button
                            type="button"
                            onClick={() => onToggleSmartCollapse(swl.id)}
                            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                          >
                            <Sparkles className="h-3 w-3 shrink-0 text-[var(--ink-muted)]" />
                            <span className="truncate">{swl.name}</span>
                          </button>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onOpenSmartScreener(swl)}
                              title="Open as screener"
                              className="rounded-[4px] px-1 py-0.5 text-[10px] font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-panel)] hover:text-[var(--ink-primary)] [@media(hover:hover)]:hidden [@media(hover:hover)]:group-hover:inline [@media(hover:hover)]:focus-visible:inline"
                            >
                              Screen
                            </button>
                            <span className="font-mono text-[10.5px] tabular-nums text-[var(--ink-muted)]">
                              {summary ? summary.matchedCount : '—'}
                            </span>
                            <button
                              type="button"
                              onClick={() => onToggleSmartCollapse(swl.id)}
                              className="text-[var(--ink-muted)]"
                              aria-label={swl.collapsed ? `Expand ${swl.name}` : `Collapse ${swl.name}`}
                            >
                              {swl.collapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                            </button>
                          </div>
                        </div>
                        {!swl.collapsed ? (
                          <div className="space-y-0.5 pl-3 pr-1 pb-1">
                            {matches.length > 0 ? (
                              matches.slice(0, 8).map((m) => (
                                <button
                                  key={m.candidate.id}
                                  type="button"
                                  onClick={() =>
                                    onSelectInstrument({
                                      id: m.candidate.id,
                                      symbol: m.candidate.symbol,
                                      name: m.candidate.name,
                                      assetClass: m.candidate.assetClass,
                                      exchange: m.candidate.exchange,
                                      addedAt: '',
                                    })
                                  }
                                  title={m.reasons.join(' · ')}
                                  className="flex h-[24px] w-full items-center justify-between gap-2 rounded-[4px] px-1.5 text-[11px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                                >
                                  <span className="truncate font-mono font-medium">
                                    {m.candidate.symbol.replace(/\.(NS|BO)$/i, '')}
                                  </span>
                                  <span className="truncate text-[10px] text-[var(--ink-muted)]">
                                    {m.reasons[0] || ''}
                                  </span>
                                </button>
                              ))
                            ) : (
                              <div className="px-1.5 py-0.5 text-[10.5px] text-[var(--ink-muted)]">
                                0 matches ({summary?.evaluatedCount ?? 0} evaluated)
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </section>

            {/* Recently Viewed */}
            {recentInstruments.length > 0 ? (
              <section>
                <button
                  type="button"
                  onClick={() => toggleGroup('recent', false)}
                  className="flex w-full items-center justify-between px-1.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <span className="flex items-center gap-1">
                    {isGroupExpanded('recent', false) ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                    <span>Recent</span>
                  </span>
                  <span className="font-mono text-[10px]">{recentInstruments.length}</span>
                </button>
                {isGroupExpanded('recent', false) ? (
                  <div className="space-y-0.5">
                    {recentInstruments.slice(0, 8).map((item, idx) =>
                      renderInstrumentRow(item, { watchlistId: null, index: idx, total: recentInstruments.length }),
                    )}
                  </div>
                ) : null}
              </section>
            ) : null}

            {/* Saved Research */}
            {(savedModels.length > 0 || activeNotesCount > 0) ? (
              <section>
                <button
                  type="button"
                  onClick={() => toggleGroup('saved_research', false)}
                  className="flex w-full items-center justify-between px-1.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <span className="flex items-center gap-1">
                    {isGroupExpanded('saved_research', false) ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                    <span>Saved Research</span>
                  </span>
                  <span className="font-mono text-[10px]">{savedModels.length + activeNotesCount}</span>
                </button>
                {isGroupExpanded('saved_research', false) ? (
                  <div className="space-y-0.5 px-1">
                    {savedModels.slice(0, 4).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        title={`${m.name} (${m.instrumentId})`}
                        onClick={() => onOpenSavedModel?.(m)}
                        className="flex w-full items-center justify-between gap-2 rounded-[4px] px-1.5 py-1 text-left text-[11px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                      >
                        <span className="truncate">{m.name}</span>
                        <span className="shrink-0 font-mono text-[10px] text-[var(--ink-muted)]">
                          {m.instrumentId.replace(/\.(NS|BO)$/i, '')}
                        </span>
                      </button>
                    ))}
                    {notes.filter((n) => !n.trashedAt).slice(0, 3).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        title={n.title}
                        onClick={() => onSelectNoteById?.(n.id)}
                        className="flex w-full items-center gap-1.5 rounded-[4px] px-1.5 py-1 text-left text-[11px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                      >
                        <NotebookPen className="h-3 w-3 shrink-0 text-[var(--ink-muted)]" />
                        <span className="truncate">{n.title}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </section>
            ) : null}
          </div>
        ) : activeTab === 'portfolio' ? (
          <div className="space-y-3 pt-1">
            <div className="space-y-0.5">
              <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Portfolios
              </div>
              <button
                type="button"
                onClick={onOpenPortfolioReal}
                className="flex h-[30px] w-full items-center justify-between rounded-[5px] px-2 text-[12.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                <span>Real Portfolio</span>
                <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">
                  {portfolioBooks?.real.length ?? 0}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onOpenPortfolioVirtual?.('new')}
                className="flex h-[30px] w-full items-center justify-between rounded-[5px] px-2 text-[12.5px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
              >
                <span>Virtual &amp; Simulator</span>
                <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">
                  {portfolioBooks?.virtual.length ?? 0}
                </span>
              </button>
            </div>
            {(portfolioBooks?.real.length || 0) > 0 ? (
              <div className="space-y-0.5 border-t border-[var(--border-divider)] pt-2">
                <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                  Real Books
                </div>
                {portfolioBooks?.real.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={onOpenPortfolioReal}
                    className="flex h-[26px] w-full items-center rounded-[4px] px-2 text-left text-[12px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                  >
                    <span className="truncate">{b.name}</span>
                  </button>
                ))}
              </div>
            ) : null}
            <div className="space-y-0.5 border-t border-[var(--border-divider)] pt-2">
              <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Shortcuts
              </div>
              <button type="button" onClick={() => onSelectTab('calendar')} className="flex h-[28px] w-full items-center gap-2 rounded-[5px] px-2 text-[12px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"><CalendarDays className="h-3.5 w-3.5" />Dividend &amp; SIP Calendar</button>
              <button type="button" onClick={() => onSelectTab('notes')} className="flex h-[28px] w-full items-center gap-2 rounded-[5px] px-2 text-[12px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"><NotebookPen className="h-3.5 w-3.5" />Research Notes</button>
              <button type="button" onClick={() => onSelectTab('dcf', 'terminal')} className="flex h-[28px] w-full items-center gap-2 rounded-[5px] px-2 text-[12px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"><TrendingUp className="h-3.5 w-3.5" />Open Terminal</button>
            </div>
          </div>
        ) : activeTab === 'news' ? (
          <div className="space-y-3 pt-1">
            <div className="space-y-0.5">
              <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Intelligence Views
              </div>
              {([
                ['overview', 'Overview'],
                ['news', 'News Feed'],
                ['trending', 'Trending'],
                ['movers', 'Gainers & Losers'],
                ['sectors', 'Sectors'],
                ['events', 'Market Events'],
                ['watchlist', 'Watchlist Intel'],
                ['portfolio', 'Portfolio Intel'],
              ] as ReadonlyArray<[TickerSubTab, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTickerSubTab?.(id)}
                  className={`flex h-[28px] w-full items-center rounded-[5px] px-2 text-left text-[12px] transition-colors ${
                    tickerSubTab === id
                      ? 'bg-[var(--bg-selected)] font-semibold text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="space-y-0.5 border-t border-[var(--border-divider)] pt-2">
              <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Market Scope
              </div>
              {([
                ['all', 'All Markets'],
                ['india', 'India'],
                ['us', 'United States'],
                ['global', 'Global'],
                ['crypto', 'Crypto'],
                ['indices', 'Indices'],
                ['commodities', 'Commodities'],
              ] as ReadonlyArray<[MarketFilterId, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTickerMarket?.(id)}
                  className={`flex h-[26px] w-full items-center rounded-[4px] px-2 text-left text-[12px] transition-colors ${
                    tickerMarket === id
                      ? 'bg-[var(--bg-selected)] font-semibold text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="border-t border-[var(--border-divider)] pt-2">
              <button
                type="button"
                onClick={onOpenAlerts}
                className="flex h-[30px] w-full items-center justify-between rounded-[5px] px-2 text-[12px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
              >
                <span className="flex items-center gap-2"><Bell className="h-3.5 w-3.5" />Alerts Center</span>
                {unreadAlertsCount > 0 ? <span className="font-mono text-[10.5px] text-[var(--neg-ink)]">{unreadAlertsCount}</span> : null}
              </button>
            </div>
          </div>
        ) : activeTab === 'calendar' ? (
          <div className="space-y-3 pt-1">
            {/* Mini monthly calendar */}
            <div className="rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2">
              <div className="mb-1.5 text-center text-[11.5px] font-semibold text-[var(--ink-primary)]">
                {miniCalendarDays.label}
              </div>
              <div className="grid grid-cols-7 gap-0.5 text-center text-[9.5px] text-[var(--ink-muted)]">
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                  <span key={`${d}_${i}`}>{d}</span>
                ))}
                {Array.from({ length: miniCalendarDays.leading }).map((_, i) => (
                  <span key={`lead_${i}`} />
                ))}
                {miniCalendarDays.days.map((d) => (
                  <span
                    key={d}
                    className={`rounded-[3px] py-0.5 font-mono text-[10px] tabular-nums ${
                      d === miniCalendarDays.todayDate
                        ? 'bg-[var(--accent-solid-bg)] font-bold text-[var(--accent-solid-ink)]'
                        : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {d}
                  </span>
                ))}
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Calendar Views
              </div>
              {([
                ['overview', 'Overview'],
                ['calendar', 'Calendar Grid'],
                ['income', 'Income Analytics'],
                ['actions', 'Corporate Actions'],
                ['earnings', 'Earnings'],
                ['economic', 'Economic Events'],
                ['recurring', 'Recurring & SIPs'],
                ['forecast', 'Income Forecast'],
              ] as ReadonlyArray<[CalendarSubTab, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectCalendarSubTab?.(id)}
                  className={`flex h-[28px] w-full items-center rounded-[5px] px-2 text-left text-[12px] transition-colors ${
                    calendarSubTab === id
                      ? 'bg-[var(--bg-selected)] font-semibold text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : activeTab === 'notes' ? (
          <div className="space-y-3 pt-1">
            <div className="flex items-center gap-1 px-0.5">
              <button
                type="button"
                onClick={() => onCreateNoteFromTemplate?.('tpl_general')}
                className="axiom-btn axiom-btn-primary flex-1 justify-center"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>New note</span>
              </button>
              <button
                type="button"
                onClick={() => onCreateFolder?.()}
                title="New folder"
                aria-label="New folder"
                className="axiom-icon-btn h-[30px] w-[30px] border border-[var(--border-hairline)] bg-[var(--bg-panel)]"
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-0.5">
              {[
                { kind: 'all', label: 'All notes', icon: NotebookPen, count: activeNotesCount },
                { kind: 'favorites', label: 'Favorites', icon: Star, count: notes.filter((n) => !n.trashedAt && n.favorite).length },
                { kind: 'recent', label: 'Recent', icon: TrendingUp, count: Math.min(10, activeNotesCount) },
                { kind: 'board', label: 'Research board', icon: BriefcaseBusiness, count: undefined },
                { kind: 'archived', label: 'Archived', icon: Folder, count: notes.filter((n) => !n.trashedAt && n.archived).length },
                { kind: 'trash', label: 'Trash', icon: Trash2, count: trashedNotesCount },
              ].map((item) => {
                const Icon = item.icon;
                const active = activeNoteFilter.kind === item.kind;
                return (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => onSelectNoteFilter({ kind: item.kind })}
                    className={`flex h-[28px] w-full items-center justify-between rounded-[5px] px-2 text-[12px] transition-colors ${
                      active
                        ? 'bg-[var(--bg-selected)] font-semibold text-[var(--ink-primary)]'
                        : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <span className="flex items-center gap-2"><Icon className="h-3.5 w-3.5" />{item.label}</span>
                    {item.count !== undefined ? (
                      <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">{item.count}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {folders.length > 0 ? (
              <div className="space-y-0.5 border-t border-[var(--border-divider)] pt-2">
                <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                  Folders
                </div>
                {folders.map((fld) => (
                  <button
                    key={fld.id}
                    type="button"
                    onClick={() => onSelectNoteFilter({ kind: 'folder', value: fld.id })}
                    className={`flex h-[26px] w-full items-center gap-2 rounded-[4px] px-2 text-left text-[12px] ${
                      activeNoteFilter.kind === 'folder' && activeNoteFilter.value === fld.id
                        ? 'bg-[var(--bg-selected)] font-semibold text-[var(--ink-primary)]'
                        : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                    style={{ paddingLeft: fld.parentId ? '20px' : '8px' }}
                  >
                    <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
                    <span className="truncate">{fld.name}</span>
                  </button>
                ))}
              </div>
            ) : null}

            {allTags.length > 0 ? (
              <div className="space-y-0.5 border-t border-[var(--border-divider)] pt-2">
                <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                  Tags
                </div>
                <div className="flex flex-wrap gap-1 px-1.5">
                  {allTags.map(([tag, cnt]) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => onSelectNoteFilter({ kind: 'tag', value: tag })}
                      className={`rounded-[4px] border px-1.5 py-0.5 text-[10.5px] ${
                        activeNoteFilter.kind === 'tag' && activeNoteFilter.value === tag
                          ? 'border-[var(--ink-primary)] bg-[var(--bg-selected)] font-semibold text-[var(--ink-primary)]'
                          : 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      #{tag} <span className="font-mono text-[9.5px] text-[var(--ink-muted)]">{cnt}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="space-y-0.5 border-t border-[var(--border-divider)] pt-2">
              <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Templates
              </div>
              {BUILT_IN_NOTE_TEMPLATES.slice(0, 6).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onCreateNoteFromTemplate?.(tpl.id)}
                  className="flex h-[25px] w-full items-center gap-1.5 rounded-[4px] px-2 text-left text-[11.5px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                >
                  <Plus className="h-3 w-3 shrink-0 text-[var(--ink-muted)]" />
                  <span className="truncate">{tpl.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-0.5 pt-1">
            {SETTINGS_SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSettingsSection(s.id)}
                className={`flex h-[30px] w-full items-center rounded-[5px] px-2.5 text-left text-[12.5px] transition-colors ${
                  activeSettingsSection === s.id
                    ? 'bg-[var(--bg-selected)] font-semibold text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Persistent Market Status Footer */}
      <MarketStatusFooter
        selectedIndex={prefs.marketFooterIndex}
        onChangeIndex={onChangeMarketFooterIndex}
        indicators={marketIndicators}
        btcFallback={btcFallback}
        fetchedAt={marketFetchedAt}
      />
    </div>
  );
}
