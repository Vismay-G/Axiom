import { presetCryptoAssumptions, evaluateCryptoScenario } from '../../engine/crypto';
import type {
  CryptoAssumptions,
  CryptoProfile,
  CryptoScenarioId,
  CryptoValuationResult,
} from '../../types/valuation';
import type {
  CryptoSnapshotModel,
  SnapshotClaim,
  SnapshotPoint,
} from '../types/snapshot';
import {
  formatCompactNumber,
  formatSnapshotDate,
  formatTokenPrice,
  formatUsdCompact,
} from '../utils/formatters';
import { buildCryptoTrustInfo } from './provenance';

export function buildCryptoSnapshot(params: {
  token: CryptoProfile;
  assumptions: CryptoAssumptions;
  valuation: CryptoValuationResult;
  calculationTimestamp?: string;
}): CryptoSnapshotModel {
  const {
    token,
    assumptions,
    valuation,
    calculationTimestamp = new Date().toISOString(),
  } = params;

  const hasMaxSupply = token.maxSupply !== null && token.maxSupply > 0;
  const circulatingPct = valuation.circulatingPct;
  const drawdownAbs = Math.abs(token.drawdownFromAthPct);

  const summaryClaims: SnapshotClaim[] = [
    {
      id: 'crypto-identity',
      text: `${token.name} (${token.symbol}) is a digital cryptocurrency asset trading near ${formatTokenPrice(token.spotPrice)} with a total market value of ${formatUsdCompact(token.marketCap)}.`,
      dataKind: 'REPORTED',
      evidenceRefs: ['spotPrice', 'marketCap'],
    },
    {
      id: 'crypto-supply',
      text: hasMaxSupply && circulatingPct !== null
        ? `${circulatingPct.toFixed(1)}% of its ${formatCompactNumber(token.maxSupply!)} maximum coin cap is currently in circulation.`
        : 'It does not have a fixed maximum supply cap, so ongoing issuance depends on protocol rules.',
      dataKind: hasMaxSupply ? 'CALCULATED' : 'REPORTED',
      evidenceRefs: ['circulatingSupply', 'maxSupply'],
    },
    {
      id: 'crypto-drawdown',
      text: `It sits ${drawdownAbs.toFixed(1)}% below its recorded high of ${formatTokenPrice(token.athPrice)}, reflecting high historical price volatility.`,
      dataKind: 'CALCULATED',
      evidenceRefs: ['athPrice', 'drawdownFromAthPct'],
    },
  ];

  const keyMetrics: CryptoSnapshotModel['keyMetrics'] = [
    {
      id: 'mcap',
      label: 'Market Capitalization',
      value: token.marketCap > 0 ? formatUsdCompact(token.marketCap) : 'Unavailable',
      plainExplanation:
        'Total value of all coins currently circulating (Current Price × Circulating Supply).',
      dataKind: token.marketCap > 0 ? 'REPORTED' : 'UNAVAILABLE',
      evidenceRef: `marketCap = ${token.marketCap}`,
    },
    {
      id: 'fdv',
      label: 'Fully Diluted Valuation (FDV)',
      value: token.fdv > 0 ? formatUsdCompact(token.fdv) : 'Unavailable',
      plainExplanation: hasMaxSupply
        ? 'Theoretical network value if every coin up to the maximum supply cap were already circulating.'
        : 'Matches current Market Cap because no hard maximum supply cap is defined.',
      dataKind: token.fdv > 0 ? 'CALCULATED' : 'UNAVAILABLE',
      evidenceRef: `fdv = ${token.fdv}`,
    },
    {
      id: 'circ-supply',
      label: 'Circulating Supply',
      value:
        token.circulatingSupply > 0
          ? `${formatCompactNumber(token.circulatingSupply)}${circulatingPct !== null ? ` (${circulatingPct.toFixed(1)}%)` : ''}`
          : 'Unavailable',
      plainExplanation:
        'Coins currently active and tradable in the market, excluding locked or unmined supply.',
      dataKind: token.circulatingSupply > 0 ? 'REPORTED' : 'UNAVAILABLE',
      evidenceRef: `circulatingSupply = ${token.circulatingSupply}`,
    },
    {
      id: 'max-supply',
      label: 'Maximum Supply',
      value: hasMaxSupply ? formatCompactNumber(token.maxSupply!) : 'Uncapped / Not set',
      plainExplanation: hasMaxSupply
        ? 'The hard upper limit on total coins that can ever exist under the protocol.'
        : 'No fixed lifetime supply limit is reported; new coins may continue entering circulation.',
      dataKind: hasMaxSupply ? 'REPORTED' : 'UNAVAILABLE',
      evidenceRef: `maxSupply = ${token.maxSupply === null ? 'null' : token.maxSupply}`,
    },
    {
      id: 'vol-24h',
      label: '24h Trading Volume',
      value:
        token.volume24h > 0
          ? `${formatUsdCompact(token.volume24h)} (${valuation.volumeToMcapPct.toFixed(1)}% turnover)`
          : 'Unavailable',
      plainExplanation:
        'Total dollar value traded over the past 24 hours; higher turnover relative to market cap usually means easier buying and selling.',
      dataKind: token.volume24h > 0 ? 'REPORTED' : 'UNAVAILABLE',
      evidenceRef: `volume24h = ${token.volume24h}`,
    },
    {
      id: 'ath-drawdown',
      label: 'Drawdown from High',
      value:
        token.athPrice > 0
          ? `${token.drawdownFromAthPct.toFixed(1)}% (High: ${formatTokenPrice(token.athPrice)})`
          : 'Unavailable',
      plainExplanation:
        'How far the current price sits below its historical peak, illustrating potential downside swings.',
      dataKind: token.athPrice > 0 ? 'CALCULATED' : 'UNAVAILABLE',
      evidenceRef: `athPrice = ${token.athPrice}, spotPrice = ${token.spotPrice}`,
    },
  ];

  // Hypothetical Scenarios from existing crypto engine (explicitly NOT intrinsic valuation)
  const scenarioDefs: Array<{ id: CryptoScenarioId; label: string; note: string }> = [
    {
      id: 'conservative',
      label: 'Conservative',
      note: 'Lower network valuation with higher assumed supply release.',
    },
    {
      id: 'base',
      label: 'Base',
      note: 'Moderate expansion in network market cap with gradual supply growth.',
    },
    {
      id: 'bull',
      label: 'Bull',
      note: 'Higher adoption market cap scenario with lower supply dilution drag.',
    },
  ];

  const scenarios: CryptoSnapshotModel['scenarios'] = scenarioDefs.map((def) => {
    const preset =
      assumptions.scenario === def.id
        ? assumptions
        : presetCryptoAssumptions(token, def.id);
    const sim = evaluateCryptoScenario(token, preset);
    return {
      id: def.id,
      label: def.label,
      targetMarketCapFormatted: formatUsdCompact(preset.targetMarketCapUsd * 1e9),
      supplyDilutionPct: preset.supplyDilutionPct,
      impliedPriceFormatted: formatTokenPrice(sim.impliedPrice),
      changeFromSpotPct: sim.upsidePct,
      note: def.note,
    };
  });

  const strengths: SnapshotPoint[] = [];
  const risks: SnapshotPoint[] = [];

  if (circulatingPct !== null && circulatingPct >= 75) {
    strengths.push({
      id: 'high-circ',
      title: `${circulatingPct.toFixed(1)}% of max supply already circulates`,
      summary: 'Most coins are already in circulation, limiting future supply unlock pressure.',
      dataKind: 'CALCULATED',
      reportingPeriod: 'Spot / 24h',
      evidenceRefs: ['circulatingSupply', 'maxSupply'],
      underlyingNumbers: [
        { label: 'Circulating', value: formatCompactNumber(token.circulatingSupply) },
        { label: 'Max Supply', value: formatCompactNumber(token.maxSupply!) },
      ],
    });
  } else if (circulatingPct !== null && circulatingPct < 60) {
    risks.push({
      id: 'unlock-dilution',
      title: `Only ${circulatingPct.toFixed(1)}% of max supply is circulating`,
      summary: `Remaining locked supply (${valuation.fdvToMcap.toFixed(2)}x FDV/MCap) can create dilution if unlocked rapidly.`,
      dataKind: 'CALCULATED',
      reportingPeriod: 'Spot / 24h',
      evidenceRefs: ['circulatingSupply', 'maxSupply', 'fdv'],
      underlyingNumbers: [
        { label: 'Market Cap', value: formatUsdCompact(token.marketCap) },
        { label: 'FDV', value: formatUsdCompact(token.fdv) },
      ],
    });
  } else if (!hasMaxSupply) {
    risks.push({
      id: 'uncapped-supply',
      title: 'No fixed maximum supply cap',
      summary: 'Because max supply is uncapped or unspecified, ongoing issuance can dilute holders unless offset by fee burns.',
      dataKind: 'REPORTED',
      reportingPeriod: 'Spot / 24h',
      evidenceRefs: ['maxSupply = null'],
      underlyingNumbers: [
        { label: 'Circulating Supply', value: formatCompactNumber(token.circulatingSupply) },
        { label: 'Max Supply', value: 'Uncapped / Not set' },
      ],
    });
  }

  if (valuation.volumeToMcapPct >= 3) {
    strengths.push({
      id: 'deep-liquidity',
      title: `Active daily trading liquidity (${valuation.volumeToMcapPct.toFixed(1)}% turnover)`,
      summary: `${formatUsdCompact(token.volume24h)} in 24h volume relative to market cap supports smooth order execution.`,
      dataKind: 'CALCULATED',
      reportingPeriod: '24h',
      evidenceRefs: ['volume24h', 'marketCap'],
      underlyingNumbers: [
        { label: '24h Volume', value: formatUsdCompact(token.volume24h) },
        { label: 'Market Cap', value: formatUsdCompact(token.marketCap) },
      ],
    });
  } else if (token.volume24h > 0) {
    risks.push({
      id: 'moderate-turnover',
      title: `Lower 24h turnover (${valuation.volumeToMcapPct.toFixed(1)}% of market cap)`,
      summary: 'Thinner daily trading volume can amplify sharp price swings during market stress.',
      dataKind: 'CALCULATED',
      reportingPeriod: '24h',
      evidenceRefs: ['volume24h', 'marketCap'],
      underlyingNumbers: [
        { label: '24h Volume', value: formatUsdCompact(token.volume24h) },
      ],
    });
  }

  if (drawdownAbs >= 40) {
    risks.push({
      id: 'ath-drawdown',
      title: `Large historical drawdown (${drawdownAbs.toFixed(1)}% below peak)`,
      summary: `Spot price (${formatTokenPrice(token.spotPrice)}) remains well below its recorded peak (${formatTokenPrice(token.athPrice)}), highlighting high volatility.`,
      dataKind: 'CALCULATED',
      reportingPeriod: 'Historical',
      evidenceRefs: ['athPrice', 'spotPrice'],
      underlyingNumbers: [
        { label: 'Current Price', value: formatTokenPrice(token.spotPrice) },
        { label: 'Recorded High', value: formatTokenPrice(token.athPrice) },
      ],
    });
  } else if (drawdownAbs <= 25 && token.athPrice > 0) {
    strengths.push({
      id: 'near-high',
      title: `Trading within ${drawdownAbs.toFixed(1)}% of recorded high`,
      summary: 'Price has held closer to its historical peak compared with deep drawdown cycles.',
      dataKind: 'CALCULATED',
      reportingPeriod: 'Historical',
      evidenceRefs: ['athPrice', 'spotPrice'],
      underlyingNumbers: [
        { label: 'Current Price', value: formatTokenPrice(token.spotPrice) },
        { label: 'Recorded High', value: formatTokenPrice(token.athPrice) },
      ],
    });
  }

  const termsExplained = [
    {
      term: 'Market Capitalization',
      explanation: 'Current coin price multiplied by coins currently circulating in public hands.',
    },
    {
      term: 'Supply Dilution & FDV',
      explanation:
        'When new coins unlock or are minted, each coin represents a smaller slice of total network value. FDV shows value if maximum supply were already circulating.',
    },
    {
      term: 'Circulating vs Maximum Supply',
      explanation:
        'Circulating supply is tradable today; maximum supply is the protocol cap (if one exists). Some networks like Ethereum have no fixed cap.',
    },
    {
      term: 'Historical Price Volatility',
      explanation:
        'Cryptocurrencies have no corporate cash-flow anchor and frequently experience 50%–80% drawdowns during market cycles.',
    },
  ];

  const assumptionsSummary = [
    { label: 'Active Scenario', value: assumptions.scenario.toUpperCase() },
    { label: 'Hypothetical Target MCap', value: formatUsdCompact(assumptions.targetMarketCapUsd * 1e9) },
    { label: 'Assumed Supply Dilution', value: `${assumptions.supplyDilutionPct.toFixed(0)}%` },
  ];

  return {
    kind: 'crypto',
    workspace: 'crypto',
    category: 'crypto',
    symbol: token.symbol,
    name: token.name,
    currency: token.currency,
    currencySymbol: token.currencySymbol,
    spotPrice: token.spotPrice,
    spotPriceFormatted: formatTokenPrice(token.spotPrice),
    dayChangePct: token.dayChangePct,
    lastTimestampLabel:
      token.isSeed && !token.provenance
        ? 'Bundled reference snapshot'
        : formatSnapshotDate(token.provenance?.marketTimestamp || token.lastUpdated),
    summaryClaims,
    keyMetrics,
    scenarios,
    strengths: strengths.slice(0, 3),
    risks: risks.slice(0, 3),
    termsExplained,
    trust: buildCryptoTrustInfo(token, assumptionsSummary, calculationTimestamp),
    rawToken: token,
    rawAssumptions: assumptions,
    rawValuation: valuation,
  };
}
