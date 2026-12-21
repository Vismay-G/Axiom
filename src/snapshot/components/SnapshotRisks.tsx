import { AlertTriangle, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import type { SnapshotPoint } from '../types/snapshot';
import { DataKindBadge } from './SnapshotExplanation';

interface SnapshotRisksProps {
  points: SnapshotPoint[];
}

export function SnapshotRisks({ points }: SnapshotRisksProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  return (
    <section className="space-y-3">
      <h3 className="text-base font-semibold text-[var(--ink-primary)]">
        What to watch
      </h3>

      {points.length === 0 ? (
        <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
          No specific quantitative risks were flagged by the available figures, though all investments carry market and business uncertainty.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border-hairline)]/80 border-t border-[var(--border-hairline)]/80">
          {points.map((pt) => {
            const isOpen = Boolean(expanded[pt.id]);
            return (
              <li key={pt.id} className="py-3">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setExpanded((prev) => ({ ...prev, [pt.id]: !prev[pt.id] }))
                  }
                  className="flex w-full items-start justify-between gap-3 text-left"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <AlertTriangle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--neg-ink)' }}
                      aria-hidden="true"
                    />
                    <span className="text-sm font-medium text-[var(--ink-primary)]">
                      {pt.title}
                    </span>
                  </div>
                  <ChevronDown
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] transition-transform duration-150 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {isOpen ? (
                  <div className="mt-2.5 space-y-2 pl-6 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <DataKindBadge kind={pt.dataKind} />
                      <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">
                        {pt.reportingPeriod}
                      </span>
                    </div>
                    <p className="leading-relaxed text-[var(--ink-secondary)]">
                      {pt.summary}
                    </p>
                    {pt.underlyingNumbers.length > 0 ? (
                      <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-hairline)] pt-2 font-mono text-[11px]">
                        {pt.underlyingNumbers.map((num) => (
                          <div key={num.label}>
                            <span className="text-[var(--ink-muted)]">{num.label}: </span>
                            <strong className="text-[var(--ink-primary)] tabular-nums">
                              {num.value}
                            </strong>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
