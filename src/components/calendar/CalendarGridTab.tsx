import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { addDaysIso, daysInMonth, EVENT_CATEGORY_META, expandLifecycleOccurrences } from '../../calendar/eventEngine';
import { formatMoney } from '../../calendar/storage';
import type { CalendarEventOccurrence, CalendarViewMode, FinancialEvent } from '../../calendar/types';
import { categoryDotColor, CategoryIcon, EmptyStateBox, formatShortDate, StatusPill } from './calendarUi';

interface CalendarGridTabProps {
  todayIso: string;
  viewMode: CalendarViewMode;
  onChangeViewMode: (mode: CalendarViewMode) => void;
  events: FinancialEvent[];
  onSelectEvent: (ev: FinancialEvent) => void;
  onOpenAddManual: (date: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function CalendarGridTab({
  todayIso,
  viewMode,
  onChangeViewMode,
  events,
  onSelectEvent,
  onOpenAddManual,
}: CalendarGridTabProps) {
  const [cursorDate, setCursorDate] = useState(todayIso);
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [searchQuery, setSearchQuery] = useState('');
  const [catGroup, setCatGroup] = useState<string>('all');

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      if (catGroup !== 'all') {
        const g = EVENT_CATEGORY_META[ev.category]?.group;
        if (g !== catGroup) return false;
      }
      if (!q) return true;
      return `${ev.title} ${ev.symbol || ''} ${ev.issuer || ''} ${ev.description} ${ev.source}`.toLowerCase().includes(q);
    });
  }, [events, searchQuery, catGroup]);

  const occurrences = useMemo(() => expandLifecycleOccurrences(filteredEvents), [filteredEvents]);

  const occByDate = useMemo(() => {
    const map = new Map<string, CalendarEventOccurrence[]>();
    for (const occ of occurrences) {
      const list = map.get(occ.date) || [];
      list.push(occ);
      map.set(occ.date, list);
    }
    return map;
  }, [occurrences]);

  const curYear = Number(cursorDate.slice(0, 4));
  const curMonth0 = Number(cursorDate.slice(5, 7)) - 1;

  const navigatePeriod = (dir: -1 | 1) => {
    if (viewMode === 'month' || viewMode === 'agenda') {
      const dt = new Date(Date.UTC(curYear, curMonth0 + dir, 1));
      setCursorDate(dt.toISOString().slice(0, 10));
    } else if (viewMode === 'week') {
      setCursorDate(addDaysIso(cursorDate, dir * 7));
    } else if (viewMode === 'day') {
      const next = addDaysIso(cursorDate, dir);
      setCursorDate(next);
      setSelectedDate(next);
    } else {
      const dt = new Date(Date.UTC(curYear + dir, curMonth0, 1));
      setCursorDate(dt.toISOString().slice(0, 10));
    }
  };

  // Month grid cells (6 rows x 7 cols max)
  const monthCells = useMemo(() => {
    const total = daysInMonth(curYear, curMonth0);
    const startDow = new Date(Date.UTC(curYear, curMonth0, 1)).getUTCDay();
    const cells: Array<{ date: string; inMonth: boolean; dayNum: number }> = [];
    for (let i = 0; i < startDow; i++) {
      const d = addDaysIso(`${curYear}-${String(curMonth0 + 1).padStart(2, '0')}-01`, i - startDow);
      cells.push({ date: d, inMonth: false, dayNum: Number(d.slice(8, 10)) });
    }
    for (let d = 1; d <= total; d++) {
      const iso = `${curYear}-${String(curMonth0 + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ date: iso, inMonth: true, dayNum: d });
    }
    while (cells.length % 7 !== 0) {
      const last = cells[cells.length - 1].date;
      const next = addDaysIso(last, 1);
      cells.push({ date: next, inMonth: false, dayNum: Number(next.slice(8, 10)) });
    }
    return cells;
  }, [curYear, curMonth0]);

  // Week view dates
  const weekDates = useMemo(() => {
    const dt = new Date(Date.parse(`${cursorDate}T00:00:00Z`));
    const start = addDaysIso(cursorDate, -dt.getUTCDay());
    return Array.from({ length: 7 }, (_, i) => addDaysIso(start, i));
  }, [cursorDate]);

  const monthPrefix = `${curYear}-${String(curMonth0 + 1).padStart(2, '0')}`;
  const agendaItems = useMemo(
    () => occurrences.filter((o) => o.date.startsWith(monthPrefix) || viewMode === 'agenda').slice(0, 120),
    [occurrences, monthPrefix, viewMode],
  );

  const selectedDayOccurrences = occByDate.get(selectedDate) || [];

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="axiom-card flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => navigatePeriod(-1)}
            aria-label="Previous period"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setCursorDate(todayIso);
              setSelectedDate(todayIso);
            }}
            className="h-8 rounded-lg border border-[var(--border-hairline)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => navigatePeriod(1)}
            aria-label="Next period"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <select
            aria-label="Select month"
            value={curMonth0}
            onChange={(e) => {
              const nm = Number(e.target.value);
              setCursorDate(`${curYear}-${String(nm + 1).padStart(2, '0')}-01`);
            }}
            className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-2.5 pr-7 text-xs font-semibold text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
          >
            {MONTHS.map((m, i) => (
              <option key={m} value={i}>{m}</option>
            ))}
          </select>

          <select
            aria-label="Select year"
            value={curYear}
            onChange={(e) => {
              setCursorDate(`${e.target.value}-${String(curMonth0 + 1).padStart(2, '0')}-01`);
            }}
            className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-2.5 pr-7 font-mono text-xs font-semibold text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
          >
            {[curYear - 3, curYear - 2, curYear - 1, curYear, curYear + 1, curYear + 2].map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Jump to date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) {
                setSelectedDate(e.target.value);
                setCursorDate(e.target.value);
              }
            }}
            className="hidden h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-[11px] text-[var(--ink-secondary)] sm:block"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events..."
              className="h-8 w-36 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-8 pr-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)] sm:w-44"
            />
          </div>

          <select
            aria-label="Filter category group"
            value={catGroup}
            onChange={(e) => setCatGroup(e.target.value)}
            className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-2.5 pr-7 text-xs font-medium text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
          >
            <option value="all">All Categories</option>
            <option value="income">Income & Dividends</option>
            <option value="earnings">Earnings</option>
            <option value="corporate">Corporate Actions</option>
            <option value="economic">Economic Events</option>
            <option value="recurring">Recurring / SIPs</option>
            <option value="crypto">Crypto Events</option>
            <option value="personal">Personal Reminders</option>
          </select>

          <div className="flex h-8 items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
            {(['month', 'week', 'day', 'agenda', 'year'] as CalendarViewMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeViewMode(m)}
                className={`flex h-7 items-center rounded-lg px-2 text-[11px] font-semibold capitalize leading-none transition-colors ${
                  viewMode === m
                    ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Grid + Contextual Day Panel */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="axiom-card min-w-0 overflow-hidden rounded-2xl xl:col-span-9">
          {viewMode === 'month' ? (
            <div>
              <div className="grid grid-cols-7 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                {WEEKDAYS.map((w) => (
                  <div key={w} className="py-2 text-center font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    {w}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 divide-x divide-y divide-[var(--border-hairline)]">
                {monthCells.map((cell) => {
                  const list = occByDate.get(cell.date) || [];
                  const isToday = cell.date === todayIso;
                  const isSelected = cell.date === selectedDate;
                  const overflow = Math.max(0, list.length - 3);
                  return (
                    <div
                      key={cell.date}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedDate(cell.date)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedDate(cell.date);
                        }
                      }}
                      className={`min-h-[78px] cursor-pointer p-1.5 text-left transition-colors sm:min-h-[104px] ${
                        !cell.inMonth ? 'bg-[var(--bg-surface)] opacity-55' : 'bg-[var(--bg-panel)]'
                      } ${isSelected ? 'ring-1 ring-inset ring-[var(--ink-primary)]' : 'hover:bg-[var(--bg-hover)]'}`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-md px-1 font-mono text-[11px] font-semibold tabular-nums ${
                            isToday
                              ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                              : 'text-[var(--ink-primary)]'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                        {list.length > 0 ? (
                          <span className="font-mono text-[9px] text-[var(--ink-muted)] sm:hidden">{list.length}</span>
                        ) : null}
                      </div>

                      <div className="mt-1 space-y-0.5">
                        {/* Mobile compact semantic dot row */}
                        {list.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5 sm:hidden">
                            {list.slice(0, 4).map((occ) => (
                              <span
                                key={occ.occurrenceId}
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: categoryDotColor(occ.event.category) }}
                              />
                            ))}
                            {list.length > 4 ? (
                              <span className="font-mono text-[8px] font-bold text-[var(--ink-muted)]">+{list.length - 4}</span>
                            ) : null}
                          </div>
                        ) : null}

                        {/* Desktop event chips */}
                        <div className="hidden space-y-0.5 sm:block">
                          {list.slice(0, 3).map((occ) => (
                            <button
                              key={occ.occurrenceId}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDate(cell.date);
                                onSelectEvent(occ.event);
                              }}
                              className="flex w-full items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1 py-0.5 text-left text-[10px] hover:border-[var(--border-strong)]"
                            >
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: categoryDotColor(occ.event.category) }}
                              />
                              <span className="truncate font-medium text-[var(--ink-primary)]">
                                {occ.event.symbol
                                  ? `${occ.event.symbol}${occ.stage !== 'event' ? ` · ${occ.stageLabel.split('-')[0]}` : ''}`
                                  : occ.event.title}
                              </span>
                            </button>
                          ))}
                          {overflow > 0 ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDate(cell.date);
                              }}
                              className="px-1 font-mono text-[9px] font-semibold whitespace-nowrap text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                            >
                              +{overflow} more
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : viewMode === 'week' ? (
            <div className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] sm:grid-cols-7 sm:divide-x sm:divide-y-0">
              {weekDates.map((d) => {
                const list = occByDate.get(d) || [];
                const isToday = d === todayIso;
                return (
                  <div key={d} className={`min-h-[160px] p-2.5 sm:min-h-[340px] ${d === selectedDate ? 'bg-[var(--bg-surface)]' : ''}`}>
                    <button type="button" onClick={() => setSelectedDate(d)} className="mb-2 flex w-full items-center justify-between text-left">
                      <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)]">
                        {WEEKDAYS[new Date(Date.parse(`${d}T00:00:00Z`)).getUTCDay()]}
                      </span>
                      <span className={`rounded px-1.5 py-0.5 font-mono text-xs font-bold ${isToday ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]' : 'text-[var(--ink-primary)]'}`}>
                        {Number(d.slice(8, 10))}
                      </span>
                    </button>
                    <div className="space-y-1.5">
                      {list.length === 0 ? (
                        <p className="text-[10px] text-[var(--ink-muted)]">No events</p>
                      ) : (
                        list.map((occ) => (
                          <button
                            key={occ.occurrenceId}
                            type="button"
                            onClick={() => onSelectEvent(occ.event)}
                            className="flex w-full flex-col gap-0.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-1.5 text-left hover:border-[var(--border-strong)]"
                          >
                            <div className="flex items-center gap-1">
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: categoryDotColor(occ.event.category) }} />
                              <span className="truncate font-mono text-[10px] font-bold text-[var(--ink-primary)]">{occ.event.symbol || EVENT_CATEGORY_META[occ.event.category]?.short}</span>
                            </div>
                            <span className="line-clamp-2 text-[10px] text-[var(--ink-secondary)]">{occ.event.title}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : viewMode === 'day' ? (
            <div className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--ink-primary)]">{formatShortDate(cursorDate)}</h3>
                <button
                  type="button"
                  onClick={() => onOpenAddManual(cursorDate)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--accent-solid-bg)] px-3 text-xs font-semibold text-[var(--accent-solid-ink)]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Event
                </button>
              </div>
              {(occByDate.get(cursorDate) || []).length === 0 ? (
                <EmptyStateBox title="Nothing scheduled for this day" detail="Add a personal reminder or select another date." />
              ) : (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {(occByDate.get(cursorDate) || []).map((occ) => (
                    <button
                      key={occ.occurrenceId}
                      type="button"
                      onClick={() => onSelectEvent(occ.event)}
                      className="flex w-full items-center gap-3 py-3 text-left hover:bg-[var(--bg-hover)]"
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: categoryDotColor(occ.event.category) }} />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[var(--ink-primary)]">{occ.event.title}</div>
                        <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">{occ.stageLabel} · {occ.event.source}</div>
                      </div>
                      <StatusPill status={occ.event.status} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : viewMode === 'year' ? (
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4">
              {MONTHS.map((mName, mIdx) => {
                const pref = `${curYear}-${String(mIdx + 1).padStart(2, '0')}`;
                const mCount = occurrences.filter((o) => o.date.startsWith(pref)).length;
                const divCount = occurrences.filter((o) => o.date.startsWith(pref) && o.event.category === 'dividend').length;
                const earnCount = occurrences.filter((o) => o.date.startsWith(pref) && o.event.category === 'earnings').length;
                return (
                  <button
                    key={mName}
                    type="button"
                    onClick={() => {
                      setCursorDate(`${pref}-01`);
                      onChangeViewMode('month');
                    }}
                    className={`rounded-xl border p-3 text-left transition-colors hover:border-[var(--ink-primary)] ${
                      pref === todayIso.slice(0, 7)
                        ? 'border-[var(--ink-primary)] bg-[var(--bg-surface)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-panel)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--ink-primary)]">{mName}</span>
                      <span className="font-mono text-xs font-bold tabular-nums text-[var(--ink-primary)]">{mCount}</span>
                    </div>
                    <div className="mt-2 flex items-center gap-2 font-mono text-[10px] text-[var(--ink-muted)]">
                      <span>{divCount} div</span>
                      <span>·</span>
                      <span>{earnCount} earn</span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)] p-3">
              {agendaItems.length === 0 ? (
                <EmptyStateBox title="No matching events" detail="Adjust filters or search query to inspect events." />
              ) : (
                agendaItems.map((occ) => (
                  <button
                    key={occ.occurrenceId}
                    type="button"
                    onClick={() => onSelectEvent(occ.event)}
                    className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-[var(--bg-hover)] sm:px-2 sm:rounded-lg"
                  >
                    <span className="w-[82px] shrink-0 font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
                      {formatShortDate(occ.date)}
                    </span>
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: categoryDotColor(occ.event.category) }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <CategoryIcon category={occ.event.category} className="h-3 w-3 shrink-0 text-[var(--ink-muted)]" />
                        <span className="truncate text-xs font-semibold text-[var(--ink-primary)]">{occ.event.title}</span>
                      </div>
                      <div className="text-[10px] text-[var(--ink-muted)]">{occ.stageLabel} · {occ.event.source}</div>
                    </div>
                    <StatusPill status={occ.event.status} />
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Contextual Selected Date Panel */}
        <aside className="axiom-card flex min-w-0 flex-col rounded-2xl p-4 xl:col-span-3">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Selected Date</div>
              <div className="font-mono text-sm font-bold text-[var(--ink-primary)]">{formatShortDate(selectedDate)}</div>
            </div>
            <button
              type="button"
              onClick={() => onOpenAddManual(selectedDate)}
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--accent-solid-bg)] px-2 text-[11px] font-semibold text-[var(--accent-solid-ink)]"
            >
              <Plus className="h-3 w-3" /> Add
            </button>
          </div>

          <div className="mt-3 flex-1 space-y-2 overflow-y-auto">
            {selectedDayOccurrences.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--ink-muted)]">
                No events on {formatShortDate(selectedDate)}.
              </p>
            ) : (
              selectedDayOccurrences.map((occ) => (
                <button
                  key={occ.occurrenceId}
                  type="button"
                  onClick={() => onSelectEvent(occ.event)}
                  className="axiom-subcard flex w-full flex-col gap-1 rounded-xl p-2.5 text-left transition-colors hover:border-[var(--ink-primary)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[var(--ink-secondary)]">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: categoryDotColor(occ.event.category) }} />
                      {occ.stageLabel}
                    </span>
                    <StatusPill status={occ.event.status} />
                  </div>
                  <div className="text-xs font-semibold text-[var(--ink-primary)]">{occ.event.title}</div>
                  {occ.event.amountPerUnit !== undefined || occ.event.totalAmount !== undefined ? (
                    <div className="font-mono text-[11px] font-bold tabular-nums text-[var(--pos-ink)]">
                      {formatMoney(occ.event.amountPerUnit ?? occ.event.totalAmount, occ.event.currency)}
                    </div>
                  ) : null}
                  <div className="text-[10px] text-[var(--ink-muted)]">{occ.event.source}</div>
                </button>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
