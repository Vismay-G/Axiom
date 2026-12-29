import { describe, expect, it } from 'vitest';
import { blank, book, type Book, type Tx } from '../portfolio/model';
import { previewCorporateActionImpact } from './corporateActionsEngine';
import { calculateDividendEntitlement, calculateYieldMetrics } from './dividendEngine';
import {
  addMonthsClamped,
  deduplicateFinancialEvents,
  expandLifecycleOccurrences,
  filterEventsPointInTime,
  matchEconomicGlossary,
  normalizeEconomicDiff,
} from './eventEngine';
import { generateEventsCsv, generateIcsCalendar } from './exportEngine';
import {
  evaluateIncomeGoal,
  runPassiveIncomeForecast,
  simulateDripComparison,
} from './forecastEngine';
import { computeMonthlyFundingProjection, generateRecurringOccurrences } from './fundingEngine';
import { extractIncomeRecords, summarizeIncome } from './incomeEngine';
import type { FinancialEvent, RecurringScheduleItem } from './types';

function makeTx(patch: Partial<Tx>): Tx {
  return { ...blank('Main', 'INR'), ...patch };
}

function makeBook(rows: Tx[], name = 'Test Portfolio'): Book {
  return { ...book(name, 'INR'), rows };
}

function makeEvent(patch: Partial<FinancialEvent>): FinancialEvent {
  return {
    eventId: patch.eventId || 'evt-1',
    category: patch.category || 'dividend',
    symbol: patch.symbol || 'TCS.NS',
    exchange: patch.exchange || 'NSE',
    issuer: patch.issuer || 'Tata Consultancy Services',
    market: patch.market || 'india',
    eventDate: patch.eventDate || '2026-06-15',
    exDate: patch.exDate,
    recordDate: patch.recordDate,
    paymentDate: patch.paymentDate,
    effectiveDate: patch.effectiveDate,
    announcementDate: patch.announcementDate,
    timezone: patch.timezone || 'Asia/Kolkata',
    currency: patch.currency || 'INR',
    amountPerUnit: patch.amountPerUnit,
    ratio: patch.ratio,
    status: patch.status || 'announced',
    title: patch.title || 'Test Event',
    description: patch.description || 'Test event description',
    source: patch.source || 'NSE Filing',
    retrievedAt: patch.retrievedAt || '2026-06-01T00:00:00Z',
    lastUpdatedAt: patch.lastUpdatedAt || '2026-06-01T00:00:00Z',
    portfolioRelevance: patch.portfolioRelevance || 'held',
    confidence: patch.confidence || 'high',
    revisions: patch.revisions || [],
    isManual: patch.isManual,
    metadata: patch.metadata,
  };
}

describe('AXIOM v3.9.0 Calendar & Income Regression Tests', () => {
  it('Test 1 — Dividend entitlement: 100 shares × ₹12 = ₹1,200 gross', () => {
    const b = makeBook([
      makeTx({ date: '2026-01-10', type: 'BUY', asset: 'Indian', exchange: 'NSE', symbol: 'TCS', qty: '100', price: '3500' }),
    ]);
    const ev = makeEvent({ eventId: 'div-t1', symbol: 'TCS.NS', exDate: '2026-06-15', eventDate: '2026-06-15', paymentDate: '2026-07-01', amountPerUnit: 12 });
    const res = calculateDividendEntitlement({ event: ev, book: b, todayIso: '2026-06-20' });
    expect(res.eligibleQty).toBe(100);
    expect(res.expectedGrossDividend).toBe(1200);
    expect(res.status).toBe('confirmed');
  });

  it('Test 2 — Historical eligibility preserved after post-ex-date sale (100 -> 25 shares)', () => {
    const b = makeBook([
      makeTx({ date: '2026-01-10', type: 'BUY', asset: 'Indian', exchange: 'NSE', symbol: 'INFY', qty: '100', price: '1500' }),
      // Sold 75 shares AFTER ex-date 2026-05-10
      makeTx({ date: '2026-05-20', type: 'SELL', asset: 'Indian', exchange: 'NSE', symbol: 'INFY', qty: '75', price: '1600' }),
      // Bought 50 shares AFTER ex-date (must NOT count toward historical dividend)
      makeTx({ date: '2026-05-25', type: 'BUY', asset: 'Indian', exchange: 'NSE', symbol: 'INFY', qty: '50', price: '1620' }),
    ]);
    const ev = makeEvent({ eventId: 'div-t2', symbol: 'INFY.NS', exDate: '2026-05-10', eventDate: '2026-05-10', paymentDate: '2026-06-10', amountPerUnit: 10 });
    const res = calculateDividendEntitlement({ event: ev, book: b, todayIso: '2026-06-15' });
    expect(res.eligibleQty).toBe(100);
    expect(res.currentQty).toBe(75);
    expect(res.expectedGrossDividend).toBe(1000);
    // Payment date passed with NO ledger receipt -> overdue, NOT received!
    expect(res.status).toBe('overdue');
    expect(res.actualReceived).toBe(0);
  });

  it('Test 3 — Dividend yield & yield on cost (cost ₹500, price ₹800, annual DPS ₹20)', () => {
    const y = calculateYieldMetrics({
      symbol: 'ITC.NS',
      currency: 'INR',
      spotPrice: 800,
      avgCostPerShare: 500,
      trailingRegularAnnualDps: 20,
      trailingSpecialAnnualDps: 5,
    });
    expect(y.trailingYieldPct).toBe(2.5);
    expect(y.yieldOnCostPct).toBe(4);
    expect(y.includesSpecialNote).toContain('special dividend');
  });

  it('Test 4 — Strict income classification excludes principal repayment & deposits', () => {
    const b = makeBook([
      makeTx({ date: '2026-04-05', type: 'DIVIDEND', symbol: 'ITC', exchange: 'NSE', price: '1000' }),
      makeTx({ date: '2026-04-10', type: 'INTEREST', price: '500' }),
      makeTx({ date: '2026-04-12', type: 'REDEMPTION', asset: 'Fund', exchange: 'AMFI', symbol: '119827', qty: '100', price: '100' }),
      makeTx({ date: '2026-04-15', type: 'DEPOSIT', price: '5000' }),
    ]);
    const records = extractIncomeRecords([{ book: b, isVirtual: false }]);
    const summary = summarizeIncome(records, '2026-04-30');
    expect(summary.totalGross).toBe(1500);
    expect(summary.dividendGross).toBe(1000);
    expect(summary.interestGross).toBe(500);
  });

  it('Test 5 — Stock split 2-for-1 (100 @ ₹1,000 -> 200 @ ₹500, total cost unchanged)', () => {
    const b = makeBook([
      makeTx({ date: '2026-01-05', type: 'BUY', asset: 'Indian', exchange: 'NSE', symbol: 'HDFCBANK', qty: '100', price: '1000' }),
    ]);
    const ev = makeEvent({
      eventId: 'split-t5',
      category: 'stock_split',
      symbol: 'HDFCBANK.NS',
      eventDate: '2026-06-01',
      exDate: '2026-06-01',
      ratio: '2:1',
    });
    const preview = previewCorporateActionImpact({ event: ev, book: b });
    expect(preview.beforeQty).toBe(100);
    expect(preview.afterQty).toBe(200);
    expect(preview.afterAvgCost).toBe(500);
    expect(preview.beforeTotalCost).toBe(100000);
    expect(preview.afterTotalCost).toBe(100000);
    expect(preview.alreadyRecordedInLedger).toBe(false);
  });

  it('Test 6 — DRIP reinvestment whole shares only (₹1,050 div @ ₹200 -> 5 shares + ₹50 cash)', () => {
    const results = simulateDripComparison({
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      initialInvestment: 20000, // 100 shares @ ₹200
      initialPrice: 200,
      endingPrice: 200,
      events: [{ paymentDate: '2026-06-15', dividendPerShare: 10.5, reinvestmentPrice: 200 }],
      allowFractional: false,
      feePct: 0,
    });
    const same = results.find((r) => r.mode === 'reinvest_same')!;
    expect(same.initialUnits).toBe(100);
    expect(same.totalDividendsReceived).toBe(1050);
    expect(same.additionalUnits).toBe(5);
    expect(same.residualCash).toBe(50);
    expect(same.endingValue).toBe(21050); // Zero double-counting!
  });

  it('Test 7 — SIP funding shortfall (₹10,000 cash vs three ₹5,000 cash-funded SIPs)', () => {
    const schedules: RecurringScheduleItem[] = ['SIP 1', 'SIP 2', 'SIP 3'].map((name, i) => ({
      id: `s-${i}`,
      portfolioId: 'real',
      portfolioName: 'My Portfolio',
      isVirtual: false,
      symbol: `AMFI:11982${i}`,
      displayName: name,
      investmentType: 'mf_sip',
      amount: 5000,
      currency: 'INR',
      frequency: 'monthly',
      startDate: `2026-12-0${i + 5}`,
      annualStepUpPct: 0,
      annualStepUpFixed: 0,
      fundingSource: 'portfolio_cash',
      status: 'active',
      skippedDates: [],
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    }));
    const occs = generateRecurringOccurrences(schedules, '2026-12-01', '2026-12-31');
    const funding = computeMonthlyFundingProjection({
      month: '2026-12',
      openingCash: 10000,
      confirmedIncomeThisMonth: 0,
      occurrences: occs,
    });
    expect(funding.requiredCashFunding).toBe(15000);
    expect(funding.shortfall).toBe(5000);
    expect(funding.affectedInstallments.length).toBe(1);
    expect(funding.affectedInstallments[0].displayName).toBe('SIP 3');
  });

  it('Test 8 — Income goal required capital (₹10,000/mo @ 4% yield = ₹30,00,000)', () => {
    const g = evaluateIncomeGoal({
      targetMonthlyIncome: 10000,
      assumedAnnualYieldPct: 4,
      currentTrailingAnnualIncome: 30000,
    });
    expect(g.targetAnnual).toBe(120000);
    expect(g.requiredCapital).toBe(3000000);
    expect(g.progressPct).toBe(25);
  });

  it('Test 9 — Gross, withholding, and net income separation (₹1,000 gross, ₹100 WHT -> ₹900 net)', () => {
    const b = makeBook([
      makeTx({ date: '2026-06-10', type: 'DIVIDEND', symbol: 'TCS', exchange: 'NSE', price: '1000', taxes: '100' }),
    ]);
    const records = extractIncomeRecords([{ book: b, isVirtual: false }]);
    const summary = summarizeIncome(records, '2026-06-30');
    expect(summary.totalGross).toBe(1000);
    expect(summary.totalWithholding).toBe(100);
    expect(summary.totalNet).toBe(900);
  });

  it('Test 10 — Duplicate event prevention across two providers while tracking revisions', () => {
    const ev1 = makeEvent({
      eventId: 'prov-a-1',
      symbol: 'RELIANCE.NS',
      exDate: '2026-08-10',
      eventDate: '2026-08-10',
      paymentDate: '2026-08-25',
      amountPerUnit: 10,
      source: 'Provider A',
      confidence: 'medium',
      lastUpdatedAt: '2026-07-01T00:00:00Z',
    });
    const ev2 = makeEvent({
      eventId: 'prov-b-1',
      symbol: 'RELIANCE.NS',
      exDate: '2026-08-10',
      eventDate: '2026-08-10',
      paymentDate: '2026-08-28', // revised date
      amountPerUnit: 10,
      source: 'NSE Official',
      confidence: 'high',
      lastUpdatedAt: '2026-07-10T00:00:00Z',
    });
    const deduped = deduplicateFinancialEvents([ev1, ev2]);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].paymentDate).toBe('2026-08-28');
    expect(deduped[0].revisions.length).toBe(1);
    expect(deduped[0].revisions[0].previousValue).toBe('2026-08-25');
    expect(deduped[0].revisions[0].newValue).toBe('2026-08-28');
  });

  it('Lifecycle expansion displays ex/record/payment dates without duplicating events', () => {
    const ev = makeEvent({ exDate: '2026-08-10', recordDate: '2026-08-11', paymentDate: '2026-08-25' });
    const occs = expandLifecycleOccurrences([ev]);
    expect(occs).toHaveLength(3);
    expect(new Set(occs.map((o) => o.event.eventId)).size).toBe(1);
  });

  it('Month-end & leap-year clamping (Jan 31 -> Feb 29 in 2024, Feb 28 in 2025)', () => {
    expect(addMonthsClamped('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonthsClamped('2025-01-31', 1)).toBe('2025-02-28');
  });

  it('Historical Replay isolates future announcements and strips future actuals', () => {
    const pastEv = makeEvent({ eventId: 'p1', announcementDate: '2026-01-01', eventDate: '2026-01-15', status: 'completed' });
    const knownFuture = makeEvent({
      eventId: 'kf1',
      announcementDate: '2026-01-10',
      eventDate: '2026-02-20',
      status: 'completed',
      metadata: { epsActual: 15.2 },
    });
    const secretFuture = makeEvent({ eventId: 'sf1', announcementDate: '2026-02-01', eventDate: '2026-02-25', status: 'completed' });
    const res = filterEventsPointInTime([pastEv, knownFuture, secretFuture], '2026-01-20');
    expect(res.events.map((e) => e.eventId)).toEqual(['p1', 'kf1']);
    expect(res.hiddenCount).toBe(1);
    const kf = res.events.find((e) => e.eventId === 'kf1')!;
    expect(kf.status).toBe('scheduled');
    expect(kf.metadata?.epsActual).toBeNull();
  });

  it('Forecast prevents double-counting confirmed Year 1 dividends inside extrapolated run-rate', () => {
    const out = runPassiveIncomeForecast({
      horizonYears: 3,
      startingAnnualRunRate: 10000,
      confirmedUpcomingYear1: 4000,
      dividendGrowthPct: 0,
      additionalAnnualInvestment: 0,
      reinvestDividends: false,
      expectedReinvestmentYieldPct: 0,
      inflationPct: 0,
      withholdingTaxPct: 0,
    });
    const base = out.find((s) => s.label === 'Base')!;
    expect(base.year1Net).toBe(10000); // 6000 unconfirmed + 4000 confirmed (NOT 14000!)
  });

  it('ICS export generates valid RFC 5545 structure and CSV guards formulas', () => {
    const ev = makeEvent({ title: 'TCS Dividend, Interim', description: 'Line 1\nLine 2', status: 'cancelled' });
    const ics = generateIcsCalendar([ev]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('STATUS:CANCELLED');
    expect(ics).toContain('END:VCALENDAR');

    const csv = generateEventsCsv([makeEvent({ title: '=SUM(A1:A2)' })]);
    expect(csv).toContain("'=SUM(A1:A2)");
  });

  it('Economic difference normalization handles bps and percentage points', () => {
    expect(normalizeEconomicDiff(6.25, 6.5, 'bps')).toBe('-25 bps');
    expect(normalizeEconomicDiff(5.2, 4.9, 'pct')).toBe('+0.30 pp');
  });

  it('Real vs virtual portfolio isolation in income extraction', () => {
    const real = makeBook([makeTx({ date: '2026-05-01', type: 'DIVIDEND', symbol: 'TCS', exchange: 'NSE', price: '1000' })], 'Real');
    const virt = makeBook([makeTx({ date: '2026-05-01', type: 'DIVIDEND', symbol: 'TCS', exchange: 'NSE', price: '5000' })], 'Virtual');
    const realOnly = extractIncomeRecords([{ book: real, isVirtual: false }]);
    const virtOnly = extractIncomeRecords([{ book: virt, isVirtual: true }]);
    expect(realOnly[0].grossBase).toBe(1000);
    expect(virtOnly[0].grossBase).toBe(5000);
    expect(realOnly[0].isVirtual).toBe(false);
    expect(virtOnly[0].isVirtual).toBe(true);
  });

  it('Pre-deployment verification — Exact Tests A, D, I, and K', () => {
    // Test A: 150 eligible shares × ₹12 = ₹1,800 gross dividend
    const bookA = makeBook([
      makeTx({ date: '2026-01-10', type: 'BUY', asset: 'Indian', exchange: 'NSE', symbol: 'TCS', qty: '150', price: '3500' }),
    ]);
    const evA = makeEvent({ eventId: 'div-a', symbol: 'TCS.NS', exDate: '2026-06-15', eventDate: '2026-06-15', paymentDate: '2026-07-01', amountPerUnit: 12 });
    const resA = calculateDividendEntitlement({ event: evA, book: bookA, todayIso: '2026-06-20' });
    expect(resA.eligibleQty).toBe(150);
    expect(resA.expectedGrossDividend).toBe(1800);

    // Test D: Dividend ₹1,000 + Interest ₹500 = ₹1,500 (excludes ₹5k deposit, ₹10k principal repayment, ₹8k redemption)
    const bookD = makeBook([
      makeTx({ date: '2026-04-02', type: 'DIVIDEND', symbol: 'ITC', exchange: 'NSE', price: '1000' }),
      makeTx({ date: '2026-04-04', type: 'INTEREST', price: '500' }),
      makeTx({ date: '2026-04-05', type: 'DEPOSIT', price: '5000' }),
      makeTx({ date: '2026-04-06', type: 'WITHDRAWAL', price: '10000', notes: 'Principal repayment' }),
      makeTx({ date: '2026-04-07', type: 'REDEMPTION', asset: 'Fund', exchange: 'AMFI', symbol: '119827', qty: '80', price: '100' }),
    ]);
    const sumD = summarizeIncome(extractIncomeRecords([{ book: bookD, isVirtual: false }]), '2026-04-30');
    expect(sumD.totalGross).toBe(1500);

    // Test I: Gross ₹2,000, withholding ₹200 -> net ₹1,800
    const bookI = makeBook([
      makeTx({ date: '2026-06-10', type: 'DIVIDEND', symbol: 'TCS', exchange: 'NSE', price: '2000', taxes: '200' }),
    ]);
    const sumI = summarizeIncome(extractIncomeRecords([{ book: bookI, isVirtual: false }]), '2026-06-30');
    expect(sumI.totalGross).toBe(2000);
    expect(sumI.totalWithholding).toBe(200);
    expect(sumI.totalNet).toBe(1800);

    // Test K: Confirmed ₹1,000 upcoming dividend inside ₹1,000 historical run-rate -> counted ONCE (₹1,000)
    const fcK = runPassiveIncomeForecast({
      horizonYears: 1,
      startingAnnualRunRate: 1000,
      confirmedUpcomingYear1: 1000,
      dividendGrowthPct: 0,
      additionalAnnualInvestment: 0,
      reinvestDividends: false,
      expectedReinvestmentYieldPct: 0,
      inflationPct: 0,
      withholdingTaxPct: 0,
    });
    expect(fcK.find((s) => s.label === 'Base')!.year1Net).toBe(1000);
  });

  it('Test L — Economic glossary uses word boundaries so "report" never matches "repo"', () => {
    expect(matchEconomicGlossary('Soft inflation report does little to reduce inflation concerns - Reuters')).toBeNull();
    expect(matchEconomicGlossary('RBI MPC raises repo rate by 50 bps')?.key).toBe('rbi');
    expect(matchEconomicGlossary('Federal Reserve issues FOMC statement')?.key).toBe('fomc');
  });
});
