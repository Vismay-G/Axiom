import {
  Activity,
  BarChart3,
  Calculator,
  CalendarDays,
  ChevronDown,
  FileSpreadsheet,
  LayoutGrid,
  LineChart,
  Maximize2,
  Minimize2,
  Newspaper,
  NotebookPen,
  SlidersHorizontal,
  Table2,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatPriceValue } from '../workspace/financialFormat';
import { AnalysisWorkbenchCard } from '../components/analysis/AnalysisWorkbenchCard';
import { AssetHeadlinesCard } from '../components/AssetHeadlinesCard';
import { AssumptionsWaccCard } from '../components/AssumptionsWaccCard';
import { PeerMultiplesCard } from '../components/PeerMultiplesCard';
import { ActivityTimelinePanel } from '../components/research/ActivityTimelinePanel';
import {
  FinancialTable,
  type FinancialTableColumn,
} from '../components/research/FinancialTable';
import { HistoricalPricesTab } from '../components/research/HistoricalPricesTab';
import { SavedModelsPanel } from '../components/research/SavedModelsPanel';
import { EquityForecastTab } from '../components/terminal/EquityForecastTab';
import { EquityOverviewTab } from '../components/terminal/EquityOverviewTab';
import { MobileBottomSheet } from '../components/terminal/MobileBottomSheet';
import { isEtfOrFund } from '../engine/valuation';
import type {
  AdvancedSensitivityConfig,
  AnalysisSubTab,
  AssetScenarioState,
  DcfAssumptions,
  HorizonYears,
  OverrideField,
  PeerMultiple,
  ScheduleOverrides,
  TerminalTab,
  TickerProfile,
  TornadoShockMap,
  ValuationResult,
  WaccInputs,
} from '../types/valuation';
import type {
  ActivityTimelineEvent,
  DensityMode,
  ResearchNote,
  ResearchProfile,
  SavedValuationModel,
} from '../workspace/types';

interface TabDef {
  id: TerminalTab;
  label: string;
  icon: typeof LayoutGrid;
}

const EQUITY_TABS_PRIMARY: ReadonlyArray<TabDef> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'valuation', label: 'Valuation', icon: Calculator },
  { id: 'financials', label: 'Financials', icon: Table2 },
  { id: 'forecast', label: 'Forecast', icon: FileSpreadsheet },
  { id: 'prices', label: 'Prices', icon: LineChart },
  { id: 'peers', label: 'Peers', icon: Users },
  { id: 'news', label: 'News', icon: Newspaper },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'notes', label: 'Notes', icon: NotebookPen },
  { id: 'events', label: 'Events', icon: CalendarDays },
];

interface FinRow {
  id: string;
  metric: string;
  unit: string;
  values: Record<string, number>;
}

interface TerminalEquityViewProps {
  isGlobalEquity: boolean;
  allTickers: TickerProfile[];
  activeTicker: TickerProfile;
  activeAssumptions: DcfAssumptions;
  activeWacc: WaccInputs;
  activeOverrides: ScheduleOverrides;
  valuation: ValuationResult;
  rippleYearIndex: number | null;
  terminalTab: TerminalTab;
  onSelectTerminalTab: (tab: TerminalTab) => void;
  analysisSubTab: AnalysisSubTab;
  onSelectAnalysisSubTab: (tab: AnalysisSubTab) => void;
  assumptionsCollapsed: boolean;
  onToggleAssumptionsCollapsed: () => void;
  watchlistPinned: boolean;
  onToggleWatchlistPinned: () => void;
  isStarred: boolean;
  onToggleStar: () => void;
  hasRemovedSeeds: boolean;
  onRestoreDefaults: () => void;
  scenarioState: AssetScenarioState;
  onChangeScenarioState: (next: AssetScenarioState) => void;
  sensitivityConfig: AdvancedSensitivityConfig;
  onChangeSensitivityConfig: (next: AdvancedSensitivityConfig) => void;
  onResetSensitivityConfig: () => void;
  tornadoShocks: TornadoShockMap;
  onChangeTornadoShocks: (next: TornadoShockMap) => void;
  onResetTornadoShocks: () => void;
  onSelectTicker: (symbol: string) => void;
  onRemoveTicker: (symbol: string) => void;
  onOpenPriceChart: (ticker: TickerProfile) => void;
  onOpenSearch: () => void;
  onOpenAllNews: () => void;
  onChangeAssumptions: (patch: Partial<DcfAssumptions>) => void;
  onChangeWacc: (patch: Partial<WaccInputs>) => void;
  onResetTickerDefaults: () => void;
  onChangeHorizon: (horizon: HorizonYears) => void;
  onSetOverride: (yearIndex: number, field: OverrideField, value: number) => void;
  onReplaceOverrides?: (next: ScheduleOverrides) => void;
  onResetOverrides: () => void;
  customPeerSymbols?: string[];
  onChangeCustomPeers?: (nextSymbols: string[] | null) => void;
  onPeersHydrated?: (symbol: string, peers: PeerMultiple[]) => void;
  onOpenPeerValuation?: (symbol: string) => void;
  /* v4.0.0 Research Workspace integrations */
  density?: DensityMode;
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
  savedModels?: SavedValuationModel[];
  onSaveNewModel?: (name: string, desc: string, isPreferred: boolean) => void;
  onUpdateModelVersion?: (modelId: string, note: string) => void;
  onLoadModel?: (model: SavedValuationModel) => void;
  onRenameModel?: (modelId: string, name: string) => void;
  onDuplicateModel?: (modelId: string) => void;
  onSetPreferredModel?: (modelId: string) => void;
  onToggleArchiveModel?: (modelId: string) => void;
  onDeleteModel?: (modelId: string) => void;
  researchProfile?: ResearchProfile;
  activityEvents?: ActivityTimelineEvent[];
  linkedNotes?: ResearchNote[];
  onCreateNoteForAsset?: () => void;
  onOpenNoteById?: (noteId: string) => void;
  onOpenCalendar?: () => void;
  onLaunchSimulation?: (symbol: string) => void;
  showCompactBanner?: boolean;
}

export function TerminalEquityView({
  activeTicker,
  activeAssumptions,
  activeWacc,
  activeOverrides,
  valuation,
  rippleYearIndex,
  terminalTab,
  onSelectTerminalTab,
  analysisSubTab,
  onSelectAnalysisSubTab,
  assumptionsCollapsed,
  onToggleAssumptionsCollapsed,
  scenarioState,
  onChangeScenarioState,
  sensitivityConfig,
  onChangeSensitivityConfig,
  onResetSensitivityConfig,
  tornadoShocks,
  onChangeTornadoShocks,
  onResetTornadoShocks,
  onOpenPriceChart,
  onOpenAllNews,
  onChangeAssumptions,
  onChangeWacc,
  onResetTickerDefaults,
  onChangeHorizon,
  onSetOverride,
  onReplaceOverrides,
  onResetOverrides,
  customPeerSymbols,
  onChangeCustomPeers,
  onPeersHydrated,
  onOpenPeerValuation,
  density = 'compact',
  focusMode = false,
  onToggleFocusMode,
  savedModels = [],
  onSaveNewModel,
  onUpdateModelVersion,
  onLoadModel,
  onRenameModel,
  onDuplicateModel,
  onSetPreferredModel,
  onToggleArchiveModel,
  onDeleteModel,
  researchProfile,
  activityEvents = [],
  linkedNotes = [],
  onCreateNoteForAsset,
  onOpenNoteById,
  onOpenCalendar,
  onLaunchSimulation,
  showCompactBanner = false,
}: TerminalEquityViewProps) {
  const [mobileAssumptionsOpen, setMobileAssumptionsOpen] = useState(false);
  const [moreTabsOpen, setMoreTabsOpen] = useState(false);
  const moreTabsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreTabsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (moreTabsRef.current && !moreTabsRef.current.contains(e.target as Node)) {
        setMoreTabsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMoreTabsOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [moreTabsOpen]);

  const isEtf = isEtfOrFund(activeTicker);
  const isBank = valuation.methodology === 'residual_income';
  const sym = activeTicker.currencySymbol;
  const isUpside = valuation.upsidePct >= 0;
  const normalizedTab: TerminalTab = terminalTab === 'analysis' ? 'valuation' : terminalTab;

  const instrumentActivityCount = useMemo(
    () =>
      activityEvents.filter(
        (e) => e.instrumentId.toUpperCase() === activeTicker.symbol.toUpperCase(),
      ).length,
    [activeTicker.symbol, activityEvents],
  );

  // Build spreadsheet-grade Financial Statements rows
  const { finRows, finCols } = useMemo(() => {
    const hist = activeTicker.historical || [];
    const years = hist.map((h) => h.year);
    const unit = `${sym} ${activeTicker.unitLabel}`;
    const makeRow = (id: string, metric: string, getter: (h: (typeof hist)[number]) => number): FinRow => {
      const values: Record<string, number> = {};
      for (const h of hist) values[h.year] = getter(h);
      return { id, metric, unit, values };
    };
    const rows: FinRow[] = isBank
      ? [
          makeRow('ni', 'Net Income', (h) => h.netIncome),
          makeRow('bv', 'Book Value of Equity', (h) => h.bookValue),
          makeRow('rev', 'Total Income / Revenue', (h) => h.revenue),
        ]
      : [
          makeRow('rev', 'Revenue', (h) => h.revenue),
          makeRow('ebit', 'Operating Profit (EBIT)', (h) => h.ebit),
          makeRow('ni', 'Net Income', (h) => h.netIncome),
          makeRow('da', 'Depreciation & Amortization (D&A)', (h) => h.da),
          makeRow('capex', 'Capital Expenditure (CapEx)', (h) => h.capex),
          makeRow('nwc', 'Working Capital Change (ΔNWC)', (h) => h.nwcChange),
          makeRow('bv', 'Book Value of Equity', (h) => h.bookValue),
        ];

    const cols: FinancialTableColumn<FinRow>[] = [
      {
        id: 'metric',
        label: `Line Item (${unit})`,
        sticky: true,
        defaultWidth: 230,
        sortValue: (r) => r.metric,
        render: (r) => <span className="font-medium text-[var(--ink-primary)]">{r.metric}</span>,
        exportValue: (r) => r.metric,
      },
      ...years.map<FinancialTableColumn<FinRow>>((yr) => ({
        id: yr,
        label: yr,
        numeric: true,
        unit,
        sortValue: (r) => r.values[yr],
        rawValue: (r) => r.values[yr],
        render: (r) => {
          const val = r.values[yr];
          return Number.isFinite(val)
            ? val.toLocaleString('en-US', { maximumFractionDigits: 1 })
            : '—';
        },
        exportValue: (r) => (Number.isFinite(r.values[yr]) ? Number(r.values[yr].toFixed(2)) : ''),
      })),
    ];

    return { finRows: rows, finCols: cols };
  }, [activeTicker.historical, activeTicker.unitLabel, isBank, sym]);

  const highlightSummary = useMemo(() => {
    const revFmt = `${sym}${activeTicker.ltmRevenue.toLocaleString('en-US', { maximumFractionDigits: 0 })} ${activeTicker.unitLabel}`;
    const marginPct =
      activeTicker.ltmRevenue > 0
        ? (activeTicker.ltmEbit / activeTicker.ltmRevenue) * 100
        : null;
    if (isEtf) {
      return `${activeTicker.name} (${activeTicker.symbol}) trades on ${activeTicker.exchange} at ${sym}${activeTicker.spotPrice.toFixed(2)}. DCF equity valuation is disabled for ETFs and pooled funds.`;
    }
    const modelLabel = isBank ? 'Residual Income (Bank Equity)' : 'FCFF DCF';
    const marginText = marginPct !== null ? ` with a ${marginPct.toFixed(1)}% EBIT margin` : '';
    const fvText = `${sym}${valuation.bridge.intrinsicPerShare.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const gapText = `${isUpside ? '+' : ''}${valuation.upsidePct.toFixed(1)}%`;
    const revPeriodLabel =
      activeTicker.historical?.[activeTicker.historical.length - 1]?.year &&
      activeTicker.historical[activeTicker.historical.length - 1].year !== 'LTM' &&
      activeTicker.historical[activeTicker.historical.length - 1].year !== 'HIST'
        ? `FY${activeTicker.historical[activeTicker.historical.length - 1].year}`
        : 'LTM';
    return `${activeTicker.name} reported ${revPeriodLabel} revenue of ${revFmt}${marginText}. Under the active ${modelLabel} model (${valuation.effectiveDiscountRate.toFixed(2)}% discount rate), implied intrinsic value is ${fvText} (${gapText} vs spot).`;
  }, [
    activeTicker.historical,
    activeTicker.exchange,
    activeTicker.ltmEbit,
    activeTicker.ltmRevenue,
    activeTicker.name,
    activeTicker.spotPrice,
    activeTicker.symbol,
    activeTicker.unitLabel,
    isBank,
    isEtf,
    isUpside,
    sym,
    valuation.bridge.intrinsicPerShare,
    valuation.effectiveDiscountRate,
    valuation.upsidePct,
  ]);

  const activeTabCountLabel = EQUITY_TABS_PRIMARY.length;
  void activeTabCountLabel;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Compact Inline Summary Banner (shown on mobile or when inspector is collapsed) */}
      {showCompactBanner ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-divider)] bg-[var(--bg-header)] px-3.5 py-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-[14px] font-semibold text-[var(--ink-primary)]">
                {activeTicker.name}
              </span>
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                {activeTicker.symbol}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3 font-mono text-[12px] tabular-nums">
            <button
              type="button"
              onClick={() => onOpenPriceChart(activeTicker)}
              className="font-semibold text-[var(--ink-primary)] hover:underline"
            >
              {sym}
              {activeTicker.spotPrice.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </button>
            {!isEtf ? (
              <span
                className="rounded-[4px] border px-1.5 py-0.5 text-[11px] font-semibold"
                style={{
                  color: isUpside ? 'var(--pos-ink)' : 'var(--neg-ink)',
                  backgroundColor: isUpside ? 'var(--pos-bg)' : 'var(--neg-bg)',
                  borderColor: isUpside ? 'var(--pos-border)' : 'var(--neg-border)',
                }}
              >
                FV {formatPriceValue(valuation.bridge.intrinsicPerShare, sym, 0)} ({isUpside ? '+' : ''}
                {valuation.upsidePct.toFixed(1)}%)
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => setMobileAssumptionsOpen(true)}
              className="axiom-btn axiom-btn-secondary h-7 px-2 text-[11px] lg:hidden"
            >
              <SlidersHorizontal className="h-3 w-3" />
              Inputs
            </button>
          </div>
        </div>
      ) : null}

      {/* Compact Underline Horizontal Terminal Tabs (Reference Style) */}
      <div className="flex h-[38px] shrink-0 items-center justify-between gap-2 border-b border-[var(--border-divider)] bg-[var(--bg-panel)] px-3">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <div
            role="tablist"
            aria-label="Terminal research tabs"
            className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto"
          >
            {EQUITY_TABS_PRIMARY.map((tab, idx) => {
              const Icon = tab.icon;
              const active = normalizedTab === tab.id;
              const hideInCompactOverflow = idx >= 6;
              const hideOnPhone = idx >= 4;
              const badge =
                tab.id === 'activity' && instrumentActivityCount > 0
                  ? instrumentActivityCount
                  : tab.id === 'notes' && linkedNotes.length > 0
                    ? linkedNotes.length
                    : undefined;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectTerminalTab(tab.id)}
                  className={`relative flex h-[38px] shrink-0 items-center gap-1 px-1.5 text-[11.5px] transition-colors sm:px-2 sm:text-[12px] ${
                    hideInCompactOverflow
                      ? 'hidden 2xl:flex'
                      : hideOnPhone
                        ? 'hidden sm:flex'
                        : 'flex'
                  } ${
                    active
                      ? 'font-semibold text-[var(--ink-primary)]'
                      : 'font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Icon className="hidden h-3.5 w-3.5 shrink-0 2xl:block" strokeWidth={1.75} />
                  <span className="whitespace-nowrap">{tab.label}</span>
                  {badge !== undefined ? (
                    <span className="font-mono text-[10px] tabular-nums text-[var(--ink-muted)]">
                      {badge}
                    </span>
                  ) : null}
                  {active ? (
                    <motion.span
                      layoutId="equity-v2-tab-underline"
                      transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                      className="absolute inset-x-1 bottom-0 h-[2px] bg-[var(--ink-primary)]"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Overflow menu sits OUTSIDE overflow-x-auto tablist so dropdown is never vertically clipped */}
          <div ref={moreTabsRef} className="relative shrink-0 2xl:hidden">
            <button
              type="button"
              onClick={() => setMoreTabsOpen((p) => !p)}
              aria-expanded={moreTabsOpen}
              aria-haspopup="menu"
              className={`flex h-[38px] items-center gap-1 px-2 text-[12px] font-medium ${
                EQUITY_TABS_PRIMARY.slice(4).some((t) => t.id === normalizedTab)
                  ? 'font-semibold text-[var(--ink-primary)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <span>More</span>
              <ChevronDown className="h-3 w-3" />
            </button>
            {moreTabsOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-[38px] z-50 w-40 rounded-[7px] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1 shadow-xl sm:left-0 sm:right-auto"
              >
                {EQUITY_TABS_PRIMARY.slice(4).map((t, sliceIdx) => {
                  const Icon = t.icon;
                  const onlyPhone = sliceIdx < 2;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectTerminalTab(t.id);
                        setMoreTabsOpen(false);
                      }}
                      className={`${onlyPhone ? 'flex sm:hidden' : 'flex'} w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left text-[12px] ${
                        normalizedTab === t.id
                          ? 'bg-[var(--bg-selected)] font-semibold text-[var(--ink-primary)]'
                          : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!showCompactBanner ? (
            <button
              type="button"
              onClick={() => setMobileAssumptionsOpen(true)}
              aria-label="Open valuation inputs"
              title="Open valuation inputs"
              className="axiom-btn axiom-btn-ghost h-7 px-2 text-[11px] lg:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
          ) : null}
          {onToggleFocusMode ? (
            <button
              type="button"
              onClick={onToggleFocusMode}
              title={focusMode ? 'Exit Focus Mode (Esc)' : 'Focus Mode — hide side panels'}
              aria-label={focusMode ? 'Exit Focus Mode' : 'Enter Focus Mode'}
              aria-pressed={focusMode}
              className="axiom-btn axiom-btn-ghost h-7 px-2 text-[11.5px]"
            >
              {focusMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{focusMode ? 'Exit focus' : 'Focus'}</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Main Workspace Scroll Region */}
      <div className="axiom-thin-scroll min-h-0 flex-1 overflow-y-auto px-3.5 py-4 sm:px-5">
        {normalizedTab === 'overview' ? (
          <div className="space-y-4">
            {/* Highlights Section (Reference-Inspired) */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ink-primary)]">
                <BarChart3 className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                <span>Highlights</span>
              </div>
              <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-surface)] px-3.5 py-3">
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-muted)]">
                  <span>Summary</span>
                  <span className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-1 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--ink-secondary)]">
                    DETERMINISTIC
                  </span>
                </div>
                <p className="text-[12.5px] leading-relaxed text-[var(--ink-primary)]">
                  {highlightSummary}
                </p>
              </div>

              {/* 3 Compact Context Cards */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => onSelectTerminalTab('valuation')}
                  className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] p-3 text-left transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <div className="text-[11px] text-[var(--ink-muted)]">Valuation signal</div>
                  <div className="mt-1 text-[13.5px] font-semibold text-[var(--ink-primary)]">
                    {isEtf
                      ? 'ETF / Fund (No DCF)'
                      : isUpside
                        ? 'Below intrinsic value'
                        : 'Above intrinsic value'}
                  </div>
                  <div className="mt-0.5 font-mono text-[11.5px] tabular-nums">
                    {isEtf ? (
                      <span className="text-[var(--ink-muted)]">Use Fund view</span>
                    ) : (
                      <>
                        <span className="text-[var(--ink-secondary)]">
                          Fair {formatPriceValue(valuation.bridge.intrinsicPerShare, sym, 2)}{' '}
                        </span>
                        <span style={{ color: isUpside ? 'var(--pos-ink)' : 'var(--neg-ink)' }}>
                          {isUpside ? '+' : ''}{valuation.upsidePct.toFixed(1)}%
                        </span>
                      </>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => (onOpenCalendar ? onOpenCalendar() : onSelectTerminalTab('events'))}
                  className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] p-3 text-left transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <div className="text-[11px] text-[var(--ink-muted)]">Upcoming review</div>
                  <div className="mt-1 text-[13.5px] font-semibold text-[var(--ink-primary)]">
                    {researchProfile?.nextReviewDate || 'No review scheduled'}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[var(--ink-secondary)]">
                    {savedModels.filter((m) => m.instrumentId.toUpperCase() === activeTicker.symbol.toUpperCase()).length} saved valuation model(s)
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectTerminalTab('notes')}
                  className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] p-3 text-left transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <div className="text-[11px] text-[var(--ink-muted)]">Personal research</div>
                  <div className="mt-1 text-[13.5px] font-semibold text-[var(--ink-primary)]">
                    {researchProfile?.status || 'Unreviewed'}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[var(--ink-secondary)]">
                    {researchProfile?.conviction ? `Conviction ${researchProfile.conviction}/5` : 'No conviction rating'} · {linkedNotes.length} note(s)
                  </div>
                </button>
              </div>
            </section>

            {/* Existing Overview Charts, Diagnostics & EV Bridge */}
            <EquityOverviewTab
              ticker={activeTicker}
              assumptions={activeAssumptions}
              riskFreeRate={activeWacc.riskFreeRate}
              valuation={valuation}
              onChangeHorizon={onChangeHorizon}
              onOpenPriceChart={onOpenPriceChart}
              onSelectRiskFreeRate={(rate) => onChangeWacc({ riskFreeRate: rate })}
            />
          </div>
        ) : null}

        {normalizedTab === 'valuation' ? (
          <div className="space-y-4">
            {onSaveNewModel && onUpdateModelVersion && onLoadModel && onRenameModel && onDuplicateModel && onSetPreferredModel && onToggleArchiveModel && onDeleteModel ? (
              <SavedModelsPanel
                ticker={activeTicker}
                currentAssumptions={activeAssumptions}
                currentWacc={activeWacc}
                currentOverrides={activeOverrides}
                currentValuation={valuation}
                models={savedModels}
                onSaveNew={onSaveNewModel}
                onUpdateNewVersion={onUpdateModelVersion}
                onLoadModel={onLoadModel}
                onRename={onRenameModel}
                onDuplicate={onDuplicateModel}
                onSetPreferred={onSetPreferredModel}
                onToggleArchive={onToggleArchiveModel}
                onDelete={onDeleteModel}
              />
            ) : null}

            <div className={`grid grid-cols-1 gap-4 ${assumptionsCollapsed ? '' : '2xl:grid-cols-[290px_minmax(0,1fr)]'}`}>
              {assumptionsCollapsed ? (
                <div className="flex justify-start">
                  <button
                    type="button"
                    onClick={onToggleAssumptionsCollapsed}
                    className="axiom-btn axiom-btn-secondary"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Show Assumptions Editor
                  </button>
                </div>
              ) : (
                <aside className="min-w-0">
                  <AssumptionsWaccCard
                    assumptions={activeAssumptions}
                    waccInputs={activeWacc}
                    defaultAssumptions={activeTicker.defaultAssumptions}
                    defaultWacc={activeTicker.defaultWacc}
                    methodology={valuation.methodology}
                    sovereignBenchmarkLabel={activeTicker.sovereignBenchmarkLabel}
                    sovereignBenchmarkYield={activeTicker.sovereignBenchmarkYield}
                    onChangeAssumptions={onChangeAssumptions}
                    onChangeWacc={onChangeWacc}
                    onResetTickerDefaults={onResetTickerDefaults}
                    onCollapse={onToggleAssumptionsCollapsed}
                  />
                </aside>
              )}

              <div className="min-w-0">
                <AnalysisWorkbenchCard
                  activeSubTab={analysisSubTab}
                  onSelectSubTab={onSelectAnalysisSubTab}
                  ticker={activeTicker}
                  assumptions={activeAssumptions}
                  waccInputs={activeWacc}
                  overrides={activeOverrides}
                  methodology={valuation.methodology}
                  isEtf={isEtf}
                  scenarioState={scenarioState}
                  onChangeScenarioState={onChangeScenarioState}
                  sensitivityConfig={sensitivityConfig}
                  onChangeSensitivityConfig={onChangeSensitivityConfig}
                  onResetSensitivityConfig={onResetSensitivityConfig}
                  tornadoShocks={tornadoShocks}
                  onChangeTornadoShocks={onChangeTornadoShocks}
                  onResetTornadoShocks={onResetTornadoShocks}
                  onApplyAssumptionsPatch={onChangeAssumptions}
                />
              </div>
            </div>
          </div>
        ) : null}

        {normalizedTab === 'financials' ? (
          <FinancialTable
            title={`${activeTicker.name} — Historical Financial Statements`}
            subtitle={`${activeTicker.symbol} · Values in ${sym} ${activeTicker.unitLabel} · Source: ${activeTicker.provenance?.fundamentalsProvider || (activeTicker.isSeed ? 'Bundled Reference' : 'Yahoo Finance')}`}
            rows={finRows}
            columns={finCols}
            density={density}
            exportFilename={`${activeTicker.symbol}_financials`}
          />
        ) : null}

        {normalizedTab === 'forecast' ? (
          <EquityForecastTab
            ticker={activeTicker}
            assumptions={activeAssumptions}
            waccInputs={activeWacc}
            rows={valuation.rows}
            horizonYears={activeAssumptions.horizonYears}
            methodology={valuation.methodology}
            overrides={activeOverrides}
            rippleYearIndex={rippleYearIndex}
            totalPvExplicit={valuation.bridge.pvExplicit}
            onChangeHorizon={onChangeHorizon}
            onSetOverride={onSetOverride}
            onReplaceOverrides={onReplaceOverrides}
            onResetOverrides={onResetOverrides}
          />
        ) : null}

        {normalizedTab === 'prices' ? (
          <HistoricalPricesTab
            symbol={activeTicker.symbol}
            name={activeTicker.name}
            workspace={activeTicker.symbol.endsWith('.NS') || activeTicker.symbol.endsWith('.BO') ? 'indian_stocks' : 'global_stocks'}
            currencySymbol={sym}
            density={density}
            onLaunchSimulation={onLaunchSimulation}
          />
        ) : null}

        {normalizedTab === 'peers' ? (
          <PeerMultiplesCard
            ticker={activeTicker}
            methodology={valuation.methodology}
            spacious
            customPeerSymbols={customPeerSymbols}
            onChangeCustomPeers={onChangeCustomPeers}
            onPeersHydrated={onPeersHydrated}
            onOpenPeerValuation={onOpenPeerValuation}
          />
        ) : null}

        {normalizedTab === 'news' ? (
          <AssetHeadlinesCard
            symbol={activeTicker.symbol}
            title={`${activeTicker.symbol} Market Headlines`}
            query={`${activeTicker.name} ${activeTicker.symbol.replace('.NS', '').replace('.BO', '')} stock`}
            maxItems={12}
            onOpenAllNews={onOpenAllNews}
          />
        ) : null}

        {normalizedTab === 'events' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] px-4 py-3">
              <div>
                <h3 className="text-[13.5px] font-semibold text-[var(--ink-primary)]">
                  Events &amp; Reminders — {activeTicker.symbol}
                </h3>
                <p className="text-[11.5px] text-[var(--ink-muted)]">
                  Corporate actions, earnings, dividends, and your scheduled review reminders.
                </p>
              </div>
              {onOpenCalendar ? (
                <button type="button" onClick={onOpenCalendar} className="axiom-btn axiom-btn-primary">
                  Open full Calendar
                </button>
              ) : null}
            </div>
            {researchProfile?.nextReviewDate ? (
              <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] p-3.5 text-[12.5px]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--ink-primary)]">Scheduled thesis review</span>
                  <span className="font-mono text-[11.5px] text-[var(--ink-muted)]">{researchProfile.nextReviewDate}</span>
                </div>
                {researchProfile.thesis ? (
                  <p className="mt-1 text-[12px] text-[var(--ink-secondary)]">{researchProfile.thesis}</p>
                ) : null}
              </div>
            ) : (
              <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] px-4 py-8 text-center text-[12px] text-[var(--ink-muted)]">
                No personal review date scheduled for {activeTicker.symbol}. Set one under Personal research in the Asset Inspector.
              </div>
            )}
          </div>
        ) : null}

        {normalizedTab === 'activity' ? (
          <ActivityTimelinePanel
            instrumentId={activeTicker.symbol}
            events={activityEvents}
            onNavigate={(target) => {
              if (target.kind === 'note' && onOpenNoteById) onOpenNoteById(target.id);
              else if (target.kind === 'model') onSelectTerminalTab('valuation');
              else if (target.kind === 'calendar' && onOpenCalendar) onOpenCalendar();
            }}
          />
        ) : null}

        {normalizedTab === 'notes' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--ink-primary)]">
                  Research notes linked to {activeTicker.symbol}
                </h3>
                <p className="text-[11.5px] text-[var(--ink-muted)]">
                  {linkedNotes.length} note{linkedNotes.length === 1 ? '' : 's'} linked or mentioning ${activeTicker.symbol.replace(/\.(NS|BO)$/i, '')}
                </p>
              </div>
              {onCreateNoteForAsset ? (
                <button type="button" onClick={onCreateNoteForAsset} className="axiom-btn axiom-btn-primary">
                  + New note
                </button>
              ) : null}
            </div>
            {linkedNotes.length === 0 ? (
              <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] px-4 py-10 text-center text-[12px] text-[var(--ink-muted)]">
                No notes linked to {activeTicker.symbol} yet. Create an investment thesis or earnings review note.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-divider)] rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)]">
                {linkedNotes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onOpenNoteById?.(n.id)}
                    className="block w-full px-4 py-3 text-left hover:bg-[var(--bg-hover)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--ink-primary)]">{n.title}</span>
                      <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">{n.updatedAt.slice(0, 10)}</span>
                    </div>
                    <p className="mt-1 truncate text-[12px] text-[var(--ink-secondary)]">
                      {n.plainText || 'Empty note'}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* Mobile Assumptions Bottom Sheet */}
      <MobileBottomSheet
        open={mobileAssumptionsOpen}
        onClose={() => setMobileAssumptionsOpen(false)}
        title={isBank ? 'Bank Model Assumptions' : 'DCF Assumptions'}
        subtitle={`${activeTicker.symbol} · ${activeTicker.exchange}`}
      >
        <AssumptionsWaccCard
          assumptions={activeAssumptions}
          waccInputs={activeWacc}
          defaultAssumptions={activeTicker.defaultAssumptions}
          defaultWacc={activeTicker.defaultWacc}
          methodology={valuation.methodology}
          sovereignBenchmarkLabel={activeTicker.sovereignBenchmarkLabel}
          sovereignBenchmarkYield={activeTicker.sovereignBenchmarkYield}
          onChangeAssumptions={onChangeAssumptions}
          onChangeWacc={onChangeWacc}
          onResetTickerDefaults={onResetTickerDefaults}
          embedded
        />
      </MobileBottomSheet>
    </div>
  );
}
