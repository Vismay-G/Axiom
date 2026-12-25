import type {
  AlertEvent,
  AlertRule,
  NormalizedNewsArticle,
  TrendingSecurity,
  UniverseQuoteItem,
} from './types';

const ALERTS_RULES_KEY = 'axiom_alerts_rules_v1';
const ALERTS_HISTORY_KEY = 'axiom_alerts_history_v1';

export function loadAlertRules(): AlertRule[] {
  try {
    const raw = localStorage.getItem(ALERTS_RULES_KEY);
    return raw ? (JSON.parse(raw) as AlertRule[]) : [];
  } catch {
    return [];
  }
}

export function saveAlertRules(rules: AlertRule[]): void {
  try {
    localStorage.setItem(ALERTS_RULES_KEY, JSON.stringify(rules));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAlertHistory(): AlertEvent[] {
  try {
    const raw = localStorage.getItem(ALERTS_HISTORY_KEY);
    return raw ? (JSON.parse(raw) as AlertEvent[]) : [];
  } catch {
    return [];
  }
}

export function saveAlertHistory(events: AlertEvent[]): void {
  try {
    localStorage.setItem(ALERTS_HISTORY_KEY, JSON.stringify(events.slice(0, 150)));
  } catch {
    // Ignore storage quota errors
  }
}

export function isInQuietHours(now: Date, quietStart?: string, quietEnd?: string): boolean {
  if (!quietStart || !quietEnd) return false;
  const parse = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return h * 60 + m;
  };
  const s = parse(quietStart);
  const e = parse(quietEnd);
  if (s === null || e === null || s === e) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  if (s < e) return cur >= s && cur < e;
  return cur >= s || cur < e;
}

export interface AlertEvaluationResult {
  updatedRules: AlertRule[];
  newEvents: AlertEvent[];
}

export function evaluateAlerts(params: {
  rules: AlertRule[];
  existingHistory: AlertEvent[];
  quotes: UniverseQuoteItem[];
  trending: TrendingSecurity[];
  articles: NormalizedNewsArticle[];
  watchlistSymbols: Set<string>;
  portfolioWeights?: Map<string, number>;
  now?: Date;
  isHistoricalReplay?: boolean;
}): AlertEvaluationResult {
  const {
    rules,
    existingHistory,
    quotes,
    trending,
    articles,
    watchlistSymbols,
    portfolioWeights,
    isHistoricalReplay = false,
  } = params;

  // Never generate alerts from live data while inspecting a historical Time Travel replay
  if (isHistoricalReplay) {
    return { updatedRules: rules, newEvents: [] };
  }

  const now = params.now ?? new Date();
  const nowMs = now.getTime();
  const quoteMap = new Map(quotes.map((q) => [q.symbol.toUpperCase(), q]));
  const trendMap = new Map(trending.map((t) => [t.quote.symbol.toUpperCase(), t]));
  const existingIds = new Set(existingHistory.map((e) => e.id));
  const newEvents: AlertEvent[] = [];

  const updatedRules = rules.map((rule) => {
    if (!rule.enabled) return rule;
    if (isInQuietHours(now, rule.quietStart, rule.quietEnd)) return rule;

    const sym = rule.symbol?.toUpperCase();
    const q = sym ? quoteMap.get(sym) : undefined;
    const t = sym ? trendMap.get(sym) : undefined;
    const thr = rule.threshold ?? 0;

    let conditionMet = false;
    let message = '';
    let observedValue: string | undefined;
    let sourceUrl: string | undefined;
    let dedupeSuffix = '';

    switch (rule.type) {
      case 'price_above':
        if (q) {
          conditionMet = q.price > thr;
          message = `${q.name} crossed above ${q.currencySymbol}${thr.toFixed(2)}`;
          observedValue = `${q.currencySymbol}${q.price.toFixed(2)}`;
        }
        break;
      case 'price_below':
      case 'valuation_threshold':
        if (q) {
          conditionMet = q.price < thr;
          message = `${q.name} crossed below ${rule.type === 'valuation_threshold' ? 'valuation threshold ' : ''}${q.currencySymbol}${thr.toFixed(2)}`;
          observedValue = `${q.currencySymbol}${q.price.toFixed(2)}`;
        }
        break;
      case 'pct_move':
        if (q) {
          conditionMet = Math.abs(q.changePct) >= Math.abs(thr);
          message = `${q.name} moved ${q.changePct >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%`;
          observedValue = `${q.changePct.toFixed(2)}%`;
        }
        break;
      case 'new_52w_high':
        if (q && q.week52High) {
          conditionMet = q.price >= q.week52High * 0.995;
          message = `${q.name} reached near/new 52-week high`;
          observedValue = `${q.currencySymbol}${q.price.toFixed(2)}`;
        }
        break;
      case 'new_52w_low':
        if (q && q.week52Low) {
          conditionMet = q.price <= q.week52Low * 1.005;
          message = `${q.name} reached near/new 52-week low`;
          observedValue = `${q.currencySymbol}${q.price.toFixed(2)}`;
        }
        break;
      case 'rel_volume':
        if (q && q.relativeVolume !== null) {
          conditionMet = q.relativeVolume >= thr;
          message = `${q.name} relative volume reached ${q.relativeVolume.toFixed(2)}×`;
          observedValue = `${q.relativeVolume.toFixed(2)}×`;
        }
        break;
      case 'activity_score':
        if (t && t.activityScore !== null) {
          conditionMet = t.activityScore >= thr;
          message = `${q?.name || sym} activity score reached ${t.activityScore}/100`;
          observedValue = `${t.activityScore}/100`;
        }
        break;
      case 'momentum_change':
        if (q) {
          conditionMet = Math.abs(q.changePct) >= Math.max(2, Math.abs(thr));
          message = `${q.name} momentum shift: ${q.changePct >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%`;
          observedValue = `${q.changePct.toFixed(2)}%`;
        }
        break;
      case 'portfolio_move':
        if (q && (!sym || portfolioWeights?.has(sym))) {
          conditionMet = Math.abs(q.changePct) >= Math.abs(thr || 3);
          message = `Portfolio holding ${q.name} moved ${q.changePct >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%`;
          observedValue = `${q.changePct.toFixed(2)}%`;
        }
        break;
      case 'portfolio_contribution':
        if (q && portfolioWeights?.has(q.symbol)) {
          const w = portfolioWeights.get(q.symbol)!;
          const contrib = (w / 100) * q.changePct;
          conditionMet = Math.abs(contrib) >= Math.abs(thr || 0.5);
          message = `${q.name} contributed ${contrib >= 0 ? '+' : ''}${contrib.toFixed(2)} pp est. to daily move`;
          observedValue = `${contrib.toFixed(2)} pp`;
        }
        break;
      case 'news_material':
      case 'news_earnings':
      case 'news_regulatory':
      case 'news_neg_sentiment':
      case 'news_pos_sentiment':
      case 'news_keyword':
      case 'watchlist_announcement': {
        const match = articles.find((a) => {
          if (a.isSyndicated || a.dateUncertain) return false;
          if (sym && !a.securities.some((s) => s.symbol === sym)) return false;
          if (rule.type === 'watchlist_announcement' && !a.securities.some((s) => watchlistSymbols.has(s.symbol))) return false;
          if (rule.type === 'news_earnings' && !a.eventCategories.includes('earnings')) return false;
          if (rule.type === 'news_regulatory' && !a.eventCategories.includes('regulatory')) return false;
          if (rule.type === 'news_material' && !a.eventCategories.some((c) => ['earnings', 'mergers_acquisitions', 'regulatory', 'buyback', 'dividend', 'leadership_resignation'].includes(c))) return false;
          if (rule.type === 'news_neg_sentiment' && a.sentiment.score > (thr ? -Math.abs(thr) : -35)) return false;
          if (rule.type === 'news_pos_sentiment' && a.sentiment.score < (thr ? Math.abs(thr) : 35)) return false;
          if (rule.type === 'news_keyword') {
            const kw = (rule.keyword || '').trim().toLowerCase();
            if (!kw) return false;
            return `${a.title} ${a.description}`.toLowerCase().includes(kw);
          }
          return true;
        });
        if (match) {
          conditionMet = true;
          message = match.title;
          observedValue = match.sentiment.label;
          sourceUrl = match.url;
          dedupeSuffix = match.clusterId;
        }
        break;
      }
      default:
        break;
    }

    const wasMet = Boolean(rule.lastConditionMet);
    const cooldownMs = Math.max(1, rule.cooldownMinutes) * 60_000;
    const inCooldown = rule.lastTriggeredAt !== undefined && nowMs - rule.lastTriggeredAt < cooldownMs;

    // Edge-triggered crossing check + cooldown + duplicate event prevention
    const shouldFire = conditionMet && (!wasMet || Boolean(dedupeSuffix)) && !inCooldown;
    if (shouldFire) {
      const eventId = dedupeSuffix ? `${rule.id}:${dedupeSuffix}` : `${rule.id}:${Math.floor(nowMs / cooldownMs)}`;
      if (!existingIds.has(eventId)) {
        existingIds.add(eventId);
        newEvents.push({
          id: eventId,
          ruleId: rule.id,
          ruleLabel: rule.label,
          type: rule.type,
          symbol: sym,
          message,
          observedValue,
          timestamp: now.toISOString(),
          read: false,
          sourceUrl,
        });
        return { ...rule, lastConditionMet: true, lastTriggeredAt: nowMs };
      }
    }

    return { ...rule, lastConditionMet: conditionMet };
  });

  return { updatedRules, newEvents };
}
