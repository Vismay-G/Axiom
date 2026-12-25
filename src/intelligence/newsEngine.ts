import type { NewsItem } from '../types/valuation';
import {
  buildSecurityIndex,
  detectArticleCountries,
  detectArticleSectors,
  mapNewsToSecurities,
  type MappingOverride,
  type SecurityIndexEntry,
} from './securityMapper';
import {
  analyzeFinancialSentiment,
  applyInstrumentSentiment,
  classifyEventCategories,
  type SentimentProvider,
  defaultDeterministicSentimentProvider,
} from './sentimentEngine';
import type { NormalizedNewsArticle } from './types';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'of', 'in', 'on', 'at', 'to', 'for', 'by', 'with', 'from', 'and', 'or', 'as', 'is', 'are', 'was', 'be', 'has', 'have', 'had', 'its', 'after', 'over', 'amid', 'into', 'says', 'said', 'report', 'news', 'market', 'markets', 'stocks', 'shares',
]);

export function sanitizeText(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeUrl(raw: string | undefined): string {
  if (!raw) return '';
  try {
    const u = new URL(raw.trim());
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {
    // Reject unsafe or malformed URLs
  }
  return '';
}

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(words);
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter += 1;
  return inter / (a.size + b.size - inter);
}

function classifySource(publisher: string): {
  quality: number;
  tier: NormalizedNewsArticle['sourceTier'];
} {
  const p = publisher.toLowerCase();
  if (/reserve bank of india|\brbi\b|federal reserve|sebi|sec\.gov|nse india|bse india|press release/.test(p)) {
    return { quality: 96, tier: 'primary' };
  }
  if (/reuters|bloomberg|financial times|wall street journal|economic times|mint|livemint|cnbc|coindesk/.test(p)) {
    return { quality: 84, tier: 'major_wire' };
  }
  if (/yahoo finance|business standard|moneycontrol|cointelegraph|decrypt|the block|barron|marketwatch/.test(p)) {
    return { quality: 75, tier: 'specialist' };
  }
  return { quality: 60, tier: 'aggregator' };
}

function parseTimestampSafe(raw: string | undefined): { iso: string; ms: number; uncertain: boolean } {
  if (!raw || raw.startsWith('1970-01-01')) {
    return { iso: '1970-01-01T00:00:00.000Z', ms: 0, uncertain: true };
  }
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms) || ms < Date.UTC(2000, 0, 1)) {
    return { iso: '1970-01-01T00:00:00.000Z', ms: 0, uncertain: true };
  }
  return { iso: new Date(ms).toISOString(), ms, uncertain: false };
}

function detectAssetClass(
  market: 'india' | 'global' | 'crypto',
  categories: string[],
  securitiesCount: number,
): NormalizedNewsArticle['assetClass'] {
  if (market === 'crypto' || categories.includes('crypto')) return 'crypto';
  if (categories.includes('commodity') && securitiesCount === 0) return 'commodity';
  if (
    securitiesCount === 0 &&
    categories.some((c) => ['rbi', 'federal_reserve', 'interest_rates', 'inflation', 'government_policy', 'geopolitical'].includes(c))
  ) {
    return 'macro';
  }
  return 'equity';
}

export function normalizeNewsItems(
  rawItems: NewsItem[],
  options: {
    nowMs?: number;
    index?: SecurityIndexEntry[];
    overrides?: MappingOverride[];
    sentimentProvider?: SentimentProvider;
  } = {},
): NormalizedNewsArticle[] {
  const nowMs = options.nowMs ?? Date.now();
  const index = options.index ?? buildSecurityIndex();
  const overrides = options.overrides ?? [];
  const provider = options.sentimentProvider ?? defaultDeterministicSentimentProvider;
  const retrievedFallback = new Date(nowMs).toISOString();

  // First pass: sanitize, map, score sentiment & filter invalid URLs
  const seenUrls = new Set<string>();
  const prelim: Array<NormalizedNewsArticle & { _tokens: Set<string> }> = [];

  for (const item of rawItems) {
    const title = sanitizeText(item.title);
    const url = sanitizeUrl(item.url);
    if (title.length < 8 || !url) continue;
    if (seenUrls.has(url)) continue;
    seenUrls.add(url);

    const description = sanitizeText(item.snippet);
    const source = sanitizeText(item.publisher) || 'Unknown Source';
    const srcMeta = classifySource(source);
    const ts = parseTimestampSafe(item.publishedAt);
    const dateUncertain = Boolean(item.dateUncertain) || ts.uncertain;
    const market = item.category;

    const eventCategories = classifyEventCategories(title, description);
    const rawSecurities = mapNewsToSecurities({
      title,
      description,
      relatedTickers: item.relatedTickers,
      market,
      index,
      articleId: item.id,
      overrides,
    });
    const baseSentiment =
      provider === defaultDeterministicSentimentProvider
        ? analyzeFinancialSentiment(title, description)
        : provider.analyze(title, description);
    const securities = applyInstrumentSentiment(title, description, baseSentiment, rawSecurities);
    const sectors = detectArticleSectors(`${title} ${description}`);
    const countries = detectArticleCountries(`${title} ${description}`, market, securities.map((s) => s.symbol));
    const assetClass = detectAssetClass(market, eventCategories, securities.length);

    // Never mark old or undated articles as breaking merely because they were retrieved recently
    const ageHours = !dateUncertain && ts.ms > 0 ? (nowMs - ts.ms) / 3_600_000 : Infinity;
    const isBreaking = !dateUncertain && ageHours >= -0.5 && ageHours <= 3 && srcMeta.quality >= 70;

    const relevanceScore = Math.min(
      100,
      Math.round(
        (securities.length > 0 ? 40 + securities[0].confidence * 0.3 : 20) +
          (eventCategories.some((c) => ['earnings', 'rbi', 'federal_reserve', 'regulatory', 'mergers_acquisitions', 'buyback'].includes(c)) ? 20 : 8) +
          (isBreaking ? 10 : 0),
      ),
    );

    const confidence = Math.min(
      96,
      Math.max(
        20,
        Math.round(srcMeta.quality * 0.45 + baseSentiment.confidence * 0.35 + (dateUncertain ? -15 : 15)),
      ),
    );

    prelim.push({
      id: item.id || `${market}-${url.slice(-24)}`,
      title,
      description,
      source,
      sourceQuality: item.sourceQuality ?? srcMeta.quality,
      sourceTier: srcMeta.tier,
      url,
      publishedAt: ts.iso,
      publishedAtMs: ts.ms,
      dateUncertain,
      retrievedAt: item.retrievedAt || retrievedFallback,
      market,
      assetClass,
      countries,
      sectors,
      eventCategories,
      securities,
      sentiment: baseSentiment,
      relevanceScore,
      confidence,
      clusterId: '',
      isSyndicated: false,
      syndicatedCount: 1,
      isBreaking,
      relatedTickers: item.relatedTickers,
      metrics: item.metrics,
      readMinutes: item.readMinutes || 2,
      _tokens: tokenize(title),
    });
  }

  // Sort by primary source quality first for clustering priority, then newest publication timestamp
  prelim.sort((a, b) => {
    if (Math.abs(b.publishedAtMs - a.publishedAtMs) < 3_600_000 * 6 && b.sourceQuality !== a.sourceQuality) {
      return b.sourceQuality - a.sourceQuality;
    }
    return b.publishedAtMs - a.publishedAtMs;
  });

  // Deduplicate exact titles and cluster syndicated / same-event stories
  const clusters: Array<{
    id: string;
    primary: NormalizedNewsArticle & { _tokens: Set<string> };
    members: Array<NormalizedNewsArticle & { _tokens: Set<string> }>;
  }> = [];

  for (const art of prelim) {
    const normTitle = art.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 64);
    let matched = clusters.find((cl) => {
      const pNorm = cl.primary.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 64);
      if (normTitle === pNorm) return true;
      const closeInTime =
        art.dateUncertain ||
        cl.primary.dateUncertain ||
        Math.abs(art.publishedAtMs - cl.primary.publishedAtMs) <= 48 * 3_600_000;
      if (!closeInTime) return false;
      const sim = jaccard(art._tokens, cl.primary._tokens);
      if (sim >= 0.5) return true;
      const sharedDirectTicker = art.securities.some(
        (s) => s.relevance === 'direct' && cl.primary.securities.some((ps) => ps.symbol === s.symbol && ps.relevance === 'direct'),
      );
      const sharedEvent = art.eventCategories.some((c) => c !== 'corporate_announcement' && cl.primary.eventCategories.includes(c));
      return sharedDirectTicker && sharedEvent && sim >= 0.3;
    });

    if (matched) {
      matched.members.push(art);
    } else {
      clusters.push({
        id: `cl-${clusters.length + 1}-${normTitle.slice(0, 12)}`,
        primary: art,
        members: [art],
      });
    }
  }

  const normalized: NormalizedNewsArticle[] = [];
  for (const cl of clusters) {
    // Prioritize original / highest-quality source inside each cluster
    cl.members.sort((a, b) => b.sourceQuality - a.sourceQuality || b.publishedAtMs - a.publishedAtMs);
    const count = cl.members.length;
    cl.members.forEach((m, idx) => {
      const { _tokens: _, ...rest } = m;
      normalized.push({
        ...rest,
        clusterId: cl.id,
        isSyndicated: idx > 0,
        syndicatedCount: count,
      });
    });
  }

  return normalized.sort((a, b) => b.publishedAtMs - a.publishedAtMs);
}

export function countIndependentSources(articles: NormalizedNewsArticle[]): number {
  const clusterPrimarySources = new Set<string>();
  for (const a of articles) {
    if (!a.isSyndicated) {
      clusterPrimarySources.add(`${a.clusterId}:${a.source.toLowerCase()}`);
    }
  }
  return clusterPrimarySources.size;
}
