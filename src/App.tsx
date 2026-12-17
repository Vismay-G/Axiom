import { RotateCcw } from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AssumptionsWaccCard } from './components/AssumptionsWaccCard';
import { CopilotDrawer } from './components/CopilotDrawer';
import { DiagnosticsStrip } from './components/DiagnosticsStrip';
import { EvEquityBridgeCard } from './components/EvEquityBridgeCard';
import { FormulaPreviewModal } from './components/FormulaPreviewModal';
import { HeroTrajectoryChart } from './components/HeroTrajectoryChart';
import { LeftIconRail } from './components/LeftIconRail';
import { PeerMultiplesCard } from './components/PeerMultiplesCard';
import { PriceHistoryModal } from './components/PriceHistoryModal';
import { ScheduleTableCard } from './components/ScheduleTableCard';
import { SearchModal } from './components/SearchModal';
import { SensitivityMatrixCard } from './components/SensitivityMatrixCard';
import { SettingsResetModal } from './components/SettingsResetModal';
import { SovereignYieldsCard } from './components/SovereignYieldsCard';
import { TopCommandBar } from './components/TopCommandBar';
import { TrackedEquitiesCard } from './components/TrackedEquitiesCard';
import { ValuationSnapshotCard } from './components/ValuationSnapshotCard';
import { SEED_TICKERS } from './data/seedTickers';
import { LearnContext } from './context/LearnContext';
import { buildOverrideKey } from './engine/dcf';
import { evaluateTicker, isEtfOrFund } from './engine/valuation';
import {
  checkBackendHealth,
  exportWorkbookXlsx,
  fetchLiveTicker,
} from './services/api';
import { buildShareUrl, parseShareUrl } from './services/shareUrl';
import {
  clearPersistedState,
  loadPersistedState,
  savePersistedState,
} from './services/storage';
import type {
  AppTab,
  DcfAssumptions,
  OverrideField,
  ScheduleOverrides,
  ThemeMode,
  TickerProfile,
  WaccInputs,
} from './types/valuation';

export function App() {
  const initialPersisted = useMemo(() => loadPersistedState(), []);
  const initialShared = useMemo(() => parseShareUrl(window.location.search), []);

  const [theme, setTheme] = useState<ThemeMode>(initialPersisted.theme);
  const [learnMode, setLearnMode] = useState<boolean>(initialPersisted.learnMode);
  const [activeTab, setActiveTab] = useState<AppTab>('dcf');
  const [customTickers, setCustomTickers] = useState<TickerProfile[]>(
    initialPersisted.customTickers,
  );
  const [removedSeedSymbols, setRemovedSeedSymbols] = useState<string[]>(
    initialPersisted.removedSeedSymbols,
  );

  const allTickers = useMemo(() => {
    const removedSet = new Set(removedSeedSymbols.map((s) => s.toUpperCase()));
    const map = new Map<string, TickerProfile>();
    SEED_TICKERS.forEach((t) => {
      if (!removedSet.has(t.symbol.toUpperCase())) {
        map.set(t.symbol.toUpperCase(), t);
      }
    });
    customTickers.forEach((t) => map.set(t.symbol.toUpperCase(), t));
    const list = Array.from(map.values());
    return list.length > 0 ? list : [SEED_TICKERS[0]];
  }, [customTickers, removedSeedSymbols]);

  const resolvedInitialSymbol = useMemo(() => {
    const candidate = initialShared?.symbol || initialPersisted.activeSymbol;
    const exists = allTickers.some(
      (t) => t.symbol.toUpperCase() === candidate.toUpperCase(),
    );
    return exists ? candidate.toUpperCase() : SEED_TICKERS[0].symbol;
  }, [allTickers, initialPersisted.activeSymbol, initialShared?.symbol]);

  const [activeSymbol, setActiveSymbol] = useState<string>(resolvedInitialSymbol);

  const [assumptionsBySymbol, setAssumptionsBySymbol] = useState<
    Record<string, DcfAssumptions>
  >(() => {
    const base = { ...initialPersisted.assumptionsBySymbol };
    if (initialShared?.assumptionsPatch) {
      const targetSym = resolvedInitialSymbol;
      const tickerObj =
        SEED_TICKERS.find((t) => t.symbol === targetSym) || SEED_TICKERS[0];
      base[targetSym] = {
        ...tickerObj.defaultAssumptions,
        ...(base[targetSym] || {}),
        ...initialShared.assumptionsPatch,
      };
    }
    return base;
  });

  const [waccBySymbol, setWaccBySymbol] = useState<Record<string, WaccInputs>>(
    () => {
      const base = { ...initialPersisted.waccBySymbol };
      if (initialShared?.waccPatch) {
        const targetSym = resolvedInitialSymbol;
        const tickerObj =
          SEED_TICKERS.find((t) => t.symbol === targetSym) || SEED_TICKERS[0];
        base[targetSym] = {
          ...tickerObj.defaultWacc,
          ...(base[targetSym] || {}),
          ...initialShared.waccPatch,
        };
      }
      return base;
    },
  );

  const [overridesBySymbol, setOverridesBySymbol] = useState<
    Record<string, ScheduleOverrides>
  >(initialPersisted.overridesBySymbol);

  const [searchOpen, setSearchOpen] = useState(false);
  // Default collapsed below 2xl (1536px) so 1280px & 1440px screens keep all 3 columns unobstructed
  const [copilotOpen, setCopilotOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1536 : false,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [formulaModalOpen, setFormulaModalOpen] = useState(false);
  const [chartModalTicker, setChartModalTicker] = useState<TickerProfile | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isWakingEngine, setIsWakingEngine] = useState(false);
  const [rippleYearIndex, setRippleYearIndex] = useState<number | null>(null);
  const rippleTimerRef = useRef<number | null>(null);
  const [undoToast, setUndoToast] = useState<{
    ticker: TickerProfile;
    wasActive: boolean;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [backendStatus, setBackendStatus] = useState<{
    online: boolean;
    latencyMs: number | null;
  }>({ online: false, latencyMs: null });

  const activeTicker = useMemo(
    () =>
      allTickers.find((t) => t.symbol.toUpperCase() === activeSymbol.toUpperCase()) ||
      allTickers[0] ||
      SEED_TICKERS[0],
    [allTickers, activeSymbol],
  );

  const allTickersRef = useRef<TickerProfile[]>(allTickers);
  useEffect(() => {
    allTickersRef.current = allTickers;
  }, [allTickers]);

  const activeSymbolRef = useRef<string>(activeSymbol);
  useEffect(() => {
    activeSymbolRef.current = activeSymbol;
  }, [activeSymbol]);

  const activeAssumptions = useMemo<DcfAssumptions>(
    () => ({
      ...activeTicker.defaultAssumptions,
      ...(assumptionsBySymbol[activeTicker.symbol] || {}),
    }),
    [activeTicker, assumptionsBySymbol],
  );

  const activeWacc = useMemo<WaccInputs>(
    () => ({
      ...activeTicker.defaultWacc,
      ...(waccBySymbol[activeTicker.symbol] || {}),
    }),
    [activeTicker, waccBySymbol],
  );

  const activeOverrides = useMemo<ScheduleOverrides>(
    () => overridesBySymbol[activeTicker.symbol] || {},
    [activeTicker.symbol, overridesBySymbol],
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

  // Sync theme attribute to <html>
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Persist zero-friction state to localStorage
  useEffect(() => {
    savePersistedState({
      theme,
      learnMode,
      activeSymbol,
      customTickers,
      removedSeedSymbols,
      assumptionsBySymbol,
      waccBySymbol,
      overridesBySymbol,
    });
  }, [
    theme,
    learnMode,
    activeSymbol,
    customTickers,
    removedSeedSymbols,
    assumptionsBySymbol,
    waccBySymbol,
    overridesBySymbol,
  ]);

  // If URL requested a non-seed ticker not yet loaded, fetch it live on mount
  useEffect(() => {
    if (
      initialShared?.symbol &&
      !allTickers.some(
        (t) => t.symbol.toUpperCase() === initialShared.symbol!.toUpperCase(),
      )
    ) {
      void fetchLiveTicker(initialShared.symbol, {
        onColdStart: setIsWakingEngine,
      })
        .then(({ ticker }) => {
          setCustomTickers((prev) => [ticker, ...prev]);
          setActiveSymbol(ticker.symbol);
          if (initialShared.assumptionsPatch) {
            setAssumptionsBySymbol((prev) => ({
              ...prev,
              [ticker.symbol]: {
                ...ticker.defaultAssumptions,
                ...initialShared.assumptionsPatch,
              },
            }));
          }
          if (initialShared.waccPatch) {
            setWaccBySymbol((prev) => ({
              ...prev,
              [ticker.symbol]: {
                ...ticker.defaultWacc,
                ...initialShared.waccPatch,
              },
            }));
          }
        })
        .catch(() => {
          // Ignore if offline
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Background health ping (non-blocking)
  useEffect(() => {
    void checkBackendHealth().then(setBackendStatus);
  }, []);

  // Global keyboard shortcuts: '/' or 'Cmd/Ctrl + K' opens search modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === '/' && !isTyping && !searchOpen) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen]);

  const updateAssumptions = useCallback(
    (patch: Partial<DcfAssumptions>) => {
      setAssumptionsBySymbol((prev) => ({
        ...prev,
        [activeTicker.symbol]: {
          ...activeTicker.defaultAssumptions,
          ...(prev[activeTicker.symbol] || {}),
          ...patch,
        },
      }));
    },
    [activeTicker],
  );

  const updateWacc = useCallback(
    (patch: Partial<WaccInputs>) => {
      setWaccBySymbol((prev) => ({
        ...prev,
        [activeTicker.symbol]: {
          ...activeTicker.defaultWacc,
          ...(prev[activeTicker.symbol] || {}),
          ...patch,
        },
      }));
    },
    [activeTicker],
  );

  const handleSetOverride = useCallback(
    (yearIndex: number, field: OverrideField, value: number) => {
      const key = buildOverrideKey(yearIndex, field);
      setOverridesBySymbol((prev) => ({
        ...prev,
        [activeTicker.symbol]: {
          ...(prev[activeTicker.symbol] || {}),
          [key]: value,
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
    [activeTicker.symbol],
  );

  const handleResetOverrides = useCallback(() => {
    setOverridesBySymbol((prev) => {
      const next = { ...prev };
      delete next[activeTicker.symbol];
      return next;
    });
  }, [activeTicker.symbol]);

  const handleResetTickerDefaults = useCallback(() => {
    setAssumptionsBySymbol((prev) => {
      const next = { ...prev };
      delete next[activeTicker.symbol];
      return next;
    });
    setWaccBySymbol((prev) => {
      const next = { ...prev };
      delete next[activeTicker.symbol];
      return next;
    });
    handleResetOverrides();
  }, [activeTicker.symbol, handleResetOverrides]);

  const handleResetAll = useCallback(() => {
    clearPersistedState();
    setTheme('light');
    setLearnMode(false);
    setCustomTickers([]);
    setRemovedSeedSymbols([]);
    setAssumptionsBySymbol({});
    setWaccBySymbol({});
    setOverridesBySymbol({});
    setActiveSymbol(SEED_TICKERS[0].symbol);
    setUndoToast(null);
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleRemoveTicker = useCallback((target: TickerProfile): boolean => {
    const currentTickers = allTickersRef.current;
    if (currentTickers.length <= 1) return false;
    const symUpper = target.symbol.toUpperCase();
    if (!currentTickers.some((t) => t.symbol.toUpperCase() === symUpper)) {
      return false;
    }

    const remaining = currentTickers.filter(
      (t) => t.symbol.toUpperCase() !== symUpper,
    );
    if (remaining.length === 0) return false;

    allTickersRef.current = remaining;
    const wasActive = activeSymbolRef.current.toUpperCase() === symUpper;
    if (wasActive) {
      activeSymbolRef.current = remaining[0].symbol;
    }

    if (SEED_TICKERS.some((s) => s.symbol.toUpperCase() === symUpper)) {
      setRemovedSeedSymbols((prev) =>
        prev.includes(symUpper) ? prev : [...prev, symUpper],
      );
    }
    setCustomTickers((prev) =>
      prev.filter((t) => t.symbol.toUpperCase() !== symUpper),
    );

    setActiveSymbol((prevActive) =>
      prevActive.toUpperCase() === symUpper ? remaining[0].symbol : prevActive,
    );

    setUndoToast({ ticker: target, wasActive });
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
    }, 4000);

    return true;
  }, []);

  const handleUndoRemove = useCallback(() => {
    if (!undoToast) return;
    const { ticker, wasActive } = undoToast;
    const symUpper = ticker.symbol.toUpperCase();
    const isSeed = SEED_TICKERS.some((s) => s.symbol.toUpperCase() === symUpper);

    if (isSeed) {
      setRemovedSeedSymbols((prev) =>
        prev.filter((s) => s.toUpperCase() !== symUpper),
      );
    } else {
      setCustomTickers((prev) => {
        const filtered = prev.filter((t) => t.symbol.toUpperCase() !== symUpper);
        return [ticker, ...filtered];
      });
    }

    if (wasActive) {
      setActiveSymbol(ticker.symbol);
    }
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoToast(null);
  }, [undoToast]);

  const handleRestoreSeedDefaults = useCallback(() => {
    setRemovedSeedSymbols([]);
    setUndoToast(null);
  }, []);

  const handleLookupLiveTicker = useCallback(async (symbol: string) => {
    const { ticker } = await fetchLiveTicker(symbol, {
      onColdStart: setIsWakingEngine,
    });
    const symUpper = ticker.symbol.toUpperCase();
    setRemovedSeedSymbols((prev) =>
      prev.filter((s) => s.toUpperCase() !== symUpper),
    );
    setCustomTickers((prev) => {
      const filtered = prev.filter(
        (t) => t.symbol.toUpperCase() !== symUpper,
      );
      return [ticker, ...filtered];
    });
    setActiveSymbol(ticker.symbol);
  }, []);

  const handleShareModel = useCallback(async () => {
    const url = buildShareUrl(
      activeTicker.symbol,
      activeAssumptions,
      valuation.effectiveDiscountRate,
      activeWacc,
      valuation.methodology === 'residual_income',
    );
    window.history.replaceState({}, '', url);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard API fallback ignored if denied
    }
    setShareCopied(true);
    window.setTimeout(() => setShareCopied(false), 2000);
  }, [
    activeTicker.symbol,
    activeAssumptions,
    valuation.effectiveDiscountRate,
    valuation.methodology,
    activeWacc,
  ]);

  const handleExportXlsx = useCallback(async () => {
    setIsExporting(true);
    try {
      const { downloaded } = await exportWorkbookXlsx(
        {
          ticker: activeTicker,
          assumptions: activeAssumptions,
          waccInputs: activeWacc,
          overrides: activeOverrides,
          valuation,
        },
        { onColdStart: setIsWakingEngine },
      );
      if (!downloaded) {
        setFormulaModalOpen(true);
      }
    } finally {
      setIsExporting(false);
    }
  }, [activeTicker, activeAssumptions, activeWacc, activeOverrides, valuation]);

  const totalOverridesCount = useMemo(
    () =>
      Object.values(overridesBySymbol).reduce(
        (sum, map) => sum + Object.keys(map).length,
        0,
      ),
    [overridesBySymbol],
  );

  const learnCtxValue = useMemo(
    () => ({
      learnMode,
      ticker: activeTicker,
      assumptions: activeAssumptions,
      waccInputs: activeWacc,
      valuation,
    }),
    [learnMode, activeTicker, activeAssumptions, activeWacc, valuation],
  );

  return (
    <MotionConfig reducedMotion="user">
      <LearnContext.Provider value={learnCtxValue}>
      <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)] transition-colors duration-200">
        <TopCommandBar
          activeTicker={activeTicker}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          learnMode={learnMode}
          onToggleLearnMode={() => setLearnMode((prev) => !prev)}
          onOpenSearch={() => setSearchOpen(true)}
        onShareModel={handleShareModel}
        shareCopied={shareCopied}
        onExportXlsx={handleExportXlsx}
        isExporting={isExporting}
        copilotOpen={copilotOpen}
        onToggleCopilot={() => setCopilotOpen((prev) => !prev)}
        isWakingEngine={isWakingEngine}
      />

      <div className="flex flex-1 overflow-x-hidden">
        <LeftIconRail
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onOpenSettings={() => setSettingsOpen(true)}
          backendOnline={backendStatus.online}
          latencyMs={backendStatus.latencyMs}
          isWakingEngine={isWakingEngine}
        />

        {/* Modular Tab Router (v1: DCF Engine; v2 slots reserved for Portfolio & News) */}
        <main className="min-w-0 flex-1 overflow-y-auto p-3">
          {activeTab === 'dcf' ? (
            <div className="mx-auto grid max-w-[1920px] grid-cols-1 gap-3 lg:grid-cols-12 xl:grid-cols-[minmax(265px,23fr)_minmax(0,45fr)_minmax(0,32fr)]">
              {/* Column 1 (~22%) */}
              <div className="flex min-w-0 flex-col gap-3 lg:col-span-4 xl:col-span-1">
                <TrackedEquitiesCard
                  tickers={allTickers}
                  activeSymbol={activeTicker.symbol}
                  onSelectTicker={(sym) => setActiveSymbol(sym)}
                  onRemoveTicker={handleRemoveTicker}
                  onOpenPriceChart={(ticker) => setChartModalTicker(ticker)}
                  onOpenSearch={() => setSearchOpen(true)}
                />

                <AssumptionsWaccCard
                  assumptions={activeAssumptions}
                  waccInputs={activeWacc}
                  defaultAssumptions={activeTicker.defaultAssumptions}
                  defaultWacc={activeTicker.defaultWacc}
                  methodology={valuation.methodology}
                  onChangeAssumptions={updateAssumptions}
                  onChangeWacc={updateWacc}
                  onResetTickerDefaults={handleResetTickerDefaults}
                />

                <EvEquityBridgeCard
                  ticker={activeTicker}
                  bridge={valuation.bridge}
                  methodology={valuation.methodology}
                />
              </div>

              {/* Column 2 (~46%) */}
              <div className="flex min-w-0 flex-col gap-3 lg:col-span-8 xl:col-span-1">
                <DiagnosticsStrip
                  diagnostics={valuation.diagnostics}
                  assumptions={activeAssumptions}
                  effectiveDiscountRate={valuation.effectiveDiscountRate}
                  isEtf={isEtfOrFund(activeTicker)}
                />

                <HeroTrajectoryChart
                  ticker={activeTicker}
                  rows={valuation.rows}
                  horizonYears={activeAssumptions.horizonYears}
                  methodology={valuation.methodology}
                  onChangeHorizon={(horizonYears) =>
                    updateAssumptions({ horizonYears })
                  }
                />

                {/* Full-width 5x5 Sensitivity Matrix */}
                <SensitivityMatrixCard
                  ticker={activeTicker}
                  matrix={valuation.sensitivity}
                  methodology={valuation.methodology}
                  onSnapCoordinates={(wacc, terminalGrowth) =>
                    updateAssumptions({
                      terminalMethod: 'gordon',
                      terminalGrowth,
                      useCustomWacc: true,
                      waccOverride: wacc,
                    })
                  }
                />

                {/* Stacked full-width Global Benchmark Yields */}
                <SovereignYieldsCard
                  currentRiskFreeRate={activeWacc.riskFreeRate}
                  onSelectRiskFreeRate={(yield10Y) => {
                    updateAssumptions({ useCustomWacc: false });
                    updateWacc({ riskFreeRate: yield10Y });
                  }}
                />
              </div>

              {/* Column 3 (~32%) */}
              <div className="flex min-w-0 flex-col gap-3 lg:col-span-12 xl:col-span-1">
                <ValuationSnapshotCard
                  ticker={activeTicker}
                  valuation={valuation}
                  rippleActive={rippleYearIndex !== null}
                />

                <ScheduleTableCard
                  ticker={activeTicker}
                  rows={valuation.rows}
                  methodology={valuation.methodology}
                  overrides={activeOverrides}
                  rippleYearIndex={rippleYearIndex}
                  onSetOverride={handleSetOverride}
                  onResetOverrides={handleResetOverrides}
                />

                <PeerMultiplesCard
                  ticker={activeTicker}
                  methodology={valuation.methodology}
                />
              </div>
            </div>
          ) : null}
        </main>

        {/* Far-Right Collapsible Axiom Copilot Drawer */}
        <CopilotDrawer
          open={copilotOpen}
          onClose={() => setCopilotOpen(false)}
          ticker={activeTicker}
          assumptions={activeAssumptions}
          waccInputs={activeWacc}
          overrides={activeOverrides}
          valuation={valuation}
          onApplyPatch={updateAssumptions}
          onOpenPriceChart={(ticker) => setChartModalTicker(ticker)}
        />
      </div>

      {/* Modals */}
      <PriceHistoryModal
        ticker={chartModalTicker}
        fairValuePerShare={
          chartModalTicker && chartModalTicker.symbol === activeTicker.symbol
            ? valuation.bridge.intrinsicPerShare
            : null
        }
        onClose={() => setChartModalTicker(null)}
      />
      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        tickers={allTickers}
        activeSymbol={activeTicker.symbol}
        hasRemovedSeeds={removedSeedSymbols.length > 0}
        onRestoreDefaults={handleRestoreSeedDefaults}
        onSelectExisting={(sym) => setActiveSymbol(sym)}
        onLookupLiveTicker={handleLookupLiveTicker}
      />

      {/* Watchlist Undo Removal Floating Toast (4s) */}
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
                {undoToast.ticker.symbol}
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
        customTickerCount={customTickers.length}
        overrideCount={totalOverridesCount}
      />
      </div>
    </LearnContext.Provider>
    </MotionConfig>
  );
}

export default App;
