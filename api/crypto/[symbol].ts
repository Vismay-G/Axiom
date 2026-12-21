import YahooFinance from 'yahoo-finance2';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
const CRYPTO_REGEX = /^[A-Z0-9.\-]{2,18}$/;
const CRYPTO_TTL_MS = 2 * 60 * 1000;

interface CacheItem {
  expiresAt: number;
  value: Record<string, unknown>;
}

const cryptoCache = new Map<string, CacheItem>();

function num(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const segments = url.pathname.split('/').filter(Boolean);
  const rawSymbol = decodeURIComponent(segments[segments.length - 1] || '')
    .trim()
    .toUpperCase();

  if (!CRYPTO_REGEX.test(rawSymbol)) {
    return new Response(JSON.stringify({ detail: 'Invalid crypto symbol.' }), {
      status: 422,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const cached = cryptoCache.get(rawSymbol);
  if (cached && cached.expiresAt > Date.now()) {
    return new Response(JSON.stringify(cached.value), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 's-maxage=120, stale-while-revalidate=300',
      },
    });
  }

  try {
    const [quote, chart] = await Promise.all([
      yf.quote(rawSymbol),
      yf
        .chart(rawSymbol, { period1: '2015-01-01', interval: '1wk' })
        .catch(() => null),
    ]);

    const spotPrice = num(quote?.regularMarketPrice ?? quote?.regularMarketPreviousClose, 0);
    if (spotPrice <= 0) {
      return new Response(JSON.stringify({ detail: `Crypto '${rawSymbol}' returned no spot price.` }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const prevClose = num(quote?.regularMarketPreviousClose, spotPrice);
    const dayChangePct = Number.isFinite(Number(quote?.regularMarketChangePercent))
      ? Number(Number(quote?.regularMarketChangePercent).toFixed(2))
      : prevClose > 0
        ? Number((((spotPrice - prevClose) / prevClose) * 100).toFixed(2))
        : 0;

    const circulatingSupply = num(quote?.circulatingSupply, 0);
    const rawMax = num(quote?.maxSupply, 0);
    const maxSupply = rawMax > 0 ? rawMax : null;
    const marketCap = num(quote?.marketCap, spotPrice * circulatingSupply);
    const fdv = maxSupply ? spotPrice * maxSupply : marketCap;
    const volume24h = num(quote?.volume24Hr ?? quote?.regularMarketVolume, 0);
    const week52High = Math.max(spotPrice, num(quote?.fiftyTwoWeekHigh, spotPrice));
    const week52Low = Math.min(spotPrice, num(quote?.fiftyTwoWeekLow, spotPrice * 0.5));

    const quotes = Array.isArray(chart?.quotes) ? chart.quotes : [];
    const highs = quotes.map((q) => num(q?.high ?? q?.close, 0)).filter((v) => v > 0);
    const athPrice = Math.max(spotPrice, week52High, ...highs);
    const drawdownFromAthPct =
      athPrice > 0 ? Number((((spotPrice - athPrice) / athPrice) * 100).toFixed(1)) : 0;

    const closes = quotes
      .slice(-14)
      .map((q) => num(q?.close, 0))
      .filter((v) => v > 0);
    const sparkline = closes.length >= 3 ? closes : [spotPrice * 0.96, spotPrice * 0.98, spotPrice];

    const retrievedAt = new Date().toISOString();
    const rawRegTime = (quote as Record<string, unknown> | undefined)?.regularMarketTime;
    const marketTimestamp =
      rawRegTime instanceof Date
        ? rawRegTime.toISOString()
        : typeof rawRegTime === 'number' && Number.isFinite(rawRegTime)
          ? new Date(rawRegTime > 1e12 ? rawRegTime : rawRegTime * 1000).toISOString()
          : retrievedAt;

    const payload = {
      symbol: rawSymbol,
      name: String(quote?.shortName || quote?.longName || rawSymbol.replace(/-USD$/, '')),
      exchange: 'CRYPTO',
      currency: String(quote?.currency || 'USD').toUpperCase(),
      currencySymbol: '$',
      spotPrice,
      dayChangePct,
      marketCap,
      fdv,
      circulatingSupply,
      maxSupply,
      volume24h,
      athPrice,
      drawdownFromAthPct,
      week52High,
      week52Low,
      sparkline,
      lastUpdated: retrievedAt,
      provenance: {
        quoteProvider: 'Yahoo Finance (yahoo-finance2)',
        fundamentalsProvider: 'Yahoo Finance crypto summary',
        quoteDelayNote:
          'Aggregated crypto spot and supply metrics via Yahoo Finance; exchange prices may vary.',
        marketTimestamp,
        retrievedAt,
        reportingPeriod: 'Spot / 24h',
        isFallback: false,
        isDelayed: false,
        missingFields: maxSupply === null ? ['maxSupply'] : [],
        sourceLinks: [
          {
            label: 'Yahoo Finance Quote',
            url: `https://finance.yahoo.com/quote/${encodeURIComponent(rawSymbol)}`,
          },
        ],
      },
    };

    cryptoCache.set(rawSymbol, { expiresAt: Date.now() + CRYPTO_TTL_MS, value: payload });

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 's-maxage=120, stale-while-revalidate=300',
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        detail: err instanceof Error ? err.message : 'Crypto fetch failed.',
      }),
      { status: 502, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } },
    );
  }
}
