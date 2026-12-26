import { D } from '../portfolio/model';
import { xirr, type Flow } from '../portfolio/xirr';

export interface IncomeForecastAssumptions {
  horizonYears: number; // e.g., 1, 3, 5, 10
  startingAnnualRunRate: number;
  confirmedUpcomingYear1: number; // already-announced upcoming payouts (excluded from run-rate extrapolation!)
  dividendGrowthPct: number;
  additionalAnnualInvestment: number;
  reinvestDividends: boolean;
  expectedReinvestmentYieldPct: number;
  inflationPct: number;
  withholdingTaxPct: number;
}

export interface ForecastYearPoint {
  year: number;
  grossAnnualIncome: number;
  netAnnualIncome: number;
  realNetAnnualIncome: number;
  monthlyEquivalent: number;
  cumulativeNetIncome: number;
  reinvestmentIncrement: number;
  capitalAdded: number;
}

export interface ForecastScenarioOutput {
  label: 'Conservative' | 'Base' | 'Optimistic';
  dividendGrowthPct: number;
  years: ForecastYearPoint[];
  year1Net: number;
  finalYearNet: number;
  finalYearRealNet: number;
  cumulativeNet: number;
  totalReinvestmentIncrement: number;
}

/**
 * Projects future passive income strictly separating confirmed Year 1 payouts
 * from historical run-rate extrapolation (zero double-counting).
 */
export function runPassiveIncomeForecast(
  base: IncomeForecastAssumptions,
): ForecastScenarioOutput[] {
  const scenarios: Array<{ label: ForecastScenarioOutput['label']; growthDelta: number; yieldDelta: number }> = [
    { label: 'Conservative', growthDelta: -2.5, yieldDelta: -0.5 },
    { label: 'Base', growthDelta: 0, yieldDelta: 0 },
    { label: 'Optimistic', growthDelta: 2.5, yieldDelta: 0.5 },
  ];

  const yearsCount = Math.max(1, Math.min(20, Math.round(base.horizonYears)));

  return scenarios.map((sc) => {
    const g = Math.max(-20, base.dividendGrowthPct + sc.growthDelta) / 100;
    const rYield = Math.max(0, base.expectedReinvestmentYieldPct + sc.yieldDelta) / 100;
    const tax = Math.max(0, Math.min(60, base.withholdingTaxPct)) / 100;
    const infl = Math.max(0, base.inflationPct) / 100;

    // Year 1 unconfirmed run-rate subtracts already-confirmed upcoming payouts to avoid double-counting
    const unconfirmedBase = Math.max(0, base.startingAnnualRunRate - base.confirmedUpcomingYear1);
    let recurringBaseGross = unconfirmedBase;
    let reinvestmentBaseGross = 0;
    let cumulativeNet = 0;
    let totalReinvInc = 0;
    let addedCapTotal = 0;
    const years: ForecastYearPoint[] = [];

    for (let y = 1; y <= yearsCount; y++) {
      const confirmedThisYear = y === 1 ? base.confirmedUpcomingYear1 : 0;
      const organicGross =
        y === 1
          ? unconfirmedBase + confirmedThisYear
          : (recurringBaseGross + (y === 2 ? base.confirmedUpcomingYear1 : 0)) * (1 + g);
      if (y === 2) {
        recurringBaseGross = (unconfirmedBase + base.confirmedUpcomingYear1) * (1 + g);
      } else if (y > 2) {
        recurringBaseGross = recurringBaseGross * (1 + g);
      }

      addedCapTotal += base.additionalAnnualInvestment;
      const addedCapIncome = addedCapTotal * rYield;
      const grossAnnual = organicGross + addedCapIncome + (base.reinvestDividends ? reinvestmentBaseGross : 0);
      const netAnnual = grossAnnual * (1 - tax);
      const realNet = netAnnual / Math.pow(1 + infl, y);
      cumulativeNet += netAnnual;

      const reinvIncThisYear = base.reinvestDividends ? reinvestmentBaseGross * (1 - tax) : 0;
      totalReinvInc += reinvIncThisYear;

      if (base.reinvestDividends) {
        reinvestmentBaseGross += netAnnual * rYield;
      }

      years.push({
        year: y,
        grossAnnualIncome: Number(grossAnnual.toFixed(2)),
        netAnnualIncome: Number(netAnnual.toFixed(2)),
        realNetAnnualIncome: Number(realNet.toFixed(2)),
        monthlyEquivalent: Number((netAnnual / 12).toFixed(2)),
        cumulativeNetIncome: Number(cumulativeNet.toFixed(2)),
        reinvestmentIncrement: Number(reinvIncThisYear.toFixed(2)),
        capitalAdded: base.additionalAnnualInvestment,
      });
    }

    return {
      label: sc.label,
      dividendGrowthPct: Number((g * 100).toFixed(1)),
      years,
      year1Net: years[0]?.netAnnualIncome ?? 0,
      finalYearNet: years.at(-1)?.netAnnualIncome ?? 0,
      finalYearRealNet: years.at(-1)?.realNetAnnualIncome ?? 0,
      cumulativeNet: Number(cumulativeNet.toFixed(2)),
      totalReinvestmentIncrement: Number(totalReinvInc.toFixed(2)),
    };
  });
}

export interface DripEventInput {
  paymentDate: string;
  dividendPerShare: number;
  reinvestmentPrice: number;
}

export interface DripStrategyResult {
  mode: 'cash' | 'reinvest_same' | 'reinvest_other' | 'accumulate_cash';
  label: string;
  initialUnits: number;
  additionalUnits: number;
  totalDividendsReceived: number;
  totalDividendsReinvested: number;
  residualCash: number;
  endingValue: number;
  incrementalWealth: number;
  totalReturnPct: number;
  xirrPct: number | null;
  timeline: Array<{ date: string; value: number }>;
}

/**
 * Deterministic Dividend Reinvestment (DRIP) simulator supporting whole-share
 * residual cash preservation, transaction fees, exact payment dates, and
 * 4-way strategy comparison without double-counting dividends.
 */
export function simulateDripComparison(params: {
  startDate: string;
  endDate: string;
  initialInvestment: number;
  initialPrice: number;
  endingPrice: number;
  events: DripEventInput[];
  allowFractional: boolean;
  feePct?: number;
  otherAnnualReturnPct?: number;
  otherDividendYieldPct?: number;
}): DripStrategyResult[] {
  const {
    startDate,
    endDate,
    initialInvestment,
    initialPrice,
    endingPrice,
    events,
    allowFractional,
    feePct = 0,
    otherAnnualReturnPct = 8,
  } = params;

  const sortedEvents = [...events].sort((a, b) => a.paymentDate.localeCompare(b.paymentDate));
  const initialUnitsD = allowFractional
    ? new D(initialInvestment).div(initialPrice)
    : new D(initialInvestment).div(initialPrice).floor();
  const initialSpent = initialUnitsD.times(initialPrice);
  const startResidual = new D(initialInvestment).minus(initialSpent);

  function runSingle(mode: DripStrategyResult['mode'], label: string): DripStrategyResult {
    let units = initialUnitsD;
    let cash = startResidual;
    let otherValue = new D(0);
    let totalDivReceived = new D(0);
    let totalDivReinvested = new D(0);
    let additionalUnits = new D(0);
    let lastDate = startDate;
    const timeline: Array<{ date: string; value: number }> = [
      { date: startDate, value: Number(new D(initialInvestment).toFixed(2)) },
    ];
    const flows: Flow[] = [
      { date: startDate, amount: -initialInvestment, label: 'Initial investment', included: true },
    ];

    for (const ev of sortedEvents) {
      if (ev.paymentDate < startDate || ev.paymentDate > endDate) continue;
      const dtDays = Math.max(0, (Date.parse(ev.paymentDate) - Date.parse(lastDate)) / 86400000);
      if (mode === 'reinvest_other' && otherValue.gt(0) && dtDays > 0) {
        otherValue = otherValue.times(Math.pow(1 + otherAnnualReturnPct / 100, dtDays / 365));
      }
      lastDate = ev.paymentDate;

      const divAmt = units.times(ev.dividendPerShare);
      if (divAmt.lte(0)) continue;
      totalDivReceived = totalDivReceived.plus(divAmt);

      if (mode === 'cash') {
        flows.push({ date: ev.paymentDate, amount: Number(divAmt.toFixed(2)), label: 'Dividend cash', included: true });
      } else if (mode === 'accumulate_cash') {
        cash = cash.plus(divAmt);
      } else if (mode === 'reinvest_same') {
        cash = cash.plus(divAmt);
        const effPrice = new D(ev.reinvestmentPrice).times(1 + feePct / 100);
        if (effPrice.gt(0)) {
          const buyQty = allowFractional ? cash.div(effPrice) : cash.div(effPrice).floor();
          if (buyQty.gt(0)) {
            const spent = buyQty.times(effPrice);
            cash = cash.minus(spent);
            units = units.plus(buyQty);
            additionalUnits = additionalUnits.plus(buyQty);
            totalDivReinvested = totalDivReinvested.plus(spent);
          }
        }
      } else if (mode === 'reinvest_other') {
        const net = divAmt.times(1 - feePct / 100);
        otherValue = otherValue.plus(net);
        totalDivReinvested = totalDivReinvested.plus(net);
      }

      const eqVal = units.times(ev.reinvestmentPrice).plus(cash).plus(otherValue);
      timeline.push({ date: ev.paymentDate, value: Number(eqVal.toFixed(2)) });
    }

    if (mode === 'reinvest_other' && otherValue.gt(0)) {
      const dtDays = Math.max(0, (Date.parse(endDate) - Date.parse(lastDate)) / 86400000);
      if (dtDays > 0) {
        otherValue = otherValue.times(Math.pow(1 + otherAnnualReturnPct / 100, dtDays / 365));
      }
    }

    const endingEquity = units.times(endingPrice);
    const endingTotal = endingEquity.plus(cash).plus(otherValue).plus(mode === 'cash' ? totalDivReceived : 0);
    const terminalForXirr = mode === 'cash' ? endingEquity.plus(cash) : endingTotal;
    flows.push({ date: endDate, amount: Number(terminalForXirr.toFixed(2)), label: 'Ending value', included: true });

    const xirrRes = xirr(flows);
    const endValNum = Number(endingTotal.toFixed(2));
    timeline.push({ date: endDate, value: endValNum });

    return {
      mode,
      label,
      initialUnits: Number(initialUnitsD.toFixed(allowFractional ? 4 : 0)),
      additionalUnits: Number(additionalUnits.toFixed(allowFractional ? 4 : 0)),
      totalDividendsReceived: Number(totalDivReceived.toFixed(2)),
      totalDividendsReinvested: Number(totalDivReinvested.toFixed(2)),
      residualCash: Number(cash.toFixed(2)),
      endingValue: endValNum,
      incrementalWealth: 0, // filled below vs cash
      totalReturnPct: Number((((endValNum - initialInvestment) / initialInvestment) * 100).toFixed(2)),
      xirrPct: xirrRes.rate !== null ? Number((xirrRes.rate * 100).toFixed(2)) : null,
      timeline,
    };
  }

  const results: DripStrategyResult[] = [
    runSingle('cash', 'Receive as Cash'),
    runSingle('reinvest_same', 'Reinvest Same Security'),
    runSingle('reinvest_other', 'Reinvest Other Instrument'),
    runSingle('accumulate_cash', 'Accumulate as Portfolio Cash'),
  ];

  const cashBaseline = results[0].endingValue;
  return results.map((r) => ({
    ...r,
    incrementalWealth: Number((r.endingValue - cashBaseline).toFixed(2)),
  }));
}

export interface IncomeGoalProgress {
  targetMonthly: number;
  targetAnnual: number;
  inflationAdjustedAnnualTarget: number;
  currentMonthlyEquivalent: number;
  currentAnnualIncome: number;
  remainingAnnualGap: number;
  progressPct: number;
  requiredCapital: number | null;
  inflationAdjustedRequiredCapital: number | null;
}

/**
 * Computes required capital under user-selected yield assumption:
 * Required Capital = Target Annual Income / (Assumed Annual Yield / 100)
 */
export function evaluateIncomeGoal(params: {
  targetMonthlyIncome: number;
  assumedAnnualYieldPct: number;
  currentTrailingAnnualIncome: number;
  inflationPct?: number;
  horizonYears?: number;
}): IncomeGoalProgress {
  const {
    targetMonthlyIncome,
    assumedAnnualYieldPct,
    currentTrailingAnnualIncome,
    inflationPct = 0,
    horizonYears = 0,
  } = params;

  const targetAnnual = Number(new D(targetMonthlyIncome).times(12).toFixed(2));
  const inflFactor = horizonYears > 0 && inflationPct > 0 ? Math.pow(1 + inflationPct / 100, horizonYears) : 1;
  const inflAdjustedAnnual = Number(new D(targetAnnual).times(inflFactor).toFixed(2));
  const remainingAnnualGap = Math.max(0, Number(new D(targetAnnual).minus(currentTrailingAnnualIncome).toFixed(2)));
  const progressPct = targetAnnual > 0 ? Number(Math.min(100, (currentTrailingAnnualIncome / targetAnnual) * 100).toFixed(1)) : 0;

  const yieldFrac = assumedAnnualYieldPct / 100;
  const requiredCapital = yieldFrac > 0 ? Number(new D(targetAnnual).div(yieldFrac).toFixed(2)) : null;
  const inflReqCap = yieldFrac > 0 ? Number(new D(inflAdjustedAnnual).div(yieldFrac).toFixed(2)) : null;

  return {
    targetMonthly: targetMonthlyIncome,
    targetAnnual,
    inflationAdjustedAnnualTarget: inflAdjustedAnnual,
    currentMonthlyEquivalent: Number((currentTrailingAnnualIncome / 12).toFixed(2)),
    currentAnnualIncome: Number(currentTrailingAnnualIncome.toFixed(2)),
    remainingAnnualGap,
    progressPct,
    requiredCapital,
    inflationAdjustedRequiredCapital: inflReqCap,
  };
}
