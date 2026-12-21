import { getSeedCrypto, SEED_CRYPTO_TOKENS } from '../data/seedCrypto';
import { getSeedMutualFund, SEED_MUTUAL_FUNDS } from '../data/seedMutualFunds';
import { getSeedTicker, SEED_TICKERS } from '../data/seedTickers';
import type {
  AdvancedSensitivityResult,
  ChartRange,
  CryptoAssumptions,
  CryptoProfile,
  CryptoValuationResult,
  DcfAssumptions,
  MoversResponse,
  MutualFundProfile,
  MutualFundSearchItem,
  NewsCategory,
  NewsItem,
  PeerComparisonResponse,
  PriceChartResponse,
  ReverseDcfResult,
  ScenarioAnalysisResult,
  ScheduleOverrides,
  SearchQuote,
  SipAssumptions,
  SipProjectionResult,
  TickerProfile,
  TornadoResult,
  ValuationResult,
  WaccInputs,
} from '../types/valuation';

export interface ApiRequestOptions {
  onColdStart?: (waking: boolean) => void;
}

const COLD_START_DELAY_MS = 3000;

async function fetchWithColdStart(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  options?: ApiRequestOptions,
): Promise<Response> {
  let triggered = false;
  const timer = window.setTimeout(() => {
    triggered = true;
    options?.onColdStart?.(true);
  }, COLD_START_DELAY_MS);

  try {
    const res = await fetch(input, init);
    return res;
  } finally {
    window.clearTimeout(timer);
    if (triggered) {
      options?.onColdStart?.(false);
    }
  }
}

export type SearchScope = 'in' | 'global' | 'mf' | 'crypto' | 'all';

export async function searchTickers(
  query: string,
  options?: ApiRequestOptions & { scope?: SearchScope },
): Promise<SearchQuote[]> {
  const clean = query.trim();
  if (!clean) return [];
  const scope = options?.scope || 'all';

  try {
    const res = await fetchWithColdStart(
      `/api/search?q=${encodeURIComponent(clean)}&scope=${encodeURIComponent(scope)}`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      options,
    );

    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as { quotes?: SearchQuote[] };
        if (Array.isArray(data?.quotes)) {
          return data.quotes;
        }
      }
    }
  } catch {
    // Fall back to seed search below
  }

  const upper = clean.toUpperCase();
  if (scope === 'crypto') {
    return SEED_CRYPTO_TOKENS.filter(
      (t) =>
        t.symbol.toUpperCase().includes(upper) ||
        t.name.toUpperCase().includes(upper),
    ).map((t) => ({
      symbol: t.symbol,
      name: t.name,
      exchange: 'CRYPTO',
      quoteType: 'CRYPTOCURRENCY',
    }));
  }

  return SEED_TICKERS.filter((t) => {
    const matches =
      t.symbol.toUpperCase().includes(upper) ||
      t.name.toUpperCase().includes(upper);
    if (!matches) return false;
    const isIn = t.symbol.endsWith('.NS') || t.symbol.endsWith('.BO');
    if (scope === 'in') return isIn;
    if (scope === 'global') return !isIn;
    return true;
  }).map((t) => ({
    symbol: t.symbol,
    name: t.name,
    exchange: t.exchange,
    quoteType: 'EQUITY',
  }));
}

export async function fetchLiveTicker(
  symbol: string,
  options?: ApiRequestOptions,
): Promise<{ ticker: TickerProfile; source: 'live' | 'seed' }> {
  const clean = symbol.trim().toUpperCase();

  try {
    const res = await fetchWithColdStart(
      `/api/ticker/${encodeURIComponent(clean)}`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      options,
    );

    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as TickerProfile;
        if (data && data.symbol) {
          return { ticker: data, source: 'live' };
        }
      }
    }
  } catch {
    // Fall back to seed or throw if unknown
  }

  const seed = getSeedTicker(clean);
  if (seed) {
    return { ticker: seed, source: 'seed' };
  }

  throw new Error(
    `Unable to load market fundamentals for "${clean}". Verify symbol (e.g. INFY.NS, NVDA, TATAMOTORS.NS) or check backend status.`,
  );
}

export async function exportWorkbookXlsx(
  payload: {
    ticker: TickerProfile;
    assumptions: DcfAssumptions;
    waccInputs: WaccInputs;
    overrides: ScheduleOverrides;
    valuation: ValuationResult;
    reverseDcf?: ReverseDcfResult;
    scenarios?: ScenarioAnalysisResult;
    sensitivity?: AdvancedSensitivityResult;
    tornado?: TornadoResult;
  },
  options?: ApiRequestOptions,
): Promise<{ downloaded: boolean }> {
  try {
    const res = await fetchWithColdStart(
      '/api/export-xlsx',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      options,
    );

    const contentType = res.headers.get('content-type') || '';
    if (
      res.ok &&
      (contentType.includes('spreadsheetml') ||
        contentType.includes('octet-stream'))
    ) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${payload.ticker.symbol}_AXIOM_DCF.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      return { downloaded: true };
    }
  } catch {
    // Offline fallback -> caller shows Formula Preview Modal
  }

  return { downloaded: false };
}

async function postExportWorkbook(
  payload: Record<string, unknown>,
  filename: string,
  options?: ApiRequestOptions,
): Promise<{ downloaded: boolean }> {
  try {
    const res = await fetchWithColdStart(
      '/api/export-xlsx',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      options,
    );

    const contentType = res.headers.get('content-type') || '';
    if (
      res.ok &&
      (contentType.includes('spreadsheetml') ||
        contentType.includes('octet-stream'))
    ) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      return { downloaded: true };
    }
  } catch {
    // Graceful fallback
  }
  return { downloaded: false };
}

export async function exportMutualFundXlsx(
  payload: {
    fund: MutualFundProfile;
    sip: SipAssumptions;
    projection: SipProjectionResult;
  },
  options?: ApiRequestOptions,
): Promise<{ downloaded: boolean }> {
  const safeName = (payload.fund.schemeCode || payload.fund.symbol || 'FUND')
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .slice(0, 32);
  return postExportWorkbook(
    { kind: 'mutual_fund', ...payload },
    `${safeName}_AXIOM_SIP.xlsx`,
    options,
  );
}

export async function exportCryptoXlsx(
  payload: {
    token: CryptoProfile;
    assumptions: CryptoAssumptions;
    valuation: CryptoValuationResult;
  },
  options?: ApiRequestOptions,
): Promise<{ downloaded: boolean }> {
  const safeSym = payload.token.symbol
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .slice(0, 24);
  return postExportWorkbook(
    { kind: 'crypto', ...payload },
    `${safeSym}_AXIOM_CRYPTO.xlsx`,
    options,
  );
}

export async function fetchLivePeers(
  symbol: string,
  options?: ApiRequestOptions & { customPeers?: string[]; refresh?: boolean },
): Promise<PeerComparisonResponse> {
  const clean = symbol.trim().toUpperCase();
  const params = new URLSearchParams({ symbol: clean });
  if (options?.customPeers && options.customPeers.length > 0) {
    params.set('custom', options.customPeers.join(','));
  }
  if (options?.refresh) {
    params.set('refresh', '1');
  }

  try {
    const res = await fetchWithColdStart(
      `/api/peers?${params.toString()}`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      options,
    );
    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        return (await res.json()) as PeerComparisonResponse;
      }
    }
  } catch {
    // Graceful unavailable fallback below
  }

  const seed = getSeedTicker(clean);
  if (seed && seed.peers.length > 0 && (!options?.customPeers || options.customPeers.length === 0)) {
    return {
      symbol: clean,
      industry: seed.industry,
      isBank: /bank|financial|insurance/i.test(`${seed.sector} ${seed.industry}`),
      peers: seed.peers,
      source: 'AXIOM Bundled Reference Set',
      freshness: 'illustrative',
      retrievedAt: new Date().toISOString(),
    };
  }

  return {
    symbol: clean,
    industry: 'Equities',
    isBank: false,
    peers: [],
    source: 'Yahoo Finance (yahoo-finance2)',
    freshness: 'unavailable',
    retrievedAt: new Date().toISOString(),
    note: 'Comparable companies are currently unavailable.',
  };
}

export async function fetchPriceChart(
  symbol: string,
  range: ChartRange,
  options?: ApiRequestOptions,
): Promise<PriceChartResponse> {
  const clean = symbol.trim().toUpperCase();
  try {
    const res = await fetchWithColdStart(
      `/api/chart/${encodeURIComponent(clean)}?range=${encodeURIComponent(range)}`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      options,
    );
    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as PriceChartResponse;
        if (data && Array.isArray(data.quotes) && data.quotes.length > 0) {
          return data;
        }
      }
    }
  } catch {
    // Fall back gracefully below for offline seed tickers
  }

  const seed = getSeedTicker(clean);
  if (seed) {
    const base = seed.spotPrice;
    const pts = 24;
    const quotes = Array.from({ length: pts }, (_, i) => {
      const wave = Math.sin(i * 0.45) * 0.03 + ((i / (pts - 1)) - 0.5) * 0.08;
      const close = Number((base * (1 + wave)).toFixed(2));
      const d = new Date(Date.now() - (pts - 1 - i) * 86_400_000 * 7);
      return {
        date: d.toISOString(),
        open: Number((close * 0.995).toFixed(2)),
        high: Number((close * 1.012).toFixed(2)),
        low: Number((close * 0.988).toFixed(2)),
        close,
        volume: 1_000_000,
      };
    });
    quotes[quotes.length - 1].close = base;
    return {
      meta: {
        symbol: seed.symbol,
        currency: seed.currency,
        currencySymbol: seed.currencySymbol,
        regularMarketPrice: base,
        previousClose: quotes[0].close,
        dayHigh: seed.spotPrice * 1.01,
        dayLow: seed.spotPrice * 0.99,
        fiftyTwoWeekHigh: seed.week52High,
        fiftyTwoWeekLow: seed.week52Low,
      },
      quotes,
    };
  }

  const seedCrypto = getSeedCrypto(clean);
  if (seedCrypto) {
    const base = seedCrypto.spotPrice;
    const pts = Math.max(seedCrypto.sparkline.length, 16);
    const spark =
      seedCrypto.sparkline.length >= 2
        ? seedCrypto.sparkline
        : Array.from({ length: pts }, (_, i) => base * (0.95 + (i / (pts - 1)) * 0.05));
    const quotes = spark.map((price, i) => {
      const close = Number(price.toFixed(price < 1 ? 4 : 2));
      const d = new Date(Date.now() - (spark.length - 1 - i) * 86_400_000 * 7);
      return {
        date: d.toISOString(),
        open: Number((close * 0.992).toFixed(price < 1 ? 4 : 2)),
        high: Number((close * 1.018).toFixed(price < 1 ? 4 : 2)),
        low: Number((close * 0.982).toFixed(price < 1 ? 4 : 2)),
        close,
        volume: seedCrypto.volume24h || 1_000_000,
      };
    });
    quotes[quotes.length - 1].close = base;
    return {
      meta: {
        symbol: seedCrypto.symbol,
        currency: seedCrypto.currency,
        currencySymbol: seedCrypto.currencySymbol,
        regularMarketPrice: base,
        previousClose: quotes[0].close,
        dayHigh: base * 1.02,
        dayLow: base * 0.98,
        fiftyTwoWeekHigh: seedCrypto.week52High,
        fiftyTwoWeekLow: seedCrypto.week52Low,
      },
      quotes,
    };
  }

  throw new Error(`Unable to load price chart for ${clean}.`);
}

export async function searchMutualFunds(
  query: string,
  options?: ApiRequestOptions,
): Promise<MutualFundSearchItem[]> {
  const clean = query.trim();
  if (!clean) return [];

  try {
    const res = await fetchWithColdStart(
      `/api/mf?q=${encodeURIComponent(clean)}`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      options,
    );
    if (res.ok) {
      const data = (await res.json()) as { items?: MutualFundSearchItem[] };
      if (Array.isArray(data?.items)) {
        return data.items;
      }
    }
  } catch {
    // Offline fallback below
  }

  const upper = clean.toUpperCase();
  return SEED_MUTUAL_FUNDS.filter(
    (f) =>
      f.name.toUpperCase().includes(upper) ||
      f.symbol.toUpperCase().includes(upper) ||
      f.amc.toUpperCase().includes(upper),
  ).map((f) => ({
    id: f.id,
    source: f.source,
    schemeCode: f.schemeCode,
    symbol: f.symbol,
    name: f.name,
    sublabel: `${f.amc} · ${f.plan}`,
    plan: f.plan,
  }));
}

export async function fetchMutualFundDetail(
  idOrSymbol: string,
  options?: ApiRequestOptions,
): Promise<MutualFundProfile> {
  const clean = idOrSymbol.trim();
  const upper = clean.toUpperCase();
  const param = upper.startsWith('AMFI:')
    ? `code=${encodeURIComponent(clean.slice(5))}`
    : /^\d{4,10}$/.test(clean)
      ? `code=${encodeURIComponent(clean)}`
      : `symbol=${encodeURIComponent(upper)}`;

  try {
    const res = await fetchWithColdStart(
      `/api/mf?${param}`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      options,
    );
    if (res.ok) {
      const data = (await res.json()) as MutualFundProfile;
      if (data && data.id) {
        return data;
      }
    }
  } catch {
    // Seed fallback below
  }

  const seed = getSeedMutualFund(clean) || getSeedMutualFund(`AMFI:${clean}`);
  if (seed) return seed;

  throw new Error(
    `Unable to load mutual fund data for "${clean}". Try an AMFI scheme name or ticker like SPY, VFIAX, or NIFTYBEES.NS.`,
  );
}

export async function fetchLiveCrypto(
  symbol: string,
  options?: ApiRequestOptions,
): Promise<CryptoProfile> {
  const clean = symbol.trim().toUpperCase();
  const normalized = clean.includes('-') ? clean : `${clean}-USD`;

  try {
    const res = await fetchWithColdStart(
      `/api/crypto/${encodeURIComponent(normalized)}`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      options,
    );
    if (res.ok) {
      const data = (await res.json()) as CryptoProfile;
      if (data && data.symbol) {
        return data;
      }
    }
  } catch {
    // Seed fallback below
  }

  const seed = getSeedCrypto(normalized) || getSeedCrypto(clean);
  if (seed) return seed;

  throw new Error(
    `Unable to load crypto metrics for "${normalized}". Try pairs like BTC-USD, ETH-USD, SOL-USD, or ADA-USD.`,
  );
}

export async function fetchFinancialNews(
  params: {
    category?: NewsCategory;
    symbol?: string;
    q?: string;
    refresh?: boolean;
  },
  options?: ApiRequestOptions,
): Promise<{ items: NewsItem[]; fetchedAt: string }> {
  const qs = new URLSearchParams();
  if (params.category) qs.set('category', params.category);
  if (params.symbol) qs.set('symbol', params.symbol);
  if (params.q) qs.set('q', params.q);
  if (params.refresh) qs.set('refresh', '1');

  const res = await fetchWithColdStart(
    `/api/news?${qs.toString()}`,
    { method: 'GET', headers: { Accept: 'application/json' } },
    options,
  );
  if (!res.ok) {
    throw new Error('Unable to fetch live market news right now.');
  }
  const data = (await res.json()) as { items?: NewsItem[]; fetchedAt?: string };
  return {
    items: Array.isArray(data?.items) ? data.items : [],
    fetchedAt: data?.fetchedAt || new Date().toISOString(),
  };
}

export async function fetchMarketMovers(
  symbols: string[] = [],
  refresh = false,
  category = 'all',
): Promise<MoversResponse> {
  const qs = new URLSearchParams();
  if (category) qs.set('category', category);
  if (symbols.length > 0) qs.set('symbols', symbols.join(','));
  if (refresh) qs.set('refresh', '1');
  const suffix = qs.toString() ? `?${qs.toString()}` : '';

  const res = await fetch(`/api/movers${suffix}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error('Unable to fetch live market movers.');
  }
  return (await res.json()) as MoversResponse;
}

export async function checkBackendHealth(): Promise<{
  online: boolean;
  latencyMs: number | null;
}> {
  const start = performance.now();
  try {
    const res = await fetch('/api/health', { method: 'GET' });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      return { online: true, latencyMs: Math.round(performance.now() - start) };
    }
  } catch {
    // Offline
  }
  return { online: false, latencyMs: null };
}
