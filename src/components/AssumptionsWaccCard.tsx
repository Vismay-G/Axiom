import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { computeBottomUpWacc } from '../engine/wacc';
import type {
  DcfAssumptions,
  ValuationMethodology,
  WaccInputs,
} from '../types/valuation';

interface AssumptionsWaccCardProps {
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  methodology: ValuationMethodology;
  onChangeAssumptions: (patch: Partial<DcfAssumptions>) => void;
  onChangeWacc: (patch: Partial<WaccInputs>) => void;
  onResetTickerDefaults: () => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (val: number) => void;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  unit = '%',
  onChange,
}: SliderRowProps) {
  const pct = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium text-[var(--ink-secondary)]">
          {label}
        </span>
        <span className="shrink-0 font-mono text-xs font-bold text-[var(--ink-primary)]">
          {value.toFixed(step < 0.5 ? 2 : 1)}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="aether-slider w-full"
        style={{
          background: `linear-gradient(to right, var(--slider-fill) 0%, var(--slider-fill) ${pct}%, var(--slider-track) ${pct}%, var(--slider-track) 100%)`,
        }}
      />
    </div>
  );
}

export function AssumptionsWaccCard({
  assumptions,
  waccInputs,
  methodology,
  onChangeAssumptions,
  onChangeWacc,
  onResetTickerDefaults,
}: AssumptionsWaccCardProps) {
  const [waccExpanded, setWaccExpanded] = useState(false);

  const isBank = methodology === 'residual_income';
  const bottomUp = computeBottomUpWacc(waccInputs, assumptions.taxRate);
  const displayedRate = assumptions.useCustomWacc
    ? assumptions.waccOverride
    : isBank
      ? bottomUp.costOfEquity
      : bottomUp.wacc;

  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="micro-label">Model Drivers</span>
          <h2 className="mt-0.5 text-sm font-bold text-[var(--ink-primary)]">
            {isBank ? 'Excess Return Inputs' : 'DCF Assumptions'}
          </h2>
        </div>

        <button
          type="button"
          onClick={onResetTickerDefaults}
          title="Reset ticker assumptions"
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[11px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Defaults</span>
        </button>
      </div>

      {/* Terminal Value Method Switcher */}
      <div className="mb-3.5 flex items-center justify-between rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
        {(
          [
            { id: 'gordon', label: 'Gordon Growth' },
            { id: 'multiple', label: isBank ? 'Exit P/B' : 'Exit EV/EBITDA' },
          ] as const
        ).map((opt) => {
          const active = assumptions.terminalMethod === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeAssumptions({ terminalMethod: opt.id })}
              className={`relative flex-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? 'font-bold text-[var(--accent-solid-ink)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {active ? (
                <motion.span
                  layoutId="terminal-method-pill"
                  transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                  className="absolute inset-0 rounded-full bg-[var(--accent-solid-bg)]"
                />
              ) : null}
              <span className="relative z-10">{opt.label}</span>
            </button>
          );
        })}
      </div>

      {/* Core Sliders */}
      <div className="space-y-3">
        {isBank ? (
          <>
            <SliderRow
              label="Return on Equity (ROE)"
              value={assumptions.roe}
              min={6}
              max={30}
              step={0.5}
              onChange={(roe) => onChangeAssumptions({ roe })}
            />
            <SliderRow
              label="Earnings Retention Ratio"
              value={assumptions.retentionRatio}
              min={10}
              max={95}
              step={1}
              onChange={(retentionRatio) =>
                onChangeAssumptions({ retentionRatio })
              }
            />
            <SliderRow
              label="Effective Tax Rate"
              value={assumptions.taxRate}
              min={5}
              max={40}
              step={0.5}
              onChange={(taxRate) => onChangeAssumptions({ taxRate })}
            />
          </>
        ) : (
          <>
            <SliderRow
              label="Revenue Growth (CAGR)"
              value={assumptions.revenueGrowth}
              min={-5}
              max={35}
              step={0.5}
              onChange={(revenueGrowth) =>
                onChangeAssumptions({ revenueGrowth })
              }
            />
            <SliderRow
              label="Target EBIT Margin"
              value={assumptions.ebitMargin}
              min={3}
              max={60}
              step={0.5}
              onChange={(ebitMargin) => onChangeAssumptions({ ebitMargin })}
            />
            <SliderRow
              label="Effective Tax Rate"
              value={assumptions.taxRate}
              min={5}
              max={40}
              step={0.5}
              onChange={(taxRate) => onChangeAssumptions({ taxRate })}
            />
            <SliderRow
              label="CapEx % of Revenue"
              value={assumptions.capexPctRev}
              min={0.5}
              max={30}
              step={0.5}
              onChange={(capexPctRev) => onChangeAssumptions({ capexPctRev })}
            />
          </>
        )}

        {assumptions.terminalMethod === 'gordon' ? (
          <SliderRow
            label="Terminal Growth Rate (g)"
            value={assumptions.terminalGrowth}
            min={0.5}
            max={9.0}
            step={0.5}
            onChange={(terminalGrowth) =>
              onChangeAssumptions({ terminalGrowth })
            }
          />
        ) : (
          <SliderRow
            label={isBank ? 'Exit P/B Multiple' : 'Exit EV/EBITDA Multiple'}
            value={assumptions.exitMultiple}
            min={isBank ? 1.0 : 4.0}
            max={isBank ? 6.0 : 40.0}
            step={0.5}
            unit="x"
            onChange={(exitMultiple) => onChangeAssumptions({ exitMultiple })}
          />
        )}
      </div>

      {/* Expandable Bottom-Up WACC Builder */}
      <div className="axiom-subcard mt-4 rounded-2xl p-3">
        <button
          type="button"
          onClick={() => setWaccExpanded((prev) => !prev)}
          className="flex w-full items-center justify-between text-left"
        >
          <div>
            <div className="flex items-center gap-2">
              <span className="micro-label">
                {isBank ? 'Cost of Equity (Ke)' : 'Bottom-Up WACC'}
              </span>
              {assumptions.useCustomWacc ? (
                <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-hover)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--ink-secondary)]">
                  PINNED
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-[var(--ink-primary)]">
              {displayedRate.toFixed(2)}%
            </div>
          </div>

          <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] text-[var(--ink-secondary)]">
            {waccExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </span>
        </button>

        <AnimatePresence initial={false}>
          {waccExpanded ? (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="overflow-hidden"
            >
              <div className="mt-3 space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
                {assumptions.useCustomWacc ? (
                  <div className="flex items-center justify-between rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 py-1.5">
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                      Matrix / URL override active
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAssumptions({ useCustomWacc: false })
                      }
                      className="rounded-full bg-[var(--accent-solid-bg)] px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--accent-solid-ink)]"
                    >
                      Use CAPM
                    </button>
                  </div>
                ) : null}

                <SliderRow
                  label="Risk-Free Rate (Rf)"
                  value={waccInputs.riskFreeRate}
                  min={0.5}
                  max={12.0}
                  step={0.05}
                  onChange={(riskFreeRate) => {
                    onChangeAssumptions({ useCustomWacc: false });
                    onChangeWacc({ riskFreeRate });
                  }}
                />
                <SliderRow
                  label="Equity Beta (β)"
                  value={waccInputs.beta}
                  min={0.4}
                  max={2.4}
                  step={0.05}
                  unit="x"
                  onChange={(beta) => {
                    onChangeAssumptions({ useCustomWacc: false });
                    onChangeWacc({ beta });
                  }}
                />
                <SliderRow
                  label="Equity Risk Premium (ERP)"
                  value={waccInputs.equityRiskPremium}
                  min={2.5}
                  max={10.0}
                  step={0.25}
                  onChange={(equityRiskPremium) => {
                    onChangeAssumptions({ useCustomWacc: false });
                    onChangeWacc({ equityRiskPremium });
                  }}
                />

                {!isBank ? (
                  <>
                    <SliderRow
                      label="Pre-Tax Cost of Debt (Kd)"
                      value={waccInputs.preTaxCostOfDebt}
                      min={1.0}
                      max={16.0}
                      step={0.2}
                      onChange={(preTaxCostOfDebt) => {
                        onChangeAssumptions({ useCustomWacc: false });
                        onChangeWacc({ preTaxCostOfDebt });
                      }}
                    />
                    <SliderRow
                      label="Debt / Capital Weight"
                      value={waccInputs.debtToCapitalWeight}
                      min={0}
                      max={75}
                      step={1}
                      onChange={(debtToCapitalWeight) => {
                        onChangeAssumptions({ useCustomWacc: false });
                        onChangeWacc({ debtToCapitalWeight });
                      }}
                    />
                  </>
                ) : null}

                <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-2 font-mono text-[10px] text-[var(--ink-muted)]">
                  <span>CAPM Ke: {bottomUp.costOfEquity.toFixed(2)}%</span>
                  {!isBank ? (
                    <span>
                      Kd(at): {bottomUp.afterTaxCostOfDebt.toFixed(2)}%
                    </span>
                  ) : (
                    <span>W(E): 100.0%</span>
                  )}
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </section>
  );
}
