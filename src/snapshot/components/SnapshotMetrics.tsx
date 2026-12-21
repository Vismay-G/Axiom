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
      return {
        icon: CheckCircle2,
        color: 'var(--pos-ink)',
        bg: 'var(--pos-bg)',
        border: 'var(--pos-border)',
      };
    case 'negative':
    case 'caution':
      return {
        icon: AlertCircle,
        color: 'var(--neg-ink)',
        bg: 'var(--neg-bg)',
        border: 'var(--neg-border)',
      };
    case 'unavailable':
      return {
        icon: HelpCircle,
        color: 'var(--ink-muted)',
        bg: 'var(--bg-surface)',
        border: 'var(--border-hairline)',
      };
    case 'neutral':
    default:
      return {
        icon: MinusCircle,
        color: 'var(--ink-secondary)',
        bg: 'var(--bg-surface-2)',
        border: 'var(--border-strong)',
      };
  }
}

export function SnapshotMetrics({ cards }: SnapshotMetricsProps) {
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});

  if (cards.length === 0) return null;

  return (
    <section aria-label="Financial Assessment">
      <div className="mb-2.5 flex items-center justify-between px-1">
        <h2 className="text-base font-bold text-[var(--ink-primary)]">
          Key Business Checks
        </h2>
        <span className="font-mono text-[11px] text-[var(--ink-muted)]">
          Expand “Why?” for exact data
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {cards.map((card) => {
          const meta = toneMeta(card.tone);
          const Icon = meta.icon;
          const isOpen = Boolean(openMap[card.id]);

          return (
            <article
              key={card.id}
              className="axiom-card flex flex-col justify-between rounded-3xl p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="micro-label">{card.title}</span>
                  <DataKindBadge kind={card.dataKind} />
                </div>

                <div className="mt-2 flex items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                    style={{
                      color: meta.color,
                      backgroundColor: meta.bg,
                      borderColor: meta.border,
                    }}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{card.assessment}</span>
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-baseline gap-2">
                  <span className="font-mono text-lg font-bold text-[var(--ink-primary)] tabular-nums">
                    {card.supportingMetric}
                  </span>
                  {card.comparisonValue ? (
                    <span className="font-mono text-xs text-[var(--ink-muted)]">
                      {card.comparisonValue}
                    </span>
                  ) : null}
                </div>

                <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {card.shortExplanation}
                </p>
              </div>

              <div className="mt-3 border-t border-[var(--border-hairline)] pt-2.5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpenMap((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink-primary)] hover:underline"
                >
                  <span>Why?</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {isOpen ? (
                  <div className="mt-2 space-y-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                    <p>{card.whyDetail}</p>
                    <p className="font-mono text-[10px] text-[var(--ink-muted)]">
                      Period: {card.reportingPeriod} · Source: {card.provider}
                    </p>
                  </div>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
