import type { WaccInputs } from '../types/valuation';

/**
 * Computes Cost of Equity (CAPM) and Bottom-Up WACC in percentage points (e.g. 10.8 means 10.8%).
 */
export function computeCostOfEquity(inputs: WaccInputs): number {
  const ke = inputs.riskFreeRate + inputs.beta * inputs.equityRiskPremium;
  return clampNumber(ke, 1.0, 35.0);
}

export function computeBottomUpWacc(inputs: WaccInputs, effectiveTaxRatePct: number): {
  costOfEquity: number;
  afterTaxCostOfDebt: number;
  equityWeight: number;
  debtWeight: number;
  wacc: number;
} {
  const costOfEquity = computeCostOfEquity(inputs);
  const taxRate = clampNumber(effectiveTaxRatePct, 0, 60) / 100;
  const debtWeight = clampNumber(inputs.debtToCapitalWeight, 0, 95) / 100;
  const equityWeight = 1 - debtWeight;
  const afterTaxCostOfDebt = clampNumber(inputs.preTaxCostOfDebt, 0, 30) * (1 - taxRate);

  const wacc = equityWeight * costOfEquity + debtWeight * afterTaxCostOfDebt;

  return {
    costOfEquity,
    afterTaxCostOfDebt,
    equityWeight: equityWeight * 100,
    debtWeight: debtWeight * 100,
    wacc: clampNumber(wacc, 1.0, 35.0),
  };
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}
