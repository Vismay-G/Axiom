import { D } from '../portfolio/model';
import { addDaysIso, addMonthsClamped } from './eventEngine';
import type { EventCategory, FinancialEvent, RecurringScheduleItem } from './types';

export interface RecurringOccurrence {
  occurrenceId: string;
  scheduleId: string;
  date: string;
  amount: number;
  currency: string;
  fundingSource: RecurringScheduleItem['fundingSource'];
  investmentType: RecurringScheduleItem['investmentType'];
  symbol: string;
  displayName: string;
  portfolioName: string;
  isVirtual: boolean;
  skipped: boolean;
  stepYearIndex: number;
}

export function generateRecurringOccurrences(
  schedules: RecurringScheduleItem[],
  fromDate: string,
  toDate: string,
): RecurringOccurrence[] {
  const out: RecurringOccurrence[] = [];

  for (const s of schedules) {
    if (s.status !== 'active') continue;
    if (s.amount <= 0) continue;
    const endLimit = s.endDate && s.endDate < toDate ? s.endDate : toDate;
    if (s.startDate > endLimit) continue;

    const preferredDay = s.dayOfMonth && s.dayOfMonth > 0 ? s.dayOfMonth : Number(s.startDate.slice(8, 10));
    let guard = 0;

    for (let i = 0; i < 400 && guard++ < 400; i++) {
      let d = s.startDate;
      if (s.frequency === 'none') {
        if (i > 0) break;
      } else if (s.frequency === 'daily') {
        d = addDaysIso(s.startDate, i);
      } else if (s.frequency === 'weekly') {
        d = addDaysIso(s.startDate, i * 7);
      } else if (s.frequency === 'fortnightly') {
        d = addDaysIso(s.startDate, i * 14);
      } else if (s.frequency === 'monthly') {
        d = addMonthsClamped(s.startDate, i, preferredDay);
      } else if (s.frequency === 'quarterly') {
        d = addMonthsClamped(s.startDate, i * 3, preferredDay);
      } else if (s.frequency === 'half_yearly') {
        d = addMonthsClamped(s.startDate, i * 6, preferredDay);
      } else if (s.frequency === 'annual') {
        d = addMonthsClamped(s.startDate, i * 12, preferredDay);
      }

      if (d > endLimit) break;
      if (d < fromDate) continue;

      const stepYearIndex = Math.max(
        0,
        Number(d.slice(0, 4)) -
          Number(s.startDate.slice(0, 4)) -
          (d.slice(5) < s.startDate.slice(5) ? 1 : 0),
      );
      const amount = Number(
        new D(s.amount)
          .times(new D(s.annualStepUpPct || 0).div(100).plus(1).pow(stepYearIndex))
          .plus((s.annualStepUpFixed || 0) * stepYearIndex)
          .toFixed(2),
      );

      out.push({
        occurrenceId: `${s.id}:${d}`,
        scheduleId: s.id,
        date: d,
        amount,
        currency: s.currency,
        fundingSource: s.fundingSource,
        investmentType: s.investmentType,
        symbol: s.symbol,
        displayName: s.displayName,
        portfolioName: s.portfolioName,
        isVirtual: s.isVirtual,
        skipped: s.skippedDates.includes(d),
        stepYearIndex,
      });
    }
  }

  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function recurringToCalendarEvents(
  occurrences: RecurringOccurrence[],
  timezone: string,
): FinancialEvent[] {
  const catMap: Record<RecurringScheduleItem['investmentType'], EventCategory> = {
    mf_sip: 'sip',
    equity_recurring: 'scheduled_purchase',
    etf_recurring: 'scheduled_purchase',
    crypto_dca: 'scheduled_purchase',
    deposit: 'scheduled_deposit',
    swp: 'swp',
    stp: 'stp',
    virtual_recurring: 'sip',
  };

  const nowIso = new Date().toISOString();
  return occurrences.map((o) => ({
    eventId: `rec:${o.occurrenceId}`,
    category: catMap[o.investmentType],
    instrumentId: o.symbol || o.scheduleId,
    symbol: o.symbol || undefined,
    issuer: o.displayName,
    market: o.symbol.endsWith('-USD')
      ? 'crypto'
      : o.symbol.endsWith('.NS') || o.symbol.endsWith('.BO') || o.symbol.startsWith('AMFI:')
        ? 'india'
        : 'us',
    eventDate: o.date,
    allDay: true,
    timezone,
    currency: o.currency,
    totalAmount: o.amount,
    status: o.skipped ? 'cancelled' : 'scheduled',
    title: `${o.displayName} — ${o.investmentType === 'deposit' ? 'Scheduled Deposit' : o.investmentType === 'swp' ? 'SWP' : o.investmentType === 'stp' ? 'STP' : 'SIP'}`,
    description: `${o.currency} ${o.amount.toLocaleString('en-IN')} · Funded via ${o.fundingSource === 'external' ? 'external contribution' : 'portfolio cash'} (${o.portfolioName}).`,
    source: o.isVirtual ? 'Virtual Recurring Schedule' : 'Local Recurring Schedule',
    retrievedAt: nowIso,
    lastUpdatedAt: nowIso,
    portfolioRelevance: o.isVirtual ? 'virtual' : 'held',
    confidence: 'manual',
    revisions: [],
    isManual: true,
    isVirtual: o.isVirtual,
    metadata: { scheduleId: o.scheduleId, fundingSource: o.fundingSource, skipped: o.skipped },
  }));
}

export interface MonthlyFundingProjection {
  month: string; // YYYY-MM
  openingCash: number;
  externalDeposits: number;
  confirmedIncome: number;
  cashFundedInvestments: number;
  externalFundedInvestments: number;
  scheduledWithdrawals: number;
  requiredCashFunding: number;
  projectedClosingCash: number;
  shortfall: number;
  affectedInstallments: RecurringOccurrence[];
}

/**
 * Computes monthly Funding Calendar distinguishing external contributions from
 * portfolio-cash-funded SIPs and detecting exact cash shortfalls.
 */
export function computeMonthlyFundingProjection(params: {
  month: string; // YYYY-MM
  openingCash: number;
  confirmedIncomeThisMonth: number;
  occurrences: RecurringOccurrence[];
}): MonthlyFundingProjection {
  const { month, openingCash, confirmedIncomeThisMonth, occurrences } = params;
  const monthItems = occurrences.filter((o) => !o.skipped && o.date.startsWith(month));

  let externalDeposits = new D(0);
  let cashFunded = new D(0);
  let externalFunded = new D(0);
  let withdrawals = new D(0);
  const cashFundedItems: RecurringOccurrence[] = [];

  for (const item of monthItems) {
    if (item.investmentType === 'deposit') {
      externalDeposits = externalDeposits.plus(item.amount);
    } else if (item.investmentType === 'swp') {
      withdrawals = withdrawals.plus(item.amount);
    } else if (item.fundingSource === 'portfolio_cash') {
      cashFunded = cashFunded.plus(item.amount);
      cashFundedItems.push(item);
    } else {
      externalFunded = externalFunded.plus(item.amount);
    }
  }

  const availablePool = new D(openingCash).plus(externalDeposits).plus(confirmedIncomeThisMonth);
  const projectedClosing = availablePool.minus(cashFunded).minus(withdrawals);
  const shortfallD = projectedClosing.lt(0) ? projectedClosing.abs() : new D(0);

  // Identify exact installments that tip the available cash pool below zero
  let running = availablePool.minus(withdrawals);
  const affectedInstallments: RecurringOccurrence[] = [];
  for (const item of cashFundedItems) {
    running = running.minus(item.amount);
    if (running.lt(0)) affectedInstallments.push(item);
  }

  return {
    month,
    openingCash: Number(new D(openingCash).toFixed(2)),
    externalDeposits: Number(externalDeposits.toFixed(2)),
    confirmedIncome: Number(new D(confirmedIncomeThisMonth).toFixed(2)),
    cashFundedInvestments: Number(cashFunded.toFixed(2)),
    externalFundedInvestments: Number(externalFunded.toFixed(2)),
    scheduledWithdrawals: Number(withdrawals.toFixed(2)),
    requiredCashFunding: Number(cashFunded.plus(withdrawals).toFixed(2)),
    projectedClosingCash: Number(projectedClosing.toFixed(2)),
    shortfall: Number(shortfallD.toFixed(2)),
    affectedInstallments,
  };
}
