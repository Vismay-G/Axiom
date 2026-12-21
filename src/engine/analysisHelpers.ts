import type {
  DcfAssumptions,
  ScheduleOverrides,
  SensitivityVariableKey,
  TickerProfile,
  ValuationMethodology,
  WaccInputs,
} from '../types/valuation';
import { isFinancialInstitution } from './residualIncome';
import { clampNumber, computeBottomUpWacc, computeCostOfEquity } from './wacc';

export interface SensitivityVariableMeta {
  key: SensitivityVariableKey;
  label: string;
  shortLabel: string;
  unit: '%' | 'x';
  min: number;
  max: number;
  defaultStep: number;
  defaultTornadoShock: number;
  decimals: number;
}

export function resolveEffectiveDiscountRate(
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  methodology: ValuationMethodology,
): number {
  if (assumptions.useCustomWacc) {
    return clampNumber(assumptions.waccOverride, 1.0, 35.0);
  }
  if (methodology === 'residual_income') {
    return computeCostOfEquity(waccInputs);
  }
  return computeBottomUpWacc(waccInputs, assumptions.taxRate).wacc;
}

export function getVariableMetaList(
  methodology: ValuationMethodology,
  terminalMethod: DcfAssumptions['terminalMethod'],
): SensitivityVariableMeta[] {
  const isBank = methodology === 'residual_income';
  const terminalVar: SensitivityVariableMeta =
    terminalMethod === 'multiple'
      ? {
          key: 'exitMultiple',
          label: isBank ? 'Exit P/B Multiple' : 'Exit EV/EBITDA Multiple',
          shortLabel: isBank ? 'Exit P/B' : 'Exit EV/EBITDA',
          unit: 'x',
          min: isBank ? 0.5 : 2.0,
          max: isBank ? 12.0 : 60.0,
          defaultStep: isBank ? 0.5 : 1.5,
          defaultTornadoShock: isBank ? 0.5 : 1.0,
          decimals: 1,
        }
      : {
          key: 'terminalGrowth',
          label: 'Terminal Growth Rate (g)',
          shortLabel: 'Terminal g',
          unit: '%',
          min: 0.0,
          max: 12.0,
          defaultStep: 0.5,
          defaultTornadoShock: 0.5,
          decimals: 1,
        };

  if (isBank) {
    return [
      {
        key: 'wacc',
        label: 'Cost of Equity (Ke)',
        shortLabel: 'Ke',
        unit: '%',
        min: 2.0,
        max: 30.0,
        defaultStep: 0.5,
        defaultTornadoShock: 1.0,
        decimals: 2,
      },
      terminalVar,
      {
        key: 'roe',
        label: 'Return on Equity (ROE)',
        shortLabel: 'ROE',
        unit: '%',
        min: 1.0,
        max: 45.0,
        defaultStep: 1.5,
        defaultTornadoShock: 2.0,
        decimals: 1,
      },
      {
        key: 'retentionRatio',
        label: 'Earnings Retention Ratio',
        shortLabel: 'Retention',
        unit: '%',
        min: 0.0,
        max: 98.0,
        defaultStep: 5.0,
        defaultTornadoShock: 5.0,
        decimals: 0,
      },
      {
        key: 'taxRate',
        label: 'Effective Tax Rate',
        shortLabel: 'Tax Rate',
        unit: '%',
        min: 0.0,
        max: 55.0,
        defaultStep: 2.0,
        defaultTornadoShock: 2.0,
        decimals: 1,
      },
    ];
  }

  return [
    {
      key: 'wacc',
      label: 'Discount Rate (WACC)',
      shortLabel: 'WACC',
      unit: '%',
      min: 2.0,
      max: 30.0,
      defaultStep: 0.5,
      defaultTornadoShock: 1.0,
      decimals: 2,
    },
    terminalVar,
    {
      key: 'revenueGrowth',
      label: 'Revenue Growth (CAGR)',
      shortLabel: 'Rev Growth',
      unit: '%',
      min: -20.0,
      max: 45.0,
      defaultStep: 1.5,
      defaultTornadoShock: 2.0,
      decimals: 1,
    },
    {
      key: 'ebitMargin',
      label: 'Operating Margin (EBIT)',
      shortLabel: 'EBIT Margin',
      unit: '%',
      min: 1.0,
      max: 75.0,
      defaultStep: 1.5,
      defaultTornadoShock: 2.0,
      decimals: 1,
    },
    {
      key: 'taxRate',
      label: 'Effective Tax Rate',
      shortLabel: 'Tax Rate',
      unit: '%',
      min: 0.0,
      max: 55.0,
      defaultStep: 2.0,
      defaultTornadoShock: 2.0,
      decimals: 1,
    },
    {
      key: 'capexPctRev',
      label: 'CapEx % of Revenue',
      shortLabel: 'CapEx % Rev',
      unit: '%',
      min: 0.0,
      max: 45.0,
      defaultStep: 1.0,
      defaultTornadoShock: 1.0,
      decimals: 1,
    },
    {
      key: 'daPctRev',
      label: 'D&A % of Revenue',
      shortLabel: 'D&A % Rev',
      unit: '%',
      min: 0.0,
      max: 30.0,
      defaultStep: 0.5,
      defaultTornadoShock: 0.5,
      decimals: 1,
    },
    {
      key: 'nwcPctDeltaRev',
      label: 'ΔNWC % of ΔRevenue',
      shortLabel: 'ΔNWC %',
      unit: '%',
      min: -20.0,
      max: 35.0,
      defaultStep: 1.0,
      defaultTornadoShock: 1.0,
      decimals: 1,
    },
  ];
}

export function getVariableValue(
  key: SensitivityVariableKey,
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  methodology: ValuationMethodology,
): number {
  if (key === 'wacc') {
    return resolveEffectiveDiscountRate(assumptions, waccInputs, methodology);
  }
  return assumptions[key];
}

export function applyVariableOverride(
  assumptions: DcfAssumptions,
  key: SensitivityVariableKey,
  value: number,
): DcfAssumptions {
  if (key === 'wacc') {
    return {
      ...assumptions,
      useCustomWacc: true,
      waccOverride: value,
    };
  }
  return {
    ...assumptions,
    [key]: value,
  };
}

export function validateAssumptionsForEvaluation(
  ticker: TickerProfile,
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
): string | null {
  const methodology: ValuationMethodology = isFinancialInstitution(ticker)
    ? 'residual_income'
    : 'fcff';
  const effectiveRate = resolveEffectiveDiscountRate(
    assumptions,
    waccInputs,
    methodology,
  );

  if (ticker.dilutedShares <= 0) {
    return 'Diluted shares outstanding must be greater than zero.';
  }
  if (methodology === 'fcff' && ticker.ltmRevenue <= 0) {
    return 'LTM revenue must be greater than zero for FCFF valuation.';
  }
  if (methodology === 'residual_income' && ticker.currentBookValue <= 0) {
    return 'Current book value must be greater than zero for Residual Income valuation.';
  }
  if (
    assumptions.terminalMethod === 'gordon' &&
    effectiveRate <= assumptions.terminalGrowth
  ) {
    const rateLabel = methodology === 'residual_income' ? 'Ke' : 'WACC';
    return `Terminal g (${assumptions.terminalGrowth.toFixed(2)}%) >= ${rateLabel} (${effectiveRate.toFixed(2)}%) — Gordon Growth diverges.`;
  }
  if (effectiveRate <= 0) {
    return 'Discount rate must be positive.';
  }
  return null;
}

export function buildOverrideDisclosure(overrides: ScheduleOverrides): string | null {
  const keys = Object.keys(overrides);
  if (keys.length === 0) return null;
  const count = keys.length;
  return `${count} manual forecast schedule override${count === 1 ? ' is' : 's are'} active. Manually pinned cells remain fixed while non-overridden years respond dynamically to analytical shocks.`;
}
