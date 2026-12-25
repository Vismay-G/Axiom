import { formatMarketTimestamp } from './marketStatus';
import type {
  DailyMarketBrief,
  MarketBriefItem,
  MarketIndicatorItem,
  NormalizedNewsArticle,
  SectorSummaryItem,
  TrendingSecurity,
} from './types';

function signedPct(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—';
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;
}

export function buildDailyBriefs(params: {
  indicators: MarketIndicatorItem[];
  trending: TrendingSecurity[];
  sectors: SectorSummaryItem[];
  articles: NormalizedNewsArticle[];
  fetchedAt?: string;
  portfolioBrief?: DailyMarketBrief | null;
}): DailyMarketBrief[] {
  const { indicators, trending, sectors, articles, fetchedAt, portfolioBrief } = params;
  const generatedAt = new Date().toISOString();
  const freshnessLabel = fetchedAt ? `Data retrieved ${formatMarketTimestamp(fetchedAt)}` : 'Freshness unavailable';
  const briefs: DailyMarketBrief[] = [];

  const makeRegionBrief = (
    id: 'india' | 'global' | 'crypto',
    title: string,
    indIds: string[],
    newsMarket: 'india' | 'global' | 'crypto',
    universeFilter: (t: TrendingSecurity) => boolean,
    sectorFilter: (s: SectorSummaryItem) => boolean,
  ) => {
    const regionInds = indIds
      .map((k) => indicators.find((i) => i.id === k && i.isAvailable))
      .filter((x): x is MarketIndicatorItem => Boolean(x));
    const lead = regionInds[0];
    const items: MarketBriefItem[] = [];

    if (lead && lead.changePct !== null) {
      items.push({
        id: `${id}-dir`,
        label: 'Direction',
        text: `${lead.name} is ${lead.changePct >= 0 ? 'up' : 'down'} ${signedPct(lead.changePct)} (${lead.marketStatusLabel}).`,
        tone: lead.changePct > 0.1 ? 'positive' : lead.changePct < -0.1 ? 'negative' : 'neutral',
        linkSymbol: lead.symbol,
      });
    } else {
      items.push({
        id: `${id}-dir`,
        label: 'Direction',
        text: 'Primary benchmark observation is currently unavailable.',
        tone: 'warning',
      });
    }

    if (regionInds.length > 1) {
      const summary = regionInds
        .slice(0, 4)
        .map((i) => `${i.name} ${signedPct(i.changePct)}`)
        .join(' · ');
      items.push({ id: `${id}-idx`, label: 'Major Indicators', text: summary, tone: 'neutral', targetTab: 'overview' });
    }

    const regionSectors = sectors.filter(sectorFilter).filter((s) => Number.isFinite(s.changePct));
    if (regionSectors.length >= 2) {
      const sorted = [...regionSectors].sort((a, b) => b.changePct - a.changePct);
      const best = sorted[0];
      const worst = sorted[sorted.length - 1];
      items.push({
        id: `${id}-sec`,
        label: 'Sectors',
        text: `Leading: ${best.name} (${signedPct(best.changePct)}) · Lagging: ${worst.name} (${signedPct(worst.changePct)}).`,
        tone: 'neutral',
        targetTab: 'sectors',
      });
    }

    const regionTrending = trending.filter(universeFilter);
    const active = regionTrending.find((t) => (t.activityScore ?? 0) >= 50);
    if (active) {
      items.push({
        id: `${id}-act`,
        label: 'Elevated Activity',
        text: `${active.quote.name} (${active.quote.symbol}) — Activity ${active.activityScore}/100, ${signedPct(active.quote.changePct)}${active.quote.relativeVolume ? `, ${active.quote.relativeVolume.toFixed(2)}× vol` : ''}.`,
        tone: active.quote.changePct > 0 ? 'positive' : active.quote.changePct < 0 ? 'negative' : 'neutral',
        linkSymbol: active.quote.symbol,
        targetTab: 'trending',
      });
    }

    const topStory = articles.find((a) => !a.isSyndicated && a.market === newsMarket);
    if (topStory) {
      items.push({
        id: `${id}-news`,
        label: 'Key Development',
        text: `${topStory.title} (${topStory.source})`,
        tone: topStory.sentiment.score >= 15 ? 'positive' : topStory.sentiment.score <= -15 ? 'negative' : 'neutral',
        linkUrl: topStory.url,
        targetTab: 'news',
      });
    }

    const headline =
      lead && lead.changePct !== null
        ? `${lead.name} ${signedPct(lead.changePct)} · ${regionTrending.filter((t) => (t.activityScore ?? 0) >= 60).length} high-activity securities`
        : 'Live observations partially unavailable';

    briefs.push({
      id,
      title,
      generatedAt,
      freshnessLabel,
      sourceNote: 'Deterministic summary generated from structured quotes, indices & news feeds.',
      headline,
      items,
      engine: 'deterministic_structured',
    });
  };

  makeRegionBrief(
    'india',
    'Indian Market Brief',
    ['nifty50', 'sensex', 'niftybank', 'indiavix'],
    'india',
    (t) => t.universeId === 'india',
    (s) => s.market === 'india',
  );
  makeRegionBrief(
    'global',
    'Global Market Brief',
    ['sp500', 'nasdaq', 'dowjones', 'vix'],
    'global',
    (t) => t.universeId === 'us',
    (s) => s.market === 'us',
  );
  makeRegionBrief(
    'crypto',
    'Crypto Market Brief',
    ['btc', 'eth'],
    'crypto',
    (t) => t.universeId === 'crypto',
    () => false,
  );

  if (portfolioBrief) briefs.push(portfolioBrief);
  return briefs;
}
