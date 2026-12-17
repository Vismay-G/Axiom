import { getSeedTicker, SEED_TICKERS } from '../data/seedTickers';
import type {
  ChartRange,
  DcfAssumptions,
  PriceChartResponse,
  ScheduleOverrides,
  SearchQuote,
  TickerProfile,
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

export async function searchTickers(
  query: string,
  options?: ApiRequestOptions,
): Promise<SearchQuote[]> {
  const clean = query.trim();
  if (!clean) return [];

  try {
    const res = await fetchWithColdStart(
      `/api/search?q=${encodeURIComponent(clean)}`,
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
  return SEED_TICKERS.filter(
    (t) =>
      t.symbol.toUpperCase().includes(upper) ||
      t.name.toUpperCase().includes(upper),
  ).map((t) => ({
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

  throw new Error(`Unable to load price chart for ${clean}.`);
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
