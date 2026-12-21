import { ChevronDown, Sliders } from 'lucide-react';
import { useState } from 'react';
import type { SnapshotValuationBlock } from '../types/snapshot';
import { DataKindBadge } from './SnapshotExplanation';

interface SnapshotValuationProps {
  valuation: SnapshotValuationBlock;
  onOpenTerminal?: () => void;
}

export function SnapshotValuation({ valuation }: SnapshotValuationProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const isValid = valuation.status === 'valid' && valuation.estimatedValue !== null;
  const diffPct = valuation.differencePct ?? 0;

  let spotBarPct = 50;
  let estBarPct = 50;
  if (isValid && valuation.estimatedValue !== null) {
    const maxVal = Math.max(valuation.currentPrice, valuation.estimatedValue, 1) * 1.15;
    spotBarPct = Math.min(92, Math.max(8, (valuation.currentPrice / maxVal) * 100));
    estBarPct = Math.min(92, Math.max(8, (valuation.estimatedValue / maxVal) * 100));
  }

  return (
    <section className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
          Valuation overview
        </h2>
        <DataKindBadge kind={valuation.dataKind} />
      </div>

      {valuation.hasCustomAssumptions ? (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
          <Sliders className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Reflects custom assumptions set in Terminal</span>
        </div>
      ) : null}

      {isValid ? (
        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <div className="text-xs text-[var(--ink-muted)]">Model fair value</div>
              <div className="mt-0.5 font-mono text-2xl font-semibold text-[var(--ink-primary)] tabular-nums">
                {valuation.estimatedValueFormatted}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-[var(--ink-muted)]">vs. market</div>
              <div
                className="mt-0.5 font-mono text-lg font-semibold tabular-nums"
                style={{
                  color:
                    diffPct > 5
                      ? 'var(--pos-ink)'
                      : diffPct < -5
                        ? 'var(--neg-ink)'
                        : 'var(--ink-primary)',
                }}
              >
                {diffPct >= 0 ? '+' : '−'}
                {Math.abs(diffPct).toFixed(1)}%
              </div>
            </div>
          </div>

          {/* Slim Comparison Track */}
          <div
            className="relative my-3 h-2 w-full rounded-full bg-[var(--bg-surface-2)]"
            role="img"
            aria-label={`Market price ${valuation.currentPriceFormatted} versus model estimate ${valuation.estimatedValueFormatted}`}
          >
            <div
              className="absolute top-0 h-full rounded-full bg-[var(--ink-muted)]/35"
              style={{
                left: `${Math.min(spotBarPct, estBarPct)}%`,
                width: `${Math.max(4, Math.abs(estBarPct - spotBarPct))}%`,
              }}
            />
            <div
              title={`Market: ${valuation.currentPriceFormatted}`}
              className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-canvas)] bg-[var(--ink-muted)]"
              style={{ left: `${spotBarPct}%` }}
            />
            <div
              title={`Model Fair Value: ${valuation.estimatedValueFormatted}`}
              className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] border-2 border-[var(--bg-canvas)] bg-[var(--accent-solid-bg)]"
              style={{ left: `${estBarPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>{valuation.methodologyLabel}</span>
            <span className="font-medium text-[var(--ink-secondary)]">
              {valuation.positionVerdict}
            </span>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setDetailsOpen((prev) => !prev)}
              aria-expanded={detailsOpen}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
            >
              <span>Key model assumptions</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${detailsOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>

            {detailsOpen ? (
              <dl className="mt-2.5 space-y-1.5 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
                {valuation.keyAssumptions.map((a) => (
                  <div key={a.label} className="flex items-center justify-between gap-2">
                    <dt className="text-[var(--ink-muted)]">{a.label}</dt>
                    <dd className="font-mono font-medium text-[var(--ink-primary)] tabular-nums">
                      {a.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
          {valuation.suppressionReason ||
            'Standalone intrinsic estimate is not applicable for this asset class.'}
        </p>
      )}
    </section>
  );
}
