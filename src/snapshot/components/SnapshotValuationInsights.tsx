import { ArrowUpRight } from 'lucide-react';
import type { AnalysisSubTab } from '../../types/valuation';
import type { SnapshotValuationInsightsBlock } from '../types/snapshot';

interface SnapshotValuationInsightsProps {
  insights: SnapshotValuationInsightsBlock;
  onOpenAnalysisTool: (tab: AnalysisSubTab) => void;
}

export function SnapshotValuationInsights({
  insights,
  onOpenAnalysisTool,
}: SnapshotValuationInsightsProps) {
  if (!insights.available || insights.items.length === 0) return null;

  return (
    <section className="space-y-2 border-t border-[var(--border-divider)] pt-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
          Terminal insights
        </h3>
        <span className="text-[11px] text-[var(--ink-muted)]">
          Open in Analysis ↗
        </span>
      </div>

      <div className="divide-y divide-[var(--border-hairline)]/70">
        {insights.items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onOpenAnalysisTool(item.targetTab)}
            className="group flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)]/60"
          >
            <div className="min-w-0">
              <div className="text-xs text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)]">
                {item.label}
              </div>
              <div className="truncate text-[11px] text-[var(--ink-muted)]">
                {item.sublabel}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="font-mono text-xs font-semibold text-[var(--ink-primary)] tabular-nums">
                {item.value}
              </span>
              <ArrowUpRight
                className="h-3.5 w-3.5 text-[var(--ink-muted)] opacity-50 transition-opacity group-hover:text-[var(--ink-primary)] group-hover:opacity-100"
                aria-hidden="true"
              />
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
