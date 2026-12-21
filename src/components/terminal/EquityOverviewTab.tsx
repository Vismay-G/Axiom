import { ArrowUpRight } from 'lucide-react';
import { formatCompactScale, isEtfOrFund } from '../../engine/valuation';
import type {
  DcfAssumptions,
  HorizonYears,
  TickerProfile,
  ValuationResult,
} from '../../types/valuation';
import { DiagnosticsStrip } from '../DiagnosticsStrip';
import { EvEquityBridgeCard } from '../EvEquityBridgeCard';
import { HeroTrajectoryChart } from '../HeroTrajectoryChart';
import { SovereignYieldsCard } from '../SovereignYieldsCard';
import { TermLabel } from '../TermPopover';

interface EquityOverviewTabProps {
  ticker: TickerProfile;
  assumptions: DcfAssumptions;
  riskFreeRate: number;
  valuation: ValuationResult;
  onChangeHorizon: (horizon: HorizonYears) => void;
  onOpenPriceChart: (ticker: TickerProfile) => void;
  onSelectRiskFreeRate: (yieldPct: number) => void;
}

export function EquityOverviewTab({
  ticker,
  assumptions,
  riskFreeRate,
  valuation,
  onChangeHorizon,
  onOpenPriceChart,
  onSelectRiskFreeRate,
}: EquityOverviewTabProps) {
  const sym = ticker.currencySymbol;
  const unit = ticker.unitLabel;
  const isBank = valuation.methodology === 'residual_income';
  const isEtf = isEtfOrFund(ticker);

  const rangeSpan = Math.max(0.01, ticker.week52High - ticker.week52Low);
  const spotPosPct = Math.min(
    100,
    Math.max(0, ((ticker.spotPrice - ticker.week52Low) / rangeSpan) * 100),
  );
  const intrinsicPosPct = Math.min(
    100,
    Math.max(
      0,
      ((valuation.bridge.intrinsicPerShare - ticker.week52Low) / rangeSpan) * 100,
    ),
  );

  const ltmFcfMarginPct =
    ticker.ltmRevenue > 0 && valuation.rows.length > 0
      ? (valuation.rows[0].fcff / valuation.rows[0].revenue) * 100
      : null;

  return (
    <div className="space-y-6">
      {/* Primary Trajectory Visualisation */}
      <HeroTrajectoryChart
        ticker={ticker}
        rows={valuation.rows}
        horizonYears={assumptions.horizonYears}
        methodology={valuation.methodology}
        onChangeHorizon={onChangeHorizon}
      />

      {/* Diagnostics Strip (3 checks / ETF notice) */}
      <DiagnosticsStrip
        diagnostics={valuation.diagnostics}
        assumptions={assumptions}
        effectiveDiscountRate={valuation.effectiveDiscountRate}
        isEtf={isEtf}
      />

      {/* 2-Column Valuation Summary & Bridge Detail */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Left: Key Valuation Metrics + 52-Week Range vs Fair Value */}
        <section className="axiom-card flex flex-col justify-between rounded-3xl p-5 sm:p-6">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="micro-label">Intrinsic Breakdown</span>
                <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                  Key Valuation Metrics
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onOpenPriceChart(ticker)}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
              >
                <span>Price History</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="axiom-subcard rounded-2xl p-3">
                <div className="micro-label">
                  {isBank ? (
                    <TermLabel term="Equity Value">Book Equity</TermLabel>
                  ) : (
                    <TermLabel term="Enterprise Value">Enterprise Value</TermLabel>
                  )}
                </div>
                <div className="mt-1 font-mono text-[15px] font-bold text-[var(--ink-primary)] tabular-nums">
                  {isEtf
                    ? 'N/A'
                    : formatCompactScale(
                        isBank
                          ? valuation.bridge.currentBookValue
                          : valuation.bridge.enterpriseValue,
                        sym,
                        unit,
                      )}
                </div>
              </div>

              <div className="axiom-subcard rounded-2xl p-3">
                <div className="micro-label">
                  <TermLabel term="Equity Value">Equity Value</TermLabel>
                </div>
                <div className="mt-1 font-mono text-[15px] font-bold text-[var(--ink-primary)] tabular-nums">
                  {isEtf
                    ? 'N/A'
                    : formatCompactScale(valuation.bridge.equityValue, sym, unit)}
                </div>
              </div>

              <div className="axiom-subcard rounded-2xl p-3">
                <div className="micro-label">
                  {isBank ? (
                    'Implied P/B'
                  ) : (
                    <TermLabel term="Exit EV/EBITDA">Implied Exit EV/EBITDA</TermLabel>
                  )}
                </div>
                <div className="mt-1 font-mono text-[15px] font-bold text-[var(--ink-primary)] tabular-nums">
                  {isEtf
                    ? 'N/A'
                    : isBank
                      ? `${valuation.impliedPb.toFixed(2)}x`
                      : `${valuation.impliedExitEvEbitda.toFixed(1)}x`}
                </div>
              </div>

              <div className="axiom-subcard rounded-2xl p-3">
                <div className="micro-label">
                  {isBank ? 'Cost of Equity' : ltmFcfMarginPct !== null ? 'Yr 1 FCF Margin' : 'Diluted Shares'}
                </div>
                <div className="mt-1 font-mono text-[15px] font-bold text-[var(--ink-primary)] tabular-nums">
                  {isBank
                    ? `${valuation.costOfEquity.toFixed(2)}%`
                    : ltmFcfMarginPct !== null
                      ? `${ltmFcfMarginPct.toFixed(1)}%`
                      : `${ticker.dilutedShares.toLocaleString('en-US', { maximumFractionDigits: 1 })} ${unit}`}
                </div>
              </div>
            </div>
          </div>

          {/* 52-Week Range vs Fair Value */}
          <div className="axiom-subcard mt-4 rounded-2xl px-3.5 py-3">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="micro-label">52-Week Range vs Fair Value</span>
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                ● Spot · ◆ Fair
              </span>
            </div>

            <div className="relative h-2 w-full rounded-full bg-[var(--bg-surface-2)]">
              <div
                className="absolute top-0 h-full rounded-full bg-[var(--accent-solid-bg)] opacity-75 transition-all duration-200"
                style={{
                  left: `${Math.min(spotPosPct, intrinsicPosPct)}%`,
                  width: `${Math.max(4, Math.abs(intrinsicPosPct - spotPosPct))}%`,
                }}
              />
              <div
                title={`Spot: ${sym}${ticker.spotPrice.toFixed(2)}`}
                className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-panel)] bg-[var(--ink-muted)]"
                style={{ left: `${spotPosPct}%` }}
              />
              <div
                title={`Fair Value: ${sym}${valuation.bridge.intrinsicPerShare.toFixed(2)}`}
                className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[3px] border-2 border-[var(--bg-panel)] bg-[var(--accent-solid-bg)]"
                style={{ left: `${intrinsicPosPct}%` }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-[var(--ink-muted)]">
              <span>
                L {sym}
                {ticker.week52Low.toLocaleString('en-US', { maximumFractionDigits: 0 })}
              </span>
              <span>
                H {sym}
                {ticker.week52High.toLocaleString('en-US', { maximumFractionDigits: 0 })}
              </span>
            </div>
          </div>
        </section>

        {/* Right: EV-to-Equity / Book-to-Intrinsic Bridge */}
        <EvEquityBridgeCard
          ticker={ticker}
          bridge={valuation.bridge}
          methodology={valuation.methodology}
        />
      </div>

      {/* Global Benchmark Yields & Sovereign Curves */}
      <SovereignYieldsCard
        currentRiskFreeRate={riskFreeRate}
        onSelectRiskFreeRate={onSelectRiskFreeRate}
      />
    </div>
  );
}
