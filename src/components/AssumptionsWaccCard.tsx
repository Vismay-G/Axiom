import { ChevronDown, ChevronLeft, ChevronUp, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { computeBottomUpWacc } from '../engine/wacc';
import type {
  DcfAssumptions,
  ValuationMethodology,
  WaccInputs,
} from '../types/valuation';
import { TermLabel } from './TermPopover';

interface AssumptionsWaccCardProps {
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  defaultAssumptions: DcfAssumptions;
  defaultWacc: WaccInputs;
  methodology: ValuationMethodology;
  sovereignBenchmarkLabel?: string;
  sovereignBenchmarkYield?: number;
  onChangeAssumptions: (patch: Partial<DcfAssumptions>) => void;
  onChangeWacc: (patch: Partial<WaccInputs>) => void;
  onResetTickerDefaults: () => void;
  onCollapse?: () => void;
  embedded?: boolean;
}

interface SliderRowProps {
  id: string;
  label: ReactNode;
  hint: string;
  value: number;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  activeSlider: string | null;
  onActivate: (id: string | null) => void;
  onChange: (val: number) => void;
}

function SliderRow({
  id,
  label,
  hint,
  value,
  defaultValue,
  min,
  max,
  step,
  unit = '%',
  activeSlider,
  onActivate,
  onChange,
}: SliderRowProps) {
  const showHint = activeSlider === id;
  const pct = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

  const delta = value - defaultValue;
  const hasDelta = Math.abs(delta) >= (step < 0.5 ? 0.04 : 0.09);
  const deltaDecimals = step < 0.5 ? 2 : 1;

  return (
    <div
      className="space-y-1.5"
      onMouseEnter={() => onActivate(id)}
      onMouseLeave={() => onActivate(null)}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-xs font-medium text-[var(--ink-secondary)]">
            {label}
          </span>
          <AnimatePresence>
            {hasDelta ? (
              <motion.span
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.14 }}
                title={`${delta >= 0 ? '+' : ''}${delta.toFixed(deltaDecimals)}${unit} vs Base`}
                className="shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                style={{
                  color: delta >= 0 ? 'var(--pos-ink)' : 'var(--neg-ink)',
                  backgroundColor: delta >= 0 ? 'var(--pos-bg)' : 'var(--neg-bg)',
                  borderColor: delta >= 0 ? 'var(--pos-border)' : 'var(--neg-border)',
                }}
              >
                {delta >= 0 ? '+' : ''}
                {delta.toFixed(deltaDecimals)}
                {unit}
              </motion.span>
            ) : null}
          </AnimatePresence>
        </div>

        <span className="shrink-0 font-mono text-[13px] font-bold text-[var(--ink-primary)]">
          {value.toFixed(deltaDecimals)}
          {unit}
        </span>
      </div>

      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={() => onActivate(id)}
        onPointerUp={() => onActivate(null)}
        onFocus={() => onActivate(id)}
        onBlur={() => onActivate(null)}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="aether-slider w-full"
        style={{
          background: `linear-gradient(to right, var(--slider-fill) 0%, var(--slider-fill) ${pct}%, var(--slider-track) ${pct}%, var(--slider-track) 100%)`,
        }}
      />

      <AnimatePresence initial={false}>
        {showHint ? (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16 }}
            className="overflow-hidden text-[11px] leading-snug text-[var(--ink-muted)]"
          >
            {hint}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export function AssumptionsWaccCard({
  assumptions,
  waccInputs,
  defaultAssumptions,
  defaultWacc,
  methodology,
  sovereignBenchmarkLabel,
  sovereignBenchmarkYield,
  onChangeAssumptions,
  onChangeWacc,
  onResetTickerDefaults,
  onCollapse,
  embedded = false,
}: AssumptionsWaccCardProps) {
  const [waccExpanded, setWaccExpanded] = useState(false);
  const [activeSlider, setActiveSlider] = useState<string | null>(null);

  const isBank = methodology === 'residual_income';
  const bottomUp = computeBottomUpWacc(waccInputs, assumptions.taxRate);
  const displayedRate = assumptions.useCustomWacc
    ? assumptions.waccOverride
    : isBank
      ? bottomUp.costOfEquity
      : bottomUp.wacc;

  const inner = (
    <>
      <div className="mb-3.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-bold text-[var(--ink-primary)]">
              {isBank ? 'Excess return inputs' : 'DCF assumptions'}
            </h2>
            {sovereignBenchmarkLabel && sovereignBenchmarkYield !== undefined ? (
              <span
                className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-secondary)] tabular-nums"
                title="Sovereign 10Y Benchmark Yield"
              >
                {sovereignBenchmarkLabel} {sovereignBenchmarkYield.toFixed(2)}%
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onResetTickerDefaults}
            title="Reset ticker assumptions"
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
          {onCollapse ? (
            <button
              type="button"
              onClick={onCollapse}
              title="Collapse assumptions panel"
              aria-label="Collapse assumptions panel"
              className="hidden h-7 w-7 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] lg:inline-flex"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Gliding Terminal Value Method Switcher */}
      <div className="mb-3.5 flex items-stretch justify-between gap-0.5 rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
        {(
          [
            {
              id: 'gordon',
              node: (
                <TermLabel term="Gordon Growth" hoverOnly>
                  Gordon Growth
                </TermLabel>
              ),
            },
            {
              id: 'multiple',
              node: isBank ? (
                'Exit P/B'
              ) : (
                <TermLabel term="Exit EV/EBITDA" hoverOnly>
                  Exit EV/EBITDA
                </TermLabel>
              ),
            },
          ] as const
        ).map((opt) => {
          const active = assumptions.terminalMethod === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeAssumptions({ terminalMethod: opt.id })}
              className={`relative flex flex-1 items-center justify-center whitespace-nowrap rounded-[5px] px-2 py-1.5 text-center text-[11px] leading-none transition-opacity ${
                active
                  ? 'font-semibold text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)] hover:opacity-95'
                  : 'font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {active ? (
                <motion.span
                  layoutId="terminal-method-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-[5px] bg-[var(--accent-solid-bg)]"
                />
              ) : null}
              <span className="relative z-10 flex items-center justify-center">
                {opt.node}
              </span>
            </button>
          );
        })}
      </div>

      {/* Core Sliders */}
      <div className="space-y-3.5">
        {isBank ? (
          <>
            <SliderRow
              id="roe"
              label={<TermLabel term="ROE">Return on Equity (ROE)</TermLabel>}
              hint="Higher profit on equity boosts value above book"
              value={assumptions.roe}
              defaultValue={defaultAssumptions.roe}
              min={6}
              max={30}
              step={0.5}
              activeSlider={activeSlider}
              onActivate={setActiveSlider}
              onChange={(roe) => onChangeAssumptions({ roe })}
            />
            <SliderRow
              id="retention"
              label="Earnings Retention Ratio"
              hint="Reinvesting profits compounds book equity faster over time"
              value={assumptions.retentionRatio}
              defaultValue={defaultAssumptions.retentionRatio}
              min={10}
              max={95}
              step={1}
              activeSlider={activeSlider}
              onActivate={setActiveSlider}
              onChange={(retentionRatio) =>
                onChangeAssumptions({ retentionRatio })
              }
            />
            <SliderRow
              id="tax"
              label="Effective Tax Rate"
              hint="Higher corporate taxes leave less cash for shareholders"
              value={assumptions.taxRate}
              defaultValue={defaultAssumptions.taxRate}
              min={5}
              max={40}
              step={0.5}
              activeSlider={activeSlider}
              onActivate={setActiveSlider}
              onChange={(taxRate) => onChangeAssumptions({ taxRate })}
            />
          </>
        ) : (
          <>
            <SliderRow
              id="revGrowth"
              label="Revenue Growth (CAGR)"
              hint="Faster sales compound future cash flows upward"
              value={assumptions.revenueGrowth}
              defaultValue={defaultAssumptions.revenueGrowth}
              min={-5}
              max={35}
              step={0.5}
              activeSlider={activeSlider}
              onActivate={setActiveSlider}
              onChange={(revenueGrowth) =>
                onChangeAssumptions({ revenueGrowth })
              }
            />
            <SliderRow
              id="ebitMargin"
              label="Target EBIT Margin"
              hint="Higher operating margin turns more sales into cash"
              value={assumptions.ebitMargin}
              defaultValue={defaultAssumptions.ebitMargin}
              min={3}
              max={60}
              step={0.5}
              activeSlider={activeSlider}
              onActivate={setActiveSlider}
              onChange={(ebitMargin) => onChangeAssumptions({ ebitMargin })}
            />
            <SliderRow
              id="tax"
              label="Effective Tax Rate"
              hint="Higher taxes reduce after-tax operating cash flow"
              value={assumptions.taxRate}
              defaultValue={defaultAssumptions.taxRate}
              min={5}
              max={40}
              step={0.5}
              activeSlider={activeSlider}
              onActivate={setActiveSlider}
              onChange={(taxRate) => onChangeAssumptions({ taxRate })}
            />
            <SliderRow
              id="capex"
              label={<TermLabel term="CapEx">CapEx % of Revenue</TermLabel>}
              hint="Heavy equipment spending leaves less free cash today"
              value={assumptions.capexPctRev}
              defaultValue={defaultAssumptions.capexPctRev}
              min={0.5}
              max={30}
              step={0.5}
              activeSlider={activeSlider}
              onActivate={setActiveSlider}
              onChange={(capexPctRev) => onChangeAssumptions({ capexPctRev })}
            />
          </>
        )}

        {assumptions.terminalMethod === 'gordon' ? (
          <SliderRow
            id="tg"
            label={<TermLabel term="Terminal Value">Terminal Growth Rate (g)</TermLabel>}
            hint="Higher perpetual growth sharply raises long-term business value"
            value={assumptions.terminalGrowth}
            defaultValue={defaultAssumptions.terminalGrowth}
            min={0.5}
            max={9.0}
            step={0.5}
            activeSlider={activeSlider}
            onActivate={setActiveSlider}
            onChange={(terminalGrowth) =>
              onChangeAssumptions({ terminalGrowth })
            }
          />
        ) : (
          <SliderRow
            id="exitMult"
            label={
              isBank ? (
                'Exit P/B Multiple'
              ) : (
                <TermLabel term="Exit EV/EBITDA">
                  Terminal Multiple (EV/EBITDA)
                </TermLabel>
              )
            }
            hint="Higher exit multiple raises assumed final-year sale price"
            value={assumptions.exitMultiple}
            defaultValue={defaultAssumptions.exitMultiple}
            min={isBank ? 1.0 : 4.0}
            max={isBank ? 6.0 : 40.0}
            step={0.5}
            unit="x"
            activeSlider={activeSlider}
            onActivate={setActiveSlider}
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
                {isBank ? (
                  'Cost of Equity (Ke)'
                ) : (
                  <TermLabel term="WACC">Bottom-Up WACC</TermLabel>
                )}
              </span>
              {assumptions.useCustomWacc ? (
                <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-hover)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
                  PINNED
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 font-mono text-[15px] font-bold text-[var(--ink-primary)]">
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
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                      Matrix / URL override active
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAssumptions({ useCustomWacc: false })
                      }
                      className="rounded-full bg-[var(--accent-solid-bg)] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[var(--accent-solid-ink)]"
                    >
                      Use CAPM
                    </button>
                  </div>
                ) : null}

                <SliderRow
                  id="rf"
                  label={<TermLabel term="Risk-Free Rate">Risk-Free Rate (Rf)</TermLabel>}
                  hint="Higher government bond yields shrink future cash value"
                  value={waccInputs.riskFreeRate}
                  defaultValue={defaultWacc.riskFreeRate}
                  min={0.5}
                  max={12.0}
                  step={0.05}
                  activeSlider={activeSlider}
                  onActivate={setActiveSlider}
                  onChange={(riskFreeRate) => {
                    onChangeAssumptions({ useCustomWacc: false });
                    onChangeWacc({ riskFreeRate });
                  }}
                />
                <SliderRow
                  id="beta"
                  label={<TermLabel term="Beta">Equity Beta (β)</TermLabel>}
                  hint="Higher stock volatility increases required return and lowers price"
                  value={waccInputs.beta}
                  defaultValue={defaultWacc.beta}
                  min={0.4}
                  max={2.4}
                  step={0.05}
                  unit="x"
                  activeSlider={activeSlider}
                  onActivate={setActiveSlider}
                  onChange={(beta) => {
                    onChangeAssumptions({ useCustomWacc: false });
                    onChangeWacc({ beta });
                  }}
                />
                <SliderRow
                  id="erp"
                  label={<TermLabel term="ERP">Equity Risk Premium (ERP)</TermLabel>}
                  hint="Higher market risk appetite raises discount rate and lowers price"
                  value={waccInputs.equityRiskPremium}
                  defaultValue={defaultWacc.equityRiskPremium}
                  min={2.5}
                  max={10.0}
                  step={0.25}
                  activeSlider={activeSlider}
                  onActivate={setActiveSlider}
                  onChange={(equityRiskPremium) => {
                    onChangeAssumptions({ useCustomWacc: false });
                    onChangeWacc({ equityRiskPremium });
                  }}
                />

                {!isBank ? (
                  <>
                    <SliderRow
                      id="kd"
                      label={<TermLabel term="Cost of Debt">Pre-Tax Cost of Debt (Kd)</TermLabel>}
                      hint="Higher borrowing interest raises overall funding cost (WACC)"
                      value={waccInputs.preTaxCostOfDebt}
                      defaultValue={defaultWacc.preTaxCostOfDebt}
                      min={1.0}
                      max={16.0}
                      step={0.2}
                      activeSlider={activeSlider}
                      onActivate={setActiveSlider}
                      onChange={(preTaxCostOfDebt) => {
                        onChangeAssumptions({ useCustomWacc: false });
                        onChangeWacc({ preTaxCostOfDebt });
                      }}
                    />
                    <SliderRow
                      id="dw"
                      label="Debt / Capital Weight"
                      hint="Modest cheap debt can lower blended WACC via tax shields"
                      value={waccInputs.debtToCapitalWeight}
                      defaultValue={defaultWacc.debtToCapitalWeight}
                      min={0}
                      max={75}
                      step={1}
                      activeSlider={activeSlider}
                      onActivate={setActiveSlider}
                      onChange={(debtToCapitalWeight) => {
                        onChangeAssumptions({ useCustomWacc: false });
                        onChangeWacc({ debtToCapitalWeight });
                      }}
                    />
                  </>
                ) : null}

                <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-2 font-mono text-[11px] text-[var(--ink-muted)]">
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
    </>
  );

  if (embedded) return inner;

  return <section className="axiom-card rounded-3xl p-5">{inner}</section>;
}
