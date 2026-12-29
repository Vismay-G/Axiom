import YahooFinance from 'yahoo-finance2';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
const TICKER_REGEX = /^[A-Z0-9.\-]{1,18}$/;

type ChartRange = '1D' | '1W' | '1M' | '6M' | '1Y' | '5Y' | 'MAX';
const VALID_RANGES = new Set<ChartRange>(['1D', '1W', '1M', '6M', '1Y', '5Y', 'MAX']);

function currencySymbolFor(cur: string, symbol: string): string {
  const c = cur.toUpperCase();
  const s = symbol.toUpperCase();
  if (c === 'INR' || s.endsWith('.NS') || s.endsWith('.BO')) return '₹';
  if (c === 'GBP' || c === 'GBp') return '£';
  if (c === 'EUR') return '€';
  if (c === 'JPY' || s.endsWith('.T')) return '¥';
  if (c === 'CAD') return 'C$';
  return '$';
}

function resolveRangeParams(range: ChartRange): {
  period1: Date;
  period2: Date;
  interval: '5m' | '15m' | '1d' | '1wk';
  ttl: number;
} {
  const now = new Date();
  const msDay = 86_400_000;
  switch (range) {
    case '1D':
      return {
        period1: new Date(now.getTime() - 5 * msDay),
        period2: now,
        interval: '5m',
        ttl: 60,
      };
    case '1W':
      return {
        period1: new Date(now.getTime() - 10 * msDay),
        period2: now,
        interval: '15m',
        ttl: 60,
      };
    case '1M':
      return {
        period1: new Date(now.getTime() - 32 * msDay),
        period2: now,
        interval: '1d',
        ttl: 300,
      };
    case '6M':
      return {
        period1: new Date(now.getTime() - 185 * msDay),
        period2: now,
        interval: '1d',
        ttl: 300,
      };
    case '1Y':
      return {
        period1: new Date(now.getTime() - 366 * msDay),
        period2: now,
        interval: '1d',
        ttl: 300,
      };
    case '5Y':
      return {
        period1: new Date(now.getTime() - 5 * 366 * msDay),
        period2: now,
        interval: '1wk',
        ttl: 900,
      };
    case 'MAX':
    default:
      return {
        period1: new Date('1995-01-01T00:00:00Z'),
        period2: now,
        interval: '1wk',
        ttl: 900,
      };
  }
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const segments = url.pathname.split('/').filter(Boolean);
  const symbol = decodeURIComponent(segments[segments.length - 1] || '')
    .trim()
    .toUpperCase();

  if (!TICKER_REGEX.test(symbol)) {
    return new Response(JSON.stringify({ detail: 'Invalid ticker symbol.' }), {
      status: 422,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const rawRange = (url.searchParams.get('range') || '1Y').trim().toUpperCase() as ChartRange;
  const range: ChartRange = VALID_RANGES.has(rawRange) ? rawRange : '1Y';
  const { period1, period2, interval, ttl } = resolveRangeParams(range);

  try {
    const res = await yf.chart(symbol, {
      period1,
      period2,
      interval,
    });

    const meta = (res?.meta || {}) as Record<string, unknown>;
    const rawCurrency = String(meta.currency || 'USD');
    const isPence = rawCurrency === 'GBp';
    const scale = isPence ? 0.01 : 1;
    const currency = isPence ? 'GBP' : rawCurrency;

    const rawQuotes = Array.isArray(res?.quotes) ? res.quotes : [];
    let quotes = rawQuotes
      .filter(
        (q) =>
          q &&
          q.date &&
          typeof q.close === 'number' &&
          Number.isFinite(q.close) &&
          q.close > 0,
      )
      .map((q) => {
        const close = Number(q.close) * scale;
        const open =
          typeof q.open === 'number' && Number.isFinite(q.open) ? Number(q.open) * scale : close;
        const high =
          typeof q.high === 'number' && Number.isFinite(q.high) ? Number(q.high) * scale : close;
        const low =
          typeof q.low === 'number' && Number.isFinite(q.low) ? Number(q.low) * scale : close;
        const volume =
          typeof q.volume === 'number' && Number.isFinite(q.volume) ? Number(q.volume) : 0;
        return {
          date: q.date instanceof Date ? q.date.toISOString() : String(q.date),
          open,
          high,
          low,
          close,
          volume,
        };
      });

    if (range === '1D' && quotes.length > 0) {
      const latestDay = quotes[quotes.length - 1].date.slice(0, 10);
      const sameDay = quotes.filter((q) => q.date.slice(0, 10) === latestDay);
      if (sameDay.length >= 2) {
        quotes = sameDay;
      } else {
        quotes = quotes.slice(-78);
      }
    } else if (range === '1W' && quotes.length > 140) {
      quotes = quotes.slice(-140);
    }

    const lastClose = quotes.length > 0 ? quotes[quotes.length - 1].close : 0;
    const regularMarketPrice =
      typeof meta.regularMarketPrice === 'number' && Number.isFinite(meta.regularMarketPrice)
        ? meta.regularMarketPrice * scale
        : lastClose;
    const previousClose =
      typeof meta.chartPreviousClose === 'number' && Number.isFinite(meta.chartPreviousClose)
        ? meta.chartPreviousClose * scale
        : typeof meta.previousClose === 'number' && Number.isFinite(meta.previousClose)
          ? meta.previousClose * scale
          : quotes[0]?.close ?? regularMarketPrice;

    const highs = quotes.map((q) => q.high);
    const lows = quotes.map((q) => q.low);

    return new Response(
      JSON.stringify({
        meta: {
          symbol,
          currency,
          currencySymbol: currencySymbolFor(currency, symbol),
          regularMarketPrice,
          previousClose,
          dayHigh:
            typeof meta.regularMarketDayHigh === 'number'
              ? meta.regularMarketDayHigh * scale
              : highs.length
                ? Math.max(...highs)
                : regularMarketPrice,
          dayLow:
            typeof meta.regularMarketDayLow === 'number'
              ? meta.regularMarketDayLow * scale
              : lows.length
                ? Math.min(...lows)
                : regularMarketPrice,
          fiftyTwoWeekHigh:
            typeof meta.fiftyTwoWeekHigh === 'number'
              ? meta.fiftyTwoWeekHigh * scale
              : highs.length
                ? Math.max(...highs)
                : regularMarketPrice,
          fiftyTwoWeekLow:
            typeof meta.fiftyTwoWeekLow === 'number'
              ? meta.fiftyTwoWeekLow * scale
              : lows.length
                ? Math.min(...lows)
                : regularMarketPrice,
        },
        quotes,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': `s-maxage=${ttl}, stale-while-revalidate=${ttl * 3}`,
        },
      },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        detail: err instanceof Error ? err.message : 'Unable to fetch chart history.',
      }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      },
    );
  }
}
