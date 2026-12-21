import { AssetHeadlinesCard } from '../components/AssetHeadlinesCard';
import { AssumptionsWaccCard } from '../components/AssumptionsWaccCard';
import { DiagnosticsStrip } from '../components/DiagnosticsStrip';
import { EvEquityBridgeCard } from '../components/EvEquityBridgeCard';
import { HeroTrajectoryChart } from '../components/HeroTrajectoryChart';
import { PeerMultiplesCard } from '../components/PeerMultiplesCard';
import { ScheduleTableCard } from '../components/ScheduleTableCard';
import { SensitivityMatrixCard } from '../components/SensitivityMatrixCard';
import { SovereignYieldsCard } from '../components/SovereignYieldsCard';
import { TrackedEquitiesCard } from '../components/TrackedEquitiesCard';
import { ValuationSnapshotCard } from '../components/ValuationSnapshotCard';
import { isEtfOrFund } from '../engine/valuation';
import type {
  DcfAssumptions,
  HorizonYears,
  OverrideField,
  ScheduleOverrides,
  TickerProfile,
  ValuationResult,
  WaccInputs,
} from '../types/valuation';

interface TerminalEquityViewProps {
  isGlobalEquity: boolean;
  allTickers: TickerProfile[];
  activeTicker: TickerProfile;
  activeAssumptions: DcfAssumptions;
  activeWacc: WaccInputs;
  activeOverrides: ScheduleOverrides;
  valuation: ValuationResult;
  rippleYearIndex: number | null;
  onSelectTicker: (symbol: string) => void;
  onRemoveTicker: (ticker: TickerProfile) => boolean | void;
  onOpenPriceChart: (ticker: TickerProfile) => void;
  onOpenSearch: () => void;
  onOpenAllNews: () => void;
  onChangeAssumptions: (patch: Partial<DcfAssumptions>) => void;
  onChangeWacc: (patch: Partial<WaccInputs>) => void;
  onResetTickerDefaults: () => void;
  onChangeHorizon: (horizonYears: HorizonYears) => void;
  onSetOverride: (yearIndex: number, field: OverrideField, value: number) => void;
  onResetOverrides: () => void;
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
  onResetOverrides,
}: TerminalEquityViewProps) {
  return (
    <div className="mx-auto grid max-w-[1920px] grid-cols-1 gap-3 lg:grid-cols-12 xl:grid-cols-[minmax(265px,23fr)_minmax(0,45fr)_minmax(0,32fr)]">
      {/* Column 1: Watchlist, Drivers & Capital Structure Bridge */}
      <div className="flex min-w-0 flex-col gap-3 lg:col-span-4 xl:col-span-1">
        <TrackedEquitiesCard
          subtitle={isGlobalEquity ? 'US & Global Equities' : 'NSE / BSE Equities'}
          title="Watchlist"
          tickers={allTickers}
          activeSymbol={activeTicker.symbol}
          onSelectTicker={onSelectTicker}
          onRemoveTicker={onRemoveTicker}
          onOpenPriceChart={onOpenPriceChart}
          onOpenSearch={onOpenSearch}
        />

        <div className="lg:hidden">
          <AssetHeadlinesCard
            symbol={activeTicker.symbol}
            query={activeTicker.name}
            maxItems={4}
            onOpenAllNews={onOpenAllNews}
          />
        </div>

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
        />

        <EvEquityBridgeCard
          ticker={activeTicker}
          bridge={valuation.bridge}
          methodology={valuation.methodology}
        />
      </div>

      {/* Column 2: Valuation Diagnostics, Trajectory & Scenarios */}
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
          onChangeHorizon={onChangeHorizon}
        />

        <SensitivityMatrixCard
          ticker={activeTicker}
          matrix={valuation.sensitivity}
          methodology={valuation.methodology}
          onSnapCoordinates={(wacc, terminalGrowth) =>
            onChangeAssumptions({
              terminalMethod: 'gordon',
              terminalGrowth,
              useCustomWacc: true,
              waccOverride: wacc,
            })
          }
        />

        <SovereignYieldsCard
          currentRiskFreeRate={activeWacc.riskFreeRate}
          onSelectRiskFreeRate={(yield10Y) => {
            onChangeAssumptions({ useCustomWacc: false });
            onChangeWacc({ riskFreeRate: yield10Y });
          }}
        />
      </div>

      {/* Column 3: Intrinsic Output, Research Headlines, Financials Schedule & Peers */}
      <div className="flex min-w-0 flex-col gap-3 lg:col-span-12 xl:col-span-1">
        <ValuationSnapshotCard
          ticker={activeTicker}
          valuation={valuation}
          rippleActive={rippleYearIndex !== null}
          onOpenPriceChart={onOpenPriceChart}
        />

        <div className="hidden lg:block">
          <AssetHeadlinesCard
            symbol={activeTicker.symbol}
            query={activeTicker.name}
            onOpenAllNews={onOpenAllNews}
          />
        </div>

        <ScheduleTableCard
          ticker={activeTicker}
          rows={valuation.rows}
          methodology={valuation.methodology}
          overrides={activeOverrides}
          rippleYearIndex={rippleYearIndex}
          onSetOverride={onSetOverride}
          onResetOverrides={onResetOverrides}
        />

        <PeerMultiplesCard
          ticker={activeTicker}
          methodology={valuation.methodology}
        />
      </div>
    </div>
  );
}
