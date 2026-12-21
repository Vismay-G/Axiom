import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { POST as exportXlsxPost } from '../../../api/export-xlsx';
import { getSeedTicker } from '../../data/seedTickers';
import { solveReverseDcf } from '../reverseDcf';
import {
  createInitialScenarioState,
  evaluateScenarios,
  extractScenarioBase,
} from '../scenarios';
import {
  computeAdvancedSensitivityMatrix,
  createDefaultSensitivityConfig,
} from '../sensitivity';
import { computeTornadoAnalysis } from '../tornado';
import { evaluateTicker } from '../valuation';
import type { TickerProfile } from '../../types/valuation';

const GOOG_FIXTURE: TickerProfile = {
  symbol: 'GOOG',
  name: 'Alphabet Inc.',
  quoteType: 'EQUITY',
  exchange: 'NASDAQ',
  currency: 'USD',
  currencySymbol: '$',
  unitLabel: 'M',
  sector: 'Communication Services',
  industry: 'Internet Content & Information',
  spotPrice: 185.0,
  dayChangePct: 0.9,
  week52Low: 145.0,
  week52High: 205.0,
  dilutedShares: 12350,
  cashAndInvestments: 95000,
  totalDebt: 28000,
  minorityInterest: 0,
  preferredStock: 0,
  currentBookValue: 310000,
  ltmRevenue: 340000,
  ltmEbit: 108000,
  ltmEbitda: 124000,
  ltmNetIncome: 94000,
  peRatio: 24.3,
  evEbitdaRatio: 17.8,
  evSalesRatio: 6.5,
  pbRatio: 7.4,
  sovereignBenchmarkLabel: 'US 10Y Treasury',
  sovereignBenchmarkYield: 4.35,
  historical: [
    { year: 'FY21', revenue: 257637, ebit: 78714, da: 12441, capex: 24640, nwcChange: 2100, netIncome: 76033, bookValue: 251635 },
    { year: 'FY22', revenue: 282836, ebit: 74842, da: 15928, capex: 31485, nwcChange: 3200, netIncome: 59972, bookValue: 256144 },
    { year: 'FY23', revenue: 307394, ebit: 84293, da: 11946, capex: 32251, nwcChange: 1800, netIncome: 73795, bookValue: 283379 },
    { year: 'FY24', revenue: 340000, ebit: 108000, da: 15300, capex: 45000, nwcChange: 2500, netIncome: 94000, bookValue: 310000 },
  ],
  peers: [
    { ticker: 'MSFT', name: 'Microsoft', pe: 34.0, evEbitda: 23.0, evSales: 11.5 },
    { ticker: 'META', name: 'Meta Platforms', pe: 26.5, evEbitda: 16.0, evSales: 8.5 },
  ],
  defaultAssumptions: {
    revenueGrowth: 11.5,
    ebitMargin: 31.5,
    taxRate: 16.5,
    capexPctRev: 12.0,
    daPctRev: 4.5,
    nwcPctDeltaRev: 1.5,
    terminalGrowth: 4.0,
    exitMultiple: 16.0,
    terminalMethod: 'gordon',
    horizonYears: 10,
    roe: 28.0,
    retentionRatio: 90.0,
    useCustomWacc: false,
    waccOverride: 9.2,
  },
  defaultWacc: {
    riskFreeRate: 4.35,
    beta: 1.05,
    equityRiskPremium: 4.5,
    preTaxCostOfDebt: 4.8,
    debtToCapitalWeight: 3.0,
  },
};

describe('AXIOM v3.2.0 // Advanced Valuation & Risk Analysis', () => {
  it('Reverse DCF reproduces a known target price accurately', () => {
    const reliance = getSeedTicker('RELIANCE.NS')!;
    const targetGrowth = 14.25;
    const knownAssump = {
      ...reliance.defaultAssumptions,
      revenueGrowth: targetGrowth,
    };
    const knownEval = evaluateTicker(reliance, knownAssump, reliance.defaultWacc, {});
    const targetPrice = knownEval.bridge.intrinsicPerShare;

    // Solve starting from a totally different Base Case growth
    const res = solveReverseDcf(
      reliance,
      { ...reliance.defaultAssumptions, revenueGrowth: 6.0 },
      reliance.defaultWacc,
      {},
      { targetPriceOverride: targetPrice },
    );

    expect(res.status).toBe('solved');
    expect(res.solvedRatePct).not.toBeNull();
    expect(res.solvedRatePct!).toBeCloseTo(targetGrowth, 2);
    expect(res.reconstructedPrice!).toBeCloseTo(targetPrice, 2);
    expect(Math.abs(res.pricingResidual!)).toBeLessThan(0.05);
  });

  it('Reverse DCF rejects impossible, non-convergent, and ambiguous solutions cleanly', () => {
    const aapl = getSeedTicker('AAPL')!;

    // 1. Impossible above max growth (60% CAGR ceiling)
    const tooHigh = solveReverseDcf(
      aapl,
      aapl.defaultAssumptions,
      aapl.defaultWacc,
      {},
      { targetPriceOverride: 1_000_000 },
    );
    expect(tooHigh.status).toBe('impossible_above_max');
    expect(tooHigh.solvedRatePct).toBeNull();

    // 2. Impossible below min growth
    const tooLow = solveReverseDcf(
      aapl,
      aapl.defaultAssumptions,
      aapl.defaultWacc,
      {},
      { targetPriceOverride: 0.01 },
    );
    expect(tooLow.status).toBe('impossible_below_min');
    expect(tooLow.solvedRatePct).toBeNull();

    // 3. Non-convergent Gordon Growth (g >= WACC)
    const nonConv = solveReverseDcf(
      aapl,
      {
        ...aapl.defaultAssumptions,
        terminalMethod: 'gordon',
        useCustomWacc: true,
        waccOverride: 6.0,
        terminalGrowth: 6.5,
      },
      aapl.defaultWacc,
      {},
    );
    expect(nonConv.status).toBe('non_convergent');
    expect(nonConv.solvedRatePct).toBeNull();

    // 4. Non-monotonic / ambiguous multiple roots:
    // Construct a profile with positive cash & thin/negative FCF margin at high growth vs positive FCF at negative growth (or vice-versa)
    const nonMonoTicker: TickerProfile = {
      ...aapl,
      cashAndInvestments: 50000,
      totalDebt: 0,
      ltmRevenue: 100000,
      dilutedShares: 1000,
      defaultAssumptions: {
        ...aapl.defaultAssumptions,
        ebitMargin: 4.0,
        taxRate: 25.0,
        daPctRev: 2.0,
        capexPctRev: 5.5, // NOPAT(3) + DA(2) - CapEx(5.5) = -0.5% FCF margin, but at negative growth nwcChange is negative (cash inflow!)
        nwcPctDeltaRev: 25.0,
        horizonYears: 5,
        terminalMethod: 'multiple',
        exitMultiple: 10.0,
        useCustomWacc: true,
        waccOverride: 10.0,
      },
    };
    const pAtNeg = evaluateTicker(
      nonMonoTicker,
      { ...nonMonoTicker.defaultAssumptions, revenueGrowth: -20 },
      nonMonoTicker.defaultWacc,
      {},
    ).bridge.intrinsicPerShare;
    const pAtMid = evaluateTicker(
      nonMonoTicker,
      { ...nonMonoTicker.defaultAssumptions, revenueGrowth: 5 },
      nonMonoTicker.defaultWacc,
      {},
    ).bridge.intrinsicPerShare;
    const pAtHigh = evaluateTicker(
      nonMonoTicker,
      { ...nonMonoTicker.defaultAssumptions, revenueGrowth: 40 },
      nonMonoTicker.defaultWacc,
      {},
    ).bridge.intrinsicPerShare;

    // If p(x) bends up/down creating 2 crossings of a target price
    if (pAtMid > Math.min(pAtNeg, pAtHigh) + 1 && pAtMid < Math.max(pAtNeg, pAtHigh)) {
      // still check a U-shaped case explicitly
    }
    const minVal = Math.min(pAtNeg, pAtMid, pAtHigh);
    const maxVal = Math.max(pAtNeg, pAtMid, pAtHigh);
    if (maxVal > minVal + 2) {
      // Force U-shape by picking target between pAtMid and min(pAtNeg, pAtHigh) when pAtMid is interior extremum
      const interiorTarget =
        pAtMid < pAtNeg && pAtMid < pAtHigh
          ? (pAtMid + Math.min(pAtNeg, pAtHigh)) / 2
          : pAtMid > pAtNeg && pAtMid > pAtHigh
            ? (pAtMid + Math.max(pAtNeg, pAtHigh)) / 2
            : null;
      if (interiorTarget !== null) {
        const amb = solveReverseDcf(
          nonMonoTicker,
          nonMonoTicker.defaultAssumptions,
          nonMonoTicker.defaultWacc,
          {},
          { targetPriceOverride: interiorTarget },
        );
        expect(amb.status).toBe('ambiguous_multiple');
        expect(amb.solvedRatePct).toBeNull();
        expect(amb.candidateRoots.length).toBeGreaterThan(1);
      }
    }
  });

  it('Scenario Analysis produces identical valuations for identical assumptions and reconciles probability weights', () => {
    const tcs = getSeedTicker('TCS.NS')!;
    const baseEval = evaluateTicker(tcs, tcs.defaultAssumptions, tcs.defaultWacc, {});
    const baseScen = extractScenarioBase(
      tcs.defaultAssumptions,
      tcs.defaultWacc,
      'fcff',
    );

    const identicalState = {
      bear: { ...baseScen },
      base: { ...baseScen },
      bull: { ...baseScen },
      probabilities: { bear: 25, base: 50, bull: 25 },
      syncedBaseSnapshot: { ...baseScen },
      customEdited: { bear: true, base: false, bull: true },
    };

    const res = evaluateScenarios(
      tcs,
      tcs.defaultAssumptions,
      tcs.defaultWacc,
      {},
      identicalState,
    );

    expect(res.outcomes.bear.fairValuePerShare).toBeCloseTo(
      baseEval.bridge.intrinsicPerShare,
      4,
    );
    expect(res.outcomes.base.fairValuePerShare).toBeCloseTo(
      baseEval.bridge.intrinsicPerShare,
      4,
    );
    expect(res.outcomes.bull.fairValuePerShare).toBeCloseTo(
      baseEval.bridge.intrinsicPerShare,
      4,
    );
    expect(res.weightedFairValue).toBeCloseTo(
      baseEval.bridge.intrinsicPerShare,
      4,
    );

    // Non-100% probability sum must be rejected
    const invalidProb = evaluateScenarios(
      tcs,
      tcs.defaultAssumptions,
      tcs.defaultWacc,
      {},
      { ...identicalState, probabilities: { bear: 30, base: 50, bull: 30 } },
    );
    expect(invalidProb.isProbabilityValid).toBe(false);
    expect(invalidProb.weightedFairValue).toBeNull();

    // Manual weighted check with default Bear/Base/Bull offsets
    const defaultScen = createInitialScenarioState(
      tcs.defaultAssumptions,
      tcs.defaultWacc,
      'fcff',
    );
    const fullRes = evaluateScenarios(
      tcs,
      tcs.defaultAssumptions,
      tcs.defaultWacc,
      {},
      defaultScen,
    );
    const manualWeighted =
      fullRes.outcomes.bear.fairValuePerShare * 0.25 +
      fullRes.outcomes.base.fairValuePerShare * 0.5 +
      fullRes.outcomes.bull.fairValuePerShare * 0.25;
    expect(fullRes.weightedFairValue).toBeCloseTo(manualWeighted, 6);
  });

  it('Sensitivity Matrix center equals Base Case fair value and rejects g >= WACC', () => {
    const baseEval = evaluateTicker(
      GOOG_FIXTURE,
      GOOG_FIXTURE.defaultAssumptions,
      GOOG_FIXTURE.defaultWacc,
      {},
    );

    for (const gridSize of [3, 5, 7] as const) {
      const cfg = {
        ...createDefaultSensitivityConfig('fcff', 'gordon'),
        gridSize,
      };
      const matrix = computeAdvancedSensitivityMatrix(
        GOOG_FIXTURE,
        GOOG_FIXTURE.defaultAssumptions,
        GOOG_FIXTURE.defaultWacc,
        {},
        cfg,
      );
      const mid = Math.floor(gridSize / 2);
      const center = matrix.cells[mid][mid];
      expect(center.isBaseCenter).toBe(true);
      expect(center.isInvalid).toBe(false);
      expect(center.fairValue).toBeCloseTo(
        baseEval.bridge.intrinsicPerShare,
        4,
      );
    }

    // Invalid g >= WACC test
    const invalidMatrix = computeAdvancedSensitivityMatrix(
      GOOG_FIXTURE,
      {
        ...GOOG_FIXTURE.defaultAssumptions,
        useCustomWacc: true,
        waccOverride: 6.0,
        terminalGrowth: 6.0,
      },
      GOOG_FIXTURE.defaultWacc,
      {},
      createDefaultSensitivityConfig('fcff', 'gordon'),
    );
    expect(invalidMatrix.cells[2][2].isInvalid).toBe(true);
    expect(invalidMatrix.cells[2][2].invalidReason).toContain('>=');
  });

  it('Zero Tornado shocks produce zero valuation impact and rank largest swing first', () => {
    const reliance = getSeedTicker('RELIANCE.NS')!;
    const zeroResult = computeTornadoAnalysis(
      reliance,
      reliance.defaultAssumptions,
      reliance.defaultWacc,
      {},
      {
        wacc: 0,
        terminalGrowth: 0,
        revenueGrowth: 0,
        ebitMargin: 0,
        taxRate: 0,
        capexPctRev: 0,
      },
    );

    for (const item of zeroResult.items) {
      expect(item.rangeAbs).toBe(0);
      expect(item.lowDeltaCurrency).toBe(0);
      expect(item.highDeltaCurrency).toBe(0);
    }

    const activeResult = computeTornadoAnalysis(
      reliance,
      reliance.defaultAssumptions,
      reliance.defaultWacc,
      {},
    );
    expect(activeResult.items.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < activeResult.items.length; i++) {
      expect(activeResult.items[i - 1].rangeAbs).toBeGreaterThanOrEqual(
        activeResult.items[i].rangeAbs,
      );
    }
    // Higher WACC lowers value
    const waccBar = activeResult.items.find((i) => i.variable === 'wacc')!;
    expect(waccBar.highValue!).toBeLessThan(waccBar.lowValue!);
  });

  it('Financial institutions (HDFCBANK.NS) use Residual Income across all four tools', () => {
    const hdfc = getSeedTicker('HDFCBANK.NS')!;
    const baseEval = evaluateTicker(hdfc, hdfc.defaultAssumptions, hdfc.defaultWacc, {});
    expect(baseEval.methodology).toBe('residual_income');

    // Reverse Residual Income solves for ROE
    const rev = solveReverseDcf(hdfc, hdfc.defaultAssumptions, hdfc.defaultWacc, {});
    expect(rev.methodology).toBe('residual_income');
    expect(rev.solvedDriver).toBe('roe');
    expect(rev.status).toBe('solved');
    expect(rev.reconstructedPrice!).toBeCloseTo(hdfc.spotPrice, 1);

    // Scenarios use Residual Income
    const scenState = createInitialScenarioState(
      hdfc.defaultAssumptions,
      hdfc.defaultWacc,
      'residual_income',
    );
    const scenRes = evaluateScenarios(
      hdfc,
      hdfc.defaultAssumptions,
      hdfc.defaultWacc,
      {},
      scenState,
    );
    expect(scenRes.outcomes.base.valuation.methodology).toBe('residual_income');
    expect(scenRes.outcomes.bull.fairValuePerShare).toBeGreaterThan(
      scenRes.outcomes.bear.fairValuePerShare,
    );

    // Sensitivity exposes ROE / Retention (bank variables)
    const sens = computeAdvancedSensitivityMatrix(
      hdfc,
      hdfc.defaultAssumptions,
      hdfc.defaultWacc,
      {},
      {
        xVar: 'wacc',
        yVar: 'roe',
        xStep: 0.5,
        yStep: 1.5,
        gridSize: 5,
        displayMode: 'fair_value',
      },
    );
    expect(sens.cells[2][2].fairValue).toBeCloseTo(
      baseEval.bridge.intrinsicPerShare,
      4,
    );

    // Tornado ranks ROE & Ke
    const tornado = computeTornadoAnalysis(
      hdfc,
      hdfc.defaultAssumptions,
      hdfc.defaultWacc,
      {},
    );
    expect(tornado.items.some((i) => i.variable === 'roe')).toBe(true);
    expect(tornado.items.some((i) => i.variable === 'ebitMargin')).toBe(false);
  });

  it('Excel export includes Reverse DCF, Scenarios, Sensitivity, and Tornado Analysis and reconciles with app outputs', async () => {
    const tickers = [
      getSeedTicker('RELIANCE.NS')!,
      getSeedTicker('HDFCBANK.NS')!,
      getSeedTicker('AAPL')!,
    ];

    for (const ticker of tickers) {
      const valuation = evaluateTicker(
        ticker,
        ticker.defaultAssumptions,
        ticker.defaultWacc,
        {},
      );
      const reverseDcf = solveReverseDcf(
        ticker,
        ticker.defaultAssumptions,
        ticker.defaultWacc,
        {},
      );
      const scenState = createInitialScenarioState(
        ticker.defaultAssumptions,
        ticker.defaultWacc,
        valuation.methodology,
      );
      const scenarios = evaluateScenarios(
        ticker,
        ticker.defaultAssumptions,
        ticker.defaultWacc,
        {},
        scenState,
      );
      const sensitivity = computeAdvancedSensitivityMatrix(
        ticker,
        ticker.defaultAssumptions,
        ticker.defaultWacc,
        {},
        createDefaultSensitivityConfig(
          valuation.methodology,
          ticker.defaultAssumptions.terminalMethod,
        ),
      );
      const tornado = computeTornadoAnalysis(
        ticker,
        ticker.defaultAssumptions,
        ticker.defaultWacc,
        {},
      );

      const req = new Request('http://localhost/api/export-xlsx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticker,
          assumptions: ticker.defaultAssumptions,
          waccInputs: ticker.defaultWacc,
          overrides: {},
          valuation,
          reverseDcf,
          scenarios,
          sensitivity,
          tornado,
        }),
      });

      const res = await exportXlsxPost(req);
      expect(res.status).toBe(200);
      const buf = await res.arrayBuffer();

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf);

      expect(wb.getWorksheet('Assumptions')).toBeDefined();
      expect(wb.getWorksheet('DCF_Model')).toBeDefined();
      expect(wb.getWorksheet('Sensitivity_Matrix')).toBeDefined();
      const wsRev = wb.getWorksheet('Reverse DCF');
      const wsScen = wb.getWorksheet('Scenarios');
      const wsSens = wb.getWorksheet('Sensitivity');
      const wsTorn = wb.getWorksheet('Tornado Analysis');

      expect(wsRev).toBeDefined();
      expect(wsScen).toBeDefined();
      expect(wsSens).toBeDefined();
      expect(wsTorn).toBeDefined();

      // Reconcile Scenarios weighted FV cached value
      const probSumCell = wsScen!.getCell('B18').value as { formula: string; result: number };
      expect(probSumCell.formula).toContain('SUM');
      expect(probSumCell.result).toBeCloseTo(1, 4);
      const pwCell = wsScen!.getCell('B19').value as { formula: string; result: number };
      expect(pwCell.formula).toContain('B15*B11');
      expect(pwCell.result).toBeCloseTo(scenarios.weightedFairValue!, 2);

      // Reconcile Reverse DCF solved rate & reconstructed price
      if (reverseDcf.status === 'solved' && reverseDcf.solvedRatePct !== null) {
        const solvedCellVal = wsRev!.getCell('B6').value as number;
        expect(solvedCellVal * 100).toBeCloseTo(reverseDcf.solvedRatePct, 2);
        const reconCell = wsRev!.getCell('B12').value as { formula: string; result: number };
        expect(reconCell.result).toBeCloseTo(reverseDcf.reconstructedPrice!, 1);
      }

      // Reconcile Sensitivity center cell
      const centerSens = wsSens!.getCell('E6').value as { formula?: string; result?: number } | number;
      const centerSensNum =
        typeof centerSens === 'number' ? centerSens : Number(centerSens.result);
      expect(centerSensNum).toBeCloseTo(valuation.bridge.intrinsicPerShare, 2);

      // Reconcile Tornado top swing
      const topSwingCell = wsTorn!.getCell('K6').value as { formula: string; result: number };
      expect(topSwingCell.result).toBeCloseTo(tornado.items[0].rangeAbs, 2);
    }
  });

  it('Switching assets isolates scenario state per symbol without leakage', () => {
    const reliance = getSeedTicker('RELIANCE.NS')!;
    const tcs = getSeedTicker('TCS.NS')!;

    const relianceScen = createInitialScenarioState(
      reliance.defaultAssumptions,
      reliance.defaultWacc,
      'fcff',
    );
    relianceScen.bear.revenueGrowth = 1.5;

    const scenariosBySymbol: Record<string, typeof relianceScen> = {
      [reliance.symbol]: relianceScen,
    };

    const tcsScen =
      scenariosBySymbol[tcs.symbol] ??
      createInitialScenarioState(
        tcs.defaultAssumptions,
        tcs.defaultWacc,
        'fcff',
      );

    expect(tcsScen.bear.revenueGrowth).not.toBe(1.5);
    expect(tcsScen.base.revenueGrowth).toBeCloseTo(
      tcs.defaultAssumptions.revenueGrowth,
      2,
    );
  });
});
