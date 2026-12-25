import {
  compound,
  day,
  episodes,
  iso,
  link,
  mean,
  risk,
  shift,
  sum,
  type Mark,
} from '../portfolio/analytics';
import { xirr } from '../portfolio/xirr';
import type { MutualFundNavPoint } from '../types/valuation';
import type {
  DirectVsRegularComparisonResult,
  ExpenseDragInput,
  ExpenseDragResult,
  ExpenseDragYear,
  RollingReturnBucket,
  RollingReturnPoint,
  RollingReturnStats,
  SipAnalysisSummary,
  SipInstallmentRow,
} from './types';

function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function sampleStdDev(values: number[]): number {
  if (values.length < 2) return NaN;
  const m = mean(values);
  const variance = sum(values.map((v) => (v - m) ** 2)) / (values.length - 1);
  return Math.sqrt(variance);
}

/**
 * Aligns a fund NAV series and an optional benchmark series on common (synchronized)
 * effective valuation dates. Never compares an EOD NAV with a newer intraday benchmark.
 */
export function synchronizeSeries(
  fundPoints: MutualFundNavPoint[],
  benchmarkPoints?: Array<{ date: string; value: number }>,
): {
  aligned: Mark[];
  syncedCount: number;
  droppedFundCount: number;
  droppedBenchmarkCount: number;
  isSynchronized: boolean;
  fromDate: string | null;
  toDate: string | null;
} {
  const cleanFund = [...fundPoints]
    .filter((p) => p.nav > 0 && Number.isFinite(Date.parse(p.date)))
    .sort((a, b) => a.date.localeCompare(b.date));

  if (!benchmarkPoints || benchmarkPoints.length === 0) {
    const aligned: Mark[] = cleanFund.map((p) => ({
      date: p.date.slice(0, 10),
      value: p.nav,
      flow: 0,
      index: 100,
      synchronized: false,
    }));
    return {
      aligned,
      syncedCount: 0,
      droppedFundCount: 0,
      droppedBenchmarkCount: 0,
      isSynchronized: true,
      fromDate: aligned[0]?.date ?? null,
      toDate: aligned.at(-1)?.date ?? null,
    };
  }

  const benchMap = new Map<string, number>();
  for (const b of benchmarkPoints) {
    if (b.value > 0 && Number.isFinite(Date.parse(b.date))) {
      benchMap.set(b.date.slice(0, 10), b.value);
    }
  }

  const aligned: Mark[] = [];
  let droppedFundCount = 0;
  for (const p of cleanFund) {
    const d = p.date.slice(0, 10);
    const bv = benchMap.get(d);
    if (bv != null) {
      aligned.push({ date: d, value: p.nav, flow: 0, index: bv, synchronized: true });
    } else {
      droppedFundCount += 1;
    }
  }

  return {
    aligned,
    syncedCount: aligned.length,
    droppedFundCount,
    droppedBenchmarkCount: Math.max(0, benchMap.size - aligned.length),
    isSynchronized: aligned.length > 0,
    fromDate: aligned[0]?.date ?? null,
    toDate: aligned.at(-1)?.date ?? null,
  };
}

export type MfRangeKey = '1M' | '3M' | '6M' | 'YTD' | '1Y' | '3Y' | '5Y' | '10Y' | 'MAX' | 'Custom';

export function filterNavByRange(
  points: MutualFundNavPoint[],
  range: MfRangeKey,
  customStart?: string,
  customEnd?: string,
): MutualFundNavPoint[] {
  const sorted = [...points]
    .filter((p) => p.nav > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0 || range === 'MAX') return sorted;

  const endDate =
    range === 'Custom' && customEnd ? customEnd : sorted[sorted.length - 1].date;
  let startDate = sorted[0].date;

  if (range === 'Custom' && customStart) startDate = customStart;
  else if (range === 'YTD') startDate = `${endDate.slice(0, 4)}-01-01`;
  else if (range === '1M') startDate = shift(endDate, 1);
  else if (range === '3M') startDate = shift(endDate, 3);
  else if (range === '6M') startDate = shift(endDate, 6);
  else if (range === '1Y') startDate = shift(endDate, 12);
  else if (range === '3Y') startDate = shift(endDate, 36);
  else if (range === '5Y') startDate = shift(endDate, 60);
  else if (range === '10Y') startDate = shift(endDate, 120);

  return sorted.filter((p) => p.date >= startDate && p.date <= endDate);
}

export interface MfPerformanceSummary {
  fromDate: string | null;
  toDate: string | null;
  observations: number;
  startNav: number | null;
  endNav: number | null;
  absoluteReturnPct: number | null;
  cagrPct: number | null;
  isAnnualized: boolean;
  benchmarkReturnPct: number | null;
  excessReturnPp: number | null;
  maxDrawdownPct: number | null;
  maxRecoveryDays: number | null;
  bestPeriod: { label: string; returnPct: number } | null;
  worstPeriod: { label: string; returnPct: number } | null;
  calendarYearReturns: Array<{ year: string; returnPct: number; benchmarkPct: number | null }>;
  financialYearReturns: Array<{ fy: string; returnPct: number; benchmarkPct: number | null }>;
  riskMetrics: {
    annualizedVolPct: number | null;
    downsideDevPct: number | null;
    sharpe: number | null;
    sortino: number | null;
    beta: number | null;
    annualAlphaPct: number | null;
    informationRatio: number | null;
    trackingErrorPct: number | null;
    trackingDifferencePp: number | null;
    upsideCapturePct: number | null;
    downsideCapturePct: number | null;
    correlation: number | null;
    var95Pct: number | null;
    var99Pct: number | null;
  } | null;
}

function buildPeriodicReturns(
  points: ReturnType<typeof link>,
  hasBenchmark: boolean,
  mode: 'calendar' | 'fy',
): Array<{ label: string; returnPct: number; benchmarkPct: number | null }> {
  if (points.length < 2) return [];
  const buckets = new Map<string, Array<(typeof points)[number]>>();
  for (const pt of points) {
    const y = Number(pt.date.slice(0, 4));
    const m = Number(pt.date.slice(5, 7));
    const key = mode === 'calendar' ? `${y}` : `FY${m < 4 ? y : y + 1}`;
    const list = buckets.get(key) || [];
    list.push(pt);
    buckets.set(key, list);
  }
  const out: Array<{ label: string; returnPct: number; benchmarkPct: number | null }> = [];
  for (const [label, arr] of buckets.entries()) {
    if (arr.length < 2) continue;
    const fundRets = arr.slice(1).map((x) => x.ret);
    const benchRets = arr.slice(1).map((x) => x.br);
    out.push({
      label,
      returnPct: compound(fundRets) * 100,
      benchmarkPct: hasBenchmark ? compound(benchRets) * 100 : null,
    });
  }
  return out;
}

export function computeMfPerformanceAndRisk(
  fundPoints: MutualFundNavPoint[],
  benchmarkPoints?: Array<{ date: string; value: number }>,
  riskFreeRatePct = 6.5,
): MfPerformanceSummary {
  const hasBenchmark = Boolean(benchmarkPoints && benchmarkPoints.length > 1);
  const { aligned } = synchronizeSeries(fundPoints, hasBenchmark ? benchmarkPoints : undefined);

  if (aligned.length < 2) {
    return {
      fromDate: aligned[0]?.date ?? null,
      toDate: aligned.at(-1)?.date ?? null,
      observations: aligned.length,
      startNav: aligned[0]?.value ?? null,
      endNav: aligned.at(-1)?.value ?? null,
      absoluteReturnPct: null,
      cagrPct: null,
      isAnnualized: false,
      benchmarkReturnPct: null,
      excessReturnPp: null,
      maxDrawdownPct: null,
      maxRecoveryDays: null,
      bestPeriod: null,
      worstPeriod: null,
      calendarYearReturns: [],
      financialYearReturns: [],
      riskMetrics: null,
    };
  }

  const linked = link(aligned);
  const first = linked[0];
  const last = linked[linked.length - 1];
  const elapsedDays = Math.max(1, (Date.parse(last.date) - Date.parse(first.date)) / day);
  const years = elapsedDays / 365.25;
  const absRet = (last.wealth - 1) * 100;
  const cagr = years >= 1 ? (Math.pow(last.wealth, 1 / years) - 1) * 100 : null;
  const benchRet = hasBenchmark ? (last.relative - 1) * 100 : null;
  const benchCagr =
    hasBenchmark && years >= 1 ? (Math.pow(last.relative, 1 / years) - 1) * 100 : null;
  const excessPp =
    hasBenchmark && benchRet != null
      ? years >= 1 && cagr != null && benchCagr != null
        ? cagr - benchCagr
        : absRet - benchRet
      : null;

  const ddEpisodes = episodes(linked);
  const worstEpisode = ddEpisodes[0] || null;
  const maxRecoveryDays =
    worstEpisode && worstEpisode.recovery !== 'Open'
      ? Math.round(worstEpisode.duration)
      : worstEpisode
        ? Math.round(worstEpisode.duration)
        : 0;

  const calendarRaw = buildPeriodicReturns(linked, hasBenchmark, 'calendar');
  const fyRaw = buildPeriodicReturns(linked, hasBenchmark, 'fy');
  const sortedYears = [...calendarRaw].sort((a, b) => b.returnPct - a.returnPct);

  // Use actual observation frequency (~252 trading days/yr for EOD NAV vs weekly/monthly)
  const obsPerYear = Math.min(260, Math.max(12, Math.round((linked.length - 1) / Math.max(years, 0.1))));
  const aRets = linked.slice(1).map((x) => x.ret);
  const bRets = linked.slice(1).map((x) => (hasBenchmark ? x.br : 0));
  const rf = riskFreeRatePct / 100;
  const r = risk(aRets, bRets, rf, obsPerYear);
  const toPctOrNull = (v: number | undefined) => (v != null && Number.isFinite(v) ? v * 100 : null);
  const toNumOrNull = (v: number | undefined) => (v != null && Number.isFinite(v) ? v : null);

  const trackingDifferencePp =
    hasBenchmark && cagr != null && benchCagr != null
      ? cagr - benchCagr
      : hasBenchmark && benchRet != null
        ? absRet - benchRet
        : null;

  return {
    fromDate: first.date,
    toDate: last.date,
    observations: linked.length,
    startNav: first.value,
    endNav: last.value,
    absoluteReturnPct: absRet,
    cagrPct: cagr,
    isAnnualized: years >= 1,
    benchmarkReturnPct: years >= 1 && benchCagr != null ? benchCagr : benchRet,
    excessReturnPp: excessPp,
    maxDrawdownPct: worstEpisode ? worstEpisode.depth * 100 : 0,
    maxRecoveryDays,
    bestPeriod: sortedYears[0] ? { label: sortedYears[0].label, returnPct: sortedYears[0].returnPct } : null,
    worstPeriod: sortedYears.at(-1)
      ? { label: sortedYears.at(-1)!.label, returnPct: sortedYears.at(-1)!.returnPct }
      : null,
    calendarYearReturns: calendarRaw.map((x) => ({
      year: x.label,
      returnPct: x.returnPct,
      benchmarkPct: x.benchmarkPct,
    })),
    financialYearReturns: fyRaw.map((x) => ({
      fy: x.label,
      returnPct: x.returnPct,
      benchmarkPct: x.benchmarkPct,
    })),
    riskMetrics: {
      annualizedVolPct: toPctOrNull(r.annual),
      downsideDevPct: toPctOrNull(r.down * Math.sqrt(obsPerYear)),
      sharpe: toNumOrNull(r.sharpe),
      sortino: toNumOrNull(r.sortino),
      beta: hasBenchmark ? toNumOrNull(r.beta) : null,
      annualAlphaPct: hasBenchmark ? toPctOrNull(r.annualAlpha) : null,
      informationRatio: hasBenchmark ? toNumOrNull(r.information) : null,
      trackingErrorPct: hasBenchmark ? toPctOrNull(r.tracking) : null,
      trackingDifferencePp,
      upsideCapturePct: hasBenchmark ? toPctOrNull(r.up) : null,
      downsideCapturePct: hasBenchmark ? toPctOrNull(r.downCapture) : null,
      correlation: hasBenchmark ? toNumOrNull(r.correlation) : null,
      var95Pct: toPctOrNull(r.var95?.[0]),
      var99Pct: toPctOrNull(r.var99?.[0]),
    },
  };
}

/* ── Rolling Return Analytics ───────────────────────────────────────────── */

export function computeRollingReturns(
  fundPoints: MutualFundNavPoint[],
  windowMonths: number,
  windowDays = 0,
  options?: {
    benchmarkPoints?: Array<{ date: string; value: number }>;
    thresholdPct?: number;
    label?: string;
  },
): RollingReturnStats {
  const thresholdPct = options?.thresholdPct ?? 12;
  const label =
    options?.label ||
    (windowMonths >= 12 && windowMonths % 12 === 0
      ? `${windowMonths / 12}Y`
      : windowMonths > 0
        ? `${windowMonths}M`
        : `${windowDays}D`);
  const hasBenchmark = Boolean(options?.benchmarkPoints && options.benchmarkPoints.length > 1);
  const sorted = [...fundPoints]
    .filter((p) => p.nav > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const benchMap = new Map<string, number>();
  if (hasBenchmark) {
    for (const b of options!.benchmarkPoints!) {
      if (b.value > 0) benchMap.set(b.date.slice(0, 10), b.value);
    }
  }

  const annualized = windowMonths > 12 || windowDays > 365;
  const points: RollingReturnPoint[] = [];

  // Two-pointer lookup for nearest trading date on or before target start date
  let j = 0;
  for (let i = 0; i < sorted.length; i++) {
    const endPt = sorted[i];
    const targetStart =
      windowMonths > 0
        ? shift(endPt.date, windowMonths)
        : iso(Date.parse(endPt.date) - windowDays * day);
    if (targetStart < sorted[0].date) continue;
    while (j + 1 < i && sorted[j + 1].date <= targetStart) j++;
    const startPt = sorted[j];
    const actualDays = (Date.parse(endPt.date) - Date.parse(startPt.date)) / day;
    const expectedDays = windowMonths > 0 ? windowMonths * 30.4375 : windowDays;
    if (actualDays < expectedDays * 0.85 || startPt.nav <= 0) continue;

    const power = annualized ? 365.25 / actualDays : 1;
    const fundRet = (Math.pow(endPt.nav / startPt.nav, power) - 1) * 100;

    let benchRet: number | null = null;
    if (hasBenchmark) {
      const bStart = benchMap.get(startPt.date);
      const bEnd = benchMap.get(endPt.date);
      if (bStart && bEnd && bStart > 0) {
        benchRet = (Math.pow(bEnd / bStart, power) - 1) * 100;
      }
    }
    points.push({
      date: endPt.date,
      startDate: startPt.date,
      fundReturnPct: fundRet,
      benchmarkReturnPct: benchRet,
      excessPp: benchRet != null ? fundRet - benchRet : null,
    });
  }

  if (points.length === 0) {
    return {
      windowLabel: label,
      windowMonths,
      windowDays,
      annualized,
      observationCount: 0,
      fromDate: null,
      toDate: null,
      meanPct: null,
      medianPct: null,
      maxPct: null,
      minPct: null,
      stdDevPct: null,
      positivePct: null,
      negativePct: null,
      benchmarkOutperformancePct: null,
      thresholdBeatPct: null,
      thresholdPct,
      points: [],
      histogram: [],
      methodologyNote:
        'Insufficient historical NAV coverage for the selected rolling window.',
    };
  }

  const vals = points.map((p) => p.fundReturnPct);
  const benchCompared = points.filter((p) => p.excessPp != null);
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  const bucketCount = 8;
  const span = Math.max(1, maxVal - minVal);
  const step = span / bucketCount;
  const histogram: RollingReturnBucket[] = Array.from({ length: bucketCount }, (_, idx) => {
    const lo = minVal + idx * step;
    const hi = idx === bucketCount - 1 ? maxVal + 0.0001 : lo + step;
    const count = vals.filter((v) => v >= lo && v < hi).length;
    return {
      label: `${lo.toFixed(1)}%`,
      minPct: lo,
      maxPct: hi,
      count,
      frequencyPct: (count / vals.length) * 100,
    };
  });

  return {
    windowLabel: label,
    windowMonths,
    windowDays,
    annualized,
    observationCount: points.length,
    fromDate: points[0].date,
    toDate: points[points.length - 1].date,
    meanPct: mean(vals),
    medianPct: median(vals),
    maxPct: maxVal,
    minPct: minVal,
    stdDevPct: sampleStdDev(vals),
    positivePct: (vals.filter((v) => v > 0).length / vals.length) * 100,
    negativePct: (vals.filter((v) => v < 0).length / vals.length) * 100,
    benchmarkOutperformancePct:
      benchCompared.length > 0
        ? (benchCompared.filter((p) => (p.excessPp ?? 0) > 0).length / benchCompared.length) * 100
        : null,
    thresholdBeatPct: (vals.filter((v) => v >= thresholdPct).length / vals.length) * 100,
    thresholdPct,
    points,
    histogram,
    methodologyNote: `Overlapping ${label} windows (${annualized ? 'annualized CAGR' : 'absolute return'}) across ${points.length} observations. Past return frequency is NOT a guaranteed future probability.`,
  };
}

/* ── Expense Ratio & Fee Drag Calculator ────────────────────────────────── */

/**
 * Documented periodic expense-accrual model:
 * - Gross monthly growth factor: g = (1 + R_gross)^(1/12)
 * - Monthly TER accrual deducted from closing portfolio value: f = TER / 12
 * - Exact identity: when TER = 0% and gross return = 10%, ₹1,00,000 grows to exactly ₹1,10,000 in 1 year.
 */
export function computeExpenseDrag(input: ExpenseDragInput): ExpenseDragResult {
  const years = Math.max(1, Math.min(40, Math.round(input.horizonYears)));
  const grossMonthlyFactor = Math.pow(1 + input.grossAnnualReturnPct / 100, 1 / 12);
  const stepUp = Math.max(0, input.annualStepUpPct) / 100;

  let grossVal = Math.max(0, input.initialInvestment);
  let directVal = grossVal;
  let regularVal = grossVal;
  let contributions = grossVal;
  let directExpenses = 0;
  let regularExpenses = 0;
  let currentSip = Math.max(0, input.monthlySip);
  const yearly: ExpenseDragYear[] = [];

  for (let yr = 1; yr <= years; yr++) {
    const sched = input.terSchedule
      ?.filter((s) => s.effectiveYear <= yr)
      .sort((a, b) => b.effectiveYear - a.effectiveYear)[0];
    const dTer = Math.max(0, sched ? sched.directTerPct : input.directTerPct) / 100;
    const rTer = Math.max(0, sched ? sched.regularTerPct : input.regularTerPct) / 100;
    const dMonthFee = dTer / 12;
    const rMonthFee = rTer / 12;

    for (let m = 0; m < 12; m++) {
      if (input.contributionTiming === 'beginning') {
        grossVal += currentSip;
        directVal += currentSip;
        regularVal += currentSip;
        contributions += currentSip;
      }

      grossVal *= grossMonthlyFactor;
      directVal *= grossMonthlyFactor;
      regularVal *= grossMonthlyFactor;

      const dFee = directVal * dMonthFee;
      const rFee = regularVal * rMonthFee;
      directVal -= dFee;
      regularVal -= rFee;
      directExpenses += dFee;
      regularExpenses += rFee;

      if (input.contributionTiming === 'end') {
        grossVal += currentSip;
        directVal += currentSip;
        regularVal += currentSip;
        contributions += currentSip;
      }
    }

    yearly.push({
      year: yr,
      contributions,
      grossValue: grossVal,
      directValue: directVal,
      regularValue: regularVal,
      directExpensesPaid: directExpenses,
      regularExpensesPaid: regularExpenses,
      directLostCompounding: Math.max(0, grossVal - directVal - directExpenses),
      regularLostCompounding: Math.max(0, grossVal - regularVal - regularExpenses),
      wealthGap: directVal - regularVal,
    });

    currentSip *= 1 + stepUp;
  }

  const effectiveAnnual = (terPct: number) => {
    if (contributions <= 0) return 0;
    const netFactor = grossMonthlyFactor * (1 - terPct / 100 / 12);
    return (Math.pow(netFactor, 12) - 1) * 100;
  };

  const directEff = effectiveAnnual(input.directTerPct);
  const regularEff = effectiveAnnual(input.regularTerPct);

  return {
    totalContributions: contributions,
    grossFinalValue: grossVal,
    directFinalValue: directVal,
    regularFinalValue: regularVal,
    directExpensesDeducted: directExpenses,
    regularExpensesDeducted: regularExpenses,
    directLostCompounding: Math.max(0, grossVal - directVal - directExpenses),
    regularLostCompounding: Math.max(0, grossVal - regularVal - regularExpenses),
    wealthDifference: directVal - regularVal,
    directEffectiveAnnualReturnPct: directEff,
    regularEffectiveAnnualReturnPct: regularEff,
    annualImpactGapPct: directEff - regularEff,
    yearly,
    methodologyNote:
      'Hypothetical projection using monthly compounding of gross return minus monthly TER/12 expense accrual. Actual future returns and future expense ratios will vary.',
  };
}

/* ── Fund-Focused SIP Analysis (reuses XIRR & recurring cash flows) ────── */

export function computeHistoricalSipAnalysis(params: {
  navPoints: MutualFundNavPoint[];
  benchmarkPoints?: Array<{ date: string; value: number }>;
  startDate: string;
  endDate: string;
  frequency: 'Weekly' | 'Monthly' | 'Quarterly';
  lumpSum?: number;
  sipAmount: number;
  annualStepUpPct?: number;
  stampDutyPct?: number; // Indian MF stamp duty defaults 0.005% when requested; 0 for fee-free fixture tests
  skipDates?: string[];
  pauseRanges?: Array<{ from: string; to: string }>;
  partialRedemptions?: Array<{ date: string; pct: number }>;
}): SipAnalysisSummary {
  const navAsc = [...params.navPoints]
    .filter((p) => p.nav > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (navAsc.length === 0) {
    return {
      totalInstallments: 0,
      totalInvested: 0,
      totalRedeemed: 0,
      totalCharges: 0,
      unitsAccumulated: 0,
      avgAcquisitionCost: null,
      latestNav: 0,
      latestNavDate: params.endDate,
      currentValue: 0,
      absoluteProfit: 0,
      absoluteReturnPct: null,
      xirrPct: null,
      benchmarkEquivalentValue: null,
      benchmarkXirrPct: null,
      maxDrawdownPct: null,
      installments: [],
      series: [],
    };
  }

  const eligible = navAsc.filter((p) => p.date >= params.startDate && p.date <= params.endDate);
  const latestPt = eligible.at(-1) || navAsc.at(-1)!;
  const skipSet = new Set(params.skipDates || []);
  const chargeRate = (params.stampDutyPct ?? 0) / 100;
  const stepUp = (params.annualStepUpPct ?? 0) / 100;

  const benchMap = new Map<string, number>();
  if (params.benchmarkPoints) {
    for (const b of params.benchmarkPoints) {
      if (b.value > 0) benchMap.set(b.date.slice(0, 10), b.value);
    }
  }

  const findNextNav = (targetDate: string) =>
    eligible.find((p) => p.date >= targetDate) || null;

  const scheduledEvents: Array<{ date: string; amount: number; kind: 'lump' | 'sip' | 'redeem'; redeemPct?: number }> = [];

  if ((params.lumpSum ?? 0) > 0) {
    scheduledEvents.push({ date: params.startDate, amount: params.lumpSum!, kind: 'lump' });
  }

  if (params.sipAmount > 0) {
    for (let i = 0; i < 600; i++) {
      const date =
        params.frequency === 'Weekly'
          ? iso(Date.parse(params.startDate) + i * 7 * day)
          : params.frequency === 'Quarterly'
            ? shift(params.startDate, -i * 3)
            : shift(params.startDate, -i);
      if (date > params.endDate) break;
      const years =
        Number(date.slice(0, 4)) -
        Number(params.startDate.slice(0, 4)) -
        Number(date.slice(5) < params.startDate.slice(5));
      const amt = params.sipAmount * Math.pow(1 + stepUp, Math.max(0, years));
      scheduledEvents.push({ date, amount: amt, kind: 'sip' });
    }
  }

  if (params.partialRedemptions) {
    for (const r of params.partialRedemptions) {
      if (r.pct > 0 && r.pct <= 100 && r.date >= params.startDate && r.date <= params.endDate) {
        scheduledEvents.push({ date: r.date, amount: 0, kind: 'redeem', redeemPct: r.pct });
      }
    }
  }

  scheduledEvents.sort((a, b) => a.date.localeCompare(b.date));

  let cumulativeUnits = 0;
  let cumulativeInvested = 0;
  let totalCharges = 0;
  let totalRedeemed = 0;
  let totalInstallments = 0;
  let benchUnits = 0;
  const flows: Array<{ date: string; amount: number; label: string; included: boolean }> = [];
  const benchFlows: Array<{ date: string; amount: number; label: string; included: boolean }> = [];
  const installments: SipInstallmentRow[] = [];
  let peakVal = 0;
  let maxDd = 0;

  for (const ev of scheduledEvents) {
    const isPaused = (params.pauseRanges || []).some((r) => ev.date >= r.from && ev.date <= r.to);
    const pt = findNextNav(ev.date);
    if (!pt) {
      if (ev.kind !== 'redeem') {
        installments.push({
          installmentNo: installments.length + 1,
          scheduledDate: ev.date,
          actualNavDate: '—',
          amount: ev.amount,
          nav: 0,
          charge: 0,
          netInvested: 0,
          units: 0,
          cumulativeUnits,
          cumulativeInvested,
          marketValue: cumulativeUnits * latestPt.nav,
          status: 'Missing NAV',
        });
      }
      continue;
    }

    if (ev.kind === 'redeem') {
      const redeemUnits = cumulativeUnits * ((ev.redeemPct || 0) / 100);
      const proceeds = redeemUnits * pt.nav;
      cumulativeUnits -= redeemUnits;
      totalRedeemed += proceeds;
      flows.push({ date: pt.date, amount: proceeds, label: 'Redemption', included: true });
      const bPrice = benchMap.get(pt.date);
      if (bPrice && benchUnits > 0) {
        const bu = benchUnits * ((ev.redeemPct || 0) / 100);
        benchUnits -= bu;
        benchFlows.push({ date: pt.date, amount: bu * bPrice, label: 'Benchmark', included: true });
      }
      installments.push({
        installmentNo: installments.length + 1,
        scheduledDate: ev.date,
        actualNavDate: pt.date,
        amount: -proceeds,
        nav: pt.nav,
        charge: 0,
        netInvested: -proceeds,
        units: -redeemUnits,
        cumulativeUnits,
        cumulativeInvested,
        marketValue: cumulativeUnits * pt.nav,
        status: 'Redemption',
      });
      continue;
    }

    if (ev.kind === 'sip' && (skipSet.has(ev.date) || isPaused)) {
      installments.push({
        installmentNo: installments.length + 1,
        scheduledDate: ev.date,
        actualNavDate: pt.date,
        amount: ev.amount,
        nav: pt.nav,
        charge: 0,
        netInvested: 0,
        units: 0,
        cumulativeUnits,
        cumulativeInvested,
        marketValue: cumulativeUnits * pt.nav,
        status: isPaused ? 'Paused' : 'Skipped',
      });
      continue;
    }

    const charge = ev.amount * chargeRate;
    const netInvested = ev.amount - charge;
    const units = netInvested / pt.nav;
    cumulativeUnits += units;
    cumulativeInvested += ev.amount;
    totalCharges += charge;
    totalInstallments += 1;

    flows.push({ date: pt.date, amount: -ev.amount, label: ev.kind === 'lump' ? 'Lump Sum' : 'SIP', included: true });
    const bPrice = benchMap.get(pt.date);
    if (bPrice) {
      benchUnits += ev.amount / bPrice;
      benchFlows.push({ date: pt.date, amount: -ev.amount, label: 'Benchmark', included: true });
    }

    const mv = cumulativeUnits * pt.nav;
    peakVal = Math.max(peakVal, mv);
    if (peakVal > 0) maxDd = Math.min(maxDd, (mv / peakVal - 1) * 100);

    installments.push({
      installmentNo: totalInstallments,
      scheduledDate: ev.date,
      actualNavDate: pt.date,
      amount: ev.amount,
      nav: pt.nav,
      charge,
      netInvested,
      units,
      cumulativeUnits,
      cumulativeInvested,
      marketValue: mv,
      status: 'Executed',
    });
  }

  const currentValue = cumulativeUnits * latestPt.nav;
  const absoluteProfit = currentValue + totalRedeemed - cumulativeInvested;
  const absoluteReturnPct =
    cumulativeInvested > 0 ? (absoluteProfit / cumulativeInvested) * 100 : null;

  flows.push({ date: latestPt.date, amount: currentValue, label: 'Current Value', included: true });
  const irrRes = flows.length >= 2 ? xirr(flows) : { rate: null };

  const lastBench = benchMap.get(latestPt.date);
  const benchmarkEquivalentValue =
    benchUnits > 0 && lastBench ? benchUnits * lastBench : null;
  let benchmarkXirrPct: number | null = null;
  if (benchmarkEquivalentValue != null && benchFlows.length >= 1) {
    benchFlows.push({
      date: latestPt.date,
      amount: benchmarkEquivalentValue,
      label: 'Benchmark Close',
      included: true,
    });
    const bIrr = xirr(benchFlows);
    benchmarkXirrPct = bIrr.rate != null ? bIrr.rate * 100 : null;
  }

  // Build value series aligned to installment dates for smooth charting
  const series = installments
    .filter((row) => row.actualNavDate !== '—')
    .map((row) => ({
      date: row.actualNavDate,
      invested: row.cumulativeInvested,
      value: row.marketValue,
      benchmark: null,
    }));

  return {
    totalInstallments,
    totalInvested: cumulativeInvested,
    totalRedeemed,
    totalCharges,
    unitsAccumulated: cumulativeUnits,
    avgAcquisitionCost: cumulativeUnits > 0 ? cumulativeInvested / cumulativeUnits : null,
    latestNav: latestPt.nav,
    latestNavDate: latestPt.date,
    currentValue,
    absoluteProfit,
    absoluteReturnPct,
    xirrPct: irrRes.rate != null ? irrRes.rate * 100 : null,
    benchmarkEquivalentValue,
    benchmarkXirrPct,
    maxDrawdownPct: peakVal > 0 ? maxDd : null,
    installments,
    series,
  };
}

/* ── Direct vs Regular Historical Comparison ────────────────────────────── */

export function compareDirectVsRegularHistorical(params: {
  directScheme: { id: string; name: string; latestNav: number | null; navDate: string | null; terPct: number | null };
  regularScheme: { id: string; name: string; latestNav: number | null; navDate: string | null; terPct: number | null };
  directNavPoints: MutualFundNavPoint[];
  regularNavPoints: MutualFundNavPoint[];
  initialInvestment: number;
  monthlySip: number;
  startDate?: string;
  endDate?: string;
}): DirectVsRegularComparisonResult {
  const warnings: string[] = [];
  const synced = synchronizeSeries(
    params.directNavPoints,
    params.regularNavPoints.map((p) => ({ date: p.date, value: p.nav })),
  );
  const fromDate = params.startDate && synced.fromDate && params.startDate > synced.fromDate
    ? params.startDate
    : synced.fromDate;
  const toDate = params.endDate && synced.toDate && params.endDate < synced.toDate
    ? params.endDate
    : synced.toDate;

  const switchDisclosure =
    'Switching from a Regular plan to a Direct plan triggers a redemption and fresh purchase, which may incur exit loads and capital gains tax. Consult a qualified advisor before switching.';

  if (!fromDate || !toDate || synced.aligned.length < 2) {
    return {
      directScheme: params.directScheme,
      regularScheme: params.regularScheme,
      fromDate: null,
      toDate: null,
      totalContributions: 0,
      directFinalValue: null,
      regularFinalValue: null,
      directGain: null,
      regularGain: null,
      directXirrPct: null,
      regularXirrPct: null,
      directAnnualizedPct: null,
      regularAnnualizedPct: null,
      wealthDifference: null,
      cagrDiffPp: null,
      isHistorical: true,
      warnings: ['Insufficient overlapping historical NAV dates to compare Direct and Regular plans.'],
      switchDisclosure,
    };
  }

  const directPts = synced.aligned.map((m) => ({ date: m.date, nav: m.value }));
  const regularPts = synced.aligned.map((m) => ({ date: m.date, nav: m.index }));

  // Historical NAVs already embed TER daily — NEVER deduct expense ratios again!
  const directSip = computeHistoricalSipAnalysis({
    navPoints: directPts,
    startDate: fromDate,
    endDate: toDate,
    frequency: 'Monthly',
    lumpSum: params.initialInvestment,
    sipAmount: params.monthlySip,
    stampDutyPct: 0,
  });
  const regularSip = computeHistoricalSipAnalysis({
    navPoints: regularPts,
    startDate: fromDate,
    endDate: toDate,
    frequency: 'Monthly',
    lumpSum: params.initialInvestment,
    sipAmount: params.monthlySip,
    stampDutyPct: 0,
  });

  const years = Math.max(0.01, (Date.parse(toDate) - Date.parse(fromDate)) / (365.25 * day));
  const dCagr = (Math.pow(directPts.at(-1)!.nav / directPts[0].nav, 1 / years) - 1) * 100;
  const rCagr = (Math.pow(regularPts.at(-1)!.nav / regularPts[0].nav, 1 / years) - 1) * 100;

  if (synced.droppedFundCount > 0 || synced.droppedBenchmarkCount > 0) {
    warnings.push(
      `Compared strictly on ${synced.syncedCount} synchronized NAV dates to avoid date-mismatch distortion.`,
    );
  }
  warnings.push(
    'Observed differences reflect actual net NAVs (expense ratios are already deducted inside NAVs and are not double-counted). Small residuals may arise from rounding or cash-flow timing.',
  );

  return {
    directScheme: params.directScheme,
    regularScheme: params.regularScheme,
    fromDate,
    toDate,
    totalContributions: directSip.totalInvested,
    directFinalValue: directSip.currentValue,
    regularFinalValue: regularSip.currentValue,
    directGain: directSip.absoluteProfit,
    regularGain: regularSip.absoluteProfit,
    directXirrPct: directSip.xirrPct,
    regularXirrPct: regularSip.xirrPct,
    directAnnualizedPct: years >= 1 ? dCagr : null,
    regularAnnualizedPct: years >= 1 ? rCagr : null,
    wealthDifference: directSip.currentValue - regularSip.currentValue,
    cagrDiffPp: years >= 1 ? dCagr - rCagr : null,
    isHistorical: true,
    warnings,
    switchDisclosure,
  };
}
