import { ArrowUpRight, Sliders } from 'lucide-react';
import type { SnapshotValuationBlock } from '../types/snapshot';
import { DataKindBadge, SnapshotExplanation } from './SnapshotExplanation';

interface SnapshotValuationProps {
  valuation: SnapshotValuationBlock;
  onOpenTerminal: () => void;
}

export function SnapshotValuation({
  valuation,
  onOpenTerminal,
}: SnapshotValuationProps) {
  const isValid = valuation.status === 'valid' && valuation.estimatedValue !== null;
  const diffPct = valuation.differencePct ?? 0;

  // Compute marker positions on horizontal comparison bar
  let spotBarPct = 50;
  let estBarPct = 50;
  if (isValid && valuation.estimatedValue !== null) {
    const maxVal = Math.max(valuation.currentPrice, valuation.estimatedValue, 1) * 1.15;
    spotBarPct = Math.min(92, Math.max(8, (valuation.currentPrice / maxVal) * 100));
    estBarPct = Math.min(92, Math.max(8, (valuation.estimatedValue / maxVal) * 100));
  }

  return (
    <section className="axiom-card rounded-3xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="micro-label">Model Estimate vs Price</span>
          <h2 className="mt-1 text-lg font-bold tracking-tight text-[var(--ink-primary)]">
            Is the current price reasonable?
          </h2>
        </div>
        <DataKindBadge kind={valuation.dataKind} />
      </div>

      {valuation.hasCustomAssumptions ? (
        <div className="mt-3 flex items-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-primary)]">
          <Sliders className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]" aria-hidden="true" />
          <span>
            <strong>Custom assumptions active</strong> from Terminal — this estimate reflects your customized inputs.
          </span>
        </div>
      ) : null}

      {isValid ? (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="axiom-subcard rounded-2xl p-3.5">
              <span className="micro-label">Market Price</span>
              <div className="mt-1 font-mono text-xl font-bold text-[var(--ink-primary)] tabular-nums">
                {valuation.currentPriceFormatted}
              </div>
              <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                Observed share price
              </p>
            </div>

            <div className="axiom-subcard rounded-2xl p-3.5">
              <span className="micro-label">Model Estimate</span>
              <div className="mt-1 font-mono text-xl font-bold text-[var(--ink-primary)] tabular-nums">
                {valuation.estimatedValueFormatted}
              </div>
              <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                Single base-case model
              </p>
            </div>
          </div>

          {/* Horizontal comparison marker bar */}
          <div className="axiom-subcard mt-3 rounded-2xl p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--ink-primary)]">
                {valuation.positionVerdict}
              </span>
              <span
                className="rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums"
                style={
                  diffPct > 10
                    ? {
                        color: 'var(--pos-ink)',
                        backgroundColor: 'var(--pos-bg)',
                        borderColor: 'var(--pos-border)',
                      }
                    : diffPct < -10
                      ? {
                          color: 'var(--neg-ink)',
                          backgroundColor: 'var(--neg-bg)',
                          borderColor: 'var(--neg-border)',
                        }
                      : {
                          color: 'var(--ink-secondary)',
                          backgroundColor: 'var(--bg-surface-2)',
                          borderColor: 'var(--border-strong)',
                        }
                }
              >
                {diffPct >= 0 ? '+' : ''}
                {diffPct.toFixed(1)}% ({valuation.differencePerShareFormatted}/sh)
              </span>
            </div>

            <div
              className="relative mt-4 h-2.5 w-full rounded-full bg-[var(--bg-surface-2)]"
              role="img"
              aria-label={`Market price ${valuation.currentPriceFormatted} versus model estimate ${valuation.estimatedValueFormatted}`}
            >
              <div
                className="absolute top-0 h-full rounded-full bg-[var(--ink-muted)] opacity-35"
                style={{
                  left: `${Math.min(spotBarPct, estBarPct)}%`,
                  width: `${Math.max(4, Math.abs(estBarPct - spotBarPct))}%`,
                }}
              />
              {/* Market Price Marker */}
              <div
                title={`Market Price: ${valuation.currentPriceFormatted}`}
                className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-panel)] bg-[var(--ink-muted)]"
                style={{ left: `${spotBarPct}%` }}
              />
              {/* Model Estimate Marker */}
              <div
                title={`Model Estimate: ${valuation.estimatedValueFormatted}`}
                className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-sm border-2 border-[var(--bg-panel)] bg-[var(--accent-solid-bg)]"
                style={{ left: `${estBarPct}%` }}
              />
            </div>

            <div className="mt-2.5 flex items-center justify-between font-mono text-[11px] text-[var(--ink-muted)]">
              <span>● Market Price</span>
              <span>◆ Model Estimate ({valuation.methodologyLabel})</span>
            </div>
          </div>
        </>
      ) : (
        <div className="mt-4 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 text-xs leading-relaxed text-[var(--ink-secondary)]">
          <p className="font-semibold text-[var(--ink-primary)]">
            {valuation.positionVerdict}
          </p>
          <p className="mt-1">{valuation.suppressionReason}</p>
        </div>
      )}

      <p className="mt-3 text-xs font-medium text-[var(--ink-secondary)]">
        {valuation.disclaimer}
      </p>

      <div className="mt-4 space-y-2">
        <SnapshotExplanation title="How was this calculated?">
          <p>{valuation.howCalculated}</p>
          <p className="mt-2 font-mono text-[11px] text-[var(--ink-muted)]">
            Model: {valuation.methodologyLabel} · Calculated: {valuation.calculationTimestamp}
          </p>
        </SnapshotExplanation>

        <SnapshotExplanation title="What could change this estimate?">
          <ul className="list-disc space-y-1.5 pl-4">
            {valuation.whatCouldChange.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </SnapshotExplanation>

        {valuation.keyAssumptions.length > 0 ? (
          <SnapshotExplanation title="View assumptions">
            <div className="space-y-1.5">
              {valuation.keyAssumptions.map((a) => (
                <div
                  key={a.label}
                  className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-1 last:border-b-0 last:pb-0"
                >
                  <span>{a.label}</span>
                  <span className="font-mono font-semibold text-[var(--ink-primary)]">
                    {a.value}
                  </span>
                </div>
              ))}
              {valuation.customAssumptionNotes.length > 0 ? (
                <div className="mt-2 rounded-xl bg-[var(--bg-panel)] p-2 text-[11px] text-[var(--ink-muted)]">
                  Custom changes: {valuation.customAssumptionNotes.join(' · ')}
                </div>
              ) : null}
            </div>
          </SnapshotExplanation>
        ) : null}
      </div>

      <button
        type="button"
        onClick={onOpenTerminal}
        className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent-solid-bg)] px-4 py-2.5 text-xs font-bold text-[var(--accent-solid-ink)] transition-opacity hover:opacity-90"
      >
        <span>Open in Terminal to adjust assumptions</span>
        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </section>
  );
}
