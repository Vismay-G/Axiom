import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Info,
  Menu,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  RotateCcw,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import { flushSync } from 'react-dom';
import type { CalendarSubTab } from './calendar/types';
import { CopilotDrawer } from './components/CopilotDrawer';
import { CryptoWorkspace } from './components/CryptoWorkspace';
import { FormulaPreviewModal } from './components/FormulaPreviewModal';
import type { GlobalLiveMatch, GlobalSavedAsset } from './components/GlobalSearchModal';
import { APP_VERSION_LABEL } from './components/LeftIconRail';
import { MutualFundWorkspace } from './components/MutualFundWorkspace';
import { PriceHistoryModal } from './components/PriceHistoryModal';
import {
  NotesWorkspace,
  type AvailableInstrumentOption,
} from './components/research/NotesWorkspace';
import {
  SmartScreenerModal,
  SmartWatchlistBuilderModal,
  WatchlistContextMenu,
  WatchlistEditorModal,
} from './components/research/WatchlistModals';
import { SearchModal } from './components/SearchModal';
import { SettingsResetModal } from './components/SettingsResetModal';
import { AssetInspector } from './components/shell/AssetInspector';
import {
  COMMAND_ICONS,
  GlobalCommandPalette,
  type CommandPaletteAction,
} from './components/shell/GlobalCommandPalette';
import { PrimaryNavRail } from './components/shell/PrimaryNavRail';
import { ResizableSplitter } from './components/shell/ResizableSplitter';
import {
  SecondarySidebar,
  type LiveQuoteSnapshot,
  type SettingsSectionId,
} from './components/shell/SecondarySidebar';
import { SettingsWorkspace } from './components/shell/SettingsWorkspace';
import { AlertCenterDrawer } from './components/ticker/AlertCenterDrawer';
import { GlobalTickerStrip } from './components/ticker/GlobalTickerStrip';
import {
  loadTickerPrefs,
  saveTickerPrefs,
  TickerWorkspace,
} from './components/ticker/TickerWorkspace';
import { LearnContext } from './context/LearnContext';
import { SEED_CRYPTO_TOKENS } from './data/seedCrypto';
import { SEED_MUTUAL_FUNDS } from './data/seedMutualFunds';
import { SEED_GLOBAL_TICKERS, SEED_INDIAN_TICKERS } from './data/seedTickers';
import {
  defaultCryptoAssumptions,
  evaluateCryptoScenario,
  formatTokenPrice,
  formatUsdCompact,
  presetCryptoAssumptions,
} from './engine/crypto';
import { buildOverrideKey } from './engine/dcf';
import { defaultSipAssumptions, evaluateSipProjection } from './engine/mutualFund';
import { solveReverseDcf } from './engine/reverseDcf';
import { createInitialScenarioState, evaluateScenarios } from './engine/scenarios';
import {
  computeAdvancedSensitivityMatrix,
  createDefaultSensitivityConfig,
  sanitizeSensitivityConfig,
} from './engine/sensitivity';
import { computeTornadoAnalysis, getDefaultTornadoShocks } from './engine/tornado';
import { evaluateTicker } from './engine/valuation';
import { useBackClose } from './hooks/useBackClose';
import {
  loadAlertHistory,
  loadAlertRules,
  saveAlertHistory,
  saveAlertRules,
} from './intelligence/alertEngine';
import { cachedFetchJson } from './intelligence/requestManager';
import type {
  AlertEvent,
  AlertRule,
  MarketFilterId,
  MarketIntelPayload,
  TickerStripConfig,
  TickerSubTab,
} from './intelligence/types';
import { ticker as portfolioTicker } from './portfolio/model';
import { read as readRealPortfolioBooks } from './portfolio/storage';
import { books as readVirtualPortfolioBooks } from './portfolio/virtualStorage';
import {
  checkBackendHealth,
  exportCryptoXlsx,
  exportMutualFundXlsx,
  exportWorkbookXlsx,
  fetchLiveCrypto,
  fetchLiveTicker,
  fetchMutualFundDetail,
} from './services/api';
import {
  buildCryptoShareUrl,
  buildFundShareUrl,
  buildShareUrl,
  parseShareUrl,
} from './services/shareUrl';
import {
  clearPersistedState,
  loadCryptoWorkspace,
  loadEquityWorkspace,
  loadGlobalPrefs,
  loadMutualFundWorkspace,
  saveCryptoWorkspace,
  saveEquityWorkspace,
  saveGlobalPrefs,
  saveMutualFundWorkspace,
  WATCHLIST_GLOBAL_KEY,
  WATCHLIST_IN_KEY,
  type CryptoWorkspaceState,
  type EquityWorkspaceState,
  type MutualFundWorkspaceState,
} from './services/storage';
import { adaptCryptoToSnapshot } from './snapshot/adapters/cryptoAdapter';
import { adaptEquityToSnapshot } from './snapshot/adapters/equityAdapter';
import { adaptFundToSnapshot } from './snapshot/adapters/fundAdapter';
import { SnapshotPage } from './snapshot/components/SnapshotPage';
import { TerminalEquityView } from './terminal/TerminalEquityView';
import type {
  AdvancedSensitivityConfig,
  AnalysisSubTab,
  AppTab,
  AssetScenarioState,
  AssetWorkspace,
  CryptoAssumptions,
  CryptoProfile,
  DcfAssumptions,
  ExperienceMode,
  MutualFundProfile,
  OverrideField,
  PeerMultiple,
  ScheduleOverrides,
  SipAssumptions,
  TerminalTab,
  ThemeMode,
  TickerProfile,
  TornadoShockMap,
  WaccInputs,
} from './types/valuation';
import {
  INSPECTOR_DEFAULT,
  INSPECTOR_MAX,
  INSPECTOR_MIN,
  SECONDARY_SIDEBAR_DEFAULT,
  SECONDARY_SIDEBAR_MAX,
  SECONDARY_SIDEBAR_MIN,
} from './workspace/layout';
import { BUILT_IN_NOTE_TEMPLATES } from './workspace/notes';
import { researchProfilesToCalendarEvents } from './workspace/research';
import { evaluateSmartWatchlist } from './workspace/smartWatchlists';
import { isFinancialInstitution } from './engine/residualIncome';
import { formatShortcut } from './workspace/platform';
import { useWorkspaceStore } from './workspace/store';
import { downloadTextFile } from './workspace/tableUtils';
import type {
  CustomWatchlist,
  SavedValuationModel,
  SmartEvaluatedCandidate,
  SmartEvaluationSummary,
  SmartWatchlist,
  WatchlistInstrumentRef,
} from './workspace/types';
import {
  exportWatchlistJson,
  getWatchlistNavigationContext,
  parseWatchlistImport,
} from './workspace/watchlists';

const Portfolio = lazy(() => import('./portfolio/Portfolio'));
const CalendarWorkspace = lazy(() => import('./components/calendar/CalendarWorkspace'));

type UndoToastState =
  | { kind: 'indian_stocks' | 'global_stocks'; ticker: TickerProfile; wasActive: boolean }
  | { kind: 'mutual_funds'; fund: MutualFundProfile; wasActive: boolean }
  | { kind: 'crypto'; token: CryptoProfile; wasActive: boolean };

const ASSET_WORKSPACES: ReadonlyArray<{
  id: AssetWorkspace;
  label: string;
  mobileLabel: string;
}> = [
  { id: 'indian_stocks', label: 'Indian Stocks', mobileLabel: 'India' },
  { id: 'global_stocks', label: 'Foreign Stocks', mobileLabel: 'Global' },
  { id: 'mutual_funds', label: 'Mutual Funds', mobileLabel: 'Funds' },
  { id: 'crypto', label: 'Crypto', mobileLabel: 'Crypto' },
];

function deriveEquityList(
  seeds: TickerProfile[],
  customTickers: TickerProfile[],
  removedSeedSymbols: string[],
): TickerProfile[] {
  const removedSet = new Set(removedSeedSymbols.map((s) => s.toUpperCase()));
  const map = new Map<string, TickerProfile>();
  seeds.forEach((t) => {
    if (!removedSet.has(t.symbol.toUpperCase())) {
      map.set(t.symbol.toUpperCase(), t);
    }
  });
  customTickers.forEach((t) => map.set(t.symbol.toUpperCase(), t));
  const list = Array.from(map.values());
  return list.length > 0 ? list : [seeds[0]];
}

function isIndianSymbol(symbol: string): boolean {
  const upper = symbol.toUpperCase();
  return upper.endsWith('.NS') || upper.endsWith('.BO');
}

function syncThemeColorMeta(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', mode === 'dark' ? '#121315' : '#F7F7F7');
  }
}

export function App() {
  useEffect(() => {
    void import('./portfolio/catchup').then((m) => m.catchUp()).catch(() => undefined);
  }, []);

  const initialPrefs = useMemo(() => loadGlobalPrefs(), []);
  const initialShared = useMemo(() => parseShareUrl(window.location.search), []);

  const initialInState = useMemo(
    () => loadEquityWorkspace(WATCHLIST_IN_KEY, SEED_INDIAN_TICKERS[0].symbol),
    [],
  );
  const initialGlobalState = useMemo(
    () => loadEquityWorkspace(WATCHLIST_GLOBAL_KEY, SEED_GLOBAL_TICKERS[0].symbol),
    [],
  );
  const initialMfState = useMemo(
    () => loadMutualFundWorkspace(SEED_MUTUAL_FUNDS[0].id),
    [],
  );
  const initialCryptoState = useMemo(
    () => loadCryptoWorkspace(SEED_CRYPTO_TOKENS[0].symbol),
    [],
  );

  // Build migration seed from actual legacy watchlists
  const migrationSeed = useMemo(() => {
    const now = new Date().toISOString();
    return {
      inItems: deriveEquityList(
        SEED_INDIAN_TICKERS,
        initialInState.customTickers,
        initialInState.removedSeedSymbols,
      ).map((t) => ({
        id: t.symbol,
        symbol: t.symbol,
        name: t.name,
        assetClass: 'indian_stocks' as const,
        exchange: t.exchange,
        addedAt: now,
      })),
      globalItems: deriveEquityList(
        SEED_GLOBAL_TICKERS,
        initialGlobalState.customTickers,
        initialGlobalState.removedSeedSymbols,
      ).map((t) => ({
        id: t.symbol,
        symbol: t.symbol,
        name: t.name,
        assetClass: 'global_stocks' as const,
        exchange: t.exchange,
        addedAt: now,
      })),
      mfItems: SEED_MUTUAL_FUNDS.map((f) => ({
        id: f.id,
        symbol: f.symbol,
        name: f.name,
        assetClass: 'mutual_funds' as const,
        exchange: 'AMFI',
        addedAt: now,
      })),
      cryptoItems: SEED_CRYPTO_TOKENS.map((c) => ({
        id: c.symbol,
        symbol: c.symbol,
        name: c.name,
        assetClass: 'crypto' as const,
        exchange: 'CRYPTO',
        addedAt: now,
      })),
    };
  }, [initialGlobalState, initialInState]);

  const wsStore = useWorkspaceStore(migrationSeed);

  const [theme, setTheme] = useState<ThemeMode>(initialPrefs.theme);
  const [experienceMode, setExperienceMode] = useState<ExperienceMode>(
    () => initialShared?.experience ?? initialPrefs.experienceMode,
  );
  const [snapshotHasSelection, setSnapshotHasSelection] = useState<boolean>(
    () => Boolean(initialShared) || initialPrefs.snapshotHasSelection,
  );
  const [assumptionsCollapsed, setAssumptionsCollapsed] = useState<boolean>(
    initialPrefs.assumptionsCollapsed,
  );
  const [watchlistPinned, setWatchlistPinned] = useState<boolean>(
    initialPrefs.watchlistPinned,
  );
  const [terminalEquityTab, setTerminalEquityTab] = useState<TerminalTab>('overview');
  const [ephemeralTicker, setEphemeralTicker] = useState<TickerProfile | null>(null);
  const [ephemeralFund, setEphemeralFund] = useState<MutualFundProfile | null>(null);
  const [ephemeralToken, setEphemeralToken] = useState<CryptoProfile | null>(null);

  // Mobile/Tablet drawers kept strictly separate from desktop panel prefs
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileSidebarDrawerOpen, setMobileSidebarDrawerOpen] = useState(false);
  const [mobileInspectorDrawerOpen, setMobileInspectorDrawerOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [inspectorOpenSections, setInspectorOpenSections] = useState<Record<string, boolean>>({
    details: true,
    stats: true,
    valuation: true,
    research: true,
    portfolio: false,
  });
  const [isXlViewport, setIsXlViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1280px)').matches
      : true,
  );
  const mobileMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(min-width: 1280px)');
    const onChange = (e: MediaQueryListEvent) => setIsXlViewport(e.matches);
    setIsXlViewport(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!mobileMoreOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (mobileMoreRef.current && !mobileMoreRef.current.contains(e.target as Node)) {
        setMobileMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMoreOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMoreOpen]);

  useEffect(() => {
    if (!mobileSidebarDrawerOpen && !mobileInspectorDrawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        if (document.querySelector('[role="dialog"]:not([aria-label="Watchlists and workspace sidebar"]):not([aria-label="Asset inspector"])')) {
          return;
        }
        if (mobileInspectorDrawerOpen) setMobileInspectorDrawerOpen(false);
        else if (mobileSidebarDrawerOpen) setMobileSidebarDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileInspectorDrawerOpen, mobileSidebarDrawerOpen]);

  const [refreshingSnapshot, setRefreshingSnapshot] = useState(false);
  const refreshedEquityRef = useRef<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<AppTab>('dcf');
  const [visitedPortfolio, setVisitedPortfolio] = useState(false);
  const [returnToTicker, setReturnToTicker] = useState(false);
  const [isReplayActive, setIsReplayActive] = useState(false);

  // Contextual sub-navigation states synced with Secondary Sidebar
  const [tickerSubTab, setTickerSubTab] = useState<TickerSubTab>('overview');
  const [tickerMarket, setTickerMarket] = useState<MarketFilterId>('all');
  const [calendarSubTab, setCalendarSubTab] = useState<CalendarSubTab>('overview');
  const [activeSettingsSection, setActiveSettingsSection] = useState<SettingsSectionId>('general');
  const [activeNoteFilter, setActiveNoteFilter] = useState<{ kind: string; value?: string }>({ kind: 'all' });
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);

  // Alerts state (reuses existing alertEngine)
  const [alertRules, setAlertRules] = useState<AlertRule[]>(() => loadAlertRules());
  const [alertHistory, setAlertHistory] = useState<AlertEvent[]>(() => loadAlertHistory());
  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);
  const [alertPrefill, setAlertPrefill] = useState<{ symbol: string; price?: number } | null>(null);

  // Watchlist & Smart list modal states
  const [wlModalOpen, setWlModalOpen] = useState(false);
  const [editingWl, setEditingWl] = useState<CustomWatchlist | null>(null);
  const [smartBuilderOpen, setSmartBuilderOpen] = useState(false);
  const [activeScreenerSwl, setActiveScreenerSwl] = useState<SmartWatchlist | null>(null);
  const [wlContextMenu, setWlContextMenu] = useState<{
    item: WatchlistInstrumentRef;
    watchlistId: string | null;
    rect: DOMRect;
  } | null>(null);
  const wlImportInputRef = useRef<HTMLInputElement>(null);

  // Portfolio books summary for Secondary Sidebar & Exposure
  const [portfolioBooks, setPortfolioBooks] = useState<{
    real: Array<{ id: string; name: string }>;
    virtual: Array<{ id: string; name: string; demo?: boolean }>;
  }>({ real: [], virtual: [] });

  useEffect(() => {
    void readRealPortfolioBooks()
      .then((s) =>
        setPortfolioBooks((prev) => ({
          ...prev,
          real: (s.books || []).map((b) => ({ id: b.id, name: b.name })),
        })),
      )
      .catch(() => {});
    void readVirtualPortfolioBooks()
      .then((vb) =>
        setPortfolioBooks((prev) => ({
          ...prev,
          virtual: (vb || []).map((b) => ({ id: b.id, name: b.name, demo: b.id.includes('demo') })),
        })),
      )
      .catch(() => {});
  }, [activeTab]);

  // Ticker strip & market footer data
  const [stripConfig, setStripConfig] = useState<TickerStripConfig>(() => loadTickerPrefs().strip);
  const [stripIntel, setStripIntel] = useState<MarketIntelPayload | null>(null);

  useEffect(() => {
    if (activeTab === 'portfolio') setVisitedPortfolio(true);
    if (activeTab === 'news') setReturnToTicker(false);
  }, [activeTab]);

  // Load overview market intel once gently (powers Market Status Footer + strip if enabled)
  useEffect(() => {
    if (isReplayActive || stripIntel) return;
    void cachedFetchJson<MarketIntelPayload>(
      'intel:overview:',
      '/api/market-intel?mode=overview',
      { provider: 'market-intel', ttlMs: 180_000 },
    )
      .then((res) => setStripIntel(res.data))
      .catch(() => {});
  }, [isReplayActive, stripIntel]);

  const [activeWorkspace, setActiveWorkspace] = useState<AssetWorkspace>(() => {
    if (initialShared?.workspace) return initialShared.workspace;
    if (initialShared?.symbol) {
      return isIndianSymbol(initialShared.symbol) ? 'indian_stocks' : 'global_stocks';
    }
    return initialPrefs.activeWorkspace;
  });

  // 1. Isolated Indian Stocks State
  const [inState, setInState] = useState<EquityWorkspaceState>(() => {
    if (initialShared?.symbol && isIndianSymbol(initialShared.symbol)) {
      const targetSym = initialShared.symbol.toUpperCase();
      const seed =
        SEED_INDIAN_TICKERS.find((t) => t.symbol.toUpperCase() === targetSym) ||
        SEED_INDIAN_TICKERS[0];
      return {
        ...initialInState,
        activeSymbol: targetSym,
        assumptionsBySymbol: initialShared.assumptionsPatch
          ? {
              ...initialInState.assumptionsBySymbol,
              [targetSym]: {
                ...seed.defaultAssumptions,
                ...(initialInState.assumptionsBySymbol[targetSym] || {}),
                ...initialShared.assumptionsPatch,
              },
            }
          : initialInState.assumptionsBySymbol,
        waccBySymbol: initialShared.waccPatch
          ? {
              ...initialInState.waccBySymbol,
              [targetSym]: {
                ...seed.defaultWacc,
                ...(initialInState.waccBySymbol[targetSym] || {}),
                ...initialShared.waccPatch,
              },
            }
          : initialInState.waccBySymbol,
      };
    }
    return initialInState;
  });

  // 2. Isolated Global Stocks State
  const [globalState, setGlobalState] = useState<EquityWorkspaceState>(() => {
    if (initialShared?.symbol && !isIndianSymbol(initialShared.symbol)) {
      const targetSym = initialShared.symbol.toUpperCase();
      const seed =
        SEED_GLOBAL_TICKERS.find((t) => t.symbol.toUpperCase() === targetSym) ||
        SEED_GLOBAL_TICKERS[0];
      return {
        ...initialGlobalState,
        activeSymbol: targetSym,
        assumptionsBySymbol: initialShared.assumptionsPatch
          ? {
              ...initialGlobalState.assumptionsBySymbol,
              [targetSym]: {
                ...seed.defaultAssumptions,
                ...(initialGlobalState.assumptionsBySymbol[targetSym] || {}),
                ...initialShared.assumptionsPatch,
              },
            }
          : initialGlobalState.assumptionsBySymbol,
        waccBySymbol: initialShared.waccPatch
          ? {
              ...initialGlobalState.waccBySymbol,
              [targetSym]: {
                ...seed.defaultWacc,
                ...(initialGlobalState.waccBySymbol[targetSym] || {}),
                ...initialShared.waccPatch,
              },
            }
          : initialGlobalState.waccBySymbol,
      };
    }
    return initialGlobalState;
  });

  // 3. Isolated Mutual Funds State
  const [mfState, setMfState] = useState<MutualFundWorkspaceState>(() => {
    if (initialShared?.workspace === 'mutual_funds' && initialShared.fundId) {
      const targetId = initialShared.fundId;
      const seed =
        SEED_MUTUAL_FUNDS.find(
          (f) => f.id.toUpperCase() === targetId.toUpperCase(),
        ) || SEED_MUTUAL_FUNDS[0];
      return {
        ...initialMfState,
        activeId: targetId,
        sipById: initialShared.sipPatch
          ? {
              ...initialMfState.sipById,
              [targetId]: {
                ...defaultSipAssumptions(seed),
                ...(initialMfState.sipById[targetId] || {}),
                ...initialShared.sipPatch,
              },
            }
          : initialMfState.sipById,
      };
    }
    return initialMfState;
  });

  // 4. Isolated Crypto State
  const [cryptoState, setCryptoState] = useState<CryptoWorkspaceState>(() => {
    if (initialShared?.workspace === 'crypto' && initialShared.cryptoSymbol) {
      const targetSym = initialShared.cryptoSymbol.toUpperCase();
      const seed =
        SEED_CRYPTO_TOKENS.find((t) => t.symbol.toUpperCase() === targetSym) ||
        SEED_CRYPTO_TOKENS[0];
      const baseAssump = initialShared.cryptoPatch?.scenario
        ? presetCryptoAssumptions(seed, initialShared.cryptoPatch.scenario)
        : defaultCryptoAssumptions(seed);
      return {
        ...initialCryptoState,
        activeSymbol: targetSym,
        assumptionsBySymbol: initialShared.cryptoPatch
          ? {
              ...initialCryptoState.assumptionsBySymbol,
              [targetSym]: {
                ...baseAssump,
                ...(initialCryptoState.assumptionsBySymbol[targetSym] || {}),
                ...initialShared.cryptoPatch,
              },
            }
          : initialCryptoState.assumptionsBySymbol,
      };
    }
    return initialCryptoState;
  });

  // Modal & UI state
  const [searchOpen, setSearchOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [formulaModalOpen, setFormulaModalOpen] = useState(false);
  const [chartModalTicker, setChartModalTicker] = useState<TickerProfile | null>(null);
  const [analysisSubTab, setAnalysisSubTab] = useState<AnalysisSubTab>('reverse_dcf');

  useBackClose(globalSearchOpen, () => setGlobalSearchOpen(false));
  useBackClose(searchOpen, () => setSearchOpen(false));
  useBackClose(formulaModalOpen, () => setFormulaModalOpen(false));
  useBackClose(settingsOpen, () => setSettingsOpen(false));
  useBackClose(chartModalTicker !== null, () => setChartModalTicker(null));

  const [shareCopied, setShareCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isWakingEngine, setIsWakingEngine] = useState(false);
  const [rippleYearIndex, setRippleYearIndex] = useState<number | null>(null);
  const rippleTimerRef = useRef<number | null>(null);
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  // Sync theme & prefs
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    syncThemeColorMeta(theme);
  }, [theme]);

  useEffect(() => {
    saveGlobalPrefs({
      theme,
      activeWorkspace,
      experienceMode,
      snapshotHasSelection,
      sidebarExpanded: wsStore.prefs.desktop.secondarySidebarVisible,
      assumptionsCollapsed,
      watchlistPinned,
    });
  }, [
    theme,
    activeWorkspace,
    experienceMode,
    snapshotHasSelection,
    wsStore.prefs.desktop.secondarySidebarVisible,
    assumptionsCollapsed,
    watchlistPinned,
  ]);

  useEffect(() => {
    saveEquityWorkspace(WATCHLIST_IN_KEY, inState);
  }, [inState]);
  useEffect(() => {
    saveEquityWorkspace(WATCHLIST_GLOBAL_KEY, globalState);
  }, [globalState]);
  useEffect(() => {
    saveMutualFundWorkspace(mfState);
  }, [mfState]);
  useEffect(() => {
    saveCryptoWorkspace(cryptoState);
  }, [cryptoState]);
  useEffect(() => {
    saveAlertRules(alertRules);
  }, [alertRules]);
  useEffect(() => {
    saveAlertHistory(alertHistory);
  }, [alertHistory]);

  // Derived equity context
  const isGlobalEquity = activeWorkspace === 'global_stocks';
  const currentEqState = isGlobalEquity ? globalState : inState;
  const setCurrentEqState = isGlobalEquity ? setGlobalState : setInState;
  const currentEqSeeds = isGlobalEquity ? SEED_GLOBAL_TICKERS : SEED_INDIAN_TICKERS;

  const inTickers = useMemo(
    () => deriveEquityList(SEED_INDIAN_TICKERS, inState.customTickers, inState.removedSeedSymbols),
    [inState.customTickers, inState.removedSeedSymbols],
  );
  const globalTickers = useMemo(
    () =>
      deriveEquityList(
        SEED_GLOBAL_TICKERS,
        globalState.customTickers,
        globalState.removedSeedSymbols,
      ),
    [globalState.customTickers, globalState.removedSeedSymbols],
  );
  const allTickers = isGlobalEquity ? globalTickers : inTickers;

  const activeTicker = useMemo(
    () =>
      allTickers.find(
        (t) => t.symbol.toUpperCase() === currentEqState.activeSymbol.toUpperCase(),
      ) ||
      (ephemeralTicker &&
      ephemeralTicker.symbol.toUpperCase() === currentEqState.activeSymbol.toUpperCase()
        ? ephemeralTicker
        : undefined) ||
      allTickers[0] ||
      currentEqSeeds[0],
    [allTickers, currentEqState.activeSymbol, currentEqSeeds, ephemeralTicker],
  );

  const activeAssumptions = useMemo<DcfAssumptions>(
    () => ({
      ...activeTicker.defaultAssumptions,
      ...(currentEqState.assumptionsBySymbol[activeTicker.symbol] || {}),
    }),
    [activeTicker, currentEqState.assumptionsBySymbol],
  );
  const activeWacc = useMemo<WaccInputs>(
    () => ({
      ...activeTicker.defaultWacc,
      ...(currentEqState.waccBySymbol[activeTicker.symbol] || {}),
    }),
    [activeTicker, currentEqState.waccBySymbol],
  );
  const activeOverrides = useMemo(
    () => currentEqState.overridesBySymbol[activeTicker.symbol] || {},
    [activeTicker.symbol, currentEqState.overridesBySymbol],
  );
  const valuation = useMemo(
    () => evaluateTicker(activeTicker, activeAssumptions, activeWacc, activeOverrides),
    [activeTicker, activeAssumptions, activeWacc, activeOverrides],
  );

  const activeScenarioState = useMemo<AssetScenarioState>(() => {
    const saved = currentEqState.scenariosBySymbol?.[activeTicker.symbol];
    if (saved) return saved;
    return createInitialScenarioState(activeAssumptions, activeWacc, valuation.methodology);
  }, [currentEqState.scenariosBySymbol, activeTicker.symbol, activeAssumptions, activeWacc, valuation.methodology]);

  const activeSensitivityConfig = useMemo<AdvancedSensitivityConfig>(() => {
    const saved = currentEqState.sensitivityConfigBySymbol?.[activeTicker.symbol];
    const baseCfg =
      saved ?? createDefaultSensitivityConfig(valuation.methodology, activeAssumptions.terminalMethod);
    return sanitizeSensitivityConfig(baseCfg, valuation.methodology, activeAssumptions.terminalMethod);
  }, [currentEqState.sensitivityConfigBySymbol, activeTicker.symbol, valuation.methodology, activeAssumptions.terminalMethod]);

  const activeTornadoShocks = useMemo<TornadoShockMap>(() => {
    const saved = currentEqState.tornadoShocksBySymbol?.[activeTicker.symbol];
    return saved ?? getDefaultTornadoShocks(valuation.methodology, activeAssumptions.terminalMethod);
  }, [currentEqState.tornadoShocksBySymbol, activeTicker.symbol, valuation.methodology, activeAssumptions.terminalMethod]);

  const mfList = useMemo(() => {
    const removedSet = new Set(mfState.removedSeedIds.map((s) => s.toUpperCase()));
    const map = new Map<string, MutualFundProfile>();
    SEED_MUTUAL_FUNDS.forEach((f) => {
      if (!removedSet.has(f.id.toUpperCase())) map.set(f.id.toUpperCase(), f);
    });
    mfState.customFunds.forEach((f) => map.set(f.id.toUpperCase(), f));
    const list = Array.from(map.values());
    return list.length > 0 ? list : [SEED_MUTUAL_FUNDS[0]];
  }, [mfState.customFunds, mfState.removedSeedIds]);

  const cryptoList = useMemo(() => {
    const removedSet = new Set(cryptoState.removedSeedSymbols.map((s) => s.toUpperCase()));
    const map = new Map<string, CryptoProfile>();
    SEED_CRYPTO_TOKENS.forEach((t) => {
      if (!removedSet.has(t.symbol.toUpperCase())) map.set(t.symbol.toUpperCase(), t);
    });
    cryptoState.customTokens.forEach((t) => map.set(t.symbol.toUpperCase(), t));
    const list = Array.from(map.values());
    return list.length > 0 ? list : [SEED_CRYPTO_TOKENS[0]];
  }, [cryptoState.customTokens, cryptoState.removedSeedSymbols]);

  const inTickersRef = useRef(inTickers);
  const globalTickersRef = useRef(globalTickers);
  const mfListRef = useRef(mfList);
  const cryptoListRef = useRef(cryptoList);
  useEffect(() => { inTickersRef.current = inTickers; }, [inTickers]);
  useEffect(() => { globalTickersRef.current = globalTickers; }, [globalTickers]);
  useEffect(() => { mfListRef.current = mfList; }, [mfList]);
  useEffect(() => { cryptoListRef.current = cryptoList; }, [cryptoList]);

  const activeFund = useMemo(
    () =>
      mfList.find((f) => f.id.toUpperCase() === mfState.activeId.toUpperCase()) ||
      (ephemeralFund && ephemeralFund.id.toUpperCase() === mfState.activeId.toUpperCase()
        ? ephemeralFund
        : undefined) ||
      mfList[0],
    [mfList, mfState.activeId, ephemeralFund],
  );
  const activeCrypto = useMemo(
    () =>
      cryptoList.find((t) => t.symbol.toUpperCase() === cryptoState.activeSymbol.toUpperCase()) ||
      (ephemeralToken && ephemeralToken.symbol.toUpperCase() === cryptoState.activeSymbol.toUpperCase()
        ? ephemeralToken
        : undefined) ||
      cryptoList[0],
    [cryptoList, cryptoState.activeSymbol, ephemeralToken],
  );

  const activeFundSip = useMemo<SipAssumptions>(
    () => ({ ...defaultSipAssumptions(activeFund), ...(mfState.sipById[activeFund.id] || {}) }),
    [activeFund, mfState.sipById],
  );
  const activeFundProjection = useMemo(
    () => evaluateSipProjection(activeFund, activeFundSip),
    [activeFund, activeFundSip],
  );
  const activeCryptoAssumptions = useMemo<CryptoAssumptions>(
    () => ({
      ...defaultCryptoAssumptions(activeCrypto),
      ...(cryptoState.assumptionsBySymbol[activeCrypto.symbol] || {}),
    }),
    [activeCrypto, cryptoState.assumptionsBySymbol],
  );
  const activeCryptoValuation = useMemo(
    () => evaluateCryptoScenario(activeCrypto, activeCryptoAssumptions),
    [activeCrypto, activeCryptoAssumptions],
  );

  const activeInstrumentId =
    activeWorkspace === 'mutual_funds'
      ? activeFund.id
      : activeWorkspace === 'crypto'
        ? activeCrypto.symbol
        : activeTicker.symbol;
  const activeInstrumentSymbol =
    activeWorkspace === 'mutual_funds'
      ? activeFund.symbol
      : activeWorkspace === 'crypto'
        ? activeCrypto.symbol
        : activeTicker.symbol;
  const activeInstrumentName =
    activeWorkspace === 'mutual_funds'
      ? activeFund.name
      : activeWorkspace === 'crypto'
        ? activeCrypto.name
        : activeTicker.name;

  // Record recently viewed instruments cleanly
  useEffect(() => {
    if (activeTab === 'dcf' && experienceMode === 'terminal') {
      wsStore.recordRecentInstrument(activeInstrumentId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeInstrumentId, activeTab, experienceMode]);

  // Global keyboard shortcuts (Ctrl+K, /, Escape to exit Focus Mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const anyOverlayOpen =
        globalSearchOpen ||
        searchOpen ||
        alertsDrawerOpen ||
        copilotOpen ||
        wlModalOpen ||
        smartBuilderOpen ||
        Boolean(activeScreenerSwl) ||
        formulaModalOpen ||
        settingsOpen ||
        aboutOpen ||
        Boolean(chartModalTicker) ||
        mobileNavOpen ||
        mobileSidebarDrawerOpen ||
        mobileInspectorDrawerOpen ||
        mobileMoreOpen ||
        Boolean(wlContextMenu);

      if (e.key === 'Escape') {
        if (aboutOpen) {
          setAboutOpen(false);
          return;
        }
        if (!e.defaultPrevented && focusMode && !anyOverlayOpen && !document.querySelector('[role="dialog"]')) {
          setFocusMode(false);
          return;
        }
      }
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.altKey && e.key.toLowerCase() === 'a')) {
        if (target?.isContentEditable) return;
        e.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
      } else if (e.key === '/' && !isTyping && !searchOpen && !globalSearchOpen) {
        e.preventDefault();
        setGlobalSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    aboutOpen,
    activeScreenerSwl,
    alertsDrawerOpen,
    chartModalTicker,
    copilotOpen,
    focusMode,
    formulaModalOpen,
    globalSearchOpen,
    mobileInspectorDrawerOpen,
    mobileMoreOpen,
    mobileNavOpen,
    mobileSidebarDrawerOpen,
    searchOpen,
    settingsOpen,
    smartBuilderOpen,
    wlContextMenu,
    wlModalOpen,
  ]);

  // Backend health ping once
  useEffect(() => {
    void checkBackendHealth();
  }, []);

  // Refresh active equity seed once per session
  useEffect(() => {
    if (activeWorkspace !== 'indian_stocks' && activeWorkspace !== 'global_stocks') return;
    if (!activeTicker.isSeed || activeTicker.provenance) return;
    const key = activeTicker.symbol.toUpperCase();
    if (refreshedEquityRef.current.has(key)) return;
    refreshedEquityRef.current.add(key);
    let cancelled = false;
    void fetchLiveTicker(activeTicker.symbol)
      .then(({ ticker: live, source }) => {
        if (cancelled || source !== 'live') return;
        const setter = isIndianSymbol(live.symbol) ? setInState : setGlobalState;
        setter((prev) => ({
          ...prev,
          customTickers: [
            { ...live, isSeed: true },
            ...prev.customTickers.filter((t) => t.symbol.toUpperCase() !== live.symbol.toUpperCase()),
          ],
        }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeWorkspace, activeTicker.symbol, activeTicker.isSeed, activeTicker.provenance]);

  // Updaters
  const updateAssumptions = useCallback(
    (patch: Partial<DcfAssumptions>) => {
      const sym = activeTicker.symbol;
      const def = activeTicker.defaultAssumptions;
      setCurrentEqState((prev) => ({
        ...prev,
        assumptionsBySymbol: {
          ...prev.assumptionsBySymbol,
          [sym]: { ...def, ...(prev.assumptionsBySymbol[sym] || {}), ...patch },
        },
      }));
    },
    [activeTicker, setCurrentEqState],
  );
  const updateWacc = useCallback(
    (patch: Partial<WaccInputs>) => {
      const sym = activeTicker.symbol;
      const def = activeTicker.defaultWacc;
      setCurrentEqState((prev) => ({
        ...prev,
        waccBySymbol: {
          ...prev.waccBySymbol,
          [sym]: { ...def, ...(prev.waccBySymbol[sym] || {}), ...patch },
        },
      }));
    },
    [activeTicker, setCurrentEqState],
  );
  const updateScenarioState = useCallback(
    (next: AssetScenarioState) => {
      const sym = activeTicker.symbol;
      setCurrentEqState((prev) => ({
        ...prev,
        scenariosBySymbol: { ...(prev.scenariosBySymbol || {}), [sym]: next },
      }));
    },
    [activeTicker.symbol, setCurrentEqState],
  );
  const updateSensitivityConfig = useCallback(
    (next: AdvancedSensitivityConfig) => {
      const sym = activeTicker.symbol;
      setCurrentEqState((prev) => ({
        ...prev,
        sensitivityConfigBySymbol: { ...(prev.sensitivityConfigBySymbol || {}), [sym]: next },
      }));
    },
    [activeTicker.symbol, setCurrentEqState],
  );
  const resetSensitivityConfig = useCallback(() => {
    const sym = activeTicker.symbol;
    setCurrentEqState((prev) => {
      const next = { ...(prev.sensitivityConfigBySymbol || {}) };
      delete next[sym];
      return { ...prev, sensitivityConfigBySymbol: next };
    });
  }, [activeTicker.symbol, setCurrentEqState]);
  const updateTornadoShocks = useCallback(
    (next: TornadoShockMap) => {
      const sym = activeTicker.symbol;
      setCurrentEqState((prev) => ({
        ...prev,
        tornadoShocksBySymbol: { ...(prev.tornadoShocksBySymbol || {}), [sym]: next },
      }));
    },
    [activeTicker.symbol, setCurrentEqState],
  );
  const resetTornadoShocks = useCallback(() => {
    const sym = activeTicker.symbol;
    setCurrentEqState((prev) => {
      const next = { ...(prev.tornadoShocksBySymbol || {}) };
      delete next[sym];
      return { ...prev, tornadoShocksBySymbol: next };
    });
  }, [activeTicker.symbol, setCurrentEqState]);

  const handleSetOverride = useCallback(
    (yearIndex: number, field: OverrideField, value: number) => {
      const sym = activeTicker.symbol;
      const key = buildOverrideKey(yearIndex, field);
      setCurrentEqState((prev) => ({
        ...prev,
        overridesBySymbol: {
          ...prev.overridesBySymbol,
          [sym]: { ...(prev.overridesBySymbol[sym] || {}), [key]: value },
        },
      }));
      setRippleYearIndex(yearIndex);
      if (rippleTimerRef.current) window.clearTimeout(rippleTimerRef.current);
      rippleTimerRef.current = window.setTimeout(() => setRippleYearIndex(null), 650);
    },
    [activeTicker.symbol, setCurrentEqState],
  );
  const handleReplaceOverrides = useCallback(
    (nextOverrides: ScheduleOverrides) => {
      const sym = activeTicker.symbol;
      setCurrentEqState((prev) => {
        const nextMap = { ...prev.overridesBySymbol };
        if (Object.keys(nextOverrides).length === 0) delete nextMap[sym];
        else nextMap[sym] = nextOverrides;
        return { ...prev, overridesBySymbol: nextMap };
      });
    },
    [activeTicker.symbol, setCurrentEqState],
  );
  const handleResetOverrides = useCallback(() => {
    const sym = activeTicker.symbol;
    setCurrentEqState((prev) => {
      const next = { ...prev.overridesBySymbol };
      delete next[sym];
      return { ...prev, overridesBySymbol: next };
    });
  }, [activeTicker.symbol, setCurrentEqState]);
  const handleResetTickerDefaults = useCallback(() => {
    const sym = activeTicker.symbol;
    setCurrentEqState((prev) => {
      const nextA = { ...prev.assumptionsBySymbol };
      const nextW = { ...prev.waccBySymbol };
      const nextO = { ...prev.overridesBySymbol };
      delete nextA[sym];
      delete nextW[sym];
      delete nextO[sym];
      return { ...prev, assumptionsBySymbol: nextA, waccBySymbol: nextW, overridesBySymbol: nextO };
    });
  }, [activeTicker.symbol, setCurrentEqState]);

  const scheduleUndoHide = useCallback(() => {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndoToast(null), 4000);
  }, []);

  const handleRemoveEquity = useCallback(
    (target: TickerProfile): boolean => {
      const kind = isGlobalEquity ? 'global_stocks' : 'indian_stocks';
      const ref = isGlobalEquity ? globalTickersRef : inTickersRef;
      const seeds = isGlobalEquity ? SEED_GLOBAL_TICKERS : SEED_INDIAN_TICKERS;
      const setter = isGlobalEquity ? setGlobalState : setInState;
      if (ref.current.length <= 1) return false;
      const symUpper = target.symbol.toUpperCase();
      const remaining = ref.current.filter((t) => t.symbol.toUpperCase() !== symUpper);
      if (remaining.length === 0) return false;
      ref.current = remaining;
      let wasActive = false;
      setter((prev) => {
        wasActive = prev.activeSymbol.toUpperCase() === symUpper;
        const isSeed = seeds.some((s) => s.symbol.toUpperCase() === symUpper);
        return {
          ...prev,
          activeSymbol: wasActive ? remaining[0].symbol : prev.activeSymbol,
          removedSeedSymbols: isSeed && !prev.removedSeedSymbols.includes(symUpper)
            ? [...prev.removedSeedSymbols, symUpper]
            : prev.removedSeedSymbols,
          customTickers: prev.customTickers.filter((t) => t.symbol.toUpperCase() !== symUpper),
        };
      });
      setUndoToast({ kind, ticker: target, wasActive });
      scheduleUndoHide();
      return true;
    },
    [isGlobalEquity, scheduleUndoHide],
  );

  const handleLookupLiveTicker = useCallback(async (symbol: string) => {
    const { ticker } = await fetchLiveTicker(symbol, { onColdStart: setIsWakingEngine });
    const symUpper = ticker.symbol.toUpperCase();
    const targetIsIn = isIndianSymbol(symUpper);
    setActiveWorkspace(targetIsIn ? 'indian_stocks' : 'global_stocks');
    const setter = targetIsIn ? setInState : setGlobalState;
    setter((prev) => ({
      ...prev,
      activeSymbol: ticker.symbol,
      removedSeedSymbols: prev.removedSeedSymbols.filter((s) => s.toUpperCase() !== symUpper),
      customTickers: [ticker, ...prev.customTickers.filter((t) => t.symbol.toUpperCase() !== symUpper)],
    }));
  }, []);

  const handleAddOrUpdateFund = useCallback((fund: MutualFundProfile) => {
    const key = fund.id.toUpperCase();
    setMfState((prev) => ({
      ...prev,
      removedSeedIds: prev.removedSeedIds.filter((id) => id.toUpperCase() !== key),
      customFunds: [fund, ...prev.customFunds.filter((f) => f.id.toUpperCase() !== key)],
    }));
  }, []);
  const handleRemoveFund = useCallback(
    (target: MutualFundProfile): boolean => {
      const current = mfListRef.current;
      if (current.length <= 1) return false;
      const key = target.id.toUpperCase();
      const remaining = current.filter((f) => f.id.toUpperCase() !== key);
      if (remaining.length === 0) return false;
      mfListRef.current = remaining;
      let wasActive = false;
      setMfState((prev) => {
        wasActive = prev.activeId.toUpperCase() === key;
        const isSeed = SEED_MUTUAL_FUNDS.some((s) => s.id.toUpperCase() === key);
        return {
          ...prev,
          activeId: wasActive ? remaining[0].id : prev.activeId,
          removedSeedIds: isSeed && !prev.removedSeedIds.includes(key)
            ? [...prev.removedSeedIds, key]
            : prev.removedSeedIds,
          customFunds: prev.customFunds.filter((f) => f.id.toUpperCase() !== key),
        };
      });
      setUndoToast({ kind: 'mutual_funds', fund: target, wasActive });
      scheduleUndoHide();
      return true;
    },
    [scheduleUndoHide],
  );
  const handleAddOrUpdateToken = useCallback((token: CryptoProfile) => {
    const key = token.symbol.toUpperCase();
    setCryptoState((prev) => ({
      ...prev,
      removedSeedSymbols: prev.removedSeedSymbols.filter((s) => s.toUpperCase() !== key),
      customTokens: [token, ...prev.customTokens.filter((t) => t.symbol.toUpperCase() !== key)],
    }));
  }, []);
  const handleRemoveToken = useCallback(
    (target: CryptoProfile): boolean => {
      const current = cryptoListRef.current;
      if (current.length <= 1) return false;
      const key = target.symbol.toUpperCase();
      const remaining = current.filter((t) => t.symbol.toUpperCase() !== key);
      if (remaining.length === 0) return false;
      cryptoListRef.current = remaining;
      let wasActive = false;
      setCryptoState((prev) => {
        wasActive = prev.activeSymbol.toUpperCase() === key;
        const isSeed = SEED_CRYPTO_TOKENS.some((s) => s.symbol.toUpperCase() === key);
        return {
          ...prev,
          activeSymbol: wasActive ? remaining[0].symbol : prev.activeSymbol,
          removedSeedSymbols: isSeed && !prev.removedSeedSymbols.includes(key)
            ? [...prev.removedSeedSymbols, key]
            : prev.removedSeedSymbols,
          customTokens: prev.customTokens.filter((t) => t.symbol.toUpperCase() !== key),
        };
      });
      setUndoToast({ kind: 'crypto', token: target, wasActive });
      scheduleUndoHide();
      return true;
    },
    [scheduleUndoHide],
  );

  const handleOpenInstrumentRef = useCallback(
    (item: WatchlistInstrumentRef, wlId?: string) => {
      if (wlId) wsStore.setActiveWatchlistId(wlId);
      setActiveTab('dcf');
      setSnapshotHasSelection(true);
      setActiveWorkspace(item.assetClass);
      if (item.assetClass === 'indian_stocks') {
        const exists = inTickersRef.current.some((t) => t.symbol.toUpperCase() === item.id.toUpperCase());
        if (exists) setInState((prev) => ({ ...prev, activeSymbol: item.id }));
        else void handleLookupLiveTicker(item.symbol).catch(() => {});
      } else if (item.assetClass === 'global_stocks') {
        const exists = globalTickersRef.current.some((t) => t.symbol.toUpperCase() === item.id.toUpperCase());
        if (exists) setGlobalState((prev) => ({ ...prev, activeSymbol: item.id }));
        else void handleLookupLiveTicker(item.symbol).catch(() => {});
      } else if (item.assetClass === 'mutual_funds') {
        const exists = mfListRef.current.some((f) => f.id.toUpperCase() === item.id.toUpperCase());
        if (exists) setMfState((prev) => ({ ...prev, activeId: item.id }));
        else
          void fetchMutualFundDetail(item.id)
            .then((d) => {
              handleAddOrUpdateFund(d);
              setMfState((prev) => ({ ...prev, activeId: d.id }));
            })
            .catch(() => {});
      } else {
        const exists = cryptoListRef.current.some((c) => c.symbol.toUpperCase() === item.id.toUpperCase());
        if (exists) setCryptoState((prev) => ({ ...prev, activeSymbol: item.id }));
        else
          void fetchLiveCrypto(item.symbol)
            .then((t) => {
              handleAddOrUpdateToken(t);
              setCryptoState((prev) => ({ ...prev, activeSymbol: t.symbol }));
            })
            .catch(() => {});
      }
      setMobileSidebarDrawerOpen(false);
    },
    [handleAddOrUpdateFund, handleAddOrUpdateToken, handleLookupLiveTicker, wsStore],
  );

  const handleNavigateFromNews = useCallback(
    (symbol: string) => {
      const upper = symbol.toUpperCase();
      setActiveTab('dcf');
      if (upper.endsWith('-USD')) {
        handleOpenInstrumentRef({ id: upper, symbol: upper, name: upper, assetClass: 'crypto', addedAt: '' });
      } else if (isIndianSymbol(upper)) {
        handleOpenInstrumentRef({ id: upper, symbol: upper, name: upper, assetClass: 'indian_stocks', addedAt: '' });
      } else {
        handleOpenInstrumentRef({ id: upper, symbol: upper, name: upper, assetClass: 'global_stocks', addedAt: '' });
      }
    },
    [handleOpenInstrumentRef],
  );

  const handleUndoRemove = useCallback(() => {
    if (!undoToast) return;
    if (undoToast.kind === 'indian_stocks' || undoToast.kind === 'global_stocks') {
      const { ticker, wasActive, kind } = undoToast;
      const symUpper = ticker.symbol.toUpperCase();
      const seeds = kind === 'indian_stocks' ? SEED_INDIAN_TICKERS : SEED_GLOBAL_TICKERS;
      const setter = kind === 'indian_stocks' ? setInState : setGlobalState;
      const isSeed = seeds.some((s) => s.symbol.toUpperCase() === symUpper);
      setEphemeralTicker(null);
      setter((prev) => ({
        ...prev,
        activeSymbol: wasActive ? ticker.symbol : prev.activeSymbol,
        removedSeedSymbols: isSeed ? prev.removedSeedSymbols.filter((s) => s.toUpperCase() !== symUpper) : prev.removedSeedSymbols,
        customTickers: isSeed ? prev.customTickers : [ticker, ...prev.customTickers.filter((t) => t.symbol.toUpperCase() !== symUpper)],
      }));
    } else if (undoToast.kind === 'mutual_funds') {
      const { fund, wasActive } = undoToast;
      const key = fund.id.toUpperCase();
      const isSeed = SEED_MUTUAL_FUNDS.some((s) => s.id.toUpperCase() === key);
      setEphemeralFund(null);
      setMfState((prev) => ({
        ...prev,
        activeId: wasActive ? fund.id : prev.activeId,
        removedSeedIds: isSeed ? prev.removedSeedIds.filter((s) => s.toUpperCase() !== key) : prev.removedSeedIds,
        customFunds: isSeed ? prev.customFunds : [fund, ...prev.customFunds.filter((f) => f.id.toUpperCase() !== key)],
      }));
    } else if (undoToast.kind === 'crypto') {
      const { token, wasActive } = undoToast;
      const key = token.symbol.toUpperCase();
      const isSeed = SEED_CRYPTO_TOKENS.some((s) => s.symbol.toUpperCase() === key);
      setEphemeralToken(null);
      setCryptoState((prev) => ({
        ...prev,
        activeSymbol: wasActive ? token.symbol : prev.activeSymbol,
        removedSeedSymbols: isSeed ? prev.removedSeedSymbols.filter((s) => s.toUpperCase() !== key) : prev.removedSeedSymbols,
        customTokens: isSeed ? prev.customTokens : [token, ...prev.customTokens.filter((t) => t.symbol.toUpperCase() !== key)],
      }));
    }
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoToast(null);
  }, [undoToast]);

  const handleToggleTheme = useCallback(
    (event?: MouseEvent<HTMLButtonElement>) => {
      const nextTheme: ThemeMode = theme === 'dark' ? 'light' : 'dark';
      const prefersReduced =
        typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const isMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };
      if (prefersReduced) {
        setTheme(nextTheme);
        return;
      }
      if (isMobile || typeof doc.startViewTransition !== 'function') {
        const root = document.documentElement;
        root.classList.add('theme-switching', 'theme-switching-fade');
        flushSync(() => setTheme(nextTheme));
        root.dataset.theme = nextTheme;
        syncThemeColorMeta(nextTheme);
        window.setTimeout(() => root.classList.remove('theme-switching', 'theme-switching-fade'), 160);
        return;
      }
      const rect = event?.currentTarget?.getBoundingClientRect();
      const x = event && event.clientX > 0 ? event.clientX : rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const y = event && event.clientY > 0 ? event.clientY : rect ? rect.top + rect.height / 2 : 24;
      const endRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      const transition = doc.startViewTransition(() => {
        flushSync(() => setTheme(nextTheme));
        document.documentElement.dataset.theme = nextTheme;
        syncThemeColorMeta(nextTheme);
      });
      void transition.ready
        .then(() => {
          document.documentElement.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`] },
            { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' },
          );
        })
        .catch(() => {});
    },
    [theme],
  );

  const handleShareModel = useCallback(async () => {
    let url: string;
    if (activeWorkspace === 'mutual_funds') {
      url = buildFundShareUrl(activeFund.id, activeFundSip, experienceMode);
    } else if (activeWorkspace === 'crypto') {
      url = buildCryptoShareUrl(activeCrypto.symbol, activeCryptoAssumptions, experienceMode);
    } else {
      url = buildShareUrl(
        activeTicker.symbol,
        activeAssumptions,
        valuation.effectiveDiscountRate,
        activeWacc,
        valuation.methodology === 'residual_income',
        experienceMode,
      );
    }
    window.history.replaceState({}, '', url);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore
    }
    setShareCopied(true);
    window.setTimeout(() => setShareCopied(false), 1800);
  }, [activeWorkspace, activeFund.id, activeFundSip, activeCrypto.symbol, activeCryptoAssumptions, activeTicker.symbol, activeAssumptions, valuation.effectiveDiscountRate, valuation.methodology, activeWacc, experienceMode]);

  const handleExportXlsx = useCallback(async () => {
    setIsExporting(true);
    try {
      if (activeWorkspace === 'mutual_funds') {
        await exportMutualFundXlsx(
          { fund: activeFund, sip: activeFundSip, projection: activeFundProjection },
          { onColdStart: setIsWakingEngine },
        );
        return;
      }
      if (activeWorkspace === 'crypto') {
        await exportCryptoXlsx(
          { token: activeCrypto, assumptions: activeCryptoAssumptions, valuation: activeCryptoValuation },
          { onColdStart: setIsWakingEngine },
        );
        return;
      }
      const reverseDcf = solveReverseDcf(activeTicker, activeAssumptions, activeWacc, activeOverrides);
      const scenarios = evaluateScenarios(activeTicker, activeAssumptions, activeWacc, activeOverrides, activeScenarioState);
      const sensitivity = computeAdvancedSensitivityMatrix(activeTicker, activeAssumptions, activeWacc, activeOverrides, activeSensitivityConfig);
      const tornado = computeTornadoAnalysis(activeTicker, activeAssumptions, activeWacc, activeOverrides, activeTornadoShocks);
      const { downloaded } = await exportWorkbookXlsx(
        { ticker: activeTicker, assumptions: activeAssumptions, waccInputs: activeWacc, overrides: activeOverrides, valuation, reverseDcf, scenarios, sensitivity, tornado },
        { onColdStart: setIsWakingEngine },
      );
      if (!downloaded) setFormulaModalOpen(true);
    } finally {
      setIsExporting(false);
    }
  }, [activeWorkspace, activeFund, activeFundSip, activeFundProjection, activeCrypto, activeCryptoAssumptions, activeCryptoValuation, activeTicker, activeAssumptions, activeWacc, activeOverrides, valuation, activeScenarioState, activeSensitivityConfig, activeTornadoShocks]);

  const handleResetAll = useCallback(() => {
    clearPersistedState();
    void wsStore.clearAllWorkspaceData();
    setTheme('light');
    setExperienceMode('snapshot');
    setSnapshotHasSelection(false);
    setAssumptionsCollapsed(false);
    setWatchlistPinned(false);
    setTerminalEquityTab('overview');
    setCopilotOpen(false);
    setActiveWorkspace('indian_stocks');
    setInState({
      activeSymbol: SEED_INDIAN_TICKERS[0].symbol,
      customTickers: [],
      removedSeedSymbols: [],
      assumptionsBySymbol: {},
      waccBySymbol: {},
      overridesBySymbol: {},
      scenariosBySymbol: {},
      sensitivityConfigBySymbol: {},
      tornadoShocksBySymbol: {},
    });
    setGlobalState({
      activeSymbol: SEED_GLOBAL_TICKERS[0].symbol,
      customTickers: [],
      removedSeedSymbols: [],
      assumptionsBySymbol: {},
      waccBySymbol: {},
      overridesBySymbol: {},
      scenariosBySymbol: {},
      sensitivityConfigBySymbol: {},
      tornadoShocksBySymbol: {},
    });
    setMfState({ activeId: SEED_MUTUAL_FUNDS[0].id, customFunds: [], removedSeedIds: [], sipById: {} });
    setCryptoState({ activeSymbol: SEED_CRYPTO_TOKENS[0].symbol, customTokens: [], removedSeedSymbols: [], assumptionsBySymbol: {} });
    setUndoToast(null);
    if (window.location.search) window.history.replaceState({}, '', window.location.pathname);
  }, [wsStore]);

  const snapshotModel = useMemo(() => {
    if (activeWorkspace === 'mutual_funds') return adaptFundToSnapshot(activeFund, activeFundSip, activeFundProjection);
    if (activeWorkspace === 'crypto') return adaptCryptoToSnapshot(activeCrypto, activeCryptoAssumptions, activeCryptoValuation);
    return adaptEquityToSnapshot(activeTicker, valuation, activeAssumptions, activeWacc, activeOverrides, activeScenarioState, activeTornadoShocks);
  }, [activeWorkspace, activeFund, activeFundSip, activeFundProjection, activeCrypto, activeCryptoAssumptions, activeCryptoValuation, activeTicker, valuation, activeAssumptions, activeWacc, activeOverrides, activeScenarioState, activeTornadoShocks]);

  const globalSavedAssets = useMemo<GlobalSavedAsset[]>(() => {
    const items: GlobalSavedAsset[] = [];
    inTickers.forEach((t) => items.push({ id: t.symbol, symbol: t.symbol, name: t.name, workspace: 'indian_stocks', badge: t.exchange || 'NSE', sublabel: t.sector, priceText: `${t.currencySymbol}${t.spotPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, dayChangePct: t.dayChangePct }));
    globalTickers.forEach((t) => items.push({ id: t.symbol, symbol: t.symbol, name: t.name, workspace: 'global_stocks', badge: t.exchange || 'GLOBAL', sublabel: t.sector, priceText: `${t.currencySymbol}${t.spotPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, dayChangePct: t.dayChangePct }));
    mfList.forEach((f) => items.push({ id: f.id, symbol: f.source === 'amfi' ? `AMFI:${f.schemeCode}` : f.symbol, name: f.name, workspace: 'mutual_funds', badge: f.plan.toUpperCase(), sublabel: f.amc, priceText: `${f.currencySymbol}${f.latestNav.toFixed(2)}`, dayChangePct: f.dayChangePct }));
    cryptoList.forEach((c) => items.push({ id: c.symbol, symbol: c.symbol, name: c.name, workspace: 'crypto', badge: 'CRYPTO', sublabel: `MCap ${formatUsdCompact(c.marketCap)}`, priceText: formatTokenPrice(c.spotPrice), dayChangePct: c.dayChangePct }));
    return items;
  }, [inTickers, globalTickers, mfList, cryptoList]);

  const quotesById = useMemo<Record<string, LiveQuoteSnapshot>>(() => {
    const map: Record<string, LiveQuoteSnapshot> = {};
    const notedIds = new Set(wsStore.notes.filter((n) => !n.trashedAt).flatMap((n) => n.links.filter((l) => l.kind === 'instrument').map((l) => l.id.toUpperCase())));
    const alertIds = new Set(alertRules.filter((r) => r.enabled && r.symbol).map((r) => r.symbol!.toUpperCase()));
    for (const a of globalSavedAssets) {
      map[a.id.toUpperCase()] = {
        priceText: a.priceText,
        dayChangePct: a.dayChangePct,
        hasAlert: alertIds.has(a.id.toUpperCase()),
        hasNote: notedIds.has(a.id.toUpperCase()),
      };
    }
    // Include live quotes for any custom/imported watchlist items not yet in local books
    for (const q of stripIntel?.quotes || []) {
      const upper = q.symbol.toUpperCase();
      if (!map[upper]) {
        map[upper] = {
          priceText: typeof q.price === 'number' ? String(q.price) : '',
          dayChangePct: typeof q.changePct === 'number' ? q.changePct : null,
          hasAlert: alertIds.has(upper),
          hasNote: notedIds.has(upper),
        };
      }
    }
    return map;
  }, [alertRules, globalSavedAssets, stripIntel?.quotes, wsStore.notes]);

  const availableNoteInstruments = useMemo<AvailableInstrumentOption[]>(
    () =>
      globalSavedAssets.map((a) => ({
        id: a.id,
        symbol: a.symbol,
        name: a.name,
        priceText: a.priceText,
        extraText: `${a.dayChangePct >= 0 ? '+' : ''}${a.dayChangePct.toFixed(2)}%`,
        sourceLabel: a.badge,
      })),
    [globalSavedAssets],
  );

  // Smart watchlist evaluation universe (honest workspace coverage!)
  const smartCandidates = useMemo<SmartEvaluatedCandidate[]>(() => {
    const favSet = new Set(wsStore.favorites.map((f) => f.id.toUpperCase()));
    const recentSet = new Set(wsStore.prefs.recentInstrumentIds.map((id) => id.toUpperCase()));
    const out: SmartEvaluatedCandidate[] = [];
    for (const t of [...inTickers, ...globalTickers]) {
      const upper = t.symbol.toUpperCase();
      const prof = wsStore.profiles[upper];
      const prefModel = wsStore.savedModels.find((m) => m.instrumentId === upper && m.isPreferred && !m.archived);
      const fv = prefModel?.calculatedFairValue ?? (upper === activeTicker.symbol.toUpperCase() ? valuation.bridge.intrinsicPerShare : null);
      const liveQuote = stripIntel?.quotes.find((q) => q.symbol.toUpperCase() === upper);
      const rawMcap = t.marketCap ?? (t.dilutedShares > 0 ? t.spotPrice * t.dilutedShares : null);
      const usdToInr = stripIntel?.usdToInr ?? null;
      // Normalize marketCap to USD Billions for consistent cross-market screening (null if FX missing for INR)
      let normalizedMcapUsdBn: number | null = null;
      if (rawMcap && rawMcap > 0) {
        if (t.unitLabel === 'Cr' && t.currency === 'INR') {
          normalizedMcapUsdBn = usdToInr && usdToInr > 0 ? (rawMcap * 1e7) / usdToInr / 1e9 : null;
        } else if (t.currency === 'USD') {
          normalizedMcapUsdBn = (rawMcap * 1e6) / 1e9;
        }
      }
      out.push({
        id: t.symbol,
        symbol: t.symbol,
        name: t.name,
        assetClass: isIndianSymbol(t.symbol) ? 'indian_stocks' : 'global_stocks',
        exchange: t.exchange,
        sector: t.sector,
        industry: t.industry,
        country: isIndianSymbol(t.symbol) ? 'IN' : 'US',
        spotPrice: t.spotPrice,
        currencySymbol: t.currencySymbol,
        dayChangePct: t.dayChangePct,
        weeklyReturnPct: liveQuote?.change7dPct ?? null,
        monthlyReturnPct: null,
        marketCap: normalizedMcapUsdBn,
        peRatio: t.peRatio > 0 ? t.peRatio : null,
        pbRatio: t.pbRatio > 0 ? t.pbRatio : null,
        roePct: t.roePct ?? null,
        rocePct: t.rocePct ?? null,
        debtToEquity: isFinancialInstitution(t)
          ? null
          : t.currentBookValue > 0
            ? t.totalDebt / t.currentBookValue
            : null,
        dividendYieldPct: t.dividendYieldPct ?? null,
        savedFairValue: fv,
        priceVsFairValuePct: fv && fv > 0 ? ((t.spotPrice - fv) / fv) * 100 : null,
        distFrom52wHighPct: t.week52High > 0 ? ((t.spotPrice - t.week52High) / t.week52High) * 100 : null,
        distFrom52wLowPct: t.week52Low > 0 ? ((t.spotPrice - t.week52Low) / t.week52Low) * 100 : null,
        relativeVolume: liveQuote?.relativeVolume ?? null,
        activityScore: null,
        sentimentScore: null,
        upcomingEarningsDays: null,
        upcomingDividendDays: null,
        conviction: prof?.conviction ?? null,
        researchStatus: prof?.status ?? 'Unreviewed',
        inPortfolio: false,
        isFavorite: favSet.has(upper),
        watchlistIds: wsStore.watchlists.filter((w) => w.items.some((i) => i.id.toUpperCase() === upper)).map((w) => w.id),
        isRecentlyViewed: recentSet.has(upper),
        dataSourceLabel: t.isSeed ? 'Bundled Reference' : 'Yahoo Finance',
      });
    }
    for (const c of cryptoList) {
      const upper = c.symbol.toUpperCase();
      const prof = wsStore.profiles[upper];
      out.push({
        id: c.symbol,
        symbol: c.symbol,
        name: c.name,
        assetClass: 'crypto',
        exchange: 'CRYPTO',
        country: 'GLOBAL',
        spotPrice: c.spotPrice,
        currencySymbol: c.currencySymbol,
        dayChangePct: c.dayChangePct,
        weeklyReturnPct: null,
        monthlyReturnPct: null,
        marketCap: c.marketCap > 0 ? c.marketCap / 1e9 : null,
        peRatio: null,
        pbRatio: null,
        roePct: null,
        rocePct: null,
        debtToEquity: null,
        dividendYieldPct: null,
        savedFairValue: null,
        priceVsFairValuePct: null,
        distFrom52wHighPct: c.week52High > 0 ? ((c.spotPrice - c.week52High) / c.week52High) * 100 : null,
        distFrom52wLowPct: c.week52Low > 0 ? ((c.spotPrice - c.week52Low) / c.week52Low) * 100 : null,
        relativeVolume: null,
        activityScore: null,
        sentimentScore: null,
        upcomingEarningsDays: null,
        upcomingDividendDays: null,
        conviction: prof?.conviction ?? null,
        researchStatus: prof?.status ?? 'Unreviewed',
        inPortfolio: false,
        isFavorite: favSet.has(upper),
        watchlistIds: wsStore.watchlists.filter((w) => w.items.some((i) => i.id.toUpperCase() === upper)).map((w) => w.id),
        isRecentlyViewed: recentSet.has(upper),
        dataSourceLabel: c.isSeed ? 'Bundled Reference' : 'Yahoo Finance',
      });
    }
    return out;
  }, [activeTicker.symbol, cryptoList, globalTickers, inTickers, stripIntel?.quotes, stripIntel?.usdToInr, valuation.bridge.intrinsicPerShare, wsStore.favorites, wsStore.prefs.recentInstrumentIds, wsStore.profiles, wsStore.savedModels, wsStore.watchlists]);

  const smartSummaries = useMemo<Record<string, SmartEvaluationSummary>>(() => {
    const out: Record<string, SmartEvaluationSummary> = {};
    for (const swl of wsStore.smartWatchlists) {
      out[swl.id] = evaluateSmartWatchlist(swl, smartCandidates, wsStore.watchlists);
    }
    return out;
  }, [smartCandidates, wsStore.smartWatchlists, wsStore.watchlists]);

  const recentInstruments = useMemo<WatchlistInstrumentRef[]>(() => {
    const byId = new Map(globalSavedAssets.map((a) => [a.id.toUpperCase(), a]));
    return wsStore.prefs.recentInstrumentIds
      .map((id) => {
        const a = byId.get(id.toUpperCase());
        if (!a) return null;
        return {
          id: a.id,
          symbol: a.symbol,
          name: a.name,
          assetClass: a.workspace,
          exchange: a.badge,
          addedAt: '',
        } as WatchlistInstrumentRef;
      })
      .filter((x): x is WatchlistInstrumentRef => Boolean(x));
  }, [globalSavedAssets, wsStore.prefs.recentInstrumentIds]);

  const navCtx = useMemo(
    () => getWatchlistNavigationContext(wsStore.watchlists, wsStore.activeWatchlistId, activeInstrumentId),
    [activeInstrumentId, wsStore.activeWatchlistId, wsStore.watchlists],
  );

  const personalReviewReminders = useMemo(
    () => researchProfilesToCalendarEvents(Object.values(wsStore.profiles)),
    [wsStore.profiles],
  );

  const unreadAlertsCount = useMemo(
    () => alertHistory.filter((a) => !a.read).length,
    [alertHistory],
  );

  const linkedNotesForActive = useMemo(() => {
    const upper = activeInstrumentId.toUpperCase();
    const short = upper.replace(/\.(NS|BO)$/i, '');
    return wsStore.notes.filter(
      (n) =>
        !n.trashedAt &&
        (n.links.some((l) => l.kind === 'instrument' && l.id.toUpperCase() === upper) ||
          n.mentionedSymbols.some((s) => s.toUpperCase() === short || s.toUpperCase() === upper)),
    );
  }, [activeInstrumentId, wsStore.notes]);

  const preferredModelForActive = useMemo(
    () =>
      wsStore.savedModels.find(
        (m) => m.instrumentId.toUpperCase() === activeInstrumentId.toUpperCase() && m.isPreferred && !m.archived,
      ) || null,
    [activeInstrumentId, wsStore.savedModels],
  );

  const combinedWatchlistSymbols = useMemo(
    () =>
      Array.from(
        new Set([
          ...inTickers.map((t) => t.symbol),
          ...globalTickers.map((t) => t.symbol),
          ...cryptoList.map((t) => t.symbol),
        ]),
      ),
    [inTickers, globalTickers, cryptoList],
  );

  const handleToggleWatchlistSymbol = useCallback(
    (symbol: string) => {
      const upper = symbol.trim().toUpperCase();
      if (!upper) return;
      if (upper.endsWith('-USD')) {
        const existing = cryptoListRef.current.find((c) => c.symbol.toUpperCase() === upper);
        if (existing) handleRemoveToken(existing);
        else void fetchLiveCrypto(upper).then((t) => handleAddOrUpdateToken(t)).catch(() => {});
        return;
      }
      const targetIsIn = isIndianSymbol(upper);
      const list = targetIsIn ? inTickersRef.current : globalTickersRef.current;
      const existing = list.find((t) => t.symbol.toUpperCase() === upper);
      if (existing) {
        if (list.length <= 1) return;
        const seeds = targetIsIn ? SEED_INDIAN_TICKERS : SEED_GLOBAL_TICKERS;
        const setter = targetIsIn ? setInState : setGlobalState;
        const remaining = list.filter((t) => t.symbol.toUpperCase() !== upper);
        setter((prev) => ({
          ...prev,
          activeSymbol: prev.activeSymbol.toUpperCase() === upper ? remaining[0].symbol : prev.activeSymbol,
          removedSeedSymbols: seeds.some((s) => s.symbol.toUpperCase() === upper) && !prev.removedSeedSymbols.includes(upper)
            ? [...prev.removedSeedSymbols, upper]
            : prev.removedSeedSymbols,
          customTickers: prev.customTickers.filter((t) => t.symbol.toUpperCase() !== upper),
        }));
      } else {
        void fetchLiveTicker(upper)
          .then(({ ticker }) => {
            const setter = isIndianSymbol(ticker.symbol) ? setInState : setGlobalState;
            setter((prev) => ({
              ...prev,
              removedSeedSymbols: prev.removedSeedSymbols.filter((s) => s.toUpperCase() !== ticker.symbol.toUpperCase()),
              customTickers: [ticker, ...prev.customTickers.filter((t) => t.symbol.toUpperCase() !== ticker.symbol.toUpperCase())],
            }));
          })
          .catch(() => {});
      }
    },
    [handleAddOrUpdateToken, handleRemoveToken],
  );

  const handleLoadSavedModel = useCallback(
    (model: SavedValuationModel) => {
      const targetIsIn = isIndianSymbol(model.instrumentId);
      setActiveWorkspace(targetIsIn ? 'indian_stocks' : 'global_stocks');
      const setter = targetIsIn ? setInState : setGlobalState;
      setter((prev) => ({
        ...prev,
        activeSymbol: model.instrumentId,
        assumptionsBySymbol: { ...prev.assumptionsBySymbol, [model.instrumentId]: { ...model.assumptions } },
        waccBySymbol: { ...prev.waccBySymbol, [model.instrumentId]: { ...model.waccInputs } },
        overridesBySymbol: { ...prev.overridesBySymbol, [model.instrumentId]: { ...model.overrides } },
      }));
      setActiveTab('dcf');
      setExperienceMode('terminal');
      setTerminalEquityTab('valuation');
    },
    [],
  );

  const handleCreateNoteForAsset = useCallback(
    (item?: WatchlistInstrumentRef) => {
      const id = item?.id || activeInstrumentId;
      const sym = item?.symbol || activeInstrumentSymbol;
      const name = item?.name || activeInstrumentName;
      const thesisTpl = BUILT_IN_NOTE_TEMPLATES[0];
      const note = wsStore.createNote({
        title: `Investment Thesis — ${name}`,
        template: thesisTpl,
        links: [{ kind: 'instrument', id, label: sym, assetClass: item?.assetClass || activeWorkspace }],
      });
      setSelectedNoteId(note.id);
      setActiveNoteFilter({ kind: 'all' });
      setActiveTab('notes');
    },
    [activeInstrumentId, activeInstrumentName, activeInstrumentSymbol, activeWorkspace, wsStore],
  );

  const handleOpenAlertsForSymbol = useCallback((symbol?: string, price?: number) => {
    setAlertPrefill(symbol ? { symbol, price } : null);
    setAlertsDrawerOpen(true);
  }, []);

  const commandActions = useMemo<CommandPaletteAction[]>(
    () => [
      { id: 'note', command: '/note', label: 'New research note', description: `Create a thesis note linked to ${activeInstrumentSymbol}`, icon: COMMAND_ICONS.NotebookPen, run: () => handleCreateNoteForAsset() },
      { id: 'wl', command: '/watchlist', label: 'New custom watchlist', description: 'Create a named multi-asset watchlist', icon: COMMAND_ICONS.ListPlus, run: () => { setEditingWl(null); setWlModalOpen(true); } },
      { id: 'alert', command: '/alert', label: 'Create price or news alert', description: 'Open the Alerts Center drawer', icon: COMMAND_ICONS.Bell, run: () => handleOpenAlertsForSymbol(activeInstrumentSymbol, activeTicker.spotPrice) },
      { id: 'focus', command: '/focus', label: focusMode ? 'Exit Focus Mode' : 'Enter Focus Mode', description: 'Temporarily hide sidebar and inspector panels', shortcut: focusMode ? 'Esc' : undefined, icon: COMMAND_ICONS.Maximize2, run: () => setFocusMode((p) => !p) },
      { id: 'valuation', command: '/valuation', label: 'Open DCF Valuation', description: 'Jump to assumptions, saved models, and sensitivity', icon: COMMAND_ICONS.Calculator, run: () => { setActiveTab('dcf'); setExperienceMode('terminal'); setTerminalEquityTab('valuation'); } },
      { id: 'calendar', command: '/calendar', label: 'Open Calendar & Income', description: 'View earnings, dividends, and review reminders', icon: COMMAND_ICONS.CalendarDays, run: () => setActiveTab('calendar') },
      { id: 'simulate', command: '/simulate', label: 'Historical Simulation', description: `Launch ${activeInstrumentSymbol} in Virtual Portfolio simulator`, icon: COMMAND_ICONS.BriefcaseBusiness, run: () => { sessionStorage.setItem('virtualEntry', `1|${activeInstrumentSymbol}`); setActiveTab('portfolio'); } },
      { id: 'compare', command: '/compare', label: 'Compare Investment', description: 'Open side-by-side comparison in Portfolio', icon: COMMAND_ICONS.Sparkles, run: () => { sessionStorage.setItem('virtualEntry', `2|${activeInstrumentSymbol}`); setActiveTab('portfolio'); } },
      { id: 'export', command: '/export', label: 'Export .XLSX workbook', description: 'Download formula-driven Excel model', icon: COMMAND_ICONS.Download, run: () => void handleExportXlsx() },
      { id: 'theme', command: '/theme', label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode', description: 'Toggle zero-blue Light or neutral Dark palette', icon: COMMAND_ICONS.Moon, run: () => handleToggleTheme() },
      { id: 'settings', command: '/settings', label: 'Workspace Settings', description: 'Configure layout presets, formatting, and backups', icon: COMMAND_ICONS.Settings, run: () => setActiveTab('settings') },
    ],
    [activeInstrumentSymbol, activeTicker.spotPrice, focusMode, handleCreateNoteForAsset, handleExportXlsx, handleOpenAlertsForSymbol, handleToggleTheme, theme],
  );

  const showTerminalShell = activeTab === 'dcf' && experienceMode === 'terminal';
  const showDesktopSecondary = !focusMode && wsStore.prefs.desktop.secondarySidebarVisible;
  const showDesktopInspector =
    showTerminalShell && !focusMode && wsStore.prefs.desktop.inspectorVisible && isXlViewport;
  const isEquityTerminal =
    showTerminalShell && (activeWorkspace === 'indian_stocks' || activeWorkspace === 'global_stocks');

  const btcSeed = cryptoList.find((c) => c.symbol.startsWith('BTC'));

  const secondarySidebarElement = (
    <SecondarySidebar
      activeTab={activeTab}
      activeWorkspace={activeWorkspace}
      experienceMode={experienceMode}
      activeInstrumentId={activeInstrumentId}
      quotesById={quotesById}
      favorites={wsStore.favorites}
      watchlists={wsStore.watchlists}
      activeWatchlistId={wsStore.activeWatchlistId}
      smartWatchlists={wsStore.smartWatchlists}
      smartSummaries={smartSummaries}
      recentInstruments={recentInstruments}
      savedModels={wsStore.savedModels}
      notes={wsStore.notes}
      folders={wsStore.folders}
      activeNoteFilter={activeNoteFilter}
      activeSettingsSection={activeSettingsSection}
      tickerSubTab={tickerSubTab}
      tickerMarket={tickerMarket}
      calendarSubTab={calendarSubTab}
      portfolioBooks={portfolioBooks}
      unreadAlertsCount={unreadAlertsCount}
      upcomingEventsCount={personalReviewReminders.length}
      prefs={wsStore.prefs}
      marketIndicators={stripIntel?.indicators || []}
      marketFetchedAt={stripIntel?.fetchedAt}
      btcFallback={btcSeed ? { price: btcSeed.spotPrice, changePct: btcSeed.dayChangePct, sparkline: btcSeed.sparkline } : undefined}
      onOpenCommandPalette={() => setGlobalSearchOpen(true)}
      onSelectInstrument={handleOpenInstrumentRef}
      onSelectTab={(tab, mode) => {
        setActiveTab(tab);
        if (mode) setExperienceMode(mode);
        setMobileSidebarDrawerOpen(false);
      }}
      onOpenAlerts={() => {
        setMobileSidebarDrawerOpen(false);
        setAlertsDrawerOpen(true);
      }}
      onCreateWatchlist={() => { setEditingWl(null); setWlModalOpen(true); }}
      onEditWatchlist={(wl) => { setEditingWl(wl); setWlModalOpen(true); }}
      onDuplicateWatchlist={wsStore.cloneWatchlist}
      onDeleteWatchlist={(wl) => {
        if (window.confirm(`Delete watchlist "${wl.name}"?`)) {
          wsStore.removeWatchlist(wl.id);
        }
      }}
      onToggleWatchlistCollapse={wsStore.toggleWatchlistCollapsed}
      onToggleWatchlistPin={wsStore.toggleWatchlistPinned}
      onReorderWatchlist={wsStore.reorderWatchlistList}
      onMoveInstrument={wsStore.moveBetweenWatchlists}
      onReorderInstrument={wsStore.reorderInsideWatchlist}
      onRemoveInstrumentFromWatchlist={wsStore.removeFromWatchlist}
      onExportWatchlist={(wl) => downloadTextFile(`${wl.name.replace(/[^a-z0-9-_]/gi, '_')}.axiom-watchlist.json`, exportWatchlistJson(wl), 'application/json')}
      onImportWatchlist={() => wlImportInputRef.current?.click()}
      onOpenInstrumentMenu={(item, watchlistId, rect) => setWlContextMenu({ item, watchlistId, rect })}
      onOpenSmartScreener={(swl) => setActiveScreenerSwl(swl)}
      onCreateSmartWatchlist={() => setSmartBuilderOpen(true)}
      onToggleSmartCollapse={wsStore.toggleSmartWatchlistCollapsed}
      onSelectNoteFilter={(filter) => {
        setActiveNoteFilter(filter);
        setMobileSidebarDrawerOpen(false);
      }}
      onCreateNoteFromTemplate={(tplId) => {
        const tpl = BUILT_IN_NOTE_TEMPLATES.find((t) => t.id === tplId) || wsStore.customTemplates.find((t) => t.id === tplId);
        const created = wsStore.createNote({ template: tpl });
        setSelectedNoteId(created.id);
        setActiveNoteFilter({ kind: 'all' });
        setActiveTab('notes');
      }}
      onCreateFolder={() => {
        const name = window.prompt('New folder name');
        if (name?.trim()) wsStore.addFolder(name.trim());
      }}
      onSelectSettingsSection={(sec) => {
        setActiveSettingsSection(sec);
        setMobileSidebarDrawerOpen(false);
      }}
      onSelectTickerSubTab={(tab) => { setTickerSubTab(tab); setMobileSidebarDrawerOpen(false); }}
      onSelectTickerMarket={(m) => { setTickerMarket(m); setMobileSidebarDrawerOpen(false); }}
      onSelectCalendarSubTab={(tab) => { setCalendarSubTab(tab); setMobileSidebarDrawerOpen(false); }}
      onChangeMarketFooterIndex={(idx) => wsStore.updatePrefs({ marketFooterIndex: idx })}
      onUpdatePrefs={wsStore.updatePrefs}
      onOpenSavedModel={handleLoadSavedModel}
      onSelectNoteById={(noteId) => {
        setSelectedNoteId(noteId);
        setActiveTab('notes');
      }}
      onOpenPortfolioReal={() => setActiveTab('portfolio')}
      onOpenPortfolioVirtual={(entry) => {
        if (entry) sessionStorage.setItem('virtualEntry', entry);
        setActiveTab('portfolio');
      }}
    />
  );

  const assetInspectorElement = (
    <AssetInspector
      workspace={activeWorkspace}
      activeTicker={activeTicker}
      activeValuation={valuation}
      activeFund={activeFund}
      activeCrypto={activeCrypto}
      isFavorite={wsStore.isFavorite(activeInstrumentId)}
      onToggleFavorite={() =>
        wsStore.toggleFavorite({
          id: activeInstrumentId,
          symbol: activeInstrumentSymbol,
          name: activeInstrumentName,
          assetClass: activeWorkspace,
          exchange: activeWorkspace === 'crypto' ? 'CRYPTO' : activeWorkspace === 'mutual_funds' ? 'AMFI' : activeTicker.exchange,
          addedAt: new Date().toISOString(),
        })
      }
      watchlists={wsStore.watchlists}
      onAddToWatchlist={(wlId) =>
        wsStore.addToWatchlist(wlId, {
          id: activeInstrumentId,
          symbol: activeInstrumentSymbol,
          name: activeInstrumentName,
          assetClass: activeWorkspace,
          addedAt: new Date().toISOString(),
        })
      }
      onShare={() => void handleShareModel()}
      onCreateAlert={() =>
        handleOpenAlertsForSymbol(
          activeInstrumentSymbol,
          activeWorkspace === 'crypto'
            ? activeCrypto.spotPrice
            : activeWorkspace === 'mutual_funds'
              ? activeFund.latestNav
              : activeTicker.spotPrice,
        )
      }
      onCreateNote={() => handleCreateNoteForAsset()}
      onOpenCopilot={isEquityTerminal ? () => setCopilotOpen((p) => !p) : undefined}
      onOpenSnapshot={() => {
        setSnapshotHasSelection(true);
        setExperienceMode('snapshot');
        setMobileInspectorDrawerOpen(false);
      }}
      onOpenVirtual={(intent) => {
        const sym =
          activeWorkspace === 'mutual_funds'
            ? activeFund.symbol
            : activeWorkspace === 'crypto'
              ? `${activeCrypto.symbol.split('-')[0]}-USD`
              : activeTicker.symbol;
        sessionStorage.setItem(
          'virtualEntry',
          `${intent}|${sym}${isEquityTerminal && activeTicker.quoteType !== 'ETF' ? `|${activeTicker.spotPrice}|${valuation.bridge.intrinsicPerShare}` : ''}`,
        );
        setActiveTab('portfolio');
      }}
      onEditValuation={() => {
        setTerminalEquityTab('valuation');
        setMobileInspectorDrawerOpen(false);
      }}
      researchProfile={wsStore.getResearchProfile(activeInstrumentId)}
      customStatuses={wsStore.prefs.customResearchStatuses}
      onUpdateResearch={(patch) =>
        wsStore.saveResearchProfile(
          activeInstrumentId,
          activeInstrumentSymbol,
          activeInstrumentName,
          activeWorkspace,
          patch,
        )
      }
      preferredModel={preferredModelForActive}
      associatedModelsCount={
        wsStore.savedModels.filter(
          (m) => m.instrumentId.toUpperCase() === activeInstrumentId.toUpperCase() && !m.archived,
        ).length
      }
      linkedNotesCount={linkedNotesForActive.length}
      openSectionsState={inspectorOpenSections}
      onToggleSectionState={(key) =>
        setInspectorOpenSections((prev) => ({ ...prev, [key]: !(prev[key] ?? true) }))
      }
    />
  );

  const totalOverridesCount = useMemo(
    () =>
      Object.values(inState.overridesBySymbol).reduce((s, m) => s + Object.keys(m).length, 0) +
      Object.values(globalState.overridesBySymbol).reduce((s, m) => s + Object.keys(m).length, 0),
    [inState.overridesBySymbol, globalState.overridesBySymbol],
  );

  const learnCtxValue = useMemo(
    () => ({ ticker: activeTicker, assumptions: activeAssumptions, waccInputs: activeWacc, valuation }),
    [activeTicker, activeAssumptions, activeWacc, valuation],
  );

  return (
    <MotionConfig reducedMotion="user">
      <LearnContext.Provider value={learnCtxValue}>
        <div className="axiom-shell-v2 flex min-h-screen w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--ink-primary)] lg:h-screen lg:overflow-hidden">
          {/* A. Primary Navigation Rail (52px desktop, drawer on mobile) */}
          <PrimaryNavRail
            activeTab={activeTab}
            activeWorkspace={activeWorkspace}
            experienceMode={experienceMode}
            theme={theme}
            unreadAlertsCount={unreadAlertsCount}
            secondarySidebarVisible={wsStore.prefs.desktop.secondarySidebarVisible}
            mobileOpen={mobileNavOpen}
            onCloseMobile={() => setMobileNavOpen(false)}
            onSelectTab={(tab, mode) => {
              setActiveTab(tab);
              if (mode) setExperienceMode(mode);
              setFocusMode(false);
            }}
            onOpenAlerts={() => {
        setMobileSidebarDrawerOpen(false);
        setAlertsDrawerOpen(true);
      }}
            onOpenCustomize={() => {
              setActiveTab('settings');
              setActiveSettingsSection('workspace');
            }}
            onOpenAbout={() => setAboutOpen(true)}
            onToggleTheme={handleToggleTheme}
            onToggleSecondarySidebar={() =>
              wsStore.updateDesktopLayout({
                secondarySidebarVisible: !wsStore.prefs.desktop.secondarySidebarVisible,
              })
            }
            onGoHome={() => {
              setActiveTab('dcf');
              setExperienceMode('snapshot');
              setSnapshotHasSelection(false);
            }}
          />

          {/* B. Secondary Contextual Sidebar (Desktop Resizable) */}
          {showDesktopSecondary ? (
            <>
              <aside
                aria-label="Workspace contextual sidebar"
                style={{ width: `${wsStore.prefs.desktop.secondarySidebarWidth}px` }}
                className="no-print hidden h-screen shrink-0 overflow-hidden border-r border-[var(--border-divider)] lg:block supports-[height:100dvh]:h-[100dvh]"
              >
                {secondarySidebarElement}
              </aside>
              <ResizableSplitter
                ariaLabel="Resize secondary sidebar"
                value={wsStore.prefs.desktop.secondarySidebarWidth}
                min={SECONDARY_SIDEBAR_MIN}
                max={SECONDARY_SIDEBAR_MAX}
                defaultValue={SECONDARY_SIDEBAR_DEFAULT}
                onChange={(w) => wsStore.updateDesktopLayout({ secondarySidebarWidth: w })}
              />
            </>
          ) : null}

          {/* Main Elevated Framed Workspace (C + D) */}
          <div className="flex min-w-0 flex-1 flex-col bg-[var(--bg-canvas)] lg:h-screen lg:p-1.5 lg:supports-[height:100dvh]:h-[100dvh]">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--bg-panel)] lg:overflow-hidden lg:rounded-[10px] lg:border lg:border-[var(--border-divider)]">
              {/* Compact Unified Workspace Top Header (50px mobile / 44px desktop) */}
              <header className="no-print flex h-[50px] shrink-0 items-center justify-between gap-1 border-b border-[var(--border-divider)] bg-[var(--bg-header)] px-1.5 sm:px-3 md:h-[44px] md:gap-1.5">
                {/* Left: Mobile drawer + Prev/Next watchlist context + Workspace Switcher */}
                <div className="flex min-w-0 items-center gap-0.5 sm:gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(true)}
                    aria-label="Open navigation menu"
                    className="axiom-icon-btn h-[36px] w-[36px] shrink-0 sm:hidden"
                  >
                    <Menu className="h-[21px] w-[21px]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileSidebarDrawerOpen(true)}
                    aria-label="Open watchlists and sidebar"
                    className="axiom-icon-btn h-[36px] w-[36px] shrink-0 md:h-[28px] md:w-[28px] lg:hidden"
                  >
                    <PanelLeft className="h-[19px] w-[19px] md:h-[16px] md:w-[16px]" />
                  </button>

                  {!showDesktopSecondary && !focusMode ? (
                    <button
                      type="button"
                      onClick={() => wsStore.updateDesktopLayout({ secondarySidebarVisible: true })}
                      title="Expand sidebar"
                      aria-label="Expand sidebar"
                      className="axiom-icon-btn hidden lg:inline-flex"
                    >
                      <PanelLeft className="h-4 w-4" />
                    </button>
                  ) : null}

                  {/* Watchlist Prev / Next Navigation (Reference Style) */}
                  {showTerminalShell && navCtx.watchlist && navCtx.index >= 0 ? (
                    <div className="hidden items-center gap-1 text-[11.5px] 2xl:flex">
                      <button
                        type="button"
                        onClick={() => navCtx.prev && handleOpenInstrumentRef(navCtx.prev, navCtx.watchlist!.id)}
                        title="Previous in watchlist"
                        aria-label="Previous instrument in watchlist"
                        className="axiom-icon-btn h-6 w-6 border border-[var(--border-hairline)]"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => navCtx.next && handleOpenInstrumentRef(navCtx.next, navCtx.watchlist!.id)}
                        title="Next in watchlist"
                        aria-label="Next instrument in watchlist"
                        className="axiom-icon-btn h-6 w-6 border border-[var(--border-hairline)]"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                      <span className="max-w-[200px] truncate pl-1 text-[var(--ink-secondary)]">
                        <strong className="font-mono font-semibold text-[var(--ink-primary)]">
                          {navCtx.index + 1}
                        </strong>{' '}
                        of {navCtx.total} in {navCtx.watchlist.name}
                      </span>
                      <span className="mx-1.5 h-3.5 w-px bg-[var(--border-divider)]" />
                    </div>
                  ) : null}

                  {/* Asset Class Switcher (Single-label permanent rule! Desktop inline; mobile renders full-width row below header) */}
                  {activeTab === 'dcf' ? (
                    <>
                      <span className="truncate pl-1 font-mono text-[13px] font-bold tracking-[0.12em] text-[var(--ink-primary)] md:hidden">
                        AXIOM
                      </span>
                      <div
                        role="tablist"
                        aria-label="Select Asset Class"
                        className="hidden items-center gap-0.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 md:inline-flex"
                      >
                        {ASSET_WORKSPACES.map((ws) => {
                          const active = activeWorkspace === ws.id;
                          return (
                            <button
                              key={ws.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => {
                                setActiveWorkspace(ws.id);
                                if (experienceMode === 'snapshot') setSnapshotHasSelection(true);
                              }}
                              className={`flex h-[26px] items-center justify-center rounded-[4px] px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                                active
                                  ? 'bg-[var(--accent-solid-bg)] font-semibold text-[var(--accent-solid-ink)]'
                                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                              }`}
                            >
                              {ws.label}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <span className="truncate px-1 text-[13px] font-semibold text-[var(--ink-primary)]">
                      {activeTab === 'portfolio'
                        ? 'Portfolio'
                        : activeTab === 'news'
                          ? 'Ticker'
                          : activeTab === 'calendar'
                            ? 'Calendar'
                            : activeTab === 'notes'
                              ? 'Notes'
                              : 'Settings'}
                    </span>
                  )}
                </div>

                {/* Right: Consistent Cross-Workspace Controls */}
                <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                  {activeTab === 'dcf' ? (
                    <div
                      role="tablist"
                      aria-label="Experience Mode"
                      className="hidden items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 sm:flex"
                    >
                      {(['snapshot', 'terminal'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          role="tab"
                          aria-selected={experienceMode === m}
                          onClick={() => {
                            setExperienceMode(m);
                            if (m === 'terminal') setSnapshotHasSelection(true);
                          }}
                          className={`rounded-[4px] px-2 py-0.5 text-[11px] font-medium capitalize ${
                            experienceMode === m
                              ? 'bg-[var(--bg-panel)] font-semibold text-[var(--ink-primary)] shadow-sm'
                              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          {m === 'snapshot' ? 'Snapshot' : 'Terminal'}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => setGlobalSearchOpen(true)}
                    aria-label="Search or run command"
                    title={`Search or command palette (${formatShortcut('K')})`}
                    className={`axiom-icon-btn h-[36px] w-[36px] shrink-0 md:h-[28px] md:w-[28px] ${showDesktopSecondary ? 'lg:hidden' : ''}`}
                  >
                    <Search className="h-[19px] w-[19px] md:h-[16px] md:w-[16px]" />
                  </button>

                  {showTerminalShell ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setMobileInspectorDrawerOpen(true)}
                        aria-label="Open asset details inspector"
                        className="axiom-icon-btn inline-flex h-[36px] w-[36px] shrink-0 md:h-[28px] md:w-[28px] xl:hidden"
                      >
                        <PanelRight className="h-[19px] w-[19px] md:h-[16px] md:w-[16px]" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          wsStore.updateDesktopLayout({
                            inspectorVisible: !wsStore.prefs.desktop.inspectorVisible,
                          })
                        }
                        title={wsStore.prefs.desktop.inspectorVisible ? 'Hide asset inspector' : 'Show asset inspector'}
                        aria-label={wsStore.prefs.desktop.inspectorVisible ? 'Hide asset inspector' : 'Show asset inspector'}
                        aria-pressed={wsStore.prefs.desktop.inspectorVisible}
                        className="axiom-icon-btn hidden xl:inline-flex"
                      >
                        <PanelRight className="h-4 w-4" />
                      </button>
                    </>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => void handleShareModel()}
                    title="Copy share link"
                    aria-label="Share"
                    className="axiom-btn axiom-btn-secondary hidden h-7 px-2 text-[11.5px] md:inline-flex"
                  >
                    {shareCopied ? <Check className="h-3.5 w-3.5 text-[var(--pos-color)]" /> : <Share2 className="h-3.5 w-3.5" />}
                    <span className="hidden xl:inline">{shareCopied ? 'Copied' : 'Share'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleExportXlsx()}
                    disabled={isExporting}
                    title={
                      activeTab === 'dcf'
                        ? 'Export active asset valuation workbook (.xlsx)'
                        : 'Export active model valuation workbook (.xlsx)'
                    }
                    className="axiom-btn axiom-btn-primary hidden h-7 px-2.5 text-[11.5px] md:inline-flex"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{isExporting ? '...' : 'Export .xlsx'}</span>
                  </button>

                  {/* Mobile More Menu (theme toggle lives in PrimaryNavRail on desktop sm+) */}
                  <div ref={mobileMoreRef} className="relative md:hidden">
                    <button
                      type="button"
                      onClick={() => setMobileMoreOpen((p) => !p)}
                      aria-label="More options"
                      aria-expanded={mobileMoreOpen}
                      className="axiom-icon-btn h-[36px] w-[36px] shrink-0 md:h-[28px] md:w-[28px]"
                    >
                      <MoreHorizontal className="h-[21px] w-[21px] md:h-[16px] md:w-[16px]" />
                    </button>
                    {mobileMoreOpen ? (
                      <div className="fixed right-2 top-[54px] z-50 w-44 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1 text-[12px] shadow-xl md:top-[48px]">
                        {activeTab === 'dcf' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setExperienceMode(experienceMode === 'snapshot' ? 'terminal' : 'snapshot');
                              setMobileMoreOpen(false);
                            }}
                            className="flex w-full rounded-[5px] px-2.5 py-2 text-left hover:bg-[var(--bg-hover)]"
                          >
                            Switch to {experienceMode === 'snapshot' ? 'Terminal' : 'Snapshot'}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={(e) => {
                            handleToggleTheme(e);
                            setMobileMoreOpen(false);
                          }}
                          className="flex w-full rounded-[5px] px-2.5 py-2 text-left hover:bg-[var(--bg-hover)] sm:hidden"
                        >
                          Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode
                        </button>
                        <button type="button" onClick={() => { void handleShareModel(); setMobileMoreOpen(false); }} className="flex w-full rounded-[5px] px-2.5 py-2 text-left hover:bg-[var(--bg-hover)]">Share link</button>
                        <button type="button" onClick={() => { void handleExportXlsx(); setMobileMoreOpen(false); }} className="flex w-full rounded-[5px] px-2.5 py-2 text-left hover:bg-[var(--bg-hover)]">Export .xlsx</button>
                        <button type="button" onClick={() => { setActiveTab('settings'); setMobileMoreOpen(false); }} className="flex w-full rounded-[5px] px-2.5 py-2 text-left hover:bg-[var(--bg-hover)]">Settings</button>
                      </div>
                    ) : null}
                  </div>
                </div>
              </header>

              {/* Mobile-only Full-Width Asset Class Row (Single-label permanent rule!) */}
              {activeTab === 'dcf' ? (
                <nav
                  aria-label="Asset Class Workspaces"
                  className="no-print shrink-0 border-b border-[var(--border-divider)] bg-[var(--bg-header)] px-3 py-2 md:hidden"
                >
                  <div
                    role="tablist"
                    aria-label="Select Asset Class"
                    className="grid w-full grid-cols-4 items-center gap-1 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1"
                  >
                    {ASSET_WORKSPACES.map((ws) => {
                      const active = activeWorkspace === ws.id;
                      return (
                        <button
                          key={ws.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            setActiveWorkspace(ws.id);
                            if (experienceMode === 'snapshot') setSnapshotHasSelection(true);
                          }}
                          className={`flex h-[34px] items-center justify-center rounded-[5px] px-2 text-[12px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)] ${
                            active
                              ? 'bg-[var(--accent-solid-bg)] font-semibold text-[var(--accent-solid-ink)]'
                              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          {ws.mobileLabel}
                        </button>
                      );
                    })}
                  </div>
                </nav>
              ) : null}

              {/* Optional Live Ticker Strip */}
              <GlobalTickerStrip
                config={stripConfig}
                indicators={stripIntel?.indicators || []}
                quotes={stripIntel?.quotes || []}
                watchlistSymbols={combinedWatchlistSymbols}
                portfolioSymbols={[]}
                isReplayActive={isReplayActive}
                onUpdateConfig={(next) => {
                  setStripConfig(next);
                  const p = loadTickerPrefs();
                  saveTickerPrefs({ ...p, strip: next });
                }}
                onSelectSymbol={(sym) => {
                  if (!sym.startsWith('^') && !sym.endsWith('=F') && !sym.endsWith('=X')) {
                    setSnapshotHasSelection(true);
                    handleNavigateFromNews(sym);
                  }
                }}
              />

              {/* Inner Body: Optional Asset Inspector (C) + Main Research Workspace (D) */}
              <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
                {showDesktopInspector ? (
                  <>
                    <aside
                      aria-label="Asset Inspector"
                      style={{ width: `${wsStore.prefs.desktop.inspectorWidth}px` }}
                      className="hidden h-full shrink-0 overflow-hidden xl:block"
                    >
                      {assetInspectorElement}
                    </aside>
                    <ResizableSplitter
                      ariaLabel="Resize asset inspector"
                      value={wsStore.prefs.desktop.inspectorWidth}
                      min={INSPECTOR_MIN}
                      max={INSPECTOR_MAX}
                      defaultValue={INSPECTOR_DEFAULT}
                      onChange={(w) => wsStore.updateDesktopLayout({ inspectorWidth: w })}
                    />
                  </>
                ) : null}

                {/* D. Main Research Content */}
                <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-clip">
                  {(activeTab === 'portfolio' || visitedPortfolio) ? (
                    <Suspense fallback={<div className="p-6 text-[12px] text-[var(--ink-muted)]">Loading Portfolio...</div>}>
                      <Portfolio
                        active={activeTab === 'portfolio'}
                        onReplayChange={setIsReplayActive}
                        open={async (t, mode) => {
                          const symbol = portfolioTicker(t);
                          const star = mode === 'Add to Watchlist';
                          if (t.asset === 'Fund') {
                            const fund = await fetchMutualFundDetail(symbol);
                            if (star) return handleAddOrUpdateFund(fund);
                            setEphemeralFund(fund);
                            setMfState((prev) => ({ ...prev, activeId: fund.id }));
                            setActiveWorkspace('mutual_funds');
                          } else if (t.asset === 'Crypto') {
                            const token = await fetchLiveCrypto(symbol);
                            if (star) return handleAddOrUpdateToken(token);
                            setEphemeralToken(token);
                            setCryptoState((prev) => ({ ...prev, activeSymbol: token.symbol }));
                            setActiveWorkspace('crypto');
                          } else {
                            const { ticker } = await fetchLiveTicker(symbol);
                            const setter = t.asset === 'Indian' ? setInState : setGlobalState;
                            if (star) {
                              setter((prev) => ({
                                ...prev,
                                removedSeedSymbols: prev.removedSeedSymbols.filter((x) => x !== ticker.symbol),
                                customTickers: [ticker, ...prev.customTickers.filter((x) => x.symbol !== ticker.symbol)],
                              }));
                              return;
                            }
                            setEphemeralTicker(ticker);
                            setter((prev) => ({ ...prev, activeSymbol: ticker.symbol }));
                            setActiveWorkspace(t.asset === 'Indian' ? 'indian_stocks' : 'global_stocks');
                          }
                          setExperienceMode(mode === 'Terminal' ? 'terminal' : 'snapshot');
                          setTerminalEquityTab('overview');
                          setSnapshotHasSelection(true);
                          setActiveTab('dcf');
                        }}
                      />
                    </Suspense>
                  ) : null}

                  {activeTab === 'portfolio' ? null : activeTab === 'calendar' ? (
                    <div className="p-3 sm:p-4">
                      <Suspense fallback={<div className="p-6 text-[12px] text-[var(--ink-muted)]">Loading Calendar...</div>}>
                        <CalendarWorkspace
                          watchlistSymbols={combinedWatchlistSymbols}
                          isReplayActive={isReplayActive}
                          personalReviewReminders={personalReviewReminders}
                          externalSubTab={calendarSubTab}
                          onSubTabChange={setCalendarSubTab}
                          onOpenTerminal={(sym) => {
                            setSnapshotHasSelection(true);
                            setExperienceMode('terminal');
                            setTerminalEquityTab('overview');
                            handleNavigateFromNews(sym);
                          }}
                          onOpenNews={() => setActiveTab('news')}
                          onOpenVirtual={(sym) => {
                            sessionStorage.setItem('virtualEntry', `0|${sym}`);
                            setActiveTab('portfolio');
                          }}
                          onOpenPortfolio={() => setActiveTab('portfolio')}
                        />
                      </Suspense>
                    </div>
                  ) : activeTab === 'news' ? (
                    <div className="p-3">
                      <TickerWorkspace
                        watchlistSymbols={combinedWatchlistSymbols}
                        indianWatchlist={inTickers.map((t) => t.symbol)}
                        globalWatchlist={globalTickers.map((t) => t.symbol)}
                        cryptoWatchlist={cryptoList.map((c) => c.symbol)}
                        externalSubTab={tickerSubTab}
                        externalMarket={tickerMarket}
                        onSubTabChange={setTickerSubTab}
                        onMarketChange={setTickerMarket}
                        onNavigateToAsset={(sym, fromTicker) => {
                          setSnapshotHasSelection(true);
                          if (fromTicker) setReturnToTicker(true);
                          handleNavigateFromNews(sym);
                        }}
                        onToggleWatchlistSymbol={handleToggleWatchlistSymbol}
                        onOpenVirtual={(intent, symbol, spotPrice) => {
                          sessionStorage.setItem('virtualEntry', `${intent}|${symbol}${spotPrice ? `|${spotPrice}` : ''}`);
                          setActiveTab('portfolio');
                        }}
                        onOpenPortfolio={() => setActiveTab('portfolio')}
                        onStripConfigChange={setStripConfig}
                        onIntelLoaded={setStripIntel}
                      />
                    </div>
                  ) : activeTab === 'notes' ? (
                    <NotesWorkspace
                      notes={wsStore.notes}
                      folders={wsStore.folders}
                      customTemplates={wsStore.customTemplates}
                      activeFilter={activeNoteFilter}
                      selectedNoteId={selectedNoteId}
                      onSelectNoteId={setSelectedNoteId}
                      conflictNoteId={wsStore.conflictNoteId}
                      onClearConflict={wsStore.clearConflictNote}
                      availableInstruments={availableNoteInstruments}
                      researchProfiles={Object.values(wsStore.profiles)}
                      customStatuses={wsStore.prefs.customResearchStatuses}
                      onCreateNote={(p) => wsStore.createNote(p)}
                      onUpdateNote={wsStore.updateNote}
                      onDuplicateNote={wsStore.duplicateNote}
                      onRestoreRevision={wsStore.restoreNoteRev}
                      onTrashNote={wsStore.trashNote}
                      onRestoreTrashedNote={wsStore.restoreTrashedNote}
                      onDeletePermanently={wsStore.deleteNotePermanently}
                      onUpdateResearchStatus={(instId, status) => {
                        const existing = wsStore.profiles[instId.toUpperCase()];
                        if (existing) {
                          wsStore.saveResearchProfile(instId, existing.symbol, existing.name, existing.assetClass, { status });
                        }
                      }}
                      onOpenInstrument={(instId) => handleNavigateFromNews(instId)}
                      onSaveCustomTemplate={wsStore.saveCustomTemplate}
                    />
                  ) : activeTab === 'settings' ? (
                    <SettingsWorkspace
                      section={activeSettingsSection}
                      theme={theme}
                      onToggleTheme={() => handleToggleTheme()}
                      prefs={wsStore.prefs}
                      onUpdatePrefs={wsStore.updatePrefs}
                      onApplyPreset={wsStore.applyLayoutPreset}
                      onSaveCustomPreset={wsStore.saveCustomLayoutPreset}
                      onApplyCustomPreset={wsStore.applyCustomLayoutPreset}
                      onResetLayout={() => {
                        wsStore.resetLayout();
                        setAssumptionsCollapsed(false);
                        setWatchlistPinned(false);
                        setFocusMode(false);
                      }}
                      onExportBackup={wsStore.exportFullBackupJson}
                      onImportBackup={wsStore.importFullBackupJson}
                      onResetAll={handleResetAll}
                      stats={{
                        watchlists: wsStore.watchlists.length,
                        smartWatchlists: wsStore.smartWatchlists.length,
                        notes: wsStore.notes.filter((n) => !n.trashedAt).length,
                        savedModels: wsStore.savedModels.length,
                        customTickers: inState.customTickers.length + globalState.customTickers.length,
                        overrides: totalOverridesCount,
                      }}
                    />
                  ) : experienceMode === 'snapshot' ? (
                    <SnapshotPage
                      showEmptyState={!snapshotHasSelection}
                      loadingAsset={false}
                      model={snapshotModel}
                      activeWorkspace={activeWorkspace}
                      savedAssets={globalSavedAssets}
                      inTickers={inTickers}
                      globalTickers={globalTickers}
                      mfList={mfList}
                      cryptoList={cryptoList}
                      activeTickerSymbol={activeTicker.symbol}
                      activeFundId={activeFund.id}
                      activeCryptoSymbol={activeCrypto.symbol}
                      onSelectEquity={(sym) => {
                        setSnapshotHasSelection(true);
                        setCurrentEqState((prev) => ({ ...prev, activeSymbol: sym }));
                      }}
                      onSelectFund={(id) => {
                        setSnapshotHasSelection(true);
                        setMfState((prev) => ({ ...prev, activeId: id }));
                      }}
                      onSelectCrypto={(sym) => {
                        setSnapshotHasSelection(true);
                        setCryptoState((prev) => ({ ...prev, activeSymbol: sym }));
                      }}
                      onSelectCategory={(ws) => {
                        setActiveWorkspace(ws);
                        setSnapshotHasSelection(true);
                      }}
                      onSelectSavedFromEmpty={(item) =>
                        handleOpenInstrumentRef({ id: item.id, symbol: item.symbol, name: item.name, assetClass: item.workspace, addedAt: '' })
                      }
                      onSelectLiveFromEmpty={async (match) => {
                        if (match.workspace === 'crypto') {
                          const t = await fetchLiveCrypto(match.symbol);
                          handleAddOrUpdateToken(t);
                          setCryptoState((p) => ({ ...p, activeSymbol: t.symbol }));
                          setActiveWorkspace('crypto');
                        } else if (match.workspace === 'mutual_funds') {
                          const d = await fetchMutualFundDetail(match.id);
                          handleAddOrUpdateFund(d);
                          setMfState((p) => ({ ...p, activeId: d.id }));
                          setActiveWorkspace('mutual_funds');
                        } else {
                          await handleLookupLiveTicker(match.symbol);
                        }
                        setSnapshotHasSelection(true);
                      }}
                      onOpenSearch={() => setGlobalSearchOpen(true)}
                      onOpenWorkspaceSearch={() => {
                        if (activeWorkspace === 'indian_stocks' || activeWorkspace === 'global_stocks') setSearchOpen(true);
                        else setGlobalSearchOpen(true);
                      }}
                      onRemoveEquity={handleRemoveEquity}
                      onRemoveFund={handleRemoveFund}
                      onRemoveCrypto={handleRemoveToken}
                      onOpenPriceChart={(sym) => {
                        const eq = [...inTickers, ...globalTickers].find((t) => t.symbol.toUpperCase() === sym.toUpperCase());
                        if (eq) return setChartModalTicker(eq);
                        const cr = cryptoList.find((c) => c.symbol.toUpperCase() === sym.toUpperCase());
                        if (cr) {
                          setChartModalTicker({
                            ...SEED_GLOBAL_TICKERS[0],
                            symbol: cr.symbol,
                            name: cr.name,
                            exchange: 'CRYPTO',
                            currency: cr.currency,
                            currencySymbol: cr.currencySymbol,
                            spotPrice: cr.spotPrice,
                            dayChangePct: cr.dayChangePct,
                            week52High: cr.week52High,
                            week52Low: cr.week52Low,
                          });
                        }
                      }}
                      hasRemovedSeeds={
                        activeWorkspace === 'mutual_funds'
                          ? mfState.removedSeedIds.length > 0
                          : activeWorkspace === 'crypto'
                            ? cryptoState.removedSeedSymbols.length > 0
                            : currentEqState.removedSeedSymbols.length > 0
                      }
                      onRestoreDefaults={() => {
                        if (activeWorkspace === 'mutual_funds') setMfState((p) => ({ ...p, removedSeedIds: [] }));
                        else if (activeWorkspace === 'crypto') setCryptoState((p) => ({ ...p, removedSeedSymbols: [] }));
                        else setCurrentEqState((p) => ({ ...p, removedSeedSymbols: [] }));
                      }}
                      onShowOverview={() => setSnapshotHasSelection(false)}
                      isTracked={wsStore.isFavorite(activeInstrumentId)}
                      onToggleWatchlist={() =>
                        wsStore.toggleFavorite({
                          id: activeInstrumentId,
                          symbol: activeInstrumentSymbol,
                          name: activeInstrumentName,
                          assetClass: activeWorkspace,
                          addedAt: new Date().toISOString(),
                        })
                      }
                      onShare={() => void handleShareModel()}
                      shareCopied={shareCopied}
                      onOpenTerminal={() => {
                        setSnapshotHasSelection(true);
                        setExperienceMode('terminal');
                      }}
                      onOpenAnalysisTool={(tab) => {
                        setSnapshotHasSelection(true);
                        setTerminalEquityTab('valuation');
                        setAnalysisSubTab(tab);
                        setExperienceMode('terminal');
                      }}
                      onOpenAllNews={() => setActiveTab('news')}
                      onRefreshLive={async () => {
                        setRefreshingSnapshot(true);
                        try {
                          if (activeWorkspace === 'mutual_funds') {
                            const live = await fetchMutualFundDetail(activeFund.id);
                            handleAddOrUpdateFund({ ...live, isSeed: activeFund.isSeed });
                          } else if (activeWorkspace === 'crypto') {
                            const live = await fetchLiveCrypto(activeCrypto.symbol);
                            handleAddOrUpdateToken({ ...live, isSeed: activeCrypto.isSeed });
                          } else {
                            const { ticker: live, source } = await fetchLiveTicker(activeTicker.symbol);
                            if (source === 'live') {
                              const setter = isIndianSymbol(live.symbol) ? setInState : setGlobalState;
                              setter((prev) => ({
                                ...prev,
                                customTickers: [{ ...live, isSeed: activeTicker.isSeed }, ...prev.customTickers.filter((t) => t.symbol.toUpperCase() !== live.symbol.toUpperCase())],
                              }));
                            }
                          }
                        } catch {
                          // Ignore
                        } finally {
                          setRefreshingSnapshot(false);
                        }
                      }}
                      refreshingLive={refreshingSnapshot}
                    />
                  ) : activeWorkspace === 'mutual_funds' ? (
                    <MutualFundWorkspace
                      activeId={mfState.activeId}
                      customFunds={mfState.customFunds}
                      removedSeedIds={mfState.removedSeedIds}
                      ephemeralFund={ephemeralFund}
                      sipById={mfState.sipById}
                      assumptionsCollapsed={assumptionsCollapsed}
                      onToggleAssumptionsCollapsed={() => setAssumptionsCollapsed((p) => !p)}
                      watchlistPinned={watchlistPinned}
                      onToggleWatchlistPinned={() => setWatchlistPinned((p) => !p)}
                      isStarred={wsStore.isFavorite(activeFund.id)}
                      onToggleStar={() =>
                        wsStore.toggleFavorite({ id: activeFund.id, symbol: activeFund.symbol, name: activeFund.name, assetClass: 'mutual_funds', addedAt: new Date().toISOString() })
                      }
                      onSelectFund={(id) => {
                        setEphemeralFund(null);
                        setMfState((p) => ({ ...p, activeId: id }));
                      }}
                      onAddOrUpdateFund={handleAddOrUpdateFund}
                      onRemoveFund={handleRemoveFund}
                      onRestoreDefaults={() => setMfState((p) => ({ ...p, removedSeedIds: [] }))}
                      onUpdateSip={(id, patch) =>
                        setMfState((p) => ({ ...p, sipById: { ...p.sipById, [id]: { ...(p.sipById[id] || {}), ...patch } as SipAssumptions } }))
                      }
                      onResetSip={(id) =>
                        setMfState((p) => {
                          const next = { ...p.sipById };
                          delete next[id];
                          return { ...p, sipById: next };
                        })
                      }
                      onOpenAllNews={() => setActiveTab('news')}
                      onOpenEquitySymbol={(sym) => handleNavigateFromNews(sym)}
                      onLaunchVirtual={(sym, modeIndex) => {
                        sessionStorage.setItem('virtualEntry', `${modeIndex}|${sym}`);
                        setActiveTab('portfolio');
                      }}
                      searchOpen={searchOpen}
                      onSetSearchOpen={setSearchOpen}
                      hideInspectorHeader={showDesktopInspector}
                    />
                  ) : activeWorkspace === 'crypto' ? (
                    <CryptoWorkspace
                      activeSymbol={cryptoState.activeSymbol}
                      customTokens={cryptoState.customTokens}
                      removedSeedSymbols={cryptoState.removedSeedSymbols}
                      ephemeralToken={ephemeralToken}
                      assumptionsBySymbol={cryptoState.assumptionsBySymbol}
                      assumptionsCollapsed={assumptionsCollapsed}
                      onToggleAssumptionsCollapsed={() => setAssumptionsCollapsed((p) => !p)}
                      watchlistPinned={watchlistPinned}
                      onToggleWatchlistPinned={() => setWatchlistPinned((p) => !p)}
                      isStarred={wsStore.isFavorite(activeCrypto.symbol)}
                      onToggleStar={() =>
                        wsStore.toggleFavorite({ id: activeCrypto.symbol, symbol: activeCrypto.symbol, name: activeCrypto.name, assetClass: 'crypto', addedAt: new Date().toISOString() })
                      }
                      onSelectToken={(sym) => {
                        setEphemeralToken(null);
                        setCryptoState((p) => ({ ...p, activeSymbol: sym }));
                      }}
                      onAddOrUpdateToken={handleAddOrUpdateToken}
                      onRemoveToken={handleRemoveToken}
                      onRestoreDefaults={() => setCryptoState((p) => ({ ...p, removedSeedSymbols: [] }))}
                      onUpdateAssumptions={(sym, patch) =>
                        setCryptoState((p) => ({ ...p, assumptionsBySymbol: { ...p.assumptionsBySymbol, [sym]: { ...(p.assumptionsBySymbol[sym] || {}), ...patch } as CryptoAssumptions } }))
                      }
                      onResetAssumptions={(sym) =>
                        setCryptoState((p) => {
                          const next = { ...p.assumptionsBySymbol };
                          delete next[sym];
                          return { ...p, assumptionsBySymbol: next };
                        })
                      }
                      onOpenPriceChart={(token) =>
                        setChartModalTicker({
                          ...SEED_GLOBAL_TICKERS[0],
                          symbol: token.symbol,
                          name: token.name,
                          exchange: 'CRYPTO',
                          currency: token.currency,
                          currencySymbol: token.currencySymbol,
                          spotPrice: token.spotPrice,
                          dayChangePct: token.dayChangePct,
                          week52High: token.week52High,
                          week52Low: token.week52Low,
                        })
                      }
                      onOpenAllNews={() => setActiveTab('news')}
                      searchOpen={searchOpen}
                      onSetSearchOpen={setSearchOpen}
                      hideInspectorHeader={showDesktopInspector}
                    />
                  ) : (
                    <>
                      {returnToTicker ? (
                        <div className="border-b border-[var(--border-divider)] px-3 py-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setReturnToTicker(false);
                              setActiveTab('news');
                            }}
                            className="axiom-btn axiom-btn-secondary h-7 text-[11px]"
                          >
                            ← Back to Ticker
                          </button>
                        </div>
                      ) : null}
                      <TerminalEquityView
                        isGlobalEquity={isGlobalEquity}
                        allTickers={allTickers}
                        activeTicker={activeTicker}
                        activeAssumptions={activeAssumptions}
                        activeWacc={activeWacc}
                        activeOverrides={activeOverrides}
                        valuation={valuation}
                        rippleYearIndex={rippleYearIndex}
                        terminalTab={terminalEquityTab}
                        onSelectTerminalTab={setTerminalEquityTab}
                        analysisSubTab={analysisSubTab}
                        onSelectAnalysisSubTab={setAnalysisSubTab}
                        assumptionsCollapsed={assumptionsCollapsed}
                        onToggleAssumptionsCollapsed={() => setAssumptionsCollapsed((p) => !p)}
                        watchlistPinned={watchlistPinned}
                        onToggleWatchlistPinned={() => setWatchlistPinned((p) => !p)}
                        isStarred={wsStore.isFavorite(activeTicker.symbol)}
                        onToggleStar={() =>
                          wsStore.toggleFavorite({ id: activeTicker.symbol, symbol: activeTicker.symbol, name: activeTicker.name, assetClass: activeWorkspace, exchange: activeTicker.exchange, addedAt: new Date().toISOString() })
                        }
                        hasRemovedSeeds={currentEqState.removedSeedSymbols.length > 0}
                        onRestoreDefaults={() => setCurrentEqState((p) => ({ ...p, removedSeedSymbols: [] }))}
                        scenarioState={activeScenarioState}
                        onChangeScenarioState={updateScenarioState}
                        sensitivityConfig={activeSensitivityConfig}
                        onChangeSensitivityConfig={updateSensitivityConfig}
                        onResetSensitivityConfig={resetSensitivityConfig}
                        tornadoShocks={activeTornadoShocks}
                        onChangeTornadoShocks={updateTornadoShocks}
                        onResetTornadoShocks={resetTornadoShocks}
                        onSelectTicker={(sym) => {
                          setEphemeralTicker(null);
                          setCurrentEqState((p) => ({ ...p, activeSymbol: sym }));
                        }}
                        onRemoveTicker={(sym) => {
                          const found = allTickers.find((t) => t.symbol.toUpperCase() === sym.toUpperCase());
                          if (found) handleRemoveEquity(found);
                        }}
                        onOpenPriceChart={(ticker) => setChartModalTicker(ticker)}
                        onOpenSearch={() => setSearchOpen(true)}
                        onOpenAllNews={() => setActiveTab('news')}
                        onChangeAssumptions={updateAssumptions}
                        onChangeWacc={updateWacc}
                        onResetTickerDefaults={handleResetTickerDefaults}
                        onChangeHorizon={(horizonYears) => updateAssumptions({ horizonYears })}
                        onSetOverride={handleSetOverride}
                        onReplaceOverrides={handleReplaceOverrides}
                        onResetOverrides={handleResetOverrides}
                        customPeerSymbols={currentEqState.customPeersBySymbol?.[activeTicker.symbol]}
                        onChangeCustomPeers={(nextSymbols) =>
                          setCurrentEqState((prev) => {
                            const nextMap = { ...(prev.customPeersBySymbol || {}) };
                            if (nextSymbols === null) delete nextMap[activeTicker.symbol];
                            else nextMap[activeTicker.symbol] = nextSymbols;
                            return { ...prev, customPeersBySymbol: nextMap };
                          })
                        }
                        onPeersHydrated={(symbol, peers: PeerMultiple[]) => {
                          const symUpper = symbol.toUpperCase();
                          const targetIsIn = isIndianSymbol(symUpper);
                          const setter = targetIsIn ? setInState : setGlobalState;
                          setter((prev) => {
                            const base =
                              prev.customTickers.find((t) => t.symbol.toUpperCase() === symUpper) ||
                              (targetIsIn ? SEED_INDIAN_TICKERS : SEED_GLOBAL_TICKERS).find((t) => t.symbol.toUpperCase() === symUpper);
                            if (!base) return prev;
                            return {
                              ...prev,
                              customTickers: [
                                { ...base, peers, provenance: base.provenance ? { ...base.provenance, hasSyntheticPeers: false } : undefined },
                                ...prev.customTickers.filter((t) => t.symbol.toUpperCase() !== symUpper),
                              ],
                            };
                          });
                        }}
                        onOpenPeerValuation={(sym) => {
                          void handleLookupLiveTicker(sym).then(() => setTerminalEquityTab('overview')).catch(() => {});
                        }}
                        density={wsStore.prefs.density}
                        focusMode={focusMode}
                        onToggleFocusMode={() => setFocusMode((p) => !p)}
                        savedModels={wsStore.savedModels}
                        onSaveNewModel={(name, desc, isPreferred) =>
                          wsStore.saveNewModel({
                            ticker: activeTicker,
                            name,
                            description: desc,
                            assumptions: activeAssumptions,
                            waccInputs: activeWacc,
                            overrides: activeOverrides,
                            valuation,
                            isPreferred,
                          })
                        }
                        onUpdateModelVersion={(modelId, note) =>
                          wsStore.updateModelNewVersion(modelId, {
                            assumptions: activeAssumptions,
                            waccInputs: activeWacc,
                            overrides: activeOverrides,
                            valuation,
                            spotPrice: activeTicker.spotPrice,
                            note,
                          })
                        }
                        onLoadModel={handleLoadSavedModel}
                        onRenameModel={wsStore.renameSavedModel}
                        onDuplicateModel={wsStore.duplicateSavedModel}
                        onSetPreferredModel={wsStore.setPreferredModel}
                        onToggleArchiveModel={wsStore.toggleArchiveModel}
                        onDeleteModel={wsStore.deleteSavedModel}
                        researchProfile={wsStore.getResearchProfile(activeTicker.symbol)}
                        activityEvents={wsStore.activity}
                        linkedNotes={linkedNotesForActive}
                        onCreateNoteForAsset={() => handleCreateNoteForAsset()}
                        onOpenNoteById={(noteId) => {
                          setSelectedNoteId(noteId);
                          setActiveTab('notes');
                        }}
                        onOpenCalendar={() => setActiveTab('calendar')}
                        onLaunchSimulation={(sym) => {
                          sessionStorage.setItem('virtualEntry', `1|${sym}`);
                          setActiveTab('portfolio');
                        }}
                        showCompactBanner={!showDesktopInspector}
                      />
                    </>
                  )}
                </main>
              </div>
            </div>
          </div>

          {/* Mobile/Tablet Secondary Sidebar Drawer */}
          <AnimatePresence>
            {mobileSidebarDrawerOpen ? (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setMobileSidebarDrawerOpen(false)}
                  className="fixed inset-0 z-40 bg-black/45 lg:hidden"
                />
                <motion.aside
                  role="dialog"
                  aria-modal="true"
                  aria-label="Watchlists and workspace sidebar"
                  initial={{ x: '-100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '-100%' }}
                  transition={{ duration: 0.18 }}
                  className="fixed inset-y-0 left-0 z-50 flex w-[min(300px,86vw)] flex-col border-r border-[var(--border-divider)] bg-[var(--bg-sidebar)] shadow-2xl lg:hidden"
                >
                  <div className="flex justify-end border-b border-[var(--border-divider)] p-1.5">
                    <button type="button" onClick={() => setMobileSidebarDrawerOpen(false)} className="axiom-icon-btn" aria-label="Close sidebar drawer">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="min-h-0 flex-1 overflow-hidden">{secondarySidebarElement}</div>
                </motion.aside>
              </>
            ) : null}
          </AnimatePresence>

          {/* Mobile/Tablet Asset Inspector Drawer */}
          <AnimatePresence>
            {mobileInspectorDrawerOpen && showTerminalShell ? (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setMobileInspectorDrawerOpen(false)}
                  className="fixed inset-0 z-40 bg-black/45 xl:hidden"
                />
                <motion.aside
                  role="dialog"
                  aria-modal="true"
                  aria-label="Asset inspector"
                  initial={{ x: '100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '100%' }}
                  transition={{ duration: 0.18 }}
                  className="fixed inset-y-0 right-0 z-50 flex w-[min(330px,90vw)] flex-col border-l border-[var(--border-divider)] bg-[var(--bg-panel)] shadow-2xl xl:hidden"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border-divider)] px-3 py-2">
                    <span className="text-[12.5px] font-semibold">Asset details</span>
                    <button type="button" onClick={() => setMobileInspectorDrawerOpen(false)} className="axiom-icon-btn" aria-label="Close inspector">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="min-h-0 flex-1 overflow-hidden">{assetInspectorElement}</div>
                </motion.aside>
              </>
            ) : null}
          </AnimatePresence>

          {/* Copilot Drawer (Equity Terminal) */}
          {isEquityTerminal ? (
            <CopilotDrawer
              open={copilotOpen}
              onClose={() => setCopilotOpen(false)}
              ticker={activeTicker}
              assumptions={activeAssumptions}
              waccInputs={activeWacc}
              overrides={activeOverrides}
              valuation={valuation}
              scenarioState={activeScenarioState}
              tornadoShocks={activeTornadoShocks}
              onApplyPatch={updateAssumptions}
              onOpenPriceChart={(ticker) => setChartModalTicker(ticker)}
            />
          ) : null}

          {/* Alert Center Drawer */}
          <AlertCenterDrawer
            open={alertsDrawerOpen}
            rules={alertRules}
            history={alertHistory}
            prefill={alertPrefill}
            browserNotifications={false}
            onToggleBrowserNotifications={() => {}}
            onSaveRule={(rule) =>
              setAlertRules((prev) => {
                const exists = prev.some((r) => r.id === rule.id);
                return exists ? prev.map((r) => (r.id === rule.id ? rule : r)) : [rule, ...prev];
              })
            }
            onToggleRule={(id) =>
              setAlertRules((prev) => prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)))
            }
            onDeleteRule={(id) => setAlertRules((prev) => prev.filter((r) => r.id !== id))}
            onMarkAllRead={() => setAlertHistory((prev) => prev.map((e) => ({ ...e, read: true })))}
            onClose={() => setAlertsDrawerOpen(false)}
          />

          {/* Global Command Palette (Ctrl+K / Cmd+K) */}
          <GlobalCommandPalette
            open={globalSearchOpen}
            onClose={() => setGlobalSearchOpen(false)}
            savedAssets={globalSavedAssets}
            watchlists={wsStore.watchlists}
            notes={wsStore.notes}
            savedModels={wsStore.savedModels}
            recentCommands={wsStore.prefs.recentCommands}
            onRecordCommand={wsStore.recordRecentCommand}
            onSelectSavedAsset={(item) =>
              handleOpenInstrumentRef({ id: item.id, symbol: item.symbol, name: item.name, assetClass: item.workspace, addedAt: '' })
            }
            onSelectLiveAsset={async (match: GlobalLiveMatch) => {
              if (match.workspace === 'crypto') {
                const t = await fetchLiveCrypto(match.symbol);
                handleAddOrUpdateToken(t);
                setCryptoState((p) => ({ ...p, activeSymbol: t.symbol }));
                setActiveWorkspace('crypto');
              } else if (match.workspace === 'mutual_funds') {
                const d = await fetchMutualFundDetail(match.id);
                handleAddOrUpdateFund(d);
                setMfState((p) => ({ ...p, activeId: d.id }));
                setActiveWorkspace('mutual_funds');
              } else {
                await handleLookupLiveTicker(match.symbol);
              }
              setActiveTab('dcf');
              setSnapshotHasSelection(true);
            }}
            onSelectWatchlist={(wl) => {
              wsStore.setActiveWatchlistId(wl.id);
              if (wl.items[0]) handleOpenInstrumentRef(wl.items[0], wl.id);
            }}
            onSelectNote={(n) => {
              setSelectedNoteId(n.id);
              setActiveTab('notes');
            }}
            onSelectModel={handleLoadSavedModel}
            commands={commandActions}
          />

          {/* Watchlist Editor & Smart Watchlist Modals */}
          <WatchlistEditorModal
            key={editingWl?.id || (wlModalOpen ? 'new' : 'closed')}
            open={wlModalOpen}
            editing={editingWl}
            onClose={() => setWlModalOpen(false)}
            onSave={({ name, description, icon }) => {
              if (editingWl) wsStore.editWatchlist(editingWl.id, name, description, icon);
              else wsStore.createNamedWatchlist(name, { description, icon });
            }}
          />

          <SmartWatchlistBuilderModal
            open={smartBuilderOpen}
            watchlists={wsStore.watchlists}
            onClose={() => setSmartBuilderOpen(false)}
            onSave={(swl) => wsStore.saveSmartWatchlist(swl)}
            onUseTemplate={(tpl) => {
              const created = wsStore.addSmartWatchlistFromTemplate(tpl);
              setActiveScreenerSwl(created);
            }}
          />

          <SmartScreenerModal
            smartWatchlist={activeScreenerSwl}
            summary={activeScreenerSwl ? smartSummaries[activeScreenerSwl.id] || null : null}
            onClose={() => setActiveScreenerSwl(null)}
            onDelete={wsStore.removeSmartWatchlist}
            onOpenInstrument={(item) => handleOpenInstrumentRef(item)}
          />

          <WatchlistContextMenu
            state={wlContextMenu}
            watchlists={wsStore.watchlists}
            onClose={() => setWlContextMenu(null)}
            onOpenTerminal={(item) => {
              setExperienceMode('terminal');
              handleOpenInstrumentRef(item);
            }}
            onOpenSnapshot={(item) => {
              setExperienceMode('snapshot');
              handleOpenInstrumentRef(item);
            }}
            onAddToWatchlist={wsStore.addToWatchlist}
            onMoveToWatchlist={wsStore.moveBetweenWatchlists}
            onAddNote={(item) => handleCreateNoteForAsset(item)}
            onCreateAlert={(item) => handleOpenAlertsForSymbol(item.symbol)}
            onOpenVirtual={(item, intent) => {
              sessionStorage.setItem('virtualEntry', `${intent}|${item.symbol}`);
              setActiveTab('portfolio');
            }}
            onRemove={wsStore.removeFromWatchlist}
          />

          <input
            ref={wlImportInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              void file.text().then((txt) => {
                try {
                  const wl = parseWatchlistImport(txt);
                  wsStore.importWatchlistObject(wl);
                } catch (err) {
                  window.alert(err instanceof Error ? err.message : 'Invalid watchlist JSON.');
                }
              });
              e.target.value = '';
            }}
          />

          <PriceHistoryModal
            ticker={chartModalTicker}
            fairValuePerShare={
              chartModalTicker && isEquityTerminal && chartModalTicker.symbol === activeTicker.symbol
                ? valuation.bridge.intrinsicPerShare
                : null
            }
            onClose={() => setChartModalTicker(null)}
            onOpenAsset={activeTab === 'news' ? handleNavigateFromNews : undefined}
          />

          {isEquityTerminal ? (
            <SearchModal
              open={searchOpen}
              onClose={() => setSearchOpen(false)}
              scope={isGlobalEquity ? 'global' : 'in'}
              tickers={allTickers}
              activeSymbol={activeTicker.symbol}
              hasRemovedSeeds={currentEqState.removedSeedSymbols.length > 0}
              onRestoreDefaults={() => setCurrentEqState((prev) => ({ ...prev, removedSeedSymbols: [] }))}
              onSelectExisting={(sym) => {
                setSnapshotHasSelection(true);
                setCurrentEqState((prev) => ({ ...prev, activeSymbol: sym }));
              }}
              onLookupLiveTicker={async (sym) => {
                await handleLookupLiveTicker(sym);
                setSnapshotHasSelection(true);
              }}
            />
          ) : null}

          <FormulaPreviewModal
            open={formulaModalOpen}
            onClose={() => setFormulaModalOpen(false)}
            ticker={activeTicker}
            assumptions={activeAssumptions}
            waccInputs={activeWacc}
            valuation={valuation}
          />

          <SettingsResetModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            onResetAll={handleResetAll}
            customTickerCount={inState.customTickers.length + globalState.customTickers.length}
            overrideCount={totalOverridesCount}
          />

          {/* About Modal */}
          {aboutOpen ? (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setAboutOpen(false)}>
              <div className="w-full max-w-sm rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Info className="h-4 w-4 text-[var(--ink-primary)]" />
                    <h3 className="text-[14px] font-semibold">AXIOM {APP_VERSION_LABEL}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAboutOpen(false)}
                    aria-label="Close about dialog"
                    className="axiom-icon-btn"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-2 text-[12px] leading-relaxed text-[var(--ink-secondary)]">
                  UI 2.0 &amp; Personal Research Workspace — local-first multi-asset valuation terminal with custom &amp; smart watchlists, persistent asset inspector, rich research notes, saved DCF models, and spreadsheet-grade historical tables.
                </p>
                <div className="mt-3 text-[11px] text-[var(--ink-muted)]">
                  Zero paid API keys · Private data stays on this device
                </div>
              </div>
            </div>
          ) : null}

          {/* Waking Engine Subtle Pill */}
          {isWakingEngine ? (
            <div className="fixed bottom-4 right-4 z-50 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 py-1.5 font-mono text-[11px] text-[var(--ink-primary)] shadow-lg">
              Connecting market feed...
            </div>
          ) : null}

          {/* Toasts */}
          <AnimatePresence>
            {undoToast ? (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3.5 py-2 text-[12px] shadow-xl"
              >
                <span className="text-[var(--ink-secondary)]">
                  Removed{' '}
                  <strong className="text-[var(--ink-primary)]">
                    {undoToast.kind === 'mutual_funds'
                      ? undoToast.fund.name.slice(0, 24)
                      : undoToast.kind === 'crypto'
                        ? undoToast.token.symbol
                        : undoToast.ticker.symbol}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={handleUndoRemove}
                  className="axiom-btn axiom-btn-primary h-7 px-2.5 text-[11px]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Undo</span>
                </button>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </LearnContext.Provider>
    </MotionConfig>
  );
}

export default App;
