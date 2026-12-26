import { ArrowRight, CalendarDays, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { addDaysIso, daysInMonth, EVENT_CATEGORY_META } from '../../calendar/eventEngine';
import type { MonthlyFundingProjection, RecurringOccurrence } from '../../calendar/fundingEngine';
import type { IncomeSummaryMetrics } from '../../calendar/incomeEngine';
import { formatMoney } from '../../calendar/storage';
import type { CalendarSubTab, FinancialEvent } from '../../calendar/types';
import { categoryDotColor, CategoryIcon, EmptyStateBox, formatShortDate, MetricTile, StatusPill } from './calendarUi';

interface CalendarOverviewTabProps {
  todayIso: string;
  currency: string;
  events: FinancialEvent[];
  incomeSummary: IncomeSummaryMetrics;
  funding: MonthlyFundingProjection;
  upcomingOccurrences: RecurringOccurrence[];
  confirmedIncomeThisMonth: number;
  estimatedNext12m: number;
  onSelectEvent: (ev: FinancialEvent) => void;
  onNavigateTab: (tab: CalendarSubTab) => void;
  onOpenAddManual: (date?: string) => void;
}

export function CalendarOverviewTab({
  todayIso,
  currency,
  events,
  incomeSummary,
  funding,
  upcomingOccurrences,
  confirmedIncomeThisMonth,
  estimatedNext12m,
  onSelectEvent,
  onNavigateTab,
  onOpenAddManual,
}: CalendarOverviewTabProps) {
  const [groupFilter, setGroupFilter] = useState<'today' | 'tomorrow' | '7d' | 'month' | '30d'>('30d');

  const tomorrowIso = addDaysIso(todayIso, 1);
  const plus7Iso = addDaysIso(todayIso, 7);
  const plus30Iso = addDaysIso(todayIso, 30);
  const monthPrefix = todayIso.slice(0, 7);

  const groupedEvents = useMemo(() => {
    const filtered = events
      .filter((e) => {
        if (groupFilter === 'today') return e.eventDate === todayIso;
        if (groupFilter === 'tomorrow') return e.eventDate === tomorrowIso;
        if (groupFilter === '7d') return e.eventDate >= todayIso && e.eventDate <= plus7Iso;
        if (groupFilter === 'month') return e.eventDate.startsWith(monthPrefix);
        return e.eventDate >= todayIso && e.eventDate <= plus30Iso;
      })
      .sort((a, b) => {
        // Prioritize portfolio-relevant events on the same date
        const dateCmp = a.eventDate.localeCompare(b.eventDate);
        if (dateCmp !== 0) return dateCmp;
        const rank = (r: FinancialEvent['portfolioRelevance']) =>
          r === 'held' ? 0 : r === 'virtual' ? 1 : r === 'watchlist' ? 2 : r === 'personal' ? 3 : 4;
        return rank(a.portfolioRelevance) - rank(b.portfolioRelevance);
      });
    return filtered;
  }, [events, groupFilter, todayIso, tomorrowIso, plus7Iso, plus30Iso, monthPrefix]);

  const upcomingPortfolioCount = useMemo(
    () =>
      events.filter(
        (e) =>
          e.eventDate >= todayIso &&
          e.eventDate <= plus30Iso &&
          (e.portfolioRelevance === 'held' || e.portfolioRelevance === 'virtual' || e.portfolioRelevance === 'watchlist'),
      ).length,
    [events, todayIso, plus30Iso],
  );

  const nextInstallment = upcomingOccurrences.find((o) => !o.skipped && o.date >= todayIso);

  // Compact mini calendar for current month
  const miniCal = useMemo(() => {
    const y = Number(todayIso.slice(0, 4));
    const m = Number(todayIso.slice(5, 7)) - 1;
    const total = daysInMonth(y, m);
    const firstDow = new Date(Date.UTC(y, m, 1)).getUTCDay();
    const cells: Array<{ day: number | null; date: string; count: number; hasIncome: boolean }> = [];
    for (let i = 0; i < firstDow; i++) cells.push({ day: null, date: '', count: 0, hasIncome: false });
    const countMap = new Map<string, { count: number; hasIncome: boolean }>();
    for (const ev of events) {
      if (!ev.eventDate.startsWith(monthPrefix)) continue;
      const cur = countMap.get(ev.eventDate) || { count: 0, hasIncome: false };
      cur.count++;
      if (ev.category === 'dividend' || ev.category === 'mf_idcw' || ev.category === 'interest_payment' || ev.category === 'bond_coupon') {
        cur.hasIncome = true;
      }
      countMap.set(ev.eventDate, cur);
    }
    for (let d = 1; d <= total; d++) {
      const iso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
      const info = countMap.get(iso) || { count: 0, hasIncome: false };
      cells.push({ day: d, date: iso, count: info.count, hasIncome: info.hasIncome });
    }
    return cells;
  }, [todayIso, monthPrefix, events]);

  // Last 6 months bar chart (solid received vs outlined confirmed upcoming)
  const monthlyBars = useMemo(() => {
    const map = new Map<string, { received: number; confirmed: number }>();
    const y = Number(todayIso.slice(0, 4));
    const m = Number(todayIso.slice(5, 7)) - 1;
    for (let i = -4; i <= 1; i++) {
      const dt = new Date(Date.UTC(y, m + i, 1));
      map.set(dt.toISOString().slice(0, 7), { received: 0, confirmed: 0 });
    }
    for (const bm of incomeSummary.byMonth) {
      const entry = map.get(bm.month);
      if (entry) entry.received = bm.gross;
    }
    const thisEntry = map.get(monthPrefix);
    if (thisEntry) thisEntry.confirmed = confirmedIncomeThisMonth;
    const rows = Array.from(map.entries()).map(([month, v]) => ({ month, ...v }));
    const maxVal = Math.max(1, ...rows.map((r) => r.received + r.confirmed));
    return { rows, maxVal };
  }, [todayIso, monthPrefix, incomeSummary.byMonth, confirmedIncomeThisMonth]);

  const recentReceipts = useMemo(
    () =>
      incomeSummary.byMonth
        .flatMap((m) => m.records)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 5),
    [incomeSummary.byMonth],
  );

  return (
    <div className="space-y-4">
      {/* 6 Primary Summary Metrics — strictly separating Received, Confirmed, Estimated, Scheduled, Cash */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <MetricTile
          label="Received This Month"
          value={formatMoney(incomeSummary.thisMonthGross, currency)}
          sub={incomeSummary.momGrowthPct !== null ? `${incomeSummary.momGrowthPct >= 0 ? '+' : ''}${incomeSummary.momGrowthPct}% vs last mo` : 'Recorded ledger receipts'}
          tone="positive"
          badge="Actual"
        />
        <MetricTile
          label="Confirmed Expected"
          value={formatMoney(confirmedIncomeThisMonth, currency)}
          sub="Announced & pending payout"
          badge="Declared"
        />
        <MetricTile
          label="Est. Next 12M Income"
          value={formatMoney(estimatedNext12m, currency)}
          sub="Historical run-rate (not guaranteed)"
          badge="Estimate"
        />
        <MetricTile
          label="Upcoming Commitments"
          value={formatMoney(funding.requiredCashFunding + funding.externalFundedInvestments, currency)}
          sub={funding.shortfall > 0 ? `Shortfall: ${formatMoney(funding.shortfall, currency)}` : 'Fully covered this month'}
          tone={funding.shortfall > 0 ? 'negative' : 'neutral'}
          badge="Scheduled"
        />
        <MetricTile
          label="Portfolio Events (30D)"
          value={String(upcomingPortfolioCount)}
          sub={`${events.filter((e) => e.eventDate === todayIso).length} event(s) today`}
          badge="30D"
        />
        <MetricTile
          label="Next Scheduled Invest."
          value={nextInstallment ? formatMoney(nextInstallment.amount, nextInstallment.currency) : 'None'}
          sub={nextInstallment ? `${formatShortDate(nextInstallment.date)} · ${nextInstallment.displayName}` : 'Add a SIP or DCA schedule'}
          badge="SIP"
        />
      </div>

      {/* Main 3-column compact dashboard grid */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Upcoming Events Feed */}
        <section className="axiom-card flex min-w-0 flex-col rounded-2xl p-4 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div>
              <h2 className="text-sm font-bold text-[var(--ink-primary)]">Upcoming Events</h2>
              <p className="text-[11px] text-[var(--ink-muted)]">Material portfolio holdings prioritized first</p>
            </div>
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
              {(
                [
                  ['today', 'Today'],
                  ['tomorrow', 'Tomorrow'],
                  ['7d', '7D'],
                  ['month', 'Month'],
                  ['30d', '30D'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setGroupFilter(id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    groupFilter === id
                      ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {groupedEvents.length === 0 ? (
            <EmptyStateBox
              title="No events in this window"
              detail="Try expanding to 30 days, switching market scope, or adding a personal reminder."
              action={
                <button
                  type="button"
                  onClick={() => onOpenAddManual(todayIso)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent-solid-bg)] px-3 text-xs font-semibold text-[var(--accent-solid-ink)]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Reminder
                </button>
              }
            />
          ) : (
            <div className="divide-y divide-[var(--border-hairline)]">
              {groupedEvents.slice(0, 12).map((ev) => (
                <button
                  key={ev.eventId}
                  type="button"
                  onClick={() => onSelectEvent(ev)}
                  className="flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)] sm:px-2 sm:rounded-lg"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: categoryDotColor(ev.category) }}
                  />
                  <div className="w-[74px] shrink-0 font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
                    {formatShortDate(ev.eventDate).replace(` ${todayIso.slice(0, 4)}`, '')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {ev.symbol ? (
                        <span className="shrink-0 font-mono text-[11px] font-bold text-[var(--ink-primary)]">
                          {ev.symbol}
                        </span>
                      ) : null}
                      <span className="truncate text-xs font-medium text-[var(--ink-primary)]">{ev.title}</span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--ink-muted)]">
                      <span className="inline-flex items-center gap-0.5">
                        <CategoryIcon category={ev.category} className="h-2.5 w-2.5" />
                        {EVENT_CATEGORY_META[ev.category]?.label}
                      </span>
                      <span>·</span>
                      <span>{ev.source}</span>
                      {ev.portfolioRelevance === 'held' || ev.portfolioRelevance === 'virtual' ? (
                        <span className="rounded bg-[var(--bg-surface-2)] px-1 font-semibold uppercase text-[var(--ink-primary)]">
                          {ev.portfolioRelevance}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {ev.amountPerUnit !== undefined || ev.totalAmount !== undefined ? (
                      <span className="font-mono text-xs font-semibold tabular-nums text-[var(--ink-primary)]">
                        {formatMoney(ev.amountPerUnit ?? ev.totalAmount, ev.currency)}
                      </span>
                    ) : null}
                    <StatusPill status={ev.status} />
                  </div>
                </button>
              ))}
            </div>
          )}

          <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5">
            <span className="text-[11px] text-[var(--ink-muted)]">
              Showing {Math.min(12, groupedEvents.length)} of {groupedEvents.length} events
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('calendar')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink-primary)] hover:opacity-75"
            >
              Open Full Calendar <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>

        {/* Right Stack: Mini Calendar + Income Chart + Commitments */}
        <div className="space-y-4 xl:col-span-5">
          {/* Compact Monthly Calendar */}
          <section className="axiom-card rounded-2xl p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                <CalendarDays className="h-3.5 w-3.5" />
                {new Date(Date.parse(`${monthPrefix}-01T00:00:00Z`)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('calendar')}
                className="text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                Expand
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center font-mono text-[10px] text-[var(--ink-muted)]">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                <div key={i} className="py-0.5">{d}</div>
              ))}
              {miniCal.map((c, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={!c.day}
                  onClick={() => onNavigateTab('calendar')}
                  className={`relative flex h-7 flex-col items-center justify-center rounded-md font-mono text-[11px] tabular-nums transition-colors ${
                    !c.day
                      ? 'cursor-default'
                      : c.date === todayIso
                        ? 'bg-[var(--accent-solid-bg)] font-bold text-[var(--accent-solid-ink)]'
                        : c.count > 0
                          ? 'bg-[var(--bg-surface)] font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
                          : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {c.day || ''}
                  {c.count > 0 && c.date !== todayIso ? (
                    <span
                      className="absolute bottom-0.5 h-1 w-1 rounded-full"
                      style={{ backgroundColor: c.hasIncome ? 'var(--pos-color)' : 'var(--ink-muted)' }}
                    />
                  ) : null}
                </button>
              ))}
            </div>
          </section>

          {/* Monthly Income Bar Chart (Received vs Confirmed) */}
          <section className="axiom-card rounded-2xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-[var(--ink-primary)]">Monthly Income Timeline</h3>
                <p className="text-[10px] text-[var(--ink-muted)]">Solid: Received · Outlined: Confirmed upcoming</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('income')}
                className="text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                Analytics
              </button>
            </div>
            <div className="flex h-28 items-end gap-2">
              {monthlyBars.rows.map((r) => {
                const recPct = (r.received / monthlyBars.maxVal) * 100;
                const confPct = (r.confirmed / monthlyBars.maxVal) * 100;
                return (
                  <div key={r.month} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex h-20 w-full flex-col justify-end gap-0.5">
                      {r.confirmed > 0 ? (
                        <div
                          title={`Confirmed: ${formatMoney(r.confirmed, currency)}`}
                          style={{ height: `${Math.max(8, confPct)}%` }}
                          className="w-full rounded-t border border-dashed border-[var(--pos-color)] bg-[var(--pos-bg)]"
                        />
                      ) : null}
                      {r.received > 0 ? (
                        <div
                          title={`Received: ${formatMoney(r.received, currency)}`}
                          style={{ height: `${Math.max(8, recPct)}%`, backgroundColor: 'var(--pos-color)' }}
                          className="w-full rounded-t"
                        />
                      ) : null}
                      {r.received === 0 && r.confirmed === 0 ? (
                        <div className="h-[2px] w-full bg-[var(--border-hairline)]" />
                      ) : null}
                    </div>
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">{r.month.slice(5)}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Recent Income Receipts & Cash Commitments */}
          <section className="axiom-card rounded-2xl p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold text-[var(--ink-primary)]">Recent Income Receipts</h3>
              <span className="font-mono text-[10px] text-[var(--ink-muted)]">Available Cash: {formatMoney(funding.openingCash, currency)}</span>
            </div>
            {recentReceipts.length === 0 ? (
              <p className="py-3 text-[11px] text-[var(--ink-muted)]">
                No recorded dividend or interest receipts yet. Record transactions in Portfolio or select a demo virtual portfolio.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {recentReceipts.map((r) => (
                  <div key={r.id} className="flex items-center justify-between py-1.5 text-[11px]">
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-[var(--ink-primary)]">{r.symbol}</span>
                      <span className="ml-2 text-[var(--ink-muted)]">{formatShortDate(r.date)}</span>
                    </div>
                    <span className="font-mono font-semibold tabular-nums text-[var(--pos-ink)]">
                      +{formatMoney(r.netBase, r.baseCurrency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
