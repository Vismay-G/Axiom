import type {
  AssetScenarioState,
  DcfAssumptions,
  ScenarioAnalysisResult,
  ScenarioAssumptions,
  ScenarioId,
  ScenarioOutcome,
  ScheduleOverrides,
  TickerProfile,
  ValuationMethodology,
  WaccInputs,
} from '../types/valuation';
import {
  buildOverrideDisclosure,
  resolveEffectiveDiscountRate,
  validateAssumptionsForEvaluation,
} from './analysisHelpers';
import { isFinancialInstitution } from './residualIncome';
import { evaluateTicker } from './valuation';
import { clampNumber } from './wacc';

export function extractScenarioBase(
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  methodology: ValuationMethodology,
): ScenarioAssumptions {
  const effectiveWacc = resolveEffectiveDiscountRate(
    assumptions,
    waccInputs,
    methodology,
  );
  return {
    revenueGrowth: assumptions.revenueGrowth,
    ebitMargin: assumptions.ebitMargin,
    wacc: effectiveWacc,
    terminalGrowth: assumptions.terminalGrowth,
    taxRate: assumptions.taxRate,
    capexPctRev: assumptions.capexPctRev,
    daPctRev: assumptions.daPctRev,
    nwcPctDeltaRev: assumptions.nwcPctDeltaRev,
    exitMultiple: assumptions.exitMultiple,
    roe: assumptions.roe,
    retentionRatio: assumptions.retentionRatio,
  };
}

export function buildDerivedScenario(
  base: ScenarioAssumptions,
  id: Exclude<ScenarioId, 'base'>,
  methodology: ValuationMethodology,
): ScenarioAssumptions {
  const isBank = methodology === 'residual_income';
  if (id === 'bear') {
    const wacc = Number(clampNumber(base.wacc + 1.0, 2.0, 30.0).toFixed(2));
    const maxTg = Math.max(0, wacc - 0.5);
    const tg = Number(
      clampNumber(base.terminalGrowth - 0.5, 0.0, maxTg).toFixed(2),
    );
    return {
      ...base,
      revenueGrowth: isBank
        ? base.revenueGrowth
        : Number(clampNumber(base.revenueGrowth - 3.0, -20.0, 45.0).toFixed(2)),
      ebitMargin: isBank
        ? base.ebitMargin
        : Number(clampNumber(base.ebitMargin - 2.0, 1.0, 75.0).toFixed(2)),
      wacc,
      terminalGrowth: tg,
      taxRate: Number(clampNumber(base.taxRate + 1.0, 0.0, 55.0).toFixed(2)),
      capexPctRev: isBank
        ? base.capexPctRev
        : Number(clampNumber(base.capexPctRev + 0.5, 0.0, 45.0).toFixed(2)),
      exitMultiple: Number(
        clampNumber(
          Math.round(base.exitMultiple * 0.85 * 2) / 2,
          isBank ? 0.5 : 2.0,
          isBank ? 12.0 : 60.0,
        ).toFixed(2),
      ),
      roe: isBank
        ? Number(clampNumber(base.roe - 2.5, 2.0, 45.0).toFixed(2))
        : base.roe,
      retentionRatio: isBank
        ? Number(clampNumber(base.retentionRatio - 5.0, 5.0, 95.0).toFixed(2))
        : base.retentionRatio,
    };
  }

  // Bull Case
  const wacc = Number(clampNumber(base.wacc - 0.75, 2.0, 30.0).toFixed(2));
  const maxTg = Math.max(0, wacc - 0.5);
  const tg = Number(
    clampNumber(base.terminalGrowth + 0.5, 0.0, maxTg).toFixed(2),
  );
  return {
    ...base,
    revenueGrowth: isBank
      ? base.revenueGrowth
      : Number(clampNumber(base.revenueGrowth + 3.0, -20.0, 45.0).toFixed(2)),
    ebitMargin: isBank
      ? base.ebitMargin
      : Number(clampNumber(base.ebitMargin + 2.0, 1.0, 75.0).toFixed(2)),
    wacc,
    terminalGrowth: tg,
    taxRate: Number(clampNumber(base.taxRate - 1.0, 0.0, 55.0).toFixed(2)),
    capexPctRev: isBank
      ? base.capexPctRev
      : Number(clampNumber(base.capexPctRev - 0.5, 0.0, 45.0).toFixed(2)),
    exitMultiple: Number(
      clampNumber(
        Math.round(base.exitMultiple * 1.15 * 2) / 2,
        isBank ? 0.5 : 2.0,
        isBank ? 12.0 : 60.0,
      ).toFixed(2),
    ),
    roe: isBank
      ? Number(clampNumber(base.roe + 2.5, 2.0, 45.0).toFixed(2))
      : base.roe,
    retentionRatio: isBank
      ? Number(clampNumber(base.retentionRatio + 5.0, 5.0, 95.0).toFixed(2))
      : base.retentionRatio,
  };
}

export function createInitialScenarioState(
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  methodology: ValuationMethodology,
): AssetScenarioState {
  const base = extractScenarioBase(assumptions, waccInputs, methodology);
  return {
    bear: buildDerivedScenario(base, 'bear', methodology),
    base: { ...base },
    bull: buildDerivedScenario(base, 'bull', methodology),
    probabilities: {
      bear: 25,
      base: 50,
      bull: 25,
    },
    syncedBaseSnapshot: { ...base },
    customEdited: {
      bear: false,
      base: false,
      bull: false,
    },
  };
}

export function scenarioAssumptionsEqual(
  a: ScenarioAssumptions,
  b: ScenarioAssumptions,
): boolean {
  return (
    Math.abs(a.revenueGrowth - b.revenueGrowth) < 0.02 &&
    Math.abs(a.ebitMargin - b.ebitMargin) < 0.02 &&
    Math.abs(a.wacc - b.wacc) < 0.02 &&
    Math.abs(a.terminalGrowth - b.terminalGrowth) < 0.02 &&
    Math.abs(a.taxRate - b.taxRate) < 0.02 &&
    Math.abs(a.capexPctRev - b.capexPctRev) < 0.02 &&
    Math.abs(a.daPctRev - b.daPctRev) < 0.02 &&
    Math.abs(a.nwcPctDeltaRev - b.nwcPctDeltaRev) < 0.02 &&
    Math.abs(a.exitMultiple - b.exitMultiple) < 0.02 &&
    Math.abs(a.roe - b.roe) < 0.02 &&
    Math.abs(a.retentionRatio - b.retentionRatio) < 0.02
  );
}

export function scenarioToDcfPatch(
  scenario: ScenarioAssumptions,
): Partial<DcfAssumptions> {
  return {
    revenueGrowth: scenario.revenueGrowth,
    ebitMargin: scenario.ebitMargin,
    terminalGrowth: scenario.terminalGrowth,
    taxRate: scenario.taxRate,
    capexPctRev: scenario.capexPctRev,
    daPctRev: scenario.daPctRev,
    nwcPctDeltaRev: scenario.nwcPctDeltaRev,
    exitMultiple: scenario.exitMultiple,
    roe: scenario.roe,
    retentionRatio: scenario.retentionRatio,
    useCustomWacc: true,
    waccOverride: scenario.wacc,
  };
}

export function evaluateScenarios(
  ticker: TickerProfile,
  baseAssumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  overrides: ScheduleOverrides,
  state: AssetScenarioState,
): ScenarioAnalysisResult {
  const methodology: ValuationMethodology = isFinancialInstitution(ticker)
    ? 'residual_income'
    : 'fcff';
  const currentBaseSnapshot = extractScenarioBase(
    baseAssumptions,
    waccInputs,
    methodology,
  );
  const baseOutOfSync = !scenarioAssumptionsEqual(
    currentBaseSnapshot,
    state.syncedBaseSnapshot,
  );

  const defs: Array<{ id: ScenarioId; label: string }> = [
    { id: 'bear', label: 'Bear Case' },
    { id: 'base', label: 'Base Case' },
    { id: 'bull', label: 'Bull Case' },
  ];

  const outcomes = {} as Record<ScenarioId, ScenarioOutcome>;

  for (const def of defs) {
    const sc = state[def.id];
    const merged: DcfAssumptions = {
      ...baseAssumptions,
      ...scenarioToDcfPatch(sc),
    };
    const invalidReason = validateAssumptionsForEvaluation(
      ticker,
      merged,
      waccInputs,
    );
    const val = evaluateTicker(ticker, merged, waccInputs, overrides);
    const isValid = invalidReason === null;
    outcomes[def.id] = {
      id: def.id,
      label: def.label,
      assumptions: sc,
      probability: state.probabilities[def.id],
      enterpriseValue: val.bridge.enterpriseValue,
      equityValue: val.bridge.equityValue,
      fairValuePerShare: val.bridge.intrinsicPerShare,
      upsidePct: val.upsidePct,
      valuation: val,
      isValid,
      invalidReason: invalidReason ?? undefined,
    };
  }

  const ordered: ScenarioOutcome[] = [
    outcomes.bear,
    outcomes.base,
    outcomes.bull,
  ];

  const probabilitySum =
    state.probabilities.bear +
    state.probabilities.base +
    state.probabilities.bull;
  const isProbabilityValid = Math.abs(probabilitySum - 100) < 0.01;

  const activeInvalid = ordered.some((o) => o.probability > 0 && !o.isValid);
  let weightedFairValue: number | null = null;
  let expectedUpsidePct: number | null = null;

  if (isProbabilityValid && !activeInvalid) {
    weightedFairValue =
      (outcomes.bear.fairValuePerShare * outcomes.bear.probability +
        outcomes.base.fairValuePerShare * outcomes.base.probability +
        outcomes.bull.fairValuePerShare * outcomes.bull.probability) /
      100;
    expectedUpsidePct =
      ticker.spotPrice > 0
        ? ((weightedFairValue - ticker.spotPrice) / ticker.spotPrice) * 100
        : 0;
  }

  const validValues = ordered
    .filter((o) => o.isValid)
    .map((o) => o.fairValuePerShare);
  const minFairValue = validValues.length > 0 ? Math.min(...validValues) : 0;
  const maxFairValue = validValues.length > 0 ? Math.max(...validValues) : 0;

  return {
    outcomes,
    ordered,
    probabilitySum,
    isProbabilityValid,
    weightedFairValue,
    expectedUpsidePct,
    minFairValue,
    maxFairValue,
    baseOutOfSync,
    overrideDisclosure: buildOverrideDisclosure(overrides),
  };
}
