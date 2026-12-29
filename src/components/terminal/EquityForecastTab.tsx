import { Maximize2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { evaluateTicker } from '../../engine/valuation';
import { useBackClose } from '../../hooks/useBackClose';
import type {
  DcfAssumptions,
  ForecastRow,
  HorizonYears,
  OverrideField,
  ScheduleOverrides,
  TickerProfile,
  ValuationMethodology,
  WaccInputs,
} from '../../types/valuation';
import { ScheduleTableCard } from '../ScheduleTableCard';

interface EquityForecastTabProps {
  ticker: TickerProfile;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  rows: ForecastRow[];
  horizonYears: HorizonYears;
  methodology: ValuationMethodology;
  overrides: ScheduleOverrides;
  rippleYearIndex?: number | null;
  totalPvExplicit: number;
  onChangeHorizon: (horizon: HorizonYears) => void;
  onSetOverride: (yearIndex: number, field: OverrideField, value: number) => void;
  onReplaceOverrides?: (next: ScheduleOverrides) => void;
  onResetOverrides: () => void;
}

export function EquityForecastTab({
  ticker,
  assumptions,
  waccInputs,
  rows,
  horizonYears,
  methodology,
  overrides,
  rippleYearIndex = null,
  totalPvExplicit,
  onChangeHorizon,
  onSetOverride,
  onReplaceOverrides,
  onResetOverrides,
}: EquityForecastTabProps) {
  const [expanded, setExpanded] = useState(false);
  const inlineMainScrollRef = useRef<HTMLDivElement>(null);
  const inlineRatiosScrollRef = useRef<HTMLDivElement>(null);
  const modalMainScrollRef = useRef<HTMLDivElement>(null);
  const modalRatiosScrollRef = useRef<HTMLDivElement>(null);
  const syncingScrollRef = useRef(false);

  const syncScrollPair = useCallback(
    (source: 'inline' | 'modal', from: 'main' | 'ratios', scrollLeft: number) => {
      if (syncingScrollRef.current) return;
      syncingScrollRef.current = true;
      const target =
        source === 'inline'
          ? from === 'main'
            ? inlineRatiosScrollRef.current
            : inlineMainScrollRef.current
          : from === 'main'
            ? modalRatiosScrollRef.current
            : modalMainScrollRef.current;
      if (target && Math.abs(target.scrollLeft - scrollLeft) > 0.5) {
        target.scrollLeft = scrollLeft;
      }
      requestAnimationFrame(() => {
        syncingScrollRef.current = false;
      });
    },
    [],
  );

  const isBank = methodology === 'residual_income';
  const isEtf =
    (ticker.quoteType || '').toUpperCase() === 'ETF' ||
    (ticker.quoteType || '').toUpperCase() === 'MUTUALFUND';

  useBackClose(expanded, () => setExpanded(false));

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  // Pure model-calculated baseline (without overrides) for accurate contextual comparisons
  const baselineRows = useMemo(
    () => evaluateTicker(ticker, assumptions, waccInputs, {}).rows,
    [ticker, assumptions, waccInputs],
  );

  const headerAndControls = (isModal: boolean) => (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-divider)] pb-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-[22px]">
          {isBank ? 'Excess return forecast' : 'Cash flow forecast'}
        </h2>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          {ticker.name} · {ticker.currencySymbol} {ticker.unitLabel}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Forecast horizon"
          className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
        >
          {([5, 10] as const).map((h) => {
            const active = horizonYears === h;
            return (
              <button
                key={h}
                type="button"
                onClick={() => onChangeHorizon(h)}
                className={`min-h-[32px] rounded-lg px-3 font-mono text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--accent-solid-bg)] font-semibold text-[var(--accent-solid-ink)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {h}Y
              </button>
            );
          })}
        </div>

        {!isModal ? (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label="Expand forecast schedule"
            title="Expand full-width forecast view"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setExpanded(false)}
            aria-label="Close expanded forecast view"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );

  const renderSupportingRatios = (mode: 'inline' | 'modal') =>
    !isEtf && rows.length > 0 ? (
      <section className="space-y-2 pt-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-divider)] pb-2">
          <h3 className="text-[13.5px] font-semibold text-[var(--ink-primary)]">
            {isBank
              ? 'Return on equity & capital retention'
              : 'Margins & cash conversion ratios'}
          </h3>
          <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">
            % of {isBank ? 'opening book' : 'revenue'} / explicit PV · synchronized scroll
          </span>
        </div>

        <div
          ref={mode === 'inline' ? inlineRatiosScrollRef : modalRatiosScrollRef}
          onScroll={(e) => syncScrollPair(mode, 'ratios', e.currentTarget.scrollLeft)}
          className="axiom-table-scroll w-full overflow-x-auto axiom-table-frame"
        >
          <table className="w-max min-w-full border-collapse text-right font-mono text-[12px] tabular-nums">
            <thead>
              <tr className="border-b border-[var(--border-divider)] text-[11px] font-medium text-[var(--ink-muted)]">
                <th className="sticky left-0 z-10 min-w-[184px] whitespace-nowrap bg-[var(--bg-panel)] py-1.5 pr-3 text-left font-sans text-[11px] font-semibold uppercase tracking-wider">
                  Ratio
                </th>
                {rows.map((r) => (
                  <th key={r.yearIndex} className="min-w-[74px] px-2 py-1.5 font-medium">
                    {r.label.replace('Year ', 'Y')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isBank ? (
                <>
                  <tr className="border-b border-[var(--border-hairline)]/60 hover:bg-[var(--bg-hover)]/45">
                    <td className="sticky left-0 z-10 whitespace-nowrap bg-[var(--bg-panel)] py-1.5 pr-3 text-left font-sans text-[12px] font-medium text-[var(--ink-secondary)]">
                      Implied ROE (%)
                    </td>
                    {rows.map((r) => {
                      const roe =
                        r.beginningBookValue > 0
                          ? (r.netIncome / r.beginningBookValue) * 100
                          : 0;
                      return (
                        <td key={r.yearIndex} className="px-2 py-1.5 text-[var(--ink-primary)]">
                          {roe.toFixed(1)}%
                        </td>
                      );
                    })}
                  </tr>
                  <tr className="border-b border-[var(--border-hairline)]/60 hover:bg-[var(--bg-hover)]/45">
                    <td className="sticky left-0 z-10 whitespace-nowrap bg-[var(--bg-panel)] py-1.5 pr-3 text-left font-sans text-[12px] font-medium text-[var(--ink-secondary)]">
                      Excess spread / Book (%)
                    </td>
                    {rows.map((r) => {
                      const spread =
                        r.beginningBookValue > 0
                          ? (r.excessReturn / r.beginningBookValue) * 100
                          : 0;
                      return (
                        <td
                          key={r.yearIndex}
                          className="px-2 py-1.5 font-medium"
                          style={{
                            color: spread >= 0 ? 'var(--pos-ink)' : 'var(--neg-ink)',
                          }}
                        >
                          {spread >= 0 ? `+${spread.toFixed(1)}%` : `${spread.toFixed(1)}%`}
                        </td>
                      );
                    })}
                  </tr>
                  <tr className="hover:bg-[var(--bg-hover)]/45">
                    <td className="sticky left-0 z-10 whitespace-nowrap bg-[var(--bg-panel)] py-1.5 pr-3 text-left font-sans text-[12px] font-medium text-[var(--ink-secondary)]">
                      Book retention (%)
                    </td>
                    {rows.map((r) => {
                      const retained = r.endingBookValue - r.beginningBookValue;
                      const retRatio = r.netIncome > 0 ? (retained / r.netIncome) * 100 : 0;
                      return (
                        <td key={r.yearIndex} className="px-2 py-1.5 text-[var(--ink-muted)]">
                          {retRatio.toFixed(1)}%
                        </td>
                      );
                    })}
                  </tr>
                </>
              ) : (
                <>
                  <tr className="border-b border-[var(--border-hairline)]/60 hover:bg-[var(--bg-hover)]/45">
                    <td className="sticky left-0 z-10 whitespace-nowrap bg-[var(--bg-panel)] py-1.5 pr-3 text-left font-sans text-[12px] font-medium text-[var(--ink-secondary)]">
                      EBIT margin (%)
                    </td>
                    {rows.map((r) => {
                      const m = r.revenue > 0 ? (r.ebit / r.revenue) * 100 : 0;
                      return (
                        <td key={r.yearIndex} className="px-2 py-1.5 text-[var(--ink-primary)]">
                          {m.toFixed(1)}%
                        </td>
                      );
                    })}
                  </tr>
                  <tr className="border-b border-[var(--border-hairline)]/60 hover:bg-[var(--bg-hover)]/45">
                    <td className="sticky left-0 z-10 whitespace-nowrap bg-[var(--bg-panel)] py-1.5 pr-3 text-left font-sans text-[12px] font-medium text-[var(--ink-secondary)]">
                      CapEx / Revenue (%)
                    </td>
                    {rows.map((r) => {
                      const capPct = r.revenue > 0 ? (r.capex / r.revenue) * 100 : 0;
                      return (
                        <td key={r.yearIndex} className="px-2 py-1.5 text-[var(--ink-muted)]">
                          {capPct.toFixed(1)}%
                        </td>
                      );
                    })}
                  </tr>
                  <tr className="border-b border-[var(--border-hairline)]/60 hover:bg-[var(--bg-hover)]/45">
                    <td className="sticky left-0 z-10 whitespace-nowrap bg-[var(--bg-panel)] py-1.5 pr-3 text-left font-sans text-[12px] font-medium text-[var(--ink-secondary)]">
                      FCFF margin (%)
                    </td>
                    {rows.map((r) => {
                      const fm = r.revenue > 0 ? (r.fcff / r.revenue) * 100 : 0;
                      return (
                        <td
                          key={r.yearIndex}
                          className="px-2 py-1.5 font-medium"
                          style={{
                            color: fm >= 0 ? 'var(--pos-ink)' : 'var(--neg-ink)',
                          }}
                        >
                          {fm.toFixed(1)}%
                        </td>
                      );
                    })}
                  </tr>
                  <tr className="hover:bg-[var(--bg-hover)]/45">
                    <td className="sticky left-0 z-10 whitespace-nowrap bg-[var(--bg-panel)] py-1.5 pr-3 text-left font-sans text-[12px] font-medium text-[var(--ink-secondary)]">
                      Cumulative PV (% Explicit)
                    </td>
                    {rows.map((r) => {
                      const share =
                        Math.abs(totalPvExplicit) > 1e-6
                          ? (r.cumulativePv / totalPvExplicit) * 100
                          : 0;
                      return (
                        <td key={r.yearIndex} className="px-2 py-1.5 text-[var(--ink-secondary)]">
                          {share.toFixed(1)}%
                        </td>
                      );
                    })}
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </section>
    ) : null;

  return (
    <div className="space-y-5">
      {headerAndControls(false)}

      <ScheduleTableCard
        ticker={ticker}
        rows={rows}
        baselineRows={baselineRows}
        methodology={methodology}
        overrides={overrides}
        rippleYearIndex={rippleYearIndex}
        onSetOverride={onSetOverride}
        onReplaceOverrides={onReplaceOverrides}
        onResetOverrides={onResetOverrides}
        borderless
        scrollRef={inlineMainScrollRef}
        onTableScroll={(left) => syncScrollPair('inline', 'main', left)}
      />

      {renderSupportingRatios('inline')}

      {/* Expanded Full-Width Forecast Modal */}
      <AnimatePresence>
        {expanded ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setExpanded(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-0 backdrop-blur-sm sm:p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`${ticker.symbol} Expanded Forecast Schedule`}
              initial={{ opacity: 0, scale: 0.98, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 6 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-full flex-col overflow-hidden bg-[var(--bg-panel)] shadow-2xl sm:h-[90vh] sm:w-[94vw] sm:max-w-[1620px] sm:rounded-[10px] sm:border sm:border-[var(--border-strong)]"
            >
              <div className="axiom-thin-scroll min-h-0 flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
                {headerAndControls(true)}
                <ScheduleTableCard
                  ticker={ticker}
                  rows={rows}
                  baselineRows={baselineRows}
                  methodology={methodology}
                  overrides={overrides}
                  rippleYearIndex={rippleYearIndex}
                  onSetOverride={onSetOverride}
                  onReplaceOverrides={onReplaceOverrides}
                  onResetOverrides={onResetOverrides}
                  borderless
                  scrollRef={modalMainScrollRef}
                  onTableScroll={(left) => syncScrollPair('modal', 'main', left)}
                />
                {renderSupportingRatios('modal')}
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
