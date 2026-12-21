import { Info } from 'lucide-react';
import type { MoneyBreakdown } from '../types/snapshot';
import { formatPer100Amount } from '../utils/formatters';
import { DataKindBadge } from './SnapshotExplanation';

interface SnapshotFinancialBreakdownProps {
  breakdown: MoneyBreakdown | null;
  bankNotice: string | null;
}

export function SnapshotFinancialBreakdown({
  breakdown,
  bankNotice,
}: SnapshotFinancialBreakdownProps) {
  if (bankNotice) {
    return (
      <section className="axiom-card rounded-3xl p-5">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-secondary)]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-bold text-[var(--ink-primary)]">
              How bank financials work differently
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              {bankNotice}
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (!breakdown) return null;

  const sym = breakdown.currencySymbol;
  const netVal = breakdown.netProfitPer100 ?? 0;
  const netBarPct = Math.min(100, Math.max(0, netVal));
  const opVal = breakdown.operatingProfitPer100 ?? 0;
  const opBarPct = Math.min(100, Math.max(0, opVal));

  return (
    <section className="axiom-card rounded-3xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="micro-label">Revenue Breakdown</span>
          <h2 className="mt-0.5 text-base font-bold text-[var(--ink-primary)]">
            Where does the money go?
          </h2>
        </div>
        <DataKindBadge kind={breakdown.dataKind} />
      </div>

      <p className="mt-3 text-sm font-semibold text-[var(--ink-primary)]">
        {breakdown.headline}
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
        {breakdown.explanation}
      </p>

      {/* Simple visual bar per 100 units */}
      <div className="axiom-subcard mt-4 rounded-2xl p-3.5">
        <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-[var(--ink-muted)]">
          <span>Every {sym}100 in sales ({breakdown.reportingPeriod})</span>
          <span>Total Revenue: {breakdown.revenueFormatted}</span>
        </div>

        {breakdown.isLoss ? (
          <div
            className="rounded-xl border px-3 py-2 font-mono text-xs font-semibold"
            style={{
              color: 'var(--neg-ink)',
              backgroundColor: 'var(--neg-bg)',
              borderColor: 'var(--neg-border)',
            }}
          >
            Net Loss: -{formatPer100Amount(netVal, sym)} per {sym}100 in sales
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--bg-surface-2)]">
              <div
                style={{
                  width: `${netBarPct}%`,
                  backgroundColor: 'var(--pos-color)',
                }}
                title={`Net profit: ${formatPer100Amount(netVal, sym)}`}
              />
              {opBarPct > netBarPct ? (
                <div
                  style={{
                    width: `${opBarPct - netBarPct}%`,
                    backgroundColor: 'var(--ink-muted)',
                    opacity: 0.45,
                  }}
                  title="Taxes, interest & non-operating items"
                />
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-4 font-mono text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-[var(--ink-primary)]">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: 'var(--pos-color)' }}
                />
                <span>Net profit: {formatPer100Amount(netVal, sym)}</span>
              </span>
              {breakdown.operatingProfitPer100 !== null ? (
                <span className="text-[var(--ink-secondary)]">
                  Operating profit: {formatPer100Amount(breakdown.operatingProfitPer100, sym)}
                </span>
              ) : null}
              {breakdown.reinvestmentPer100 !== null ? (
                <span className="text-[var(--ink-muted)]">
                  CapEx reinvestment: {formatPer100Amount(breakdown.reinvestmentPer100, sym)}
                  {breakdown.reinvestmentEstimated ? ' (Est.)' : ''}
                </span>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
