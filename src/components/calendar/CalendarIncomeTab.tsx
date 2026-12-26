import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { calculateDividendEntitlement, calculateYieldMetrics } from '../../calendar/dividendEngine';
import { generateIncomeCsv, triggerTextDownload } from '../../calendar/exportEngine';
import { getPeriodStartDate, summarizeIncome } from '../../calendar/incomeEngine';
import { formatMoney } from '../../calendar/storage';
import type { DividendMeta, FinancialEvent, IncomePeriodRange, IncomeRecord } from '../../calendar/types';
import type { Book } from '../../portfolio/model';
import { EmptyStateBox, formatShortDate, MetricTile, StatusPill } from './calendarUi';

interface CalendarIncomeTabProps {
  todayIso: string;
  currency: string;
  records: IncomeRecord[];
  dividendEvents: FinancialEvent[];
  dividendMetaMap: Record<string, DividendMeta>;
  activeBook: Book | null;
  confirmedUpcoming: number;
  estimatedAnnual: number;
  onSelectEvent: (ev: FinancialEvent) => void;
}

const RANGES: IncomePeriodRange[] = ['1M', '3M', '6M', 'YTD', 'FYTD', '1Y', '3Y', '5Y', 'MAX'];

export function CalendarIncomeTab({
  todayIso,
  currency,
  records,
  dividendEvents,
  dividendMetaMap,
  activeBook,
  confirmedUpcoming,
  estimatedAnnual,
  onSelectEvent,
}: CalendarIncomeTabProps) {
  const [section, setSection] = useState<'analytics' | 'dividends' | 'yields'>('analytics');
  const [range, setRange] = useState<IncomePeriodRange>('1Y');
  const [breakdownBy, setBreakdownBy] = useState<'month' | 'quarter' | 'cy' | 'fy' | 'sector' | 'asset' | 'account' | 'currency' | 'type'>('month');
  const [divFilter, setDivFilter] = useState<'all' | 'upcoming' | 'recent' | 'ex_week' | 'overdue' | 'received' | 'portfolio'>('all');

  const filteredRecords = useMemo(() => {
    const start = getPeriodStartDate(range, todayIso);
    return records.filter((r) => r.date >= start && r.date <= todayIso);
  }, [records, range, todayIso]);

  const summary = useMemo(() => summarizeIncome(filteredRecords, todayIso), [filteredRecords, todayIso]);

  const breakdownRows = useMemo(() => {
    if (breakdownBy === 'month') return summary.byMonth.map((m) => ({ key: m.month, gross: m.gross, net: m.net, extra: m.withholding > 0 ? `WHT ${formatMoney(m.withholding, currency)}` : undefined }));
    if (breakdownBy === 'quarter') return summary.byQuarter;
    if (breakdownBy === 'cy') return summary.byCalendarYear;
    if (breakdownBy === 'fy') return summary.byIndianFy;
    if (breakdownBy === 'sector') return summary.bySector;
    if (breakdownBy === 'asset') return summary.byAssetClass;
    if (breakdownBy === 'account') return summary.byAccount;
    if (breakdownBy === 'currency') return summary.byCurrency;
    return summary.byType;
  }, [summary, breakdownBy, currency]);

  const maxBreakdown = Math.max(1, ...breakdownRows.map((r) => r.gross));

  const dividendRows = useMemo(() => {
    const plus7 = new Date(Date.parse(`${todayIso}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10);
    const minus30 = new Date(Date.parse(`${todayIso}T00:00:00Z`) - 30 * 86400000).toISOString().slice(0, 10);
    return dividendEvents
      .map((ev) => ({
        ev,
        ent: calculateDividendEntitlement({ event: ev, book: activeBook, todayIso }),
      }))
      .filter(({ ev, ent }) => {
        if (divFilter === 'upcoming') return (ev.exDate || ev.eventDate) >= todayIso;
        if (divFilter === 'recent') return (ev.exDate || ev.eventDate) >= minus30 && (ev.exDate || ev.eventDate) <= todayIso;
        if (divFilter === 'ex_week') return (ev.exDate || ev.eventDate) >= todayIso && (ev.exDate || ev.eventDate) <= plus7;
        if (divFilter === 'overdue') return ent.status === 'overdue';
        if (divFilter === 'received') return ent.status === 'received';
        if (divFilter === 'portfolio') return ent.eligibleQty > 0;
        return true;
      })
      .sort((a, b) => (b.ev.exDate || b.ev.eventDate).localeCompare(a.ev.exDate || a.ev.eventDate));
  }, [dividendEvents, activeBook, todayIso, divFilter]);

  const yieldRows = useMemo(() => {
    return Object.values(dividendMetaMap)
      .map((meta) => {
        const trailingReg = meta.trailingAnnualDividendRate ?? 0;
        return calculateYieldMetrics({
          symbol: meta.symbol,
          currency: meta.currency,
          spotPrice: meta.spotPrice,
          avgCostPerShare: null, // Computed strictly when lot cost basis is matched
          trailingRegularAnnualDps: trailingReg,
          forwardAnnualDps: meta.indicatedDividendRate,
        });
      })
      .sort((a, b) => (b.trailingYieldPct ?? -1) - (a.trailingYieldPct ?? -1));
  }, [dividendMetaMap]);

  return (
    <div className="space-y-4">
      {/* Sub-view Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-1">
          {(
            [
              ['analytics', 'Income Analytics'],
              ['dividends', 'Dividend Calendar'],
              ['yields', 'Yield & Yield on Cost'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                section === id
                  ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => triggerTextDownload(`axiom-income-${range.toLowerCase()}.csv`, generateIncomeCsv(filteredRecords, false), 'text/csv')}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
        >
          <Download className="h-3.5 w-3.5" /> Export CSV
        </button>
      </div>

      {section === 'analytics' ? (
        <>
          {/* Period Range */}
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-1 w-fit">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                  range === r
                    ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          {/* Primary KPI Row */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-6">
            <MetricTile label="Total Gross Income" value={formatMoney(summary.totalGross, currency)} sub={`Period: ${range}`} tone="positive" badge="Actual" />
            <MetricTile label="Total Net Received" value={formatMoney(summary.totalNet, currency)} sub={`Withholding: ${formatMoney(summary.totalWithholding, currency)}`} badge="Net" />
            <MetricTile label="This Financial Year" value={formatMoney(summary.thisFyGross, currency)} sub="Apr – Mar basis" badge="FYTD" />
            <MetricTile label="Trailing 12M" value={formatMoney(summary.ttmGross, currency)} sub={`Avg ${formatMoney(summary.avgMonthlyTtm, currency)}/mo`} badge="TTM" />
            <MetricTile label="Confirmed Upcoming" value={formatMoney(confirmedUpcoming, currency)} sub="Excluded from received" badge="Declared" />
            <MetricTile label="Est. Annual Run-Rate" value={formatMoney(estimatedAnnual, currency)} sub="Not guaranteed" badge="Est." />
          </div>

          {summary.missingFxCount > 0 ? (
            <p className="rounded-xl border border-[#d97706]/35 bg-[#d97706]/10 px-3 py-2 text-xs text-[#b45309] dark:text-[#fbbf24]">
              {summary.missingFxCount} foreign-currency income record(s) excluded from base-currency totals due to missing historical FX rates.
            </p>
          ) : null}

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Bar Breakdown Chart */}
            <section className="axiom-card rounded-2xl p-4 xl:col-span-8">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[var(--ink-primary)]">Income History Breakdown</h3>
                  <p className="text-[11px] text-[var(--ink-muted)]">Strictly excludes deposits, withdrawals, redemptions, and principal repayments</p>
                </div>
                <select
                  value={breakdownBy}
                  onChange={(e) => setBreakdownBy(e.target.value as typeof breakdownBy)}
                  className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--ink-primary)]"
                >
                  <option value="month">By Month</option>
                  <option value="quarter">By Quarter</option>
                  <option value="cy">By Calendar Year</option>
                  <option value="fy">By Indian Financial Year</option>
                  <option value="sector">By Sector</option>
                  <option value="asset">By Asset Class</option>
                  <option value="account">By Account</option>
                  <option value="currency">By Currency</option>
                  <option value="type">By Income Type</option>
                </select>
              </div>

              {breakdownRows.length === 0 ? (
                <EmptyStateBox title="No recorded income in selected period" detail="Record dividend or interest transactions inside Portfolio or select a virtual demo portfolio." />
              ) : (
                <div className="space-y-2.5">
                  {breakdownRows.map((row) => (
                    <div key={row.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="truncate font-mono font-medium text-[var(--ink-primary)]">{row.key}</span>
                        <div className="flex items-center gap-3 font-mono tabular-nums">
                          <span className="text-[var(--ink-muted)]">Net {formatMoney(row.net, currency)}</span>
                          <span className="font-bold text-[var(--ink-primary)]">{formatMoney(row.gross, currency)}</span>
                        </div>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-2)]">
                        <div
                          style={{ width: `${Math.max(2, (row.gross / maxBreakdown) * 100)}%`, backgroundColor: 'var(--pos-color)' }}
                          className="h-full rounded-full transition-all duration-300"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Top Contributors & Concentration */}
            <section className="axiom-card rounded-2xl p-4 xl:col-span-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--ink-primary)]">Top Contributors</h3>
                <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
                  HHI {(summary.hhiConcentration * 10000).toFixed(0)}
                </span>
              </div>
              {summary.topContributors.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--ink-muted)]">No contributors recorded.</p>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {summary.topContributors.map((c) => (
                    <div key={c.key} className="flex items-center justify-between py-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-[var(--ink-primary)]">{c.key}</div>
                        <div className="truncate text-[10px] text-[var(--ink-muted)]">{c.sharePct}% of period income</div>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-[var(--pos-ink)]">{formatMoney(c.gross, currency)}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--border-hairline)] pt-3 text-[11px]">
                <div>
                  <span className="text-[var(--ink-muted)]">Dividends</span>
                  <div className="font-mono font-semibold tabular-nums">{formatMoney(summary.dividendGross, currency)}</div>
                </div>
                <div>
                  <span className="text-[var(--ink-muted)]">Interest / Coupons</span>
                  <div className="font-mono font-semibold tabular-nums">{formatMoney(summary.interestGross, currency)}</div>
                </div>
              </div>
            </section>
          </div>
        </>
      ) : section === 'dividends' ? (
        <section className="axiom-card overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] p-3">
            <h3 className="text-sm font-bold text-[var(--ink-primary)]">Dividend Calendar</h3>
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ['all', 'All'],
                  ['upcoming', 'Upcoming'],
                  ['ex_week', 'Ex-Div 7D'],
                  ['recent', 'Recent 30D'],
                  ['overdue', 'Payment Overdue'],
                  ['received', 'Received'],
                  ['portfolio', 'Eligible Held'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDivFilter(id)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                    divFilter === id
                      ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                      : 'border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-3 py-2.5">Company</th>
                  <th className="px-3 py-2.5">Ex-Date</th>
                  <th className="px-3 py-2.5">Payment Date</th>
                  <th className="px-3 py-2.5 text-right">DPS</th>
                  <th className="px-3 py-2.5 text-right">Eligible Qty</th>
                  <th className="px-3 py-2.5 text-right">Expected Gross</th>
                  <th className="px-3 py-2.5 text-right">Received</th>
                  <th className="px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {dividendRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-[var(--ink-muted)]">
                      No dividends match this filter.
                    </td>
                  </tr>
                ) : (
                  dividendRows.slice(0, 40).map(({ ev, ent }) => (
                    <tr
                      key={ev.eventId}
                      onClick={() => onSelectEvent(ev)}
                      className="cursor-pointer hover:bg-[var(--bg-hover)]"
                    >
                      <td className="px-3 py-2">
                        <div className="font-mono font-bold text-[var(--ink-primary)]">{ev.symbol}</div>
                        <div className="max-w-[200px] truncate text-[10px] text-[var(--ink-muted)]">{ev.issuer}</div>
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums text-[var(--ink-secondary)]">{formatShortDate(ent.exDate)}</td>
                      <td className="px-3 py-2 font-mono tabular-nums text-[var(--ink-muted)]">
                        {ent.paymentDate ? formatShortDate(ent.paymentDate) : 'Unavailable'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--ink-primary)]">
                        {ent.dividendPerShare > 0 ? formatMoney(ent.dividendPerShare, ent.currency) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--ink-secondary)]">{ent.eligibleQty}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-[var(--pos-ink)]">
                        {ent.expectedGrossDividend > 0 ? formatMoney(ent.expectedGrossDividend, ent.currency) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--ink-primary)]">
                        {ent.actualReceived > 0 ? formatMoney(ent.actualReceived, ent.currency) : '—'}
                      </td>
                      <td className="px-3 py-2">
                        <StatusPill status={ent.status === 'overdue' ? 'pending' : ent.status === 'unknown' ? 'estimated' : ent.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="axiom-card overflow-hidden rounded-2xl">
          <div className="border-b border-[var(--border-hairline)] p-3">
            <h3 className="text-sm font-bold text-[var(--ink-primary)]">Dividend Yield & Yield on Cost</h3>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Trailing yield uses regular TTM DPS / spot price. Yield on cost displays unavailable when split-adjusted acquisition cost is unknown. Special one-time dividends are never auto-annualized.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-3 py-2.5">Symbol</th>
                  <th className="px-3 py-2.5 text-right">Spot Price</th>
                  <th className="px-3 py-2.5 text-right">Trailing Annual DPS</th>
                  <th className="px-3 py-2.5 text-right">Trailing Yield</th>
                  <th className="px-3 py-2.5 text-right">Forward Yield</th>
                  <th className="px-3 py-2.5 text-right">Yield on Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {yieldRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[var(--ink-muted)]">
                      No dividend metadata loaded yet.
                    </td>
                  </tr>
                ) : (
                  yieldRows.map((row) => (
                    <tr key={row.symbol} className="hover:bg-[var(--bg-hover)]">
                      <td className="px-3 py-2 font-mono font-bold text-[var(--ink-primary)]">{row.symbol}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{formatMoney(row.spotPrice, row.currency)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{formatMoney(row.trailingRegularAnnualDps, row.currency)}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-[var(--pos-ink)]">
                        {row.trailingYieldPct !== null ? `${row.trailingYieldPct.toFixed(2)}%` : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                        {row.forwardYieldPct !== null ? `${row.forwardYieldPct.toFixed(2)}%` : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--ink-muted)]">
                        {row.yieldOnCostPct !== null ? `${row.yieldOnCostPct.toFixed(2)}%` : 'Unavailable'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
