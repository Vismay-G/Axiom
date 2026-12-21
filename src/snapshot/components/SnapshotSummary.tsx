import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import type { SnapshotClaim } from '../types/snapshot';
import { DataKindBadge } from './SnapshotExplanation';

interface SnapshotSummaryProps {
  claims: SnapshotClaim[];
}

export function SnapshotSummary({ claims }: SnapshotSummaryProps) {
  const [open, setOpen] = useState(false);
  const fullText = claims.map((c) => c.text).join(' ');

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
        30-second summary
      </h2>

      <p className="text-[14.5px] leading-relaxed text-[var(--ink-secondary)]">
        {fullText}
      </p>

      <div>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
        >
          <span>View supporting figures</span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        {open ? (
          <ul className="mt-3 space-y-2 border-t border-[var(--border-hairline)] pt-3">
            {claims.map((claim) => (
              <li
                key={claim.id}
                className="space-y-1 border-b border-[var(--border-hairline)]/60 pb-2 last:border-b-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <DataKindBadge kind={claim.dataKind} />
                  {claim.evidenceRefs.length > 0 ? (
                    <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">
                      {claim.evidenceRefs.join(', ')}
                    </span>
                  ) : null}
                </div>
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {claim.text}
                </p>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
