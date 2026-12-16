import type {
  DcfAssumptions,
  EvEquityBridge,
  ForecastRow,
  ScheduleOverrides,
  SensitivityCell,
  SensitivityMatrix,
  TickerProfile,
  ValuationResult,
  WaccInputs,
} from '../types/valuation';
import { clampNumber, computeBottomUpWacc } from './wacc';

export function buildOverrideKey(yearIndex: number, field: string): string {
  return `${yearIndex}:${field}`;
}

export function runCorporateDcf(
  ticker: TickerProfile,
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  overrides: ScheduleOverrides = {},
): ValuationResult {
  const { costOfEquity, wacc: computedWacc } = computeBottomUpWacc(
    waccInputs,
    assumptions.taxRate,
  );
  const effectiveWacc = assumptions.useCustomWacc
    ? clampNumber(assumptions.waccOverride, 1.0, 35.0)
    : computedWacc;

  const discountRateDec = effectiveWacc / 100;
  const growthDec = assumptions.revenueGrowth / 100;
  const marginDec = assumptions.ebitMargin / 100;
  const taxDec = clampNumber(assumptions.taxRate, 0, 60) / 100;
  const daDec = assumptions.daPctRev / 100;
  const capexDec = assumptions.capexPctRev / 100;
  const nwcDec = assumptions.nwcPctDeltaRev / 100;
  const tgDec = assumptions.terminalGrowth / 100;

  const horizon = assumptions.horizonYears;
  const rows: ForecastRow[] = [];

  let prevRevenue = ticker.ltmRevenue;
  let cumulativePv = 0;

  for (let i = 0; i < horizon; i++) {
    const revKey = buildOverrideKey(i, 'revenue');
    const ebitKey = buildOverrideKey(i, 'ebit');
    const daKey = buildOverrideKey(i, 'da');
    const capexKey = buildOverrideKey(i, 'capex');
    const nwcKey = buildOverrideKey(i, 'nwcChange');

    const revenue =
      overrides[revKey] !== undefined
        ? Math.max(0, overrides[revKey])
        : prevRevenue * (1 + growthDec);
    const deltaRev = revenue - prevRevenue;

    const ebit =
      overrides[ebitKey] !== undefined ? overrides[ebitKey] : revenue * marginDec;
    const nopat = ebit * (1 - taxDec);
    const da = overrides[daKey] !== undefined ? overrides[daKey] : revenue * daDec;
    const capex =
      overrides[capexKey] !== undefined ? overrides[capexKey] : revenue * capexDec;
    const nwcChange =
      overrides[nwcKey] !== undefined ? overrides[nwcKey] : deltaRev * nwcDec;

    // FCFF = NOPAT + D&A - CapEx - dNWC
    const fcff = nopat + da - capex - nwcChange;
    const discountFactor = 1 / Math.pow(1 + discountRateDec, i + 1);
    const pvFcff = fcff * discountFactor;
    cumulativePv += pvFcff;

    rows.push({
      yearIndex: i,
      label: `Y${i + 1}`,
      revenue,
      ebit,
      nopat,
      da,
      capex,
      nwcChange,
      fcff,
      discountFactor,
      pvFcff,
      cumulativePv,
      beginningBookValue: 0,
      netIncome: 0,
      equityCharge: 0,
      excessReturn: 0,
      pvExcessReturn: 0,
      endingBookValue: 0,
    });

    prevRevenue = revenue;
  }

  const lastRow = rows[rows.length - 1];
  const isConvergent = effectiveWacc > assumptions.terminalGrowth;

  let terminalValue = 0;
  if (assumptions.terminalMethod === 'multiple') {
    const terminalEbitda = Math.max(0, lastRow.ebit + lastRow.da);
    terminalValue = terminalEbitda * assumptions.exitMultiple;
  } else {
    // Gordon Growth: FCFF_n * (1 + g) / (WACC - g)
    const spread = Math.max(discountRateDec - tgDec, 0.0025);
    terminalValue = (lastRow.fcff * (1 + tgDec)) / spread;
  }

  const pvExplicit = cumulativePv;
  const pvTerminal = isConvergent || assumptions.terminalMethod === 'multiple'
    ? terminalValue * lastRow.discountFactor
    : 0;

  const enterpriseValue = pvExplicit + pvTerminal;
  const equityValue =
    enterpriseValue +
    ticker.cashAndInvestments -
    ticker.totalDebt -
    ticker.minorityInterest -
    ticker.preferredStock;

  const safeShares = Math.max(ticker.dilutedShares, 0.0001);
  const intrinsicPerShare = Math.max(0, equityValue / safeShares);
  const upsidePct =
    ticker.spotPrice > 0 ? ((intrinsicPerShare - ticker.spotPrice) / ticker.spotPrice) * 100 : 0;

  const terminalEbitda = Math.max(0.0001, lastRow.ebit + lastRow.da);
  const impliedExitEvEbitda =
    assumptions.terminalMethod === 'multiple'
      ? assumptions.exitMultiple
      : terminalValue / terminalEbitda;

  const tvShareOfEvPct =
    enterpriseValue > 0 ? (pvTerminal / enterpriseValue) * 100 : 0;

  const bridge: EvEquityBridge = {
    pvExplicit,
    pvTerminal,
    enterpriseValue,
    cashAndInvestments: ticker.cashAndInvestments,
    totalDebt: ticker.totalDebt,
    minorityInterest: ticker.minorityInterest,
    preferredStock: ticker.preferredStock,
    equityValue,
    dilutedShares: ticker.dilutedShares,
    intrinsicPerShare,
    currentBookValue: ticker.currentBookValue,
    pvExcessReturnsSum: 0,
    pvTerminalExcessReturn: 0,
  };

  const sensitivity = buildCorporateSensitivity(
    ticker,
    assumptions,
    effectiveWacc,
    rows,
  );

  return {
    methodology: 'fcff',
    costOfEquity,
    wacc: effectiveWacc,
    effectiveDiscountRate: effectiveWacc,
    rows,
    bridge,
    upsidePct,
    impliedExitEvEbitda,
    impliedPb: ticker.currentBookValue > 0 ? equityValue / ticker.currentBookValue : 0,
    diagnostics: {
      tvShareOfEvPct,
      isTvHighRisk: tvShareOfEvPct > 85,
      isConvergent: assumptions.terminalMethod === 'multiple' ? true : isConvergent,
      methodology: 'fcff',
      isFinancialSector: false,
      guardrailNote: !isConvergent && assumptions.terminalMethod === 'gordon'
        ? 'Terminal growth rate (g) meets or exceeds WACC — Gordon Growth model does not converge.'
        : tvShareOfEvPct > 85
          ? 'Terminal Value represents >85% of Enterprise Value — valuation is highly sensitive to long-term assumptions.'
          : 'Standard Unlevered FCFF engine active. All accounting and convergence checks passed.',
    },
    sensitivity,
  };
}

function buildCorporateSensitivity(
  ticker: TickerProfile,
  assumptions: DcfAssumptions,
  baseWacc: number,
  baseRows: ForecastRow[],
): SensitivityMatrix {
  const stepW = 0.5;
  const stepTg = 0.5;

  const waccAxis = [-2, -1, 0, 1, 2].map((k) =>
    Number(clampNumber(baseWacc + k * stepW, 2.0, 30.0).toFixed(2)),
  );
  const tgAxis = [-2, -1, 0, 1, 2].map((k) =>
    Number(clampNumber(assumptions.terminalGrowth + k * stepTg, 0.0, 12.0).toFixed(2)),
  );

  const safeShares = Math.max(ticker.dilutedShares, 0.0001);
  const lastRow = baseRows[baseRows.length - 1];

  const rawPrices: number[][] = [];
  let minPrice = Infinity;
  let maxPrice = -Infinity;
  let peakUpside = -Infinity;
  let peakCoord: [number, number] = [2, 2];

  for (let r = 0; r < 5; r++) {
    rawPrices[r] = [];
    const tgDec = tgAxis[r] / 100;
    for (let c = 0; c < 5; c++) {
      const wDec = waccAxis[c] / 100;
      if (wDec <= tgDec) {
        rawPrices[r][c] = NaN;
        continue;
      }

      let pvExp = 0;
      for (let i = 0; i < baseRows.length; i++) {
        pvExp += baseRows[i].fcff / Math.pow(1 + wDec, i + 1);
      }
      const tv = (lastRow.fcff * (1 + tgDec)) / (wDec - tgDec);
      const pvTv = tv / Math.pow(1 + wDec, baseRows.length);
      const ev = pvExp + pvTv;
      const eq =
        ev +
        ticker.cashAndInvestments -
        ticker.totalDebt -
        ticker.minorityInterest -
        ticker.preferredStock;
      const price = Math.max(0, eq / safeShares);

      rawPrices[r][c] = price;
      if (price < minPrice) minPrice = price;
      if (price > maxPrice) maxPrice = price;

      const up = ticker.spotPrice > 0 ? ((price - ticker.spotPrice) / ticker.spotPrice) * 100 : 0;
      if (up > peakUpside) {
        peakUpside = up;
        peakCoord = [r, c];
      }
    }
  }

  if (!Number.isFinite(minPrice)) minPrice = 0;
  if (!Number.isFinite(maxPrice)) maxPrice = 0;
  const span = Math.max(maxPrice - minPrice, 1e-6);

  const cells: SensitivityCell[][] = [];
  for (let r = 0; r < 5; r++) {
    cells[r] = [];
    for (let c = 0; c < 5; c++) {
      const price = rawPrices[r][c];
      const isInvalid = !Number.isFinite(price);
      const isCurrent = r === 2 && c === 2;
      const isPeakUpside = r === peakCoord[0] && c === peakCoord[1];
      const upsidePct =
        !isInvalid && ticker.spotPrice > 0
          ? ((price - ticker.spotPrice) / ticker.spotPrice) * 100
          : 0;

      let luminanceStep: 0 | 1 | 2 | 3 | 4 = 0;
      if (!isInvalid) {
        const norm = (price - minPrice) / span;
        if (isCurrent || isPeakUpside || norm >= 0.85) luminanceStep = 4;
        else if (norm >= 0.62) luminanceStep = 3;
        else if (norm >= 0.38) luminanceStep = 2;
        else if (norm >= 0.16) luminanceStep = 1;
        else luminanceStep = 0;
      }

      cells[r][c] = {
        wacc: waccAxis[c],
        terminalGrowth: tgAxis[r],
        intrinsicPerShare: isInvalid ? 0 : price,
        upsidePct,
        luminanceStep,
        isCurrent,
        isPeakUpside,
        isInvalid,
      };
    }
  }

  return {
    waccAxis,
    tgAxis,
    cells,
    minPrice,
    maxPrice,
  };
}
