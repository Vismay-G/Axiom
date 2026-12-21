import type {
  DcfAssumptions,
  ScheduleOverrides,
  SensitivityVariableKey,
  TickerProfile,
  TornadoBarItem,
  TornadoResult,
  TornadoShockMap,
  ValuationMethodology,
  WaccInputs,
} from '../types/valuation';
import {
  applyVariableOverride,
  buildOverrideDisclosure,
  getVariableMetaList,
  getVariableValue,
  validateAssumptionsForEvaluation,
} from './analysisHelpers';
import { isFinancialInstitution } from './residualIncome';
import { evaluateTicker, formatMoney } from './valuation';

const DEFAULT_TORNADO_VARIABLES_FCFF: ReadonlyArray<SensitivityVariableKey> = [
  'wacc',
  'terminalGrowth',
  'exitMultiple',
  'revenueGrowth',
  'ebitMargin',
  'taxRate',
  'capexPctRev',
];

const DEFAULT_TORNADO_VARIABLES_RI: ReadonlyArray<SensitivityVariableKey> = [
  'wacc',
  'terminalGrowth',
  'exitMultiple',
  'roe',
  'retentionRatio',
  'taxRate',
];

export function getDefaultTornadoShocks(
  methodology: ValuationMethodology,
  terminalMethod: DcfAssumptions['terminalMethod'],
): TornadoShockMap {
  const metas = getVariableMetaList(methodology, terminalMethod);
  const allowed = new Set(
    methodology === 'residual_income'
      ? DEFAULT_TORNADO_VARIABLES_RI
      : DEFAULT_TORNADO_VARIABLES_FCFF,
  );
  const map: TornadoShockMap = {};
  for (const m of metas) {
    if (allowed.has(m.key)) {
      map[m.key] = m.defaultTornadoShock;
    }
  }
  return map;
}

export function computeTornadoAnalysis(
  ticker: TickerProfile,
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  overrides: ScheduleOverrides,
  customShocks: TornadoShockMap = {},
): TornadoResult {
  const methodology: ValuationMethodology = isFinancialInstitution(ticker)
    ? 'residual_income'
    : 'fcff';
  const metas = getVariableMetaList(methodology, assumptions.terminalMethod);
  const allowed = new Set(
    methodology === 'residual_income'
      ? DEFAULT_TORNADO_VARIABLES_RI
      : DEFAULT_TORNADO_VARIABLES_FCFF,
  );

  const baseEval = evaluateTicker(ticker, assumptions, waccInputs, overrides);
  const baseFairValue = baseEval.bridge.intrinsicPerShare;
  const baseEffectiveRate = getVariableValue(
    'wacc',
    assumptions,
    waccInputs,
    methodology,
  );

  const items: TornadoBarItem[] = [];

  for (const meta of metas) {
    if (!allowed.has(meta.key)) continue;

    const baseInput = getVariableValue(
      meta.key,
      assumptions,
      waccInputs,
      methodology,
    );
    const rawShock = customShocks[meta.key];
    const shockMagnitude =
      rawShock !== undefined && Number.isFinite(rawShock) && rawShock >= 0
        ? rawShock
        : meta.defaultTornadoShock;

    const lowInput = baseInput - shockMagnitude;
    const highInput = baseInput + shockMagnitude;

    const evalEndpoint = (
      val: number,
    ): { value: number | null; invalidReason?: string } => {
      if (shockMagnitude === 0) {
        return { value: baseFairValue };
      }
      if (val < meta.min || val > meta.max) {
        return {
          value: null,
          invalidReason: `${meta.shortLabel} (${val.toFixed(meta.decimals)}${meta.unit}) falls outside [${meta.min}, ${meta.max}]`,
        };
      }
      const pinnedBase =
        meta.key !== 'wacc'
          ? applyVariableOverride(assumptions, 'wacc', baseEffectiveRate)
          : assumptions;
      const nextAssump = applyVariableOverride(pinnedBase, meta.key, val);
      const err = validateAssumptionsForEvaluation(ticker, nextAssump, waccInputs);
      if (err) {
        return { value: null, invalidReason: err };
      }
      const res = evaluateTicker(ticker, nextAssump, waccInputs, overrides);
      return { value: res.bridge.intrinsicPerShare };
    };

    const lowRes = evalEndpoint(lowInput);
    const highRes = evalEndpoint(highInput);

    const lowValue = lowRes.value;
    const highValue = highRes.value;

    const lowDeltaCurrency =
      lowValue !== null ? lowValue - baseFairValue : null;
    const highDeltaCurrency =
      highValue !== null ? highValue - baseFairValue : null;

    const lowDeltaPct =
      lowDeltaCurrency !== null && baseFairValue > 0
        ? (lowDeltaCurrency / baseFairValue) * 100
        : lowValue !== null
          ? 0
          : null;
    const highDeltaPct =
      highDeltaCurrency !== null && baseFairValue > 0
        ? (highDeltaCurrency / baseFairValue) * 100
        : highValue !== null
          ? 0
          : null;

    const validEndpointValues = [lowValue, highValue].filter(
      (v): v is number => v !== null,
    );

    const minFairValue =
      validEndpointValues.length > 0
        ? Math.min(baseFairValue, ...validEndpointValues)
        : baseFairValue;
    const maxFairValue =
      validEndpointValues.length > 0
        ? Math.max(baseFairValue, ...validEndpointValues)
        : baseFairValue;

    const rangeAbs =
      lowValue !== null && highValue !== null
        ? Math.abs(highValue - lowValue)
        : validEndpointValues.length === 1
          ? Math.abs(validEndpointValues[0] - baseFairValue)
          : 0;
    const rangePct = baseFairValue > 0 ? (rangeAbs / baseFairValue) * 100 : 0;

    let direction: TornadoBarItem['direction'] = 'positive';
    if (lowValue === null && highValue === null) {
      direction = 'invalid';
    } else if (lowValue === null || highValue === null) {
      direction = 'partial';
    } else if (
      (lowDeltaCurrency! > 1e-6 && highDeltaCurrency! > 1e-6) ||
      (lowDeltaCurrency! < -1e-6 && highDeltaCurrency! < -1e-6)
    ) {
      direction = 'same_side';
    } else if (highValue < lowValue) {
      direction = 'negative';
    } else {
      direction = 'positive';
    }

    items.push({
      variable: meta.key,
      label: meta.label,
      unit: meta.unit,
      baseInput,
      shockMagnitude,
      defaultShock: meta.defaultTornadoShock,
      lowInput,
      highInput,
      lowValue,
      highValue,
      lowInvalidReason: lowRes.invalidReason,
      highInvalidReason: highRes.invalidReason,
      minFairValue,
      maxFairValue,
      rangeAbs,
      rangePct,
      lowDeltaCurrency,
      highDeltaCurrency,
      lowDeltaPct,
      highDeltaPct,
      direction,
    });
  }

  items.sort((a, b) => b.rangeAbs - a.rangeAbs);

  const topDriver = items.find((i) => i.rangeAbs > 0) ?? items[0] ?? null;
  const sym = ticker.currencySymbol;

  let insightText = 'Adjust shock magnitudes to inspect sensitivity rankings.';
  if (topDriver) {
    if (topDriver.rangeAbs === 0) {
      insightText =
        'All Tornado shocks are currently set to zero, producing zero valuation deviation from Base Case.';
    } else {
      const unitPhrase =
        topDriver.unit === 'x'
          ? `${topDriver.shockMagnitude.toFixed(1)}x`
          : `${topDriver.shockMagnitude.toFixed(1)} percentage-point`;
      const loDisp =
        topDriver.lowValue !== null && topDriver.highValue !== null
          ? Math.min(topDriver.lowValue, topDriver.highValue)
          : topDriver.minFairValue;
      const hiDisp =
        topDriver.lowValue !== null && topDriver.highValue !== null
          ? Math.max(topDriver.lowValue, topDriver.highValue)
          : topDriver.maxFairValue;
      insightText = `${topDriver.label} is the most influential assumption. A ±${unitPhrase} change produces a valuation range of ${formatMoney(loDisp, sym, 0)}–${formatMoney(hiDisp, sym, 0)} per share.`;
    }
  }

  return {
    baseFairValue,
    items,
    topDriver,
    insightText,
    overrideDisclosure: buildOverrideDisclosure(overrides),
  };
}
