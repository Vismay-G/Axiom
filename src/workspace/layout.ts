import type {
  DesktopLayoutState,
  LayoutPresetId,
  SidebarGroupConfig,
  WorkspacePreferences,
} from './types';

export const WORKSPACE_PREFS_KEY = 'axiom_workspace_prefs_v1';

export const SECONDARY_SIDEBAR_MIN = 180;
export const SECONDARY_SIDEBAR_DEFAULT = 216;
export const SECONDARY_SIDEBAR_MAX = 320;

export const INSPECTOR_MIN = 240;
export const INSPECTOR_DEFAULT = 268;
export const INSPECTOR_MAX = 360;

export const DEFAULT_SIDEBAR_GROUPS: SidebarGroupConfig[] = [
  { id: 'shortcuts', label: 'Quick Access', visible: true, collapsed: false },
  { id: 'favorites', label: 'Favorites', visible: true, collapsed: false },
  { id: 'watchlists', label: 'Watchlists', visible: true, collapsed: false },
  { id: 'smart_watchlists', label: 'Smart Lists', visible: true, collapsed: false },
  { id: 'recent', label: 'Recently Viewed', visible: true, collapsed: true },
  { id: 'saved_research', label: 'Saved Research', visible: true, collapsed: true },
];

export function clampSecondaryWidth(width: number): number {
  if (!Number.isFinite(width)) return SECONDARY_SIDEBAR_DEFAULT;
  return Math.round(Math.min(SECONDARY_SIDEBAR_MAX, Math.max(SECONDARY_SIDEBAR_MIN, width)));
}

export function clampInspectorWidth(width: number): number {
  if (!Number.isFinite(width)) return INSPECTOR_DEFAULT;
  return Math.round(Math.min(INSPECTOR_MAX, Math.max(INSPECTOR_MIN, width)));
}

export const LAYOUT_PRESETS: Record<
  Exclude<LayoutPresetId, 'custom'>,
  { name: string; description: string; desktop: DesktopLayoutState }
> = {
  analyst: {
    name: 'Analyst',
    description: 'Balanced 4-panel view prioritizing watchlists, asset inspector, statements, and valuation.',
    desktop: {
      secondarySidebarVisible: true,
      secondarySidebarWidth: 216,
      inspectorVisible: true,
      inspectorWidth: 268,
      sidebarGroups: DEFAULT_SIDEBAR_GROUPS,
    },
  },
  investor: {
    name: 'Investor',
    description: 'Wider watchlist sidebar focused on holdings, watchlists, income, and portfolio exposure.',
    desktop: {
      secondarySidebarVisible: true,
      secondarySidebarWidth: 236,
      inspectorVisible: true,
      inspectorWidth: 264,
      sidebarGroups: [
        { id: 'shortcuts', label: 'Quick Access', visible: true, collapsed: false },
        { id: 'favorites', label: 'Favorites', visible: true, collapsed: false },
        { id: 'watchlists', label: 'Watchlists', visible: true, collapsed: false },
        { id: 'smart_watchlists', label: 'Smart Lists', visible: true, collapsed: true },
        { id: 'saved_research', label: 'Saved Research', visible: true, collapsed: false },
        { id: 'recent', label: 'Recently Viewed', visible: true, collapsed: true },
      ],
    },
  },
  market_monitor: {
    name: 'Market Monitor',
    description: 'Compact sidebar and expanded main workspace for quotes, charts, movers, and news.',
    desktop: {
      secondarySidebarVisible: true,
      secondarySidebarWidth: 224,
      inspectorVisible: false,
      inspectorWidth: 280,
      sidebarGroups: [
        { id: 'shortcuts', label: 'Quick Access', visible: true, collapsed: false },
        { id: 'favorites', label: 'Favorites', visible: true, collapsed: false },
        { id: 'watchlists', label: 'Watchlists', visible: true, collapsed: false },
        { id: 'smart_watchlists', label: 'Smart Lists', visible: true, collapsed: false },
        { id: 'recent', label: 'Recently Viewed', visible: true, collapsed: false },
        { id: 'saved_research', label: 'Saved Research', visible: false, collapsed: true },
      ],
    },
  },
  researcher: {
    name: 'Researcher',
    description: 'Wider asset inspector for deep company profiles, notes, and saved research.',
    desktop: {
      secondarySidebarVisible: true,
      secondarySidebarWidth: 220,
      inspectorVisible: true,
      inspectorWidth: 336,
      sidebarGroups: [
        { id: 'shortcuts', label: 'Quick Access', visible: true, collapsed: false },
        { id: 'saved_research', label: 'Saved Research', visible: true, collapsed: false },
        { id: 'favorites', label: 'Favorites', visible: true, collapsed: false },
        { id: 'watchlists', label: 'Watchlists', visible: true, collapsed: false },
        { id: 'smart_watchlists', label: 'Smart Lists', visible: true, collapsed: true },
        { id: 'recent', label: 'Recently Viewed', visible: true, collapsed: false },
      ],
    },
  },
  minimal: {
    name: 'Minimal',
    description: 'Collapses secondary panels to maximize analytical workspace and tables.',
    desktop: {
      secondarySidebarVisible: false,
      secondarySidebarWidth: 232,
      inspectorVisible: false,
      inspectorWidth: 296,
      sidebarGroups: DEFAULT_SIDEBAR_GROUPS,
    },
  },
};

export function createDefaultWorkspacePrefs(): WorkspacePreferences {
  return {
    desktop: {
      ...LAYOUT_PRESETS.analyst.desktop,
      sidebarGroups: DEFAULT_SIDEBAR_GROUPS.map((g) => ({ ...g })),
    },
    activePresetId: 'analyst',
    customPresets: [],
    watchlistDisplayMode: 'symbol_name',
    watchlistMetricMode: 'pct',
    density: 'compact',
    numberFormat: 'standard',
    defaultWorkspace: 'indian_stocks',
    defaultExperience: 'terminal',
    restorePreviousSession: true,
    defaultBenchmark: 'NIFTY50',
    defaultCurrency: 'INR',
    marketFooterIndex: 'NIFTY50',
    customResearchStatuses: [],
    recentInstrumentIds: [],
    recentCommands: [],
    recentSearches: [],
    visibleTableColumns: {},
    expandedSidebarGroups: {},
  };
}

export function loadWorkspacePrefs(): WorkspacePreferences {
  const def = createDefaultWorkspacePrefs();
  try {
    const raw = localStorage.getItem(WORKSPACE_PREFS_KEY);
    if (!raw) return def;
    const p = JSON.parse(raw) as Partial<WorkspacePreferences>;
    return {
      ...def,
      ...p,
      desktop: {
        ...def.desktop,
        ...(p.desktop || {}),
        secondarySidebarWidth: clampSecondaryWidth(
          p.desktop?.secondarySidebarWidth ?? def.desktop.secondarySidebarWidth,
        ),
        inspectorWidth: clampInspectorWidth(
          p.desktop?.inspectorWidth ?? def.desktop.inspectorWidth,
        ),
        sidebarGroups:
          Array.isArray(p.desktop?.sidebarGroups) && p.desktop.sidebarGroups.length > 0
            ? p.desktop.sidebarGroups
            : def.desktop.sidebarGroups,
      },
      customPresets: Array.isArray(p.customPresets) ? p.customPresets : [],
      customResearchStatuses: Array.isArray(p.customResearchStatuses)
        ? p.customResearchStatuses
        : [],
      recentInstrumentIds: Array.isArray(p.recentInstrumentIds)
        ? p.recentInstrumentIds
        : [],
      recentCommands: Array.isArray(p.recentCommands) ? p.recentCommands : [],
      recentSearches: Array.isArray(p.recentSearches) ? p.recentSearches : [],
      visibleTableColumns: p.visibleTableColumns || {},
      expandedSidebarGroups: p.expandedSidebarGroups || {},
    };
  } catch {
    return def;
  }
}

export function saveWorkspacePrefs(prefs: WorkspacePreferences): void {
  try {
    localStorage.setItem(WORKSPACE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors
  }
}

export function reorderItems<T>(items: T[], fromIdx: number, toIdx: number): T[] {
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= items.length || toIdx >= items.length) {
    return items;
  }
  const next = items.slice();
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function formatNumberByPreference(
  value: number,
  mode: WorkspacePreferences['numberFormat'],
  decimals = 2,
): string {
  if (!Number.isFinite(value)) return '—';
  if (mode === 'compact') {
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2)}T`;
    if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
    return value.toFixed(decimals);
  }
  const locale = mode === 'indian' ? 'en-IN' : 'en-US';
  return value.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
