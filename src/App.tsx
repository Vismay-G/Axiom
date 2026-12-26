import { Check, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { lazy, Suspense } from 'react';
import { ticker as portfolioTicker } from './portfolio/model';
const Portfolio = lazy(() => import('./portfolio/Portfolio'));
const CalendarWorkspace = lazy(() => import('./components/calendar/CalendarWorkspace'));
import { CopilotDrawer } from './components/CopilotDrawer';
import { CryptoWorkspace } from './components/CryptoWorkspace';
import { FormulaPreviewModal } from './components/FormulaPreviewModal';
import {
  GlobalSearchModal,
  type GlobalLiveMatch,
  type GlobalSavedAsset,
} from './components/GlobalSearchModal';
import { LeftIconRail } from './components/LeftIconRail';
import { GlobalTickerStrip } from './components/ticker/GlobalTickerStrip';
import {
  loadTickerPrefs,
  saveTickerPrefs,
  TickerWorkspace,
} from './components/ticker/TickerWorkspace';
import { cachedFetchJson } from './intelligence/requestManager';
import type { MarketIntelPayload, TickerStripConfig } from './intelligence/types';
import { MutualFundWorkspace } from './components/MutualFundWorkspace';
import { PriceHistoryModal } from './components/PriceHistoryModal';
import { SearchModal } from './components/SearchModal';
import { SettingsResetModal } from './components/SettingsResetModal';
import { TopCommandBar } from './components/TopCommandBar';
import { WorkspaceSwitcher } from './components/WorkspaceSwitcher';
import { LearnContext } from './context/LearnContext';
import { TerminalEquityView } from './terminal/TerminalEquityView';
import { useBackClose } from './hooks/useBackClose';
import { usePwaInstall } from './hooks/usePwaInstall';
import { SEED_CRYPTO_TOKENS } from './data/seedCrypto';
import { SEED_MUTUAL_FUNDS } from './data/seedMutualFunds';
import {
  SEED_GLOBAL_TICKERS,
  SEED_INDIAN_TICKERS,
} from './data/seedTickers';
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

type UndoToastState =
  | { kind: 'indian_stocks' | 'global_stocks'; ticker: TickerProfile; wasActive: boolean }
  | { kind: 'mutual_funds'; fund: MutualFundProfile; wasActive: boolean }
  | { kind: 'crypto'; token: CryptoProfile; wasActive: boolean };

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
    meta.setAttribute('content', mode === 'dark' ? '#18181B' : '#FFFFFF');
  }
}

export function App() {
  useEffect(()=>{void import('./portfolio/catchup').then(m=>m.catchUp()).catch(()=>undefined)},[]);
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

  const [theme, setTheme] = useState<ThemeMode>(initialPrefs.theme);
  const { canInstall: canInstallApp, promptInstall: handleInstallApp } =
    usePwaInstall();
  const [experienceMode, setExperienceMode] = useState<ExperienceMode>(
    () => initialShared?.experience ?? initialPrefs.experienceMode,
  );
  const [snapshotHasSelection, setSnapshotHasSelection] = useState<boolean>(
    () => Boolean(initialShared) || initialPrefs.snapshotHasSelection,
  );
  const [desktopSidebarExpanded, setDesktopSidebarExpanded] = useState<boolean>(
    initialPrefs.sidebarExpanded,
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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [refreshingSnapshot, setRefreshingSnapshot] = useState(false);
  const refreshedEquityRef = useRef<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<AppTab>('dcf');
  const [visitedPortfolio, setVisitedPortfolio] = useState(false);
  const [returnToTicker, setReturnToTicker] = useState(false);
  const [isReplayActive, setIsReplayActive] = useState(false);
  const [stripConfig, setStripConfig] = useState<TickerStripConfig>(() => loadTickerPrefs().strip);
  const [stripIntel, setStripIntel] = useState<MarketIntelPayload | null>(null);
  useEffect(() => {
    if (activeTab === 'portfolio') setVisitedPortfolio(true);
    if (activeTab === 'news') setReturnToTicker(false);
  }, [activeTab]);
  useEffect(() => {
    if (!stripConfig.enabled || isReplayActive || stripIntel) return;
    void cachedFetchJson<MarketIntelPayload>('intel:overview:', '/api/market-intel?mode=overview', {
      provider: 'market-intel',
      ttlMs: 180_000,
    })
      .then((res) => setStripIntel(res.data))
      .catch(() => {});
  }, [stripConfig.enabled, isReplayActive, stripIntel]);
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

  // 2. Isolated Foreign/Global Stocks State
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
        SEED_CRYPTO_TOKENS.find(
          (t) => t.symbol.toUpperCase() === targetSym,
        ) || SEED_CRYPTO_TOKENS[0];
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
  const [copilotOpen, setCopilotOpen] = useState<boolean>(false);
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
  const [backendStatus, setBackendStatus] = useState<{
    online: boolean;
    latencyMs: number | null;
  }>({ online: false, latencyMs: null });

  // Persist global prefs and each isolated workspace separately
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
      sidebarExpanded: desktopSidebarExpanded,
      assumptionsCollapsed,
      watchlistPinned,
    });
  }, [
    theme,
    activeWorkspace,
    experienceMode,
    snapshotHasSelection,
    desktopSidebarExpanded,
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

  // Derived equity workspace context (for Indian Stocks or Foreign Stocks)
  const isGlobalEquity = activeWorkspace === 'global_stocks';
  const currentEqState = isGlobalEquity ? globalState : inState;
  const setCurrentEqState = isGlobalEquity ? setGlobalState : setInState;
  const currentEqSeeds = isGlobalEquity ? SEED_GLOBAL_TICKERS : SEED_INDIAN_TICKERS;

  const inTickers = useMemo(
    () =>
      deriveEquityList(
        SEED_INDIAN_TICKERS,
        inState.customTickers,
        inState.removedSeedSymbols,
      ),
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
    () =>
      evaluateTicker(
        activeTicker,
        activeAssumptions,
        activeWacc,
        activeOverrides,
      ),
    [activeTicker, activeAssumptions, activeWacc, activeOverrides],
  );

  const activeScenarioState = useMemo<AssetScenarioState>(() => {
    const saved = currentEqState.scenariosBySymbol?.[activeTicker.symbol];
    if (saved) return saved;
    return createInitialScenarioState(
      activeAssumptions,
      activeWacc,
      valuation.methodology,
    );
  }, [
    currentEqState.scenariosBySymbol,
    activeTicker.symbol,
    activeAssumptions,
    activeWacc,
    valuation.methodology,
  ]);

  const activeSensitivityConfig = useMemo<AdvancedSensitivityConfig>(() => {
    const saved = currentEqState.sensitivityConfigBySymbol?.[activeTicker.symbol];
    const baseCfg =
      saved ??
      createDefaultSensitivityConfig(
        valuation.methodology,
        activeAssumptions.terminalMethod,
      );
    return sanitizeSensitivityConfig(
      baseCfg,
      valuation.methodology,
      activeAssumptions.terminalMethod,
    );
  }, [
    currentEqState.sensitivityConfigBySymbol,
    activeTicker.symbol,
    valuation.methodology,
    activeAssumptions.terminalMethod,
  ]);

  const activeTornadoShocks = useMemo<TornadoShockMap>(() => {
    const saved = currentEqState.tornadoShocksBySymbol?.[activeTicker.symbol];
    return (
      saved ??
      getDefaultTornadoShocks(
        valuation.methodology,
        activeAssumptions.terminalMethod,
      )
    );
  }, [
    currentEqState.tornadoShocksBySymbol,
    activeTicker.symbol,
    valuation.methodology,
    activeAssumptions.terminalMethod,
  ]);

  const updateScenarioState = useCallback(
    (next: AssetScenarioState) => {
      const sym = activeTicker.symbol;
      setCurrentEqState((prev) => ({
        ...prev,
        scenariosBySymbol: {
          ...(prev.scenariosBySymbol || {}),
          [sym]: next,
        },
      }));
    },
    [activeTicker.symbol, setCurrentEqState],
  );

  const updateSensitivityConfig = useCallback(
    (next: AdvancedSensitivityConfig) => {
      const sym = activeTicker.symbol;
      setCurrentEqState((prev) => ({
        ...prev,
        sensitivityConfigBySymbol: {
          ...(prev.sensitivityConfigBySymbol || {}),
          [sym]: next,
        },
      }));
    },
    [activeTicker.symbol, setCurrentEqState],
  );

  const resetSensitivityConfig = useCallback(() => {
    const sym = activeTicker.symbol;
    setCurrentEqState((prev) => {
      const nextMap = { ...(prev.sensitivityConfigBySymbol || {}) };
      delete nextMap[sym];
      return { ...prev, sensitivityConfigBySymbol: nextMap };
    });
  }, [activeTicker.symbol, setCurrentEqState]);

  const updateTornadoShocks = useCallback(
    (next: TornadoShockMap) => {
      const sym = activeTicker.symbol;
      setCurrentEqState((prev) => ({
        ...prev,
        tornadoShocksBySymbol: {
          ...(prev.tornadoShocksBySymbol || {}),
          [sym]: next,
        },
      }));
    },
    [activeTicker.symbol, setCurrentEqState],
  );

  const resetTornadoShocks = useCallback(() => {
    const sym = activeTicker.symbol;
    setCurrentEqState((prev) => {
      const nextMap = { ...(prev.tornadoShocksBySymbol || {}) };
      delete nextMap[sym];
      return { ...prev, tornadoShocksBySymbol: nextMap };
    });
  }, [activeTicker.symbol, setCurrentEqState]);

  // Refs for rapid removal stale-closure safety across all 4 workspaces
  const inTickersRef = useRef<TickerProfile[]>(inTickers);
  const globalTickersRef = useRef<TickerProfile[]>(globalTickers);
  useEffect(() => {
    inTickersRef.current = inTickers;
  }, [inTickers]);
  useEffect(() => {
    globalTickersRef.current = globalTickers;
  }, [globalTickers]);

  const mfList = useMemo(() => {
    const removedSet = new Set(mfState.removedSeedIds.map((s) => s.toUpperCase()));
    const map = new Map<string, MutualFundProfile>();
    SEED_MUTUAL_FUNDS.forEach((f) => {
      if (!removedSet.has(f.id.toUpperCase())) {
        map.set(f.id.toUpperCase(), f);
      }
    });
    mfState.customFunds.forEach((f) => map.set(f.id.toUpperCase(), f));
    const list = Array.from(map.values());
    return list.length > 0 ? list : [SEED_MUTUAL_FUNDS[0]];
  }, [mfState.customFunds, mfState.removedSeedIds]);

  const mfListRef = useRef<MutualFundProfile[]>(mfList);
  useEffect(() => {
    mfListRef.current = mfList;
  }, [mfList]);

  const cryptoList = useMemo(() => {
    const removedSet = new Set(
      cryptoState.removedSeedSymbols.map((s) => s.toUpperCase()),
    );
    const map = new Map<string, CryptoProfile>();
    SEED_CRYPTO_TOKENS.forEach((t) => {
      if (!removedSet.has(t.symbol.toUpperCase())) {
        map.set(t.symbol.toUpperCase(), t);
      }
    });
    cryptoState.customTokens.forEach((t) => map.set(t.symbol.toUpperCase(), t));
    const list = Array.from(map.values());
    return list.length > 0 ? list : [SEED_CRYPTO_TOKENS[0]];
  }, [cryptoState.customTokens, cryptoState.removedSeedSymbols]);

  const cryptoListRef = useRef<CryptoProfile[]>(cryptoList);
  useEffect(() => {
    cryptoListRef.current = cryptoList;
  }, [cryptoList]);

  // Shared URL live-fetch on mount if non-seed (Equity, Mutual Funds, or Crypto)
  useEffect(() => {
    if (initialShared?.workspace === 'mutual_funds' && initialShared.fundId) {
      const targetId = initialShared.fundId;
      if (!mfList.some((f) => f.id.toUpperCase() === targetId.toUpperCase())) {
        void fetchMutualFundDetail(targetId, { onColdStart: setIsWakingEngine })
          .then((detail) => {
            setMfState((prev) => ({
              ...prev,
              activeId: detail.id,
              customFunds: [
                detail,
                ...prev.customFunds.filter(
                  (f) => f.id.toUpperCase() !== detail.id.toUpperCase(),
                ),
              ],
              sipById: initialShared.sipPatch
                ? {
                    ...prev.sipById,
                    [detail.id]: {
                      ...defaultSipAssumptions(detail),
                      ...initialShared.sipPatch,
                    },
                  }
                : prev.sipById,
            }));
          })
          .catch(() => {});
      }
      return;
    }

    if (initialShared?.workspace === 'crypto' && initialShared.cryptoSymbol) {
      const targetSym = initialShared.cryptoSymbol.toUpperCase();
      if (!cryptoList.some((c) => c.symbol.toUpperCase() === targetSym)) {
        void fetchLiveCrypto(targetSym, { onColdStart: setIsWakingEngine })
          .then((token) => {
            const baseAssump = initialShared.cryptoPatch?.scenario
              ? presetCryptoAssumptions(token, initialShared.cryptoPatch.scenario)
              : defaultCryptoAssumptions(token);
            setCryptoState((prev) => ({
              ...prev,
              activeSymbol: token.symbol,
              customTokens: [
                token,
                ...prev.customTokens.filter(
                  (t) => t.symbol.toUpperCase() !== token.symbol.toUpperCase(),
                ),
              ],
              assumptionsBySymbol: initialShared.cryptoPatch
                ? {
                    ...prev.assumptionsBySymbol,
                    [token.symbol]: {
                      ...baseAssump,
                      ...initialShared.cryptoPatch,
                    },
                  }
                : prev.assumptionsBySymbol,
            }));
          })
          .catch(() => {});
      }
      return;
    }

    if (!initialShared?.symbol) return;
    const symUpper = initialShared.symbol.toUpperCase();
    const isIn = isIndianSymbol(symUpper);
    const list = isIn ? inTickers : globalTickers;
    if (list.some((t) => t.symbol.toUpperCase() === symUpper)) return;

    const setter = isIn ? setInState : setGlobalState;
    void fetchLiveTicker(symUpper, { onColdStart: setIsWakingEngine })
      .then(({ ticker }) => {
        setter((prev) => ({
          ...prev,
          activeSymbol: ticker.symbol,
          customTickers: [
            ticker,
            ...prev.customTickers.filter(
              (t) => t.symbol.toUpperCase() !== ticker.symbol.toUpperCase(),
            ),
          ],
          assumptionsBySymbol: initialShared.assumptionsPatch
            ? {
                ...prev.assumptionsBySymbol,
                [ticker.symbol]: {
                  ...ticker.defaultAssumptions,
                  ...initialShared.assumptionsPatch,
                },
              }
            : prev.assumptionsBySymbol,
          waccBySymbol: initialShared.waccPatch
            ? {
                ...prev.waccBySymbol,
                [ticker.symbol]: {
                  ...ticker.defaultWacc,
                  ...initialShared.waccPatch,
                },
              }
            : prev.waccBySymbol,
        }));
      })
      .catch(() => {
        // Ignore offline
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void checkBackendHealth().then(setBackendStatus);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') ||
        (e.altKey && e.key.toLowerCase() === 'a')
      ) {
        e.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
      } else if (e.key === '/' && !isTyping && !searchOpen && !globalSearchOpen) {
        e.preventDefault();
        setGlobalSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, globalSearchOpen]);

  const scheduleUndoHide = useCallback(() => {
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
    }, 4000);
  }, []);

  // Equity updaters scoped cleanly to currentEqState
  const updateAssumptions = useCallback(
    (patch: Partial<DcfAssumptions>) => {
      const sym = activeTicker.symbol;
      const def = activeTicker.defaultAssumptions;
      setCurrentEqState((prev) => ({
        ...prev,
        assumptionsBySymbol: {
          ...prev.assumptionsBySymbol,
          [sym]: {
            ...def,
            ...(prev.assumptionsBySymbol[sym] || {}),
            ...patch,
          },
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
          [sym]: {
            ...def,
            ...(prev.waccBySymbol[sym] || {}),
            ...patch,
          },
        },
      }));
    },
    [activeTicker, setCurrentEqState],
  );

  const handleSetOverride = useCallback(
    (yearIndex: number, field: OverrideField, value: number) => {
      const sym = activeTicker.symbol;
      const key = buildOverrideKey(yearIndex, field);
      setCurrentEqState((prev) => ({
        ...prev,
        overridesBySymbol: {
          ...prev.overridesBySymbol,
          [sym]: {
            ...(prev.overridesBySymbol[sym] || {}),
            [key]: value,
          },
        },
      }));
      setRippleYearIndex(yearIndex);
      if (rippleTimerRef.current) {
        window.clearTimeout(rippleTimerRef.current);
      }
      rippleTimerRef.current = window.setTimeout(() => {
        setRippleYearIndex(null);
      }, 650);
    },
    [activeTicker.symbol, setCurrentEqState],
  );

  const handleReplaceOverrides = useCallback(
    (nextOverrides: ScheduleOverrides) => {
      const sym = activeTicker.symbol;
      setCurrentEqState((prev) => {
        const nextMap = { ...prev.overridesBySymbol };
        if (Object.keys(nextOverrides).length === 0) {
          delete nextMap[sym];
        } else {
          nextMap[sym] = nextOverrides;
        }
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
      const nextAssump = { ...prev.assumptionsBySymbol };
      const nextWacc = { ...prev.waccBySymbol };
      const nextOvr = { ...prev.overridesBySymbol };
      delete nextAssump[sym];
      delete nextWacc[sym];
      delete nextOvr[sym];
      return {
        ...prev,
        assumptionsBySymbol: nextAssump,
        waccBySymbol: nextWacc,
        overridesBySymbol: nextOvr,
      };
    });
  }, [activeTicker.symbol, setCurrentEqState]);

  const handleRemoveEquity = useCallback(
    (target: TickerProfile): boolean => {
      const kind = isGlobalEquity ? 'global_stocks' : 'indian_stocks';
      const ref = isGlobalEquity ? globalTickersRef : inTickersRef;
      const seeds = isGlobalEquity ? SEED_GLOBAL_TICKERS : SEED_INDIAN_TICKERS;
      const setter = isGlobalEquity ? setGlobalState : setInState;

      const currentList = ref.current;
      if (currentList.length <= 1) return false;
      const symUpper = target.symbol.toUpperCase();
      if (!currentList.some((t) => t.symbol.toUpperCase() === symUpper)) {
        return false;
      }

      const remaining = currentList.filter(
        (t) => t.symbol.toUpperCase() !== symUpper,
      );
      if (remaining.length === 0) return false;

      ref.current = remaining;
      let wasActive = false;

      setter((prev) => {
        wasActive = prev.activeSymbol.toUpperCase() === symUpper;
        const isSeed = seeds.some((s) => s.symbol.toUpperCase() === symUpper);
        return {
          ...prev,
          activeSymbol: wasActive ? remaining[0].symbol : prev.activeSymbol,
          removedSeedSymbols: isSeed
            ? prev.removedSeedSymbols.includes(symUpper)
              ? prev.removedSeedSymbols
              : [...prev.removedSeedSymbols, symUpper]
            : prev.removedSeedSymbols,
          customTickers: prev.customTickers.filter(
            (t) => t.symbol.toUpperCase() !== symUpper,
          ),
        };
      });

      setUndoToast({ kind, ticker: target, wasActive });
      scheduleUndoHide();
      return true;
    },
    [isGlobalEquity, scheduleUndoHide],
  );

  const handleChangeCustomPeers = useCallback(
    (nextSymbols: string[] | null) => {
      const sym = activeTicker.symbol;
      setCurrentEqState((prev) => {
        const nextMap = { ...(prev.customPeersBySymbol || {}) };
        if (nextSymbols === null) {
          delete nextMap[sym];
        } else {
          nextMap[sym] = nextSymbols;
        }
        return { ...prev, customPeersBySymbol: nextMap };
      });
    },
    [activeTicker.symbol, setCurrentEqState],
  );

  const handlePeersHydrated = useCallback(
    (symbol: string, peers: PeerMultiple[]) => {
      const symUpper = symbol.toUpperCase();
      const targetIsIn = isIndianSymbol(symUpper);
      const setter = targetIsIn ? setInState : setGlobalState;
      setter((prev) => {
        const existsCustom = prev.customTickers.find(
          (t) => t.symbol.toUpperCase() === symUpper,
        );
        const seedMatch = (
          targetIsIn ? SEED_INDIAN_TICKERS : SEED_GLOBAL_TICKERS
        ).find((t) => t.symbol.toUpperCase() === symUpper);
        const baseTicker = existsCustom || seedMatch;
        if (!baseTicker) return prev;
        // Avoid redundant state updates if peers already identical
        if (
          baseTicker.peers.length === peers.length &&
          baseTicker.peers.every((p, i) => p.ticker === peers[i]?.ticker && p.pe === peers[i]?.pe) &&
          !baseTicker.provenance?.hasSyntheticPeers
        ) {
          return prev;
        }
        const updated: TickerProfile = {
          ...baseTicker,
          peers,
          provenance: baseTicker.provenance
            ? { ...baseTicker.provenance, hasSyntheticPeers: false }
            : undefined,
        };
        return {
          ...prev,
          customTickers: [
            updated,
            ...prev.customTickers.filter((t) => t.symbol.toUpperCase() !== symUpper),
          ],
        };
      });
    },
    [],
  );

  const handleToggleEquityStar = useCallback(() => {
    const kind = isGlobalEquity ? 'global_stocks' : 'indian_stocks';
    const ref = isGlobalEquity ? globalTickersRef : inTickersRef;
    const seeds = isGlobalEquity ? SEED_GLOBAL_TICKERS : SEED_INDIAN_TICKERS;
    const setter = isGlobalEquity ? setGlobalState : setInState;
    const symUpper = activeTicker.symbol.toUpperCase();
    const currentlySaved = ref.current.some(
      (t) => t.symbol.toUpperCase() === symUpper,
    );

    if (currentlySaved) {
      if (ref.current.length <= 1) return;
      const remaining = ref.current.filter(
        (t) => t.symbol.toUpperCase() !== symUpper,
      );
      if (remaining.length === 0) return;
      ref.current = remaining;
      setEphemeralTicker(activeTicker);
      setter((prev) => {
        const isSeed = seeds.some((s) => s.symbol.toUpperCase() === symUpper);
        return {
          ...prev,
          removedSeedSymbols: isSeed
            ? prev.removedSeedSymbols.includes(symUpper)
              ? prev.removedSeedSymbols
              : [...prev.removedSeedSymbols, symUpper]
            : prev.removedSeedSymbols,
          customTickers: prev.customTickers.filter(
            (t) => t.symbol.toUpperCase() !== symUpper,
          ),
        };
      });
      setUndoToast({ kind, ticker: activeTicker, wasActive: true });
      scheduleUndoHide();
    } else {
      const isSeed = seeds.some((s) => s.symbol.toUpperCase() === symUpper);
      setEphemeralTicker(null);
      setter((prev) => ({
        ...prev,
        activeSymbol: activeTicker.symbol,
        removedSeedSymbols: isSeed
          ? prev.removedSeedSymbols.filter((s) => s.toUpperCase() !== symUpper)
          : prev.removedSeedSymbols,
        customTickers: isSeed
          ? prev.customTickers
          : [
              activeTicker,
              ...prev.customTickers.filter(
                (t) => t.symbol.toUpperCase() !== symUpper,
              ),
            ],
      }));
      setUndoToast(null);
    }
  }, [activeTicker, isGlobalEquity, scheduleUndoHide]);

  const handleLookupLiveTicker = useCallback(
    async (symbol: string) => {
      const { ticker } = await fetchLiveTicker(symbol, {
        onColdStart: setIsWakingEngine,
      });
      const symUpper = ticker.symbol.toUpperCase();
      const targetIsIn = isIndianSymbol(symUpper);
      const setter = targetIsIn ? setInState : setGlobalState;

      if (targetIsIn && activeWorkspace !== 'indian_stocks') {
        setActiveWorkspace('indian_stocks');
      } else if (!targetIsIn && activeWorkspace !== 'global_stocks') {
        setActiveWorkspace('global_stocks');
      }

      setter((prev) => ({
        ...prev,
        activeSymbol: ticker.symbol,
        removedSeedSymbols: prev.removedSeedSymbols.filter(
          (s) => s.toUpperCase() !== symUpper,
        ),
        customTickers: [
          ticker,
          ...prev.customTickers.filter(
            (t) => t.symbol.toUpperCase() !== symUpper,
          ),
        ],
      }));
    },
    [activeWorkspace],
  );

  const handleOpenPeerValuation = useCallback(
    async (symbol: string) => {
      const symUpper = symbol.trim().toUpperCase();
      if (!symUpper) return;
      const existing = [...inTickersRef.current, ...globalTickersRef.current].find(
        (t) => t.symbol.toUpperCase() === symUpper,
      );
      if (existing) {
        const targetIsIn = isIndianSymbol(symUpper);
        setActiveWorkspace(targetIsIn ? 'indian_stocks' : 'global_stocks');
        const setter = targetIsIn ? setInState : setGlobalState;
        setter((prev) => ({ ...prev, activeSymbol: existing.symbol }));
        setTerminalEquityTab('overview');
        return;
      }
      await handleLookupLiveTicker(symUpper);
      setTerminalEquityTab('overview');
    },
    [handleLookupLiveTicker],
  );

  // Mutual Fund handlers (isolated)
  const handleAddOrUpdateFund = useCallback((fund: MutualFundProfile) => {
    const key = fund.id.toUpperCase();
    setMfState((prev) => ({
      ...prev,
      removedSeedIds: prev.removedSeedIds.filter((id) => id.toUpperCase() !== key),
      customFunds: [
        fund,
        ...prev.customFunds.filter((f) => f.id.toUpperCase() !== key),
      ],
    }));
  }, []);

  const handleRemoveFund = useCallback(
    (target: MutualFundProfile): boolean => {
      const current = mfListRef.current;
      if (current.length <= 1) return false;
      const key = target.id.toUpperCase();
      if (!current.some((f) => f.id.toUpperCase() === key)) return false;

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
          removedSeedIds: isSeed
            ? prev.removedSeedIds.includes(key)
              ? prev.removedSeedIds
              : [...prev.removedSeedIds, key]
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

  // Crypto handlers (isolated)
  const handleAddOrUpdateToken = useCallback((token: CryptoProfile) => {
    const key = token.symbol.toUpperCase();
    setCryptoState((prev) => ({
      ...prev,
      removedSeedSymbols: prev.removedSeedSymbols.filter(
        (s) => s.toUpperCase() !== key,
      ),
      customTokens: [
        token,
        ...prev.customTokens.filter((t) => t.symbol.toUpperCase() !== key),
      ],
    }));
  }, []);

  const handleToggleFundStar = useCallback(() => {
    const activeFundNow =
      mfListRef.current.find(
        (f) => f.id.toUpperCase() === mfState.activeId.toUpperCase(),
      ) ||
      (ephemeralFund && ephemeralFund.id.toUpperCase() === mfState.activeId.toUpperCase()
        ? ephemeralFund
        : undefined) ||
      mfListRef.current[0];
    if (!activeFundNow) return;
    const key = activeFundNow.id.toUpperCase();
    const currentlySaved = mfListRef.current.some(
      (f) => f.id.toUpperCase() === key,
    );

    if (currentlySaved) {
      if (mfListRef.current.length <= 1) return;
      const remaining = mfListRef.current.filter(
        (f) => f.id.toUpperCase() !== key,
      );
      if (remaining.length === 0) return;
      mfListRef.current = remaining;
      setEphemeralFund(activeFundNow);
      setMfState((prev) => {
        const isSeed = SEED_MUTUAL_FUNDS.some((s) => s.id.toUpperCase() === key);
        return {
          ...prev,
          removedSeedIds: isSeed
            ? prev.removedSeedIds.includes(key)
              ? prev.removedSeedIds
              : [...prev.removedSeedIds, key]
            : prev.removedSeedIds,
          customFunds: prev.customFunds.filter((f) => f.id.toUpperCase() !== key),
        };
      });
      setUndoToast({ kind: 'mutual_funds', fund: activeFundNow, wasActive: true });
      scheduleUndoHide();
    } else {
      const isSeed = SEED_MUTUAL_FUNDS.some((s) => s.id.toUpperCase() === key);
      setEphemeralFund(null);
      setMfState((prev) => ({
        ...prev,
        activeId: activeFundNow.id,
        removedSeedIds: isSeed
          ? prev.removedSeedIds.filter((s) => s.toUpperCase() !== key)
          : prev.removedSeedIds,
        customFunds: isSeed
          ? prev.customFunds
          : [
              activeFundNow,
              ...prev.customFunds.filter((f) => f.id.toUpperCase() !== key),
            ],
      }));
      setUndoToast(null);
    }
  }, [ephemeralFund, mfState.activeId, scheduleUndoHide]);

  const handleToggleCryptoStar = useCallback(() => {
    const activeTokenNow =
      cryptoListRef.current.find(
        (t) => t.symbol.toUpperCase() === cryptoState.activeSymbol.toUpperCase(),
      ) ||
      (ephemeralToken &&
      ephemeralToken.symbol.toUpperCase() === cryptoState.activeSymbol.toUpperCase()
        ? ephemeralToken
        : undefined) ||
      cryptoListRef.current[0];
    if (!activeTokenNow) return;
    const key = activeTokenNow.symbol.toUpperCase();
    const currentlySaved = cryptoListRef.current.some(
      (t) => t.symbol.toUpperCase() === key,
    );

    if (currentlySaved) {
      if (cryptoListRef.current.length <= 1) return;
      const remaining = cryptoListRef.current.filter(
        (t) => t.symbol.toUpperCase() !== key,
      );
      if (remaining.length === 0) return;
      cryptoListRef.current = remaining;
      setEphemeralToken(activeTokenNow);
      setCryptoState((prev) => {
        const isSeed = SEED_CRYPTO_TOKENS.some((s) => s.symbol.toUpperCase() === key);
        return {
          ...prev,
          removedSeedSymbols: isSeed
            ? prev.removedSeedSymbols.includes(key)
              ? prev.removedSeedSymbols
              : [...prev.removedSeedSymbols, key]
            : prev.removedSeedSymbols,
          customTokens: prev.customTokens.filter(
            (t) => t.symbol.toUpperCase() !== key,
          ),
        };
      });
      setUndoToast({ kind: 'crypto', token: activeTokenNow, wasActive: true });
      scheduleUndoHide();
    } else {
      const isSeed = SEED_CRYPTO_TOKENS.some((s) => s.symbol.toUpperCase() === key);
      setEphemeralToken(null);
      setCryptoState((prev) => ({
        ...prev,
        activeSymbol: activeTokenNow.symbol,
        removedSeedSymbols: isSeed
          ? prev.removedSeedSymbols.filter((s) => s.toUpperCase() !== key)
          : prev.removedSeedSymbols,
        customTokens: isSeed
          ? prev.customTokens
          : [
              activeTokenNow,
              ...prev.customTokens.filter((t) => t.symbol.toUpperCase() !== key),
            ],
      }));
      setUndoToast(null);
    }
  }, [cryptoState.activeSymbol, ephemeralToken, scheduleUndoHide]);

  const handleRemoveToken = useCallback(
    (target: CryptoProfile): boolean => {
      const current = cryptoListRef.current;
      if (current.length <= 1) return false;
      const key = target.symbol.toUpperCase();
      if (!current.some((t) => t.symbol.toUpperCase() === key)) return false;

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
          removedSeedSymbols: isSeed
            ? prev.removedSeedSymbols.includes(key)
              ? prev.removedSeedSymbols
              : [...prev.removedSeedSymbols, key]
            : prev.removedSeedSymbols,
          customTokens: prev.customTokens.filter(
            (t) => t.symbol.toUpperCase() !== key,
          ),
        };
      });

      setUndoToast({ kind: 'crypto', token: target, wasActive });
      scheduleUndoHide();
      return true;
    },
    [scheduleUndoHide],
  );

  const handleUndoRemove = useCallback(() => {
    if (!undoToast) return;

    if (undoToast.kind === 'indian_stocks' || undoToast.kind === 'global_stocks') {
      const { ticker, wasActive, kind } = undoToast;
      const symUpper = ticker.symbol.toUpperCase();
      const seeds =
        kind === 'indian_stocks' ? SEED_INDIAN_TICKERS : SEED_GLOBAL_TICKERS;
      const setter = kind === 'indian_stocks' ? setInState : setGlobalState;
      const isSeed = seeds.some((s) => s.symbol.toUpperCase() === symUpper);

      setEphemeralTicker(null);
      setter((prev) => ({
        ...prev,
        activeSymbol: wasActive ? ticker.symbol : prev.activeSymbol,
        removedSeedSymbols: isSeed
          ? prev.removedSeedSymbols.filter((s) => s.toUpperCase() !== symUpper)
          : prev.removedSeedSymbols,
        customTickers: isSeed
          ? prev.customTickers
          : [
              ticker,
              ...prev.customTickers.filter(
                (t) => t.symbol.toUpperCase() !== symUpper,
              ),
            ],
      }));
    } else if (undoToast.kind === 'mutual_funds') {
      const { fund, wasActive } = undoToast;
      const key = fund.id.toUpperCase();
      const isSeed = SEED_MUTUAL_FUNDS.some((s) => s.id.toUpperCase() === key);
      setEphemeralFund(null);
      setMfState((prev) => ({
        ...prev,
        activeId: wasActive ? fund.id : prev.activeId,
        removedSeedIds: isSeed
          ? prev.removedSeedIds.filter((s) => s.toUpperCase() !== key)
          : prev.removedSeedIds,
        customFunds: isSeed
          ? prev.customFunds
          : [fund, ...prev.customFunds.filter((f) => f.id.toUpperCase() !== key)],
      }));
    } else if (undoToast.kind === 'crypto') {
      const { token, wasActive } = undoToast;
      const key = token.symbol.toUpperCase();
      const isSeed = SEED_CRYPTO_TOKENS.some((s) => s.symbol.toUpperCase() === key);
      setEphemeralToken(null);
      setCryptoState((prev) => ({
        ...prev,
        activeSymbol: wasActive ? token.symbol : prev.activeSymbol,
        removedSeedSymbols: isSeed
          ? prev.removedSeedSymbols.filter((s) => s.toUpperCase() !== key)
          : prev.removedSeedSymbols,
        customTokens: isSeed
          ? prev.customTokens
          : [token, ...prev.customTokens.filter((t) => t.symbol.toUpperCase() !== key)],
      }));
    }

    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoToast(null);
  }, [undoToast]);

  const handleResetAll = useCallback(() => {
    clearPersistedState();
    setTheme('light');
    setExperienceMode('snapshot');
    setSnapshotHasSelection(false);
    setDesktopSidebarExpanded(false);
    setAssumptionsCollapsed(false);
    setWatchlistPinned(false);
    setTerminalEquityTab('overview');
    setCopilotOpen(false);
    setEphemeralTicker(null);
    setEphemeralFund(null);
    setEphemeralToken(null);
    setMobileNavOpen(false);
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
    setMfState({
      activeId: SEED_MUTUAL_FUNDS[0].id,
      customFunds: [],
      removedSeedIds: [],
      sipById: {},
    });
    setCryptoState({
      activeSymbol: SEED_CRYPTO_TOKENS[0].symbol,
      customTokens: [],
      removedSeedSymbols: [],
      assumptionsBySymbol: {},
    });
    setUndoToast(null);
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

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
      cryptoList.find(
        (t) => t.symbol.toUpperCase() === cryptoState.activeSymbol.toUpperCase(),
      ) ||
      (ephemeralToken &&
      ephemeralToken.symbol.toUpperCase() === cryptoState.activeSymbol.toUpperCase()
        ? ephemeralToken
        : undefined) ||
      cryptoList[0],
    [cryptoList, cryptoState.activeSymbol, ephemeralToken],
  );

  // Shared Fund & Crypto calculations used by both Snapshot and Share/Export
  const activeFundSip = useMemo<SipAssumptions>(
    () => ({
      ...defaultSipAssumptions(activeFund),
      ...(mfState.sipById[activeFund.id] || {}),
    }),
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

  const snapshotModel = useMemo(() => {
    if (activeWorkspace === 'mutual_funds') {
      return adaptFundToSnapshot(activeFund, activeFundSip, activeFundProjection);
    }
    if (activeWorkspace === 'crypto') {
      return adaptCryptoToSnapshot(
        activeCrypto,
        activeCryptoAssumptions,
        activeCryptoValuation,
      );
    }
    return adaptEquityToSnapshot(
      activeTicker,
      valuation,
      activeAssumptions,
      activeWacc,
      activeOverrides,
      activeScenarioState,
      activeTornadoShocks,
    );
  }, [
    activeWorkspace,
    activeFund,
    activeFundSip,
    activeFundProjection,
    activeCrypto,
    activeCryptoAssumptions,
    activeCryptoValuation,
    activeTicker,
    valuation,
    activeAssumptions,
    activeWacc,
    activeOverrides,
    activeScenarioState,
    activeTornadoShocks,
  ]);

  // Background refresh active equity seed once per session (non-blocking, preserves custom assumptions)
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
            ...prev.customTickers.filter(
              (t) => t.symbol.toUpperCase() !== live.symbol.toUpperCase(),
            ),
          ],
        }));
      })
      .catch(() => {
        // Keep bundled seed gracefully when offline
      });
    return () => {
      cancelled = true;
    };
  }, [activeWorkspace, activeTicker.symbol, activeTicker.isSeed, activeTicker.provenance]);

  const handleRefreshActiveSnapshot = useCallback(async () => {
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
            customTickers: [
              { ...live, isSeed: activeTicker.isSeed },
              ...prev.customTickers.filter(
                (t) => t.symbol.toUpperCase() !== live.symbol.toUpperCase(),
              ),
            ],
          }));
        }
      }
    } catch {
      // Preserve current data gracefully
    } finally {
      setRefreshingSnapshot(false);
    }
  }, [
    activeWorkspace,
    activeFund.id,
    activeFund.isSeed,
    activeCrypto.symbol,
    activeCrypto.isSeed,
    activeTicker.symbol,
    activeTicker.isSeed,
    handleAddOrUpdateFund,
    handleAddOrUpdateToken,
  ]);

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
      // Clipboard fallback ignored
    }
    setShareCopied(true);
    window.setTimeout(() => setShareCopied(false), 2000);
  }, [
    activeWorkspace,
    activeFund.id,
    activeFundSip,
    activeCrypto.symbol,
    activeCryptoAssumptions,
    activeTicker.symbol,
    activeAssumptions,
    valuation.effectiveDiscountRate,
    valuation.methodology,
    activeWacc,
    experienceMode,
  ]);

  const handleExportXlsx = useCallback(async () => {
    setIsExporting(true);
    try {
      if (activeWorkspace === 'mutual_funds') {
        const sip: SipAssumptions = {
          ...defaultSipAssumptions(activeFund),
          ...(mfState.sipById[activeFund.id] || {}),
        };
        const projection = evaluateSipProjection(activeFund, sip);
        await exportMutualFundXlsx(
          { fund: activeFund, sip, projection },
          { onColdStart: setIsWakingEngine },
        );
        return;
      }

      if (activeWorkspace === 'crypto') {
        const assumptions: CryptoAssumptions = {
          ...defaultCryptoAssumptions(activeCrypto),
          ...(cryptoState.assumptionsBySymbol[activeCrypto.symbol] || {}),
        };
        const cryptoVal = evaluateCryptoScenario(activeCrypto, assumptions);
        await exportCryptoXlsx(
          { token: activeCrypto, assumptions, valuation: cryptoVal },
          { onColdStart: setIsWakingEngine },
        );
        return;
      }

      const reverseDcf = solveReverseDcf(
        activeTicker,
        activeAssumptions,
        activeWacc,
        activeOverrides,
      );
      const scenarios = evaluateScenarios(
        activeTicker,
        activeAssumptions,
        activeWacc,
        activeOverrides,
        activeScenarioState,
      );
      const sensitivity = computeAdvancedSensitivityMatrix(
        activeTicker,
        activeAssumptions,
        activeWacc,
        activeOverrides,
        activeSensitivityConfig,
      );
      const tornado = computeTornadoAnalysis(
        activeTicker,
        activeAssumptions,
        activeWacc,
        activeOverrides,
        activeTornadoShocks,
      );

      const { downloaded } = await exportWorkbookXlsx(
        {
          ticker: activeTicker,
          assumptions: activeAssumptions,
          waccInputs: activeWacc,
          overrides: activeOverrides,
          valuation,
          reverseDcf,
          scenarios,
          sensitivity,
          tornado,
        },
        { onColdStart: setIsWakingEngine },
      );
      if (!downloaded) {
        setFormulaModalOpen(true);
      }
    } finally {
      setIsExporting(false);
    }
  }, [
    activeWorkspace,
    activeFund,
    mfState.sipById,
    activeCrypto,
    cryptoState.assumptionsBySymbol,
    activeTicker,
    activeAssumptions,
    activeWacc,
    activeOverrides,
    valuation,
    activeScenarioState,
    activeSensitivityConfig,
    activeTornadoShocks,
  ]);

  const totalOverridesCount = useMemo(
    () =>
      Object.values(inState.overridesBySymbol).reduce(
        (sum, map) => sum + Object.keys(map).length,
        0,
      ) +
      Object.values(globalState.overridesBySymbol).reduce(
        (sum, map) => sum + Object.keys(map).length,
        0,
      ),
    [inState.overridesBySymbol, globalState.overridesBySymbol],
  );

  const totalCustomCount =
    inState.customTickers.length +
    globalState.customTickers.length +
    mfState.customFunds.length +
    cryptoState.customTokens.length;

  const learnCtxValue = useMemo(
    () => ({
      ticker: activeTicker,
      assumptions: activeAssumptions,
      waccInputs: activeWacc,
      valuation,
    }),
    [activeTicker, activeAssumptions, activeWacc, valuation],
  );

  const breadcrumbSymbol =
    activeWorkspace === 'mutual_funds'
      ? activeFund.source === 'amfi'
        ? activeFund.amc.split(' ')[0].toUpperCase()
        : activeFund.symbol
      : activeWorkspace === 'crypto'
        ? activeCrypto.symbol
        : activeTicker.symbol;

  const breadcrumbBadge =
    activeWorkspace === 'mutual_funds'
      ? activeFund.plan.toUpperCase()
      : activeWorkspace === 'crypto'
        ? 'CRYPTO'
        : activeTicker.exchange;

  const isEquityWorkspace =
    activeTab === 'dcf' &&
    (activeWorkspace === 'indian_stocks' || activeWorkspace === 'global_stocks');
  const isTerminalEquityWorkspace =
    isEquityWorkspace && experienceMode === 'terminal';

  const undoLabel = undoToast
    ? undoToast.kind === 'mutual_funds'
      ? undoToast.fund.name.slice(0, 26)
      : undoToast.kind === 'crypto'
        ? undoToast.token.symbol
        : undoToast.ticker.symbol
    : '';

  const combinedWatchlistSymbols = useMemo(() => {
    const syms = [
      ...inTickers.map((t) => t.symbol),
      ...globalTickers.map((t) => t.symbol),
      ...cryptoList.map((t) => t.symbol),
    ];
    return Array.from(new Set(syms));
  }, [inTickers, globalTickers, cryptoList]);

  const handleToggleWatchlistSymbol = useCallback(
    (symbol: string) => {
      const upper = symbol.trim().toUpperCase();
      if (!upper) return;
      if (upper.endsWith('-USD')) {
        const existing = cryptoListRef.current.find((c) => c.symbol.toUpperCase() === upper);
        if (existing) {
          handleRemoveToken(existing);
        } else {
          void fetchLiveCrypto(upper, { onColdStart: setIsWakingEngine })
            .then((token) => handleAddOrUpdateToken(token))
            .catch(() => {});
        }
        return;
      }
      const targetIsIn = isIndianSymbol(upper);
      const list = targetIsIn ? inTickersRef.current : globalTickersRef.current;
      const existing = list.find((t) => t.symbol.toUpperCase() === upper);
      if (existing) {
        const seeds = targetIsIn ? SEED_INDIAN_TICKERS : SEED_GLOBAL_TICKERS;
        const setter = targetIsIn ? setInState : setGlobalState;
        if (list.length <= 1) return;
        const remaining = list.filter((t) => t.symbol.toUpperCase() !== upper);
        setter((prev) => {
          const isSeed = seeds.some((s) => s.symbol.toUpperCase() === upper);
          return {
            ...prev,
            activeSymbol: prev.activeSymbol.toUpperCase() === upper ? remaining[0].symbol : prev.activeSymbol,
            removedSeedSymbols: isSeed
              ? prev.removedSeedSymbols.includes(upper)
                ? prev.removedSeedSymbols
                : [...prev.removedSeedSymbols, upper]
              : prev.removedSeedSymbols,
            customTickers: prev.customTickers.filter((t) => t.symbol.toUpperCase() !== upper),
          };
        });
      } else {
        void fetchLiveTicker(upper, { onColdStart: setIsWakingEngine })
          .then(({ ticker }) => {
            const setter = isIndianSymbol(ticker.symbol) ? setInState : setGlobalState;
            setter((prev) => ({
              ...prev,
              removedSeedSymbols: prev.removedSeedSymbols.filter((s) => s.toUpperCase() !== ticker.symbol.toUpperCase()),
              customTickers: [
                ticker,
                ...prev.customTickers.filter((t) => t.symbol.toUpperCase() !== ticker.symbol.toUpperCase()),
              ],
            }));
          })
          .catch(() => {});
      }
    },
    [handleAddOrUpdateToken, handleRemoveToken],
  );

  const handleNavigateFromNews = useCallback(
    (symbol: string) => {
      const upper = symbol.toUpperCase();
      setActiveTab('dcf');
      if (upper.endsWith('-USD')) {
        setActiveWorkspace('crypto');
        const exists = cryptoList.some((c) => c.symbol.toUpperCase() === upper);
        if (exists) {
          setCryptoState((prev) => ({ ...prev, activeSymbol: upper }));
        } else {
          void fetchLiveCrypto(upper, { onColdStart: setIsWakingEngine })
            .then((token) => {
              handleAddOrUpdateToken(token);
              setCryptoState((prev) => ({ ...prev, activeSymbol: token.symbol }));
            })
            .catch(() => {
              // Keep current workspace gracefully
            });
        }
        return;
      }

      if (isIndianSymbol(upper)) {
        setActiveWorkspace('indian_stocks');
        const exists = inTickers.some((t) => t.symbol.toUpperCase() === upper);
        if (exists) {
          setInState((prev) => ({ ...prev, activeSymbol: upper }));
        } else {
          void handleLookupLiveTicker(upper).catch(() => {});
        }
        return;
      }

      setActiveWorkspace('global_stocks');
      const exists = globalTickers.some((t) => t.symbol.toUpperCase() === upper);
      if (exists) {
        setGlobalState((prev) => ({ ...prev, activeSymbol: upper }));
      } else {
        void handleLookupLiveTicker(upper).catch(() => {});
      }
    },
    [
      cryptoList,
      inTickers,
      globalTickers,
      handleAddOrUpdateToken,
      handleLookupLiveTicker,
    ],
  );

  const handleToggleTheme = useCallback(
    (event?: MouseEvent<HTMLButtonElement>) => {
      const nextTheme: ThemeMode = theme === 'dark' ? 'light' : 'dark';
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const isMobileViewport =
        typeof window !== 'undefined' &&
        window.matchMedia('(max-width: 767px)').matches;
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };

      if (prefersReducedMotion) {
        setTheme(nextTheme);
        return;
      }

      // Mobile (< 768px): fast lag-free 150ms crossfade without heavy circular clip-path
      if (isMobileViewport || typeof doc.startViewTransition !== 'function') {
        const root = document.documentElement;
        root.classList.add('theme-switching', 'theme-switching-fade');
        flushSync(() => {
          setTheme(nextTheme);
        });
        root.dataset.theme = nextTheme;
        syncThemeColorMeta(nextTheme);
        window.setTimeout(() => {
          root.classList.remove('theme-switching', 'theme-switching-fade');
        }, 160);
        return;
      }

      const rect = event?.currentTarget?.getBoundingClientRect();
      const x =
        event && event.clientX > 0
          ? event.clientX
          : rect
            ? rect.left + rect.width / 2
            : window.innerWidth / 2;
      const y =
        event && event.clientY > 0
          ? event.clientY
          : rect
            ? rect.top + rect.height / 2
            : 28;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );

      const transition = doc.startViewTransition(() => {
        flushSync(() => {
          setTheme(nextTheme);
        });
        document.documentElement.dataset.theme = nextTheme;
        syncThemeColorMeta(nextTheme);
      });

      void transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 420,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            },
          );
        })
        .catch(() => {
          // Ignore aborted transitions
        });
    },
    [theme],
  );

  const globalSavedAssets = useMemo<GlobalSavedAsset[]>(() => {
    const items: GlobalSavedAsset[] = [];
    inTickers.forEach((t) => {
      items.push({
        id: t.symbol,
        symbol: t.symbol,
        name: t.name,
        workspace: 'indian_stocks',
        badge: t.exchange || 'NSE',
        sublabel: t.sector,
        priceText: `${t.currencySymbol}${t.spotPrice.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`,
        dayChangePct: t.dayChangePct,
      });
    });
    globalTickers.forEach((t) => {
      items.push({
        id: t.symbol,
        symbol: t.symbol,
        name: t.name,
        workspace: 'global_stocks',
        badge: t.exchange || 'GLOBAL',
        sublabel: t.sector,
        priceText: `${t.currencySymbol}${t.spotPrice.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`,
        dayChangePct: t.dayChangePct,
      });
    });
    mfList.forEach((f) => {
      items.push({
        id: f.id,
        symbol: f.source === 'amfi' ? `AMFI:${f.schemeCode}` : f.symbol,
        name: f.name,
        workspace: 'mutual_funds',
        badge: f.plan.toUpperCase(),
        sublabel: f.amc,
        priceText: `${f.currencySymbol}${f.latestNav.toFixed(2)}`,
        dayChangePct: f.dayChangePct,
      });
    });
    cryptoList.forEach((c) => {
      items.push({
        id: c.symbol,
        symbol: c.symbol,
        name: c.name,
        workspace: 'crypto',
        badge: 'CRYPTO',
        sublabel: `MCap ${formatUsdCompact(c.marketCap)}`,
        priceText: formatTokenPrice(c.spotPrice),
        dayChangePct: c.dayChangePct,
      });
    });
    return items;
  }, [inTickers, globalTickers, mfList, cryptoList]);

  const handleSelectGlobalSaved = useCallback((item: GlobalSavedAsset) => {
    setActiveTab('dcf');
    setSnapshotHasSelection(true);
    setActiveWorkspace(item.workspace);
    if (item.workspace === 'indian_stocks') {
      setInState((prev) => ({ ...prev, activeSymbol: item.id }));
    } else if (item.workspace === 'global_stocks') {
      setGlobalState((prev) => ({ ...prev, activeSymbol: item.id }));
    } else if (item.workspace === 'mutual_funds') {
      setMfState((prev) => ({ ...prev, activeId: item.id }));
    } else {
      setCryptoState((prev) => ({ ...prev, activeSymbol: item.id }));
    }
  }, []);

  const handleSelectGlobalLive = useCallback(
    async (match: GlobalLiveMatch) => {
      if (match.workspace === 'crypto') {
        const token = await fetchLiveCrypto(match.symbol, {
          onColdStart: setIsWakingEngine,
        });
        handleAddOrUpdateToken(token);
        setCryptoState((prev) => ({ ...prev, activeSymbol: token.symbol }));
        setActiveWorkspace('crypto');
        setActiveTab('dcf');
        setSnapshotHasSelection(true);
        return;
      }

      if (match.workspace === 'mutual_funds') {
        const detail = await fetchMutualFundDetail(match.id, {
          onColdStart: setIsWakingEngine,
        });
        handleAddOrUpdateFund(detail);
        setMfState((prev) => ({ ...prev, activeId: detail.id }));
        setActiveWorkspace('mutual_funds');
        setActiveTab('dcf');
        setSnapshotHasSelection(true);
        return;
      }

      await handleLookupLiveTicker(match.symbol);
      setActiveTab('dcf');
      setSnapshotHasSelection(true);
    },
    [handleAddOrUpdateToken, handleAddOrUpdateFund, handleLookupLiveTicker],
  );

  const handleOpenVirtualFromTicker = useCallback(
    (intent: 0 | 1 | 2, symbol: string, spotPrice?: number) => {
      sessionStorage.setItem(
        'virtualEntry',
        `${intent}|${symbol}${spotPrice ? `|${spotPrice}` : ''}`,
      );
      setActiveTab('portfolio');
    },
    [],
  );

  const handleUpdateStripConfig = useCallback((next: TickerStripConfig) => {
    setStripConfig(next);
    const prefs = loadTickerPrefs();
    saveTickerPrefs({ ...prefs, strip: next });
  }, []);

  const handleToggleSidebar = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 640) {
      setDesktopSidebarExpanded((prev) => !prev);
    } else {
      setMobileNavOpen((prev) => !prev);
    }
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <LearnContext.Provider value={learnCtxValue}>
        <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)] transition-colors duration-300">
          <TopCommandBar
            activeTab={activeTab}
            experienceMode={experienceMode}
            onSelectExperienceMode={(mode) => {
              setExperienceMode(mode);
              setMobileNavOpen(false);
              if (mode === 'terminal') {
                setSnapshotHasSelection(true);
              }
            }}
            activeWorkspace={activeWorkspace}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onSelectTab={(tab) => {
              setActiveTab(tab);
              setMobileNavOpen(false);
            }}
            onOpenSearch={() => {
              setMobileNavOpen(false);
              setGlobalSearchOpen(true);
            }}
            onShareModel={() => {
              setMobileNavOpen(false);
              handleShareModel();
            }}
            shareCopied={shareCopied}
            onExportXlsx={() => {
              setMobileNavOpen(false);
              void handleExportXlsx();
            }}
            isExporting={isExporting}
            copilotOpen={copilotOpen}
            onToggleCopilot={() => setCopilotOpen((prev) => !prev)}
            isWakingEngine={isWakingEngine}
            canInstallApp={canInstallApp}
            onInstallApp={handleInstallApp}
            desktopSidebarExpanded={desktopSidebarExpanded}
            mobileNavOpen={mobileNavOpen}
            onToggleSidebar={handleToggleSidebar}
            sidebarId="axiom-primary-sidebar"
          />

          <GlobalTickerStrip
            config={stripConfig}
            indicators={stripIntel?.indicators || []}
            quotes={stripIntel?.quotes || []}
            watchlistSymbols={combinedWatchlistSymbols}
            portfolioSymbols={[]}
            isReplayActive={isReplayActive}
            onUpdateConfig={handleUpdateStripConfig}
            onSelectSymbol={(sym) => {
              if (!sym.startsWith('^') && !sym.endsWith('=F') && !sym.endsWith('=X')) {
                setSnapshotHasSelection(true);
                handleNavigateFromNews(sym);
              }
            }}
          />

          <div className="flex flex-1 overflow-x-clip">
            <LeftIconRail
              id="axiom-primary-sidebar"
              activeTab={activeTab}
              activeWorkspace={activeWorkspace}
              experienceMode={experienceMode}
              desktopExpanded={desktopSidebarExpanded}
              mobileOpen={mobileNavOpen}
              onCloseMobile={() => setMobileNavOpen(false)}
              onSelectTab={setActiveTab}
              onOpenSettings={() => setSettingsOpen(true)}
              backendOnline={backendStatus.online}
              latencyMs={backendStatus.latencyMs}
              isWakingEngine={isWakingEngine}
            />

            <div className="flex min-w-0 flex-1 flex-col">
              {activeTab === 'dcf' ? (
                <WorkspaceSwitcher
                  activeWorkspace={activeWorkspace}
                  contextSymbol={breadcrumbSymbol}
                  contextBadge={breadcrumbBadge}
                  onSelectWorkspace={(ws) => {
                    setActiveWorkspace(ws);
                    if (experienceMode === 'snapshot') {
                      setSnapshotHasSelection(true);
                    }
                  }}
                />
              ) : null}

              <main
                className={`axiom-main-safe min-w-0 flex-1 ${
                  activeTab === 'news' ? 'p-3' : ''
                }`}
              >
                {activeTab === 'dcf' && (
                  <div className="axiom-container flex flex-wrap items-center gap-2 py-2 text-xs font-semibold">
                    {returnToTicker ? (
                      <button
                        type="button"
                        onClick={() => {
                          setReturnToTicker(false);
                          setActiveTab('news');
                        }}
                        className="rounded-lg border border-[var(--accent-solid-bg)] bg-[var(--accent-solid-bg)] px-2.5 py-1 text-[var(--accent-solid-ink)]"
                      >
                        ← Back to Ticker
                      </button>
                    ) : null}
                    {['Invest Virtually','Historical Simulation','Compare Investment','Analyze Potential Returns'].map((label,i)=><button key={label} type="button" onClick={()=>{
                      const symbol = activeWorkspace === 'mutual_funds' ? activeFund.symbol : activeWorkspace === 'crypto' ? activeCrypto.symbol.split('-')[0]+'-USD' : activeTicker.symbol;
                      sessionStorage.setItem('virtualEntry',i+'|'+symbol+(isEquityWorkspace && activeTicker.quoteType!=='ETF' ? '|'+activeTicker.spotPrice+'|'+valuation.bridge.intrinsicPerShare : ''));
                      setActiveTab('portfolio');
                    }}>{label}</button>)}
                    <button
                      type="button"
                      onClick={() => setActiveTab('calendar')}
                      className="rounded-lg border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                    >
                      Calendar & Events
                    </button>
                  </div>
                )}
                {(activeTab === 'portfolio' || visitedPortfolio) && (
                  <Suspense fallback={null}>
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
                        setMfState(prev => ({ ...prev, activeId: fund.id }));
                        setActiveWorkspace('mutual_funds');
                      } else if (t.asset === 'Crypto') {
                        const token = await fetchLiveCrypto(symbol);
                        if (star) return handleAddOrUpdateToken(token);
                        setEphemeralToken(token);
                        setCryptoState(prev => ({ ...prev, activeSymbol: token.symbol }));
                        setActiveWorkspace('crypto');
                      } else {
                        const { ticker } = await fetchLiveTicker(symbol);
                        const setter = t.asset === 'Indian' ? setInState : setGlobalState;
                        if (star) {
                          setter(prev => ({ ...prev,
                            removedSeedSymbols: prev.removedSeedSymbols.filter(x => x !== ticker.symbol),
                            customTickers: [ticker, ...prev.customTickers.filter(x => x.symbol !== ticker.symbol)]
                          }));
                          return;
                        }
                        setEphemeralTicker(ticker);
                        setter(prev => ({ ...prev, activeSymbol: ticker.symbol }));
                        setActiveWorkspace(t.asset === 'Indian' ? 'indian_stocks' : 'global_stocks');
                      }
                      setExperienceMode(mode === 'Terminal' ? 'terminal' : 'snapshot');
                      setTerminalEquityTab('overview');
                      setSnapshotHasSelection(true);
                      setActiveTab('dcf');
                      requestAnimationFrame(() => {
                        if (mode === 'Related news') document.getElementById('snapshot-news')?.scrollIntoView();
                        else window.scrollTo(0, 0);
                      });
                    }} />
                  </Suspense>
                )}
                {activeTab === 'portfolio' ? null : activeTab === 'calendar' ? (
                  <Suspense fallback={<div className="p-6 text-xs text-[var(--ink-muted)]">Loading Calendar workspace…</div>}>
                    <CalendarWorkspace
                      watchlistSymbols={combinedWatchlistSymbols}
                      isReplayActive={isReplayActive}
                      onOpenTerminal={(sym) => {
                        setSnapshotHasSelection(true);
                        setExperienceMode('terminal');
                        setTerminalEquityTab('overview');
                        handleNavigateFromNews(sym);
                      }}
                      onOpenNews={() => setActiveTab('news')}
                      onOpenVirtual={(sym) => {
                        sessionStorage.setItem('virtualEntry', '0|' + sym);
                        setActiveTab('portfolio');
                      }}
                      onOpenPortfolio={() => setActiveTab('portfolio')}
                    />
                  </Suspense>
                ) : activeTab === 'news' ? (
                  <TickerWorkspace
                    watchlistSymbols={combinedWatchlistSymbols}
                    indianWatchlist={inTickers.map((t) => t.symbol)}
                    globalWatchlist={globalTickers.map((t) => t.symbol)}
                    cryptoWatchlist={cryptoList.map((c) => c.symbol)}
                    onNavigateToAsset={(sym, fromTicker) => {
                      setSnapshotHasSelection(true);
                      if (fromTicker) setReturnToTicker(true);
                      handleNavigateFromNews(sym);
                    }}
                    onToggleWatchlistSymbol={handleToggleWatchlistSymbol}
                    onOpenVirtual={handleOpenVirtualFromTicker}
                    onOpenPortfolio={() => setActiveTab('portfolio')}
                    onStripConfigChange={setStripConfig}
                    onIntelLoaded={setStripIntel}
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
                    onSelectSavedFromEmpty={handleSelectGlobalSaved}
                    onSelectLiveFromEmpty={handleSelectGlobalLive}
                    onOpenSearch={() => setGlobalSearchOpen(true)}
                    onOpenWorkspaceSearch={() => {
                      if (
                        activeWorkspace === 'indian_stocks' ||
                        activeWorkspace === 'global_stocks'
                      ) {
                        setSearchOpen(true);
                      } else {
                        setGlobalSearchOpen(true);
                      }
                    }}
                    onRemoveEquity={handleRemoveEquity}
                    onRemoveFund={handleRemoveFund}
                    onRemoveCrypto={handleRemoveToken}
                    onOpenPriceChart={(sym) => {
                      const upper = sym.toUpperCase();
                      const eq = [...inTickers, ...globalTickers].find(
                        (t) => t.symbol.toUpperCase() === upper,
                      );
                      if (eq) {
                        setChartModalTicker(eq);
                        return;
                      }
                      const cr = cryptoList.find((c) => c.symbol.toUpperCase() === upper);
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
                      if (activeWorkspace === 'mutual_funds') {
                        setEphemeralFund(null);
                        setMfState((prev) => ({ ...prev, removedSeedIds: [] }));
                      } else if (activeWorkspace === 'crypto') {
                        setEphemeralToken(null);
                        setCryptoState((prev) => ({ ...prev, removedSeedSymbols: [] }));
                      } else {
                        setEphemeralTicker(null);
                        setCurrentEqState((prev) => ({ ...prev, removedSeedSymbols: [] }));
                      }
                      setUndoToast(null);
                    }}
                    onShowOverview={() => setSnapshotHasSelection(false)}
                    isTracked={
                      activeWorkspace === 'mutual_funds'
                        ? mfList.some((f) => f.id.toUpperCase() === activeFund.id.toUpperCase())
                        : activeWorkspace === 'crypto'
                          ? cryptoList.some((c) => c.symbol.toUpperCase() === activeCrypto.symbol.toUpperCase())
                          : allTickers.some((t) => t.symbol.toUpperCase() === activeTicker.symbol.toUpperCase())
                    }
                    onToggleWatchlist={() => {
                      if (activeWorkspace === 'mutual_funds') {
                        handleToggleFundStar();
                      } else if (activeWorkspace === 'crypto') {
                        handleToggleCryptoStar();
                      } else {
                        handleToggleEquityStar();
                      }
                    }}
                    onShare={handleShareModel}
                    shareCopied={shareCopied}
                    onOpenTerminal={() => {
                      setSnapshotHasSelection(true);
                      setExperienceMode('terminal');
                    }}
                    onOpenAnalysisTool={(tab) => {
                      setSnapshotHasSelection(true);
                      setTerminalEquityTab('analysis');
                      setAnalysisSubTab(tab);
                      setExperienceMode('terminal');
                      window.setTimeout(() => {
                        const el = document.getElementById('axiom-analysis-workbench');
                        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 120);
                    }}
                    onOpenAllNews={() => setActiveTab('news')}
                    onRefreshLive={handleRefreshActiveSnapshot}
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
                    onToggleAssumptionsCollapsed={() =>
                      setAssumptionsCollapsed((prev) => !prev)
                    }
                    watchlistPinned={watchlistPinned}
                    onToggleWatchlistPinned={() => setWatchlistPinned((prev) => !prev)}
                    isStarred={mfList.some(
                      (f) => f.id.toUpperCase() === activeFund.id.toUpperCase(),
                    )}
                    onToggleStar={handleToggleFundStar}
                    onSelectFund={(id) => {
                      setEphemeralFund(null);
                      setMfState((prev) => ({ ...prev, activeId: id }));
                    }}
                    onAddOrUpdateFund={handleAddOrUpdateFund}
                    onRemoveFund={handleRemoveFund}
                    onRestoreDefaults={() => {
                      setEphemeralFund(null);
                      setMfState((prev) => ({ ...prev, removedSeedIds: [] }));
                      setUndoToast(null);
                    }}
                    onUpdateSip={(id, patch) =>
                      setMfState((prev) => ({
                        ...prev,
                        sipById: {
                          ...prev.sipById,
                          [id]: {
                            ...(prev.sipById[id] || {}),
                            ...patch,
                          } as SipAssumptions,
                        },
                      }))
                    }
                    onResetSip={(id) =>
                      setMfState((prev) => {
                        const next = { ...prev.sipById };
                        delete next[id];
                        return { ...prev, sipById: next };
                      })
                    }
                    onOpenAllNews={() => setActiveTab('news')}
                    onOpenEquitySymbol={(sym) => {
                      handleNavigateFromNews(sym);
                    }}
                    onLaunchVirtual={(sym, modeIndex) => {
                      sessionStorage.setItem('virtualEntry', `${modeIndex}|${sym}`);
                      setActiveTab('portfolio');
                    }}
                    searchOpen={searchOpen}
                    onSetSearchOpen={setSearchOpen}
                  />
                ) : activeWorkspace === 'crypto' ? (
                  <CryptoWorkspace
                    activeSymbol={cryptoState.activeSymbol}
                    customTokens={cryptoState.customTokens}
                    removedSeedSymbols={cryptoState.removedSeedSymbols}
                    ephemeralToken={ephemeralToken}
                    assumptionsBySymbol={cryptoState.assumptionsBySymbol}
                    assumptionsCollapsed={assumptionsCollapsed}
                    onToggleAssumptionsCollapsed={() =>
                      setAssumptionsCollapsed((prev) => !prev)
                    }
                    watchlistPinned={watchlistPinned}
                    onToggleWatchlistPinned={() => setWatchlistPinned((prev) => !prev)}
                    isStarred={cryptoList.some(
                      (c) => c.symbol.toUpperCase() === activeCrypto.symbol.toUpperCase(),
                    )}
                    onToggleStar={handleToggleCryptoStar}
                    onSelectToken={(sym) => {
                      setEphemeralToken(null);
                      setCryptoState((prev) => ({ ...prev, activeSymbol: sym }));
                    }}
                    onAddOrUpdateToken={handleAddOrUpdateToken}
                    onRemoveToken={handleRemoveToken}
                    onRestoreDefaults={() => {
                      setEphemeralToken(null);
                      setCryptoState((prev) => ({ ...prev, removedSeedSymbols: [] }));
                      setUndoToast(null);
                    }}
                    onUpdateAssumptions={(sym, patch) =>
                      setCryptoState((prev) => ({
                        ...prev,
                        assumptionsBySymbol: {
                          ...prev.assumptionsBySymbol,
                          [sym]: {
                            ...(prev.assumptionsBySymbol[sym] || {}),
                            ...patch,
                          } as CryptoAssumptions,
                        },
                      }))
                    }
                    onResetAssumptions={(sym) =>
                      setCryptoState((prev) => {
                        const next = { ...prev.assumptionsBySymbol };
                        delete next[sym];
                        return { ...prev, assumptionsBySymbol: next };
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
                  />
                ) : (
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
                    onToggleAssumptionsCollapsed={() =>
                      setAssumptionsCollapsed((prev) => !prev)
                    }
                    watchlistPinned={watchlistPinned}
                    onToggleWatchlistPinned={() => setWatchlistPinned((prev) => !prev)}
                    isStarred={allTickers.some(
                      (t) => t.symbol.toUpperCase() === activeTicker.symbol.toUpperCase(),
                    )}
                    onToggleStar={handleToggleEquityStar}
                    hasRemovedSeeds={currentEqState.removedSeedSymbols.length > 0}
                    onRestoreDefaults={() => {
                      setEphemeralTicker(null);
                      setCurrentEqState((prev) => ({
                        ...prev,
                        removedSeedSymbols: [],
                      }));
                      setUndoToast(null);
                    }}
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
                      setCurrentEqState((prev) => ({
                        ...prev,
                        activeSymbol: sym,
                      }));
                    }}
                    onRemoveTicker={(sym) => {
                      const found = allTickers.find(
                        (t) => t.symbol.toUpperCase() === sym.toUpperCase(),
                      );
                      if (found) handleRemoveEquity(found);
                    }}
                    onOpenPriceChart={(ticker) => setChartModalTicker(ticker)}
                    onOpenSearch={() => setSearchOpen(true)}
                    onOpenAllNews={() => setActiveTab('news')}
                    onChangeAssumptions={updateAssumptions}
                    onChangeWacc={updateWacc}
                    onResetTickerDefaults={handleResetTickerDefaults}
                    onChangeHorizon={(horizonYears) =>
                      updateAssumptions({ horizonYears })
                    }
                    onSetOverride={handleSetOverride}
                    onReplaceOverrides={handleReplaceOverrides}
                    onResetOverrides={handleResetOverrides}
                    customPeerSymbols={
                      currentEqState.customPeersBySymbol?.[activeTicker.symbol]
                    }
                    onChangeCustomPeers={handleChangeCustomPeers}
                    onPeersHydrated={handlePeersHydrated}
                    onOpenPeerValuation={(sym) => void handleOpenPeerValuation(sym)}
                  />
                )}
              </main>
            </div>

            {isTerminalEquityWorkspace ? (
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
          </div>

          <PriceHistoryModal
            ticker={chartModalTicker}
            fairValuePerShare={
              chartModalTicker &&
              isEquityWorkspace &&
              chartModalTicker.symbol === activeTicker.symbol
                ? valuation.bridge.intrinsicPerShare
                : null
            }
            onClose={() => setChartModalTicker(null)}
            onOpenAsset={activeTab === 'news' ? handleNavigateFromNews : undefined}
          />

          <GlobalSearchModal
            open={globalSearchOpen}
            onClose={() => setGlobalSearchOpen(false)}
            savedItems={globalSavedAssets}
            onSelectSaved={handleSelectGlobalSaved}
            onSelectLive={handleSelectGlobalLive}
          />

          {isEquityWorkspace ? (
            <SearchModal
              open={searchOpen}
              onClose={() => setSearchOpen(false)}
              scope={isGlobalEquity ? 'global' : 'in'}
              tickers={allTickers}
              activeSymbol={activeTicker.symbol}
              hasRemovedSeeds={currentEqState.removedSeedSymbols.length > 0}
              onRestoreDefaults={() => {
                setCurrentEqState((prev) => ({
                  ...prev,
                  removedSeedSymbols: [],
                }));
                setUndoToast(null);
              }}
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

          <AnimatePresence>
            {shareCopied ? (
              <motion.div
                key="share-copied-toast"
                initial={{ opacity: 0, y: 14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--accent-solid-bg)] px-4 py-2 font-mono text-xs font-bold text-[var(--accent-solid-ink)] shadow-2xl"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Link copied</span>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <AnimatePresence>
            {undoToast ? (
              <motion.div
                key="watchlist-undo-toast"
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-4 py-2 shadow-2xl"
              >
                <span className="font-mono text-xs text-[var(--ink-secondary)]">
                  Removed{' '}
                  <strong className="text-[var(--ink-primary)]">
                    {undoLabel}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={handleUndoRemove}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-solid-bg)] px-2.5 py-1 font-mono text-[11px] font-bold text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)] hover:opacity-90"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Undo</span>
                </button>
              </motion.div>
            ) : null}
          </AnimatePresence>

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
            customTickerCount={totalCustomCount}
            overrideCount={totalOverridesCount}
          />
        </div>
      </LearnContext.Provider>
    </MotionConfig>
  );
}

export default App;
