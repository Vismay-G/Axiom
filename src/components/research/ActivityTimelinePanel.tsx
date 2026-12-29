import {
  Bell,
  BriefcaseBusiness,
  Calculator,
  CalendarDays,
  ListChecks,
  Newspaper,
  NotebookPen,
  Target,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ActivityTimelineEvent } from '../../workspace/types';

type FilterId = 'all' | 'personal' | 'market' | 'valuation' | 'notes' | 'portfolio';

const FILTERS: ReadonlyArray<{ id: FilterId; label: string }> = [
  { id: 'all', label: 'All Activity' },
  { id: 'personal', label: 'My Activity' },
  { id: 'market', label: 'Market Events' },
  { id: 'valuation', label: 'Valuation History' },
  { id: 'notes', label: 'Notes' },
  { id: 'portfolio', label: 'Portfolio Activity' },
];

const ICON_MAP = {
  watchlist: ListChecks,
  note: NotebookPen,
  research: Target,
  valuation: Calculator,
  alert: Bell,
  portfolio: BriefcaseBusiness,
  review: CalendarDays,
  market: Newspaper,
};

interface ActivityTimelinePanelProps {
  instrumentId: string;
  events: ActivityTimelineEvent[];
  onNavigate?: (target: NonNullable<ActivityTimelineEvent['linkTarget']>) => void;
}

export function ActivityTimelinePanel({
  instrumentId,
  events,
  onNavigate,
}: ActivityTimelinePanelProps) {
  const [filter, setFilter] = useState<FilterId>('all');

  const scoped = useMemo(() => {
    const upper = instrumentId.toUpperCase();
    return events
      .filter((e) => e.instrumentId.toUpperCase() === upper)
      .filter((e) => {
        if (filter === 'all') return true;
        if (filter === 'personal') return e.source === 'personal';
        if (filter === 'market') return e.source === 'market' || e.category === 'market';
        if (filter === 'valuation') return e.category === 'valuation';
        if (filter === 'notes') return e.category === 'note';
        if (filter === 'portfolio') return e.category === 'portfolio';
        return true;
      })
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  }, [events, filter, instrumentId]);

  const groupedByDay = useMemo(() => {
    const map = new Map<string, ActivityTimelineEvent[]>();
    for (const ev of scoped) {
      const day = ev.timestamp.slice(0, 10);
      const list = map.get(day) || [];
      list.push(ev);
      map.set(day, list);
    }
    return Array.from(map.entries());
  }, [scoped]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`h-7 rounded-[6px] border px-2.5 text-[11.5px] font-medium transition-colors ${
              filter === f.id
                ? 'border-[var(--ink-primary)] bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {groupedByDay.length === 0 ? (
        <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] px-4 py-10 text-center text-[12px] text-[var(--ink-muted)]">
          No recorded activity for {instrumentId} under this filter yet.
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDay.map(([day, items]) => (
            <section key={day}>
              <div className="mb-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                {day}
              </div>
              <div className="divide-y divide-[var(--border-divider)] rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)]">
                {items.map((item) => {
                  const Icon = ICON_MAP[item.category] || Target;
                  return (
                    <div key={item.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]">
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-medium text-[var(--ink-primary)]">
                            {item.title}
                          </div>
                          {item.detail ? (
                            <p className="mt-0.5 text-[11.5px] text-[var(--ink-muted)]">
                              {item.detail}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.linkTarget && onNavigate ? (
                          <button
                            type="button"
                            onClick={() => onNavigate(item.linkTarget!)}
                            className="text-[11px] font-medium text-[var(--ink-primary)] underline underline-offset-2"
                          >
                            Open
                          </button>
                        ) : null}
                        <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">
                          {item.timestamp.slice(11, 16)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
