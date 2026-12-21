import { SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AnalysisWorkbenchCard } from '../components/analysis/AnalysisWorkbenchCard';
import { AssetHeadlinesCard } from '../components/AssetHeadlinesCard';
import { AssumptionsWaccCard } from '../components/AssumptionsWaccCard';
import { PeerMultiplesCard } from '../components/PeerMultiplesCard';
import { EquityForecastTab } from '../components/terminal/EquityForecastTab';
import { EquityOverviewTab } from '../components/terminal/EquityOverviewTab';
import { MobileBottomSheet } from '../components/terminal/MobileBottomSheet';
import {
  TerminalSubNav,
  type TerminalSubNavItem,
} from '../components/terminal/TerminalSubNav';
import {
  TerminalValuationHeader,
  type ValuationHeaderMetric,
} from '../components/terminal/TerminalValuationHeader';
import {
  WatchlistListContent,
  type WatchlistEntryItem,
} from '../components/terminal/WatchlistPopoverSheet';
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

const EQUITY_TERMINAL_TABS: ReadonlyArray<TerminalSubNavItem<TerminalTab>> = [
  { id: 'overview', label: 'Overview' },
  { id: 'analysis', label: 'Analysis' },
  { id: 'forecast', label: 'Forecast' },
  { id: 'peers', label: 'Peers' },
  { id: 'news', label: 'News' },
];

function buildTickerSparkline(ticker: TickerProfile): number[] {
  const hist = ticker.historical;
  const series =
    hist.length >= 3 ? hist.map((h) => h.ebit || h.revenue || h.netIncome) : [];
  const base = series.length >= 3 ? series : [100, 102, 101, 104, 103];
  const last = base[base.length - 1] || 100;
  const tilt = ticker.dayChangePct >= 0 ? 1.035 : 0.965;
  return [...base, last * tilt];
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
}

export function TerminalEquityView({
  isGlobalEquity,
  allTickers,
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
  watchlistPinned,
  onToggleWatchlistPinned,
  isStarred,
  onToggleStar,
  hasRemovedSeeds,
  onRestoreDefaults,
  scenarioState,
  onChangeScenarioState,
  sensitivityConfig,
  onChangeSensitivityConfig,
  onResetSensitivityConfig,
  tornadoShocks,
  onChangeTornadoShocks,
  onResetTornadoShocks,
  onSelectTicker,
  onRemoveTicker,
  onOpenPriceChart,
  onOpenSearch,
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
}: TerminalEquityViewProps) {
  const [mobileAssumptionsOpen, setMobileAssumptionsOpen] = useState(false);
  // Natural collapse for Peers & News preserves user's saved valuation preference
  const [peersNewsExpanded, setPeersNewsExpanded] = useState(false);

  const isEtf = isEtfOrFund(activeTicker);
  const isBank = valuation.methodology === 'residual_income';
  const isContextualTab = terminalTab === 'peers' || terminalTab === 'news';
  const isLeftColumnCollapsed = isContextualTab
    ? !peersNewsExpanded
    : assumptionsCollapsed;

  const handleToggleLeftCollapse = () => {
    if (isContextualTab) {
      setPeersNewsExpanded((prev) => !prev);
    } else {
      onToggleAssumptionsCollapsed();
    }
  };

  const handleTabChange = (nextTab: TerminalTab) => {
    setPeersNewsExpanded(false);
    onSelectTerminalTab(nextTab);
  };

  const sym = activeTicker.currencySymbol;
  const isUpside = valuation.upsidePct >= 0;

  const headerMetrics: ValuationHeaderMetric[] = useMemo(() => {
    const spotFmt = `${sym}${activeTicker.spotPrice.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
    const fvFmt = isEtf
      ? 'N/A'
      : `${sym}${valuation.bridge.intrinsicPerShare.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`;
    const upsideFmt = isEtf
      ? 'ETF / Fund'
      : `${isUpside ? '+' : ''}${valuation.upsidePct.toFixed(1)}%`;
    const rateLabel = isBank ? 'Cost of Equity' : 'WACC';
    const rateFmt = `${valuation.effectiveDiscountRate.toFixed(2)}%`;

    return [
      {
        label: 'Market Price',
        value: spotFmt,
        onClick: () => onOpenPriceChart(activeTicker),
        clickTitle: `Open ${activeTicker.symbol} price chart`,
      },
      {
        label: 'Fair Value',
        value: fvFmt,
      },
      {
        label: 'Upside',
        value: upsideFmt,
        tone: isEtf ? 'neutral' : isUpside ? 'positive' : 'negative',
        isBadge: !isEtf,
      },
      {
        label: rateLabel,
        value: rateFmt,
      },
    ];
  }, [
    activeTicker,
    isBank,
    isEtf,
    isUpside,
    onOpenPriceChart,
    sym,
    valuation.bridge.intrinsicPerShare,
    valuation.effectiveDiscountRate,
    valuation.upsidePct,
  ]);

  const watchlistItems: WatchlistEntryItem[] = useMemo(
    () =>
      allTickers.map((t) => ({
        id: t.symbol,
        symbol: t.symbol,
        name: t.name,
        sublabel: `${t.exchange} · ${t.sector}`,
        priceText: `${t.currencySymbol}${t.spotPrice.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`,
        dayChangePct: t.dayChangePct,
        sparkline: buildTickerSparkline(t),
      })),
    [allTickers],
  );

  const handleOpenChartById = (symbol: string) => {
    const found = allTickers.find((t) => t.symbol === symbol);
    if (found) onOpenPriceChart(found);
  };

  const tickerById = useMemo(
    () => new Map(allTickers.map((t) => [t.symbol, t])),
    [allTickers],
  );
  const canRemoveWatchlist = allTickers.length > 1;

  const mobileSheetSummary = (
    <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2">
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Market
        </div>
        <div className="font-mono text-xs font-bold text-[var(--ink-primary)] tabular-nums">
          {sym}
          {activeTicker.spotPrice.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </div>
      </div>
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Fair Value
        </div>
        <div className="font-mono text-xs font-bold text-[var(--ink-primary)] tabular-nums">
          {isEtf
            ? 'N/A'
            : `${sym}${valuation.bridge.intrinsicPerShare.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}`}
        </div>
      </div>
      <div className="text-right">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Upside
        </div>
        <div
          className="font-mono text-xs font-bold tabular-nums"
          style={{
            color: isEtf
              ? 'var(--ink-muted)'
              : isUpside
                ? 'var(--pos-ink)'
                : 'var(--neg-ink)',
          }}
        >
          {isEtf
            ? 'N/A'
            : `${isUpside ? '+' : ''}${valuation.upsidePct.toFixed(1)}%`}
        </div>
      </div>
    </div>
  );

  return (
    <div className="pb-12">
      {/* Persistent Full-Width Valuation Header */}
      <TerminalValuationHeader
        title={activeTicker.name}
        subtitle={`${activeTicker.symbol} · ${activeTicker.exchange} · ${activeTicker.sector}`}
        metrics={headerMetrics}
        isStarred={isStarred}
        onToggleStar={onToggleStar}
        watchlistTitle={
          isGlobalEquity ? 'Global Equities Watchlist' : 'Indian Equities Watchlist'
        }
        watchlistItems={watchlistItems}
        activeWatchlistId={activeTicker.symbol}
        canRemoveWatchlistItem={canRemoveWatchlist}
        watchlistPinned={watchlistPinned}
        hasRemovedSeeds={hasRemovedSeeds}
        onSelectWatchlistItem={onSelectTicker}
        onRemoveWatchlistItem={onRemoveTicker}
        onOpenChartFromWatchlist={(id) => {
          const found = tickerById.get(id);
          if (found) onOpenPriceChart(found);
          else handleOpenChartById(id);
        }}
        onOpenAddWatchlist={onOpenSearch}
        onTogglePinWatchlist={onToggleWatchlistPinned}
        onRestoreWatchlistDefaults={onRestoreDefaults}
        onOpenMobileAssumptions={() => setMobileAssumptionsOpen(true)}
        mobileAssumptionsLabel="Assumptions"
      />

      {/* Underlined Internal Terminal Navigation */}
      <TerminalSubNav
        items={EQUITY_TERMINAL_TABS}
        activeId={terminalTab}
        onSelect={handleTabChange}
        layoutId="equity-terminal-subnav"
        onOpenMobileAssumptions={() => setMobileAssumptionsOpen(true)}
        assumptionsLabel="Assumptions"
      />

      {/* Two-Column Desktop Analytical Workspace */}
      <div className="axiom-container pt-5 md:pt-6">
        {/* Collapsed Assumptions Quick-Restore Strip (Desktop lg+) */}
        {isLeftColumnCollapsed ? (
          <div className="mb-4 hidden items-center justify-between gap-3 lg:flex">
            <button
              type="button"
              onClick={handleToggleLeftCollapse}
              className="inline-flex min-h-[36px] items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isBank ? 'Show Model Assumptions' : 'Show DCF Assumptions'}
              </span>
            </button>
          </div>
        ) : null}

        <div
          className={`grid grid-cols-1 gap-6 ${
            isLeftColumnCollapsed
              ? ''
              : 'lg:grid-cols-[minmax(300px,340px)_minmax(0,1fr)] xl:grid-cols-[minmax(320px,360px)_minmax(0,1fr)]'
          }`}
        >
          {/* Left Column (~25%, 300-360px): Optional Pinned Watchlist + Assumptions */}
          {!isLeftColumnCollapsed ? (
            <aside className="hidden min-w-0 space-y-5 lg:block">
              {watchlistPinned ? (
                <section className="axiom-card rounded-3xl p-4 sm:p-5">
                  <WatchlistListContent
                    title={
                      isGlobalEquity ? 'Global Watchlist' : 'India Watchlist'
                    }
                    items={watchlistItems}
                    activeId={activeTicker.symbol}
                    canRemove={canRemoveWatchlist}
                    pinned={watchlistPinned}
                    hasRemovedSeeds={hasRemovedSeeds}
                    onSelect={onSelectTicker}
                    onRemove={onRemoveTicker}
                    onOpenChart={handleOpenChartById}
                    onOpenAdd={onOpenSearch}
                    onTogglePin={onToggleWatchlistPinned}
                    onRestoreDefaults={onRestoreDefaults}
                    compactMaxHeightClass="max-h-[250px]"
                  />
                </section>
              ) : null}

              <div
                style={{ top: 'calc(var(--axiom-header-h, 56px) + 1rem)' }}
                className="sticky"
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
                  onCollapse={handleToggleLeftCollapse}
                />
              </div>
            </aside>
          ) : null}

          {/* Right Column (~75% or 100% when collapsed): Active Terminal Sub-Workspace */}
          <div className="min-w-0">
            {terminalTab === 'overview' ? (
              <EquityOverviewTab
                ticker={activeTicker}
                assumptions={activeAssumptions}
                riskFreeRate={activeWacc.riskFreeRate}
                valuation={valuation}
                onChangeHorizon={onChangeHorizon}
                onOpenPriceChart={onOpenPriceChart}
                onSelectRiskFreeRate={(rate) =>
                  onChangeWacc({ riskFreeRate: rate })
                }
              />
            ) : null}

            {terminalTab === 'analysis' ? (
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
            ) : null}

            {terminalTab === 'forecast' ? (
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

            {terminalTab === 'peers' ? (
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

            {terminalTab === 'news' ? (
              <AssetHeadlinesCard
                symbol={activeTicker.symbol}
                title={`${activeTicker.symbol} Market Headlines`}
                query={`${activeTicker.name} ${activeTicker.symbol.replace('.NS', '').replace('.BO', '')} stock`}
                maxItems={10}
                onOpenAllNews={onOpenAllNews}
              />
            ) : null}
          </div>
        </div>
      </div>

      {/* Mobile Assumptions Bottom Sheet */}
      <MobileBottomSheet
        open={mobileAssumptionsOpen}
        onClose={() => setMobileAssumptionsOpen(false)}
        title={isBank ? 'Bank Model Assumptions' : 'DCF Assumptions'}
        subtitle={`${activeTicker.symbol} · ${activeTicker.exchange}`}
        headerSummary={mobileSheetSummary}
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
