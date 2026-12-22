import YahooFinance from 'yahoo-finance2';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
const CACHE_TTL_MS = 15 * 60 * 1000;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const searchCache = new Map<string, CacheEntry<unknown[]>>();
const detailCache = new Map<string, CacheEntry<Record<string, unknown>>>();

function parseAmfiDate(ddmmyyyy: string): string {
  const parts = ddmmyyyy.split('-');
  if (parts.length !== 3) return ddmmyyyy;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

function computeCagr(
  sortedAsc: Array<{ ms: number; nav: number }>,
  yearsAgo: number,
): number | null {
  if (sortedAsc.length < 2) return null;
  const latest = sortedAsc[sortedAsc.length - 1];
  const targetMs = latest.ms - yearsAgo * 365.25 * 86_400_000;
  if (sortedAsc[0].ms > targetMs + 60 * 86_400_000) return null;

  let best = sortedAsc[0];
  let bestDiff = Math.abs(sortedAsc[0].ms - targetMs);
  for (const pt of sortedAsc) {
    const diff = Math.abs(pt.ms - targetMs);
    if (diff < bestDiff) {
      best = pt;
      bestDiff = diff;
    }
  }
  const actualYears = (latest.ms - best.ms) / (365.25 * 86_400_000);
  if (actualYears < yearsAgo * 0.7 || best.nav <= 0 || latest.nav <= 0) return null;
  const cagr = (Math.pow(latest.nav / best.nav, 1 / actualYears) - 1) * 100;
  return Number.isFinite(cagr) ? Number(cagr.toFixed(1)) : null;
}

function downsample<T>(arr: T[], maxLen: number): T[] {
  if (arr.length <= maxLen) return arr;
  const out: T[] = [];
  const step = (arr.length - 1) / (maxLen - 1);
  for (let i = 0; i < maxLen; i++) {
    out.push(arr[Math.round(i * step)]);
  }
  return out;
}

function detectAmfiPlan(schemeName: string): 'Direct' | 'Regular' {
  return /\bdirect\b/i.test(schemeName) ? 'Direct' : 'Regular';
}

async function searchMutualFunds(query: string): Promise<unknown[]> {
  const key = query.toLowerCase();
  const cached = searchCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const [amfiRes, yfRes] = await Promise.all([
    fetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(query)}`, {
      signal: AbortSignal.timeout(5000),
    })
      .then((r) => (r.ok ? (r.json() as Promise<Array<{ schemeCode: number; schemeName: string }>>) : []))
      .catch(() => []),
    yf
      .search(query, { quotesCount: 10, newsCount: 0 })
      .then((r) => (Array.isArray(r?.quotes) ? r.quotes : []))
      .catch(() => []),
  ]);

  const amfiItems = (Array.isArray(amfiRes) ? amfiRes : [])
    .filter((x) => x && x.schemeCode && x.schemeName)
    .slice(0, 8)
    .map((x) => ({
      id: `AMFI:${x.schemeCode}`,
      source: 'amfi',
      schemeCode: String(x.schemeCode),
      symbol: `AMFI:${x.schemeCode}`,
      name: x.schemeName,
      sublabel: `AMFI India · ${detectAmfiPlan(x.schemeName)} Plan`,
      plan: detectAmfiPlan(x.schemeName),
    }));

  const yahooItems = (yfRes as Array<Record<string, unknown>>)
    .filter((q) => {
      const sym = String(q?.symbol || '').toUpperCase();
      const qt = String(q?.quoteType || '').toUpperCase();
      return (
        Boolean(sym) &&
        (qt === 'ETF' ||
          qt === 'MUTUALFUND' ||
          sym.includes('BEES.NS') ||
          sym.includes('ETF'))
      );
    })
    .slice(0, 6)
    .map((q) => {
      const sym = String(q.symbol).toUpperCase();
      const qt = String(q.quoteType || 'ETF').toUpperCase();
      const exch = sym.endsWith('.NS') ? 'NSE' : String(q.exchange || 'GLOBAL').toUpperCase();
      const plan = qt === 'MUTUALFUND' ? 'Global Fund' : 'ETF';
      return {
        id: sym,
        source: 'yahoo',
        symbol: sym,
        name: String(q.shortname || q.longname || sym),
        sublabel: `${exch} · ${plan}`,
        plan,
      };
    });

  const merged = [...amfiItems, ...yahooItems];
  if (merged.length > 0) {
    searchCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value: merged });
  }
  return merged;
}

async function fetchAmfiDetail(code: string, daily = false): Promise<Record<string, unknown> | null> {
  const key = `AMFI:${code}${daily ? ':daily' : ''}`;
  const cached = detailCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const res = await fetch(`https://api.mfapi.in/mf/${encodeURIComponent(code)}`, {
    signal: AbortSignal.timeout(6500),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as {
    meta?: {
      fund_house?: string;
      scheme_type?: string;
      scheme_category?: string;
      scheme_code?: number;
      scheme_name?: string;
    };
    data?: Array<{ date: string; nav: string }>;
  };

  const rows = Array.isArray(json?.data) ? json.data : [];
  if (rows.length === 0 || !json?.meta?.scheme_name) return null;

  // MFapi returns newest-first; sort ascending for CAGR & charting
  const asc = rows
    .map((r) => {
      const iso = parseAmfiDate(r.date);
      const nav = Number(r.nav);
      const ms = Date.parse(iso);
      return { date: iso, nav, ms };
    })
    .filter((r) => Number.isFinite(r.nav) && r.nav > 0 && Number.isFinite(r.ms))
    .sort((a, b) => a.ms - b.ms);

  if (asc.length === 0) return null;
  const latest = asc[asc.length - 1];
  const prev = asc.length >= 2 ? asc[asc.length - 2] : latest;
  const dayChangePct =
    prev.nav > 0 ? Number((((latest.nav - prev.nav) / prev.nav) * 100).toFixed(2)) : 0;

  const fiveYearsAgoMs = latest.ms - 5 * 365.25 * 86_400_000;
  const recent5Y = asc.filter((p) => p.ms >= fiveYearsAgoMs);
  const history = (daily ? recent5Y : downsample(recent5Y.length > 10 ? recent5Y : asc, 90)).map((p) => ({
    date: p.date,
    nav: Number(p.nav.toFixed(4)),
  }));

  const schemeName = json.meta.scheme_name;
  const retrievedAt = new Date().toISOString();
  const profile = {
    id: `AMFI:${code}`,
    source: 'amfi',
    schemeCode: String(json.meta.scheme_code || code),
    symbol: `AMFI:${code}`,
    name: schemeName,
    amc: json.meta.fund_house || 'AMFI Mutual Fund',
    category: json.meta.scheme_category || json.meta.scheme_type || 'Mutual Fund',
    plan: detectAmfiPlan(schemeName),
    currency: 'INR',
    currencySymbol: '₹',
    latestNav: Number(latest.nav.toFixed(2)),
    navDate: latest.date,
    dayChangePct,
    cagr1Y: computeCagr(asc, 1),
    cagr3Y: computeCagr(asc, 3),
    cagr5Y: computeCagr(asc, 5),
    history,
    provenance: {
      quoteProvider: 'AMFI NAV feed via MFapi.in',
      fundamentalsProvider: 'MFapi.in scheme metadata',
      quoteDelayNote: 'Mutual fund NAVs update once daily after market close (EOD).',
      marketTimestamp: latest.date,
      retrievedAt,
      reportingPeriod: latest.date,
      isFallback: false,
      isDelayed: true,
      missingFields: [
        'expenseRatio',
        'fundManager',
        'benchmarkReturn',
        'portfolioHoldings',
        'riskRating',
      ],
      sourceLinks: [
        {
          label: 'MFapi Scheme Data',
          url: `https://api.mfapi.in/mf/${encodeURIComponent(code)}`,
        },
      ],
    },
  };

  detailCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value: profile });
  return profile;
}

async function fetchYahooFundDetail(symbol: string): Promise<Record<string, unknown> | null> {
  const upper = symbol.toUpperCase();
  const cached = detailCache.get(upper);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const fiveYearsAgo = new Date(Date.now() - 5.1 * 365.25 * 86_400_000);
  const [quote, summary, chart] = await Promise.all([
    yf.quote(upper),
    yf
      .quoteSummary(upper, { modules: ['fundProfile', 'summaryDetail'] })
      .catch(() => null),
    yf
      .chart(upper, { period1: fiveYearsAgo, interval: '1wk' })
      .catch(() => null),
  ]);

  const spot = Number(quote?.regularMarketPrice ?? quote?.regularMarketPreviousClose ?? 0);
  if (!Number.isFinite(spot) || spot <= 0) return null;

  const prevClose = Number(quote?.regularMarketPreviousClose ?? spot);
  const dayChangePct = Number.isFinite(Number(quote?.regularMarketChangePercent))
    ? Number(Number(quote?.regularMarketChangePercent).toFixed(2))
    : prevClose > 0
      ? Number((((spot - prevClose) / prevClose) * 100).toFixed(2))
      : 0;

  const quotes = (Array.isArray(chart?.quotes) ? chart.quotes : []) as Array<{
    date?: Date | string | number;
    close?: number | null;
  }>;
  const asc: Array<{ date: string; nav: number; ms: number }> = quotes
    .filter((q) => Boolean(q?.date) && Number(q?.close) > 0)
    .map((q) => {
      const d = new Date(q.date!);
      return { date: d.toISOString().slice(0, 10), nav: Number(q.close), ms: d.getTime() };
    })
    .sort((a, b) => a.ms - b.ms);

  if (asc.length === 0) {
    asc.push({ date: new Date().toISOString().slice(0, 10), nav: spot, ms: Date.now() });
  }

  const cur = String(
    quote?.currency || (upper.endsWith('.NS') || upper.endsWith('.BO') ? 'INR' : 'USD'),
  ).toUpperCase();
  const currencySymbol =
    cur === 'INR' ? '₹' : cur === 'GBP' ? '£' : cur === 'EUR' ? '€' : cur === 'JPY' ? '¥' : '$';
  const qt = String(quote?.quoteType || 'ETF').toUpperCase();
  const fp = (summary as { fundProfile?: { family?: string; categoryName?: string } } | null)
    ?.fundProfile;

  const retrievedAt = new Date().toISOString();
  const profile = {
    id: upper,
    source: 'yahoo',
    symbol: upper,
    name: String(quote?.longName || quote?.shortName || upper),
    amc: fp?.family || String(quote?.fullExchangeName || 'Global Fund'),
    category: fp?.categoryName || (qt === 'MUTUALFUND' ? 'Global Mutual Fund' : 'Exchange Traded Fund'),
    plan: qt === 'MUTUALFUND' ? 'Global Fund' : 'ETF',
    currency: cur,
    currencySymbol,
    latestNav: Number(spot.toFixed(2)),
    navDate: asc[asc.length - 1].date,
    dayChangePct,
    cagr1Y: computeCagr(asc, 1),
    cagr3Y: computeCagr(asc, 3),
    cagr5Y: computeCagr(asc, 5),
    history: downsample(asc, 90).map((p) => ({
      date: p.date,
      nav: Number(p.nav.toFixed(2)),
    })),
    provenance: {
      quoteProvider: 'Yahoo Finance (yahoo-finance2)',
      fundamentalsProvider: 'Yahoo Finance fundProfile',
      quoteDelayNote: 'ETF/Fund prices may be delayed per exchange rules.',
      marketTimestamp: asc[asc.length - 1].date,
      retrievedAt,
      reportingPeriod: asc[asc.length - 1].date,
      isFallback: false,
      isDelayed: true,
      missingFields: [
        'expenseRatio',
        'fundManager',
        'benchmarkReturn',
        'portfolioHoldings',
        'riskRating',
      ],
      sourceLinks: [
        {
          label: 'Yahoo Finance Quote',
          url: `https://finance.yahoo.com/quote/${encodeURIComponent(upper)}`,
        },
      ],
    },
  };

  detailCache.set(upper, { expiresAt: Date.now() + CACHE_TTL_MS, value: profile });
  return profile;
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const q = (url.searchParams.get('q') || '').trim();
  const code = (url.searchParams.get('code') || '').trim();
  const symbol = (url.searchParams.get('symbol') || '').trim();

  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 's-maxage=900, stale-while-revalidate=1800',
  };

  try {
    if (q) {
      const items = await searchMutualFunds(q.slice(0, 64));
      return new Response(JSON.stringify({ items }), { status: 200, headers });
    }

    if (code && /^\d{4,10}$/.test(code)) {
      const fund = await fetchAmfiDetail(code);
      if (!fund) {
        return new Response(JSON.stringify({ detail: `AMFI scheme ${code} not found.` }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(fund), { status: 200, headers });
    }

    if (symbol && /^[A-Za-z0-9.\-:]{1,20}$/.test(symbol)) {
      if (symbol.toUpperCase().startsWith('AMFI:')) {
        const extracted = symbol.slice(5);
        const fund = await fetchAmfiDetail(extracted, url.searchParams.get('interval') === '1d');
        if (fund) return new Response(JSON.stringify(fund), { status: 200, headers });
      }
      const fund = await fetchYahooFundDetail(symbol);
      if (!fund) {
        return new Response(JSON.stringify({ detail: `Fund '${symbol}' not found.` }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(fund), { status: 200, headers });
    }

    return new Response(JSON.stringify({ items: [] }), { status: 200, headers });
  } catch (err) {
    return new Response(
      JSON.stringify({
        detail: err instanceof Error ? err.message : 'Mutual fund lookup failed.',
      }),
      { status: 502, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } },
    );
  }
}
