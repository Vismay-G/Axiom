import { formatCompactScale, formatMoney } from '../engine/valuation';
import type {
  EvEquityBridge,
  GlossaryTermKey,
  TickerProfile,
  ValuationMethodology,
} from '../types/valuation';
import { LearnSubtitle, TermLabel } from './TermPopover';

interface EvEquityBridgeCardProps {
  ticker: TickerProfile;
  bridge: EvEquityBridge;
  methodology: ValuationMethodology;
}

interface BridgeStep {
  label: string;
  term?: GlossaryTermKey;
  value: number;
  operator: '+' | '-' | '=';
  emphasis?: boolean;
}

export function EvEquityBridgeCard({
  ticker,
  bridge,
  methodology,
}: EvEquityBridgeCardProps) {
  const sym = ticker.currencySymbol;
  const unit = ticker.unitLabel;
  const isBank = methodology === 'residual_income';

  const steps: BridgeStep[] = isBank
    ? [
        { label: 'Current Book Value', value: bridge.currentBookValue, operator: '+' },
        { label: 'PV of Excess Returns', term: 'Residual Income', value: bridge.pvExcessReturnsSum, operator: '+' },
        { label: 'PV of Terminal Excess', term: 'Terminal Value', value: bridge.pvTerminalExcessReturn, operator: '+' },
        { label: 'Intrinsic Equity Value', term: 'Equity Value', value: bridge.equityValue, operator: '=', emphasis: true },
      ]
    : [
        { label: 'PV of Explicit FCFF', term: 'FCFF', value: bridge.pvExplicit, operator: '+' },
        { label: 'PV of Terminal Value', term: 'Terminal Value', value: bridge.pvTerminal, operator: '+' },
        { label: 'Enterprise Value', term: 'Enterprise Value', value: bridge.enterpriseValue, operator: '=', emphasis: true },
        { label: 'Cash & ST Investments', value: bridge.cashAndInvestments, operator: '+' },
        { label: 'Total Debt', value: bridge.totalDebt, operator: '-' },
        { label: 'Minority Interest', value: bridge.minorityInterest, operator: '-' },
        { label: 'Preferred Stock', value: bridge.preferredStock, operator: '-' },
        { label: 'Equity Value', term: 'Equity Value', value: bridge.equityValue, operator: '=', emphasis: true },
      ];

  const maxAbs = Math.max(1, ...steps.map((s) => Math.abs(s.value)));

  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="micro-label">Valuation Waterfall</span>
          <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
            {isBank ? 'Book-to-Intrinsic Bridge' : 'EV-to-Equity Bridge'}
          </h2>
          <LearnSubtitle
            text={
              isBank
                ? 'Starts with book equity and adds future profits earned above cost of capital.'
                : 'Adds future cash flows, adds cash, and subtracts debt to find shareholder value.'
            }
          />
        </div>
        <span className="shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
          {ticker.currency} · {unit}
        </span>
      </div>

      <div className="space-y-2">
        {steps.map((step) => {
          const widthPct = Math.min(
            100,
            Math.max(4, (Math.abs(step.value) / maxAbs) * 100),
          );
          const isDeduction = step.operator === '-';

          return (
            <div key={step.label} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span
                  className={`flex min-w-0 items-center gap-1.5 ${
                    step.emphasis
                      ? 'font-bold text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  <span className="inline-block w-3 shrink-0 font-mono text-[var(--ink-muted)]">
                    {step.operator}
                  </span>
                  <span className="truncate">
                    {step.term ? (
                      <TermLabel term={step.term}>{step.label}</TermLabel>
                    ) : (
                      step.label
                    )}
                  </span>
                </span>
                <span
                  className={`shrink-0 font-mono ${
                    step.emphasis
                      ? 'font-bold text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {isDeduction && step.value > 0 ? '-' : ''}
                  {formatCompactScale(step.value, sym, unit)}
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-2)]">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: step.emphasis
                      ? 'var(--ink-primary)'
                      : isDeduction
                        ? 'var(--border-strong)'
                        : 'var(--ink-muted)',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="axiom-subcard mt-3.5 flex items-center justify-between rounded-2xl px-3 py-2.5 font-mono text-xs">
        <div>
          <div className="text-[11px] text-[var(--ink-muted)]">÷ Diluted Shares</div>
          <div className="font-semibold text-[var(--ink-secondary)]">
            {bridge.dilutedShares.toLocaleString('en-US', {
              maximumFractionDigits: 1,
            })}{' '}
            {unit}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[11px] text-[var(--ink-muted)]">= Intrinsic / Share</div>
          <div className="text-[13px] font-bold text-[var(--ink-primary)]">
            {formatMoney(bridge.intrinsicPerShare, sym)}
          </div>
        </div>
      </div>
    </section>
  );
}
