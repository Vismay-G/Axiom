import YahooFinance from 'yahoo-finance2';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
const CACHE_TTL_MS = 15 * 60 * 1000;
const CATALOG_TTL_MS = 6 * 60 * 60 * 1000;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

export interface AmfiCatalogEntry {
  id: string;
  schemeCode: string;
  schemeName: string;
  displayName: string;
  amc: string;
  isinGrowth: string | null;
  isinReinvest: string | null;
  schemeFamilyKey: string;
  plan: 'Direct' | 'Regular' | 'ETF' | 'Global Fund';
  option: 'Growth' | 'IDCW Payout' | 'IDCW Reinvestment' | 'IDCW' | 'Unknown';
  broadCategory:
    | 'Equity'
    | 'Debt'
    | 'Hybrid'
    | 'Solution Oriented'
    | 'Index / ETF'
    | 'International / FoF'
    | 'Gold / Commodity'
    | 'Other';
  category: string;
  subcategory: string;
  rawCategory: string;
  structure:
    | 'Open-Ended'
    | 'Close-Ended'
    | 'Interval'
    | 'Index Fund'
    | 'ETF'
    | 'Fund of Funds'
    | 'Unknown';
  latestNav: number | null;
  navDate: string | null;
  currency: 'INR';
  currencySymbol: '₹';
  source: 'amfi';
}

const searchCache = new Map<string, CacheEntry<unknown[]>>();
const detailCache = new Map<string, CacheEntry<Record<string, unknown>>>();
let catalogCache: CacheEntry<AmfiCatalogEntry[]> | null = null;
let catalogInflight: Promise<AmfiCatalogEntry[]> | null = null;

function parseAmfiDate(raw: string): string {
  const clean = (raw || '').trim();
  const ddmmyyyy = clean.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (ddmmyyyy) return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
  const ddmmmyyyy = clean.match(/^(\d{2})-([A-Za-z]{3})-(\d{4})$/);
  if (ddmmmyyyy) {
    const months: Record<string, string> = {
      jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
      jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
    };
    const mm = months[ddmmmyyyy[2].toLowerCase()];
    if (mm) return `${ddmmmyyyy[3]}-${mm}-${ddmmmyyyy[1]}`;
  }
  return clean;
}

function detectAmfiPlan(schemeName: string, rawPlan?: string): 'Direct' | 'Regular' | 'ETF' {
  const txt = `${rawPlan || ''} ${schemeName}`;
  if (/\bdirect\b/i.test(txt)) return 'Direct';
  if (/\bregular\b|\bretail\b/i.test(txt)) return 'Regular';
  if (/\betf\b|exchange traded fund/i.test(schemeName)) return 'ETF';
  return 'Regular';
}

function detectAmfiOption(
  schemeName: string,
  rawOption?: string,
): AmfiCatalogEntry['option'] {
  const txt = `${rawOption || ''} ${schemeName}`.toLowerCase();
  if (/reinvest/.test(txt) && /idcw|dividend/.test(txt)) return 'IDCW Reinvestment';
  if (/payout/.test(txt) && /idcw|dividend/.test(txt)) return 'IDCW Payout';
  if (/idcw|dividend/.test(txt)) return 'IDCW';
  if (/growth/.test(txt)) return 'Growth';
  return 'Unknown';
}

function stripPlanOption(schemeName: string): string {
  return schemeName
    .replace(/\s*[-–(]\s*(direct|regular)\s*(plan)?\s*[-–)]?.*$/i, '')
    .replace(/\s*[-–]\s*(growth|idcw|dividend)\s*(option|payout|reinvestment)?\s*$/i, '')
    .replace(/\s*\(\s*(growth|idcw|dividend|direct|regular)[^)]*\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildFamilyKey(amc: string, schemeName: string, subcategory: string): string {
  const cleanAmc = (amc || 'unknown')
    .toLowerCase()
    .replace(/\b(mutual fund|asset management|amc|india|limited|ltd|pvt)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
  const base = stripPlanOption(schemeName)
    .toLowerCase()
    .replace(/\b(formerly known as|erstwhile|plan|option)\b/g, '')
    .replace(/\s*[-–/&]+\s*/g, ' ')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, '-')
    .trim();
  const sub = (subcategory || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${cleanAmc || 'amc'}::${base || 'scheme'}${sub ? `::${sub}` : ''}`;
}

function detectStructure(
  sectionHeader: string,
  schemeName: string,
): AmfiCatalogEntry['structure'] {
  const h = sectionHeader.toLowerCase();
  const n = schemeName.toLowerCase();
  if (/\betf\b|exchange traded fund/.test(h) || /\betf\b|exchange traded fund/.test(n)) return 'ETF';
  if (/fund of funds|\bfof\b/.test(h) || /fund of funds|\bfof\b/.test(n)) return 'Fund of Funds';
  if (/index fund/.test(h) || /\bindex fund\b/.test(n)) return 'Index Fund';
  if (/close[\s-]*ended/.test(h)) return 'Close-Ended';
  if (/interval/.test(h)) return 'Interval';
  if (/open[\s-]*ended/.test(h)) return 'Open-Ended';
  return 'Unknown';
}

function parseCategoryHeader(rawHeader: string): {
  rawCategory: string;
  broadCategory: AmfiCatalogEntry['broadCategory'];
  category: string;
  subcategory: string;
} {
  const openIdx = rawHeader.indexOf('(');
  const closeIdx = rawHeader.lastIndexOf(')');
  const rawCategory = (
    openIdx >= 0 && closeIdx > openIdx ? rawHeader.slice(openIdx + 1, closeIdx) : rawHeader
  ).trim();
  const parts = rawCategory.split(/\s*-\s*/).map((s) => s.trim()).filter(Boolean);
  const head = (parts[0] || rawCategory).replace(/\s*Scheme\s*$/i, '').trim();
  const sub = (parts.slice(1).join(' - ') || head).replace(/\s*Fund\s*$/i, '').trim();
  const lc = rawCategory.toLowerCase();

  let broadCategory: AmfiCatalogEntry['broadCategory'] = 'Other';
  if (/gold|silver|commodity/.test(lc)) broadCategory = 'Gold / Commodity';
  else if (/index|etf/.test(lc)) broadCategory = 'Index / ETF';
  else if (/overseas|international|fof|fund of funds/.test(lc))
    broadCategory = 'International / FoF';
  else if (/solution|children|retirement/.test(lc)) broadCategory = 'Solution Oriented';
  else if (/hybrid|arbitrage|multi asset|balanced advantage|equity savings/.test(lc))
    broadCategory = 'Hybrid';
  else if (
    /debt|liquid|overnight|gilt|money market|floater|bond|duration|credit risk|banking and psu/.test(
      lc,
    )
  )
    broadCategory = 'Debt';
  else if (
    /equity|elss|flexi|mid cap|small cap|large cap|multi cap|focused|value|contra|dividend yield|sectoral|thematic/.test(
      lc,
    )
  )
    broadCategory = 'Equity';

  return { rawCategory, broadCategory, category: head || rawCategory, subcategory: sub || head };
}

function parseNavAllText(text: string): AmfiCatalogEntry[] {
  const lines = text.split(/\r?\n/);
  let currentHeader = '';
  let currentAmc = '';
  const entries: AmfiCatalogEntry[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('Scheme Code;')) continue;

    if (!line.includes(';')) {
      if (/^(Open Ended|Close Ended|Interval)\s+Schemes?/i.test(line)) {
        currentHeader = line;
      } else if (line.length > 2 && !/^\d+$/.test(line)) {
        currentAmc = line;
      }
      continue;
    }

    const cols = line.split(';');
    // Handles both 8-column newer AMFI format (Code;ISIN1;ISIN2;Name;Plan;Option;NAV;Date)
    // and 6-column legacy format (Code;ISIN1;ISIN2;Name;NAV;Date).
    let schemeCode = '';
    let isin1 = '';
    let isin2 = '';
    let schemeName = '';
    let rawPlan = '';
    let rawOption = '';
    let navStr = '';
    let dateStr = '';

    if (cols.length >= 8) {
      [schemeCode, isin1, isin2, schemeName, rawPlan, rawOption, navStr, dateStr] = cols.map((c) =>
        c.trim(),
      );
    } else if (cols.length >= 6) {
      [schemeCode, isin1, isin2, schemeName, navStr, dateStr] = cols.map((c) => c.trim());
    } else {
      continue;
    }

    if (!/^\d{4,10}$/.test(schemeCode) || !schemeName) continue;
    const isinGrowth = isin1 && isin1 !== '-' ? isin1.toUpperCase() : null;
    const isinReinvest = isin2 && isin2 !== '-' ? isin2.toUpperCase() : null;
    const parsedNav = Number(navStr);
    const latestNav = Number.isFinite(parsedNav) && parsedNav > 0 ? Number(parsedNav.toFixed(4)) : null;
    const navDate = dateStr ? parseAmfiDate(dateStr) : null;
    const { rawCategory, broadCategory, category, subcategory } = parseCategoryHeader(currentHeader);
    const plan = detectAmfiPlan(schemeName, rawPlan);
    const option = detectAmfiOption(schemeName, rawOption);
    const structure = detectStructure(currentHeader, schemeName);
    const cleanName = stripPlanOption(schemeName) || schemeName;
    const fullName =
      cols.length >= 8 && rawPlan
        ? `${cleanName} - ${rawPlan}${rawOption ? ` - ${rawOption}` : ''}`
        : schemeName;

    entries.push({
      id: `AMFI:${schemeCode}`,
      schemeCode,
      schemeName: fullName,
      displayName: cleanName,
      amc: currentAmc || 'AMFI Mutual Fund',
      isinGrowth,
      isinReinvest,
      schemeFamilyKey: buildFamilyKey(currentAmc || '', cleanName, subcategory),
      plan,
      option,
      broadCategory,
      category,
      subcategory,
      rawCategory,
      structure,
      latestNav,
      navDate,
      currency: 'INR',
      currencySymbol: '₹',
      source: 'amfi',
    });
  }

  return entries;
}

async function getAmfiCatalog(): Promise<AmfiCatalogEntry[]> {
  if (catalogCache && catalogCache.expiresAt > Date.now()) {
    return catalogCache.value;
  }
  if (catalogInflight) return catalogInflight;

  catalogInflight = (async () => {
    try {
      const res = await fetch('https://www.amfiindia.com/spages/NAVAll.txt', {
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) throw new Error(`AMFI NAVAll returned ${res.status}`);
      const text = await res.text();
      const parsed = parseNavAllText(text);
      if (parsed.length > 0) {
        catalogCache = { expiresAt: Date.now() + CATALOG_TTL_MS, value: parsed };
      }
      return parsed;
    } finally {
      catalogInflight = null;
    }
  })();

  return catalogInflight;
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
  return Number.isFinite(cagr) ? Number(cagr.toFixed(2)) : null;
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

async function searchMutualFunds(query: string): Promise<unknown[]> {
  const key = query.toLowerCase();
  const cached = searchCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  // Prefer official AMFI catalog search (supports name, AMC, code, ISIN, category)
  let amfiItems: Array<Record<string, unknown>> = [];
  try {
    const catalog = await getAmfiCatalog();
    const q = key;
    const matches = catalog.filter(
      (c) =>
        c.schemeName.toLowerCase().includes(q) ||
        c.displayName.toLowerCase().includes(q) ||
        c.amc.toLowerCase().includes(q) ||
        c.schemeCode === q ||
        (c.isinGrowth && c.isinGrowth.toLowerCase() === q) ||
        (c.isinReinvest && c.isinReinvest.toLowerCase() === q) ||
        c.subcategory.toLowerCase().includes(q),
    );
    // Prioritize Direct + Growth matches near the top for research clarity
    matches.sort((a, b) => {
      const score = (x: AmfiCatalogEntry) =>
        (x.displayName.toLowerCase().startsWith(q) ? 4 : 0) +
        (x.plan === 'Direct' ? 2 : 0) +
        (x.option === 'Growth' ? 1 : 0);
      return score(b) - score(a);
    });
    amfiItems = matches.slice(0, 12).map((x) => ({
      id: x.id,
      source: 'amfi',
      schemeCode: x.schemeCode,
      symbol: x.id,
      name: x.schemeName,
      displayName: x.displayName,
      amc: x.amc,
      category: x.rawCategory || x.category,
      sublabel: `${x.amc} · ${x.plan} · ${x.option}`,
      plan: x.plan,
      option: x.option,
      isinGrowth: x.isinGrowth,
    }));
  } catch {
    // Fallback to MFapi search if AMFI NAVAll fails
    const amfiRes = await fetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(query)}`, {
      signal: AbortSignal.timeout(5000),
    })
      .then((r) =>
        r.ok ? (r.json() as Promise<Array<{ schemeCode: number; schemeName: string }>>) : [],
      )
      .catch(() => []);
    amfiItems = (Array.isArray(amfiRes) ? amfiRes : [])
      .filter((x) => x && x.schemeCode && x.schemeName)
      .slice(0, 10)
      .map((x) => {
        const plan = detectAmfiPlan(x.schemeName);
        return {
          id: `AMFI:${x.schemeCode}`,
          source: 'amfi',
          schemeCode: String(x.schemeCode),
          symbol: `AMFI:${x.schemeCode}`,
          name: x.schemeName,
          sublabel: `AMFI India · ${plan} Plan`,
          plan,
        };
      });
  }

  const yfRes = await yf
    .search(query, { quotesCount: 10, newsCount: 0 })
    .then((r) => (Array.isArray(r?.quotes) ? r.quotes : []))
    .catch(() => []);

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

async function fetchAmfiDetail(
  code: string,
  full = false,
): Promise<Record<string, unknown> | null> {
  const key = `AMFI:${code}${full ? ':full' : ''}`;
  const cached = detailCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const [mfRes, catalogMatch] = await Promise.all([
    fetch(`https://api.mfapi.in/mf/${encodeURIComponent(code)}`, {
      signal: AbortSignal.timeout(8500),
    }),
    getAmfiCatalog()
      .then((list) => {
        const entry = list.find((c) => c.schemeCode === code);
        if (!entry) return null;
        const variants = list.filter(
          (c) =>
            c.schemeFamilyKey === entry.schemeFamilyKey &&
            c.amc.toLowerCase() === entry.amc.toLowerCase(),
        );
        return { entry, variants };
      })
      .catch(() => null),
  ]);

  if (!mfRes.ok) return null;
  const json = (await mfRes.json()) as {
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
  const first = asc[0];
  const latest = asc[asc.length - 1];
  const prev = asc.length >= 2 ? asc[asc.length - 2] : latest;
  const dayChangeAbs = Number((latest.nav - prev.nav).toFixed(4));
  const dayChangePct =
    prev.nav > 0 ? Number((((latest.nav - prev.nav) / prev.nav) * 100).toFixed(2)) : 0;

  const fiveYearsAgoMs = latest.ms - 5 * 365.25 * 86_400_000;
  const recent5Y = asc.filter((p) => p.ms >= fiveYearsAgoMs);
  const history = (full ? asc : downsample(recent5Y.length > 10 ? recent5Y : asc, 120)).map(
    (p) => ({
      date: p.date,
      nav: Number(p.nav.toFixed(4)),
    }),
  );

  const rawSchemeName = json.meta.scheme_name;
  const entry = catalogMatch?.entry;
  const amc = entry?.amc || json.meta.fund_house || 'AMFI Mutual Fund';
  const rawCategory = entry?.rawCategory || json.meta.scheme_category || json.meta.scheme_type || '';
  const { broadCategory, category, subcategory } = entry
    ? {
        broadCategory: entry.broadCategory,
        category: entry.category,
        subcategory: entry.subcategory,
      }
    : parseCategoryHeader(rawCategory);
  const totalYears = (latest.ms - first.ms) / (365.25 * 86_400_000);
  const sinceInceptionCagr =
    totalYears >= 1 && first.nav > 0
      ? Number(((Math.pow(latest.nav / first.nav, 1 / totalYears) - 1) * 100).toFixed(2))
      : first.nav > 0
        ? Number((((latest.nav - first.nav) / first.nav) * 100).toFixed(2))
        : null;

  const retrievedAt = new Date().toISOString();
  const profile = {
    id: `AMFI:${code}`,
    source: 'amfi',
    schemeCode: String(json.meta.scheme_code || code),
    symbol: `AMFI:${code}`,
    name: entry?.schemeName || rawSchemeName,
    displayName: entry?.displayName || stripPlanOption(rawSchemeName) || rawSchemeName,
    amc,
    category: rawCategory || category,
    broadCategory,
    subcategory,
    structure: entry?.structure || detectStructure(json.meta.scheme_type || '', rawSchemeName),
    plan: entry?.plan || detectAmfiPlan(rawSchemeName),
    option: entry?.option || detectAmfiOption(rawSchemeName),
    isinGrowth: entry?.isinGrowth ?? null,
    isinReinvest: entry?.isinReinvest ?? null,
    schemeFamilyKey:
      entry?.schemeFamilyKey || buildFamilyKey(amc, stripPlanOption(rawSchemeName), subcategory),
    inceptionDate: first.date,
    observations: asc.length,
    currency: 'INR',
    currencySymbol: '₹',
    latestNav: Number(latest.nav.toFixed(4)),
    previousNav: Number(prev.nav.toFixed(4)),
    dayChangeAbs,
    navDate: latest.date,
    dayChangePct,
    cagr1Y: computeCagr(asc, 1),
    cagr3Y: computeCagr(asc, 3),
    cagr5Y: computeCagr(asc, 5),
    cagr10Y: computeCagr(asc, 10),
    sinceInceptionCagr,
    isFullHistory: full,
    history,
    variants: (catalogMatch?.variants || []).map((v) => ({
      id: v.id,
      schemeCode: v.schemeCode,
      schemeName: v.schemeName,
      plan: v.plan,
      option: v.option,
      isinGrowth: v.isinGrowth,
      latestNav: v.latestNav,
      navDate: v.navDate,
    })),
    provenance: {
      quoteProvider: 'AMFI official NAV feed + MFapi.in',
      fundamentalsProvider: 'AMFI NAVAll.txt scheme master',
      quoteDelayNote: 'Mutual fund NAVs update once daily after market close (EOD).',
      marketTimestamp: latest.date,
      retrievedAt,
      reportingPeriod: latest.date,
      isFallback: false,
      isDelayed: true,
      missingFields: [
        'aumCrores',
        'expenseRatio',
        'exitLoad',
        'minSip',
        'minLumpSum',
        'fundManager',
        'benchmarkReturn',
        'portfolioHoldings',
        'riskometer',
      ],
      sourceLinks: [
        {
          label: 'MFapi Scheme Data',
          url: `https://api.mfapi.in/mf/${encodeURIComponent(code)}`,
        },
        {
          label: 'AMFI Official NAV Feed',
          url: 'https://www.amfiindia.com/spages/NAVAll.txt',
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

  const tenYearsAgo = new Date(Date.now() - 10.1 * 365.25 * 86_400_000);
  const [quote, summary, chart] = await Promise.all([
    yf.quote(upper),
    yf.quoteSummary(upper, { modules: ['fundProfile', 'summaryDetail'] }).catch(() => null),
    yf.chart(upper, { period1: tenYearsAgo, interval: '1wk' }).catch(() => null),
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
    displayName: String(quote?.longName || quote?.shortName || upper),
    amc: fp?.family || String(quote?.fullExchangeName || 'Global Fund'),
    category:
      fp?.categoryName || (qt === 'MUTUALFUND' ? 'Global Mutual Fund' : 'Exchange Traded Fund'),
    broadCategory: 'Index / ETF',
    plan: qt === 'MUTUALFUND' ? 'Global Fund' : 'ETF',
    option: 'Growth',
    structure: qt === 'MUTUALFUND' ? 'Open-Ended' : 'ETF',
    schemeFamilyKey: `yahoo::${upper.toLowerCase()}`,
    currency: cur,
    currencySymbol,
    latestNav: Number(spot.toFixed(4)),
    navDate: asc[asc.length - 1].date,
    dayChangePct,
    cagr1Y: computeCagr(asc, 1),
    cagr3Y: computeCagr(asc, 3),
    cagr5Y: computeCagr(asc, 5),
    cagr10Y: computeCagr(asc, 10),
    inceptionDate: asc[0].date,
    observations: asc.length,
    history: downsample(asc, 260).map((p) => ({
      date: p.date,
      nav: Number(p.nav.toFixed(4)),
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
  const action = (url.searchParams.get('action') || '').trim().toLowerCase();
  const q = (url.searchParams.get('q') || '').trim();
  const code = (url.searchParams.get('code') || '').trim();
  const symbol = (url.searchParams.get('symbol') || '').trim();
  const full = url.searchParams.get('full') === '1' || url.searchParams.get('interval') === '1d';

  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 's-maxage=900, stale-while-revalidate=1800',
  };

  try {
    if (action === 'catalog') {
      const catalog = await getAmfiCatalog();
      const query = (url.searchParams.get('q') || '').trim().toLowerCase();
      const broad = (url.searchParams.get('broadCategory') || '').trim().toLowerCase();
      const cat = (url.searchParams.get('category') || '').trim().toLowerCase();
      const plan = (url.searchParams.get('plan') || '').trim().toLowerCase();
      const option = (url.searchParams.get('option') || '').trim().toLowerCase();
      const structure = (url.searchParams.get('structure') || '').trim().toLowerCase();
      const page = Math.max(1, Number(url.searchParams.get('page') || 1) || 1);
      const limit = Math.min(100, Math.max(10, Number(url.searchParams.get('limit') || 30) || 30));

      const filtered = catalog.filter((item) => {
        if (broad && broad !== 'all' && item.broadCategory.toLowerCase() !== broad) return false;
        if (
          cat &&
          cat !== 'all' &&
          !item.subcategory.toLowerCase().includes(cat) &&
          !item.rawCategory.toLowerCase().includes(cat)
        )
          return false;
        if (plan && plan !== 'all' && item.plan.toLowerCase() !== plan) return false;
        if (option && option !== 'all' && !item.option.toLowerCase().includes(option)) return false;
        if (
          structure &&
          structure !== 'all' &&
          item.structure.toLowerCase() !== structure
        )
          return false;
        if (query) {
          const hay = `${item.schemeName} ${item.amc} ${item.schemeCode} ${item.isinGrowth || ''} ${item.isinReinvest || ''} ${item.rawCategory}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      });

      const start = (page - 1) * limit;
      const items = filtered.slice(start, start + limit);
      const amcs = Array.from(new Set(catalog.map((c) => c.amc))).sort();
      const categories = Array.from(new Set(catalog.map((c) => c.subcategory).filter(Boolean))).sort();

      return new Response(
        JSON.stringify({
          totalUniverse: catalog.length,
          totalMatched: filtered.length,
          page,
          limit,
          provider: 'AMFI official NAVAll.txt feed',
          retrievedAt: new Date().toISOString(),
          latestNavDate: catalog[0]?.navDate || null,
          facets: {
            amcCount: amcs.length,
            categories: categories.slice(0, 60),
          },
          items,
        }),
        { status: 200, headers },
      );
    }

    if (action === 'variants' && /^\d{4,10}$/.test(code)) {
      const catalog = await getAmfiCatalog();
      const target = catalog.find((c) => c.schemeCode === code);
      if (!target) {
        return new Response(JSON.stringify({ detail: `Scheme ${code} not found in AMFI catalog.` }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const variants = catalog.filter(
        (c) =>
          c.schemeFamilyKey === target.schemeFamilyKey &&
          c.amc.toLowerCase() === target.amc.toLowerCase(),
      );
      return new Response(
        JSON.stringify({
          schemeFamilyKey: target.schemeFamilyKey,
          amc: target.amc,
          displayName: target.displayName,
          variants,
        }),
        { status: 200, headers },
      );
    }

    if (action === 'holdings') {
      return new Response(
        JSON.stringify({
          status: 'unavailable',
          automaticRetrieval: false,
          schemeCode: code || null,
          reason:
            'Official AMFI and MFapi.in public feeds publish NAV history and scheme master identifiers only. Monthly portfolio holdings disclosures are published separately by each AMC.',
          supportedLocalFormats: ['xlsx', 'xls', 'csv', 'tsv', 'pdf (text-based)'],
          instructions:
            'Use AXIOM’s local AMC Portfolio Disclosure Importer in the Holdings tab to load official monthly portfolio disclosures without leaving your device.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } },
      );
    }

    if (q) {
      const items = await searchMutualFunds(q.slice(0, 64));
      return new Response(JSON.stringify({ items }), { status: 200, headers });
    }

    if (code && /^\d{4,10}$/.test(code)) {
      const fund = await fetchAmfiDetail(code, full);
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
        const fund = await fetchAmfiDetail(extracted, full);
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
