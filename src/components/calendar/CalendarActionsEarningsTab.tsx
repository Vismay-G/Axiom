import { AlertTriangle, ArrowUpRight, ChevronDown, ChevronUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { previewCorporateActionImpact } from '../../calendar/corporateActionsEngine';
import { EVENT_CATEGORY_META } from '../../calendar/eventEngine';
import { formatMoney } from '../../calendar/storage';
import type { FinancialEvent } from '../../calendar/types';
import type { Book } from '../../portfolio/model';
import { EmptyStateBox, formatShortDate, StatusPill } from './calendarUi';

const CORP_ACTION_CATS = new Set([
  'stock_split',
  'reverse_split',
  'bonus_issue',
  'rights_issue',
  'buyback',
  'merger',
  'demerger',
  'spinoff',
  'delisting',
  'symbol_change',
  'isin_change',
  'scheme_merger',
  'face_value_change',
]);

export function CalendarCorporateActionsTab({
  events,
  activeBook,
  onSelectEvent,
}: {
  events: FinancialEvent[];
  activeBook: Book | null;
  onSelectEvent: (ev: FinancialEvent) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const actions = useMemo(
    () =>
      events
        .filter((e) => CORP_ACTION_CATS.has(e.category))
        .sort((a, b) => b.eventDate.localeCompare(a.eventDate)),
    [events],
  );

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-2.5 text-xs text-[var(--ink-secondary)]">
        Historical stock splits are sourced from Yahoo Finance corporate action feeds. Bonus, rights, buyback, merger, and demerger records can also be added manually; real portfolio ledger updates always require explicit user confirmation and duplicate-action checks.
      </div>

      {actions.length === 0 ? (
        <EmptyStateBox title="No corporate actions found" detail="Adjust market scope or date range, or add a manual corporate action." />
      ) : (
        <div className="axiom-card divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl">
          {actions.map((ev) => {
            const isOpen = expandedId === ev.eventId;
            const preview = previewCorporateActionImpact({ event: ev, book: activeBook });
            return (
              <div key={ev.eventId}>
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : ev.eventId)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[var(--bg-hover)]"
                >
                  <div className="w-[84px] shrink-0 font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
                    {formatShortDate(ev.eventDate)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[var(--ink-primary)]">{ev.symbol || '—'}</span>
                      <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink-secondary)]">
                        {EVENT_CATEGORY_META[ev.category]?.label || ev.category}
                      </span>
                      {ev.ratio ? <span className="font-mono text-xs font-semibold text-[var(--ink-primary)]">{ev.ratio}</span> : null}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[var(--ink-muted)]">{ev.issuer || ev.title} · {ev.source}</div>
                  </div>
                  <StatusPill status={ev.status} />
                  {isOpen ? <ChevronUp className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" /> : <ChevronDown className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />}
                </button>

                {isOpen ? (
                  <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-xs">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <div className="text-[10px] text-[var(--ink-muted)]">Ex-Date</div>
                        <div className="font-mono font-semibold">{ev.exDate ? formatShortDate(ev.exDate) : '—'}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--ink-muted)]">Before Qty</div>
                        <div className="font-mono font-semibold">{preview.beforeQty}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--ink-muted)]">After Qty</div>
                        <div className="font-mono font-semibold">{preview.afterQty}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--ink-muted)]">Adj. Cost / Share</div>
                        <div className="font-mono font-semibold">{formatMoney(preview.afterAvgCost, ev.currency)}</div>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#d97706]/30 bg-[#d97706]/10 p-2 text-[11px] text-[#b45309] dark:text-[#fbbf24]">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{preview.warning}</span>
                    </div>
                    <div className="mt-2.5 flex justify-end">
                      <button
                        type="button"
                        onClick={() => onSelectEvent(ev)}
                        className="inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--accent-solid-bg)] px-2.5 text-[11px] font-semibold text-[var(--accent-solid-ink)]"
                      >
                        Open Details <ArrowUpRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CalendarEarningsTab({
  todayIso,
  events,
  onSelectEvent,
  onOpenTerminal,
}: {
  todayIso: string;
  events: FinancialEvent[];
  onSelectEvent: (ev: FinancialEvent) => void;
  onOpenTerminal: (symbol: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'upcoming' | 'week' | 'reported' | 'portfolio'>('all');
  const plus7 = new Date(Date.parse(`${todayIso}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10);

  const earningsRows = useMemo(() => {
    return events
      .filter((e) => e.category === 'earnings')
      .filter((e) => {
        if (filter === 'upcoming') return e.eventDate >= todayIso && e.status !== 'completed';
        if (filter === 'week') return e.eventDate >= todayIso && e.eventDate <= plus7;
        if (filter === 'reported') return e.status === 'completed';
        if (filter === 'portfolio') return e.portfolioRelevance === 'held' || e.portfolioRelevance === 'virtual';
        return true;
      })
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  }, [events, filter, todayIso, plus7]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-1">
          {(
            [
              ['all', 'All'],
              ['upcoming', 'Upcoming'],
              ['week', 'This Week'],
              ['reported', 'Reported'],
              ['portfolio', 'Portfolio'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                filter === id
                  ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-[var(--ink-muted)]">
          Surprise % = (Actual − Expected) / |Expected| × 100 · Analyst estimates shown only when supplied
        </span>
      </div>

      <div className="axiom-card overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="px-3 py-2.5">Company</th>
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Consensus EPS</th>
                <th className="px-3 py-2.5 text-right">Actual EPS</th>
                <th className="px-3 py-2.5 text-right">Surprise</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {earningsRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[var(--ink-muted)]">
                    No earnings records match this filter.
                  </td>
                </tr>
              ) : (
                earningsRows.map((ev) => {
                  const est = typeof ev.metadata?.consensusEps === 'number' ? ev.metadata.consensusEps : null;
                  const act = typeof ev.metadata?.epsActual === 'number' ? ev.metadata.epsActual : null;
                  const surp = typeof ev.metadata?.surprisePct === 'number' ? ev.metadata.surprisePct : null;
                  const diff = typeof ev.metadata?.surpriseDiff === 'number' ? ev.metadata.surpriseDiff : null;
                  return (
                    <tr key={ev.eventId} onClick={() => onSelectEvent(ev)} className="cursor-pointer hover:bg-[var(--bg-hover)]">
                      <td className="px-3 py-2">
                        <div className="font-mono font-bold text-[var(--ink-primary)]">{ev.symbol}</div>
                        <div className="max-w-[200px] truncate text-[10px] text-[var(--ink-muted)]">{ev.issuer}</div>
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums text-[var(--ink-secondary)]">{formatShortDate(ev.eventDate)}</td>
                      <td className="px-3 py-2"><StatusPill status={ev.status} /></td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                        {est !== null ? formatMoney(est, ev.currency) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-[var(--ink-primary)]">
                        {act !== null ? formatMoney(act, ev.currency) : 'Pending'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {surp !== null ? (
                          <span className={surp > 0 ? 'text-[var(--pos-ink)]' : surp < 0 ? 'text-[var(--neg-ink)]' : 'text-[var(--ink-muted)]'}>
                            {surp > 0 ? '+' : ''}{surp.toFixed(1)}%
                            {diff !== null ? ` (${diff > 0 ? '+' : ''}${diff.toFixed(2)})` : ''}
                          </span>
                        ) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {ev.symbol ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenTerminal(ev.symbol!);
                            }}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2 text-[10px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
                          >
                            Terminal <ArrowUpRight className="h-3 w-3" />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
