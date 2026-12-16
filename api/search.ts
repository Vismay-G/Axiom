import YahooFinance from 'yahoo-finance2';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
const TICKER_REGEX = /^[A-Z0-9.\-]{1,12}$/;

interface CachedEntry {
  expiresAt: number;
  quotes: Array<{
    symbol: string;
    name: string;
    exchange: string;
    quoteType: string;
  }>;
}

const searchCache = new Map<string, CachedEntry>();
const SEARCH_TTL_MS = 5 * 60 * 1000;

function mapExchange(raw: string, symbol: string): string {
  const upper = symbol.toUpperCase();
  if (upper.endsWith('.NS')) return 'NSE';
  if (upper.endsWith('.BO')) return 'BSE';
  const map: Record<string, string> = {
    NSI: 'NSE',
    BSE: 'BSE',
    NMS: 'NASDAQ',
    NGM: 'NASDAQ',
    NCM: 'NASDAQ',
    NYQ: 'NYSE',
    LSE: 'LSE',
    JPX: 'TSE',
  };
  return map[raw.toUpperCase()] || (raw ? raw.toUpperCase().slice(0, 8) : 'GLOBAL');
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const q = (url.searchParams.get('q') || '').trim().slice(0, 64);

  if (!q) {
    return new Response(JSON.stringify({ quotes: [] }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 's-maxage=300, stale-while-revalidate=600',
      },
    });
  }

  const cacheKey = q.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return new Response(JSON.stringify({ quotes: cached.quotes }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 's-maxage=300, stale-while-revalidate=600',
      },
    });
  }

  try {
    const res = await yf.search(q, { quotesCount: 10, newsCount: 0 });
    const rawQuotes = (Array.isArray(res?.quotes) ? res.quotes : []) as unknown as Array<
      Record<string, unknown>
    >;

    const quotes = rawQuotes
      .filter((item) => Boolean(item && typeof item === 'object'))
      .map((item) => {
        const symbol = String(item.symbol || '').trim().toUpperCase();
        const quoteType = String(item.quoteType || 'EQUITY').toUpperCase();
        const name = String(item.shortname || item.longname || symbol);
        const exchange = mapExchange(String(item.exchange || ''), symbol);
        return { symbol, name, exchange, quoteType };
      })
      .filter(
        (item) =>
          TICKER_REGEX.test(item.symbol) &&
          (item.quoteType === 'EQUITY' || item.quoteType === 'ETF'),
      )
      .slice(0, 10);

    if (quotes.length > 0) {
      searchCache.set(cacheKey, {
        expiresAt: Date.now() + SEARCH_TTL_MS,
        quotes,
      });
    }

    return new Response(JSON.stringify({ quotes }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 's-maxage=300, stale-while-revalidate=600',
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        quotes: [],
        detail: err instanceof Error ? err.message : 'Search error',
      }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      },
    );
  }
}
