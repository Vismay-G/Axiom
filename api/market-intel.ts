import YahooFinance from 'yahoo-finance2';
import { GET as handleCalendarEvents } from './_lib/calendarEvents.js';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const quoteCache = new Map<string, CacheEntry<Record<string, unknown>>>();
const inflight = new Map<string, Promise<unknown>>();
let providerFailures = 0;
let backoffUntil = 0;

const INDICATOR_DEFS = [
  // India
  { id: 'nifty50', symbol: '^NSEI', name: 'NIFTY 50', group: 'india', workspace: 'index' },
  { id: 'sensex', symbol: '^BSESN', name: 'SENSEX', group: 'india', workspace: 'index' },
  { id: 'niftybank', symbol: '^NSEBANK', name: 'NIFTY Bank', group: 'india', workspace: 'index' },
  { id: 'niftymidcap', symbol: 'NIFTY_MIDCAP_100.NS', name: 'NIFTY Midcap 100', group: 'india', workspace: 'index' },
  { id: 'niftysmallcap', symbol: '^CNXSC', name: 'NIFTY Smallcap', group: 'india', workspace: 'index' },
  { id: 'indiavix', symbol: '^INDIAVIX', name: 'India VIX', group: 'india', workspace: 'index' },
  // US
  { id: 'sp500', symbol: '^GSPC', name: 'S&P 500', group: 'us', workspace: 'index' },
  { id: 'nasdaq', symbol: '^IXIC', name: 'NASDAQ', group: 'us', workspace: 'index' },
  { id: 'dowjones', symbol: '^DJI', name: 'Dow Jones', group: 'us', workspace: 'index' },
  { id: 'vix', symbol: '^VIX', name: 'CBOE VIX', group: 'us', workspace: 'index' },
  // Crypto
  { id: 'btc', symbol: 'BTC-USD', name: 'Bitcoin', group: 'crypto', workspace: 'crypto' },
  { id: 'eth', symbol: 'ETH-USD', name: 'Ethereum', group: 'crypto', workspace: 'crypto' },
  // Commodities & FX
  { id: 'gold', symbol: 'GC=F', name: 'Gold Futures', group: 'commodities', workspace: 'commodity' },
  { id: 'silver', symbol: 'SI=F', name: 'Silver Futures', group: 'commodities', workspace: 'commodity' },
  { id: 'crude', symbol: 'CL=F', name: 'Crude Oil (WTI)', group: 'commodities', workspace: 'commodity' },
  { id: 'usdinr', symbol: 'INR=X', name: 'USD / INR', group: 'fx', workspace: 'fx' },
] as const;

const INDIA_UNIVERSE: ReadonlyArray<{ symbol: string; sector: string; industry: string }> = [
  { symbol: 'RELIANCE.NS', sector: 'Energy & Conglomerate', industry: 'Oil & Gas / Telecom' },
  { symbol: 'TCS.NS', sector: 'IT Services', industry: 'Software & IT Consulting' },
  { symbol: 'HDFCBANK.NS', sector: 'Banking & Financials', industry: 'Private Sector Bank' },
  { symbol: 'INFY.NS', sector: 'IT Services', industry: 'Software & IT Consulting' },
  { symbol: 'ICICIBANK.NS', sector: 'Banking & Financials', industry: 'Private Sector Bank' },
  { symbol: 'BHARTIARTL.NS', sector: 'Telecom', industry: 'Wireless Communications' },
  { symbol: 'SBIN.NS', sector: 'Banking & Financials', industry: 'Public Sector Bank' },
  { symbol: 'LT.NS', sector: 'Industrials & Infra', industry: 'Engineering & Construction' },
  { symbol: 'ITC.NS', sector: 'Consumer Staples', industry: 'FMCG & Diversified' },
  { symbol: 'TATAMOTORS.NS', sector: 'Automobiles', industry: 'Auto Manufacturers' },
  { symbol: 'SUNPHARMA.NS', sector: 'Pharma & Healthcare', industry: 'Pharmaceuticals' },
  { symbol: 'BAJFINANCE.NS', sector: 'Banking & Financials', industry: 'NBFC / Consumer Lending' },
  { symbol: 'ADANIENT.NS', sector: 'Industrials & Infra', industry: 'Infrastructure' },
  { symbol: 'TITAN.NS', sector: 'Consumer Discretionary', industry: 'Jewellery & Retail' },
  { symbol: 'NTPC.NS', sector: 'Utilities & Power', industry: 'Power Generation' },
  { symbol: 'M&M.NS', sector: 'Automobiles', industry: 'Auto & Farm Equipment' },
  { symbol: 'WIPRO.NS', sector: 'IT Services', industry: 'Software & IT Consulting' },
  { symbol: 'HCLTECH.NS', sector: 'IT Services', industry: 'Software & IT Consulting' },
  { symbol: 'AXISBANK.NS', sector: 'Banking & Financials', industry: 'Private Sector Bank' },
  { symbol: 'KOTAKBANK.NS', sector: 'Banking & Financials', industry: 'Private Sector Bank' },
  { symbol: 'ASIANPAINT.NS', sector: 'Materials & Paints', industry: 'Specialty Chemicals / Paints' },
  { symbol: 'MARUTI.NS', sector: 'Automobiles', industry: 'Passenger Vehicles' },
  { symbol: 'ULTRACEMCO.NS', sector: 'Materials & Paints', industry: 'Cement' },
  { symbol: 'ONGC.NS', sector: 'Energy & Conglomerate', industry: 'Oil & Gas Exploration' },
  { symbol: 'POWERGRID.NS', sector: 'Utilities & Power', industry: 'Power Transmission' },
  { symbol: 'HINDUNILVR.NS', sector: 'Consumer Staples', industry: 'FMCG' },
  { symbol: 'DRREDDY.NS', sector: 'Pharma & Healthcare', industry: 'Pharmaceuticals' },
  { symbol: 'CIPLA.NS', sector: 'Pharma & Healthcare', industry: 'Pharmaceuticals' },
  { symbol: 'TATASTEEL.NS', sector: 'Metals & Mining', industry: 'Steel' },
  { symbol: 'JSWSTEEL.NS', sector: 'Metals & Mining', industry: 'Steel' },
];

const US_UNIVERSE: ReadonlyArray<{ symbol: string; sector: string; industry: string }> = [
  { symbol: 'AAPL', sector: 'Technology', industry: 'Consumer Hardware' },
  { symbol: 'MSFT', sector: 'Technology', industry: 'Software & Cloud' },
  { symbol: 'NVDA', sector: 'Semiconductors', industry: 'GPUs & AI Silicon' },
  { symbol: 'GOOGL', sector: 'Communication Services', industry: 'Internet & Search' },
  { symbol: 'AMZN', sector: 'Consumer Discretionary', industry: 'E-Commerce & Cloud' },
  { symbol: 'META', sector: 'Communication Services', industry: 'Social Media' },
  { symbol: 'TSLA', sector: 'Automobiles', industry: 'EV & Energy' },
  { symbol: 'AMD', sector: 'Semiconductors', industry: 'Semiconductors' },
  { symbol: 'AVGO', sector: 'Semiconductors', industry: 'Semiconductors' },
  { symbol: 'NFLX', sector: 'Communication Services', industry: 'Streaming Media' },
  { symbol: 'JPM', sector: 'Financials', industry: 'Diversified Bank' },
  { symbol: 'BAC', sector: 'Financials', industry: 'Diversified Bank' },
  { symbol: 'GS', sector: 'Financials', industry: 'Investment Banking' },
  { symbol: 'V', sector: 'Financials', industry: 'Payments' },
  { symbol: 'XOM', sector: 'Energy', industry: 'Integrated Oil & Gas' },
  { symbol: 'CVX', sector: 'Energy', industry: 'Integrated Oil & Gas' },
  { symbol: 'LLY', sector: 'Healthcare', industry: 'Pharmaceuticals' },
  { symbol: 'JNJ', sector: 'Healthcare', industry: 'Healthcare' },
  { symbol: 'UNH', sector: 'Healthcare', industry: 'Managed Care' },
  { symbol: 'WMT', sector: 'Consumer Staples', industry: 'Retail' },
  { symbol: 'PG', sector: 'Consumer Staples', industry: 'Household Products' },
  { symbol: 'COST', sector: 'Consumer Staples', industry: 'Retail' },
  { symbol: 'ORCL', sector: 'Technology', industry: 'Enterprise Software' },
  { symbol: 'PLTR', sector: 'Technology', industry: 'Data Software' },
  { symbol: 'INTC', sector: 'Semiconductors', industry: 'Semiconductors' },
  { symbol: 'COIN', sector: 'Financials', industry: 'Crypto Exchange' },
  { symbol: 'CAT', sector: 'Industrials', industry: 'Heavy Machinery' },
  { symbol: 'GE', sector: 'Industrials', industry: 'Aerospace & Power' },
];

const CRYPTO_UNIVERSE: ReadonlyArray<{ symbol: string; sector: string; stable?: boolean }> = [
  { symbol: 'BTC-USD', sector: 'Layer 1' },
  { symbol: 'ETH-USD', sector: 'Layer 1' },
  { symbol: 'SOL-USD', sector: 'Layer 1' },
  { symbol: 'BNB-USD', sector: 'Exchange / L1' },
  { symbol: 'XRP-USD', sector: 'Payments' },
  { symbol: 'USDT-USD', sector: 'Stablecoin', stable: true },
  { symbol: 'USDC-USD', sector: 'Stablecoin', stable: true },
  { symbol: 'ADA-USD', sector: 'Layer 1' },
  { symbol: 'AVAX-USD', sector: 'Layer 1' },
  { symbol: 'DOGE-USD', sector: 'Meme / Payments' },
  { symbol: 'DOT-USD', sector: 'Interoperability' },
  { symbol: 'LINK-USD', sector: 'Oracle / Infra' },
  { symbol: 'TON11419-USD', sector: 'Layer 1' },
  { symbol: 'NEAR-USD', sector: 'Layer 1' },
  { symbol: 'SUI20947-USD', sector: 'Layer 1' },
  { symbol: 'UNI7083-USD', sector: 'DeFi' },
  { symbol: 'LTC-USD', sector: 'Payments' },
  { symbol: 'ATOM-USD', sector: 'Interoperability' },
  { symbol: 'APT21794-USD', sector: 'Layer 1' },
  { symbol: 'ARB11841-USD', sector: 'Layer 2' },
];

const SECTOR_INDEX_MAP: ReadonlyArray<{
  id: string;
  name: string;
  market: 'india' | 'us';
  symbol: string;
}> = [
  { id: 'in-bank', name: 'NIFTY Bank', market: 'india', symbol: '^NSEBANK' },
  { id: 'in-it', name: 'NIFTY IT', market: 'india', symbol: '^CNXIT' },
  { id: 'in-auto', name: 'NIFTY Auto', market: 'india', symbol: '^CNXAUTO' },
  { id: 'in-pharma', name: 'NIFTY Pharma', market: 'india', symbol: '^CNXPHARMA' },
  { id: 'in-fmcg', name: 'NIFTY FMCG', market: 'india', symbol: '^CNXFMCG' },
  { id: 'in-metal', name: 'NIFTY Metal', market: 'india', symbol: '^CNXMETAL' },
  { id: 'in-energy', name: 'NIFTY Energy', market: 'india', symbol: '^CNXENERGY' },
  { id: 'us-tech', name: 'US Technology (XLK)', market: 'us', symbol: 'XLK' },
  { id: 'us-fin', name: 'US Financials (XLF)', market: 'us', symbol: 'XLF' },
  { id: 'us-health', name: 'US Healthcare (XLV)', market: 'us', symbol: 'XLV' },
  { id: 'us-energy', name: 'US Energy (XLE)', market: 'us', symbol: 'XLE' },
  { id: 'us-disc', name: 'US Consumer Disc. (XLY)', market: 'us', symbol: 'XLY' },
  { id: 'us-stap', name: 'US Consumer Staples (XLP)', market: 'us', symbol: 'XLP' },
  { id: 'us-ind', name: 'US Industrials (XLI)', market: 'us', symbol: 'XLI' },
  { id: 'us-comm', name: 'US Comm. Services (XLC)', market: 'us', symbol: 'XLC' },
];

function num(val: unknown): number | null {
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function round(val: number, d = 2): number {
  if (!Number.isFinite(val)) return 0;
  return Number(val.toFixed(d));
}

function currencySymbolFor(curRaw: string, symbol: string): string {
  const cur = curRaw.toUpperCase();
  const s = symbol.toUpperCase();
  if (cur === 'INR' || s.endsWith('.NS') || s.endsWith('.BO') || s.startsWith('^NSE') || s.startsWith('^CNX') || s === '^BSESN' || s === '^INDIAVIX') {
    return '₹';
  }
  if (s === 'INR=X') return '₹';
  if (cur === 'GBP' || curRaw === 'GBp') return '£';
  if (cur === 'EUR') return '€';
  if (cur === 'JPY' || s.endsWith('.T')) return '¥';
  if (cur === 'CAD') return 'C$';
  return '$';
}

function buildSpark(price: number, prevClose: number, avg50: number | null, changePct: number): number[] {
  const anchor = avg50 && avg50 > 0 ? avg50 : prevClose * (changePct >= 0 ? 0.985 : 1.015);
  return [
    round(anchor, price < 2 ? 4 : 2),
    round(anchor + (prevClose - anchor) * 0.45, price < 2 ? 4 : 2),
    round(prevClose * (changePct >= 0 ? 0.996 : 1.004), price < 2 ? 4 : 2),
    round(prevClose, price < 2 ? 4 : 2),
    round(prevClose + (price - prevClose) * 0.55, price < 2 ? 4 : 2),
    round(price, price < 2 ? 4 : 2),
  ];
}

function isoTime(raw: unknown): string | undefined {
  if (raw instanceof Date) return raw.toISOString();
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return new Date(raw > 1e12 ? raw : raw * 1000).toISOString();
  }
  if (typeof raw === 'string' && raw.length >= 10) return raw;
  return undefined;
}

function classifyExchangeStatus(
  marketStateRaw: string | undefined,
  group: string,
  marketTimeIso?: string,
): { code: string; label: string } {
  if (group === 'crypto') {
    return { code: 'always_open', label: '24/7 Market' };
  }
  const state = (marketStateRaw || '').toUpperCase();
  if (marketTimeIso) {
    const ageHours = (Date.now() - Date.parse(marketTimeIso)) / 3_600_000;
    if (ageHours > 72 && state !== 'REGULAR') {
      return { code: 'last_session', label: 'Last Session' };
    }
  }
  if (state === 'PRE' || state === 'PREPRE') return { code: 'pre_market', label: 'Pre-Market' };
  if (state === 'REGULAR') return { code: 'open', label: 'Market Open' };
  if (state === 'POST' || state === 'POSTPOST') return { code: 'post_market', label: 'Post-Market' };
  if (state === 'CLOSED') return { code: 'closed', label: 'Market Closed' };
  return { code: 'delayed', label: 'Delayed' };
}

async function fetchQuotesSafe(symbols: string[]): Promise<Map<string, Record<string, unknown>>> {
  const out = new Map<string, Record<string, unknown>>();
  const unique = Array.from(new Set(symbols.filter(Boolean)));
  if (unique.length === 0) return out;
  if (Date.now() < backoffUntil) return out;

  try {
    const batch = await yf.quote(unique);
    const list = Array.isArray(batch) ? batch : [batch];
    for (const q of list) {
      if (q && typeof q === 'object' && 'symbol' in q) {
        const sym = String((q as Record<string, unknown>).symbol || '').toUpperCase();
        if (sym) out.set(sym, q as unknown as Record<string, unknown>);
      }
    }
    providerFailures = 0;
    return out;
  } catch {
    providerFailures += 1;
    if (providerFailures >= 3) {
      backoffUntil = Date.now() + Math.min(60_000, 5_000 * 2 ** (providerFailures - 3));
    }
  }

  // Smaller chunks fallback
  const settled = await Promise.allSettled(unique.map((s) => yf.quote(s)));
  for (const res of settled) {
    if (res.status === 'fulfilled' && res.value) {
      const rec = res.value as unknown as Record<string, unknown>;
      const sym = String(rec.symbol || '').toUpperCase();
      if (sym) out.set(sym, rec);
    }
  }
  return out;
}

async function fetchCryptoGlobal(): Promise<Record<string, unknown>> {
  const fallback = {
    totalMarketCapUsd: null,
    totalVolume24hUsd: null,
    btcDominancePct: null,
    marketCapChange24hPct: null,
    updatedAt: null,
    source: 'CoinGecko Global API (unavailable)',
    available: false,
  };
  try {
    const res = await fetch('https://api.coingecko.com/api/v3/global', {
      signal: AbortSignal.timeout(3500),
      headers: { Accept: 'application/json', 'User-Agent': 'AXIOM/3.7.0' },
    });
    if (!res.ok) return fallback;
    const json = (await res.json()) as {
      data?: {
        total_market_cap?: { usd?: number };
        total_volume?: { usd?: number };
        market_cap_percentage?: { btc?: number };
        market_cap_change_percentage_24h_usd?: number;
        updated_at?: number;
      };
    };
    const d = json?.data;
    if (!d) return fallback;
    return {
      totalMarketCapUsd: num(d.total_market_cap?.usd),
      totalVolume24hUsd: num(d.total_volume?.usd),
      btcDominancePct: num(d.market_cap_percentage?.btc),
      marketCapChange24hPct: num(d.market_cap_change_percentage_24h_usd),
      updatedAt: d.updated_at ? new Date(d.updated_at * 1000).toISOString() : new Date().toISOString(),
      source: 'CoinGecko Global',
      available: true,
    };
  } catch {
    return fallback;
  }
}

function dedupe<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const p = fn().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

async function buildOverviewPayload(extraSymbols: string[]): Promise<Record<string, unknown>> {
  const metaMap = new Map<
    string,
    { sector: string; industry?: string; country: 'IN' | 'US' | 'GLOBAL' | 'CRYPTO'; isCrypto?: boolean; stable?: boolean; benchmark: string }
  >();

  for (const item of INDIA_UNIVERSE) {
    metaMap.set(item.symbol, { sector: item.sector, industry: item.industry, country: 'IN', benchmark: '^NSEI' });
  }
  for (const item of US_UNIVERSE) {
    metaMap.set(item.symbol, { sector: item.sector, industry: item.industry, country: 'US', benchmark: '^GSPC' });
  }
  for (const item of CRYPTO_UNIVERSE) {
    metaMap.set(item.symbol, { sector: item.sector, country: 'CRYPTO', isCrypto: true, stable: item.stable, benchmark: 'BTC-USD' });
  }

  const allSymbols = [
    ...INDICATOR_DEFS.map((d) => d.symbol),
    ...INDIA_UNIVERSE.map((d) => d.symbol),
    ...US_UNIVERSE.map((d) => d.symbol),
    ...CRYPTO_UNIVERSE.map((d) => d.symbol),
    ...extraSymbols,
  ];

  const [quoteMap, cryptoGlobal] = await Promise.all([
    fetchQuotesSafe(allSymbols),
    fetchCryptoGlobal(),
  ]);

  const partialErrors: string[] = [];
  const inrRec = quoteMap.get('INR=X');
  const usdToInr = num(inrRec?.regularMarketPrice ?? inrRec?.regularMarketPreviousClose);

  const indicators = INDICATOR_DEFS.map((def) => {
    const q = quoteMap.get(def.symbol);
    const rawPrice = num(q?.regularMarketPrice ?? q?.regularMarketPreviousClose);
    const prevClose = num(q?.regularMarketPreviousClose);
    const rawCur = String(q?.currency || (def.group === 'india' || def.group === 'fx' ? 'INR' : 'USD'));
    const marketTime = isoTime(q?.regularMarketTime);
    const marketState = q?.marketState ? String(q.marketState) : undefined;
    const status = classifyExchangeStatus(marketState, def.group, marketTime);

    if (!q || rawPrice === null || rawPrice <= 0) {
      partialErrors.push(`${def.name} (${def.symbol}) unavailable`);
      return {
        ...def,
        currency: rawCur,
        currencySymbol: def.group === 'india' || def.group === 'us' ? '' : currencySymbolFor(rawCur, def.symbol),
        price: null,
        change: null,
        changePct: null,
        prevClose: null,
        sparkline: [],
        marketState,
        marketStatus: 'unavailable',
        marketStatusLabel: 'Unavailable',
        marketTime,
        exchangeTimezone: q?.exchangeTimezoneName ? String(q.exchangeTimezoneName) : undefined,
        isAvailable: false,
      };
    }

    const change = prevClose !== null ? round(rawPrice - prevClose, rawPrice < 5 ? 4 : 2) : num(q.regularMarketChange);
    const changePct =
      num(q.regularMarketChangePercent) !== null
        ? round(num(q.regularMarketChangePercent)!, 2)
        : prevClose && prevClose > 0
          ? round(((rawPrice - prevClose) / prevClose) * 100, 2)
          : null;

    return {
      ...def,
      currency: rawCur,
      currencySymbol:
        def.workspace === 'index' ? '' : currencySymbolFor(rawCur, def.symbol),
      price: round(rawPrice, rawPrice < 5 ? 4 : 2),
      change,
      changePct,
      prevClose: prevClose !== null ? round(prevClose, rawPrice < 5 ? 4 : 2) : null,
      sparkline: buildSpark(rawPrice, prevClose ?? rawPrice, num(q.fiftyDayAverage), changePct ?? 0),
      marketState,
      marketStatus: status.code,
      marketStatusLabel: status.label,
      marketTime,
      exchangeTimezone: q.exchangeTimezoneName ? String(q.exchangeTimezoneName) : undefined,
      isAvailable: true,
    };
  });

  const benchmarkChanges: Record<string, number | null> = {
    '^NSEI': indicators.find((i) => i.symbol === '^NSEI')?.changePct ?? null,
    '^GSPC': indicators.find((i) => i.symbol === '^GSPC')?.changePct ?? null,
    'BTC-USD': indicators.find((i) => i.symbol === 'BTC-USD')?.changePct ?? null,
  };

  const quotes: Array<Record<string, unknown>> = [];
  const quoteSymbols = Array.from(new Set([...metaMap.keys(), ...extraSymbols]));

  for (const sym of quoteSymbols) {
    const q = quoteMap.get(sym);
    if (!q) continue;
    const rawCur = String(q.currency || (sym.endsWith('.NS') || sym.endsWith('.BO') ? 'INR' : 'USD'));
    const scale = rawCur === 'GBp' ? 0.01 : 1;
    const rawPrice = num(q.regularMarketPrice ?? q.regularMarketPreviousClose);
    if (rawPrice === null || rawPrice <= 0) continue;

    const price = round(rawPrice * scale, rawPrice * scale < 2 ? 4 : 2);
    const prevCloseRaw = num(q.regularMarketPreviousClose);
    const prevClose = prevCloseRaw && prevCloseRaw > 0 ? round(prevCloseRaw * scale, price < 2 ? 4 : 2) : price;
    const openRaw = num(q.regularMarketOpen);
    const open = openRaw && openRaw > 0 ? round(openRaw * scale, price < 2 ? 4 : 2) : null;
    const dayHighRaw = num(q.regularMarketDayHigh);
    const dayHigh = dayHighRaw && dayHighRaw > 0 ? round(dayHighRaw * scale, price < 2 ? 4 : 2) : null;
    const dayLowRaw = num(q.regularMarketDayLow);
    const dayLow = dayLowRaw && dayLowRaw > 0 ? round(dayLowRaw * scale, price < 2 ? 4 : 2) : null;
    const change = round(price - prevClose, price < 2 ? 4 : 2);
    const rawPct = num(q.regularMarketChangePercent);
    const changePct =
      rawPct !== null
        ? round(rawPct, 2)
        : prevClose > 0
          ? round(((price - prevClose) / prevClose) * 100, 2)
          : 0;

    const meta = metaMap.get(sym);
    const isCrypto = meta?.isCrypto || sym.endsWith('-USD');
    const isIndia = meta?.country === 'IN' || sym.endsWith('.NS') || sym.endsWith('.BO');
    const workspace = isCrypto ? 'crypto' : isIndia ? 'indian_stocks' : 'global_stocks';
    const country = meta?.country || (isCrypto ? 'CRYPTO' : isIndia ? 'IN' : 'US');

    const vol = num(isCrypto ? (q.volume24Hr ?? q.regularMarketVolume) : q.regularMarketVolume);
    const avg3m = num(q.averageDailyVolume3Month);
    const avg10d = num(q.averageDailyVolume10Day);
    const avgVolume = avg3m && avg3m > 0 ? avg3m : avg10d && avg10d > 0 ? avg10d : null;
    const avgVolumeSource =
      avg3m && avg3m > 0 ? 'yahoo_3m_avg' : avg10d && avg10d > 0 ? 'yahoo_10d_avg' : 'unavailable';

    const marketState = q.marketState ? String(q.marketState) : undefined;
    const isRegularOpen = marketState === 'REGULAR' && !isCrypto;
    // Do not misrepresent partial intraday volume as full-day relative volume without disclosure
    const relativeVolume =
      vol !== null && vol >= 0 && avgVolume !== null && avgVolume > 0 && !isRegularOpen
        ? round(vol / avgVolume, 2)
        : vol !== null && vol >= 0 && avgVolume !== null && avgVolume > 0 && isCrypto
          ? round(vol / avgVolume, 2)
          : null;

    const gapPct =
      !isCrypto && open !== null && prevClose > 0 ? round(((open - prevClose) / prevClose) * 100, 2) : null;
    const intradayReversalPct =
      !isCrypto && open !== null && open > 0 ? round(((price - open) / open) * 100, 2) : null;

    const benchmarkSymbol = meta?.benchmark || (isCrypto ? 'BTC-USD' : isIndia ? '^NSEI' : '^GSPC');
    const marketTime = isoTime(q.regularMarketTime);
    const ageHours = marketTime ? (Date.now() - Date.parse(marketTime)) / 3_600_000 : 0;

    // Normalize readable crypto display symbol (strip CoinGecko numeric suffixes Yahoo appends)
    const displayName = String(q.shortName || q.longName || sym).replace(/\s+USD$/i, '').slice(0, 48);

    quotes.push({
      symbol: sym,
      name: displayName,
      exchange: isCrypto ? 'CRYPTO' : isIndia ? (sym.endsWith('.BO') ? 'BSE' : 'NSE') : String(q.fullExchangeName || q.exchange || 'US').slice(0, 14),
      workspace,
      sector: meta?.sector || (isCrypto ? 'Digital Assets' : 'Other'),
      industry: meta?.industry,
      country,
      currency: rawCur === 'GBp' ? 'GBP' : rawCur,
      currencySymbol: currencySymbolFor(rawCur, sym),
      price,
      prevClose,
      open,
      dayHigh,
      dayLow,
      change,
      changePct,
      volume: vol,
      avgVolume,
      avgVolumeSource,
      relativeVolume,
      turnover: vol !== null && vol > 0 ? Math.round(vol * price) : null,
      marketCap: num(q.marketCap),
      week52High: num(q.fiftyTwoWeekHigh) ? round(num(q.fiftyTwoWeekHigh)! * scale, price < 2 ? 4 : 2) : null,
      week52Low: num(q.fiftyTwoWeekLow) ? round(num(q.fiftyTwoWeekLow)! * scale, price < 2 ? 4 : 2) : null,
      gapPct,
      intradayReversalPct,
      benchmarkSymbol,
      benchmarkChangePct: benchmarkChanges[benchmarkSymbol] ?? null,
      marketState,
      marketTime,
      exchangeTimezone: q.exchangeTimezoneName ? String(q.exchangeTimezoneName) : undefined,
      sparkline: buildSpark(price, prevClose, num(q.fiftyDayAverage), changePct),
      isCrypto,
      isStablecoin: Boolean(meta?.stable),
      stablecoinDeviationPct: meta?.stable ? round((price - 1) * 100, 3) : null,
      usdToInr,
      isStale: ageHours > 96 && !isCrypto,
      dataDelayNote: isRegularOpen
        ? 'Intraday volume baseline unavailable — session RVOL paused.'
        : isCrypto
          ? '24h continuous market via Yahoo Finance.'
          : 'Delayed session quote via Yahoo Finance (3M avg baseline).',
      source: 'Yahoo Finance (yahoo-finance2)',
    });
  }

  return {
    indicators,
    cryptoGlobal,
    quotes,
    universes: {
      india: {
        label: `Selected NSE Large-Caps (${quotes.filter((q) => q.country === 'IN').length})`,
        count: quotes.filter((q) => q.country === 'IN').length,
        benchmark: '^NSEI',
        benchmarkChangePct: benchmarkChanges['^NSEI'],
      },
      us: {
        label: `Selected US Large-Caps (${quotes.filter((q) => q.country === 'US').length})`,
        count: quotes.filter((q) => q.country === 'US').length,
        benchmark: '^GSPC',
        benchmarkChangePct: benchmarkChanges['^GSPC'],
      },
      crypto: {
        label: `Top Liquid Crypto (${quotes.filter((q) => q.country === 'CRYPTO').length})`,
        count: quotes.filter((q) => q.country === 'CRYPTO').length,
        benchmark: 'BTC-USD',
        benchmarkChangePct: benchmarkChanges['BTC-USD'],
      },
    },
    usdToInr,
    source: 'Yahoo Finance (yahoo-finance2) + CoinGecko Global',
    fetchedAt: new Date().toISOString(),
    partialErrors,
    isDelayed: true,
  };
}

async function buildSectorsPayload(range: string): Promise<Record<string, unknown>> {
  const quoteMap = await fetchQuotesSafe(SECTOR_INDEX_MAP.map((s) => s.symbol));
  const now = new Date();
  const rangeStart =
    range === '1W'
      ? new Date(now.getTime() - 10 * 86_400_000)
      : range === '1M'
        ? new Date(now.getTime() - 35 * 86_400_000)
        : range === '3M'
          ? new Date(now.getTime() - 95 * 86_400_000)
          : range === 'YTD'
            ? new Date(`${now.getUTCFullYear()}-01-01`)
            : range === '1Y'
              ? new Date(now.getTime() - 370 * 86_400_000)
              : null;

  const items = await Promise.all(
    SECTOR_INDEX_MAP.map(async (def) => {
      const q = quoteMap.get(def.symbol);
      const dayPct = num(q?.regularMarketChangePercent);
      let periodPct: number | null = dayPct !== null ? round(dayPct, 2) : null;

      if (rangeStart && q) {
        try {
          const chart = await yf.chart(def.symbol, {
            period1: rangeStart,
            interval: range === '1Y' || range === 'YTD' || range === '3M' ? '1wk' : '1d',
          });
          const pts = (chart?.quotes || []).filter((x) => x.close != null && x.close > 0);
          if (pts.length >= 2) {
            const first = Number(pts[0].close);
            const last = Number(pts[pts.length - 1].close);
            if (first > 0) periodPct = round(((last - first) / first) * 100, 2);
          }
        } catch {
          periodPct = null;
        }
      }

      return {
        id: def.id,
        name: def.name,
        market: def.market,
        indexSymbol: def.symbol,
        isOfficialIndex: true,
        price: num(q?.regularMarketPrice),
        changePct: periodPct,
        dayChangePct: dayPct !== null ? round(dayPct, 2) : null,
        marketTime: isoTime(q?.regularMarketTime),
        available: q !== undefined && periodPct !== null,
      };
    }),
  );

  return {
    range,
    indices: items,
    fetchedAt: new Date().toISOString(),
    source: 'Yahoo Finance Sector Indices & ETFs',
  };
}

async function buildEventsPayload(symbols: string[]): Promise<Record<string, unknown>> {
  const unique = Array.from(new Set(symbols)).slice(0, 18);
  const settled = await Promise.allSettled(
    unique.map(async (sym) => {
      const info = await yf.quoteSummary(sym, { modules: ['calendarEvents', 'price'] });
      const cal = info?.calendarEvents;
      const events: Array<Record<string, unknown>> = [];
      const shortName = info?.price?.shortName || info?.price?.longName || sym;
      const isIndia = sym.endsWith('.NS') || sym.endsWith('.BO');
      const tz = isIndia ? 'Asia/Kolkata' : 'America/New_York';
      const market = isIndia ? 'india' : 'us';

      const earnDates = cal?.earnings?.earningsDate || [];
      if (earnDates.length > 0 && earnDates[0] instanceof Date) {
        const d = earnDates[0];
        events.push({
          id: `earn-${sym}-${d.toISOString().slice(0, 10)}`,
          title: `${shortName} — Earnings Release`,
          category: 'earnings',
          date: d.toISOString(),
          timezone: tz,
          source: 'Yahoo Finance Calendar',
          sourceUrl: `https://finance.yahoo.com/quote/${encodeURIComponent(sym)}`,
          isConfirmed: earnDates.length === 1,
          affectedSymbols: [sym],
          market,
          detail: cal?.earnings?.earningsAverage
            ? `Consensus EPS est.: ${Number(cal.earnings.earningsAverage).toFixed(2)}`
            : 'Scheduled earnings report (date may shift per company filing).',
        });
      }

      if (cal?.exDividendDate instanceof Date) {
        const d = cal.exDividendDate;
        events.push({
          id: `div-${sym}-${d.toISOString().slice(0, 10)}`,
          title: `${shortName} — Ex-Dividend Date`,
          category: 'dividend',
          date: d.toISOString(),
          timezone: tz,
          source: 'Yahoo Finance Calendar',
          sourceUrl: `https://finance.yahoo.com/quote/${encodeURIComponent(sym)}`,
          isConfirmed: true,
          affectedSymbols: [sym],
          market,
        });
      }

      return events;
    }),
  );

  const items = settled
    .filter((r): r is PromiseFulfilledResult<Array<Record<string, unknown>>> => r.status === 'fulfilled')
    .flatMap((r) => r.value)
    .sort((a, b) => Date.parse(String(a.date)) - Date.parse(String(b.date)));

  return {
    items,
    coveredSymbols: unique.length,
    fetchedAt: new Date().toISOString(),
    source: 'Yahoo Finance Calendar Events',
    note: 'Economic calendars (RBI/Fed/CPI exact release schedules) are sourced from news headlines when official calendar APIs are unavailable.',
  };
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const mode = (url.searchParams.get('mode') || 'overview').toLowerCase();
  const forceRefresh = url.searchParams.get('refresh') === '1';
  const rawSymbols = (url.searchParams.get('symbols') || '').trim();
  const extraSymbols = rawSymbols
    ? rawSymbols
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-Z0-9^&.-]{1,22}$/.test(s) && !s.startsWith('AMFI:'))
        .slice(0, 30)
    : [];

  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control':
      mode === 'events'
        ? 's-maxage=900, stale-while-revalidate=1800'
        : 's-maxage=180, stale-while-revalidate=360',
  };

  try {
    if (mode === 'calendar-symbols' || mode === 'calendar-economic') {
      const forwardedUrl = new URL(request.url);
      forwardedUrl.searchParams.set('mode', mode === 'calendar-economic' ? 'economic' : 'symbols');
      return handleCalendarEvents(new Request(forwardedUrl.toString(), { headers: request.headers }));
    }

    if (mode === 'sectors') {
      const range = (url.searchParams.get('range') || '1D').toUpperCase();
      const cacheKey = `sectors:${range}`;
      const cached = !forceRefresh ? quoteCache.get(cacheKey) : undefined;
      if (cached && cached.expiresAt > Date.now()) {
        return new Response(JSON.stringify(cached.value), { status: 200, headers });
      }
      const value = await dedupe(cacheKey, () => buildSectorsPayload(range));
      quoteCache.set(cacheKey, { expiresAt: Date.now() + 300_000, value });
      return new Response(JSON.stringify(value), { status: 200, headers });
    }

    if (mode === 'events') {
      const targetSymbols =
        extraSymbols.length > 0
          ? extraSymbols
          : ['RELIANCE.NS', 'TCS.NS', 'HDFCBANK.NS', 'INFY.NS', 'AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'META', 'TSLA', 'JPM'];
      const cacheKey = `events:${targetSymbols.slice().sort().join(',')}`;
      const cached = !forceRefresh ? quoteCache.get(cacheKey) : undefined;
      if (cached && cached.expiresAt > Date.now()) {
        return new Response(JSON.stringify(cached.value), { status: 200, headers });
      }
      const value = await dedupe(cacheKey, () => buildEventsPayload(targetSymbols));
      quoteCache.set(cacheKey, { expiresAt: Date.now() + 900_000, value });
      return new Response(JSON.stringify(value), { status: 200, headers });
    }

    const cacheKey = `overview:${extraSymbols.slice().sort().join(',')}`;
    const cached = !forceRefresh ? quoteCache.get(cacheKey) : undefined;
    if (cached && cached.expiresAt > Date.now()) {
      return new Response(JSON.stringify(cached.value), { status: 200, headers });
    }
    const value = await dedupe(cacheKey, () => buildOverviewPayload(extraSymbols));
    quoteCache.set(cacheKey, { expiresAt: Date.now() + 180_000, value });
    return new Response(JSON.stringify(value), { status: 200, headers });
  } catch (err) {
    return new Response(
      JSON.stringify({
        detail: err instanceof Error ? err.message : 'Market intelligence unavailable',
      }),
      { status: 502, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } },
    );
  }
}
