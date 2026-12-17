import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import type { DcfAssumptions, ModelDiagnostics } from '../types/valuation';
import { TermLabel } from './TermPopover';

interface DiagnosticsStripProps {
  diagnostics: ModelDiagnostics;
  assumptions: DcfAssumptions;
  effectiveDiscountRate: number;
  isEtf?: boolean;
}

export function DiagnosticsStrip({
  diagnostics,
  assumptions,
  effectiveDiscountRate,
  isEtf = false,
}: DiagnosticsStripProps) {
  const tvHigh = diagnostics.isTvHighRisk;
  const nonConvergent = !diagnostics.isConvergent;
  const isBank = diagnostics.isFinancialSector;

  return (
    <section className="axiom-card rounded-3xl p-3.5">
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="micro-label">Model Diagnostics</span>
        <span className="font-mono text-[11px] text-[var(--ink-muted)]">
          3 Live Accounting Checks
        </span>
      </div>

      {isEtf ? (
        <div
          className="mb-2 flex items-start gap-2.5 rounded-2xl border border-dashed px-3 py-2.5 text-xs"
          style={{
            backgroundColor: 'var(--bg-surface-2)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-primary)]" />
          <p className="leading-snug text-[var(--ink-secondary)]">
            <strong className="text-[var(--ink-primary)]">ETF / Fund Guardrail:</strong>{' '}
            This is an ETF/Fund rather than an operating company—DCF cash flow valuation does not apply. Use the Price History chart to track market performance.
          </p>
        </div>
      ) : null}

      <div className="space-y-1.5">
        {/* Row 1: Terminal Value % of Firm Value */}
        <div
          className="flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-[13px]"
          style={{
            backgroundColor: tvHigh ? 'var(--neg-bg)' : 'var(--bg-surface)',
            borderColor: tvHigh ? 'var(--neg-border)' : 'var(--border-hairline)',
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            {tvHigh ? (
              <AlertTriangle
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--neg-color)' }}
              />
            ) : (
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--pos-color)' }}
              />
            )}
            <span className="truncate font-medium text-[var(--ink-secondary)]">
              <TermLabel term="Terminal Value">Terminal Value</TermLabel> % of{' '}
              {isBank ? 'Equity Value' : 'Firm Value'}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 font-mono">
            <span className="font-semibold text-[var(--ink-primary)]">
              {diagnostics.tvShareOfEvPct.toFixed(1)}%
            </span>
            <span
              className="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
              style={{
                color: tvHigh ? 'var(--neg-ink)' : 'var(--pos-ink)',
                backgroundColor: tvHigh ? 'var(--neg-bg)' : 'var(--pos-bg)',
                borderColor: tvHigh ? 'var(--neg-border)' : 'var(--pos-border)',
              }}
            >
              {tvHigh ? '> 85% RISK' : '≤ 85% OK'}
            </span>
          </div>
        </div>

        {/* Row 2: Perpetuity Check */}
        <div
          className="flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-[13px]"
          style={{
            backgroundColor: nonConvergent ? 'var(--neg-bg)' : 'var(--bg-surface)',
            borderColor: nonConvergent
              ? 'var(--neg-border)'
              : 'var(--border-hairline)',
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            {nonConvergent ? (
              <AlertTriangle
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--neg-color)' }}
              />
            ) : (
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--pos-color)' }}
              />
            )}
            <span className="truncate font-medium text-[var(--ink-secondary)]">
              Perpetuity Check ({isBank ? 'g < Ke' : <>g &lt; <TermLabel term="WACC">WACC</TermLabel></>})
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 font-mono">
            <span className="text-[var(--ink-secondary)]">
              {assumptions.terminalGrowth.toFixed(1)}% vs{' '}
              {effectiveDiscountRate.toFixed(2)}%
            </span>
            <span
              className="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
              style={{
                color: nonConvergent ? 'var(--neg-ink)' : 'var(--pos-ink)',
                backgroundColor: nonConvergent ? 'var(--neg-bg)' : 'var(--pos-bg)',
                borderColor: nonConvergent
                  ? 'var(--neg-border)'
                  : 'var(--pos-border)',
              }}
            >
              {nonConvergent ? 'DIVERGES' : 'VALID'}
            </span>
          </div>
        </div>

        {/* Row 3: Industry Model Check */}
        <div
          className="flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-[13px]"
          style={{
            backgroundColor:
              isBank || isEtf ? 'var(--bg-surface-2)' : 'var(--bg-surface)',
            borderColor:
              isBank || isEtf ? 'var(--border-strong)' : 'var(--border-hairline)',
            borderStyle: isBank || isEtf ? 'dashed' : 'solid',
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            {isBank || isEtf ? (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--ink-primary)]" />
            ) : (
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--pos-color)' }}
              />
            )}
            <span className="truncate font-medium text-[var(--ink-secondary)]">
              <TermLabel term="Industry Model">Industry Model Check</TermLabel>
            </span>
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
              isBank || isEtf
                ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)]'
                : 'border'
            }`}
            style={
              !isBank && !isEtf
                ? {
                    color: 'var(--pos-ink)',
                    backgroundColor: 'var(--pos-bg)',
                    borderColor: 'var(--pos-border)',
                  }
                : undefined
            }
          >
            {isEtf ? (
              'ETF / FUND (NO DCF)'
            ) : isBank ? (
              <TermLabel term="Residual Income" hoverOnly>
                BANK EQUITY MODEL
              </TermLabel>
            ) : (
              'CORPORATE CASH FLOW'
            )}
          </span>
        </div>
      </div>
    </section>
  );
}
