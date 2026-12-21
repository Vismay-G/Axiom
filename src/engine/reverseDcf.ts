import type {
  DcfAssumptions,
  HistoricalYear,
  ReverseDcfResult,
  ReverseDcfTrajectoryPoint,
  ScheduleOverrides,
  TickerProfile,
  WaccInputs,
} from '../types/valuation';
import {
  buildOverrideDisclosure,
  resolveEffectiveDiscountRate,
} from './analysisHelpers';
import { isFinancialInstitution } from './residualIncome';
import { evaluateTicker, formatMoney, isEtfOrFund } from './valuation';

export interface ReverseDcfOptions {
  targetPriceOverride?: number | null;
}

const FCFF_MIN_GROWTH = -35.0;
const FCFF_MAX_GROWTH = 60.0;
const RI_MIN_ROE = 1.0;
const RI_MAX_ROE = 45.0;

function isAnnualRow(row: HistoricalYear): boolean {
  if (!row || !row.year) return false;
  const label = row.year.trim();
  return !(/\bQ[1-4]\b/i.test(label) || /^\d{4}Q[1-4]$/i.test(label));
}

function computeHistoricalBenchmark(
  ticker: TickerProfile,
  isBank: boolean,
): {
  annualRows: HistoricalYear[];
  cagrPct: number | null;
  yearsSpan: number | null;
  label: string;
} {
  const annualRows = ticker.historical.filter(isAnnualRow);
  if (isBank) {
    const validRoes = annualRows
      .filter((r) => r.bookValue > 0 && Number.isFinite(r.netIncome))
      .map((r) => (r.netIncome / r.bookValue) * 100);
    if (validRoes.length === 0) {
      return {
        annualRows,
        cagrPct: null,
        yearsSpan: null,
        label: 'Historical Avg ROE',
      };
    }
    const avg = validRoes.reduce((s, v) => s + v, 0) / validRoes.length;
    return {
      annualRows,
      cagrPct: avg,
      yearsSpan: validRoes.length,
      label: `Historical Avg ROE (${validRoes.length}Y)`,
    };
  }

  const positiveRevRows = annualRows.filter((r) => r.revenue > 0);
  if (positiveRevRows.length < 2) {
    return {
      annualRows,
      cagrPct: null,
      yearsSpan: null,
      label: 'Historical Revenue CAGR',
    };
  }
  const first = positiveRevRows[0];
  const last = positiveRevRows[positiveRevRows.length - 1];
  const span = positiveRevRows.length - 1;
  const cagr = (Math.pow(last.revenue / first.revenue, 1 / span) - 1) * 100;
  return {
    annualRows,
    cagrPct: Number.isFinite(cagr) ? cagr : null,
    yearsSpan: span,
    label: `Historical Revenue CAGR (${span}Y)`,
  };
}

function buildTrajectory(
  annualRows: HistoricalYear[],
  baseRows: { label: string; revenue: number; endingBookValue: number }[],
  impliedRows: { label: string; revenue: number; endingBookValue: number }[] | null,
  isBank: boolean,
): ReverseDcfTrajectoryPoint[] {
  const points: ReverseDcfTrajectoryPoint[] = [];

  annualRows.forEach((row) => {
    const val = isBank ? row.bookValue : row.revenue;
    points.push({
      label: row.year,
      kind: 'historical',
      historicalValue: val,
      baseValue: null,
      impliedValue: null,
    });
  });

  // Connect last historical point cleanly to projections on chart
  const lastHist = annualRows[annualRows.length - 1];
  if (lastHist && points.length > 0) {
    const anchor = isBank ? lastHist.bookValue : lastHist.revenue;
    points[points.length - 1] = {
      ...points[points.length - 1],
      baseValue: anchor,
      impliedValue: impliedRows ? anchor : null,
    };
  }

  baseRows.forEach((row, idx) => {
    const baseVal = isBank ? row.endingBookValue : row.revenue;
    const impliedVal = impliedRows?.[idx]
      ? isBank
        ? impliedRows[idx].endingBookValue
        : impliedRows[idx].revenue
      : null;
    points.push({
      label: row.label,
      kind: 'projected',
      historicalValue: null,
      baseValue: baseVal,
      impliedValue: impliedVal,
    });
  });

  return points;
}

/**
 * Bounded numerical solver (multi-interval bracket scan + Brent/bisection hybrid)
 * reusing the primary valuation engine as single source of truth.
 */
export function solveReverseDcf(
  ticker: TickerProfile,
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  overrides: ScheduleOverrides = {},
  options: ReverseDcfOptions = {},
): ReverseDcfResult {
  const isEtf = isEtfOrFund(ticker);
  const isBank = !isEtf && isFinancialInstitution(ticker);
  const methodology = isBank ? 'residual_income' : 'fcff';
  const solvedDriver = isBank ? 'roe' : 'revenueGrowth';
  const solvedMetricLabel = isBank
    ? 'Market-Implied ROE'
    : 'Market-Implied Revenue Growth';
  const impliedTerminalMetricLabel = isBank
    ? `Implied Year-${assumptions.horizonYears} Book Value`
    : `Implied Year-${assumptions.horizonYears} Revenue`;

  const rawTarget =
    options.targetPriceOverride !== undefined &&
    options.targetPriceOverride !== null &&
    Number.isFinite(options.targetPriceOverride)
      ? options.targetPriceOverride
      : ticker.spotPrice;

  const baseEval = evaluateTicker(ticker, assumptions, waccInputs, overrides);
  const baseForecastRatePct = isBank ? assumptions.roe : assumptions.revenueGrowth;
  const hist = computeHistoricalBenchmark(ticker, isBank);
  const effectiveRate = resolveEffectiveDiscountRate(
    assumptions,
    waccInputs,
    methodology,
  );
  const overrideDisclosure = buildOverrideDisclosure(overrides);

  const emptyTrajectory = buildTrajectory(
    hist.annualRows,
    baseEval.rows,
    null,
    isBank,
  );

  if (isEtf) {
    return {
      methodology,
      solvedDriver,
      solvedMetricLabel,
      solvedRatePct: null,
      status: 'not_applicable',
      statusMessage:
        'Reverse DCF is not applicable to ETFs or Mutual Funds because they do not generate corporate free cash flows.',
      targetPrice: rawTarget,
      spotPrice: ticker.spotPrice,
      historicalCagrPct: hist.cagrPct,
      historicalCagrYears: hist.yearsSpan,
      historicalMetricLabel: hist.label,
      baseForecastRatePct,
      diffVsBasePp: null,
      diffVsHistoricalPp: null,
      impliedTerminalMetric: null,
      impliedTerminalMetricLabel,
      reconstructedPrice: null,
      pricingResidual: null,
      pricingResidualPct: null,
      isMonotonic: true,
      isEconomicallyExtreme: false,
      extremeNote: null,
      overrideDisclosure: null,
      candidateRoots: [],
      trajectory: [],
      narrative:
        'Reverse DCF requires an operating company or financial institution with share-level cash flow or book equity data.',
    };
  }

  if (
    rawTarget <= 0 ||
    ticker.dilutedShares <= 0 ||
    (!isBank && ticker.ltmRevenue <= 0) ||
    (isBank && ticker.currentBookValue <= 0)
  ) {
    return {
      methodology,
      solvedDriver,
      solvedMetricLabel,
      solvedRatePct: null,
      status: 'invalid_inputs',
      statusMessage:
        'A positive target share price, share count, and positive base revenue/book value are required to solve Reverse DCF.',
      targetPrice: rawTarget,
      spotPrice: ticker.spotPrice,
      historicalCagrPct: hist.cagrPct,
      historicalCagrYears: hist.yearsSpan,
      historicalMetricLabel: hist.label,
      baseForecastRatePct,
      diffVsBasePp: null,
      diffVsHistoricalPp: null,
      impliedTerminalMetric: null,
      impliedTerminalMetricLabel,
      reconstructedPrice: null,
      pricingResidual: null,
      pricingResidualPct: null,
      isMonotonic: false,
      isEconomicallyExtreme: false,
      extremeNote: null,
      overrideDisclosure,
      candidateRoots: [],
      trajectory: emptyTrajectory,
      narrative:
        'Implied growth cannot be solved until valid share price and baseline financial data are available.',
    };
  }

  if (
    assumptions.terminalMethod === 'gordon' &&
    effectiveRate <= assumptions.terminalGrowth
  ) {
    const rateLabel = isBank ? 'Cost of Equity (Ke)' : 'WACC';
    return {
      methodology,
      solvedDriver,
      solvedMetricLabel,
      solvedRatePct: null,
      status: 'non_convergent',
      statusMessage: `${rateLabel} (${effectiveRate.toFixed(2)}%) must be strictly greater than Terminal Growth (${assumptions.terminalGrowth.toFixed(2)}%) under Gordon Growth.`,
      targetPrice: rawTarget,
      spotPrice: ticker.spotPrice,
      historicalCagrPct: hist.cagrPct,
      historicalCagrYears: hist.yearsSpan,
      historicalMetricLabel: hist.label,
      baseForecastRatePct,
      diffVsBasePp: null,
      diffVsHistoricalPp: null,
      impliedTerminalMetric: null,
      impliedTerminalMetricLabel,
      reconstructedPrice: null,
      pricingResidual: null,
      pricingResidualPct: null,
      isMonotonic: false,
      isEconomicallyExtreme: false,
      extremeNote: null,
      overrideDisclosure,
      candidateRoots: [],
      trajectory: emptyTrajectory,
      narrative:
        'Terminal value diverges because perpetual growth meets or exceeds the discount rate. Lower terminal growth or raise the discount rate to solve.',
    };
  }

  const minBound = isBank ? RI_MIN_ROE : FCFF_MIN_GROWTH;
  const maxBound = isBank ? RI_MAX_ROE : FCFF_MAX_GROWTH;

  const evalAtRate = (ratePct: number) => {
    const nextAssump: DcfAssumptions = isBank
      ? { ...assumptions, roe: ratePct }
      : { ...assumptions, revenueGrowth: ratePct };
    return evaluateTicker(ticker, nextAssump, waccInputs, overrides);
  };

  // Sample grid across bounded domain to detect non-monotonicity and multiple roots
  const steps = isBank ? 88 : 95;
  const grid: Array<{ x: number; price: number; err: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const x = minBound + ((maxBound - minBound) * i) / steps;
    const price = evalAtRate(x).bridge.intrinsicPerShare;
    grid.push({ x, price, err: price - rawTarget });
  }

  let hasUp = false;
  let hasDown = false;
  for (let i = 1; i < grid.length; i++) {
    const diff = grid[i].price - grid[i - 1].price;
    if (diff > 1e-5) hasUp = true;
    if (diff < -1e-5) hasDown = true;
  }
  const isMonotonic = !(hasUp && hasDown);

  const allEqual = grid.every(
    (g) => Math.abs(g.price - grid[0].price) < 1e-6,
  );
  if (allEqual) {
    return {
      methodology,
      solvedDriver,
      solvedMetricLabel,
      solvedRatePct: null,
      status: 'invalid_inputs',
      statusMessage: isBank
        ? 'Valuation does not respond to ROE changes under current schedule overrides or inputs.'
        : 'Valuation does not respond to revenue growth changes (e.g., manual schedule overrides lock all forecast years or EBIT margin/cash flow margin is zero).',
      targetPrice: rawTarget,
      spotPrice: ticker.spotPrice,
      historicalCagrPct: hist.cagrPct,
      historicalCagrYears: hist.yearsSpan,
      historicalMetricLabel: hist.label,
      baseForecastRatePct,
      diffVsBasePp: null,
      diffVsHistoricalPp: null,
      impliedTerminalMetric: null,
      impliedTerminalMetricLabel,
      reconstructedPrice: null,
      pricingResidual: null,
      pricingResidualPct: null,
      isMonotonic: true,
      isEconomicallyExtreme: false,
      extremeNote: null,
      overrideDisclosure,
      candidateRoots: [],
      trajectory: emptyTrajectory,
      narrative:
        'Under the active assumptions or schedule overrides, changing the growth driver does not alter implied share value.',
    };
  }

  const tol = Math.max(1e-4, rawTarget * 1e-5);
  const roots: number[] = [];

  const pushUniqueRoot = (candidate: number) => {
    const err = Math.abs(evalAtRate(candidate).bridge.intrinsicPerShare - rawTarget);
    if (err > Math.max(0.05, rawTarget * 0.002)) return;
    if (!roots.some((r) => Math.abs(r - candidate) < 0.05)) {
      roots.push(candidate);
    }
  };

  for (let i = 0; i < grid.length - 1; i++) {
    const g0 = grid[i];
    const g1 = grid[i + 1];

    if (Math.abs(g0.err) <= tol) {
      pushUniqueRoot(g0.x);
      continue;
    }

    if (g0.err * g1.err < 0) {
      let lo = g0.x;
      let hi = g1.x;
      let fLo = g0.err;

      for (let iter = 0; iter < 64; iter++) {
        const mid = 0.5 * (lo + hi);
        const fMid = evalAtRate(mid).bridge.intrinsicPerShare - rawTarget;
        if (Math.abs(fMid) <= tol || Math.abs(hi - lo) < 1e-7) {
          lo = mid;
          hi = mid;
          break;
        }
        if (fLo * fMid <= 0) {
          hi = mid;
        } else {
          lo = mid;
          fLo = fMid;
        }
      }

      pushUniqueRoot(0.5 * (lo + hi));
    }
  }

  if (Math.abs(grid[grid.length - 1].err) <= tol) {
    pushUniqueRoot(grid[grid.length - 1].x);
  }

  if (roots.length === 0) {
    const maxObserved = Math.max(...grid.map((g) => g.price));
    const minObserved = Math.min(...grid.map((g) => g.price));
    const sym = ticker.currencySymbol;

    if (maxObserved < rawTarget) {
      return {
        methodology,
        solvedDriver,
        solvedMetricLabel,
        solvedRatePct: null,
        status: 'impossible_above_max',
        statusMessage: `Target price (${formatMoney(rawTarget, sym)}) exceeds the highest modeled value (${formatMoney(maxObserved, sym)}) within ${minBound}%–${maxBound}% bounds.`,
        targetPrice: rawTarget,
        spotPrice: ticker.spotPrice,
        historicalCagrPct: hist.cagrPct,
        historicalCagrYears: hist.yearsSpan,
        historicalMetricLabel: hist.label,
        baseForecastRatePct,
        diffVsBasePp: null,
        diffVsHistoricalPp: null,
        impliedTerminalMetric: null,
        impliedTerminalMetricLabel,
        reconstructedPrice: null,
        pricingResidual: null,
        pricingResidualPct: null,
        isMonotonic,
        isEconomicallyExtreme: false,
        extremeNote: null,
        overrideDisclosure,
        candidateRoots: [],
        trajectory: emptyTrajectory,
        narrative: isBank
          ? `Even at ${maxBound.toFixed(0)}% sustained ROE, implied bank value reaches ${formatMoney(maxObserved, sym)} versus target ${formatMoney(rawTarget, sym)}.`
          : `Even at ${maxBound.toFixed(0)}% annual revenue growth over ${assumptions.horizonYears} years, modeled fair value peaks at ${formatMoney(maxObserved, sym)} versus ${formatMoney(rawTarget, sym)}.`,
      };
    }

    return {
      methodology,
      solvedDriver,
      solvedMetricLabel,
      solvedRatePct: null,
      status: 'impossible_below_min',
      statusMessage: `Target price (${formatMoney(rawTarget, sym)}) sits below the lowest modeled floor (${formatMoney(minObserved, sym)}) within ${minBound}%–${maxBound}% bounds.`,
      targetPrice: rawTarget,
      spotPrice: ticker.spotPrice,
      historicalCagrPct: hist.cagrPct,
      historicalCagrYears: hist.yearsSpan,
      historicalMetricLabel: hist.label,
      baseForecastRatePct,
      diffVsBasePp: null,
      diffVsHistoricalPp: null,
      impliedTerminalMetric: null,
      impliedTerminalMetricLabel,
      reconstructedPrice: null,
      pricingResidual: null,
      pricingResidualPct: null,
      isMonotonic,
      isEconomicallyExtreme: false,
      extremeNote: null,
      overrideDisclosure,
      candidateRoots: [],
      trajectory: emptyTrajectory,
      narrative: isBank
        ? `Current book equity and terminal assumptions keep implied value at or above ${formatMoney(minObserved, sym)}, above the ${formatMoney(rawTarget, sym)} target.`
        : `Existing net cash or lower-bound cash flows keep implied value at or above ${formatMoney(minObserved, sym)}, above the ${formatMoney(rawTarget, sym)} target.`,
    };
  }

  if (roots.length > 1) {
    const formattedRoots = roots.map((r) => `${r.toFixed(2)}%`).join(' and ');
    return {
      methodology,
      solvedDriver,
      solvedMetricLabel,
      solvedRatePct: null,
      status: 'ambiguous_multiple',
      statusMessage: `Non-monotonic cash flows produce multiple solutions (${formattedRoots}) that match ${formatMoney(rawTarget, ticker.currencySymbol)}. Adjust reinvestment or margin assumptions to isolate a unique root.`,
      targetPrice: rawTarget,
      spotPrice: ticker.spotPrice,
      historicalCagrPct: hist.cagrPct,
      historicalCagrYears: hist.yearsSpan,
      historicalMetricLabel: hist.label,
      baseForecastRatePct,
      diffVsBasePp: null,
      diffVsHistoricalPp: null,
      impliedTerminalMetric: null,
      impliedTerminalMetricLabel,
      reconstructedPrice: null,
      pricingResidual: null,
      pricingResidualPct: null,
      isMonotonic: false,
      isEconomicallyExtreme: false,
      extremeNote: null,
      overrideDisclosure,
      candidateRoots: roots.map((r) => Number(r.toFixed(3))),
      trajectory: emptyTrajectory,
      narrative: `Because working capital or negative cash flow margins make value non-monotonic in growth, multiple rates (${formattedRoots}) solve for the same price.`,
    };
  }

  const solvedRate = roots[0];
  const solvedEval = evalAtRate(solvedRate);
  const reconstructedPrice = solvedEval.bridge.intrinsicPerShare;
  const pricingResidual = reconstructedPrice - rawTarget;
  const pricingResidualPct =
    rawTarget > 0 ? (pricingResidual / rawTarget) * 100 : 0;

  const lastRow = solvedEval.rows[solvedEval.rows.length - 1];
  const impliedTerminalMetric = lastRow
    ? isBank
      ? lastRow.endingBookValue
      : lastRow.revenue
    : null;

  const diffVsBasePp = solvedRate - baseForecastRatePct;
  const diffVsHistoricalPp =
    hist.cagrPct !== null ? solvedRate - hist.cagrPct : null;

  const isEconomicallyExtreme = isBank
    ? solvedRate > 32 || solvedRate < 4
    : solvedRate > 30 || solvedRate < -10;
  const extremeNote = isEconomicallyExtreme
    ? isBank
      ? `Implied ROE of ${solvedRate.toFixed(1)}% lies outside typical long-run banking bands (4%–32%).`
      : `Implied growth of ${solvedRate.toFixed(1)}%/yr over ${assumptions.horizonYears} years is aggressive relative to typical corporate compounding.`
    : null;

  const trajectory = buildTrajectory(
    hist.annualRows,
    baseEval.rows,
    solvedEval.rows,
    isBank,
  );

  const isSpotTarget = Math.abs(rawTarget - ticker.spotPrice) < 0.01;
  const pricePhrase = isSpotTarget
    ? 'At the current market price'
    : `At the target price of ${formatMoney(rawTarget, ticker.currencySymbol)}`;

  const horizonWord =
    assumptions.horizonYears === 5 ? 'five years' : 'ten years';

  let narrative: string;
  if (isBank) {
    narrative =
      hist.cagrPct !== null
        ? `${pricePhrase}, investors are pricing in a ${solvedRate.toFixed(1)}% sustained ROE over the next ${horizonWord}, compared with a historical average ROE of ${hist.cagrPct.toFixed(1)}%.`
        : `${pricePhrase}, investors are pricing in a ${solvedRate.toFixed(1)}% sustained ROE over the next ${horizonWord}.`;
  } else {
    narrative =
      hist.cagrPct !== null
        ? `${pricePhrase}, investors are pricing in ${solvedRate.toFixed(1)}% annual revenue growth over the next ${horizonWord}, compared with historical growth of ${hist.cagrPct.toFixed(1)}%.`
        : `${pricePhrase}, investors are pricing in ${solvedRate.toFixed(1)}% annual revenue growth over the next ${horizonWord}, compared with your ${baseForecastRatePct.toFixed(1)}% Base Case assumption.`;
  }

  return {
    methodology,
    solvedDriver,
    solvedMetricLabel,
    solvedRatePct: Number(solvedRate.toFixed(6)),
    status: 'solved',
    statusMessage: 'Converged cleanly to a unique market-implied rate.',
    targetPrice: rawTarget,
    spotPrice: ticker.spotPrice,
    historicalCagrPct: hist.cagrPct,
    historicalCagrYears: hist.yearsSpan,
    historicalMetricLabel: hist.label,
    baseForecastRatePct,
    diffVsBasePp,
    diffVsHistoricalPp,
    impliedTerminalMetric,
    impliedTerminalMetricLabel,
    reconstructedPrice,
    pricingResidual,
    pricingResidualPct,
    isMonotonic,
    isEconomicallyExtreme,
    extremeNote,
    overrideDisclosure,
    candidateRoots: [Number(solvedRate.toFixed(3))],
    trajectory,
    narrative,
  };
}
