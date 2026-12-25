import YahooFinance from 'yahoo-finance2';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
const MOVERS_TTL_MS = 3 * 60 * 1000;

type WorkspaceId = 'indian_stocks' | 'global_stocks' | 'mutual_funds' | 'crypto';
type MoversCategory = 'all' | 'india' | 'global' | 'crypto' | 'corporate_earnings';

interface MoverItem {
  symbol: string;
  name: string;
  workspace: WorkspaceId;
  price: number;
  currencySymbol: string;
  dayChangePct: number;
  sparkline: number[];
  volume?: number | null;
  avgVolume?: number | null;
  marketCap?: number | null;
  marketState?: string;
}

interface CacheEntry {
  expiresAt: number;
  value: Record<string, unknown>;
}

const moversCache = new Map<string, CacheEntry>();

const INDIA_NSE_BASKET = [
  'RELIANCE.NS',
  'TCS.NS',
  'HDFCBANK.NS',
  'INFY.NS',
  'ICICIBANK.NS',
  'BHARTIARTL.NS',
  'SBIN.NS',
  'LT.NS',
  'ITC.NS',
  'TATAMOTORS.NS',
  'SUNPHARMA.NS',
  'BAJFINANCE.NS',
  'ADANIENT.NS',
  'TITAN.NS',
  'NTPC.NS',
  'M&M.NS',
  'WIPRO.NS',
  'HCLTECH.NS',
  'AXISBANK.NS',
  'ASIANPAINT.NS',
  'MARUTI.NS',
  'ULTRACEMCO.NS',
  'ONGC.NS',
  'POWERGRID.NS',
];

const CRYPTO_BASKET = [
  'BTC-USD',
  'ETH-USD',
  'SOL-USD',
  'BNB-USD',
  'XRP-USD',
  'ADA-USD',
  'AVAX-USD',
  'DOGE-USD',
  'DOT-USD',
  'LINK-USD',
  'MATIC-USD',
  'TON-USD',
  'NEAR-USD',
  'SUI-USD',
  'UNI-USD',
  'ATOM-USD',
  'APT-USD',
  'LTC-USD',
  'FIL-USD',
  'ARB-USD',
  'OP-USD',
  'INJ-USD',
];

const GLOBAL_FALLBACK_BASKET = [
  'AAPL',
  'MSFT',
  'NVDA',
  'GOOGL',
  'AMZN',
  'META',
  'TSLA',
  'AMD',
  'AVGO',
  'NFLX',
  'PLTR',
  'COIN',
  'ARM',
  'INTC',
  'JPM',
  'XOM',
  'UNH',
  'V',
  'WMT',
  'ORCL',
];

function inferWorkspace(symbol: string): WorkspaceId {
  const upper = symbol.toUpperCase();
  if (upper.endsWith('-USD')) return 'crypto';
  if (upper.endsWith('.NS') || upper.endsWith('.BO')) return 'indian_stocks';
  return 'global_stocks';
}

function currencySymbolFor(curRaw: string, symbol: string): string {
  const cur = curRaw.toUpperCase();
  const upper = symbol.toUpperCase();
  if (cur === 'INR' || upper.endsWith('.NS') || upper.endsWith('.BO')) return '₹';
  if (cur === 'GBP' || curRaw === 'GBp') return '£';
  if (cur === 'EUR') return '€';
  if (cur === 'JPY' || upper.endsWith('.T')) return '¥';
  if (cur === 'CAD') return 'C$';
  return '$';
}

function roundPrice(val: number): number {
  if (val > 0 && val < 1) return Number(val.toFixed(4));
  return Number(val.toFixed(2));
}

function buildDirectionalSparkline(
  price: number,
  prevClose: number,
  avg50: number,
  changePct: number,
): number[] {
  const base = avg50 > 0 ? avg50 : prevClose * (changePct >= 0 ? 0.97 : 1.03);
  const mid1 = base + (prevClose - base) * 0.45;
  const mid2 = prevClose * (changePct >= 0 ? 0.994 : 1.006);
  const mid3 = prevClose;
  const mid4 = prevClose + (price - prevClose) * 0.55;
  return [
    roundPrice(base),
    roundPrice(mid1),
    roundPrice(mid2),
    roundPrice(mid3),
    roundPrice(mid4),
    roundPrice(price),
  ];
}

function normalizeQuoteToMover(q: Record<string, unknown> | null | undefined): MoverItem | null {
  if (!q) return null;
  const sym = String(q.symbol || '').trim().toUpperCase();
  if (!sym || !/^[A-Z0-9.\-]{1,18}$/.test(sym)) return null;

  const rawPrice = Number(q.regularMarketPrice ?? q.regularMarketPreviousClose ?? 0);
  if (!Number.isFinite(rawPrice) || rawPrice <= 0) return null;

  const rawCur = String(q.currency || '');
  const scale = rawCur === 'GBp' ? 0.01 : 1;
  const price = roundPrice(rawPrice * scale);
  const prevClose = roundPrice(Number(q.regularMarketPreviousClose ?? rawPrice) * scale);
  const avg50 = roundPrice(Number(q.fiftyDayAverage ?? prevClose) * scale);
  const rawPct = Number(q.regularMarketChangePercent);
  const dayChangePct = Number.isFinite(rawPct)
    ? Number(rawPct.toFixed(2))
    : prevClose > 0
      ? Number((((price - prevClose) / prevClose) * 100).toFixed(2))
      : 0;

  return {
    symbol: sym,
    name: String(q.shortName || q.longName || sym).slice(0, 32),
    workspace: inferWorkspace(sym),
    price,
    currencySymbol: currencySymbolFor(rawCur, sym),
    dayChangePct,
    sparkline: buildDirectionalSparkline(price, prevClose, avg50, dayChangePct),
    volume: Number.isFinite(Number(q.regularMarketVolume)) ? Number(q.regularMarketVolume) : null,
    avgVolume: Number.isFinite(Number(q.averageDailyVolume3Month)) ? Number(q.averageDailyVolume3Month) : null,
    marketCap: Number.isFinite(Number(q.marketCap)) ? Number(q.marketCap) : null,
    marketState: typeof q.marketState === 'string' ? q.marketState : undefined,
  };
}

async function quoteBatch(symbols: string[]): Promise<MoverItem[]> {
  if (symbols.length === 0) return [];
  const unique = Array.from(new Set(symbols));
  try {
    const batch = await yf.quote(unique);
    const list = Array.isArray(batch) ? batch : [batch];
    const parsed = list
      .map((q) => normalizeQuoteToMover(q as unknown as Record<string, unknown>))
      .filter((item): item is MoverItem => item !== null);
    if (parsed.length > 0) return parsed;
  } catch {
    // Fall back to per-symbol quotes if batch call rejects on any symbol
  }

  const settled = await Promise.allSettled(
    unique.map((sym) => yf.quote(sym)),
  );
  const out: MoverItem[] = [];
  for (const res of settled) {
    if (res.status === 'fulfilled') {
      const item = normalizeQuoteToMover(res.value as unknown as Record<string, unknown>);
      if (item) out.push(item);
    }
  }
  return out;
}

async function fetchGlobalScreenerMovers(): Promise<{
  gainers: MoverItem[];
  losers: MoverItem[];
  allItems: MoverItem[];
}> {
  const [gainerRes, loserRes] = await Promise.allSettled([
    yf.screener({ scrIds: 'day_gainers', count: 12 }),
    yf.screener({ scrIds: 'day_losers', count: 12 }),
  ]);

  const gainerQuotes =
    gainerRes.status === 'fulfilled' && Array.isArray(gainerRes.value?.quotes)
      ? gainerRes.value.quotes
          .map((q) => normalizeQuoteToMover(q as unknown as Record<string, unknown>))
          .filter((item): item is MoverItem => item !== null && item.dayChangePct > 0)
      : [];

  const loserQuotes =
    loserRes.status === 'fulfilled' && Array.isArray(loserRes.value?.quotes)
      ? loserRes.value.quotes
          .map((q) => normalizeQuoteToMover(q as unknown as Record<string, unknown>))
          .filter((item): item is MoverItem => item !== null && item.dayChangePct < 0)
      : [];

  if (gainerQuotes.length >= 5 && loserQuotes.length >= 5) {
    const gainers = [...gainerQuotes]
      .sort((a, b) => b.dayChangePct - a.dayChangePct)
      .slice(0, 5);
    const losers = [...loserQuotes]
      .sort((a, b) => a.dayChangePct - b.dayChangePct)
      .slice(0, 5);
    return { gainers, losers, allItems: [...gainerQuotes, ...loserQuotes] };
  }

  const fallback = await quoteBatch(GLOBAL_FALLBACK_BASKET);
  const combined = Array.from(
    new Map([...fallback, ...gainerQuotes, ...loserQuotes].map((i) => [i.symbol, i])).values(),
  );
  return {
    gainers: [...combined].sort((a, b) => b.dayChangePct - a.dayChangePct).slice(0, 5),
    losers: [...combined].sort((a, b) => a.dayChangePct - b.dayChangePct).slice(0, 5),
    allItems: combined,
  };
}

function rankMovers(items: MoverItem[]): { gainers: MoverItem[]; losers: MoverItem[] } {
  return {
    gainers: [...items].sort((a, b) => b.dayChangePct - a.dayChangePct).slice(0, 5),
    losers: [...items].sort((a, b) => a.dayChangePct - b.dayChangePct).slice(0, 5),
  };
}

function blendTopFive(
  buckets: MoverItem[][],
  quotas: number[],
  direction: 'gainers' | 'losers',
): MoverItem[] {
  const picked: MoverItem[] = [];
  const seen = new Set<string>();
  const sortFn =
    direction === 'gainers'
      ? (a: MoverItem, b: MoverItem) => b.dayChangePct - a.dayChangePct
      : (a: MoverItem, b: MoverItem) => a.dayChangePct - b.dayChangePct;

  buckets.forEach((bucket, idx) => {
    const sorted = [...bucket].sort(sortFn);
    const quota = quotas[idx] ?? 1;
    let added = 0;
    for (const item of sorted) {
      if (added >= quota) break;
      if (!seen.has(item.symbol)) {
        seen.add(item.symbol);
        picked.push(item);
        added++;
      }
    }
  });

  if (picked.length < 5) {
    const pool = buckets.flat().sort(sortFn);
    for (const item of pool) {
      if (picked.length >= 5) break;
      if (!seen.has(item.symbol)) {
        seen.add(item.symbol);
        picked.push(item);
      }
    }
  }

  return picked.sort(sortFn).slice(0, 5);
}

function segmentLabelFor(category: MoversCategory): string {
  switch (category) {
    case 'india':
      return 'NSE MARKET MOVERS';
    case 'global':
      return 'GLOBAL MARKET MOVERS';
    case 'crypto':
      return 'CRYPTO MARKET MOVERS';
    case 'corporate_earnings':
      return 'EQUITY MARKET MOVERS';
    case 'all':
    default:
      return 'ALL-MARKET MOVERS';
  }
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const rawCat = (url.searchParams.get('category') || 'all').trim().toLowerCase();
  const category: MoversCategory =
    rawCat === 'india' ||
    rawCat === 'global' ||
    rawCat === 'crypto' ||
    rawCat === 'corporate_earnings'
      ? rawCat
      : 'all';

  const extraRaw = (url.searchParams.get('symbols') || '').trim();
  const extraList = extraRaw
    ? extraRaw
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-Z0-9.\-]{1,18}$/.test(s))
        .slice(0, 25)
    : [];

  const cacheKey = `${category}::${extraList.join(',')}`;
  const forceRefresh = url.searchParams.get('refresh') === '1';

  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 's-maxage=180, stale-while-revalidate=300',
  };

  const cached = !forceRefresh ? moversCache.get(cacheKey) : undefined;
  if (cached && cached.expiresAt > Date.now()) {
    return new Response(JSON.stringify(cached.value), { status: 200, headers });
  }

  const watchlistPromise = quoteBatch(extraList);

  let gainers: MoverItem[] = [];
  let losers: MoverItem[] = [];
  let marketItems: MoverItem[] = [];

  if (category === 'india') {
    marketItems = await quoteBatch(INDIA_NSE_BASKET);
    ({ gainers, losers } = rankMovers(marketItems));
  } else if (category === 'global') {
    const globalRes = await fetchGlobalScreenerMovers();
    gainers = globalRes.gainers;
    losers = globalRes.losers;
    marketItems = globalRes.allItems;
  } else if (category === 'crypto') {
    marketItems = await quoteBatch(CRYPTO_BASKET);
    ({ gainers, losers } = rankMovers(marketItems));
  } else if (category === 'corporate_earnings') {
    const [globalRes, indiaItems] = await Promise.all([
      fetchGlobalScreenerMovers(),
      quoteBatch(INDIA_NSE_BASKET),
    ]);
    gainers = blendTopFive(
      [globalRes.gainers, indiaItems],
      [3, 2],
      'gainers',
    );
    losers = blendTopFive(
      [globalRes.losers, indiaItems],
      [3, 2],
      'losers',
    );
    marketItems = [...globalRes.allItems, ...indiaItems];
  } else {
    const [globalRes, indiaItems, cryptoItems] = await Promise.all([
      fetchGlobalScreenerMovers(),
      quoteBatch(INDIA_NSE_BASKET),
      quoteBatch(CRYPTO_BASKET),
    ]);
    gainers = blendTopFive(
      [globalRes.gainers, indiaItems, cryptoItems],
      [2, 2, 1],
      'gainers',
    );
    losers = blendTopFive(
      [globalRes.losers, indiaItems, cryptoItems],
      [2, 2, 1],
      'losers',
    );
    marketItems = [...globalRes.allItems, ...indiaItems, ...cryptoItems];
  }

  const watchlistItems = await watchlistPromise;
  const quotesBySymbol: Record<string, MoverItem> = {};
  for (const item of [...marketItems, ...watchlistItems]) {
    quotesBySymbol[item.symbol] = item;
  }

  const payload = {
    gainers,
    losers,
    quotesBySymbol,
    category,
    segmentLabel: segmentLabelFor(category),
    fetchedAt: new Date().toISOString(),
  };

  if (marketItems.length > 0 || watchlistItems.length > 0) {
    moversCache.set(cacheKey, {
      expiresAt: Date.now() + MOVERS_TTL_MS,
      value: payload,
    });
  }

  return new Response(JSON.stringify(payload), { status: 200, headers });
}
