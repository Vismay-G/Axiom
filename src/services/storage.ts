import type {
  AdvancedSensitivityConfig,
  AssetScenarioState,
  AssetWorkspace,
  CryptoAssumptions,
  CryptoProfile,
  DcfAssumptions,
  ExperienceMode,
  MutualFundProfile,
  ScheduleOverrides,
  SipAssumptions,
  ThemeMode,
  TickerProfile,
  TornadoShockMap,
  WaccInputs,
} from '../types/valuation';

const GLOBAL_PREFS_KEY = 'axiom_dcf_terminal_v1';
export const WATCHLIST_IN_KEY = 'axiom_watchlist_in';
export const WATCHLIST_GLOBAL_KEY = 'axiom_watchlist_global';
export const WATCHLIST_MF_KEY = 'axiom_watchlist_mf';
export const WATCHLIST_CRYPTO_KEY = 'axiom_watchlist_crypto';

export interface GlobalPrefsState {
  theme: ThemeMode;
  activeWorkspace: AssetWorkspace;
  experienceMode: ExperienceMode;
  snapshotHasSelection: boolean;
  sidebarExpanded: boolean;
  assumptionsCollapsed: boolean;
  watchlistPinned: boolean;
}

export interface EquityWorkspaceState {
  activeSymbol: string;
  customTickers: TickerProfile[];
  removedSeedSymbols: string[];
  assumptionsBySymbol: Record<string, DcfAssumptions>;
  waccBySymbol: Record<string, WaccInputs>;
  overridesBySymbol: Record<string, ScheduleOverrides>;
  scenariosBySymbol?: Record<string, AssetScenarioState>;
  sensitivityConfigBySymbol?: Record<string, AdvancedSensitivityConfig>;
  tornadoShocksBySymbol?: Record<string, TornadoShockMap>;
  customPeersBySymbol?: Record<string, string[]>;
}

export interface MutualFundWorkspaceState {
  activeId: string;
  customFunds: MutualFundProfile[];
  removedSeedIds: string[];
  sipById: Record<string, SipAssumptions>;
}

export interface CryptoWorkspaceState {
  activeSymbol: string;
  customTokens: CryptoProfile[];
  removedSeedSymbols: string[];
  assumptionsBySymbol: Record<string, CryptoAssumptions>;
}

const VALID_WORKSPACES: ReadonlySet<AssetWorkspace> = new Set([
  'indian_stocks',
  'global_stocks',
  'mutual_funds',
  'crypto',
]);

const DEFAULT_PREFS: GlobalPrefsState = {
  theme: 'light',
  activeWorkspace: 'indian_stocks',
  experienceMode: 'snapshot',
  snapshotHasSelection: false,
  sidebarExpanded: false,
  assumptionsCollapsed: false,
  watchlistPinned: false,
};

export function hasExistingUserState(): boolean {
  try {
    return Boolean(
      localStorage.getItem(GLOBAL_PREFS_KEY) ||
        localStorage.getItem('aether_dcf_terminal_v1') ||
        localStorage.getItem(WATCHLIST_IN_KEY) ||
        localStorage.getItem(WATCHLIST_GLOBAL_KEY) ||
        localStorage.getItem(WATCHLIST_MF_KEY) ||
        localStorage.getItem(WATCHLIST_CRYPTO_KEY),
    );
  } catch {
    return false;
  }
}

export function loadGlobalPrefs(): GlobalPrefsState {
  try {
    const hadPriorState = hasExistingUserState();
    const raw =
      localStorage.getItem(GLOBAL_PREFS_KEY) ??
      localStorage.getItem('aether_dcf_terminal_v1');
    if (!raw) {
      return {
        ...DEFAULT_PREFS,
        experienceMode: hadPriorState ? 'terminal' : 'snapshot',
        snapshotHasSelection: hadPriorState,
      };
    }
    const parsed = JSON.parse(raw) as Partial<GlobalPrefsState>;
    const experienceMode: ExperienceMode =
      parsed.experienceMode === 'snapshot' || parsed.experienceMode === 'terminal'
        ? parsed.experienceMode
        : hadPriorState
          ? 'terminal'
          : 'snapshot';
    const snapshotHasSelection =
      typeof parsed.snapshotHasSelection === 'boolean'
        ? parsed.snapshotHasSelection
        : experienceMode === 'terminal';
    return {
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      activeWorkspace:
        parsed.activeWorkspace && VALID_WORKSPACES.has(parsed.activeWorkspace)
          ? parsed.activeWorkspace
          : 'indian_stocks',
      experienceMode,
      snapshotHasSelection,
      sidebarExpanded: parsed.sidebarExpanded === true,
      assumptionsCollapsed: parsed.assumptionsCollapsed === true,
      watchlistPinned: parsed.watchlistPinned === true,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveGlobalPrefs(prefs: GlobalPrefsState): void {
  try {
    localStorage.setItem(GLOBAL_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadEquityWorkspace(
  storageKey: string,
  defaultSymbol: string,
): EquityWorkspaceState {
  const fallback: EquityWorkspaceState = {
    activeSymbol: defaultSymbol,
    customTickers: [],
    removedSeedSymbols: [],
    assumptionsBySymbol: {},
    waccBySymbol: {},
    overridesBySymbol: {},
    scenariosBySymbol: {},
    sensitivityConfigBySymbol: {},
    tornadoShocksBySymbol: {},
    customPeersBySymbol: {},
  };
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<EquityWorkspaceState>;
    return {
      activeSymbol: parsed.activeSymbol || defaultSymbol,
      customTickers: Array.isArray(parsed.customTickers) ? parsed.customTickers : [],
      removedSeedSymbols: Array.isArray(parsed.removedSeedSymbols)
        ? parsed.removedSeedSymbols
        : [],
      assumptionsBySymbol: parsed.assumptionsBySymbol || {},
      waccBySymbol: parsed.waccBySymbol || {},
      overridesBySymbol: parsed.overridesBySymbol || {},
      scenariosBySymbol: parsed.scenariosBySymbol || {},
      sensitivityConfigBySymbol: parsed.sensitivityConfigBySymbol || {},
      tornadoShocksBySymbol: parsed.tornadoShocksBySymbol || {},
      customPeersBySymbol: parsed.customPeersBySymbol || {},
    };
  } catch {
    return fallback;
  }
}

export function saveEquityWorkspace(
  storageKey: string,
  state: EquityWorkspaceState,
): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function loadMutualFundWorkspace(
  defaultId: string,
): MutualFundWorkspaceState {
  const fallback: MutualFundWorkspaceState = {
    activeId: defaultId,
    customFunds: [],
    removedSeedIds: [],
    sipById: {},
  };
  try {
    const raw = localStorage.getItem(WATCHLIST_MF_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<MutualFundWorkspaceState>;
    return {
      activeId: parsed.activeId || defaultId,
      customFunds: Array.isArray(parsed.customFunds) ? parsed.customFunds : [],
      removedSeedIds: Array.isArray(parsed.removedSeedIds)
        ? parsed.removedSeedIds
        : [],
      sipById: parsed.sipById || {},
    };
  } catch {
    return fallback;
  }
}

export function saveMutualFundWorkspace(state: MutualFundWorkspaceState): void {
  try {
    localStorage.setItem(WATCHLIST_MF_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function loadCryptoWorkspace(
  defaultSymbol: string,
): CryptoWorkspaceState {
  const fallback: CryptoWorkspaceState = {
    activeSymbol: defaultSymbol,
    customTokens: [],
    removedSeedSymbols: [],
    assumptionsBySymbol: {},
  };
  try {
    const raw = localStorage.getItem(WATCHLIST_CRYPTO_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CryptoWorkspaceState>;
    return {
      activeSymbol: parsed.activeSymbol || defaultSymbol,
      customTokens: Array.isArray(parsed.customTokens) ? parsed.customTokens : [],
      removedSeedSymbols: Array.isArray(parsed.removedSeedSymbols)
        ? parsed.removedSeedSymbols
        : [],
      assumptionsBySymbol: parsed.assumptionsBySymbol || {},
    };
  } catch {
    return fallback;
  }
}

export function saveCryptoWorkspace(state: CryptoWorkspaceState): void {
  try {
    localStorage.setItem(WATCHLIST_CRYPTO_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function clearPersistedState(): void {
  try {
    localStorage.removeItem(GLOBAL_PREFS_KEY);
    localStorage.removeItem('aether_dcf_terminal_v1');
    localStorage.removeItem(WATCHLIST_IN_KEY);
    localStorage.removeItem(WATCHLIST_GLOBAL_KEY);
    localStorage.removeItem(WATCHLIST_MF_KEY);
    localStorage.removeItem(WATCHLIST_CRYPTO_KEY);
  } catch {
    // Ignore
  }
}
