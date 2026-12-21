import YahooFinance from 'yahoo-finance2';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
const TICKER_REGEX = /^[A-Z0-9.\-]{1,18}$/;
const PEERS_TTL_MS = 20 * 60 * 1000;

interface CacheEntry {
  expiresAt: number;
  payload: Record<string, unknown>;
}

const peersCache = new Map<string, CacheEntry>();

function safeNumOrNull(val: unknown): number | null {
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (val && typeof val === 'object' && 'raw' in val) {
    const raw = (val as { raw?: unknown }).raw;
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
  }
  return null;
}

function canonicalRoot(sym: string): string {
  return sym.toUpperCase().replace(/\.(NS|BO|L|T|TO|V|HK|SS|SZ)$/i, '');
}

function canonicalCompanyName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(limited|ltd|incorporated|inc|corp|corporation|plc|co|adr|sa|ag|nv|holdings)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function isBankOrInsurer(sector: string, industry: string, name: string): boolean {
  const hay = `${sector} ${industry} ${name}`.toLowerCase();
  return (
    hay.includes('bank') ||
    hay.includes('financial services') ||
    hay.includes('credit') ||
    hay.includes('insurance') ||
    hay.includes('nbfc') ||
    hay.includes('capital market') ||
    hay.includes('mortgage') ||
    hay.includes('lending')
  );
}

const INDUSTRY_PEERS_MAP: Array<{
  match: RegExp;
  indian: string[];
  global: string[];
}> = [
  {
    match: /bank|credit|lending|mortgage|nbfc/i,
    indian: ['HDFCBANK.NS', 'ICICIBANK.NS', 'AXISBANK.NS', 'KOTAKBANK.NS', 'INDUSINDBK.NS', 'SBIN.NS', 'BAJFINANCE.NS'],
    global: ['JPM', 'BAC', 'WFC', 'C', 'GS', 'MS', 'USB'],
  },
  {
    match: /insurance/i,
    indian: ['SBILIFE.NS', 'HDFCLIFE.NS', 'ICICIGI.NS', 'ICICIPRULI.NS', 'LICI.NS'],
    global: ['BRK-B', 'CB', 'PGR', 'TRV', 'ALL', 'MET'],
  },
  {
    match: /it consulting|information technology|software services|computer services|it services/i,
    indian: ['TCS.NS', 'INFY.NS', 'HCLTECH.NS', 'WIPRO.NS', 'TECHM.NS', 'LTIM.NS', 'PERSISTENT.NS'],
    global: ['ACN', 'IBM', 'CTSH', 'EPAM', 'INFY', 'GIB'],
  },
  {
    match: /consumer electronics|hardware|smartphones|personal computer/i,
    indian: ['DIXON.NS', 'KAYNES.NS', 'AMBER.NS', 'PGEL.NS', 'VOLTAS.NS'],
    global: ['AAPL', 'MSFT', 'SONY', 'DELL', 'HPQ', 'LOGI', 'SSNGY'],
  },
  {
    match: /semiconductor|chip|foundry/i,
    indian: ['TATAELXSI.NS', 'DIXON.NS', 'KAYNES.NS', 'BHARATFORG.NS', 'BEL.NS'],
    global: ['NVDA', 'AMD', 'AVGO', 'TSM', 'QCOM', 'INTC', 'TXN'],
  },
  {
    match: /software|cloud|internet|interactive media/i,
    indian: ['TCS.NS', 'INFY.NS', 'NAUKRI.NS', 'ZOMATO.NS', 'KPITTECH.NS', 'OFSS.NS'],
    global: ['MSFT', 'GOOGL', 'AMZN', 'META', 'ORCL', 'CRM', 'ADBE'],
  },
  {
    match: /oil|gas|energy|refining|petrochemical|conglomerate/i,
    indian: ['RELIANCE.NS', 'ONGC.NS', 'IOC.NS', 'BPCL.NS', 'GAIL.NS', 'NTPC.NS', 'BHARTIARTL.NS'],
    global: ['XOM', 'CVX', 'SHEL', 'BP', 'TTE', 'COP'],
  },
  {
    match: /telecom|wireless|communications/i,
    indian: ['BHARTIARTL.NS', 'IDEA.NS', 'TATACOMM.NS', 'INDUSINDBK.NS', 'RELIANCE.NS'],
    global: ['TMUS', 'VZ', 'T', 'AMX', 'VOD'],
  },
  {
    match: /auto|vehicle|motor|mobility/i,
    indian: ['MARUTI.NS', 'M&M.NS', 'TATAMOTORS.NS', 'BAJAJ-AUTO.NS', 'EICHERMOT.NS', 'HEROMOTOCO.NS'],
    global: ['7203.T', '7267.T', '7201.T', 'GM', 'F', 'TSLA', 'STLA'],
  },
  {
    match: /pharma|biotech|healthcare|drug/i,
    indian: ['SUNPHARMA.NS', 'CIPLA.NS', 'DRREDDY.NS', 'DIVISLAB.NS', 'LUPIN.NS', 'APOLLOHOSP.NS'],
    global: ['LLY', 'JNJ', 'PFE', 'MRK', 'ABBV', 'NVO'],
  },
  {
    match: /consumer defensive|fmcg|packaged foods|household|retail|beverages/i,
    indian: ['HINDUNILVR.NS', 'ITC.NS', 'NESTLEIND.NS', 'BRITANNIA.NS', 'TATACONSUM.NS', 'TITAN.NS', 'DMART.NS'],
    global: ['PG', 'KO', 'PEP', 'WMT', 'COST', 'UL'],
  },
  {
    match: /steel|metal|mining|cement|materials/i,
    indian: ['TATASTEEL.NS', 'JSWSTEEL.NS', 'HINDALCO.NS', 'ULTRACEMCO.NS', 'GRASIM.NS', 'COALINDIA.NS'],
    global: ['BHP', 'RIO', 'VALE', 'NUE', 'FCX', 'LIN'],
  },
  {
    match: /infrastructure|engineering|industrial|defense|capital goods/i,
    indian: ['LT.NS', 'SIEMENS.NS', 'ABB.NS', 'BEL.NS', 'HAL.NS', 'BHEL.NS'],
    global: ['GE', 'HON', 'CAT', 'DE', 'ETN', 'SIEMENS.DE'],
  },
];

function discoverFallbackSymbols(
  symbol: string,
  sector: string,
  industry: string,
  name: string,
): string[] {
  const isIn = symbol.endsWith('.NS') || symbol.endsWith('.BO');
  const isJp = symbol.endsWith('.T');
  const hay = `${industry} ${sector} ${name}`;

  for (const bucket of INDUSTRY_PEERS_MAP) {
    if (bucket.match.test(hay)) {
      const list = isIn ? bucket.indian : bucket.global;
      if (isJp && bucket.global.some((s) => s.endsWith('.T'))) {
        return bucket.global;
      }
      return list;
    }
  }

  return isIn
    ? ['RELIANCE.NS', 'TCS.NS', 'HDFCBANK.NS', 'INFY.NS', 'LT.NS', 'ICICIBANK.NS']
    : ['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'META', 'NVDA'];
}

function currencySymbolFor(cur: string, symbol: string): string {
  const c = cur.toUpperCase();
  const s = symbol.toUpperCase();
  if (c === 'INR' || s.endsWith('.NS') || s.endsWith('.BO')) return '₹';
  if (c === 'GBP' || cur === 'GBp') return '£';
  if (c === 'EUR') return '€';
  if (c === 'JPY' || s.endsWith('.T')) return '¥';
  if (c === 'CAD') return 'C$';
  return '$';
}

function scaleMarketCap(rawCap: number | null, cur: string, sym: string): number | null {
  if (rawCap === null || rawCap <= 0) return null;
  const c = cur.toUpperCase();
  const unitDiv = c === 'INR' || sym.endsWith('.NS') || sym.endsWith('.BO') ? 1e7 : 1e6;
  return Number((rawCap / unitDiv).toFixed(2));
}

async function hydratePeerSymbol(
  peerSymbol: string,
  targetIsBank: boolean,
  strictIndustryFilter: boolean,
): Promise<Record<string, unknown> | null> {
  try {
    const [quote, summary] = await Promise.all([
      yf.quote(peerSymbol),
      yf.quoteSummary(peerSymbol, {
        modules: ['summaryDetail', 'defaultKeyStatistics', 'financialData', 'assetProfile'],
      }),
    ]);

    const name = String(quote?.shortName || quote?.longName || peerSymbol).trim();
    const assetProfile = summary?.assetProfile as Record<string, unknown> | undefined;
    const summaryDetail = summary?.summaryDetail as Record<string, unknown> | undefined;
    const keyStats = summary?.defaultKeyStatistics as Record<string, unknown> | undefined;
    const finData = summary?.financialData as Record<string, unknown> | undefined;

    const sector = String(assetProfile?.sector || '');
    const industry = String(assetProfile?.industry || '');
    const peerIsBank = isBankOrInsurer(sector, industry, name);

    if (strictIndustryFilter && targetIsBank !== peerIsBank) {
      return null;
    }

    const currency = String(
      quote?.currency ||
        (peerSymbol.endsWith('.NS') || peerSymbol.endsWith('.BO') ? 'INR' : 'USD'),
    ).toUpperCase();

    const rawCap = safeNumOrNull(quote?.marketCap ?? summaryDetail?.marketCap);
    const marketCap = scaleMarketCap(rawCap, currency, peerSymbol);

    const trailingPe = safeNumOrNull(quote?.trailingPE ?? summaryDetail?.trailingPE);
    const forwardPe = safeNumOrNull(quote?.forwardPE ?? summaryDetail?.forwardPE);
    const rawPb = safeNumOrNull(quote?.priceToBook ?? keyStats?.priceToBook);

    const rawEvEbitda = peerIsBank ? null : safeNumOrNull(keyStats?.enterpriseToEbitda);
    const rawEvRev = peerIsBank ? null : safeNumOrNull(keyStats?.enterpriseToRevenue);

    const rawRoe = safeNumOrNull(finData?.returnOnEquity);
    const rawRoa = safeNumOrNull(finData?.returnOnAssets);
    const rawOpMargin = safeNumOrNull(finData?.operatingMargins);
    const rawRevGrowth = safeNumOrNull(finData?.revenueGrowth);

    return {
      ticker: peerSymbol,
      name,
      exchange: String(quote?.exchange || ''),
      currency: currencySymbolFor(currency, peerSymbol),
      marketCapCurrency: currency,
      marketCap,
      pe: trailingPe !== null && trailingPe > 0 && trailingPe < 500 ? Number(trailingPe.toFixed(1)) : null,
      forwardPe:
        forwardPe !== null && forwardPe > 0 && forwardPe < 500
          ? Number(forwardPe.toFixed(1))
          : null,
      evEbitda:
        rawEvEbitda !== null && rawEvEbitda > 0 && rawEvEbitda < 300
          ? Number(rawEvEbitda.toFixed(1))
          : null,
      evSales:
        rawEvRev !== null && rawEvRev > 0 && rawEvRev < 200
          ? Number(rawEvRev.toFixed(1))
          : null,
      pb: rawPb !== null && rawPb > 0 && rawPb < 200 ? Number(rawPb.toFixed(2)) : null,
      roe: rawRoe !== null ? Number((rawRoe * 100).toFixed(1)) : null,
      roa: rawRoa !== null ? Number((rawRoa * 100).toFixed(2)) : null,
      operatingMargin: rawOpMargin !== null ? Number((rawOpMargin * 100).toFixed(1)) : null,
      revenueGrowth: rawRevGrowth !== null ? Number((rawRevGrowth * 100).toFixed(1)) : null,
      periodLabel: 'TTM',
      freshness: 'delayed',
    };
  } catch {
    return null;
  }
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const symbol = (url.searchParams.get('symbol') || '').trim().toUpperCase();
  const customRaw = (url.searchParams.get('custom') || '').trim();
  const forceRefresh = url.searchParams.get('refresh') === '1';

  if (!symbol || !TICKER_REGEX.test(symbol)) {
    return new Response(JSON.stringify({ detail: 'Invalid symbol.' }), {
      status: 422,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const customList = customRaw
    ? customRaw
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => TICKER_REGEX.test(s) && s !== symbol)
    : null;

  const cacheKey = `${symbol}::${customList ? customList.join(',') : 'auto'}`;
  const cached = !forceRefresh ? peersCache.get(cacheKey) : undefined;
  if (cached && cached.expiresAt > Date.now()) {
    return new Response(
      JSON.stringify({
        ...cached.payload,
        freshness: 'cached',
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 's-maxage=900, stale-while-revalidate=1800',
        },
      },
    );
  }

  try {
    let targetName = symbol;
    let sector = '';
    let industry = '';
    let targetSummary: Record<string, unknown> | undefined;

    try {
      const [q, sum] = await Promise.all([
        yf.quote(symbol),
        yf.quoteSummary(symbol, { modules: ['assetProfile'] }),
      ]);
      targetName = String(q?.shortName || q?.longName || symbol);
      const prof = sum?.assetProfile as Record<string, unknown> | undefined;
      targetSummary = prof;
      sector = String(prof?.sector || '');
      industry = String(prof?.industry || '');
    } catch {
      // Proceed cleanly with symbol heuristics
    }

    const targetIsBank = isBankOrInsurer(sector, industry, targetName);
    const targetRoot = canonicalRoot(symbol);
    const targetCanonName = canonicalCompanyName(targetName);

    let candidateSymbols: string[] = [];
    if (customList && customList.length > 0) {
      candidateSymbols = customList.slice(0, 10);
    } else {
      const yahooRecommended: string[] = [];
      try {
        const rec = await yf.recommendationsBySymbol(symbol);
        const recs = Array.isArray(rec?.recommendedSymbols)
          ? rec.recommendedSymbols
          : [];
        for (const item of recs) {
          const sym = String(item?.symbol || '').trim().toUpperCase();
          if (sym && TICKER_REGEX.test(sym)) yahooRecommended.push(sym);
        }
      } catch {
        // Recommendation endpoint unavailable for some non-US tickers
      }

      const fallbackIndustry = discoverFallbackSymbols(symbol, sector, industry, targetName);
      // Put domestic/industry matches alongside Yahoo recommendations (avoiding stale cross-continent noise)
      const isIn = symbol.endsWith('.NS') || symbol.endsWith('.BO');
      const filteredYahoo = yahooRecommended.filter((s) =>
        isIn ? s.endsWith('.NS') || s.endsWith('.BO') : !s.endsWith('.NS') && !s.endsWith('.BO'),
      );
      candidateSymbols = Array.from(new Set([...fallbackIndustry, ...filteredYahoo]));
    }

    const dedupedCandidates: string[] = [];
    const seenRoots = new Set<string>([targetRoot]);
    for (const cand of candidateSymbols) {
      const root = canonicalRoot(cand);
      if (cand === symbol || seenRoots.has(root)) continue;
      seenRoots.add(root);
      dedupedCandidates.push(cand);
      if (dedupedCandidates.length >= 8) break;
    }

    const hydrated = await Promise.all(
      dedupedCandidates.map((cand) =>
        hydratePeerSymbol(cand, targetIsBank, !customList),
      ),
    );

    const seenNames = new Set<string>(targetCanonName ? [targetCanonName] : []);
    const peers: Record<string, unknown>[] = [];
    for (const item of hydrated) {
      if (!item) continue;
      const cname = canonicalCompanyName(String(item.name || ''));
      if (cname && seenNames.has(cname)) continue;
      if (cname) seenNames.add(cname);
      peers.push(item);
      if (peers.length >= 7) break;
    }

    const payload = {
      symbol,
      industry: industry || sector || (targetSummary ? 'Equities' : 'Public Equities'),
      isBank: targetIsBank,
      peers,
      source: 'Yahoo Finance (yahoo-finance2)',
      freshness: peers.length > 0 ? 'delayed' : 'unavailable',
      retrievedAt: new Date().toISOString(),
      note:
        peers.length === 0
          ? 'Comparable companies are currently unavailable from live provider feeds.'
          : undefined,
    };

    peersCache.set(cacheKey, {
      expiresAt: Date.now() + PEERS_TTL_MS,
      payload,
    });

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 's-maxage=900, stale-while-revalidate=1800',
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        symbol,
        industry: 'Equities',
        isBank: false,
        peers: [],
        source: 'Yahoo Finance (yahoo-finance2)',
        freshness: 'unavailable',
        retrievedAt: new Date().toISOString(),
        note: err instanceof Error ? err.message : 'Unable to fetch comparable peers.',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }
}
