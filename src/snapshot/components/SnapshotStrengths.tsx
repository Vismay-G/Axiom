import { CheckCircle2, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import type { SnapshotPoint } from '../types/snapshot';
import { DataKindBadge } from './SnapshotExplanation';

interface SnapshotStrengthsProps {
  points: SnapshotPoint[];
}

export function SnapshotStrengths({ points }: SnapshotStrengthsProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  return (
    <section className="axiom-card rounded-3xl p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CheckCircle2
            className="h-4 w-4 shrink-0"
            style={{ color: 'var(--pos-color)' }}
            aria-hidden="true"
          />
          <h2 className="text-base font-bold text-[var(--ink-primary)]">
            What&apos;s going well
          </h2>
        </div>
        <span className="font-mono text-[10px] text-[var(--ink-muted)]">
          Evidence-backed
        </span>
      </div>

      {points.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 text-xs text-[var(--ink-muted)]">
          Available financial data does not show clear standalone positive signals for this period.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {points.map((pt) => {
            const isOpen = Boolean(expanded[pt.id]);
            return (
              <li
                key={pt.id}
                className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--ink-primary)]">
                      {pt.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {pt.summary}
                    </p>
                  </div>
                  <DataKindBadge kind={pt.dataKind} />
                </div>

                <div className="mt-2.5">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setExpanded((prev) => ({ ...prev, [pt.id]: !prev[pt.id] }))
                    }
                    className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  >
                    <span>View numbers ({pt.reportingPeriod})</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform duration-150 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen ? (
                    <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5 font-mono text-[11px]">
                      {pt.underlyingNumbers.map((num) => (
                        <div key={num.label}>
                          <div className="text-[10px] text-[var(--ink-muted)]">
                            {num.label}
                          </div>
                          <div className="font-semibold text-[var(--ink-primary)] tabular-nums">
                            {num.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
