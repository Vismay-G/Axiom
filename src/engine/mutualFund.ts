import type {
  MutualFundProfile,
  SipAssumptions,
  SipMatrixCell,
  SipProjectionResult,
  SipYearlyPoint,
} from '../types/valuation';

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function defaultSipAssumptions(fund: MutualFundProfile): SipAssumptions {
  const isInr = fund.currency === 'INR';
  const refCagr = fund.cagr5Y ?? fund.cagr3Y ?? fund.cagr1Y ?? 12.5;
  return {
    monthlySip: isInr ? 15000 : 500,
    initialLumpSum: isInr ? 100000 : 2500,
    annualStepUpPct: 10,
    horizonYears: 10,
    expectedCagrPct: Number(clamp(refCagr, 6, 20).toFixed(1)),
  };
}

function simulateCorpus(
  monthlySip: number,
  initialLumpSum: number,
  annualStepUpPct: number,
  horizonYears: number,
  expectedCagrPct: number,
): { totalInvested: number; finalCorpus: number; yearlySeries: SipYearlyPoint[] } {
  const years = Math.max(1, Math.min(25, Math.round(horizonYears)));
  const annualRate = clamp(expectedCagrPct, 0.1, 40) / 100;
  const monthlyRate = Math.pow(1 + annualRate, 1 / 12) - 1;
  const stepUp = clamp(annualStepUpPct, 0, 50) / 100;

  let corpus = Math.max(0, initialLumpSum);
  let totalInvested = Math.max(0, initialLumpSum);
  let currentMonthlySip = Math.max(0, monthlySip);
  const yearlySeries: SipYearlyPoint[] = [];

  for (let yr = 1; yr <= years; yr++) {
    for (let m = 0; m < 12; m++) {
      corpus = (corpus + currentMonthlySip) * (1 + monthlyRate);
      totalInvested += currentMonthlySip;
    }
    yearlySeries.push({
      year: yr,
      label: `Y${yr}`,
      invested: Math.round(totalInvested),
      corpus: Math.round(corpus),
      wealthGained: Math.round(Math.max(0, corpus - totalInvested)),
    });
    currentMonthlySip *= 1 + stepUp;
  }

  return {
    totalInvested: Math.round(totalInvested),
    finalCorpus: Math.round(corpus),
    yearlySeries,
  };
}

function buildFundScorecard(
  fund: MutualFundProfile,
  assumptions: SipAssumptions,
  wealthMultiple: number,
): { whatsGood: string[]; whatsBad: string[] } {
  const whatsGood: string[] = [];
  const whatsBad: string[] = [];

  if (fund.plan === 'Direct') {
    whatsGood.push(
      'Direct Plan structure avoids 0.6%–1.2% annual distributor trail commissions, keeping more compounding inside your corpus.',
    );
  } else if (fund.plan === 'ETF') {
    whatsGood.push(
      'Exchange-traded index structure keeps expense drag minimal with intraday market liquidity.',
    );
  } else if (fund.plan === 'Global Fund') {
    whatsGood.push(
      'Low-cost institutional index share class captures broad market compounding with minimal tracking friction.',
    );
  } else {
    whatsBad.push(
      'Regular Plan embeds ongoing distributor commissions (~0.8%–1.2%/yr) that compound into meaningful long-term drag versus Direct Plans.',
    );
  }

  if (fund.cagr5Y !== null && fund.cagr5Y >= 14) {
    whatsGood.push(
      `Strong 5-year track record (${fund.cagr5Y.toFixed(1)}% CAGR) demonstrates resilience across market cycles.`,
    );
  } else if (fund.cagr3Y !== null && fund.cagr3Y >= 12) {
    whatsGood.push(
      `Solid 3-year compounding (${fund.cagr3Y.toFixed(1)}% CAGR) outpaces typical sovereign bond yields.`,
    );
  } else if (fund.cagr1Y !== null && fund.cagr1Y < 8) {
    whatsBad.push(
      `Recent 1-year return (${fund.cagr1Y.toFixed(1)}%) reflects muted near-term momentum or benchmark consolidation.`,
    );
  }

  if (wealthMultiple >= 2.2) {
    whatsGood.push(
      `At ${assumptions.horizonYears}Y with ${assumptions.annualStepUpPct}% step-up, compounding multiplies invested capital ${wealthMultiple.toFixed(2)}×.`,
    );
  } else {
    whatsBad.push(
      `Short ${assumptions.horizonYears}Y horizon limits compounding velocity (${wealthMultiple.toFixed(2)}× invested); extending horizon boosts wealth share.`,
    );
  }

  if (fund.dayChangePct <= -1.5) {
    whatsBad.push(
      `Sharp 1D NAV pullback (${fund.dayChangePct.toFixed(2)}%) signals elevated short-term equity volatility.`,
    );
  }

  if (whatsGood.length === 0) {
    whatsGood.push('Systematic monthly SIP averaging smooths out timing risk across NAV swings.');
  }
  if (whatsBad.length === 0) {
    whatsBad.push(
      'Equity & index funds remain exposed to cyclical market drawdowns — avoid relying on 1Y returns for short-term goals.',
    );
  }

  return { whatsGood, whatsBad };
}

export function evaluateSipProjection(
  fund: MutualFundProfile,
  assumptions: SipAssumptions,
): SipProjectionResult {
  const { totalInvested, finalCorpus, yearlySeries } = simulateCorpus(
    assumptions.monthlySip,
    assumptions.initialLumpSum,
    assumptions.annualStepUpPct,
    assumptions.horizonYears,
    assumptions.expectedCagrPct,
  );

  const wealthGained = Math.max(0, finalCorpus - totalInvested);
  const wealthMultiple = totalInvested > 0 ? finalCorpus / totalInvested : 1;

  // 5x5 Horizon (cols) x Return % (rows) matrix
  const baseH = clamp(Math.round(assumptions.horizonYears), 3, 21);
  const hOffsets = [-4, -2, 0, 2, 4];
  const horizonAxis = hOffsets.map((d) => clamp(baseH + d, 1, 25));
  // Ensure distinct ascending horizons
  for (let i = 1; i < horizonAxis.length; i++) {
    if (horizonAxis[i] <= horizonAxis[i - 1]) {
      horizonAxis[i] = Math.min(25, horizonAxis[i - 1] + 1);
    }
  }

  const baseR = Number(clamp(assumptions.expectedCagrPct, 6, 20).toFixed(1));
  const rOffsets = [-4, -2, 0, 2, 4];
  const cagrAxis = rOffsets.map((d) => Number(clamp(baseR + d, 4, 24).toFixed(1)));

  const matrix: SipMatrixCell[][] = cagrAxis.map((cagrPct) =>
    horizonAxis.map((h) => {
      const sim = simulateCorpus(
        assumptions.monthlySip,
        assumptions.initialLumpSum,
        assumptions.annualStepUpPct,
        h,
        cagrPct,
      );
      return {
        horizonYears: h,
        cagrPct,
        finalCorpus: sim.finalCorpus,
        wealthGained: Math.max(0, sim.finalCorpus - sim.totalInvested),
        isCurrent:
          h === Math.round(assumptions.horizonYears) &&
          Math.abs(cagrPct - baseR) < 0.05,
      };
    }),
  );

  const { whatsGood, whatsBad } = buildFundScorecard(fund, assumptions, wealthMultiple);

  return {
    totalInvested,
    wealthGained,
    finalCorpus,
    wealthMultiple: Number(wealthMultiple.toFixed(2)),
    yearlySeries,
    horizonAxis,
    cagrAxis,
    matrix,
    whatsGood,
    whatsBad,
  };
}

export function formatFundCurrency(amount: number, currency: string, symbol: string): string {
  if (!Number.isFinite(amount)) return `${symbol}0`;
  if (currency === 'INR') {
    const abs = Math.abs(amount);
    if (abs >= 1e7) return `${symbol}${(amount / 1e7).toFixed(2)} Cr`;
    if (abs >= 1e5) return `${symbol}${(amount / 1e5).toFixed(2)} L`;
    return `${symbol}${Math.round(amount).toLocaleString('en-IN')}`;
  }
  const abs = Math.abs(amount);
  if (abs >= 1e6) return `${symbol}${(amount / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${symbol}${(amount / 1e3).toFixed(1)}K`;
  return `${symbol}${Math.round(amount).toLocaleString('en-US')}`;
}
