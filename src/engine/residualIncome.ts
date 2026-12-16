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
import { buildOverrideKey } from './dcf';
import { clampNumber, computeCostOfEquity } from './wacc';

/**
 * Detects whether an equity belongs to Financial Services / Banking / NBFC / Insurance
 * and requires Residual Income (Excess Return) valuation instead of standard FCFF.
 */
export function isFinancialInstitution(ticker: TickerProfile): boolean {
  const sector = ticker.sector.toLowerCase();
  const industry = ticker.industry.toLowerCase();
  const financialKeywords = [
    'financial services',
    'financial',
    'bank',
    'nbfc',
    'insurance',
    'capital markets',
    'credit services',
  ];
  return financialKeywords.some(
    (kw) => sector.includes(kw) || industry.includes(kw),
  );
}

/**
 * Residual Income / Excess Return Model for Banks, NBFCs & Insurers:
 * - Cost of Equity (Ke) = Rf + Beta * ERP
 * - Excess Return_t = (ROE - Ke) * Beginning Book Value_t
 * - Intrinsic Equity Value = Current Book Value + Sum(PV of Excess Returns) + PV of Terminal Excess Return
 */
export function runResidualIncomeModel(
  ticker: TickerProfile,
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  overrides: ScheduleOverrides = {},
): ValuationResult {
  const computedKe = computeCostOfEquity(waccInputs);
  const effectiveKe = assumptions.useCustomWacc
    ? clampNumber(assumptions.waccOverride, 1.0, 35.0)
    : computedKe;

  const keDec = effectiveKe / 100;
  const roeDec = clampNumber(assumptions.roe, 1.0, 45.0) / 100;
  const retentionDec = clampNumber(assumptions.retentionRatio, 0, 100) / 100;
  const tgDec = assumptions.terminalGrowth / 100;
  const horizon = assumptions.horizonYears;

  const rows: ForecastRow[] = [];
  let prevEndingBook = Math.max(1, ticker.currentBookValue);
  let cumulativePv = 0;

  for (let i = 0; i < horizon; i++) {
    const bvKey = buildOverrideKey(i, 'bookValue');
    const niKey = buildOverrideKey(i, 'netIncome');

    const beginningBookValue =
      overrides[bvKey] !== undefined ? Math.max(0, overrides[bvKey]) : prevEndingBook;
    const netIncome =
      overrides[niKey] !== undefined ? overrides[niKey] : beginningBookValue * roeDec;

    const equityCharge = beginningBookValue * keDec;
    const excessReturn = netIncome - equityCharge;
    const discountFactor = 1 / Math.pow(1 + keDec, i + 1);
    const pvExcessReturn = excessReturn * discountFactor;
    cumulativePv += pvExcessReturn;

    const endingBookValue = beginningBookValue + netIncome * retentionDec;

    rows.push({
      yearIndex: i,
      label: `Y${i + 1}`,
      revenue: netIncome / Math.max(0.05, roeDec) * 0.45,
      ebit: netIncome / Math.max(0.4, 1 - assumptions.taxRate / 100),
      nopat: netIncome,
      da: 0,
      capex: 0,
      nwcChange: 0,
      fcff: excessReturn,
      discountFactor,
      pvFcff: pvExcessReturn,
      cumulativePv,
      beginningBookValue,
      netIncome,
      equityCharge,
      excessReturn,
      pvExcessReturn,
      endingBookValue,
    });

    prevEndingBook = endingBookValue;
  }

  const lastRow = rows[rows.length - 1];
  const isConvergent = effectiveKe > assumptions.terminalGrowth;

  let terminalExcessReturn = 0;
  if (assumptions.terminalMethod === 'multiple') {
    // Exit P/B multiple excess over terminal book value
    const terminalBook = lastRow.endingBookValue;
    const terminalPremium = Math.max(0, assumptions.exitMultiple * 0.25) * terminalBook;
    terminalExcessReturn = terminalPremium;
  } else {
    const spread = Math.max(keDec - tgDec, 0.0025);
    terminalExcessReturn = (lastRow.excessReturn * (1 + tgDec)) / spread;
  }

  const pvTerminalExcessReturn =
    isConvergent || assumptions.terminalMethod === 'multiple'
      ? terminalExcessReturn * lastRow.discountFactor
      : 0;

  const equityValue =
    ticker.currentBookValue + cumulativePv + pvTerminalExcessReturn;

  const safeShares = Math.max(ticker.dilutedShares, 0.0001);
  const intrinsicPerShare = Math.max(0, equityValue / safeShares);
  const upsidePct =
    ticker.spotPrice > 0
      ? ((intrinsicPerShare - ticker.spotPrice) / ticker.spotPrice) * 100
      : 0;

  const impliedPb =
    ticker.currentBookValue > 0 ? equityValue / ticker.currentBookValue : 0;

  const totalIntrinsicPool = Math.max(1, Math.abs(equityValue));
  const tvShareOfEvPct = (pvTerminalExcessReturn / totalIntrinsicPool) * 100;

  const bridge: EvEquityBridge = {
    pvExplicit: cumulativePv,
    pvTerminal: pvTerminalExcessReturn,
    enterpriseValue: equityValue,
    cashAndInvestments: 0,
    totalDebt: 0,
    minorityInterest: 0,
    preferredStock: 0,
    equityValue,
    dilutedShares: ticker.dilutedShares,
    intrinsicPerShare,
    currentBookValue: ticker.currentBookValue,
    pvExcessReturnsSum: cumulativePv,
    pvTerminalExcessReturn,
  };

  const sensitivity = buildResidualIncomeSensitivity(
    ticker,
    assumptions,
    effectiveKe,
    rows,
  );

  return {
    methodology: 'residual_income',
    costOfEquity: effectiveKe,
    wacc: effectiveKe,
    effectiveDiscountRate: effectiveKe,
    rows,
    bridge,
    upsidePct,
    impliedExitEvEbitda: impliedPb,
    impliedPb,
    diagnostics: {
      tvShareOfEvPct,
      isTvHighRisk: tvShareOfEvPct > 85,
      isConvergent: assumptions.terminalMethod === 'multiple' ? true : isConvergent,
      methodology: 'residual_income',
      isFinancialSector: true,
      guardrailNote: !isConvergent && assumptions.terminalMethod === 'gordon'
        ? 'Terminal growth (g) meets or exceeds Cost of Equity (Ke) — Residual Income terminal value diverges.'
        : 'Bank / NBFC Accounting Guardrail: Standard FCFF disabled because debt is raw material. Switched to Excess Return (Residual Income) Engine.',
    },
    sensitivity,
  };
}

function buildResidualIncomeSensitivity(
  ticker: TickerProfile,
  assumptions: DcfAssumptions,
  baseKe: number,
  baseRows: ForecastRow[],
): SensitivityMatrix {
  const stepK = 0.5;
  const stepTg = 0.5;

  const waccAxis = [-2, -1, 0, 1, 2].map((k) =>
    Number(clampNumber(baseKe + k * stepK, 2.0, 30.0).toFixed(2)),
  );
  const tgAxis = [-2, -1, 0, 1, 2].map((k) =>
    Number(clampNumber(assumptions.terminalGrowth + k * stepTg, 0.0, 12.0).toFixed(2)),
  );

  const safeShares = Math.max(ticker.dilutedShares, 0.0001);
  const rawPrices: number[][] = [];
  let minPrice = Infinity;
  let maxPrice = -Infinity;
  let peakUpside = -Infinity;
  let peakCoord: [number, number] = [2, 2];

  for (let r = 0; r < 5; r++) {
    rawPrices[r] = [];
    const tgDec = tgAxis[r] / 100;
    for (let c = 0; c < 5; c++) {
      const keDec = waccAxis[c] / 100;
      if (keDec <= tgDec) {
        rawPrices[r][c] = NaN;
        continue;
      }

      let pvSum = 0;
      let lastExcess = 0;
      for (let i = 0; i < baseRows.length; i++) {
        const er = baseRows[i].netIncome - baseRows[i].beginningBookValue * keDec;
        pvSum += er / Math.pow(1 + keDec, i + 1);
        lastExcess = er;
      }
      const terminalEr = (lastExcess * (1 + tgDec)) / (keDec - tgDec);
      const pvTerminal = terminalEr / Math.pow(1 + keDec, baseRows.length);
      const eq = ticker.currentBookValue + pvSum + pvTerminal;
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
