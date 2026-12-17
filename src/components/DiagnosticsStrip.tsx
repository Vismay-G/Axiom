import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { DcfAssumptions, ModelDiagnostics } from '../types/valuation';
import { TermLabel } from './TermPopover';

interface DiagnosticsStripProps {
  diagnostics: ModelDiagnostics;
  assumptions: DcfAssumptions;
  effectiveDiscountRate: number;
}

export function DiagnosticsStrip({
  diagnostics,
  assumptions,
  effectiveDiscountRate,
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

      <div className="space-y-1.5">
        {/* Row 1: Terminal Value Share of EV */}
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
              <TermLabel term="Terminal Value">Terminal Value</TermLabel> Share of{' '}
              {isBank ? 'Equity' : 'EV'}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 font-mono">
            <span className="font-semibold text-[var(--ink-primary)]">
              {diagnostics.tvShareOfEvPct.toFixed(1)}%
            </span>
            <span
              className="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
              style={{
                color: tvHigh ? 'var(--neg-color)' : 'var(--pos-color)',
                backgroundColor: tvHigh ? 'var(--neg-bg)' : 'var(--pos-bg)',
                borderColor: tvHigh ? 'var(--neg-border)' : 'var(--pos-border)',
              }}
            >
              {tvHigh ? '> 85% RISK' : '≤ 85% OK'}
            </span>
          </div>
        </div>

        {/* Row 2: Convergence Check */}
        <div
          className="flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-xs"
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
              Convergence ({isBank ? 'g < Ke' : <>g &lt; <TermLabel term="WACC">WACC</TermLabel></>})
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
                color: nonConvergent ? 'var(--neg-color)' : 'var(--pos-color)',
                backgroundColor: nonConvergent ? 'var(--neg-bg)' : 'var(--pos-bg)',
                borderColor: nonConvergent
                  ? 'var(--neg-border)'
                  : 'var(--pos-border)',
              }}
            >
              {nonConvergent ? 'DIVERGES' : 'CONVERGENT'}
            </span>
          </div>
        </div>

        {/* Row 3: Sector Methodology Check */}
        <div
          className="flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-xs"
          style={{
            backgroundColor: isBank ? 'var(--bg-surface-2)' : 'var(--bg-surface)',
            borderColor: isBank ? 'var(--border-strong)' : 'var(--border-hairline)',
            borderStyle: isBank ? 'dashed' : 'solid',
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            {isBank ? (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--ink-primary)]" />
            ) : (
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--pos-color)' }}
              />
            )}
            <span className="truncate font-medium text-[var(--ink-secondary)]">
              Sector Methodology Guardrail
            </span>
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
              isBank
                ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                : 'border'
            }`}
            style={
              !isBank
                ? {
                    color: 'var(--pos-color)',
                    backgroundColor: 'var(--pos-bg)',
                    borderColor: 'var(--pos-border)',
                  }
                : undefined
            }
          >
            {isBank ? (
              <TermLabel term="Residual Income">RESIDUAL INCOME</TermLabel>
            ) : (
              'UNLEVERED FCFF'
            )}
          </span>
        </div>
      </div>
    </section>
  );
}
