import { AlertTriangle, Pause, Play, Plus, SkipForward, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  computeMonthlyFundingProjection,
  type RecurringOccurrence,
} from '../../calendar/fundingEngine';
import { formatMoney } from '../../calendar/storage';
import type { RecurrenceFrequency, RecurringScheduleItem } from '../../calendar/types';
import { EmptyStateBox, formatShortDate, MetricTile } from './calendarUi';

interface CalendarRecurringTabProps {
  todayIso: string;
  currency: string;
  schedules: RecurringScheduleItem[];
  occurrences: RecurringOccurrence[];
  openingCash: number;
  confirmedIncomeThisMonth: number;
  onSaveSchedule: (item: RecurringScheduleItem) => void;
  onDeleteSchedule: (id: string) => void;
  onTogglePause: (id: string) => void;
  onSkipNext: (id: string, date: string) => void;
}

const INV_TYPE_LABELS: Record<RecurringScheduleItem['investmentType'], string> = {
  mf_sip: 'Mutual Fund SIP',
  equity_recurring: 'Equity Recurring',
  etf_recurring: 'ETF Recurring',
  crypto_dca: 'Crypto DCA',
  deposit: 'Scheduled Deposit',
  swp: 'SWP Withdrawal',
  stp: 'STP Transfer',
  virtual_recurring: 'Virtual Recurring',
};

export function CalendarRecurringTab({
  todayIso,
  currency,
  schedules,
  occurrences,
  openingCash,
  confirmedIncomeThisMonth,
  onSaveSchedule,
  onDeleteSchedule,
  onTogglePause,
  onSkipNext,
}: CalendarRecurringTabProps) {
  const [showForm, setShowForm] = useState(false);
  const [symbol, setSymbol] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [invType, setInvType] = useState<RecurringScheduleItem['investmentType']>('mf_sip');
  const [amount, setAmount] = useState('5000');
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [startDate, setStartDate] = useState(todayIso);
  const [stepUpPct, setStepUpPct] = useState('0');
  const [fundingSource, setFundingSource] = useState<'external' | 'portfolio_cash'>('portfolio_cash');

  const monthKey = todayIso.slice(0, 7);
  const funding = useMemo(
    () =>
      computeMonthlyFundingProjection({
        month: monthKey,
        openingCash,
        confirmedIncomeThisMonth,
        occurrences,
      }),
    [monthKey, openingCash, confirmedIncomeThisMonth, occurrences],
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    const nowIso = new Date().toISOString();
    onSaveSchedule({
      id: crypto.randomUUID(),
      portfolioId: 'local',
      portfolioName: 'My Portfolio',
      isVirtual: invType === 'virtual_recurring',
      symbol: symbol.trim().toUpperCase(),
      displayName: displayName.trim() || symbol.trim().toUpperCase() || INV_TYPE_LABELS[invType],
      investmentType: invType,
      amount: amt,
      currency,
      frequency,
      startDate,
      dayOfMonth: Number(startDate.slice(8, 10)),
      annualStepUpPct: Math.max(0, Number(stepUpPct) || 0),
      annualStepUpFixed: 0,
      fundingSource,
      status: 'active',
      skippedDates: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    setSymbol('');
    setDisplayName('');
    setShowForm(false);
  };

  return (
    <div className="space-y-4">
      {/* Funding Calendar KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricTile label="Available Cash" value={formatMoney(funding.openingCash, currency)} sub="Opening pool" />
        <MetricTile label="Deposits + Income" value={formatMoney(funding.externalDeposits + funding.confirmedIncome, currency)} sub="External + confirmed" tone="positive" />
        <MetricTile label="Cash-Funded SIPs" value={formatMoney(funding.cashFundedInvestments, currency)} sub={`External: ${formatMoney(funding.externalFundedInvestments, currency)}`} />
        <MetricTile label="Projected Closing" value={formatMoney(funding.projectedClosingCash, currency)} sub={monthKey} tone={funding.projectedClosingCash < 0 ? 'negative' : 'positive'} />
        <MetricTile
          label="Funding Shortfall"
          value={funding.shortfall > 0 ? formatMoney(funding.shortfall, currency) : 'None'}
          sub={funding.shortfall > 0 ? `${funding.affectedInstallments.length} installment(s) impacted` : 'Fully funded'}
          tone={funding.shortfall > 0 ? 'negative' : 'positive'}
        />
      </div>

      {funding.shortfall > 0 ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--neg-border)] bg-[var(--neg-bg)] px-4 py-3 text-xs text-[var(--neg-ink)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-bold">Projected cash shortfall of {formatMoney(funding.shortfall, currency)} this month</div>
            <p className="mt-0.5 opacity-90">
              Affected installment(s):{' '}
              {funding.affectedInstallments.map((i) => `${i.displayName} (${formatShortDate(i.date)}, ${formatMoney(i.amount, i.currency)})`).join(', ')}.
              AXIOM never auto-deposits cash; add a scheduled deposit or adjust funding sources.
            </p>
          </div>
        </div>
      ) : null}

      {/* Header + Create Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[var(--ink-primary)]">Recurring Investment Schedules</h3>
          <p className="text-[11px] text-[var(--ink-muted)]">
            Tracking entries & reminders only — no real broker orders are executed.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent-solid-bg)] px-3 text-xs font-semibold text-[var(--accent-solid-ink)]"
        >
          {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showForm ? 'Close' : 'New Schedule'}
        </button>
      </div>

      {showForm ? (
        <form onSubmit={handleCreate} className="axiom-card grid grid-cols-1 gap-3 rounded-2xl p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <label>
            <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Type</span>
            <select value={invType} onChange={(e) => setInvType(e.target.value as RecurringScheduleItem['investmentType'])} className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2">
              {Object.entries(INV_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Instrument / Name</span>
            <input required value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="e.g., Nifty 50 Index SIP" className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5" />
          </label>
          <label>
            <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Symbol (optional)</span>
            <input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="AMFI:119827 / BTC-USD" className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-mono" />
          </label>
          <label>
            <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Amount ({currency})</span>
            <input required type="number" min="1" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-mono" />
          </label>
          <label>
            <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Frequency</span>
            <select value={frequency} onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)} className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2">
              <option value="weekly">Weekly</option>
              <option value="fortnightly">Fortnightly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="half_yearly">Half-yearly</option>
              <option value="annual">Annual</option>
            </select>
          </label>
          <label>
            <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">First Date</span>
            <input required type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono" />
          </label>
          <label>
            <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Funding Source</span>
            <select value={fundingSource} onChange={(e) => setFundingSource(e.target.value as 'external' | 'portfolio_cash')} className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2">
              <option value="portfolio_cash">Existing Portfolio Cash</option>
              <option value="external">External Contribution (Bank)</option>
            </select>
          </label>
          <label>
            <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Annual Step-Up (%)</span>
            <input type="number" min="0" max="100" step="1" value={stepUpPct} onChange={(e) => setStepUpPct(e.target.value)} className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-mono" />
          </label>
          <div className="flex justify-end sm:col-span-2 lg:col-span-4">
            <button type="submit" className="h-9 rounded-lg bg-[var(--accent-solid-bg)] px-4 text-xs font-semibold text-[var(--accent-solid-ink)]">
              Save Recurring Schedule
            </button>
          </div>
        </form>
      ) : null}

      {schedules.length === 0 ? (
        <EmptyStateBox
          title="No recurring schedules configured"
          detail="Create mutual fund SIPs, equity recurring buys, crypto DCA, scheduled deposits, or SWPs to track funding requirements."
        />
      ) : (
        <div className="axiom-card overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-3 py-2.5">Instrument</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5">Frequency</th>
                  <th className="px-3 py-2.5">Next Date</th>
                  <th className="px-3 py-2.5">Funding</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {schedules.map((s) => {
                  const nextOcc = occurrences.find((o) => o.scheduleId === s.id && !o.skipped && o.date >= todayIso);
                  return (
                    <tr key={s.id} className="hover:bg-[var(--bg-hover)]">
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-[var(--ink-primary)]">{s.displayName}</div>
                        <div className="font-mono text-[10px] text-[var(--ink-muted)]">
                          {s.symbol || s.portfolioName}
                          {s.annualStepUpPct > 0 ? ` · +${s.annualStepUpPct}%/yr` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[var(--ink-secondary)]">{INV_TYPE_LABELS[s.investmentType]}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-[var(--ink-primary)]">
                        {formatMoney(nextOcc?.amount ?? s.amount, s.currency)}
                      </td>
                      <td className="px-3 py-2.5 capitalize text-[var(--ink-secondary)]">{s.frequency.replace('_', '-')}</td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-[var(--ink-secondary)]">
                        {nextOcc ? formatShortDate(nextOcc.date) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--ink-muted)]">
                        {s.fundingSource === 'portfolio_cash' ? 'Portfolio Cash' : 'External Bank'}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          s.status === 'active'
                            ? 'border-[var(--pos-border)] bg-[var(--pos-bg)] text-[var(--pos-ink)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                        }`}>
                          {s.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => onTogglePause(s.id)} title={s.status === 'active' ? 'Pause' : 'Resume'} className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-hairline)] hover:bg-[var(--bg-surface)]">
                            {s.status === 'active' ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                          </button>
                          {nextOcc ? (
                            <button type="button" onClick={() => onSkipNext(s.id, nextOcc.date)} title="Skip next installment" className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-hairline)] hover:bg-[var(--bg-surface)]">
                              <SkipForward className="h-3 w-3" />
                            </button>
                          ) : null}
                          <button type="button" onClick={() => onDeleteSchedule(s.id)} title="Delete schedule" className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--neg-border)] text-[var(--neg-ink)] hover:bg-[var(--neg-bg)]">
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
