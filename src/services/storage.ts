import type {
  DcfAssumptions,
  ScheduleOverrides,
  ThemeMode,
  TickerProfile,
  WaccInputs,
} from '../types/valuation';

const STORAGE_KEY = 'axiom_dcf_terminal_v1';

export interface PersistedState {
  theme: ThemeMode;
  learnMode: boolean;
  activeSymbol: string;
  customTickers: TickerProfile[];
  removedSeedSymbols: string[];
  assumptionsBySymbol: Record<string, DcfAssumptions>;
  waccBySymbol: Record<string, WaccInputs>;
  overridesBySymbol: Record<string, ScheduleOverrides>;
}

const DEFAULT_PERSISTED: PersistedState = {
  theme: 'dark',
  learnMode: false,
  activeSymbol: 'RELIANCE.NS',
  customTickers: [],
  removedSeedSymbols: [],
  assumptionsBySymbol: {},
  waccBySymbol: {},
  overridesBySymbol: {},
};

export function loadPersistedState(): PersistedState {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem('aether_dcf_terminal_v1');
    if (!raw) return { ...DEFAULT_PERSISTED };
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      learnMode: Boolean(parsed.learnMode),
      activeSymbol: parsed.activeSymbol || DEFAULT_PERSISTED.activeSymbol,
      customTickers: Array.isArray(parsed.customTickers) ? parsed.customTickers : [],
      removedSeedSymbols: Array.isArray(parsed.removedSeedSymbols)
        ? parsed.removedSeedSymbols
        : [],
      assumptionsBySymbol: parsed.assumptionsBySymbol || {},
      waccBySymbol: parsed.waccBySymbol || {},
      overridesBySymbol: parsed.overridesBySymbol || {},
    };
  } catch {
    return { ...DEFAULT_PERSISTED };
  }
}

export function savePersistedState(state: PersistedState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function clearPersistedState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem('aether_dcf_terminal_v1');
  } catch {
    // Ignore
  }
}
