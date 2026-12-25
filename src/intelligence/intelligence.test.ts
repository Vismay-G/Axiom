import { describe, expect, it } from 'vitest';
import {
  computeMarketBreadth,
  computePriceChangePct,
  computeRelativeReturnPp,
  computeRelativeVolume,
  computeSinglePeriodContributionPp,
  scoreTrendingSecurities,
} from './activityEngine';
import { evaluateAlerts, isInQuietHours } from './alertEngine';
import { countIndependentSources, normalizeNewsItems } from './newsEngine';
import { buildSecurityIndex, mapNewsToSecurities } from './securityMapper';
import {
  analyzeFinancialSentiment,
  applyInstrumentSentiment,
  classifyEventCategories,
} from './sentimentEngine';
import type { AlertRule, UniverseQuoteItem } from './types';
import type { NewsItem } from '../types/valuation';

const NOW = new Date('2026-12-25T10:00:00Z');
const NOW_MS = NOW.getTime();

function makeQuote(overrides: Partial<UniverseQuoteItem> = {}): UniverseQuoteItem {
  return {
    symbol: 'RELIANCE.NS',
    name: 'Reliance Industries Ltd.',
    exchange: 'NSE',
    workspace: 'indian_stocks',
    sector: 'Energy & Conglomerate',
    country: 'IN',
    currency: 'INR',
    currencySymbol: '₹',
    price: 110,
    prevClose: 100,
    open: 101,
    dayHigh: 112,
    dayLow: 100,
    change: 10,
    changePct: 10,
    volume: 3_000_000,
    avgVolume: 1_000_000,
    avgVolumeSource: 'historical_20d',
    relativeVolume: 3.0,
    turnover: 330_000_000,
    marketCap: 1_500_000_000_000,
    week52High: 120,
    week52Low: 80,
    gapPct: 1.0,
    intradayReversalPct: 8.91,
    benchmarkSymbol: '^NSEI',
    benchmarkChangePct: 2,
    marketState: 'CLOSED',
    marketTime: NOW.toISOString(),
    exchangeTimezone: 'Asia/Kolkata',
    sparkline: [98, 100, 103, 106, 110],
    isStale: false,
    source: 'Synthetic Test Fixture',
    ...overrides,
  };
}

function makeNews(overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id: 'n1',
    title: 'Reliance Industries Q3 earnings beat estimates as net profit surges',
    url: 'https://example.com/article-1',
    publisher: 'Economic Times',
    publishedAt: new Date(NOW_MS - 30 * 60_000).toISOString(),
    category: 'india',
    snippet: 'Strong operational quarter supported by telecom growth.',
    topic: 'EARNINGS',
    metrics: [],
    readMinutes: 2,
    mentionedTickers: [],
    ...overrides,
  };
}

describe('Financial calculations (mandatory regression tests)', () => {
  it('Test 1: calculates relative volume = 3.00x (excluding current session)', () => {
    const prev20 = Array.from({ length: 20 }, () => 1_000_000);
    const res = computeRelativeVolume({ currentVolume: 3_000_000, previousVolumes: prev20, lookback: 20 });
    expect(res.ratio).toBe(3.0);
    expect(res.baselineAvg).toBe(1_000_000);
  });

  it('Test 2 & 3: calculates +10% and -20% price moves accurately', () => {
    expect(computePriceChangePct(100, 110)).toBe(10);
    expect(computePriceChangePct(100, 80)).toBe(-20);
  });

  it('Test 3b: keeps severe negative move eligible for high activity score with negative sentiment', () => {
    const downQuote = makeQuote({ price: 80, prevClose: 100, change: -20, changePct: -20, relativeVolume: 3.2 });
    const negNews = normalizeNewsItems(
      [
        makeNews({
          id: 'neg1',
          url: 'https://example.com/neg-1',
          title: 'Reliance Industries hit by regulatory penalty and cuts full-year guidance',
        }),
      ],
      { nowMs: NOW_MS },
    );
    const [scored] = scoreTrendingSecurities({ quotes: [downQuote], articles: negNews, now: NOW });
    expect(scored.activityScore).not.toBeNull();
    expect(scored.activityScore!).toBeGreaterThanOrEqual(70);
    expect(scored.sentimentScore!).toBeLessThan(0);
    expect(scored.directionalSignal).toBe('Negative momentum');
  });

  it('Test 4: computes market breadth A/D ratio 2.00 and 60% advancing share', () => {
    const quotes: UniverseQuoteItem[] = [];
    for (let i = 0; i < 600; i++) quotes.push(makeQuote({ symbol: `UP${i}.NS`, changePct: 1 }));
    for (let i = 0; i < 300; i++) quotes.push(makeQuote({ symbol: `DN${i}.NS`, changePct: -1 }));
    for (let i = 0; i < 100; i++) quotes.push(makeQuote({ symbol: `FL${i}.NS`, changePct: 0 }));
    const breadth = computeMarketBreadth(quotes, 'Synthetic 1000 Universe');
    expect(breadth.adRatio).toBe(2.0);
    expect(breadth.advancePct).toBe(60);
    expect(breadth.total).toBe(1000);
  });

  it('Test 5: computes benchmark relative return difference (+3 pp)', () => {
    expect(computeRelativeReturnPp(5, 2)).toBe(3);
  });

  it('Test 6: computes single-period portfolio contribution (-1 pp)', () => {
    expect(computeSinglePeriodContributionPp(20, -5)).toBe(-1);
  });
});

describe('News Engine 2.0: deduplication, clustering, timestamps & security mapping', () => {
  it('deduplicates identical URLs and clusters syndicated/similar headlines prioritizing primary sources', () => {
    const items: NewsItem[] = [
      makeNews({
        id: 'dup1',
        url: 'https://agg.example.com/a',
        publisher: 'Random Blog',
        title: 'RBI holds repo rate steady in latest policy decision',
        publishedAt: new Date(NOW_MS - 3600_000).toISOString(),
      }),
      makeNews({
        id: 'dup2',
        url: 'https://rbi.org.in/press-release-1',
        publisher: 'Reserve Bank of India',
        title: 'RBI holds repo rate steady in monetary policy decision',
        publishedAt: new Date(NOW_MS - 3600_000).toISOString(),
      }),
      makeNews({
        id: 'exact-url',
        url: 'https://rbi.org.in/press-release-1',
        publisher: 'Duplicate Feed',
        title: 'RBI holds repo rate steady in monetary policy decision',
      }),
    ];
    const norm = normalizeNewsItems(items, { nowMs: NOW_MS });
    expect(norm).toHaveLength(2);
    const primary = norm.find((a) => !a.isSyndicated)!;
    const synd = norm.find((a) => a.isSyndicated)!;
    expect(primary.source).toBe('Reserve Bank of India');
    expect(primary.clusterId).toBe(synd.clusterId);
    expect(countIndependentSources(norm)).toBe(1);
  });

  it('prevents old or invalid-timestamp articles from being marked as Breaking', () => {
    const norm = normalizeNewsItems(
      [
        makeNews({ id: 'old', url: 'https://example.com/old', publishedAt: '2024-01-01T00:00:00Z' }),
        makeNews({ id: 'bad', url: 'https://example.com/bad', publishedAt: 'not-a-date' }),
      ],
      { nowMs: NOW_MS },
    );
    expect(norm.every((a) => !a.isBreaking)).toBe(true);
    expect(norm.find((a) => a.id === 'bad')?.dateUncertain).toBe(true);
  });

  it('handles ambiguous company words & crypto symbols carefully', () => {
    const idx = buildSecurityIndex([
      { symbol: 'SOL-USD', name: 'Solana', workspace: 'crypto', sector: 'Digital Assets', aliases: ['sol'], isCrypto: true },
      { symbol: 'CAT', name: 'Caterpillar Inc.', workspace: 'global_stocks', sector: 'Industrials', aliases: ['cat'] },
      { symbol: 'META', name: 'Meta Platforms', workspace: 'global_stocks', sector: 'Communication Services', aliases: ['meta'] },
    ]);
    const generic = mapNewsToSecurities({
      title: 'A cat sat on the mat while meta analysis discussed sol lighting',
      description: 'General lifestyle story with no market context.',
      market: 'global',
      index: idx,
    });
    expect(generic.map((s) => s.symbol)).toEqual([]);

    const cryptoStory = mapNewsToSecurities({
      title: 'Solana network upgrade boosts crypto liquidity as Bitcoin holds steady',
      description: 'Blockchain developers confirm mainnet rollout.',
      market: 'crypto',
      index: idx,
    });
    expect(cryptoStory.map((s) => s.symbol)).toContain('SOL-USD');
    expect(cryptoStory.map((s) => s.symbol)).toContain('BTC-USD');
  });

  it('maps Indian aliases and supports missing descriptions', () => {
    const norm = normalizeNewsItems(
      [
        makeNews({
          id: 'in1',
          url: 'https://example.com/hdfc-tcs',
          title: 'HDFC Bank and Tata Consultancy Services announce quarterly dividend',
          snippet: undefined,
        }),
      ],
      { nowMs: NOW_MS },
    );
    const syms = norm[0].securities.map((s) => s.symbol);
    expect(syms).toContain('HDFCBANK.NS');
    expect(syms).toContain('TCS.NS');
    expect(norm[0].description).toBe('');
    expect(norm[0].eventCategories).toContain('dividend');
  });
});

describe('Financial Sentiment Engine', () => {
  it('detects positive earnings with negative guidance / missed expectations & contradictory phrasing', () => {
    const missed = analyzeFinancialSentiment('Company earnings rose but missed estimates and lowered guidance');
    expect(missed.score).toBeLessThan(0);

    const lessBad = analyzeFinancialSentiment('Revenue declined less than expected in Q2');
    expect(lessBad.score).toBeGreaterThan(0);

    const rumoured = analyzeFinancialSentiment('Unconfirmed talks: company may explore acquisition');
    expect(rumoured.hasUncertainty).toBe(true);
    expect(rumoured.label).toBe('Uncertain');

    const negated = analyzeFinancialSentiment('Company denies regulatory penalty rumors');
    expect(negated.hasNegation).toBe(true);
  });

  it('supports asymmetric instrument-specific sentiment on competitive contract wins', () => {
    const title = 'Infosys wins major $500M cloud contract from TCS';
    const idx = buildSecurityIndex();
    const mapped = mapNewsToSecurities({ title, description: '', market: 'india', index: idx });
    const base = analyzeFinancialSentiment(title);
    const scored = applyInstrumentSentiment(title, '', base, mapped);
    const infy = scored.find((s) => s.symbol === 'INFY.NS');
    const tcs = scored.find((s) => s.symbol === 'TCS.NS');
    expect(infy?.instrumentSentiment?.label).toBe('Positive');
    expect(tcs?.instrumentSentiment?.label).toBe('Negative');
  });

  it('classifies multiple event categories on a single article', () => {
    const cats = classifyEventCategories('RBI rate pause amid inflation concerns; bank announces buyback and dividend', '');
    expect(cats).toContain('rbi');
    expect(cats).toContain('inflation');
    expect(cats).toContain('buyback');
    expect(cats).toContain('dividend');
  });
});

describe('Activity scoring edge cases & incomplete coverage', () => {
  it('handles zero historical volume, newly listed, stale prices, and missing volume/sentiment', () => {
    expect(computeRelativeVolume({ currentVolume: 1000, previousVolumes: [0, 0, 0] }).ratio).toBeNull();
    expect(computeRelativeVolume({ currentVolume: 1000, previousVolumes: [] }).ratio).toBeNull();
    expect(computeRelativeVolume({ currentVolume: 1000, previousVolumes: [500], isIncompleteSession: true }).ratio).toBeNull();

    const fresh = makeQuote({ symbol: 'FRESH.NS', changePct: 0.1, relativeVolume: null, volume: null, benchmarkChangePct: null });
    const stale = makeQuote({ symbol: 'STALE.NS', changePct: 0.1, relativeVolume: null, volume: null, benchmarkChangePct: null, isStale: true });
    const scored = scoreTrendingSecurities({ quotes: [fresh, stale], articles: [], now: NOW });
    // Only momentum (0.25 weight) is available -> below minCoverageWeight (0.45)
    expect(scored[0].activityScore).toBeNull();
    expect(scored[0].unavailableComponents.length).toBeGreaterThanOrEqual(4);
    const freshScore = scored.find((x) => x.quote.symbol === 'FRESH.NS')!;
    const staleScore = scored.find((x) => x.quote.symbol === 'STALE.NS')!;
    expect(staleScore.confidence).toBeLessThan(freshScore.confidence);
  });
});

describe('Alert Engine & Replay Isolation', () => {
  it('triggers on threshold crossing, enforces cooldown, prevents duplicates, and respects quiet hours', () => {
    const rule: AlertRule = {
      id: 'r1',
      label: 'RELIANCE > 105',
      type: 'price_above',
      symbol: 'RELIANCE.NS',
      threshold: 105,
      enabled: true,
      cooldownMinutes: 60,
      createdAt: NOW.toISOString(),
    };

    const q = makeQuote({ price: 110 });
    const first = evaluateAlerts({
      rules: [rule],
      existingHistory: [],
      quotes: [q],
      trending: [],
      articles: [],
      watchlistSymbols: new Set(['RELIANCE.NS']),
      now: NOW,
    });
    expect(first.newEvents).toHaveLength(1);

    // Repeating same check inside cooldown must NOT duplicate
    const second = evaluateAlerts({
      rules: first.updatedRules,
      existingHistory: first.newEvents,
      quotes: [q],
      trending: [],
      articles: [],
      watchlistSymbols: new Set(['RELIANCE.NS']),
      now: new Date(NOW_MS + 10 * 60_000),
    });
    expect(second.newEvents).toHaveLength(0);

    // Historical replay mode MUST never trigger live alerts
    const replayCheck = evaluateAlerts({
      rules: [rule],
      existingHistory: [],
      quotes: [q],
      trending: [],
      articles: [],
      watchlistSymbols: new Set(['RELIANCE.NS']),
      now: NOW,
      isHistoricalReplay: true,
    });
    expect(replayCheck.newEvents).toHaveLength(0);

    // Quiet hours wrap-around (22:00 to 07:00)
    expect(isInQuietHours(new Date('2026-12-25T23:30:00'), '22:00', '07:00')).toBe(true);
    expect(isInQuietHours(new Date('2026-12-25T12:00:00'), '22:00', '07:00')).toBe(false);
  });
});
