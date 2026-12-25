import YahooFinance from 'yahoo-finance2';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
const NEWS_TTL_MS = 5 * 60 * 1000;

type NewsCat = 'india' | 'global' | 'crypto';
type NewsTopic = 'EARNINGS' | 'MACRO' | 'MARKET RISK' | 'CRYPTO' | 'CORPORATE';

interface NewsMetricCallout {
  value: string;
  label: string;
}

interface NewsItem {
  id: string;
  title: string;
  url: string;
  publisher: string;
  publishedAt: string;
  retrievedAt?: string;
  dateUncertain?: boolean;
  category: NewsCat;
  snippet?: string;
  topic: NewsTopic;
  metrics: NewsMetricCallout[];
  readMinutes: number;
  mentionedTickers: string[];
  relatedTickers?: string[];
  sourceQuality?: number;
}

interface CacheEntry {
  expiresAt: number;
  items: NewsItem[];
  fetchedAt: string;
}

const newsCache = new Map<string, CacheEntry>();
const newsInflight = new Map<string, Promise<NewsItem[]>>();

function safeHttpUrl(raw: string): string {
  const clean = raw.trim();
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    // Reject malformed or dangerous URLs (javascript:, data:, etc.)
  }
  return '';
}

function scoreSourceQuality(publisher: string): number {
  const p = publisher.toLowerCase();
  if (/reserve bank of india|\brbi\b|federal reserve|sebi|sec\.gov|nse india|bse india|press release/.test(p)) return 96;
  if (/reuters|bloomberg|financial times|wall street journal|economic times|mint|livemint|cnbc|coindesk/.test(p)) return 84;
  if (/yahoo finance|business standard|moneycontrol|cointelegraph|decrypt|the block|barron|marketwatch/.test(p)) return 76;
  return 62;
}

const TICKER_MATCHERS: ReadonlyArray<{ symbol: string; patterns: RegExp[] }> = [
  { symbol: 'RELIANCE.NS', patterns: [/\breliance\b/i, /\breliance\.ns\b/i] },
  { symbol: 'TCS.NS', patterns: [/\btcs\b/i, /\btata consultancy\b/i] },
  { symbol: 'HDFCBANK.NS', patterns: [/\bhdfc bank\b/i, /\bhdfcbank\b/i] },
  { symbol: 'INFY.NS', patterns: [/\binfosys\b/i, /\binfy\b/i] },
  { symbol: 'ICICIBANK.NS', patterns: [/\bicici bank\b/i, /\bicicibank\b/i] },
  { symbol: 'SBIN.NS', patterns: [/\bstate bank of india\b/i, /\bsbi\b/i] },
  { symbol: 'TATAMOTORS.NS', patterns: [/\btata motors\b/i] },
  { symbol: 'BHARTIARTL.NS', patterns: [/\bbharti airtel\b/i, /\bairtel\b/i] },
  { symbol: 'LT.NS', patterns: [/\blarsen\b/i, /\bl&t\b/i] },
  { symbol: 'AAPL', patterns: [/\bapple\b/i, /\baapl\b/i] },
  { symbol: 'MSFT', patterns: [/\bmicrosoft\b/i, /\bmsft\b/i] },
  { symbol: 'NVDA', patterns: [/\bnvidia\b/i, /\bnvda\b/i] },
  { symbol: 'GOOGL', patterns: [/\balphabet\b/i, /\bgoogle\b/i, /\bgoogl\b/i] },
  { symbol: 'AMZN', patterns: [/\bamazon\b/i, /\bamzn\b/i] },
  { symbol: 'META', patterns: [/\bmeta platforms\b/i] },
  { symbol: 'TSLA', patterns: [/\btesla\b/i, /\btsla\b/i] },
  { symbol: 'AMD', patterns: [/\bamd\b/i, /\badvanced micro\b/i] },
  { symbol: 'TSM', patterns: [/\btsmc\b/i, /\btaiwan semiconductor\b/i] },
  { symbol: '7267.T', patterns: [/\bhonda\b/i] },
  { symbol: 'BTC-USD', patterns: [/\bbitcoin\b/i, /\bbtc\b/i] },
  { symbol: 'ETH-USD', patterns: [/\bethereum\b/i, /\beth\b/i] },
  { symbol: 'SOL-USD', patterns: [/\bsolana\b/i, /\bsol\b/i] },
  { symbol: 'BNB-USD', patterns: [/\bbnb\b/i, /\bbinance\b/i] },
  { symbol: 'XRP-USD', patterns: [/\bxrp\b/i, /\bripple\b/i] },
];

function decodeEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripHtmlAndTruncate(raw: string, maxLen = 200): string {
  const clean = decodeEntities(raw)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function extractTagRaw(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

function extractTagText(block: string, tag: string): string {
  return stripHtmlAndTruncate(extractTagRaw(block, tag), 400);
}

function inferTopic(
  title: string,
  snippet: string,
  category: NewsCat,
): NewsTopic {
  const hay = `${title} ${snippet}`.toLowerCase();
  if (
    /\b(slide|slides|plunge|plunges|drop|drops|slump|selloff|sell-off|crash|pressure|pressures|warn|warns|downgrade|tumble|fall|falls|rout|risk|bearish|recession)\b/.test(
      hay,
    )
  ) {
    return 'MARKET RISK';
  }
  if (
    /\b(q[1-4]|fy\d{2}|earnings|net profit|profit|revenue|ebitda|margin|guidance|quarterly|results|beat estimates|blowout)\b/.test(
      hay,
    )
  ) {
    return 'EARNINGS';
  }
  if (
    /\b(fed|rbi|inflation|cpi|gdp|interest rate|rate cut|rate hike|tariff|treasury|yield|central bank|macro|powell|jobs report|ecb)\b/.test(
      hay,
    )
  ) {
    return 'MACRO';
  }
  if (
    category === 'crypto' ||
    /\b(bitcoin|btc|ethereum|eth|solana|sol|crypto|blockchain|on-chain|defi|staking|token|mainnet|halving|spot etf|zcash)\b/.test(
      hay,
    )
  ) {
    return 'CRYPTO';
  }
  return 'CORPORATE';
}

function extractMetrics(title: string, snippet: string): NewsMetricCallout[] {
  const text = `${title} ${snippet}`;
  const out: NewsMetricCallout[] = [];
  const seen = new Set<string>();

  const pushMetric = (value: string, label: string) => {
    const clean = value.trim();
    if (!clean || seen.has(clean) || out.length >= 3) return;
    seen.add(clean);
    out.push({ value: clean, label });
  };

  // Percentage moves or yields (e.g. +323%, -1.35%, 4.85%)
  const pctMatches = text.match(/[+-]?\d+(?:\.\d+)?%/g) || [];
  for (const m of pctMatches) {
    const lower = text.toLowerCase();
    const label = lower.includes('yoy') || lower.includes('surge')
      ? 'Growth'
      : lower.includes('cpi') || lower.includes('inflation') || lower.includes('yield')
        ? 'Rate'
        : lower.includes('52-week') || lower.includes('52w')
          ? '52W Move'
          : 'Move';
    pushMetric(m, label);
  }

  // Currency amounts (e.g. $35.1B, ₹0.50, $1.2B, ₹1,616)
  const curMatches =
    text.match(/(?:₹|\$|€|£)\s?\d{1,3}(?:,\d{2,3})*(?:\.\d+)?\s?(?:[BMKT]|Cr|crore|billion|million|trillion)?/gi) ||
    [];
  for (const raw of curMatches) {
    const compact = raw
      .replace(/\s+/g, '')
      .replace(/billion/i, 'B')
      .replace(/million/i, 'M')
      .replace(/trillion/i, 'T')
      .replace(/crore/i, ' Cr');
    const lower = text.toLowerCase();
    const label = lower.includes('dividend')
      ? 'Dividend'
      : lower.includes('revenue')
        ? 'Revenue'
        : lower.includes('deal') || lower.includes('inflow')
          ? 'Flow'
          : 'Value';
    pushMetric(compact, label);
  }

  if (/52-week high|52w high/i.test(text)) pushMetric('52W High', 'Milestone');
  else if (/52-week low|52w low/i.test(text)) pushMetric('52W Low', 'Milestone');
  else if (/all-time high|record high/i.test(text)) pushMetric('ATH', 'Milestone');

  return out;
}

function detectMentionedTickers(
  title: string,
  snippet: string,
  related?: string[],
): string[] {
  const hay = `${title} ${snippet}`;
  const set = new Set<string>();

  for (const entry of TICKER_MATCHERS) {
    if (entry.patterns.some((re) => re.test(hay))) {
      set.add(entry.symbol);
    }
  }

  if (Array.isArray(related)) {
    for (const sym of related) {
      const upper = String(sym || '').trim().toUpperCase();
      if (upper && !upper.startsWith('^') && /^[A-Z0-9.\-]{1,14}$/.test(upper)) {
        set.add(upper);
      }
    }
  }

  return Array.from(set).slice(0, 4);
}

function estimateReadMinutes(title: string, snippet: string): number {
  const len = title.length + snippet.length;
  if (len > 220) return 4;
  if (len > 120) return 3;
  return 2;
}

async function fetchRssFeed(
  url: string,
  publisher: string,
  category: NewsCat,
): Promise<NewsItem[]> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4500),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AXIOM/2.0)' },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];

    return itemMatches
      .slice(0, 15)
      .map((block, idx) => {
        const title = extractTagText(block, 'title');
        const link = safeHttpUrl(extractTagText(block, 'link'));
        const pubDateRaw = extractTagText(block, 'pubDate');
        const sourceTag = extractTagText(block, 'source');
        const rawDesc = extractTagRaw(block, 'description');
        const snippet = stripHtmlAndTruncate(rawDesc, 260);
        const cleanSnippet = snippet && snippet !== title ? snippet : '';
        const parsedMs = pubDateRaw ? Date.parse(pubDateRaw) : Number.NaN;
        const dateUncertain = !Number.isFinite(parsedMs);
        const retrievedAt = new Date().toISOString();
        // Never pretend an undated article is breaking news by stamping retrieval time as publication time
        const publishedAt = !dateUncertain
          ? new Date(parsedMs).toISOString()
          : '1970-01-01T00:00:00.000Z';
        const resolvedPublisher = sourceTag || publisher;

        return {
          id: `${category}-${publisher}-${idx}-${title.slice(0, 24)}`,
          title,
          url: link,
          publisher: resolvedPublisher,
          publishedAt,
          retrievedAt,
          dateUncertain,
          category,
          snippet: cleanSnippet || undefined,
          topic: inferTopic(title, cleanSnippet, category),
          metrics: extractMetrics(title, cleanSnippet),
          readMinutes: estimateReadMinutes(title, cleanSnippet),
          mentionedTickers: detectMentionedTickers(title, cleanSnippet),
          sourceQuality: scoreSourceQuality(resolvedPublisher),
        };
      })
      .filter((item) => item.title.length > 8 && item.url.startsWith('http'));
  } catch {
    return [];
  }
}

async function fetchYahooSearchNews(
  query: string,
  category: NewsCat,
  count = 8,
): Promise<NewsItem[]> {
  try {
    const res = await yf.search(query, { quotesCount: 0, newsCount: count });
    const raw = Array.isArray(res?.news) ? res.news : [];
    return raw
      .map((n, idx) => {
        const title = String(n?.title || '').trim();
        const url = safeHttpUrl(String(n?.link || ''));
        const publisher = String(n?.publisher || 'Yahoo Finance').trim();
        const hasPubTime = Boolean(n?.providerPublishTime);
        const ts = hasPubTime
          ? new Date(n.providerPublishTime!).toISOString()
          : '1970-01-01T00:00:00.000Z';
        const relatedTickers = Array.isArray(n?.relatedTickers)
          ? n.relatedTickers.map(String)
          : undefined;
        return {
          id: `yf-${category}-${idx}-${title.slice(0, 20)}`,
          title,
          url,
          publisher,
          publishedAt: ts,
          retrievedAt: new Date().toISOString(),
          dateUncertain: !hasPubTime,
          category,
          topic: inferTopic(title, '', category),
          metrics: extractMetrics(title, ''),
          readMinutes: estimateReadMinutes(title, ''),
          mentionedTickers: detectMentionedTickers(title, '', relatedTickers),
          relatedTickers,
          sourceQuality: scoreSourceQuality(publisher),
        };
      })
      .filter((item) => item.title.length > 8 && item.url.startsWith('http'));
  } catch {
    return [];
  }
}

function dedupeAndSort(items: NewsItem[], limit = 40): NewsItem[] {
  const seen = new Set<string>();
  const out: NewsItem[] = [];
  const sorted = [...items].sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
  );
  for (const item of sorted) {
    const normTitle = item.title
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 60);
    if (!normTitle || seen.has(normTitle) || seen.has(item.url)) continue;
    seen.add(normTitle);
    seen.add(item.url);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const rawCat = (url.searchParams.get('category') || 'all').toLowerCase();
  const symbol = (url.searchParams.get('symbol') || '').trim();
  const q = (url.searchParams.get('q') || '').trim();
  const forceRefresh = url.searchParams.get('refresh') === '1';

  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 's-maxage=300, stale-while-revalidate=600',
  };

  if (symbol || q) {
    const cacheKey = `ctx:${symbol.toUpperCase()}:${q.toLowerCase()}`;
    const cached = !forceRefresh ? newsCache.get(cacheKey) : undefined;
    if (cached && cached.expiresAt > Date.now()) {
      return new Response(
        JSON.stringify({
          items: cached.items,
          fetchedAt: cached.fetchedAt,
          category: rawCat,
        }),
        { status: 200, headers },
      );
    }

    const isIndia =
      symbol.toUpperCase().endsWith('.NS') ||
      symbol.toUpperCase().endsWith('.BO') ||
      symbol.toUpperCase().startsWith('AMFI:');
    const isCrypto = symbol.toUpperCase().endsWith('-USD');
    const cat: NewsCat = isCrypto ? 'crypto' : isIndia ? 'india' : 'global';

    const tasks: Array<Promise<NewsItem[]>> = [];
    if (symbol && !symbol.toUpperCase().startsWith('AMFI:')) {
      tasks.push(fetchYahooSearchNews(symbol, cat, 6));
      tasks.push(
        fetchRssFeed(
          `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(
            symbol,
          )}&region=${isIndia ? 'IN' : 'US'}&lang=en-${isIndia ? 'IN' : 'US'}`,
          'Yahoo Finance',
          cat,
        ),
      );
    }
    if (q) {
      tasks.push(fetchYahooSearchNews(q, cat, 6));
    }
    if (isIndia) {
      tasks.push(
        fetchRssFeed(
          'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms',
          'Economic Times',
          'india',
        ),
      );
    }

    const results = (await Promise.all(tasks)).flat();
    const items = dedupeAndSort(results, 8);
    const fetchedAt = new Date().toISOString();
    newsCache.set(cacheKey, {
      expiresAt: Date.now() + NEWS_TTL_MS,
      items,
      fetchedAt,
    });
    return new Response(
      JSON.stringify({ items, fetchedAt, category: cat }),
      { status: 200, headers },
    );
  }

  const category =
    rawCat === 'india' || rawCat === 'global' || rawCat === 'crypto' ? rawCat : 'all';
  const cacheKey = `cat:${category}`;
  const cached = !forceRefresh ? newsCache.get(cacheKey) : undefined;
  if (cached && cached.expiresAt > Date.now()) {
    return new Response(
      JSON.stringify({
        items: cached.items,
        fetchedAt: cached.fetchedAt,
        category,
      }),
      { status: 200, headers },
    );
  }

  const existingFlight = !forceRefresh ? newsInflight.get(cacheKey) : undefined;
  if (existingFlight) {
    const items = await existingFlight;
    return new Response(
      JSON.stringify({ items, fetchedAt: new Date().toISOString(), category }),
      { status: 200, headers },
    );
  }

  const tasks: Array<Promise<NewsItem[]>> = [];
  if (category === 'all' || category === 'india') {
    tasks.push(
      fetchRssFeed(
        'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms',
        'Economic Times',
        'india',
      ),
      fetchRssFeed('https://www.livemint.com/rss/markets', 'Mint Markets', 'india'),
      fetchRssFeed(
        'https://www.rbi.org.in/pressreleases_rss.xml',
        'Reserve Bank of India',
        'india',
      ),
      fetchRssFeed(
        'https://feeds.finance.yahoo.com/rss/2.0/headline?s=RELIANCE.NS,TCS.NS,HDFCBANK.NS,INFY.NS,ICICIBANK.NS,SBIN.NS&region=IN&lang=en-IN',
        'Yahoo Finance India',
        'india',
      ),
    );
  }
  if (category === 'all' || category === 'global') {
    tasks.push(
      fetchRssFeed(
        'https://feeds.finance.yahoo.com/rss/2.0/headline?s=AAPL,MSFT,NVDA,AMZN,META,GOOGL,SPY&region=US&lang=en-US',
        'Yahoo Finance',
        'global',
      ),
      fetchRssFeed(
        'https://www.federalreserve.gov/feeds/press_monetary.xml',
        'Federal Reserve',
        'global',
      ),
      fetchYahooSearchNews('AAPL', 'global', 6),
      fetchYahooSearchNews('NVDA', 'global', 5),
      fetchYahooSearchNews('MSFT', 'global', 4),
    );
  }
  if (category === 'all' || category === 'crypto') {
    tasks.push(
      fetchRssFeed('https://cointelegraph.com/rss', 'Cointelegraph', 'crypto'),
      fetchRssFeed('https://www.coindesk.com/arc/outboundfeeds/rss/', 'CoinDesk', 'crypto'),
      fetchYahooSearchNews('BTC-USD', 'crypto', 6),
      fetchYahooSearchNews('ETH-USD', 'crypto', 4),
    );
  }

  const job = Promise.all(tasks)
    .then((batches) => dedupeAndSort(batches.flat(), 80))
    .finally(() => newsInflight.delete(cacheKey));
  newsInflight.set(cacheKey, job);

  const items = await job;
  const fetchedAt = new Date().toISOString();

  if (items.length > 0) {
    newsCache.set(cacheKey, {
      expiresAt: Date.now() + NEWS_TTL_MS,
      items,
      fetchedAt,
    });
  }

  return new Response(
    JSON.stringify({ items, fetchedAt, category }),
    { status: 200, headers },
  );
}
