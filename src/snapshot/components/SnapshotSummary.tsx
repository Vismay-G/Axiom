import type { SnapshotClaim } from '../types/snapshot';
import { DataKindBadge, SnapshotExplanation } from './SnapshotExplanation';

interface SnapshotSummaryProps {
  claims: SnapshotClaim[];
}

export function SnapshotSummary({ claims }: SnapshotSummaryProps) {
  const fullText = claims.map((c) => c.text).join(' ');

  return (
    <section className="axiom-card rounded-3xl p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <span className="micro-label">Overview</span>
        <span className="font-mono text-[10px] text-[var(--ink-muted)]">
          Rule-based summary
        </span>
      </div>

      <h2 className="mt-1 text-lg font-bold tracking-tight text-[var(--ink-primary)] sm:text-xl">
        The 30-second summary
      </h2>

      <p className="mt-3 text-[15px] leading-relaxed text-[var(--ink-primary)]">
        {fullText}
      </p>

      <div className="mt-4">
        <SnapshotExplanation title="See supporting figures for each statement">
          <ul className="space-y-2.5">
            {claims.map((claim) => (
              <li
                key={claim.id}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <DataKindBadge kind={claim.dataKind} />
                  {claim.evidenceRefs.length > 0 ? (
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                      Refs: {claim.evidenceRefs.join(', ')}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1.5 text-xs text-[var(--ink-secondary)]">
                  {claim.text}
                </p>
              </li>
            ))}
          </ul>
        </SnapshotExplanation>
      </div>
    </section>
  );
}
