import type {
  PeerMultiple,
  TickerProfile,
  ValuationMethodology,
} from '../types/valuation';

export interface MedianStat {
  value: number | null;
  count: number;
}

export interface PeerTableStats {
  marketCap: MedianStat;
  pe: MedianStat;
  evEbitda: MedianStat;
  evSales: MedianStat;
  pb: MedianStat;
  roe: MedianStat;
  roa: MedianStat;
  operatingMargin: MedianStat;
  revenueGrowth: MedianStat;
}

function canonicalTickerRoot(symbol: string): string {
  return symbol
    .trim()
    .toUpperCase()
    .replace(/\.(NS|BO|L|T|TO|V|HK|SS|SZ)$/i, '');
}

function canonicalCompanyName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(limited|ltd|incorporated|inc|corp|corporation|plc|co|adr|sa|ag|nv|holdings)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function isSyntheticPeerTicker(ticker: string): boolean {
  const upper = ticker.trim().toUpperCase();
  return /^PEER[_-]?\d+$/i.test(upper) || upper.startsWith('SYNTH_');
}

export function sanitizeAndDeduplicatePeers(
  peers: PeerMultiple[],
  activeTicker: TickerProfile,
  isBank: boolean,
): PeerMultiple[] {
  const activeRoot = canonicalTickerRoot(activeTicker.symbol);
  const activeName = canonicalCompanyName(activeTicker.name);
  const seenRoots = new Set<string>([activeRoot]);
  const seenNames = new Set<string>(activeName ? [activeName] : []);
  const result: PeerMultiple[] = [];

  for (const peer of peers) {
    const sym = peer.ticker.trim().toUpperCase();
    if (!sym || isSyntheticPeerTicker(sym)) continue;
    const root = canonicalTickerRoot(sym);
    const cname = canonicalCompanyName(peer.name || '');
    if (seenRoots.has(root)) continue;
    if (cname && seenNames.has(cname)) continue;

    seenRoots.add(root);
    if (cname) seenNames.add(cname);

    result.push({
      ...peer,
      ticker: sym,
      pe: peer.pe !== null && peer.pe > 0 ? peer.pe : null,
      evEbitda: isBank
        ? null
        : peer.evEbitda !== null && peer.evEbitda > 0
          ? peer.evEbitda
          : null,
      evSales: isBank
        ? null
        : peer.evSales !== null && peer.evSales > 0
          ? peer.evSales
          : null,
      pb: peer.pb !== undefined && peer.pb !== null && peer.pb > 0 ? peer.pb : null,
      roe:
        peer.roe !== undefined && peer.roe !== null && Number.isFinite(peer.roe)
          ? peer.roe
          : null,
      roa:
        peer.roa !== undefined && peer.roa !== null && Number.isFinite(peer.roa)
          ? peer.roa
          : null,
      operatingMargin:
        peer.operatingMargin !== undefined &&
        peer.operatingMargin !== null &&
        Number.isFinite(peer.operatingMargin)
          ? peer.operatingMargin
          : null,
      revenueGrowth:
        peer.revenueGrowth !== undefined &&
        peer.revenueGrowth !== null &&
        Number.isFinite(peer.revenueGrowth)
          ? peer.revenueGrowth
          : null,
      marketCap:
        peer.marketCap !== undefined && peer.marketCap !== null && peer.marketCap > 0
          ? peer.marketCap
          : null,
    });
  }

  return result;
}

export function computeValidMedian(
  values: Array<number | null | undefined>,
  requirePositive = true,
): MedianStat {
  const valid = values.filter((v): v is number => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return false;
    return requirePositive ? v > 0 : true;
  });

  if (valid.length === 0) return { value: null, count: 0 };
  const sorted = [...valid].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 !== 0
      ? sorted[mid]
      : (sorted[mid - 1] + sorted[mid]) / 2;
  return { value: median, count: valid.length };
}

function inferCurrencyCode(cur?: string): string | null {
  if (!cur) return null;
  const clean = cur.trim();
  if (/^[A-Z]{3}$/i.test(clean)) return clean.toUpperCase();
  const map: Record<string, string> = {
    '₹': 'INR',
    '$': 'USD',
    '¥': 'JPY',
    '€': 'EUR',
    '£': 'GBP',
  };
  return map[clean] || null;
}

export function computePeerTableStats(
  peers: PeerMultiple[],
  baseCurrency?: string,
): PeerTableStats {
  const baseCode = inferCurrencyCode(baseCurrency);
  const mcapPeers = baseCode
    ? peers.filter((p) => {
        const peerCode = inferCurrencyCode(p.marketCapCurrency || p.currency);
        return !peerCode || peerCode === baseCode;
      })
    : peers;
  return {
    marketCap: computeValidMedian(mcapPeers.map((p) => p.marketCap), true),
    pe: computeValidMedian(peers.map((p) => p.pe), true),
    evEbitda: computeValidMedian(peers.map((p) => p.evEbitda), true),
    evSales: computeValidMedian(peers.map((p) => p.evSales), true),
    pb: computeValidMedian(peers.map((p) => p.pb), true),
    roe: computeValidMedian(peers.map((p) => p.roe), false),
    roa: computeValidMedian(peers.map((p) => p.roa), false),
    operatingMargin: computeValidMedian(peers.map((p) => p.operatingMargin), false),
    revenueGrowth: computeValidMedian(peers.map((p) => p.revenueGrowth), false),
  };
}

export function computeMultiplePremiumPct(
  selectedValue: number | null | undefined,
  median: MedianStat,
): number | null {
  if (
    median.count < 2 ||
    median.value === null ||
    median.value <= 0 ||
    typeof selectedValue !== 'number' ||
    !Number.isFinite(selectedValue) ||
    selectedValue <= 0
  ) {
    return null;
  }
  return (selectedValue / median.value - 1) * 100;
}

export function computeSpreadPp(
  selectedValue: number | null | undefined,
  median: MedianStat,
): number | null {
  if (
    median.count < 2 ||
    median.value === null ||
    typeof selectedValue !== 'number' ||
    !Number.isFinite(selectedValue)
  ) {
    return null;
  }
  return selectedValue - median.value;
}

/**
 * Derive a genuine implied equity range from verified comparables for Copilot's Football Field.
 * Returns null if synthetic peers exist or fewer than 2 valid comparable multiples exist.
 */
export function computeValidPeerFootballFieldRange(
  ticker: TickerProfile,
  methodology: ValuationMethodology,
): { low: number; high: number; basis: string } | null {
  if (ticker.provenance?.hasSyntheticPeers) return null;
  const isBank = methodology === 'residual_income';
  const cleanPeers = sanitizeAndDeduplicatePeers(ticker.peers, ticker, isBank);
  if (cleanPeers.length < 2) return null;

  const spot = Math.max(0.01, ticker.spotPrice);
  const shares = Math.max(0.001, ticker.dilutedShares);
  const eps = ticker.ltmNetIncome / shares;
  const bvps = ticker.currentBookValue / shares;
  const netCash =
    ticker.cashAndInvestments -
    ticker.totalDebt -
    ticker.minorityInterest -
    ticker.preferredStock;

  if (isBank) {
    const pbs = cleanPeers
      .map((p) => p.pb)
      .filter((v): v is number => typeof v === 'number' && v > 0);
    if (bvps > 0 && pbs.length >= 2) {
      const low = bvps * Math.min(...pbs);
      const high = bvps * Math.max(...pbs);
      if (low > spot * 0.15 && high < spot * 5 && high > low) {
        return { low, high, basis: `Peer P/B (${pbs.length})` };
      }
    }
  }

  const pes = cleanPeers
    .map((p) => p.pe)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  if (eps > 0 && ticker.peRatio > 0 && pes.length >= 2) {
    const low = eps * Math.min(...pes);
    const high = eps * Math.max(...pes);
    if (low > spot * 0.15 && high < spot * 5 && high > low) {
      return { low, high, basis: `Peer P/E (${pes.length})` };
    }
  }

  if (!isBank && ticker.ltmEbitda > 0) {
    const evs = cleanPeers
      .map((p) => p.evEbitda)
      .filter((v): v is number => typeof v === 'number' && v > 0);
    if (evs.length >= 2) {
      const low = Math.max(spot * 0.1, (ticker.ltmEbitda * Math.min(...evs) + netCash) / shares);
      const high = Math.max(low + 0.01, (ticker.ltmEbitda * Math.max(...evs) + netCash) / shares);
      if (high < spot * 5) {
        return { low, high, basis: `Peer EV/EBITDA (${evs.length})` };
      }
    }
  }

  return null;
}

export function deriveSelectedCompanyMetrics(ticker: TickerProfile): {
  marketCap: number | null;
  pe: number | null;
  evEbitda: number | null;
  evSales: number | null;
  pb: number | null;
  roe: number | null;
  roa: number | null;
  operatingMargin: number | null;
  revenueGrowth: number | null;
} {
  const mcap =
    ticker.marketCap !== undefined && ticker.marketCap !== null && ticker.marketCap > 0
      ? ticker.marketCap
      : ticker.spotPrice > 0 && ticker.dilutedShares > 0
        ? ticker.spotPrice * ticker.dilutedShares
        : null;

  const pe =
    ticker.ltmNetIncome > 0 && ticker.peRatio > 0 ? ticker.peRatio : null;
  const evEbitda = ticker.evEbitdaRatio > 0 ? ticker.evEbitdaRatio : null;
  const evSales = ticker.evSalesRatio > 0 ? ticker.evSalesRatio : null;
  const pb = ticker.pbRatio > 0 ? ticker.pbRatio : null;

  const roe =
    ticker.roePct !== undefined && ticker.roePct !== null
      ? ticker.roePct
      : ticker.currentBookValue > 0 && ticker.ltmNetIncome !== 0
        ? Number(((ticker.ltmNetIncome / ticker.currentBookValue) * 100).toFixed(1))
        : null;

  const roa =
    ticker.roaPct !== undefined && ticker.roaPct !== null ? ticker.roaPct : null;

  const operatingMargin =
    ticker.operatingMarginPct !== undefined && ticker.operatingMarginPct !== null
      ? ticker.operatingMarginPct
      : ticker.ltmRevenue > 0
        ? Number(((ticker.ltmEbit / ticker.ltmRevenue) * 100).toFixed(1))
        : null;

  let revenueGrowth: number | null =
    ticker.revenueGrowthPct !== undefined && ticker.revenueGrowthPct !== null
      ? ticker.revenueGrowthPct
      : null;

  if (revenueGrowth === null && ticker.historical.length >= 2) {
    const prev = ticker.historical[ticker.historical.length - 2].revenue;
    const curr = ticker.historical[ticker.historical.length - 1].revenue;
    if (prev > 0 && curr > 0) {
      revenueGrowth = Number((((curr - prev) / prev) * 100).toFixed(1));
    }
  }

  return {
    marketCap: mcap,
    pe,
    evEbitda,
    evSales,
    pb,
    roe,
    roa,
    operatingMargin,
    revenueGrowth,
  };
}
