import { describe, expect, it } from 'vitest';
import { getSeedTicker } from '../../data/seedTickers';
import { runCorporateDcf } from '../dcf';
import { isFinancialInstitution, runResidualIncomeModel } from '../residualIncome';
import { evaluateTicker, formatCompactScale, isEtfOrFund } from '../valuation';
import { buildEntryScorecard } from '../explainer';
import { GLOSSARY } from '../../data/glossary';
import { getSeedMutualFund } from '../../data/seedMutualFunds';
import { getSeedCrypto } from '../../data/seedCrypto';
import { computeBottomUpWacc } from '../wacc';
import { defaultSipAssumptions, evaluateSipProjection } from '../mutualFund';
import { defaultCryptoAssumptions, evaluateCryptoScenario } from '../crypto';

describe('AETHER // DCF Valuation Engine', () => {
  it('computes bottom-up WACC accurately', () => {
    const res = computeBottomUpWacc(
      {
        riskFreeRate: 6.85,
        beta: 1.0,
        equityRiskPremium: 5.5,
        preTaxCostOfDebt: 8.0,
        debtToCapitalWeight: 20,
      },
      25,
    );
    // Ke = 6.85 + 5.5 = 12.35; Kd after tax = 8 * 0.75 = 6.0; WACC = 0.8*12.35 + 0.2*6.0 = 11.08
    expect(res.costOfEquity).toBeCloseTo(12.35, 4);
    expect(res.afterTaxCostOfDebt).toBeCloseTo(6.0, 4);
    expect(res.wacc).toBeCloseTo(11.08, 4);
  });

  it('evaluates RELIANCE.NS using standard FCFF and respects manual overrides', () => {
    const reliance = getSeedTicker('RELIANCE.NS')!;
    const base = evaluateTicker(
      reliance,
      reliance.defaultAssumptions,
      reliance.defaultWacc,
      {},
    );
    expect(base.methodology).toBe('fcff');
    expect(base.rows).toHaveLength(10);
    expect(base.bridge.intrinsicPerShare).toBeGreaterThan(1000);
    expect(base.sensitivity.cells).toHaveLength(5);
    expect(base.sensitivity.cells[0]).toHaveLength(5);

    const overridden = runCorporateDcf(
      reliance,
      reliance.defaultAssumptions,
      reliance.defaultWacc,
      { '0:ebit': 200000 },
    );
    expect(overridden.rows[0].ebit).toBe(200000);
    expect(overridden.bridge.intrinsicPerShare).toBeGreaterThan(base.bridge.intrinsicPerShare);
  });

  it('detects HDFCBANK.NS as Financial Services and switches to Residual Income Mode', () => {
    const hdfc = getSeedTicker('HDFCBANK.NS')!;
    expect(isFinancialInstitution(hdfc)).toBe(true);

    const res = evaluateTicker(hdfc, hdfc.defaultAssumptions, hdfc.defaultWacc, {});
    expect(res.methodology).toBe('residual_income');
    expect(res.diagnostics.isFinancialSector).toBe(true);
    expect(res.bridge.currentBookValue).toBe(hdfc.currentBookValue);
    expect(res.bridge.intrinsicPerShare).toBeGreaterThan(hdfc.currentBookValue / hdfc.dilutedShares);

    const customRi = runResidualIncomeModel(
      hdfc,
      { ...hdfc.defaultAssumptions, roe: 20.0 },
      hdfc.defaultWacc,
      {},
    );
    expect(customRi.bridge.intrinsicPerShare).toBeGreaterThan(res.bridge.intrinsicPerShare);
  });

  it('flags non-convergent terminal growth >= WACC in diagnostics', () => {
    const aapl = getSeedTicker('AAPL')!;
    const res = evaluateTicker(
      aapl,
      { ...aapl.defaultAssumptions, useCustomWacc: true, waccOverride: 6.0, terminalGrowth: 6.5 },
      aapl.defaultWacc,
      {},
    );
    expect(res.diagnostics.isConvergent).toBe(false);
  });

  it('formats INR Cr and USD M cleanly without double unit stacking', () => {
    expect(formatCompactScale(2_460_000, '₹', 'Cr')).toBe('₹24.60 L Cr');
    expect(formatCompactScale(85_400, '₹', 'Cr')).toBe('₹85,400 Cr');
    expect(formatCompactScale(3_190_000, '$', 'M')).toBe('$3.19T');
    expect(formatCompactScale(980_420, '$', 'M')).toBe('$980.42B');
  });

  it('generates entry scorecard, good/bad bullets, ETF guardrail, and live glossary context', () => {
    const reliance = getSeedTicker('RELIANCE.NS')!;
    const val = evaluateTicker(reliance, reliance.defaultAssumptions, reliance.defaultWacc, {});
    const card = buildEntryScorecard(reliance, reliance.defaultAssumptions, reliance.defaultWacc, val);
    expect(card.blocks).toHaveLength(4);
    expect(card.whatsGood.length).toBeGreaterThan(0);
    expect(card.whatsBad.length).toBeGreaterThan(0);
    expect(card.signal).toBe('Attractive Entry Zone');

    expect(isEtfOrFund({ ...reliance, quoteType: 'ETF' })).toBe(true);
    expect(isEtfOrFund(reliance)).toBe(false);

    const keys = Object.keys(GLOSSARY) as Array<keyof typeof GLOSSARY>;
    expect(keys.length).toBeGreaterThanOrEqual(19);
    for (const k of keys) {
      const live = GLOSSARY[k].getLiveContext({
        ticker: reliance,
        assumptions: reliance.defaultAssumptions,
        waccInputs: reliance.defaultWacc,
        valuation: val,
      });
      expect(live.length).toBeGreaterThan(0);
    }
  });

  it('projects Step-Up SIP & Lump-Sum wealth and 5x5 maturity matrix for Mutual Funds', () => {
    const ppfas = getSeedMutualFund('AMFI:122639')!;
    const sip = defaultSipAssumptions(ppfas);
    const res = evaluateSipProjection(ppfas, sip);
    expect(res.yearlySeries).toHaveLength(sip.horizonYears);
    expect(res.finalCorpus).toBeGreaterThan(res.totalInvested);
    expect(res.wealthMultiple).toBeGreaterThan(1.5);
    expect(res.matrix).toHaveLength(5);
    expect(res.matrix[0]).toHaveLength(5);
    expect(res.whatsGood.length).toBeGreaterThan(0);
  });

  it('evaluates Crypto Market Cap & Supply Dilution scenario and 5x5 matrix', () => {
    const btc = getSeedCrypto('BTC-USD')!;
    const base = defaultCryptoAssumptions(btc);
    const res = evaluateCryptoScenario(btc, base);
    expect(res.impliedPrice).toBeGreaterThan(btc.spotPrice);
    expect(res.upsidePct).toBeGreaterThan(0);
    expect(res.circulatingPct).toBeGreaterThan(90);
    expect(res.matrix).toHaveLength(5);
    expect(res.matrix[0]).toHaveLength(5);
    expect(res.whatsGood.length).toBeGreaterThan(0);
  });
});
