import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  MinusCircle,
} from 'lucide-react';
import { useState } from 'react';
import type { AssessmentTone, SnapshotAssessmentCard } from '../types/snapshot';
import { DataKindBadge } from './SnapshotExplanation';

interface SnapshotMetricsProps {
  cards: SnapshotAssessmentCard[];
}

function toneMeta(tone: AssessmentTone) {
  switch (tone) {
    case 'positive':
      return { icon: CheckCircle2, color: 'var(--pos-ink)' };
    case 'negative':
    case 'caution':
      return { icon: AlertCircle, color: 'var(--neg-ink)' };
    case 'unavailable':
      return { icon: HelpCircle, color: 'var(--ink-muted)' };
    case 'neutral':
    default:
      return { icon: MinusCircle, color: 'var(--ink-secondary)' };
  }
}

export function SnapshotMetrics({ cards }: SnapshotMetricsProps) {
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});

  if (cards.length === 0) return null;

  return (
    <section aria-label="Financial Assessment" className="space-y-4 border-t border-[var(--border-divider)] pt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-[var(--ink-primary)]">
          Business checks
        </h3>
        <span className="text-xs text-[var(--ink-muted)]">
          Click any check for underlying figures
        </span>
      </div>

      {/* Clean Borderless 4-Column Assessment Row */}
      <div className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const meta = toneMeta(card.tone);
          const Icon = meta.icon;
          const isOpen = Boolean(openMap[card.id]);

          return (
            <div
              key={card.id}
              className="border-b border-[var(--border-hairline)]/80 pb-3"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() =>
                  setOpenMap((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                }
                className="flex w-full items-start justify-between gap-2 text-left"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                    <Icon
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: meta.color }}
                      aria-hidden="true"
                    />
                    <span>{card.title}</span>
                  </div>
                  <div
                    className="mt-1 text-sm font-semibold"
                    style={{ color: meta.color }}
                  >
                    {card.assessment}
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold text-[var(--ink-primary)] tabular-nums">
                    {card.supportingMetric}
                  </div>
                </div>
                <ChevronDown
                  className={`mt-1 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] transition-transform duration-150 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {isOpen ? (
                <div className="mt-2.5 space-y-1.5 border-t border-[var(--border-hairline)] pt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  <div className="flex items-center justify-between gap-2">
                    <DataKindBadge kind={card.dataKind} />
                    <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">
                      {card.reportingPeriod}
                    </span>
                  </div>
                  <p>{card.shortExplanation}</p>
                  <p className="text-[var(--ink-muted)]">{card.whyDetail}</p>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
