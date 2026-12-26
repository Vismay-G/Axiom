import YahooFinance from 'yahoo-finance2';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const cache = new Map<string, CacheEntry<Record<string, unknown>>>();
const inflight = new Map<string, Promise<Record<string, unknown>>>();

const TTL_EQUITY_MS = 15 * 60 * 1000;
const TTL_ECON_MS = 30 * 60 * 1000;

function dedupe<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>;
  const promise = fn().finally(() => inflight.delete(key));
  inflight.set(key, promise as Promise<Record<string, unknown>>);
  return promise;
}

function asNum(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  return null;
}

function asDateIso(v: unknown, tz = 'UTC'): string | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  if (!Number.isFinite(d.getTime())) return null;
  try {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function inferMarketMeta(symbol: string): {
  market: 'india' | 'us' | 'global' | 'crypto';
  timezone: string;
  exchange: string;
} {
  const upper = symbol.toUpperCase();
  if (upper.endsWith('.NS')) return { market: 'india', timezone: 'Asia/Kolkata', exchange: 'NSE' };
  if (upper.endsWith('.BO')) return { market: 'india', timezone: 'Asia/Kolkata', exchange: 'BSE' };
  if (upper.includes('-USD') || upper.includes('-INR')) {
    return { market: 'crypto', timezone: 'UTC', exchange: 'CRYPTO' };
  }
  if (/\.(L|TO|AX|HK|T|PA|DE|SW|SI)$/.test(upper)) {
    return { market: 'global', timezone: 'UTC', exchange: 'GLOBAL' };
  }
  return { market: 'us', timezone: 'America/New_York', exchange: 'US' };
}

function stripTags(html: string): string {
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssItems(xml: string, source: string, market: 'india' | 'us' | 'global', defaultTz: string) {
  const items: Array<Record<string, unknown>> = [];
  const itemRegex = /<item\b[\s\S]*?<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xml)) !== null && items.length < 18) {
    const block = match[0];
    const titleMatch = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);
    const pubMatch = block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i);
    const descMatch = block.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i);
    const title = titleMatch ? stripTags(titleMatch[1]) : '';
    const link = linkMatch ? stripTags(linkMatch[1]) : '';
    const pubRaw = pubMatch ? stripTags(pubMatch[1]) : '';
    const desc = descMatch ? stripTags(descMatch[1]).slice(0, 260) : '';
    if (!title || !pubRaw) continue;
    const dt = new Date(pubRaw);
    if (!Number.isFinite(dt.getTime())) continue;
    const lower = `${title} ${desc}`.toLowerCase();
    const isRelevant =
      /rbi|repo|monetary policy|mpc|fed|fomc|federal reserve|ecb|boe|boj|cpi|wpi|ppi|pce|inflation|gdp|payroll|unemployment|interest rate|budget|pmi|trade balance|forex reserves|jobless|retail sales/.test(
        lower,
      );
    if (!isRelevant) continue;
    let importance: 'high' | 'medium' | 'low' = 'medium';
    if (/rbi|repo|fomc|fed\b|federal reserve|cpi|gdp|payroll|union budget|ecb|boe|boj/.test(lower)) {
      importance = 'high';
    } else if (/pmi|trade balance|forex|jobless|retail/.test(lower)) {
      importance = 'medium';
    }
    const isoDate = asDateIso(dt, defaultTz) || dt.toISOString().slice(0, 10);
    // Deterministic short hash so similar headlines on the same date never collide on eventId
    const hashSeed = `${link}|${title}`;
    let h = 0;
    for (let i = 0; i < hashSeed.length; i++) {
      h = (h * 31 + hashSeed.charCodeAt(i)) >>> 0;
    }
    const shortHash = h.toString(36).slice(0, 6);
    items.push({
      id: `econ-rss-${market}-${isoDate}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${shortHash}`,
      providerEventId: link || `${source}-${isoDate}-${title.slice(0, 24)}`,
      title,
      country: market === 'india' ? 'India' : market === 'us' ? 'United States' : 'Global',
      market,
      eventDate: isoDate,
      eventTimestamp: dt.toISOString(),
      timezone: defaultTz,
      importance,
      category: 'economic',
      status: dt.getTime() <= Date.now() ? 'completed' : 'scheduled',
      description: desc || title,
      source,
      sourceUrl: link || undefined,
      retrievedAt: new Date().toISOString(),
      confidence: 'medium',
      isReleaseFeed: true,
    });
  }
  return items;
}

async function fetchEconomicFeed(): Promise<Record<string, unknown>> {
  const retrievedAt = new Date().toISOString();
  const sources = [
    {
      name: 'Federal Reserve Press Releases',
      url: 'https://www.federalreserve.gov/feeds/press_monetary.xml',
      market: 'us' as const,
      tz: 'America/New_York',
    },
    {
      name: 'RBI Press Releases',
      url: 'https://www.rbi.org.in/pressreleases_rss.xml',
      market: 'india' as const,
      tz: 'Asia/Kolkata',
    },
    {
      name: 'ECB Press Releases',
      url: 'https://www.ecb.europa.eu/rss/press.html',
      market: 'global' as const,
      tz: 'Europe/Berlin',
    },
    {
      name: 'Google News Macro Feed (India)',
      url: 'https://news.google.com/rss/search?q=RBI+monetary+policy+OR+India+CPI+OR+India+GDP+when:30d&hl=en-IN&gl=IN&ceid=IN:en',
      market: 'india' as const,
      tz: 'Asia/Kolkata',
    },
    {
      name: 'Google News Macro Feed (US)',
      url: 'https://news.google.com/rss/search?q=FOMC+OR+US+CPI+OR+Nonfarm+Payrolls+OR+Federal+Reserve+when:30d&hl=en-US&gl=US&ceid=US:en',
      market: 'us' as const,
      tz: 'America/New_York',
    },
  ];

  const settled = await Promise.allSettled(
    sources.map(async (src) => {
      const res = await fetch(src.url, {
        headers: { 'User-Agent': 'AXIOM-Terminal/3.9' },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) throw new Error(`${src.name} HTTP ${res.status}`);
      const xml = await res.text();
      return {
        source: src.name,
        items: parseRssItems(xml, src.name, src.market, src.tz),
      };
    }),
  );

  const items: Array<Record<string, unknown>> = [];
  const sourceStatus: Array<{ source: string; ok: boolean; count: number; error?: string }> = [];
  settled.forEach((res, idx) => {
    const name = sources[idx].name;
    if (res.status === 'fulfilled') {
      items.push(...res.value.items);
      sourceStatus.push({ source: name, ok: true, count: res.value.items.length });
    } else {
      sourceStatus.push({
        source: name,
        ok: false,
        count: 0,
        error: res.reason instanceof Error ? res.reason.message : 'Unavailable',
      });
    }
  });

  // Deduplicate by normalized title + date and by id
  const seen = new Set<string>();
  const seenIds = new Set<string>();
  const deduped = items.filter((item) => {
    const key = `${item.eventDate}:${String(item.title).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 64)}`;
    const idKey = String(item.id);
    if (seen.has(key) || seenIds.has(idKey)) return false;
    seen.add(key);
    seenIds.add(idKey);
    return true;
  });

  deduped.sort((a, b) => String(b.eventTimestamp).localeCompare(String(a.eventTimestamp)));

  return {
    items: deduped.slice(0, 60),
    sourceStatus,
    retrievedAt,
    note: 'Central bank RSS feeds and macro headlines provide verified release records without fabricating unreleased numeric forecasts or exact unconfirmed future dates.',
  };
}

async function fetchSymbolCalendarData(
  sym: string,
  fromDate: string,
  toDate: string,
): Promise<{ symbol: string; events: Array<Record<string, unknown>>; dividendMeta: Record<string, unknown> | null; error?: string }> {
  const retrievedAt = new Date().toISOString();
  const meta = inferMarketMeta(sym);
  const events: Array<Record<string, unknown>> = [];
  let dividendMeta: Record<string, unknown> | null = null;

  try {
    const period1 = new Date(`${fromDate}T00:00:00Z`);
    const period2 = new Date(`${toDate}T23:59:59Z`);
    const chartPeriod2 = period2.getTime() > Date.now() ? new Date() : period2;

    const [summaryRes, chartRes] = await Promise.allSettled([
      yf.quoteSummary(sym, {
        modules: [
          'price',
          'summaryDetail',
          'calendarEvents',
          'earnings',
          'earningsHistory',
          'defaultKeyStatistics',
          'assetProfile',
        ],
      }),
      meta.market !== 'crypto'
        ? yf.chart(sym, {
            period1: Number.isFinite(period1.getTime()) ? period1 : new Date(Date.now() - 3 * 366 * 86400000),
            period2: chartPeriod2,
            interval: '1d',
          })
        : Promise.resolve(null),
    ]);

    const summary = summaryRes.status === 'fulfilled' ? summaryRes.value : null;
    const chart = chartRes.status === 'fulfilled' ? chartRes.value : null;
    const rawCurrency =
      summary?.price?.currency || chart?.meta?.currency || (meta.market === 'india' ? 'INR' : 'USD');
    const isGBp = rawCurrency === 'GBp';
    const currency = isGBp ? 'GBP' : rawCurrency;
    const divScale = isGBp ? 0.01 : 1;
    const tz = chart?.meta?.exchangeTimezoneName || meta.timezone;
    const issuer = summary?.price?.longName || summary?.price?.shortName || sym;
    const sector = summary?.assetProfile?.sector || undefined;
    const rawSpot = asNum(summary?.price?.regularMarketPrice) ?? asNum(chart?.meta?.regularMarketPrice);
    const spotPrice = rawSpot !== null ? rawSpot * divScale : null;
    const sourceUrl = `https://finance.yahoo.com/quote/${encodeURIComponent(sym)}`;

    const splitsRaw = Object.values(chart?.events?.splits || {}).map((s) => ({
      date: asDateIso(s.date, tz) || '',
      numerator: asNum(s.numerator) || 1,
      denominator: asNum(s.denominator) || 1,
      factor: (asNum(s.numerator) || 1) / Math.max(1e-9, asNum(s.denominator) || 1),
      splitRatio: s.splitRatio || `${s.numerator}:${s.denominator}`,
    }));

    // 1. Historical stock splits from chart events
    for (const sp of splitsRaw) {
      if (!sp.date) continue;
      events.push({
        eventId: `split-${sym}-${sp.date}`,
        providerEventId: `yf-split-${sym}-${sp.date}`,
        category: sp.factor >= 1 ? 'stock_split' : 'reverse_split',
        instrumentId: sym,
        symbol: sym,
        exchange: summary?.price?.exchangeName || meta.exchange,
        issuer,
        sector,
        eventDate: sp.date,
        exDate: sp.date,
        effectiveDate: sp.date,
        currency,
        ratio: sp.splitRatio,
        status: sp.date <= retrievedAt.slice(0, 10) ? 'completed' : 'scheduled',
        title: `${issuer} — ${sp.factor >= 1 ? 'Stock Split' : 'Reverse Split'} (${sp.splitRatio})`,
        description: `Split ratio ${sp.splitRatio} (factor ${sp.factor.toFixed(4)}×).`,
        source: 'Yahoo Finance Corporate Actions',
        sourceUrl,
        retrievedAt,
        lastUpdatedAt: retrievedAt,
        confidence: 'high',
        market: meta.market,
        timezone: tz,
        metadata: { numerator: sp.numerator, denominator: sp.denominator, factor: sp.factor },
      });
    }

    // 2. Historical dividends from chart events (restore contemporaneous units using split factors)
    const rawDividends = Object.values(chart?.events?.dividends || {});
    const seenDivDates = new Set<string>();
    for (const d of rawDividends) {
      const exDate = asDateIso(d.date, tz);
      const adjAmt = asNum(d.amount);
      if (!exDate || adjAmt === null || adjAmt <= 0) continue;
      const restoreFactor = splitsRaw.reduce((acc, s) => (exDate < s.date ? acc * s.factor : acc), 1);
      const amtPerUnit = Number((adjAmt * restoreFactor * divScale).toFixed(4));
      seenDivDates.add(exDate);
      events.push({
        eventId: `div-${sym}-${exDate}`,
        providerEventId: `yf-div-${sym}-${exDate}`,
        category: 'dividend',
        instrumentId: sym,
        symbol: sym,
        exchange: summary?.price?.exchangeName || meta.exchange,
        issuer,
        sector,
        eventDate: exDate,
        exDate,
        currency,
        amountPerUnit: amtPerUnit,
        status: exDate <= retrievedAt.slice(0, 10) ? 'completed' : 'announced',
        title: `${issuer} — Cash Dividend (${currency} ${amtPerUnit.toFixed(2)})`,
        description: `Ex-dividend date ${exDate}. Payment date not supplied by Yahoo Finance chart feed; verify via issuer filing or broker statement.`,
        source: 'Yahoo Finance Dividend History',
        sourceUrl,
        retrievedAt,
        lastUpdatedAt: retrievedAt,
        confidence: 'high',
        market: meta.market,
        timezone: tz,
        metadata: {
          dividendType: 'cash',
          paymentDateAvailable: false,
          splitAdjusted: Number(adjAmt.toFixed(4)),
          restoreFactor,
        },
      });
    }

    // 3. Upcoming / announced ex-dividend & payment date from calendarEvents
    const cal = summary?.calendarEvents;
    const sumDetail = summary?.summaryDetail;
    const nextExDiv = asDateIso(cal?.exDividendDate || sumDetail?.exDividendDate, tz);
    const nextDivPay = asDateIso(cal?.dividendDate, tz);
    const trailingRate = asNum(sumDetail?.trailingAnnualDividendRate);
    const indicatedRate = asNum(sumDetail?.dividendRate);
    const trailingYield = asNum(sumDetail?.trailingAnnualDividendYield);
    const indicatedYield = asNum(sumDetail?.dividendYield);

    dividendMeta = {
      symbol: sym,
      issuer,
      currency,
      spotPrice,
      trailingAnnualDividendRate: trailingRate !== null ? trailingRate * divScale : null,
      indicatedDividendRate: indicatedRate !== null ? indicatedRate * divScale : null,
      trailingAnnualDividendYieldPct: trailingYield !== null ? Number((trailingYield * 100).toFixed(2)) : null,
      indicatedDividendYieldPct: indicatedYield !== null ? Number((indicatedYield * 100).toFixed(2)) : null,
      exDividendDate: nextExDiv,
      dividendPaymentDate: nextDivPay,
      payoutRatioPct: asNum(sumDetail?.payoutRatio) !== null ? Number((sumDetail!.payoutRatio! * 100).toFixed(1)) : null,
      marketCap: asNum(summary?.price?.marketCap),
      sector: sector || null,
    };

    if (nextExDiv && !seenDivDates.has(nextExDiv)) {
      events.push({
        eventId: `div-${sym}-${nextExDiv}`,
        providerEventId: `yf-cal-div-${sym}-${nextExDiv}`,
        category: 'dividend',
        instrumentId: sym,
        symbol: sym,
        exchange: summary?.price?.exchangeName || meta.exchange,
        issuer,
        sector,
        eventDate: nextExDiv,
        exDate: nextExDiv,
        paymentDate: nextDivPay || undefined,
        currency,
        status: nextExDiv > retrievedAt.slice(0, 10) ? 'scheduled' : 'announced',
        title: `${issuer} — Ex-Dividend Date`,
        description: nextDivPay
          ? `Scheduled ex-dividend ${nextExDiv}, listed payment date ${nextDivPay}. Confirm per-share amount from official announcement.`
          : `Listed ex-dividend date ${nextExDiv}. Payment date unavailable from provider.`,
        source: 'Yahoo Finance Calendar Events',
        sourceUrl,
        retrievedAt,
        lastUpdatedAt: retrievedAt,
        confidence: nextDivPay ? 'high' : 'medium',
        market: meta.market,
        timezone: tz,
        metadata: {
          dividendType: 'cash',
          paymentDateAvailable: Boolean(nextDivPay),
        },
      });
    } else if (nextExDiv && nextDivPay) {
      // Enrich matching dividend event with payment date
      const existing = events.find((e) => e.category === 'dividend' && e.exDate === nextExDiv);
      if (existing) {
        existing.paymentDate = nextDivPay;
        existing.metadata = { ...(existing.metadata as Record<string, unknown>), paymentDateAvailable: true };
      }
    }

    // 4. Upcoming / scheduled earnings date
    const earnDates = cal?.earnings?.earningsDate || [];
    if (earnDates.length > 0) {
      const d0 = asDateIso(earnDates[0], tz);
      const isConfirmed = earnDates.length === 1;
      if (d0) {
        const epsAvg = asNum(cal?.earnings?.earningsAverage);
        const revAvg = asNum(cal?.earnings?.revenueAverage);
        events.push({
          eventId: `earn-${sym}-${d0}`,
          providerEventId: `yf-cal-earn-${sym}-${d0}`,
          category: 'earnings',
          instrumentId: sym,
          symbol: sym,
          exchange: summary?.price?.exchangeName || meta.exchange,
          issuer,
          sector,
          eventDate: d0,
          currency,
          status: isConfirmed ? 'confirmed' : 'estimated',
          title: `${issuer} — Earnings Release`,
          description:
            epsAvg !== null
              ? `${isConfirmed ? 'Confirmed' : 'Estimated'} earnings window. Consensus EPS est.: ${currency} ${epsAvg.toFixed(2)}.`
              : `${isConfirmed ? 'Confirmed' : 'Estimated'} earnings announcement window (subject to exchange filing).`,
          source: 'Yahoo Finance Calendar Events',
          sourceUrl,
          retrievedAt,
          lastUpdatedAt: retrievedAt,
          confidence: isConfirmed ? 'high' : 'medium',
          market: meta.market,
          timezone: tz,
          metadata: {
            isConfirmed,
            earningsDateEnd: earnDates[1] ? asDateIso(earnDates[1], tz) : null,
            consensusEps: epsAvg,
            consensusEpsLow: asNum(cal?.earnings?.earningsLow),
            consensusEpsHigh: asNum(cal?.earnings?.earningsHigh),
            consensusRevenue: revAvg,
            marketCap: asNum(summary?.price?.marketCap),
            reportingSession: 'TBD',
          },
        });
      }
    }

    // 5. Historical quarterly earnings results (actuals & consensus EPS where genuinely reported)
    const earnHist = summary?.earningsHistory?.history || [];
    for (const h of earnHist) {
      const qDate = asDateIso(h.quarter, tz);
      const epsActual = asNum(h.epsActual);
      const epsEstimate = asNum(h.epsEstimate);
      if (!qDate || (epsActual === null && epsEstimate === null)) continue;
      const surprisePct =
        epsActual !== null && epsEstimate !== null && Math.abs(epsEstimate) > 1e-6
          ? Number((((epsActual - epsEstimate) / Math.abs(epsEstimate)) * 100).toFixed(2))
          : null;
      const surpriseDiff =
        epsActual !== null && epsEstimate !== null
          ? Number((epsActual - epsEstimate).toFixed(4))
          : null;
      events.push({
        eventId: `earn-hist-${sym}-${qDate}`,
        providerEventId: `yf-earnhist-${sym}-${qDate}`,
        category: 'earnings',
        instrumentId: sym,
        symbol: sym,
        exchange: summary?.price?.exchangeName || meta.exchange,
        issuer,
        sector,
        eventDate: qDate,
        effectiveDate: qDate,
        currency,
        status: epsActual !== null ? 'completed' : 'pending',
        title: `${issuer} — Quarterly Earnings (${qDate.slice(0, 7)})`,
        description:
          epsActual !== null
            ? `Reported EPS: ${currency} ${epsActual.toFixed(2)}${epsEstimate !== null ? ` vs est. ${epsEstimate.toFixed(2)}` : ''}.`
            : `Estimated EPS: ${epsEstimate?.toFixed(2) ?? 'N/A'}.`,
        source: 'Yahoo Finance Earnings History',
        sourceUrl,
        retrievedAt,
        lastUpdatedAt: retrievedAt,
        confidence: epsActual !== null ? 'high' : 'medium',
        market: meta.market,
        timezone: tz,
        metadata: {
          period: h.period || null,
          fiscalQuarterEnd: qDate,
          epsActual,
          consensusEps: epsEstimate,
          surpriseDiff,
          surprisePct,
          marketCap: asNum(summary?.price?.marketCap),
          isHistoricalResult: true,
        },
      });
    }

    // 6. Annual/quarterly revenue & earnings from earnings module (if available)
    const quarterlyFinancials = summary?.earnings?.financialsChart?.quarterly || [];
    for (const q of quarterlyFinancials) {
      const label = String(q.date || '');
      if (!label) continue;
      const existing = events.find(
        (e) =>
          e.category === 'earnings' &&
          (e.metadata as Record<string, unknown> | undefined)?.isHistoricalResult &&
          String(e.eventDate).startsWith(label.slice(-4)),
      );
      if (existing) {
        const md = existing.metadata as Record<string, unknown>;
        if (md.revenueActual == null && asNum(q.revenue) !== null) {
          md.revenueActual = asNum(q.revenue);
        }
        if (md.earningsActual == null && asNum(q.earnings) !== null) {
          md.earningsActual = asNum(q.earnings);
        }
      }
    }

    return { symbol: sym, events, dividendMeta };
  } catch (err) {
    return {
      symbol: sym,
      events: [],
      dividendMeta: null,
      error: err instanceof Error ? err.message : 'Provider unavailable',
    };
  }
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const mode = (url.searchParams.get('mode') || 'symbols').toLowerCase();
  const forceRefresh = url.searchParams.get('refresh') === '1';

  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control':
      mode === 'economic'
        ? 's-maxage=1800, stale-while-revalidate=3600'
        : 's-maxage=900, stale-while-revalidate=1800',
  };

  try {
    if (mode === 'economic') {
      const cacheKey = 'cal:economic';
      const cached = !forceRefresh ? cache.get(cacheKey) : undefined;
      if (cached && cached.expiresAt > Date.now()) {
        return new Response(JSON.stringify(cached.value), { status: 200, headers });
      }
      const value = await dedupe(cacheKey, fetchEconomicFeed);
      cache.set(cacheKey, { expiresAt: Date.now() + TTL_ECON_MS, value });
      return new Response(JSON.stringify(value), { status: 200, headers });
    }

    const rawSymbols = (url.searchParams.get('symbols') || '').trim();
    const defaultSymbols = [
      'TCS.NS',
      'INFY.NS',
      'HDFCBANK.NS',
      'ITC.NS',
      'RELIANCE.NS',
      'SBIN.NS',
      'MSFT',
      'AAPL',
    ];
    const symbols = Array.from(
      new Set(
        (rawSymbols ? rawSymbols.split(',') : defaultSymbols)
          .map((s) => s.trim().toUpperCase())
          .filter((s) => /^[A-Z0-9^&.-]{1,24}$/.test(s) && !s.startsWith('AMFI:')),
      ),
    ).slice(0, 20);

    const now = new Date();
    const defaultFrom = new Date(now.getTime() - 730 * 86400000).toISOString().slice(0, 10);
    const defaultTo = new Date(now.getTime() + 180 * 86400000).toISOString().slice(0, 10);
    const fromParam = url.searchParams.get('from') || defaultFrom;
    const toParam = url.searchParams.get('to') || defaultTo;
    const fromDate = /^\d{4}-\d{2}-\d{2}$/.test(fromParam) ? fromParam : defaultFrom;
    const toDate = /^\d{4}-\d{2}-\d{2}$/.test(toParam) ? toParam : defaultTo;

    const cacheKey = `cal:sym:${symbols.slice().sort().join(',')}:${fromDate}:${toDate}`;
    const cached = !forceRefresh ? cache.get(cacheKey) : undefined;
    if (cached && cached.expiresAt > Date.now()) {
      return new Response(JSON.stringify(cached.value), { status: 200, headers });
    }

    const value = await dedupe(cacheKey, async () => {
      const settled = await Promise.all(
        symbols.map((sym) => fetchSymbolCalendarData(sym, fromDate, toDate)),
      );
      const events = settled.flatMap((r) => r.events);
      const dividendMeta = settled
        .map((r) => r.dividendMeta)
        .filter((m): m is Record<string, unknown> => m !== null);
      const errors = settled
        .filter((r) => r.error)
        .map((r) => ({ symbol: r.symbol, error: r.error }));

      return {
        events,
        dividendMeta,
        errors,
        symbolsRequested: symbols,
        fromDate,
        toDate,
        retrievedAt: new Date().toISOString(),
        source: 'Yahoo Finance (quoteSummary & chart events)',
        coverageNote:
          'Ex-dividend dates, historical dividends, splits, and scheduled/reported earnings come from Yahoo Finance. Payment dates, record dates, bonus/rights/buyback terms, and crypto token unlocks require official issuer filings or manual entry when unavailable.',
      };
    });

    cache.set(cacheKey, { expiresAt: Date.now() + TTL_EQUITY_MS, value });
    return new Response(JSON.stringify(value), { status: 200, headers });
  } catch (err) {
    return new Response(
      JSON.stringify({
        detail: err instanceof Error ? err.message : 'Calendar event provider unavailable',
      }),
      { status: 502, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } },
    );
  }
}
