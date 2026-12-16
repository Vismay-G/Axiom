import { getSeedTicker, SEED_TICKERS } from '../data/seedTickers';
import type {
  DcfAssumptions,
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
