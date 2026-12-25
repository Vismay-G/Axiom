import { resolveMarketStatus } from './marketStatus';
import { countIndependentSources } from './newsEngine';
import type {
  ActivityClassification,
  ActivityComponent,
  ActivityWeights,
  CatalystItem,
  DirectionalSignal,
  MarketBreadth,
  NormalizedNewsArticle,
  TrendingSecurity,
  UniverseQuoteItem,
} from './types';

export const DEFAULT_ACTIVITY_WEIGHTS: ActivityWeights = {
  momentum: 0.25,
  relativeVolume: 0.2,
  abnormalNews: 0.2,
  benchmarkRelative: 0.15,
  materialEvent: 0.1,
  sectorRelative: 0.1,
};

export interface ActivityThresholds {
  exceptional: number;
  high: number;
  elevated: number;
  normal: number;
  minCoverageWeight: number;
}

export const DEFAULT_ACTIVITY_THRESHOLDS: ActivityThresholds = {
  exceptional: 85,
  high: 70,
  elevated: 50,
  normal: 30,
  minCoverageWeight: 0.45,
};

export function classifyActivity(
  score: number | null,
  thresholds: ActivityThresholds = DEFAULT_ACTIVITY_THRESHOLDS,
): ActivityClassification | 'Insufficient Data' {
  if (score === null || !Number.isFinite(score)) return 'Insufficient Data';
  if (score >= thresholds.exceptional) return 'Exceptional Activity';
  if (score >= thresholds.high) return 'High Activity';
  if (score >= thresholds.elevated) return 'Elevated Activity';
  if (score >= thresholds.normal) return 'Normal Activity';
  return 'Low Activity';
}

/**
 * Relative Volume = Current Session Volume / Average Previous N Sessions Volume
 * Excludes the current observation from the baseline.
 */
export function computeRelativeVolume(params: {
  currentVolume: number | null;
  previousVolumes: number[];
  lookback?: number;
  isIncompleteSession?: boolean;
}): { ratio: number | null; baselineAvg: number | null; note?: string } {
  const lookback = params.lookback ?? 20;
  if (params.currentVolume === null || !Number.isFinite(params.currentVolume) || params.currentVolume < 0) {
    return { ratio: null, baselineAvg: null, note: 'Current volume unavailable' };
  }
  if (params.isIncompleteSession) {
    return { ratio: null, baselineAvg: null, note: 'Intraday cumulative baseline unavailable — session RVOL paused' };
  }
  const clean = params.previousVolumes
    .filter((v) => Number.isFinite(v) && v >= 0)
    .slice(-lookback);
  if (clean.length < 1) {
    return { ratio: null, baselineAvg: null, note: 'Insufficient historical volume (e.g., newly listed)' };
  }
  const avg = clean.reduce((sum, v) => sum + v, 0) / clean.length;
  if (avg <= 0) {
    return { ratio: null, baselineAvg: 0, note: 'Zero historical average volume' };
  }
  return {
    ratio: Number((params.currentVolume / avg).toFixed(2)),
    baselineAvg: avg,
    note: clean.length < lookback ? `Based on ${clean.length} available sessions (<${lookback})` : undefined,
  };
}

export function computePriceChangePct(prevClose: number, currentPrice: number): number | null {
  if (!Number.isFinite(prevClose) || !Number.isFinite(currentPrice) || prevClose <= 0) return null;
  return Number((((currentPrice - prevClose) / prevClose) * 100).toFixed(2));
}

export function computeMarketBreadth(
  quotes: UniverseQuoteItem[],
  universeLabel: string,
): MarketBreadth {
  let advances = 0;
  let declines = 0;
  let unchanged = 0;
  let highs52w = 0;
  let lows52w = 0;
  let unusualVolumeCount = 0;

  for (const q of quotes) {
    if (q.changePct > 0.01) advances += 1;
    else if (q.changePct < -0.01) declines += 1;
    else unchanged += 1;

    if (q.week52High && q.price >= q.week52High * 0.99) highs52w += 1;
    if (q.week52Low && q.price <= q.week52Low * 1.01) lows52w += 1;
    if (q.relativeVolume !== null && q.relativeVolume >= 1.8) unusualVolumeCount += 1;
  }

  const total = advances + declines + unchanged;
  return {
    advances,
    declines,
    unchanged,
    total,
    adRatio: declines > 0 ? Number((advances / declines).toFixed(2)) : advances > 0 ? advances : null,
    advancePct: total > 0 ? Number(((advances / total) * 100).toFixed(1)) : 0,
    universeLabel,
    highs52w,
    lows52w,
    unusualVolumeCount,
  };
}

export function computeRelativeReturnPp(securityReturnPct: number, benchmarkReturnPct: number): number {
  return Number((securityReturnPct - benchmarkReturnPct).toFixed(2));
}

export function computeSinglePeriodContributionPp(weightPct: number, securityReturnPct: number): number {
  // Assumes unchanged opening weight and no intervening transactions
  return Number(((weightPct / 100) * securityReturnPct).toFixed(2));
}

function clamp0100(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

const MATERIAL_EVENTS = new Set([
  'earnings',
  'mergers_acquisitions',
  'regulatory',
  'leadership_resignation',
  'credit_rating',
  'buyback',
  'stock_split',
  'bonus_issue',
  'dividend',
  'legal',
]);

export function scoreTrendingSecurities(params: {
  quotes: UniverseQuoteItem[];
  articles: NormalizedNewsArticle[];
  weights?: ActivityWeights;
  thresholds?: ActivityThresholds;
  now?: Date;
}): TrendingSecurity[] {
  const weights = params.weights ?? DEFAULT_ACTIVITY_WEIGHTS;
  const thresholds = params.thresholds ?? DEFAULT_ACTIVITY_THRESHOLDS;
  const now = params.now ?? new Date();

  // Compute equal-weighted sector mean change inside each universe
  const sectorStats = new Map<string, { sum: number; count: number }>();
  for (const q of params.quotes) {
    const key = `${q.country}:${q.sector}`;
    const prev = sectorStats.get(key) || { sum: 0, count: 0 };
    prev.sum += q.changePct;
    prev.count += 1;
    sectorStats.set(key, prev);
  }

  // Group non-syndicated articles by symbol
  const articlesBySymbol = new Map<string, NormalizedNewsArticle[]>();
  for (const a of params.articles) {
    for (const s of a.securities) {
      if (s.relevance === 'sector' || s.relevance === 'macro') continue;
      const list = articlesBySymbol.get(s.symbol) || [];
      list.push(a);
      articlesBySymbol.set(s.symbol, list);
    }
  }

  const scored: TrendingSecurity[] = params.quotes.map((q) => {
    const matchedArticles = articlesBySymbol.get(q.symbol) || [];
    const independentSources = countIndependentSources(matchedArticles);
    const breakingCount = matchedArticles.filter((a) => a.isBreaking && !a.isSyndicated).length;
    const isCrypto = Boolean(q.isCrypto);
    const universeId: 'india' | 'us' | 'crypto' = isCrypto ? 'crypto' : q.country === 'IN' ? 'india' : 'us';

    // 1. Absolute price momentum (scaled to universe: crypto moves wider than large-cap equities)
    const momRef = isCrypto ? 15 : 6;
    const momScore = Number.isFinite(q.changePct) ? clamp0100((Math.abs(q.changePct) / momRef) * 100) : null;

    // 2. Relative trading volume (1.0x -> 25, 2.0x -> 58, 3.0x+ -> 90+)
    const rvolScore =
      q.relativeVolume !== null && Number.isFinite(q.relativeVolume) && q.relativeVolume >= 0
        ? clamp0100((Math.min(q.relativeVolume, 4) / 3.5) * 100)
        : null;

    // 3. Abnormal news activity (independent non-syndicated articles)
    const newsScore = clamp0100((Math.min(independentSources, 5) / 4) * 100);
    const hasNews = independentSources > 0;

    // 4. Absolute benchmark-relative movement
    const benchmarkRelativePp =
      q.benchmarkChangePct !== null && q.benchmarkChangePct !== undefined && Number.isFinite(q.benchmarkChangePct)
        ? computeRelativeReturnPp(q.changePct, q.benchmarkChangePct)
        : null;
    const benchRef = isCrypto ? 10 : 5;
    const benchScore =
      benchmarkRelativePp !== null
        ? clamp0100((Math.abs(benchmarkRelativePp) / benchRef) * 100)
        : null;

    // 5. Material event significance
    let materialScore: number | null = null;
    if (hasNews) {
      const hasMaterial = matchedArticles.some((a) => a.eventCategories.some((c) => MATERIAL_EVENTS.has(c)));
      materialScore = hasMaterial ? (breakingCount > 0 ? 95 : 80) : 35;
    }

    // 6. Sector-relative activity
    const secStat = sectorStats.get(`${q.country}:${q.sector}`);
    const sectorRelativePp =
      secStat && secStat.count >= 2
        ? computeRelativeReturnPp(q.changePct, secStat.sum / secStat.count)
        : null;
    const sectorScore =
      sectorRelativePp !== null
        ? clamp0100((Math.abs(sectorRelativePp) / (isCrypto ? 10 : 4)) * 100)
        : null;

    const components: ActivityComponent[] = [
      {
        key: 'momentum',
        label: 'Absolute Price Momentum',
        rawDisplay: `${q.changePct >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%`,
        score: momScore,
        weight: weights.momentum,
        effectiveWeight: 0,
        available: momScore !== null,
      },
      {
        key: 'relativeVolume',
        label: 'Relative Volume',
        rawDisplay: q.relativeVolume !== null ? `${q.relativeVolume.toFixed(2)}×` : 'Unavailable',
        score: rvolScore,
        weight: weights.relativeVolume,
        effectiveWeight: 0,
        available: rvolScore !== null,
        note: q.relativeVolume === null ? q.dataDelayNote || 'Historical baseline unavailable' : undefined,
      },
      {
        key: 'abnormalNews',
        label: 'Abnormal News Activity',
        rawDisplay: `${independentSources} independent source${independentSources === 1 ? '' : 's'}`,
        score: hasNews ? newsScore : null,
        weight: weights.abnormalNews,
        effectiveWeight: 0,
        available: hasNews,
        note: hasNews ? undefined : 'No recent mapped coverage',
      },
      {
        key: 'benchmarkRelative',
        label: 'Benchmark-Relative Move',
        rawDisplay:
          benchmarkRelativePp !== null
            ? `${benchmarkRelativePp >= 0 ? '+' : ''}${benchmarkRelativePp.toFixed(2)} pp`
            : 'Unavailable',
        score: benchScore,
        weight: weights.benchmarkRelative,
        effectiveWeight: 0,
        available: benchScore !== null,
      },
      {
        key: 'materialEvent',
        label: 'Material Event Significance',
        rawDisplay: materialScore !== null ? (materialScore >= 80 ? 'Material filing/event' : 'General coverage') : 'Unavailable',
        score: materialScore,
        weight: weights.materialEvent,
        effectiveWeight: 0,
        available: materialScore !== null,
      },
      {
        key: 'sectorRelative',
        label: 'Sector-Relative Activity',
        rawDisplay:
          sectorRelativePp !== null
            ? `${sectorRelativePp >= 0 ? '+' : ''}${sectorRelativePp.toFixed(2)} pp`
            : 'Unavailable',
        score: sectorScore,
        weight: weights.sectorRelative,
        effectiveWeight: 0,
        available: sectorScore !== null,
      },
    ];

    const availableWeight = components.reduce((sum, c) => sum + (c.available ? c.weight : 0), 0);
    let activityScore: number | null = null;
    if (availableWeight >= thresholds.minCoverageWeight) {
      let weightedSum = 0;
      for (const c of components) {
        if (c.available && c.score !== null) {
          c.effectiveWeight = Number((c.weight / availableWeight).toFixed(4));
          weightedSum += c.score * c.effectiveWeight;
        }
      }
      activityScore = clamp0100(weightedSum);
    }

    const unavailableComponents = components.filter((c) => !c.available).map((c) => c.label);

    // Aggregate instrument-level sentiment across unique clusters
    let sentimentScore: number | null = null;
    let sentimentLabel: TrendingSecurity['sentimentLabel'] = 'No Recent News';
    if (hasNews) {
      const uniqueClusters = new Map<string, number>();
      for (const a of matchedArticles) {
        if (a.isSyndicated) continue;
        const mapEntry = a.securities.find((s) => s.symbol === q.symbol);
        const s = mapEntry?.instrumentSentiment?.score ?? a.sentiment.score;
        if (!uniqueClusters.has(a.clusterId)) uniqueClusters.set(a.clusterId, s);
      }
      const vals = Array.from(uniqueClusters.values());
      if (vals.length > 0) {
        sentimentScore = Math.round(vals.reduce((sum, v) => sum + v, 0) / vals.length);
        const hasMixed = vals.some((v) => v >= 20) && vals.some((v) => v <= -20);
        if (hasMixed) sentimentLabel = 'Mixed';
        else if (sentimentScore >= 45) sentimentLabel = 'Strongly Positive';
        else if (sentimentScore >= 15) sentimentLabel = 'Positive';
        else if (sentimentScore <= -45) sentimentLabel = 'Strongly Negative';
        else if (sentimentScore <= -15) sentimentLabel = 'Negative';
        else sentimentLabel = 'Neutral';
      }
    }

    // Independent directional signal
    let directionalSignal: DirectionalSignal = 'Insufficient evidence';
    if (Number.isFinite(q.changePct)) {
      if (q.changePct >= 1 && (sentimentScore === null || sentimentScore >= -10)) {
        directionalSignal = 'Positive momentum';
      } else if (q.changePct <= -1 && (sentimentScore === null || sentimentScore <= 10)) {
        directionalSignal = 'Negative momentum';
      } else if (Math.abs(q.changePct) >= 1 && sentimentScore !== null && Math.sign(q.changePct) !== Math.sign(sentimentScore)) {
        directionalSignal = 'Mixed signals';
      } else {
        directionalSignal = 'Neutral movement';
      }
    }

    // Data confidence = evidence quality (freshness, completeness, source quality, mapping certainty, consistency)
    const avgSrcQuality =
      hasNews ? matchedArticles.reduce((s, a) => s + a.sourceQuality, 0) / matchedArticles.length : 0;
    const avgMapConf =
      hasNews
        ? matchedArticles.reduce(
            (s, a) => s + (a.securities.find((x) => x.symbol === q.symbol)?.confidence ?? 60),
            0,
          ) / matchedArticles.length
        : 0;
    let confidence =
      (availableWeight / 1) * 52 +
      (q.isStale ? -18 : 16) +
      (hasNews ? avgSrcQuality * 0.14 + avgMapConf * 0.1 + Math.min(8, independentSources * 3) : 0);
    confidence = Math.max(15, Math.min(96, Math.round(confidence)));

    const isNear52wHigh = Boolean(q.week52High && q.price >= q.week52High * 0.96);
    const isNear52wLow = Boolean(q.week52Low && q.price <= q.week52Low * 1.04);
    const marketStatus = resolveMarketStatus({
      isCrypto,
      country: q.country,
      providerState: q.marketState,
      marketTimeIso: q.marketTime,
      now,
      isStale: q.isStale,
    });

    // Evidence-backed catalysts (confirmed vs possible)
    const catalysts: CatalystItem[] = [];
    const primaryStories = matchedArticles.filter((a) => !a.isSyndicated).slice(0, 4);
    for (const st of primaryStories) {
      const confirmedEvent = st.sourceTier === 'primary' || st.eventCategories.some((c) => MATERIAL_EVENTS.has(c));
      catalysts.push({
        id: st.id,
        kind: confirmedEvent && !st.sentiment.hasUncertainty ? 'confirmed' : 'possible',
        summary: st.title,
        sourceLabel: st.source,
        sourceUrl: st.url,
        timestamp: st.publishedAt,
        category: st.eventCategories[0]?.replace(/_/g, ' '),
      });
    }
    if (q.relativeVolume !== null && q.relativeVolume >= 1.8) {
      catalysts.push({
        id: `rvol-${q.symbol}`,
        kind: 'possible',
        summary: `Trading volume is ${q.relativeVolume.toFixed(2)}× its historical average baseline.`,
        sourceLabel: q.source,
        timestamp: q.marketTime,
      });
    }
    if (sectorRelativePp !== null && Math.abs(sectorRelativePp) >= 1.5) {
      catalysts.push({
        id: `sec-${q.symbol}`,
        kind: 'possible',
        summary: `${sectorRelativePp >= 0 ? 'Outperforming' : 'Underperforming'} sample sector peers by ${Math.abs(sectorRelativePp).toFixed(2)} percentage points.`,
        sourceLabel: 'Peer comparison (sample)',
        timestamp: q.marketTime,
      });
    }

    const reasons: string[] = [];
    if (activityScore !== null) reasons.push(`Activity ${activityScore}/100`);
    if (sentimentLabel !== 'No Recent News') reasons.push(`${sentimentLabel} sentiment`);
    if (q.relativeVolume !== null) reasons.push(`${q.relativeVolume.toFixed(2)}× relative volume`);
    if (independentSources > 0) reasons.push(`${independentSources} independent news source${independentSources === 1 ? '' : 's'}`);
    if (sectorRelativePp !== null && Math.abs(sectorRelativePp) >= 0.5) {
      reasons.push(`${sectorRelativePp >= 0 ? 'Outperforming' : 'Trailing'} sector by ${Math.abs(sectorRelativePp).toFixed(1)} pp`);
    }

    const primaryCatalyst =
      primaryStories[0]?.title ||
      (q.relativeVolume !== null && q.relativeVolume >= 1.8
        ? `Unusual volume (${q.relativeVolume.toFixed(2)}×)`
        : isNear52wHigh
          ? 'Near 52-week high'
          : isNear52wLow
            ? 'Near 52-week low'
            : 'No confirmed catalyst identified.');

    return {
      rank: 0,
      quote: q,
      activityScore,
      activityLabel: classifyActivity(activityScore, thresholds),
      directionalSignal,
      sentimentScore,
      sentimentLabel,
      confidence,
      newsCount: matchedArticles.filter((a) => !a.isSyndicated).length,
      independentSources,
      breakingCount,
      benchmarkRelativePp,
      sectorRelativePp,
      components,
      unavailableComponents,
      primaryCatalyst,
      catalysts,
      reasons,
      articles: matchedArticles,
      isNear52wHigh,
      isNear52wLow,
      marketStatus: marketStatus.code,
      marketStatusLabel: marketStatus.label,
      universeId,
    };
  });

  scored.sort((a, b) => (b.activityScore ?? -1) - (a.activityScore ?? -1) || Math.abs(b.quote.changePct) - Math.abs(a.quote.changePct));
  scored.forEach((item, idx) => {
    item.rank = idx + 1;
  });
  return scored;
}
