import type {
  AdvancedSensitivityCell,
  AdvancedSensitivityConfig,
  AdvancedSensitivityResult,
  DcfAssumptions,
  ScheduleOverrides,
  SensitivityVariableKey,
  TickerProfile,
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

export function createDefaultSensitivityConfig(
  methodology: ValuationMethodology,
  terminalMethod: DcfAssumptions['terminalMethod'],
): AdvancedSensitivityConfig {
  if (terminalMethod === 'multiple') {
    return {
      xVar: 'wacc',
      yVar: 'exitMultiple',
      xStep: 0.5,
      yStep: methodology === 'residual_income' ? 0.5 : 1.5,
      gridSize: 5,
      displayMode: 'fair_value',
    };
  }
  return {
    xVar: 'wacc',
    yVar: 'terminalGrowth',
    xStep: 0.5,
    yStep: 0.5,
    gridSize: 5,
    displayMode: 'fair_value',
  };
}

export function sanitizeSensitivityConfig(
  config: AdvancedSensitivityConfig,
  methodology: ValuationMethodology,
  terminalMethod: DcfAssumptions['terminalMethod'],
): AdvancedSensitivityConfig {
  const metas = getVariableMetaList(methodology, terminalMethod);
  const validKeys = new Set(metas.map((m) => m.key));
  const fallback = createDefaultSensitivityConfig(methodology, terminalMethod);

  const xVar: SensitivityVariableKey = validKeys.has(config.xVar)
    ? config.xVar
    : fallback.xVar;
  let yVar: SensitivityVariableKey = validKeys.has(config.yVar)
    ? config.yVar
    : fallback.yVar;

  if (yVar === xVar) {
    yVar = metas.find((m) => m.key !== xVar)?.key ?? fallback.yVar;
  }

  const xMeta = metas.find((m) => m.key === xVar)!;
  const yMeta = metas.find((m) => m.key === yVar)!;

  const gridSize =
    config.gridSize === 3 || config.gridSize === 5 || config.gridSize === 7
      ? config.gridSize
      : 5;

  return {
    xVar,
    yVar,
    xStep:
      Number.isFinite(config.xStep) && config.xStep > 0
        ? config.xStep
        : xMeta.defaultStep,
    yStep:
      Number.isFinite(config.yStep) && config.yStep > 0
        ? config.yStep
        : yMeta.defaultStep,
    gridSize,
    displayMode:
      config.displayMode === 'upside_pct' ? 'upside_pct' : 'fair_value',
  };
}

export function computeAdvancedSensitivityMatrix(
  ticker: TickerProfile,
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  overrides: ScheduleOverrides,
  rawConfig: AdvancedSensitivityConfig,
): AdvancedSensitivityResult {
  const methodology: ValuationMethodology = isFinancialInstitution(ticker)
    ? 'residual_income'
    : 'fcff';
  const config = sanitizeSensitivityConfig(
    rawConfig,
    methodology,
    assumptions.terminalMethod,
  );
  const metas = getVariableMetaList(methodology, assumptions.terminalMethod);
  const xMeta = metas.find((m) => m.key === config.xVar)!;
  const yMeta = metas.find((m) => m.key === config.yVar)!;

  const baseEval = evaluateTicker(ticker, assumptions, waccInputs, overrides);
  const baseFairValue = baseEval.bridge.intrinsicPerShare;

  const baseX = getVariableValue(config.xVar, assumptions, waccInputs, methodology);
  const baseY = getVariableValue(config.yVar, assumptions, waccInputs, methodology);

  const half = Math.floor(config.gridSize / 2);
  const offsets: number[] = [];
  for (let k = -half; k <= half; k++) offsets.push(k);

  const xAxis = offsets.map((k) =>
    Number((baseX + k * config.xStep).toFixed(4)),
  );
  const yAxis = offsets.map((k) =>
    Number((baseY + k * config.yStep).toFixed(4)),
  );

  const cells: AdvancedSensitivityCell[][] = [];
  let minPrice = Infinity;
  let maxPrice = -Infinity;
  let peakUpside = -Infinity;
  let peakCoord: [number, number] | null = null;
  let validCount = 0;
  const totalCount = config.gridSize * config.gridSize;

  for (let r = 0; r < config.gridSize; r++) {
    const row: AdvancedSensitivityCell[] = [];
    const yVal = yAxis[r];

    for (let c = 0; c < config.gridSize; c++) {
      const xVal = xAxis[c];
      const isBaseCenter = r === half && c === half;

      let invalidReason: string | null = null;
      if (xVal < xMeta.min || xVal > xMeta.max) {
        invalidReason = `${xMeta.shortLabel} (${xVal.toFixed(xMeta.decimals)}${xMeta.unit}) is outside valid model bounds [${xMeta.min}, ${xMeta.max}].`;
      } else if (yVal < yMeta.min || yVal > yMeta.max) {
        invalidReason = `${yMeta.shortLabel} (${yVal.toFixed(yMeta.decimals)}${yMeta.unit}) is outside valid model bounds [${yMeta.min}, ${yMeta.max}].`;
      }

      const baseWacc = getVariableValue('wacc', assumptions, waccInputs, methodology);
      let cellAssumptions =
        config.xVar !== 'wacc' && config.yVar !== 'wacc'
          ? applyVariableOverride(assumptions, 'wacc', baseWacc)
          : assumptions;
      cellAssumptions = applyVariableOverride(cellAssumptions, config.xVar, xVal);
      cellAssumptions = applyVariableOverride(cellAssumptions, config.yVar, yVal);

      // Keep base discount rate pinned if neither axis is WACC/Ke, so Tax Rate shocks don't accidentally alter pinned rates or remain consistent with engine
      if (!invalidReason) {
        invalidReason = validateAssumptionsForEvaluation(
          ticker,
          cellAssumptions,
          waccInputs,
        );
      }

      if (invalidReason) {
        row.push({
          xValue: xVal,
          yValue: yVal,
          fairValue: 0,
          upsidePct: 0,
          isBaseCenter,
          isPeakUpside: false,
          isInvalid: true,
          invalidReason,
        });
        continue;
      }

      const res = isBaseCenter
        ? baseEval
        : evaluateTicker(ticker, cellAssumptions, waccInputs, overrides);
      const fairValue = res.bridge.intrinsicPerShare;
      const upsidePct = res.upsidePct;

      validCount++;
      if (fairValue < minPrice) minPrice = fairValue;
      if (fairValue > maxPrice) maxPrice = fairValue;
      if (upsidePct > peakUpside) {
        peakUpside = upsidePct;
        peakCoord = [r, c];
      }

      row.push({
        xValue: xVal,
        yValue: yVal,
        fairValue,
        upsidePct,
        isBaseCenter,
        isPeakUpside: false,
        isInvalid: false,
      });
    }
    cells.push(row);
  }

  if (peakCoord) {
    cells[peakCoord[0]][peakCoord[1]].isPeakUpside = true;
  }

  if (!Number.isFinite(minPrice)) minPrice = 0;
  if (!Number.isFinite(maxPrice)) maxPrice = 0;

  const sym = ticker.currencySymbol;
  const summaryText =
    validCount > 0
      ? `Within the selected assumptions, estimated fair value ranges from ${formatMoney(minPrice, sym, 0)} to ${formatMoney(maxPrice, sym, 0)}.`
      : 'No mathematically valid combinations exist inside the selected parameter range.';

  return {
    config,
    xLabel: xMeta.label,
    yLabel: yMeta.label,
    xUnit: xMeta.unit,
    yUnit: yMeta.unit,
    xAxis,
    yAxis,
    cells,
    minPrice,
    maxPrice,
    validCount,
    totalCount,
    baseFairValue,
    summaryText,
    overrideDisclosure: buildOverrideDisclosure(overrides),
  };
}
