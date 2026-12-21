import type {
  CryptoProfile,
  DataFreshnessState,
  DataProvenance,
  MutualFundProfile,
  TickerProfile,
} from '../../types/valuation';
import type { TrustTransparencyInfo } from '../types/snapshot';
import { formatSnapshotDate } from '../utils/formatters';

const STALE_THRESHOLD_MS = 7 * 24 * 60 * 60 * 1000;

export function resolveFreshnessState(options: {
  isSeed?: boolean;
  provenance?: DataProvenance;
  hasMissingCritical?: boolean;
  lastUpdated?: string;
}): {
  state: DataFreshnessState;
  label: string;
  detail: string;
} {
  const { isSeed, provenance, hasMissingCritical, lastUpdated } = options;

  if (isSeed && !provenance) {
    return {
      state: 'illustrative',
      label: 'Illustrative Seed Data',
      detail:
        'Displayed from AXIOM’s bundled reference snapshot because live market data has not loaded yet.',
    };
  }

  if (provenance?.isFallback) {
    return {
      state: 'illustrative',
      label: 'Fallback / Illustrative',
      detail:
        'Live upstream data could not be retrieved; fallback reference figures are displayed.',
    };
  }

  const tsRaw = provenance?.retrievedAt || lastUpdated || provenance?.marketTimestamp;
  const tsMs = tsRaw ? Date.parse(tsRaw) : Number.NaN;
  if (Number.isFinite(tsMs) && Date.now() - tsMs > STALE_THRESHOLD_MS) {
    return {
      state: 'stale',
      label: 'Stale',
      detail: `Last market observation was ${formatSnapshotDate(tsRaw)}. Refresh when connected.`,
    };
  }

  if (
    hasMissingCritical ||
    (provenance?.estimatedFields && provenance.estimatedFields.length > 0) ||
    (provenance?.missingFields && provenance.missingFields.length > 2)
  ) {
    return {
      state: 'partial',
      label: provenance?.isDelayed ? 'Delayed · Partial' : 'Partial Data',
      detail:
        'Core quotes are loaded, while some statement line items are missing or estimated from summary ratios.',
    };
  }

  if (provenance?.isDelayed) {
    return {
      state: 'delayed',
      label: 'Delayed Market Feed',
      detail:
        provenance.quoteDelayNote ||
        'Market prices and statements reflect standard exchange-delayed public feeds, not real-time ticks.',
    };
  }

  return {
    state: 'available',
    label: 'Live Feed',
    detail: 'Public market data retrieved cleanly without missing core statement lines.',
  };
}

export function buildEquityTrustInfo(
  ticker: TickerProfile,
  methodologyLabel: string,
  assumptionsSummary: Array<{ label: string; value: string }>,
  calculationTimestamp: string,
): TrustTransparencyInfo {
  const isBundledSeed = Boolean(ticker.isSeed && !ticker.provenance);
  const prov = ticker.provenance;
  const estimated = Array.from(
    new Set([
      ...(ticker.estimatedFields || []),
      ...(prov?.estimatedFields || []),
    ]),
  );
  const unavailable = Array.from(new Set(prov?.missingFields || []));
  const hasMissingCritical =
    ticker.spotPrice <= 0 ||
    ticker.ltmRevenue <= 0 ||
    unavailable.includes('annualStatements');

  const freshness = resolveFreshnessState({
    isSeed: ticker.isSeed,
    provenance: prov,
    hasMissingCritical,
    lastUpdated: ticker.lastUpdated,
  });

  const latestPeriod =
    ticker.historical.length > 0
      ? ticker.historical[ticker.historical.length - 1].year
      : 'Unavailable';

  const reportedFields: string[] = [];
  if (ticker.spotPrice > 0) reportedFields.push('Share price');
  if (ticker.ltmRevenue > 0) reportedFields.push('Revenue (LTM)');
  if (Number.isFinite(ticker.ltmEbit)) reportedFields.push('Operating profit (EBIT)');
  if (Number.isFinite(ticker.ltmNetIncome)) reportedFields.push('Net income');
  if (ticker.currentBookValue > 0 && !unavailable.includes('bookValue')) {
    reportedFields.push('Book value of equity');
  }
  if (!estimated.includes('da')) reportedFields.push('Depreciation & Amortization');
  if (!estimated.includes('capex')) reportedFields.push('Capital expenditures');
  if (!estimated.includes('nwcChange')) reportedFields.push('Working capital change');

  return {
    freshnessState: freshness.state,
    freshnessLabel: freshness.label,
    freshnessDetail: freshness.detail,
    marketDataProvider: isBundledSeed
      ? 'AXIOM Bundled Seed Reference (not live exchange feed)'
      : prov?.quoteProvider || 'Yahoo Finance (yahoo-finance2)',
    financialStatementProvider: isBundledSeed
      ? 'AXIOM Bundled Seed Reference'
      : prov?.fundamentalsProvider || 'Yahoo Finance (yahoo-finance2)',
    reportingPeriod: prov?.reportingPeriod || latestPeriod,
    marketObservationTime: prov?.marketTimestamp
      ? formatSnapshotDate(prov.marketTimestamp)
      : ticker.lastUpdated
        ? formatSnapshotDate(ticker.lastUpdated)
        : isBundledSeed
          ? 'Bundled reference snapshot'
          : 'Unavailable',
    apiRetrievalTime: prov?.retrievedAt
      ? formatSnapshotDate(prov.retrievedAt)
      : isBundledSeed
        ? 'Not fetched live yet'
        : 'Unavailable',
    modelCalculationTime: formatSnapshotDate(calculationTimestamp),
    methodology: methodologyLabel,
    reportedFields,
    estimatedFields: estimated,
    unavailableFields: unavailable,
    assumptionsSummary,
    sourceLinks:
      prov?.sourceLinks && prov.sourceLinks.length > 0
        ? prov.sourceLinks
        : isBundledSeed
          ? []
          : [
              {
                label: 'Yahoo Finance Quote',
                url: `https://finance.yahoo.com/quote/${encodeURIComponent(ticker.symbol)}`,
              },
            ],
  };
}

export function buildFundTrustInfo(
  fund: MutualFundProfile,
  assumptionsSummary: Array<{ label: string; value: string }>,
  calculationTimestamp: string,
): TrustTransparencyInfo {
  const isBundledSeed = Boolean(fund.isSeed && !fund.provenance);
  const prov = fund.provenance;
  const freshness = resolveFreshnessState({
    isSeed: fund.isSeed,
    provenance: prov,
    hasMissingCritical: fund.latestNav <= 0,
    lastUpdated: fund.navDate,
  });

  const reportedFields: string[] = [];
  if (fund.latestNav > 0) reportedFields.push('Latest NAV / price');
  if (fund.cagr1Y !== null) reportedFields.push('1Y historical return');
  if (fund.cagr3Y !== null) reportedFields.push('3Y historical return');
  if (fund.cagr5Y !== null) reportedFields.push('5Y historical return');
  if (fund.history.length >= 2) reportedFields.push('Historical NAV series');

  const unavailableFields = [
    ...(prov?.missingFields || [
      'expenseRatio',
      'fundManager',
      'benchmarkReturn',
      'portfolioHoldings',
      'riskRating',
    ]),
  ];
  if (fund.cagr3Y === null) unavailableFields.push('3Y return history');
  if (fund.cagr5Y === null) unavailableFields.push('5Y return history');

  return {
    freshnessState: freshness.state,
    freshnessLabel: freshness.label,
    freshnessDetail: freshness.detail,
    marketDataProvider: isBundledSeed
      ? 'AXIOM Bundled Seed Reference (not live AMFI/exchange feed)'
      : prov?.quoteProvider ||
        (fund.source === 'amfi' ? 'AMFI NAV feed via MFapi.in' : 'Yahoo Finance (yahoo-finance2)'),
    financialStatementProvider: isBundledSeed
      ? 'AXIOM Bundled Seed Reference'
      : prov?.fundamentalsProvider ||
        (fund.source === 'amfi' ? 'MFapi.in scheme metadata' : 'Yahoo Finance fundProfile'),
    reportingPeriod: fund.navDate || 'Unavailable',
    marketObservationTime: formatSnapshotDate(fund.navDate),
    apiRetrievalTime: prov?.retrievedAt
      ? formatSnapshotDate(prov.retrievedAt)
      : isBundledSeed
        ? 'Not fetched live yet'
        : 'Unavailable',
    modelCalculationTime: formatSnapshotDate(calculationTimestamp),
    methodology: 'Historical NAV compounding & Step-Up SIP projection',
    reportedFields,
    estimatedFields: [],
    unavailableFields: Array.from(new Set(unavailableFields)),
    assumptionsSummary,
    sourceLinks: prov?.sourceLinks || [],
  };
}

export function buildCryptoTrustInfo(
  token: CryptoProfile,
  assumptionsSummary: Array<{ label: string; value: string }>,
  calculationTimestamp: string,
): TrustTransparencyInfo {
  const isBundledSeed = Boolean(token.isSeed && !token.provenance);
  const prov = token.provenance;
  const freshness = resolveFreshnessState({
    isSeed: token.isSeed,
    provenance: prov,
    hasMissingCritical: token.spotPrice <= 0 || token.marketCap <= 0,
    lastUpdated: token.lastUpdated,
  });

  const reportedFields: string[] = [];
  if (token.spotPrice > 0) reportedFields.push('Spot price');
  if (token.marketCap > 0) reportedFields.push('Market capitalization');
  if (token.circulatingSupply > 0) reportedFields.push('Circulating supply');
  if (token.maxSupply !== null && token.maxSupply > 0) reportedFields.push('Maximum supply');
  if (token.volume24h > 0) reportedFields.push('24h trading volume');
  if (token.athPrice > 0) reportedFields.push('Historical high reference');

  const unavailableFields: string[] = [
    ...(token.maxSupply === null ? ['Maximum supply cap (uncapped or not reported)'] : []),
    'On-chain protocol revenue & fee burn',
    'Token unlock schedule dates',
  ];

  return {
    freshnessState: freshness.state,
    freshnessLabel: freshness.label,
    freshnessDetail: freshness.detail,
    marketDataProvider: isBundledSeed
      ? 'AXIOM Bundled Seed Reference (not live feed)'
      : prov?.quoteProvider || 'Yahoo Finance (yahoo-finance2)',
    financialStatementProvider: 'Not applicable (non-corporate digital asset)',
    reportingPeriod: prov?.reportingPeriod || 'Spot / 24h',
    marketObservationTime: prov?.marketTimestamp
      ? formatSnapshotDate(prov.marketTimestamp)
      : token.lastUpdated
        ? formatSnapshotDate(token.lastUpdated)
        : isBundledSeed
          ? 'Bundled reference snapshot'
          : 'Unavailable',
    apiRetrievalTime: prov?.retrievedAt
      ? formatSnapshotDate(prov.retrievedAt)
      : isBundledSeed
        ? 'Not fetched live yet'
        : 'Unavailable',
    modelCalculationTime: formatSnapshotDate(calculationTimestamp),
    methodology: 'Market Cap & Supply Dilution Scenario Engine (hypothetical)',
    reportedFields,
    estimatedFields: [],
    unavailableFields,
    assumptionsSummary,
    sourceLinks: prov?.sourceLinks || [],
  };
}
