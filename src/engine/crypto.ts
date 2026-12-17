import type {
  CryptoAssumptions,
  CryptoMatrixCell,
  CryptoProfile,
  CryptoScenarioId,
  CryptoValuationResult,
} from '../types/valuation';

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function presetCryptoAssumptions(
  token: CryptoProfile,
  scenario: CryptoScenarioId,
): CryptoAssumptions {
  const mcapBn = Math.max(0.5, token.marketCap / 1e9);
  const multiplier = scenario === 'conservative' ? 0.85 : scenario === 'base' ? 1.5 : 2.6;
  const targetMarketCapUsd = Number(clamp(mcapBn * multiplier, 0.5, 15000).toFixed(1));
  const hasLockedSupply =
    token.maxSupply !== null && token.maxSupply > token.circulatingSupply;
  const defaultDilution =
    scenario === 'conservative'
      ? hasLockedSupply
        ? 50
        : 8
      : scenario === 'base'
        ? hasLockedSupply
          ? 25
          : 5
        : hasLockedSupply
          ? 15
          : 3;

  return {
    scenario,
    targetMarketCapUsd,
    supplyDilutionPct: defaultDilution,
  };
}

export function defaultCryptoAssumptions(token: CryptoProfile): CryptoAssumptions {
  return presetCryptoAssumptions(token, 'base');
}

function computeImpliedPrice(
  token: CryptoProfile,
  targetMarketCapUsdBn: number,
  supplyDilutionPct: number,
): { impliedPrice: number; effectiveSupply: number; dilutionDragPct: number } {
  const targetMcap = Math.max(1e6, targetMarketCapUsdBn * 1e9);
  const circ = Math.max(1, token.circulatingSupply);
  const locked =
    token.maxSupply !== null && token.maxSupply > circ
      ? token.maxSupply - circ
      : 0;

  // If capped maxSupply exists, supplyDilutionPct represents % of locked tokens unlocking;
  // if uncapped, it represents cumulative % net supply issuance over the scenario horizon.
  const effectiveSupply =
    locked > 0
      ? circ + locked * clamp(supplyDilutionPct, 0, 100) / 100
      : circ * (1 + clamp(supplyDilutionPct, 0, 100) / 100);

  const impliedPrice = targetMcap / effectiveSupply;
  const undilutedPrice = targetMcap / circ;
  const dilutionDragPct =
    undilutedPrice > 0 ? ((impliedPrice - undilutedPrice) / undilutedPrice) * 100 : 0;

  return {
    impliedPrice,
    effectiveSupply,
    dilutionDragPct,
  };
}

export function evaluateCryptoScenario(
  token: CryptoProfile,
  assumptions: CryptoAssumptions,
): CryptoValuationResult {
  const spot = Math.max(1e-8, token.spotPrice);
  const { impliedPrice, effectiveSupply, dilutionDragPct } = computeImpliedPrice(
    token,
    assumptions.targetMarketCapUsd,
    assumptions.supplyDilutionPct,
  );

  const upsidePct = ((impliedPrice - spot) / spot) * 100;
  const impliedFdv =
    token.maxSupply !== null && token.maxSupply > 0
      ? impliedPrice * token.maxSupply
      : impliedPrice * effectiveSupply;

  const circulatingPct =
    token.maxSupply !== null && token.maxSupply > 0
      ? clamp((token.circulatingSupply / token.maxSupply) * 100, 0, 100)
      : null;

  const fdvToMcap = token.marketCap > 0 ? token.fdv / token.marketCap : 1;
  const volumeToMcapPct = token.marketCap > 0 ? (token.volume24h / token.marketCap) * 100 : 0;

  // 5x5 Target Market Cap (cols) x Supply Dilution % (rows)
  const centerMcap = Math.max(0.5, assumptions.targetMarketCapUsd);
  const mcapMultipliers = [0.6, 0.8, 1.0, 1.25, 1.5];
  const mcapAxis = mcapMultipliers.map((m) =>
    Number(clamp(centerMcap * m, 0.1, 20000).toFixed(centerMcap < 20 ? 2 : 1)),
  );

  const rawDil = clamp(Math.round(assumptions.supplyDilutionPct), 0, 100);
  const dilStart = clamp(rawDil - 10, 0, 80);
  const dilutionAxis = [
    dilStart,
    dilStart + 5,
    dilStart + 10,
    dilStart + 15,
    dilStart + 20,
  ];
  const closestDil = dilutionAxis.reduce((best, cur) =>
    Math.abs(cur - rawDil) < Math.abs(best - rawDil) ? cur : best,
  );

  const matrix: CryptoMatrixCell[][] = dilutionAxis.map((dil) =>
    mcapAxis.map((mcap) => {
      const sim = computeImpliedPrice(token, mcap, dil);
      const cellUpside = ((sim.impliedPrice - spot) / spot) * 100;
      return {
        targetMarketCapUsd: mcap,
        supplyDilutionPct: dil,
        impliedPrice: sim.impliedPrice,
        upsidePct: Number(cellUpside.toFixed(1)),
        isCurrent:
          Math.abs(mcap - mcapAxis[2]) < 1e-6 && dil === closestDil,
      };
    }),
  );

  const whatsGood: string[] = [];
  const whatsBad: string[] = [];

  if (circulatingPct !== null && circulatingPct >= 75) {
    whatsGood.push(
      `${circulatingPct.toFixed(1)}% of max supply is already circulating — low future token unlock dilution risk.`,
    );
  } else if (circulatingPct !== null && circulatingPct < 60) {
    whatsBad.push(
      `Only ${circulatingPct.toFixed(1)}% of max supply circulates (${fdvToMcap.toFixed(2)}× FDV/MCap) — locked unlocks can weigh on price.`,
    );
  } else if (token.maxSupply === null) {
    whatsBad.push(
      'Uncapped max supply protocol — monitor net issuance vs. fee burn in your dilution slider.',
    );
  }

  if (volumeToMcapPct >= 3) {
    whatsGood.push(
      `Deep 24h liquidity (${volumeToMcapPct.toFixed(1)}% daily turnover of market cap) supports tight institutional execution.`,
    );
  } else {
    whatsBad.push(
      `Moderate 24h turnover (${volumeToMcapPct.toFixed(1)}% of market cap) can amplify volatility during macro shocks.`,
    );
  }

  if (token.drawdownFromAthPct <= -50) {
    whatsBad.push(
      `Trading ${Math.abs(token.drawdownFromAthPct).toFixed(1)}% below All-Time High — requires strong adoption catalyst to reclaim peak valuation.`,
    );
  } else if (token.drawdownFromAthPct >= -25) {
    whatsGood.push(
      `Resilient price structure within ${Math.abs(token.drawdownFromAthPct).toFixed(1)}% of All-Time High.`,
    );
  }

  if (upsidePct > 20) {
    whatsGood.push(
      `Scenario implies +${upsidePct.toFixed(1)}% upside after ${Math.abs(dilutionDragPct).toFixed(1)}% dilution adjustment.`,
    );
  }

  if (whatsGood.length === 0) {
    whatsGood.push('Major crypto benchmark with transparent on-chain supply tracking.');
  }
  if (whatsBad.length === 0) {
    whatsBad.push('Digital assets carry high beta and macro liquidity sensitivity — size positions conservatively.');
  }

  return {
    impliedPrice,
    upsidePct: Number(upsidePct.toFixed(1)),
    impliedFdv,
    effectiveSupply,
    dilutionDragPct: Number(dilutionDragPct.toFixed(1)),
    circulatingPct: circulatingPct !== null ? Number(circulatingPct.toFixed(1)) : null,
    fdvToMcap: Number(fdvToMcap.toFixed(2)),
    volumeToMcapPct: Number(volumeToMcapPct.toFixed(2)),
    mcapAxis,
    dilutionAxis,
    matrix,
    whatsGood,
    whatsBad,
  };
}

export function formatUsdCompact(value: number): string {
  if (!Number.isFinite(value)) return '$0';
  const abs = Math.abs(value);
  if (abs >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(value / 1e6).toFixed(2)}M`;
  return `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

export function formatTokenPrice(price: number): string {
  if (!Number.isFinite(price)) return '$0.00';
  if (price >= 100) {
    return `$${price.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (price >= 1) {
    return `$${price.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 3,
    })}`;
  }
  return `$${price.toFixed(4)}`;
}
