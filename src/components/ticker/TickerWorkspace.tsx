import {
  Activity,
  Bell,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Columns3,
  ExternalLink,
  Hash,
  Newspaper,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeMarketBreadth,
  scoreTrendingSecurities,
} from '../../intelligence/activityEngine';
import {
  evaluateAlerts,
  loadAlertHistory,
  loadAlertRules,
  saveAlertHistory,
  saveAlertRules,
} from '../../intelligence/alertEngine';
import { buildDailyBriefs } from '../../intelligence/briefEngine';
import { formatMarketTimestamp } from '../../intelligence/marketStatus';
import { normalizeNewsItems } from '../../intelligence/newsEngine';
import {
  cachedFetchJson,
  isDocumentVisible,
} from '../../intelligence/requestManager';
import {
  buildSecurityIndex,
  loadMappingOverrides,
  saveMappingOverride,
  type MappingOverride,
} from '../../intelligence/securityMapper';
import type {
  AlertEvent,
  AlertRule,
  MarketEventItem,
  MarketFilterId,
  MarketIntelPayload,
  NewsEventCategory,
  NormalizedNewsArticle,
  SectorSummaryItem,
  TickerPreferences,
  TickerStripConfig,
  TickerSubTab,
  TimeFilterId,
  TrendingSecurity,
} from '../../intelligence/types';
import type { NewsCategory, NewsItem } from '../../types/valuation';
import { AlertCenterDrawer } from './AlertCenterDrawer';
import { PortfolioIntelTab } from './PortfolioIntelTab';
import {
  CompactSparkline,
  formatCompactNumber,
  formatQuotePrice,
  formatSignedPct,
  sentimentStyle,
  statusDotColor,
  toneStyle,
} from './tickerFormat';
import { WhyMovingDrawer } from './WhyMovingDrawer';

const PREFS_KEY = 'axiom_ticker_prefs_v1';
const BOOKMARKS_KEY = 'axiom_news_bookmarks_v1';
const CUSTOM_TAGS_KEY = 'axiom_news_custom_tags';

const DEFAULT_COLUMNS = [
  'rank', 'instrument', 'price', 'change', 'rvol', 'news', 'sentiment', 'activity', 'confidence', 'catalyst', 'sparkline',
];

const COLUMN_DEFS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'rank', label: 'Rank' },
  { id: 'instrument', label: 'Instrument' },
  { id: 'price', label: 'Price' },
  { id: 'change', label: 'Change %' },
  { id: 'rvol', label: 'Rel. Vol' },
  { id: 'news', label: 'News' },
  { id: 'sentiment', label: 'Sentiment' },
  { id: 'activity', label: 'Activity' },
  { id: 'confidence', label: 'Confidence' },
  { id: 'catalyst', label: 'Primary Catalyst' },
  { id: 'sparkline', label: 'Trend' },
];

export const DEFAULT_TICKER_PREFS: TickerPreferences = {
  subTab: 'overview',
  market: 'all',
  timeRange: 'TODAY',
  currencyDisplay: 'INR',
  minLiquidityVolume: 0,
  visibleColumns: DEFAULT_COLUMNS,
  refreshSeconds: 180,
  browserNotifications: false,
  strip: {
    enabled: false,
    source: 'indices',
    staticMode: false,
    speedSeconds: 45,
    customSymbols: [],
  },
};

export function loadTickerPrefs(): TickerPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_TICKER_PREFS;
    const p = JSON.parse(raw) as Partial<TickerPreferences>;
    return {
      ...DEFAULT_TICKER_PREFS,
      ...p,
      visibleColumns: Array.isArray(p.visibleColumns) && p.visibleColumns.length > 0 ? p.visibleColumns : DEFAULT_COLUMNS,
      strip: { ...DEFAULT_TICKER_PREFS.strip, ...p.strip },
    };
  } catch {
    return DEFAULT_TICKER_PREFS;
  }
}

export function saveTickerPrefs(prefs: TickerPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors
  }
}

const SUB_TABS: ReadonlyArray<{ id: TickerSubTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'news', label: 'News' },
  { id: 'trending', label: 'Trending' },
  { id: 'movers', label: 'Movers' },
  { id: 'sectors', label: 'Sectors' },
  { id: 'events', label: 'Events' },
  { id: 'watchlist', label: 'Watchlist' },
  { id: 'portfolio', label: 'Portfolio' },
];

const MARKET_FILTERS: ReadonlyArray<{ id: MarketFilterId; label: string }> = [
  { id: 'all', label: 'All Markets' },
  { id: 'india', label: 'India' },
  { id: 'us', label: 'United States' },
  { id: 'global', label: 'Global' },
  { id: 'crypto', label: 'Cryptocurrency' },
  { id: 'indices', label: 'Indices' },
  { id: 'commodities', label: 'Commodities' },
];

const TIME_FILTERS: ReadonlyArray<{ id: TimeFilterId; label: string; enabled: boolean; title: string }> = [
  { id: '1H', label: '1H', enabled: false, title: 'Intraday 1H snapshot unavailable on delayed free feed' },
  { id: '4H', label: '4H', enabled: false, title: 'Intraday 4H snapshot unavailable on delayed free feed' },
  { id: 'TODAY', label: 'Today', enabled: true, title: 'Current/latest session' },
  { id: '24H', label: '24H', enabled: true, title: 'Last 24 hours (continuous news & crypto)' },
  { id: '7D', label: '7D', enabled: true, title: 'News and sector performance over 7 days' },
  { id: '30D', label: '30D', enabled: true, title: 'News and sector performance over 30 days' },
  { id: 'CUSTOM', label: 'Custom', enabled: false, title: 'Custom intraday range unavailable' },
];

type TrendingTabId = 'trending' | 'positive' | 'negative' | 'volume' | 'news' | 'breaking' | 'high52' | 'low52';
type MoverTabId = 'gainers' | 'losers' | 'volume' | 'turnover' | 'unusual' | 'gap_up' | 'gap_down' | 'reversal' | 'high52' | 'low52' | 'outperform' | 'underperform';
type SectorRangeId = '1D' | '1W' | '1M' | '3M' | 'YTD' | '1Y';
type SortKey = 'rank' | 'name' | 'price' | 'change' | 'rvol' | 'news' | 'sentiment' | 'activity' | 'confidence';

interface TickerWorkspaceProps {
  watchlistSymbols: string[];
  indianWatchlist: string[];
  globalWatchlist: string[];
  cryptoWatchlist: string[];
  externalSubTab?: TickerSubTab;
  externalMarket?: MarketFilterId;
  onSubTabChange?: (tab: TickerSubTab) => void;
  onMarketChange?: (market: MarketFilterId) => void;
  onNavigateToAsset: (symbol: string, returnToTicker?: boolean) => void;
  onToggleWatchlistSymbol: (symbol: string) => void;
  onOpenVirtual: (intent: 0 | 1 | 2, symbol: string, spotPrice?: number) => void;
  onOpenPortfolio: () => void;
  onStripConfigChange: (next: TickerStripConfig) => void;
  onIntelLoaded?: (payload: MarketIntelPayload) => void;
}

export function TickerWorkspace({
  watchlistSymbols,
  indianWatchlist,
  globalWatchlist,
  cryptoWatchlist,
  externalSubTab,
  externalMarket,
  onSubTabChange,
  onMarketChange,
  onNavigateToAsset,
  onToggleWatchlistSymbol,
  onOpenVirtual,
  onOpenPortfolio,
  onStripConfigChange,
  onIntelLoaded,
}: TickerWorkspaceProps) {
  const [prefs, setPrefs] = useState<TickerPreferences>(() => loadTickerPrefs());
  const updatePrefs = useCallback(
    (patch: Partial<TickerPreferences>) => {
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        saveTickerPrefs(next);
        if (patch.strip) onStripConfigChange(next.strip);
        return next;
      });
      if (patch.subTab && onSubTabChange) onSubTabChange(patch.subTab);
      if (patch.market && onMarketChange) onMarketChange(patch.market);
      if (patch.market === 'india') setBriefTab('india');
      else if (patch.market === 'crypto') setBriefTab('crypto');
      else if (patch.market === 'us' || patch.market === 'global') setBriefTab('global');
    },
    [onMarketChange, onStripConfigChange, onSubTabChange],
  );

  useEffect(() => {
    if (externalSubTab && externalSubTab !== prefs.subTab) {
      setPrefs((prev) => {
        const next = { ...prev, subTab: externalSubTab };
        saveTickerPrefs(next);
        return next;
      });
    }
  }, [externalSubTab, prefs.subTab]);

  useEffect(() => {
    if (externalMarket && externalMarket !== prefs.market) {
      setPrefs((prev) => {
        const next = { ...prev, market: externalMarket };
        saveTickerPrefs(next);
        return next;
      });
    }
  }, [externalMarket, prefs.market]);

  // Market & News data states
  const [intel, setIntel] = useState<MarketIntelPayload | null>(null);
  const [rawNews, setRawNews] = useState<NewsItem[]>([]);
  const [newsFetchedAt, setNewsFetchedAt] = useState<string | null>(null);
  const [sectorIndices, setSectorIndices] = useState<Array<{ id: string; name: string; market: 'india' | 'us'; indexSymbol: string; changePct: number | null; available: boolean }>>([]);
  const [calendarEvents, setCalendarEvents] = useState<MarketEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [staleWarning, setStaleWarning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Interactive UI controls
  const [briefExpanded, setBriefExpanded] = useState(true);
  const [briefTab, setBriefTab] = useState<'india' | 'global' | 'crypto'>('india');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSectorFilter, setSelectedSectorFilter] = useState<string>('ALL');
  const [selectedSentimentFilter, setSelectedSentimentFilter] = useState<string>('ALL');
  const [selectedActivityFilter, setSelectedActivityFilter] = useState<string>('ALL');
  const [selectedEventCat, setSelectedEventCat] = useState<NewsEventCategory | 'ALL'>('ALL');
  const [trendingTab, setTrendingTab] = useState<TrendingTabId>('trending');
  const [moverTab, setMoverTab] = useState<MoverTabId>('gainers');
  const [cryptoViewTab, setCryptoViewTab] = useState<'trending' | 'gainers' | 'losers' | 'unusual' | 'discussed' | 'mcap'>('trending');
  const [sectorRange, setSectorRange] = useState<SectorRangeId>('1D');
  const [selectedSectorId, setSelectedSectorId] = useState<string | null>(null);
  const [watchlistBucket, setWatchlistBucket] = useState<'all' | 'india' | 'global' | 'crypto'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('activity');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [selectedDrawerSec, setSelectedDrawerSec] = useState<TrendingSecurity | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alertPrefill, setAlertPrefill] = useState<{ symbol: string; price?: number } | null>(null);
  const [rules, setRules] = useState<AlertRule[]>(() => loadAlertRules());
  const [alertHistory, setAlertHistory] = useState<AlertEvent[]>(() => loadAlertHistory());
  const [mappingOverrides, setMappingOverrides] = useState<MappingOverride[]>(() => loadMappingOverrides());
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [overrideInput, setOverrideInput] = useState('');
  const [expandedClusters, setExpandedClusters] = useState<Set<string>>(new Set());

  const [bookmarks, setBookmarks] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(BOOKMARKS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [customTags, setCustomTags] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_TAGS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [activeTags, setActiveTags] = useState<string[]>([]);

  useEffect(() => {
    try { localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks)); } catch {}
  }, [bookmarks]);
  useEffect(() => {
    try { localStorage.setItem(CUSTOM_TAGS_KEY, JSON.stringify(customTags)); } catch {}
  }, [customTags]);

  const abortRef = useRef<AbortController | null>(null);

  const loadAll = useCallback(
    async (forceRefresh = false) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      setError(null);
      try {
        const extraSyms = watchlistSymbols
          .filter((s) => !s.startsWith('AMFI:'))
          .slice(0, 20)
          .join(',');
        const newsCat: NewsCategory =
          prefs.market === 'india'
            ? 'india'
            : prefs.market === 'crypto'
              ? 'crypto'
              : prefs.market === 'us' || prefs.market === 'global'
                ? 'global'
                : 'all';

        const [intelRes, newsRes] = await Promise.all([
          cachedFetchJson<MarketIntelPayload>(
            `intel:overview:${extraSyms}`,
            `/api/market-intel?mode=overview${extraSyms ? `&symbols=${encodeURIComponent(extraSyms)}` : ''}${forceRefresh ? '&refresh=1' : ''}`,
            { provider: 'market-intel', ttlMs: 180_000, forceRefresh, signal: ctrl.signal },
          ),
          cachedFetchJson<{ items: NewsItem[]; fetchedAt: string }>(
            `news:${newsCat}`,
            `/api/news?category=${newsCat}${forceRefresh ? '&refresh=1' : ''}`,
            { provider: 'news', ttlMs: 300_000, forceRefresh, signal: ctrl.signal },
          ),
        ]);

        if (ctrl.signal.aborted) return;
        setIntel(intelRes.data);
        setRawNews(Array.isArray(newsRes.data?.items) ? newsRes.data.items : []);
        setNewsFetchedAt(newsRes.data?.fetchedAt || null);
        setStaleWarning(intelRes.stale || newsRes.stale);
        onIntelLoaded?.(intelRes.data);
      } catch (err) {
        if (ctrl.signal.aborted) return;
        const msg = err instanceof Error ? err.message : 'Unable to load market intelligence right now.';
        if (/abort/i.test(msg)) return;
        setError(msg);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    },
    [prefs.market, watchlistSymbols, onIntelLoaded],
  );

  // Initial load + visibility-aware polling
  useEffect(() => {
    void loadAll(false);
    const intervalMs = Math.max(60, prefs.refreshSeconds) * 1000;
    const timer = window.setInterval(() => {
      if (isDocumentVisible()) void loadAll(false);
    }, intervalMs);
    return () => {
      window.clearInterval(timer);
      abortRef.current?.abort();
    };
  }, [loadAll, prefs.refreshSeconds]);

  // Lazy fetch sector indices when Sectors or Overview tab needs them
  useEffect(() => {
    if (prefs.subTab !== 'sectors' && prefs.subTab !== 'overview') return;
    let cancelled = false;
    void cachedFetchJson<{ indices: typeof sectorIndices }>(
      `intel:sectors:${sectorRange}`,
      `/api/market-intel?mode=sectors&range=${sectorRange}`,
      { provider: 'market-intel-sectors', ttlMs: 300_000 },
    )
      .then((res) => {
        if (!cancelled && Array.isArray(res.data?.indices)) {
          setSectorIndices(res.data.indices);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [prefs.subTab, sectorRange]);

  // Lazy fetch corporate calendar events when Events or Watchlist tab is active
  useEffect(() => {
    if (prefs.subTab !== 'events' && prefs.subTab !== 'watchlist') return;
    let cancelled = false;
    const syms = watchlistSymbols.filter((s) => !s.startsWith('AMFI:') && !s.endsWith('-USD')).slice(0, 12).join(',');
    void cachedFetchJson<{ items: MarketEventItem[] }>(
      `intel:events:${syms}`,
      `/api/market-intel?mode=events${syms ? `&symbols=${encodeURIComponent(syms)}` : ''}`,
      { provider: 'market-intel-events', ttlMs: 900_000 },
    )
      .then((res) => {
        if (!cancelled && Array.isArray(res.data?.items)) {
          setCalendarEvents(res.data.items);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [prefs.subTab, watchlistSymbols]);

  // Security index enriched with live quotes
  const securityIndex = useMemo(() => {
    const extras = (intel?.quotes || []).map((q) => ({
      symbol: q.symbol,
      name: q.name,
      workspace: q.workspace,
      sector: q.sector,
      aliases: [],
      isCrypto: q.isCrypto,
    }));
    return buildSecurityIndex(extras);
  }, [intel?.quotes]);

  // News Engine 2.0 normalization
  const articles = useMemo<NormalizedNewsArticle[]>(
    () => normalizeNewsItems(rawNews, { index: securityIndex, overrides: mappingOverrides }),
    [rawNews, securityIndex, mappingOverrides],
  );

  // Trending & Activity Scoring
  const allTrending = useMemo<TrendingSecurity[]>(() => {
    if (!intel?.quotes?.length) return [];
    return scoreTrendingSecurities({
      quotes: intel.quotes,
      articles,
    });
  }, [intel?.quotes, articles]);

  const watchSet = useMemo(() => new Set(watchlistSymbols.map((s) => s.toUpperCase())), [watchlistSymbols]);

  // Alert evaluation on fresh data
  useEffect(() => {
    if (!intel?.quotes?.length || rules.length === 0) return;
    const { updatedRules, newEvents } = evaluateAlerts({
      rules,
      existingHistory: alertHistory,
      quotes: intel.quotes,
      trending: allTrending,
      articles,
      watchlistSymbols: watchSet,
    });
    if (newEvents.length > 0) {
      const merged = [...newEvents, ...alertHistory].slice(0, 150);
      setAlertHistory(merged);
      saveAlertHistory(merged);
      setRules(updatedRules);
      saveAlertRules(updatedRules);
      if (prefs.browserNotifications && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const latest = newEvents[0];
        new Notification(`AXIOM Alert: ${latest.ruleLabel}`, { body: latest.message });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intel?.fetchedAt, articles.length]);

  // Filtered universe matching shared Market Filter
  const marketTrending = useMemo(() => {
    return allTrending.filter((t) => {
      if (prefs.minLiquidityVolume > 0 && (t.quote.volume ?? 0) < prefs.minLiquidityVolume) return false;
      switch (prefs.market) {
        case 'india': return t.quote.country === 'IN';
        case 'us': return t.quote.country === 'US';
        case 'global': return t.quote.country === 'US' || t.quote.country === 'GLOBAL';
        case 'crypto': return Boolean(t.quote.isCrypto);
        case 'indices':
        case 'commodities':
          return false;
        default:
          return true;
      }
    });
  }, [allTrending, prefs.market, prefs.minLiquidityVolume]);

  const marketBreadth = useMemo(() => {
    const qList = marketTrending.map((t) => t.quote);
    const label =
      prefs.market === 'india'
        ? intel?.universes.india.label || 'Selected NSE Large-Caps'
        : prefs.market === 'us' || prefs.market === 'global'
          ? intel?.universes.us.label || 'Selected US Large-Caps'
          : prefs.market === 'crypto'
            ? intel?.universes.crypto.label || 'Top Liquid Crypto'
            : `Combined Selected Universe (${qList.length})`;
    return computeMarketBreadth(qList, label);
  }, [marketTrending, prefs.market, intel?.universes]);

  // Build constituent-based sectors + merge official index returns
  const sectorSummaries = useMemo<SectorSummaryItem[]>(() => {
    const groups = new Map<string, TrendingSecurity[]>();
    for (const t of allTrending) {
      if (t.quote.isCrypto) continue;
      const mkt = t.quote.country === 'IN' ? 'india' : 'us';
      if (prefs.market === 'india' && mkt !== 'india') continue;
      if ((prefs.market === 'us' || prefs.market === 'global') && mkt !== 'us') continue;
      const key = `${mkt}:${t.quote.sector}`;
      const list = groups.get(key) || [];
      list.push(t);
      groups.set(key, list);
    }

    const out: SectorSummaryItem[] = [];
    for (const [key, items] of groups.entries()) {
      const [mkt, name] = key.split(':') as ['india' | 'us', string];
      const quotes = items.map((i) => i.quote);
      const advances = quotes.filter((q) => q.changePct > 0.01).length;
      const declines = quotes.filter((q) => q.changePct < -0.01).length;
      const unchanged = quotes.length - advances - declines;
      const avgChange = quotes.reduce((s, q) => s + q.changePct, 0) / quotes.length;
      const rvols = quotes.map((q) => q.relativeVolume).filter((v): v is number => v !== null);
      const avgRvol = rvols.length > 0 ? rvols.reduce((s, v) => s + v, 0) / rvols.length : null;
      const sorted = [...quotes].sort((a, b) => b.changePct - a.changePct);
      const activeSorted = [...quotes].sort((a, b) => (b.relativeVolume ?? -1) - (a.relativeVolume ?? -1));
      const secArticles = articles.filter((a) => !a.isSyndicated && a.sectors.some((s) => s.toLowerCase() === name.toLowerCase()));
      const avgSent =
        secArticles.length > 0
          ? Math.round(secArticles.reduce((s, a) => s + a.sentiment.score, 0) / secArticles.length)
          : null;

      // Try matching official sector index if loaded
      const idxMatch = sectorIndices.find(
        (idx) =>
          idx.market === mkt &&
          idx.available &&
          name.toLowerCase().includes(idx.name.replace(/nifty |us |\([a-z]+\)/gi, '').trim().split(' ')[0].toLowerCase()),
      );

      out.push({
        id: key,
        name,
        market: mkt,
        indexSymbol: idxMatch?.indexSymbol,
        isOfficialIndex: Boolean(idxMatch && idxMatch.changePct !== null),
        methodology: idxMatch && idxMatch.changePct !== null
          ? `Official index (${idxMatch.indexSymbol}) · constituents sample (${quotes.length})`
          : `Equal-weighted sample of ${quotes.length} tracked constituents`,
        constituentCount: quotes.length,
        totalSampleCount: quotes.length,
        changePct: idxMatch && idxMatch.changePct !== null ? idxMatch.changePct : Number(avgChange.toFixed(2)),
        advances,
        declines,
        unchanged,
        relativeVolume: avgRvol !== null ? Number(avgRvol.toFixed(2)) : null,
        avgSentiment: avgSent,
        newsCount: secArticles.length,
        topGainer: sorted[0] ? { symbol: sorted[0].symbol, name: sorted[0].name, changePct: sorted[0].changePct } : null,
        topLoser: sorted.at(-1) ? { symbol: sorted.at(-1)!.symbol, name: sorted.at(-1)!.name, changePct: sorted.at(-1)!.changePct } : null,
        mostActive: activeSorted[0] ? { symbol: activeSorted[0].symbol, name: activeSorted[0].name, relativeVolume: activeSorted[0].relativeVolume, changePct: activeSorted[0].changePct } : null,
        constituents: quotes,
        timestamp: intel?.fetchedAt || new Date().toISOString(),
      });
    }
    return out.sort((a, b) => b.changePct - a.changePct);
  }, [allTrending, articles, prefs.market, sectorIndices, intel?.fetchedAt]);

  const briefs = useMemo(
    () =>
      buildDailyBriefs({
        indicators: intel?.indicators || [],
        trending: allTrending,
        sectors: sectorSummaries,
        articles,
        fetchedAt: intel?.fetchedAt,
      }),
    [intel?.indicators, allTrending, sectorSummaries, articles, intel?.fetchedAt],
  );

  // Market-wide Events (calendar + material news developments)
  const groupedEvents = useMemo(() => {
    const nowMs = Date.now();
    const todayStr = new Date().toISOString().slice(0, 10);
    const merged: MarketEventItem[] = calendarEvents.map((ev) => {
      const evDay = ev.date.slice(0, 10);
      const evMs = Date.parse(ev.date);
      const group: MarketEventItem['group'] =
        evDay === todayStr ? 'today' : evMs > nowMs ? 'upcoming' : 'completed';
      return { ...ev, group };
    });

    // Supplement with material breaking/recent news developments
    for (const art of articles) {
      if (art.isSyndicated || art.dateUncertain) continue;
      const cat = art.eventCategories.find((c) =>
        ['earnings', 'rbi', 'federal_reserve', 'inflation', 'government_policy', 'regulatory', 'dividend', 'stock_split', 'bonus_issue', 'buyback', 'crypto'].includes(c),
      );
      if (!cat) continue;
      const mappedCat: MarketEventItem['category'] =
        cat === 'government_policy' ? 'budget' : cat === 'crypto' ? 'crypto_protocol' : (cat as MarketEventItem['category']);
      const ageHours = (nowMs - art.publishedAtMs) / 3_600_000;
      const group: MarketEventItem['group'] =
        ageHours <= 6 ? 'just_announced' : art.publishedAt.slice(0, 10) === todayStr ? 'today' : 'completed';
      merged.push({
        id: `news-ev-${art.id}`,
        title: art.title,
        category: mappedCat,
        group,
        date: art.publishedAt,
        timezone: 'UTC',
        source: art.source,
        sourceUrl: art.url,
        isConfirmed: art.sourceTier === 'primary' && !art.sentiment.hasUncertainty,
        affectedSymbols: art.securities.map((s) => s.symbol),
        market: art.market,
        detail: art.sentiment.drivers[0],
      });
    }

    const filtered = merged.filter((e) => {
      if (prefs.market === 'india') return e.market === 'india';
      if (prefs.market === 'crypto') return e.market === 'crypto';
      if (prefs.market === 'us' || prefs.market === 'global') return e.market === 'us' || e.market === 'global';
      return true;
    });

    return {
      just_announced: filtered.filter((e) => e.group === 'just_announced').slice(0, 8),
      today: filtered.filter((e) => e.group === 'today').slice(0, 10),
      upcoming: filtered.filter((e) => e.group === 'upcoming').slice(0, 12),
      completed: filtered.filter((e) => e.group === 'completed').slice(0, 10),
    };
  }, [calendarEvents, articles, prefs.market]);

  // Filtered news
  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const nowMs = Date.now();
    const maxAgeMs =
      prefs.timeRange === '24H' ? 24 * 3_600_000 : prefs.timeRange === '7D' ? 7 * 86_400_000 : prefs.timeRange === '30D' ? 30 * 86_400_000 : null;

    return articles.filter((a) => {
      if (prefs.market === 'india' && a.market !== 'india') return false;
      if (prefs.market === 'crypto' && a.market !== 'crypto') return false;
      if ((prefs.market === 'us' || prefs.market === 'global') && a.market === 'india') return false;
      if (prefs.market === 'commodities' && a.assetClass !== 'commodity') return false;
      if (maxAgeMs && !a.dateUncertain && nowMs - a.publishedAtMs > maxAgeMs) return false;
      if (selectedEventCat !== 'ALL' && !a.eventCategories.includes(selectedEventCat)) return false;
      if (selectedSentimentFilter !== 'ALL' && a.sentiment.label !== selectedSentimentFilter) return false;
      if (activeTags.length > 0) {
        const hay = `${a.title} ${a.description} ${a.source} ${a.securities.map((s) => s.symbol).join(' ')}`.toLowerCase();
        if (!activeTags.some((tag) => hay.includes(tag.toLowerCase()))) return false;
      }
      if (q) {
        const hay = `${a.title} ${a.description} ${a.source} ${a.securities.map((s) => `${s.symbol} ${s.name}`).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [articles, prefs.market, prefs.timeRange, selectedEventCat, selectedSentimentFilter, activeTags, searchQuery]);

  // Primary articles + cluster map for deduplication display
  const { primaryArticles, clusterMembers } = useMemo(() => {
    const members = new Map<string, NormalizedNewsArticle[]>();
    const primaries: NormalizedNewsArticle[] = [];
    for (const a of filteredArticles) {
      if (a.isSyndicated) {
        const list = members.get(a.clusterId) || [];
        list.push(a);
        members.set(a.clusterId, list);
      } else {
        primaries.push(a);
      }
    }
    return { primaryArticles: primaries, clusterMembers: members };
  }, [filteredArticles]);

  // Trending table filtering & sorting
  const trendingRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = marketTrending.filter((t) => {
      if (trendingTab === 'positive' && t.quote.changePct <= 0) return false;
      if (trendingTab === 'negative' && t.quote.changePct >= 0) return false;
      if (trendingTab === 'volume' && (t.quote.relativeVolume === null || t.quote.relativeVolume < 1.5)) return false;
      if (trendingTab === 'news' && t.independentSources < 1) return false;
      if (trendingTab === 'breaking' && t.breakingCount < 1) return false;
      if (trendingTab === 'high52' && !t.isNear52wHigh) return false;
      if (trendingTab === 'low52' && !t.isNear52wLow) return false;
      if (selectedSectorFilter !== 'ALL' && t.quote.sector !== selectedSectorFilter) return false;
      if (selectedSentimentFilter !== 'ALL' && t.sentimentLabel !== selectedSentimentFilter) return false;
      if (selectedActivityFilter !== 'ALL' && t.activityLabel !== selectedActivityFilter) return false;
      if (q && !`${t.quote.name} ${t.quote.symbol} ${t.quote.sector}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortKey) {
        case 'rank': return (a.rank - b.rank) * mult;
        case 'name': return a.quote.name.localeCompare(b.quote.name) * mult;
        case 'price': return (a.quote.price - b.quote.price) * mult;
        case 'change': return (a.quote.changePct - b.quote.changePct) * mult;
        case 'rvol': return ((a.quote.relativeVolume ?? -1) - (b.quote.relativeVolume ?? -1)) * mult;
        case 'news': return (a.newsCount - b.newsCount) * mult;
        case 'sentiment': return ((a.sentimentScore ?? -999) - (b.sentimentScore ?? -999)) * mult;
        case 'confidence': return (a.confidence - b.confidence) * mult;
        case 'activity':
        default:
          return ((a.activityScore ?? -1) - (b.activityScore ?? -1)) * mult;
      }
    });
  }, [marketTrending, trendingTab, selectedSectorFilter, selectedSentimentFilter, selectedActivityFilter, searchQuery, sortKey, sortDir]);

  // Movers computation
  const moverRows = useMemo(() => {
    const base = [...marketTrending];
    switch (moverTab) {
      case 'losers': return base.sort((a, b) => a.quote.changePct - b.quote.changePct).slice(0, 15);
      case 'volume': return base.sort((a, b) => (b.quote.volume ?? -1) - (a.quote.volume ?? -1)).slice(0, 15);
      case 'turnover': return base.sort((a, b) => (b.quote.turnover ?? -1) - (a.quote.turnover ?? -1)).slice(0, 15);
      case 'unusual': return base.filter((t) => (t.quote.relativeVolume ?? 0) >= 1.5).sort((a, b) => (b.quote.relativeVolume ?? 0) - (a.quote.relativeVolume ?? 0)).slice(0, 15);
      case 'gap_up': return base.filter((t) => (t.quote.gapPct ?? 0) > 0).sort((a, b) => (b.quote.gapPct ?? 0) - (a.quote.gapPct ?? 0)).slice(0, 15);
      case 'gap_down': return base.filter((t) => (t.quote.gapPct ?? 0) < 0).sort((a, b) => (a.quote.gapPct ?? 0) - (b.quote.gapPct ?? 0)).slice(0, 15);
      case 'reversal': return base.filter((t) => t.quote.intradayReversalPct !== null).sort((a, b) => Math.abs(b.quote.intradayReversalPct ?? 0) - Math.abs(a.quote.intradayReversalPct ?? 0)).slice(0, 15);
      case 'high52': return base.filter((t) => t.isNear52wHigh).sort((a, b) => b.quote.changePct - a.quote.changePct).slice(0, 15);
      case 'low52': return base.filter((t) => t.isNear52wLow).sort((a, b) => a.quote.changePct - b.quote.changePct).slice(0, 15);
      case 'outperform': return base.filter((t) => t.benchmarkRelativePp !== null).sort((a, b) => (b.benchmarkRelativePp ?? 0) - (a.benchmarkRelativePp ?? 0)).slice(0, 15);
      case 'underperform': return base.filter((t) => t.benchmarkRelativePp !== null).sort((a, b) => (a.benchmarkRelativePp ?? 0) - (b.benchmarkRelativePp ?? 0)).slice(0, 15);
      case 'gainers':
      default:
        return base.sort((a, b) => b.quote.changePct - a.quote.changePct).slice(0, 15);
    }
  }, [marketTrending, moverTab]);

  // Visible snapshot indicators respecting market filter
  const visibleIndicators = useMemo(() => {
    const list = intel?.indicators || [];
    if (prefs.market === 'india') return list.filter((i) => i.group === 'india' || i.group === 'fx');
    if (prefs.market === 'us' || prefs.market === 'global') return list.filter((i) => i.group === 'us' || i.group === 'fx');
    if (prefs.market === 'crypto') return list.filter((i) => i.group === 'crypto');
    if (prefs.market === 'indices') return list.filter((i) => i.workspace === 'index');
    if (prefs.market === 'commodities') return list.filter((i) => i.group === 'commodities' || i.group === 'fx');
    return list;
  }, [intel?.indicators, prefs.market]);

  const availableSectors = useMemo(
    () => Array.from(new Set(marketTrending.map((t) => t.quote.sector))).sort(),
    [marketTrending],
  );

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(k);
      setSortDir(k === 'rank' || k === 'name' ? 'asc' : 'desc');
    }
  };

  const unreadAlerts = alertHistory.filter((a) => !a.read).length;
  const activeBrief = briefs.find((b) => b.id === briefTab) || briefs[0];
  const selectedSector = sectorSummaries.find((s) => s.id === selectedSectorId) || null;
  const showCol = (id: string) => prefs.visibleColumns.includes(id);

  // Watchlist bucket selection
  const activeWatchSyms = useMemo(() => {
    const src =
      watchlistBucket === 'india'
        ? indianWatchlist
        : watchlistBucket === 'global'
          ? globalWatchlist
          : watchlistBucket === 'crypto'
            ? cryptoWatchlist
            : watchlistSymbols;
    return new Set(src.map((s) => s.toUpperCase()));
  }, [watchlistBucket, indianWatchlist, globalWatchlist, cryptoWatchlist, watchlistSymbols]);

  const watchlistNews = useMemo(
    () => primaryArticles.filter((a) => a.securities.some((s) => activeWatchSyms.has(s.symbol))),
    [primaryArticles, activeWatchSyms],
  );
  const watchlistSecurities = useMemo(
    () => allTrending.filter((t) => activeWatchSyms.has(t.quote.symbol)),
    [allTrending, activeWatchSyms],
  );

  const handleSaveOverride = (articleId: string) => {
    const raw = overrideInput.trim().toUpperCase();
    if (!raw) return;
    const isCrypto = raw.endsWith('-USD');
    const isIn = raw.endsWith('.NS') || raw.endsWith('.BO');
    const next = saveMappingOverride({
      articleId,
      addSymbols: [{ symbol: raw, name: raw, workspace: isCrypto ? 'crypto' : isIn ? 'indian_stocks' : 'global_stocks' }],
      updatedAt: new Date().toISOString(),
    });
    setMappingOverrides(next);
    setOverrideInput('');
    setEditingArticleId(null);
  };

  const handleRemoveMapping = (articleId: string, sym: string) => {
    const existing = mappingOverrides.find((o) => o.articleId === articleId);
    const next = saveMappingOverride({
      articleId,
      addSymbols: existing?.addSymbols || [],
      removeSymbols: Array.from(new Set([...(existing?.removeSymbols || []), sym.toUpperCase()])),
      updatedAt: new Date().toISOString(),
    });
    setMappingOverrides(next);
  };

  const pinTag = (raw: string) => {
    const clean = raw.trim().replace(/^#+/, '');
    if (!clean) return;
    if (!customTags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setCustomTags((prev) => [...prev, clean]);
    }
    setActiveTags((prev) => (prev.some((t) => t.toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean]));
    setSearchQuery('');
  };

  const cryptoRows = useMemo(() => {
    const c = allTrending.filter((t) => t.quote.isCrypto);
    switch (cryptoViewTab) {
      case 'gainers': return [...c].sort((a, b) => b.quote.changePct - a.quote.changePct);
      case 'losers': return [...c].sort((a, b) => a.quote.changePct - b.quote.changePct);
      case 'unusual': return [...c].sort((a, b) => (b.quote.relativeVolume ?? -1) - (a.quote.relativeVolume ?? -1));
      case 'discussed': return [...c].sort((a, b) => b.independentSources - a.independentSources);
      case 'mcap': return [...c].sort((a, b) => (b.quote.marketCap ?? -1) - (a.quote.marketCap ?? -1));
      default: return c;
    }
  }, [allTrending, cryptoViewTab]);

  return (
    <div className="mx-auto max-w-[1760px] space-y-3 pb-8">
      {/* Top Command Header */}
      <section className="axiom-card space-y-3 rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <Activity className="h-4 w-4 text-[var(--ink-primary)]" />
            <h1 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
              Ticker · Market Intelligence
            </h1>
            {staleWarning ? (
              <span className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold" style={{ borderColor: '#D97706', color: '#B45309', backgroundColor: 'rgba(217,119,6,0.1)' }}>
                Cached / Stale
              </span>
            ) : null}
            {intel?.fetchedAt ? (
              <span className="hidden font-mono text-[10.5px] text-[var(--ink-muted)] sm:inline">
                Delayed quotes · {formatMarketTimestamp(intel.fetchedAt)}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => updatePrefs({ currencyDisplay: prefs.currencyDisplay === 'INR' ? 'USD' : 'INR' })}
              className="inline-flex h-8 items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 font-mono text-[11px] font-bold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              title="Toggle display currency"
            >
              {prefs.currencyDisplay}
            </button>
            <button
              type="button"
              onClick={() => updatePrefs({ strip: { ...prefs.strip, enabled: !prefs.strip.enabled } })}
              className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-xs font-semibold ${
                prefs.strip.enabled
                  ? 'border-[var(--accent-solid-bg)] bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
              title="Toggle global ticker strip"
            >
              Strip
            </button>
            <button
              type="button"
              onClick={() => {
                setAlertPrefill(null);
                setAlertsOpen(true);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Bell className="h-3.5 w-3.5" />
              <span>Alerts{unreadAlerts > 0 ? ` (${unreadAlerts})` : ''}</span>
            </button>
            <button
              type="button"
              onClick={() => void loadAll(true)}
              disabled={loading}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent-solid-bg)] px-3 text-xs font-bold text-[var(--accent-solid-ink)] hover:opacity-90 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div
          role="tablist"
          aria-label="Ticker Sections"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar border-y border-[var(--border-hairline)] py-2"
        >
          {SUB_TABS.map((t) => {
            const active = prefs.subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => updatePrefs({ subTab: t.id })}
                className={`relative shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'text-[var(--accent-solid-ink)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="ticker-subtab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-lg bg-[var(--accent-solid-bg)]"
                  />
                ) : null}
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Shared Market & Time Filters */}
        <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-1">
            {MARKET_FILTERS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => updatePrefs({ market: m.id })}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  prefs.market === m.id
                    ? 'border-[var(--accent-solid-bg)] bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {TIME_FILTERS.map((tf) => (
              <button
                key={tf.id}
                type="button"
                disabled={!tf.enabled}
                title={tf.title}
                onClick={() => tf.enabled && updatePrefs({ timeRange: tf.id })}
                className={`rounded-md border px-2 py-1 font-mono text-[10.5px] font-semibold ${
                  prefs.timeRange === tf.id
                    ? 'border-[var(--accent-solid-bg)] bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                {tf.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {error ? (
        <div className="rounded-2xl border border-dashed p-4 text-xs" style={{ borderColor: 'var(--neg-color)', backgroundColor: 'var(--neg-bg)', color: 'var(--ink-primary)' }}>
          {error}
        </div>
      ) : null}

      {/* Market Snapshot Strip (Visible on Overview) */}
      {prefs.subTab === 'overview' ? (
        <>
          <section className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
            {loading && !intel
              ? Array.from({ length: 8 }, (_, i) => (
                  <div key={i} className="axiom-card h-24 w-[176px] shrink-0 animate-pulse rounded-2xl p-3" />
                ))
              : visibleIndicators.map((ind) => {
                  const style = toneStyle(ind.changePct);
                  return (
                    <button
                      key={ind.id}
                      type="button"
                      disabled={!ind.isAvailable}
                      onClick={() => {
                        if (ind.workspace === 'crypto' || ind.workspace === 'index' || ind.workspace === 'commodity' || ind.workspace === 'fx') {
                          const match = allTrending.find((t) => t.quote.symbol === ind.symbol);
                          if (match) setSelectedDrawerSec(match);
                          else if (ind.workspace === 'crypto') onNavigateToAsset(ind.symbol, true);
                        }
                      }}
                      className="axiom-card flex w-[204px] shrink-0 flex-col justify-between rounded-2xl p-3 text-left transition-colors hover:border-[var(--border-strong)] disabled:opacity-65"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-[11px] font-semibold text-[var(--ink-secondary)]">
                          {ind.name}
                        </span>
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: statusDotColor(ind.marketStatus) }}
                          title={ind.marketStatusLabel}
                        />
                      </div>
                      <div className="my-1 flex items-end justify-between gap-2">
                        <div className="min-w-0 font-mono">
                          <div className="truncate text-sm font-bold tabular-nums text-[var(--ink-primary)]">
                            {ind.isAvailable
                              ? ind.group === 'crypto'
                                ? formatQuotePrice(ind.price, ind.currencySymbol, prefs.currencyDisplay, ind.currency, intel?.usdToInr)
                                : formatQuotePrice(ind.price, ind.currencySymbol)
                              : 'Unavailable'}
                          </div>
                          <div className="truncate text-[10.5px] font-semibold tabular-nums" style={{ color: style.color }}>
                            {ind.isAvailable ? formatSignedPct(ind.changePct) : '—'}
                          </div>
                        </div>
                        <CompactSparkline
                          points={ind.sparkline}
                          positive={(ind.changePct ?? 0) >= 0}
                          width={38}
                          height={20}
                        />
                      </div>
                      <div className="truncate font-mono text-[9.5px] text-[var(--ink-muted)]">
                        {ind.marketStatusLabel}
                        {ind.marketTime ? ` · ${formatMarketTimestamp(ind.marketTime, ind.exchangeTimezone)}` : ''}
                      </div>
                    </button>
                  );
                })}
            {/* Global Crypto MCap & BTC Dominance when available */}
            {intel?.cryptoGlobal && (prefs.market === 'all' || prefs.market === 'crypto') ? (
              <div className="axiom-card flex w-[184px] shrink-0 flex-col justify-between rounded-2xl p-3 text-left">
                <div className="text-[11px] font-semibold text-[var(--ink-secondary)]">Crypto Global</div>
                {intel.cryptoGlobal.available ? (
                  <div className="font-mono">
                    <div className="text-sm font-bold tabular-nums text-[var(--ink-primary)]">
                      {formatCompactNumber(intel.cryptoGlobal.totalMarketCapUsd, '$')}
                    </div>
                    <div className="text-[10.5px] text-[var(--ink-secondary)]">
                      BTC Dom: {intel.cryptoGlobal.btcDominancePct?.toFixed(1) ?? '—'}%
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] text-[var(--ink-muted)]">Market cap / dominance unavailable</div>
                )}
                <div className="font-mono text-[9.5px] text-[var(--ink-muted)]">{intel.cryptoGlobal.source}</div>
              </div>
            ) : null}
          </section>

          {/* Market Pulse Breadth Bar + Daily Market Brief */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,38fr)_minmax(0,62fr)]">
            <section className="axiom-card space-y-2.5 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--ink-primary)]">
                  Market Pulse
                </h2>
                <span className="truncate font-mono text-[10px] text-[var(--ink-muted)]">
                  {marketBreadth.universeLabel}
                </span>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-2)]">
                <div style={{ width: `${(marketBreadth.advances / Math.max(1, marketBreadth.total)) * 100}%`, backgroundColor: 'var(--pos-color)' }} />
                <div style={{ width: `${(marketBreadth.unchanged / Math.max(1, marketBreadth.total)) * 100}%`, backgroundColor: '#64748B' }} />
                <div style={{ width: `${(marketBreadth.declines / Math.max(1, marketBreadth.total)) * 100}%`, backgroundColor: 'var(--neg-color)' }} />
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                <div>
                  <span className="block text-[9.5px] uppercase text-[var(--ink-muted)]">Advances</span>
                  <strong style={{ color: 'var(--pos-ink)' }}>{marketBreadth.advances}</strong>
                </div>
                <div>
                  <span className="block text-[9.5px] uppercase text-[var(--ink-muted)]">Declines</span>
                  <strong style={{ color: 'var(--neg-ink)' }}>{marketBreadth.declines}</strong>
                </div>
                <div>
                  <span className="block text-[9.5px] uppercase text-[var(--ink-muted)]">Unchanged</span>
                  <strong className="text-[var(--ink-primary)]">{marketBreadth.unchanged}</strong>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-[var(--border-hairline)] pt-2 font-mono text-[10.5px] text-[var(--ink-secondary)]">
                <div>A/D Ratio: <strong className="text-[var(--ink-primary)]">{marketBreadth.adRatio?.toFixed(2) ?? '—'}</strong></div>
                <div>Adv %: <strong className="text-[var(--ink-primary)]">{marketBreadth.advancePct.toFixed(1)}%</strong></div>
                <div>Unusual Vol: <strong className="text-[var(--ink-primary)]">{marketBreadth.unusualVolumeCount}</strong></div>
                <div>52W H/L: <strong className="text-[var(--ink-primary)]">{marketBreadth.highs52w} / {marketBreadth.lows52w}</strong></div>
                {prefs.market !== 'crypto' && sectorSummaries[0] ? (
                  <div className="col-span-2 truncate">
                    Strongest: <strong style={{ color: 'var(--pos-ink)' }}>{sectorSummaries[0].name}</strong> ({formatSignedPct(sectorSummaries[0].changePct)})
                  </div>
                ) : null}
                {prefs.market !== 'crypto' && sectorSummaries.length > 1 ? (
                  <div className="col-span-2 truncate">
                    Weakest: <strong style={{ color: 'var(--neg-ink)' }}>{sectorSummaries.at(-1)!.name}</strong> ({formatSignedPct(sectorSummaries.at(-1)!.changePct)})
                  </div>
                ) : null}
              </div>
            </section>

            <section className="axiom-card rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setBriefExpanded((e) => !e)}
                    className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--ink-primary)]"
                  >
                    Daily Market Brief
                    {briefExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                  <div className="flex items-center gap-1">
                    {(['india', 'global', 'crypto'] as const).map((bid) => (
                      <button
                        key={bid}
                        type="button"
                        onClick={() => setBriefTab(bid)}
                        className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold capitalize ${
                          briefTab === bid
                            ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                            : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        {bid}
                      </button>
                    ))}
                  </div>
                </div>
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                  {activeBrief?.freshnessLabel} · Rule-based
                </span>
              </div>
              {activeBrief && briefExpanded ? (
                <ul className="mt-2.5 space-y-1.5 text-xs">
                  {activeBrief.items.map((it) => (
                    <li key={it.id} className="flex items-start gap-2 leading-snug">
                      <span className="mt-0.5 shrink-0 font-mono text-[10px] font-bold uppercase text-[var(--ink-muted)]">
                        {it.label}:
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (it.linkSymbol) {
                            const found = allTrending.find((t) => t.quote.symbol === it.linkSymbol);
                            if (found) setSelectedDrawerSec(found);
                          } else if (it.linkUrl) {
                            window.open(it.linkUrl, '_blank', 'noopener,noreferrer');
                          } else if (it.targetTab) {
                            updatePrefs({ subTab: it.targetTab });
                          }
                        }}
                        className="text-left text-[var(--ink-primary)] hover:underline"
                      >
                        {it.text}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : activeBrief ? (
                <p className="mt-2 text-xs text-[var(--ink-secondary)]">{activeBrief.headline}</p>
              ) : null}
            </section>
          </div>

          {/* Dedicated Crypto Sub-view banner when Crypto market selected */}
          {prefs.market === 'crypto' ? (
            <section className="axiom-card rounded-2xl p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
                  Cryptocurrency Intelligence · 24/7 Market
                </h2>
                <div className="flex flex-wrap gap-1">
                  {([
                    ['trending', 'Trending Crypto'],
                    ['gainers', 'Top Gainers'],
                    ['losers', 'Top Losers'],
                    ['unusual', 'Unusual Activity'],
                    ['discussed', 'Most Discussed'],
                    ['mcap', 'Market Cap Leaders'],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCryptoViewTab(id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                        cryptoViewTab === id
                          ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                          : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mb-2 text-[11px] text-[var(--ink-muted)]">
                Crypto returns reflect continuous 24h windows and are scored independently from equity exchange sessions.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono tabular-nums">
                  <thead className="border-b border-[var(--border-hairline)] text-[10px] uppercase text-[var(--ink-muted)]">
                    <tr>
                      <th className="py-2 pr-3">Token</th>
                      <th className="py-2 pr-3 text-right">Price ({prefs.currencyDisplay})</th>
                      <th className="py-2 pr-3 text-right">24h %</th>
                      <th className="py-2 pr-3 text-right">MCap</th>
                      <th className="py-2 pr-3 text-right">24h Vol</th>
                      <th className="py-2 pr-3 text-right">Activity</th>
                      <th className="py-2 text-right">Stablecoin Dev</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {cryptoRows.slice(0, 12).map((t) => (
                      <tr
                        key={t.quote.symbol}
                        onClick={() => setSelectedDrawerSec(t)}
                        className="cursor-pointer hover:bg-[var(--bg-hover)]"
                      >
                        <td className="py-2 pr-3 font-sans font-semibold text-[var(--ink-primary)]">
                          {t.quote.name}{' '}
                          <span className="font-mono text-[10px] text-[var(--ink-muted)]">{t.quote.symbol}</span>
                        </td>
                        <td className="py-2 pr-3 text-right">
                          {formatQuotePrice(t.quote.price, t.quote.currencySymbol, prefs.currencyDisplay, t.quote.currency, t.quote.usdToInr)}
                        </td>
                        <td className="py-2 pr-3 text-right font-semibold" style={{ color: toneStyle(t.quote.changePct).color }}>
                          {formatSignedPct(t.quote.changePct)}
                        </td>
                        <td className="py-2 pr-3 text-right text-[var(--ink-secondary)]">{formatCompactNumber(t.quote.marketCap, '$')}</td>
                        <td className="py-2 pr-3 text-right text-[var(--ink-secondary)]">{formatCompactNumber(t.quote.volume, '$')}</td>
                        <td className="py-2 pr-3 text-right">{t.activityScore ?? '—'}</td>
                        <td className="py-2 text-right text-[var(--ink-muted)]">
                          {t.quote.isStablecoin && t.quote.stablecoinDeviationPct != null
                            ? `${t.quote.stablecoinDeviationPct >= 0 ? '+' : ''}${t.quote.stablecoinDeviationPct.toFixed(3)}%`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {/* Overview Main Split: Trending Securities + Contextual Wire */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,62fr)_minmax(300px,38fr)] lg:items-start">
            <section className="axiom-card overflow-hidden rounded-2xl">
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
                  High-Activity Securities ({marketTrending.slice(0, 10).length})
                </h2>
                <button
                  type="button"
                  onClick={() => updatePrefs({ subTab: 'trending' })}
                  className="text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  Full table →
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono tabular-nums">
                  <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[10px] uppercase text-[var(--ink-muted)]">
                    <tr>
                      <th className="whitespace-nowrap px-3 py-2">#</th>
                      <th className="whitespace-nowrap px-3 py-2 font-sans">Instrument</th>
                      <th className="whitespace-nowrap px-3 py-2 text-right">Price</th>
                      <th className="whitespace-nowrap px-3 py-2 text-right">Chg %</th>
                      <th className="whitespace-nowrap px-3 py-2 text-right">Activity</th>
                      <th className="whitespace-nowrap px-3 py-2">Sentiment</th>
                      <th className="whitespace-nowrap px-3 py-2 text-right">Trend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {marketTrending.slice(0, 10).map((t) => (
                      <tr
                        key={t.quote.symbol}
                        onClick={() => setSelectedDrawerSec(t)}
                        className="cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                      >
                        <td className="px-3 py-2.5 text-[var(--ink-muted)]">{t.rank}</td>
                        <td className="px-3 py-2.5 font-sans">
                          <div className="font-semibold text-[var(--ink-primary)]">{t.quote.name}</div>
                          <div className="truncate max-w-[200px] text-[10px] text-[var(--ink-muted)]">
                            {t.primaryCatalyst}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right text-[var(--ink-primary)]">
                          {formatQuotePrice(t.quote.price, t.quote.currencySymbol, prefs.currencyDisplay, t.quote.currency, t.quote.usdToInr)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold" style={{ color: toneStyle(t.quote.changePct).color }}>
                          {formatSignedPct(t.quote.changePct)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-[var(--ink-primary)]">
                          {t.activityScore !== null ? `${t.activityScore}` : '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className="inline-block rounded-full border px-2 py-0.5 font-sans text-[10px] font-semibold whitespace-nowrap"
                            style={{
                              color: sentimentStyle(t.sentimentLabel).color,
                              backgroundColor: sentimentStyle(t.sentimentLabel).bg,
                              borderColor: sentimentStyle(t.sentimentLabel).border,
                            }}
                          >
                            {t.sentimentLabel}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex justify-end">
                            <CompactSparkline points={t.quote.sparkline} positive={t.quote.changePct >= 0} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {marketTrending.length === 0 ? (
                <p className="p-6 text-center text-xs text-[var(--ink-muted)]">
                  {prefs.market === 'indices' || prefs.market === 'commodities'
                    ? 'Switch to All Markets, India, US, or Cryptocurrency to inspect individual security activity rankings.'
                    : loading
                      ? 'Loading live market universe…'
                      : 'No market quotes available for this filter.'}
                </p>
              ) : null}
            </section>

            {/* Secondary News Feed */}
            <section className="axiom-card space-y-2 rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <h2 className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
                  <Newspaper className="h-3.5 w-3.5" />
                  Latest Wire ({primaryArticles.length})
                </h2>
                <button
                  type="button"
                  onClick={() => updatePrefs({ subTab: 'news' })}
                  className="text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  All news →
                </button>
              </div>
              <div className="divide-y divide-[var(--border-hairline)]">
                {primaryArticles.slice(0, 8).map((art) => (
                  <article key={art.id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--ink-muted)]">
                      <span className="truncate">
                        {art.isBreaking ? 'BREAKING · ' : ''}
                        {art.source} · {formatMarketTimestamp(art.publishedAt)}
                      </span>
                      <span style={{ color: sentimentStyle(art.sentiment.label).color }} className="shrink-0 font-semibold">
                        {art.sentiment.label}
                      </span>
                    </div>
                    <a
                      href={art.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 block font-semibold leading-snug text-[var(--ink-primary)] hover:underline"
                    >
                      {art.title}
                    </a>
                    {art.securities.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {art.securities.slice(0, 3).map((s) => (
                          <button
                            key={s.symbol}
                            type="button"
                            onClick={() => {
                              const found = allTrending.find((t) => t.quote.symbol === s.symbol);
                              if (found) setSelectedDrawerSec(found);
                              else onNavigateToAsset(s.symbol, true);
                            }}
                            className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)] hover:border-[var(--ink-primary)]"
                          >
                            {s.symbol}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            </section>
          </div>
        </>
      ) : null}

      {/* NEWS TAB */}
      {prefs.subTab === 'news' ? (
        <section className="space-y-3">
          <div className="axiom-card flex flex-col gap-2.5 rounded-2xl p-3.5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={selectedEventCat}
                onChange={(e) => setSelectedEventCat(e.target.value as NewsEventCategory | 'ALL')}
                className="h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--ink-primary)]"
              >
                <option value="ALL">All Event Categories</option>
                <option value="earnings">Earnings</option>
                <option value="corporate_announcement">Corporate Announcements</option>
                <option value="mergers_acquisitions">M&amp;A</option>
                <option value="rbi">RBI Updates</option>
                <option value="federal_reserve">Federal Reserve</option>
                <option value="interest_rates">Interest Rates</option>
                <option value="inflation">Inflation</option>
                <option value="regulatory">Regulatory</option>
                <option value="government_policy">Government Policy</option>
                <option value="buyback">Buybacks</option>
                <option value="dividend">Dividends</option>
                <option value="stock_split">Stock Splits</option>
                <option value="bonus_issue">Bonus Issues</option>
                <option value="ipo">IPO Developments</option>
                <option value="credit_rating">Credit Ratings</option>
                <option value="management_change">Management Changes</option>
                <option value="leadership_resignation">Leadership Resignations</option>
                <option value="legal">Legal Proceedings</option>
                <option value="crypto">Cryptocurrency</option>
                <option value="geopolitical">Geopolitical</option>
                <option value="commodity">Commodities</option>
              </select>
              <select
                value={selectedSentimentFilter}
                onChange={(e) => setSelectedSentimentFilter(e.target.value)}
                className="h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--ink-primary)]"
              >
                <option value="ALL">All Sentiment</option>
                <option value="Strongly Positive">Strongly Positive</option>
                <option value="Positive">Positive</option>
                <option value="Neutral">Neutral</option>
                <option value="Negative">Negative</option>
                <option value="Strongly Negative">Strongly Negative</option>
                <option value="Mixed">Mixed</option>
                <option value="Uncertain">Uncertain</option>
              </select>
              {customTags.map((tag) => {
                const active = activeTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setActiveTags((prev) => (active ? prev.filter((t) => t !== tag) : [...prev, tag]))
                    }
                    className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 font-mono text-[11px] font-semibold ${
                      active
                        ? 'border-[var(--accent-solid-bg)] bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    <Hash className="h-3 w-3" />
                    {tag}
                  </button>
                );
              })}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                pinTag(searchQuery);
              }}
              className="flex items-center gap-1.5"
            >
              <div className="relative flex-1 sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search or pin tag (RBI, AI)..."
                  className="h-8 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-2 text-xs text-[var(--ink-primary)]"
                />
              </div>
              <button
                type="submit"
                disabled={!searchQuery.trim()}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--accent-solid-bg)] px-2.5 text-xs font-bold text-[var(--accent-solid-ink)] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                Pin
              </button>
            </form>
          </div>

          <div className="text-[11px] text-[var(--ink-muted)]">
            Showing {primaryArticles.length} deduplicated story clusters ({filteredArticles.length} total articles) · Deterministic rule-based sentiment &amp; multi-category classification · {newsFetchedAt ? `Retrieved ${formatMarketTimestamp(newsFetchedAt)}` : ''}
          </div>

          <div className="space-y-2.5">
            {primaryArticles.map((art) => {
              const dupes = clusterMembers.get(art.clusterId) || [];
              const expanded = expandedClusters.has(art.clusterId);
              const bookmarked = bookmarks.includes(art.id);
              return (
                <article key={art.id} className="axiom-card rounded-2xl p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                      {art.isBreaking ? (
                        <span className="rounded bg-[var(--neg-bg)] px-1.5 py-0.5 font-bold" style={{ color: 'var(--neg-ink)' }}>
                          BREAKING
                        </span>
                      ) : null}
                      <span className="font-semibold text-[var(--ink-primary)]">{art.source}</span>
                      <span className="text-[var(--ink-muted)]">Q:{art.sourceQuality}</span>
                      <span className="text-[var(--ink-muted)]">· {art.dateUncertain ? 'Date uncertain' : formatMarketTimestamp(art.publishedAt)}</span>
                      <span
                        className="rounded-full border px-2 py-0.5 font-semibold"
                        style={{
                          color: sentimentStyle(art.sentiment.label).color,
                          backgroundColor: sentimentStyle(art.sentiment.label).bg,
                          borderColor: sentimentStyle(art.sentiment.label).border,
                        }}
                      >
                        {art.sentiment.label} ({art.sentiment.score >= 0 ? '+' : ''}{art.sentiment.score})
                      </span>
                      {art.sentiment.isOpinionOrForecast ? (
                        <span className="text-[var(--ink-muted)]">Opinion/Forecast</span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      aria-label="Bookmark story"
                      onClick={() =>
                        setBookmarks((prev) => (bookmarked ? prev.filter((x) => x !== art.id) : [art.id, ...prev]))
                      }
                      className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                    >
                      <Bookmark className="h-3.5 w-3.5" fill={bookmarked ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  <a
                    href={art.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 block text-sm font-bold leading-snug text-[var(--ink-primary)] hover:underline"
                  >
                    {art.title}
                  </a>
                  {art.description ? (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {art.description}
                    </p>
                  ) : null}

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {art.eventCategories.slice(0, 3).map((cat) => (
                      <span key={cat} className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                        {cat.replace(/_/g, ' ')}
                      </span>
                    ))}
                    {art.securities.map((sec) => (
                      <span key={sec.symbol} className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-primary)]">
                        <button
                          type="button"
                          onClick={() => {
                            const found = allTrending.find((t) => t.quote.symbol === sec.symbol);
                            if (found) setSelectedDrawerSec(found);
                            else onNavigateToAsset(sec.symbol, true);
                          }}
                          title={`${sec.reason} (${sec.confidence}% confidence)`}
                        >
                          {sec.symbol} ({sec.relevance})
                        </button>
                        {editingArticleId === art.id ? (
                          <button type="button" onClick={() => handleRemoveMapping(art.id, sec.symbol)} aria-label={`Remove ${sec.symbol}`}>
                            <X className="h-2.5 w-2.5" />
                          </button>
                        ) : null}
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={() => setEditingArticleId(editingArticleId === art.id ? null : art.id)}
                      className="text-[10.5px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    >
                      {editingArticleId === art.id ? 'Done' : 'Fix tags'}
                    </button>
                  </div>

                  {editingArticleId === art.id ? (
                    <div className="mt-2 flex items-center gap-1.5">
                      <input
                        value={overrideInput}
                        onChange={(e) => setOverrideInput(e.target.value)}
                        placeholder="Add symbol (e.g. TCS.NS, BTC-USD)"
                        className="h-7 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveOverride(art.id)}
                        className="h-7 rounded-lg bg-[var(--accent-solid-bg)] px-2.5 text-[11px] font-bold text-[var(--accent-solid-ink)]"
                      >
                        Save locally
                      </button>
                    </div>
                  ) : null}

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[var(--ink-muted)]">
                    <div className="flex items-center gap-3">
                      <span>Confidence {art.confidence}/100</span>
                      {dupes.length > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedClusters((prev) => {
                              const next = new Set(prev);
                              if (next.has(art.clusterId)) next.delete(art.clusterId);
                              else next.add(art.clusterId);
                              return next;
                            })
                          }
                          className="font-semibold text-[var(--ink-secondary)] hover:underline"
                        >
                          {expanded ? 'Hide' : 'Show'} {dupes.length} syndicated report{dupes.length === 1 ? '' : 's'}
                        </button>
                      ) : null}
                    </div>
                    <a href={art.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-[var(--ink-primary)] hover:underline">
                      Original <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  {expanded && dupes.length > 0 ? (
                    <div className="mt-2 space-y-1 border-t border-[var(--border-hairline)] pt-2">
                      {dupes.map((d) => (
                        <a key={d.id} href={d.url} target="_blank" rel="noopener noreferrer" className="block text-[11px] text-[var(--ink-secondary)] hover:underline">
                          {d.source}: {d.title}
                        </a>
                      ))}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* TRENDING TAB */}
      {prefs.subTab === 'trending' ? (
        <section className="space-y-3">
          <div className="axiom-card space-y-2.5 rounded-2xl p-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                ['trending', 'Trending Now'],
                ['positive', 'Positive Momentum'],
                ['negative', 'Negative Momentum'],
                ['volume', 'Unusual Volume'],
                ['news', 'News Driven'],
                ['breaking', 'Breaking Developments'],
                ['high52', 'Near 52W High'],
                ['low52', 'Near 52W Low'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTrendingTab(id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    trendingTab === id
                      ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                      : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search symbol or name..."
                  className="h-8 w-44 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs"
                />
                <select value={selectedSectorFilter} onChange={(e) => setSelectedSectorFilter(e.target.value)} className="h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs">
                  <option value="ALL">All Sectors</option>
                  {availableSectors.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <select value={selectedActivityFilter} onChange={(e) => setSelectedActivityFilter(e.target.value)} className="h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs">
                  <option value="ALL">All Activity Levels</option>
                  <option value="Exceptional Activity">Exceptional (85–100)</option>
                  <option value="High Activity">High (70–84)</option>
                  <option value="Elevated Activity">Elevated (50–69)</option>
                  <option value="Normal Activity">Normal (30–49)</option>
                  <option value="Low Activity">Low (&lt;30)</option>
                </select>
              </div>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setColMenuOpen((o) => !o)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold"
                >
                  <Columns3 className="h-3.5 w-3.5" />
                  Columns
                </button>
                {colMenuOpen ? (
                  <div className="absolute right-0 top-9 z-30 w-44 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2 shadow-xl">
                    {COLUMN_DEFS.map((col) => (
                      <label key={col.id} className="flex cursor-pointer items-center gap-2 px-1 py-1 text-xs">
                        <input
                          type="checkbox"
                          checked={showCol(col.id)}
                          onChange={() => {
                            const next = showCol(col.id)
                              ? prefs.visibleColumns.filter((x) => x !== col.id)
                              : [...prefs.visibleColumns, col.id];
                            if (next.length > 0) updatePrefs({ visibleColumns: next });
                          }}
                        />
                        {col.label}
                      </label>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div className="axiom-card overflow-x-auto rounded-2xl">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="sticky top-0 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[10px] uppercase text-[var(--ink-muted)]">
                <tr>
                  {showCol('rank') ? <th className="cursor-pointer px-3 py-2.5" onClick={() => toggleSort('rank')}>Rank</th> : null}
                  {showCol('instrument') ? <th className="cursor-pointer px-3 py-2.5 font-sans" onClick={() => toggleSort('name')}>Instrument</th> : null}
                  {showCol('price') ? <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort('price')}>Price</th> : null}
                  {showCol('change') ? <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort('change')}>Chg %</th> : null}
                  {showCol('rvol') ? <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort('rvol')}>Rel. Vol</th> : null}
                  {showCol('news') ? <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort('news')}>News</th> : null}
                  {showCol('sentiment') ? <th className="cursor-pointer px-3 py-2.5" onClick={() => toggleSort('sentiment')}>Sentiment</th> : null}
                  {showCol('activity') ? <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort('activity')}>Activity</th> : null}
                  {showCol('confidence') ? <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort('confidence')}>Confidence</th> : null}
                  {showCol('catalyst') ? <th className="px-3 py-2.5 font-sans">Primary Catalyst</th> : null}
                  {showCol('sparkline') ? <th className="px-3 py-2.5 text-right">Sparkline</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {trendingRows.map((t) => (
                  <tr
                    key={t.quote.symbol}
                    onClick={() => setSelectedDrawerSec(t)}
                    className="cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                    title={t.reasons.join(' · ')}
                  >
                    {showCol('rank') ? <td className="px-3 py-2.5 text-[var(--ink-muted)]">{t.rank}</td> : null}
                    {showCol('instrument') ? (
                      <td className="px-3 py-2.5 font-sans">
                        <div className="font-semibold text-[var(--ink-primary)]">{t.quote.name}</div>
                        <div className="font-mono text-[10px] text-[var(--ink-muted)]">{t.quote.symbol} · {t.quote.sector}</div>
                      </td>
                    ) : null}
                    {showCol('price') ? (
                      <td className="px-3 py-2.5 text-right text-[var(--ink-primary)]">
                        {formatQuotePrice(t.quote.price, t.quote.currencySymbol, prefs.currencyDisplay, t.quote.currency, t.quote.usdToInr)}
                      </td>
                    ) : null}
                    {showCol('change') ? (
                      <td className="px-3 py-2.5 text-right font-semibold" style={{ color: toneStyle(t.quote.changePct).color }}>
                        {formatSignedPct(t.quote.changePct)}
                      </td>
                    ) : null}
                    {showCol('rvol') ? (
                      <td className="px-3 py-2.5 text-right text-[var(--ink-secondary)]">
                        {t.quote.relativeVolume !== null ? `${t.quote.relativeVolume.toFixed(2)}×` : '—'}
                      </td>
                    ) : null}
                    {showCol('news') ? <td className="px-3 py-2.5 text-right">{t.newsCount}</td> : null}
                    {showCol('sentiment') ? (
                      <td className="px-3 py-2.5 font-sans">
                        <span className="rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap" style={{ color: sentimentStyle(t.sentimentLabel).color, backgroundColor: sentimentStyle(t.sentimentLabel).bg, borderColor: sentimentStyle(t.sentimentLabel).border }}>
                          {t.sentimentLabel}
                        </span>
                      </td>
                    ) : null}
                    {showCol('activity') ? (
                      <td className="px-3 py-2.5 text-right font-bold text-[var(--ink-primary)]">
                        {t.activityScore !== null ? `${t.activityScore}/100` : 'N/A'}
                      </td>
                    ) : null}
                    {showCol('confidence') ? <td className="px-3 py-2.5 text-right text-[var(--ink-secondary)]">{t.confidence}%</td> : null}
                    {showCol('catalyst') ? (
                      <td className="max-w-[260px] truncate px-3 py-2.5 font-sans text-[11px] text-[var(--ink-secondary)]">
                        {t.primaryCatalyst}
                      </td>
                    ) : null}
                    {showCol('sparkline') ? (
                      <td className="px-3 py-2.5">
                        <div className="flex justify-end">
                          <CompactSparkline points={t.quote.sparkline} positive={t.quote.changePct >= 0} />
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-[var(--ink-muted)]">
            Activity scoring weights are initial analytical heuristics (Momentum 25%, Rel. Volume 20%, News 20%, Benchmark-Rel 15%, Material Event 10%, Sector-Rel 10%), not predictive signals. High activity includes both positive and negative moves.
          </p>
        </section>
      ) : null}

      {/* MOVERS TAB */}
      {prefs.subTab === 'movers' ? (
        <section className="space-y-3">
          <div className="axiom-card flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3.5">
            <div className="flex flex-wrap gap-1.5">
              {([
                ['gainers', 'Top Gainers'],
                ['losers', 'Top Losers'],
                ['volume', 'Most Active (Vol)'],
                ['turnover', 'Most Active (Turnover)'],
                ['unusual', 'Unusual Volume'],
                ['gap_up', 'Gap Up'],
                ['gap_down', 'Gap Down'],
                ['reversal', 'Session Reversal'],
                ['high52', '52W Highs'],
                ['low52', '52W Lows'],
                ['outperform', 'Benchmark Outperform'],
                ['underperform', 'Benchmark Underperform'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMoverTab(id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    moverTab === id
                      ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                      : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Min vol
              <input
                type="number"
                min={0}
                value={prefs.minLiquidityVolume}
                onChange={(e) => updatePrefs({ minLiquidityVolume: Math.max(0, Number(e.target.value) || 0) })}
                className="h-7 w-24 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 font-mono text-[11px]"
              />
            </label>
          </div>

          <div className="axiom-card overflow-x-auto rounded-2xl">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[10px] uppercase text-[var(--ink-muted)]">
                <tr>
                  <th className="px-3 py-2.5 font-sans">Instrument</th>
                  <th className="px-3 py-2.5 text-right">Price</th>
                  <th className="px-3 py-2.5 text-right">Chg %</th>
                  <th className="px-3 py-2.5 text-right">Gap %</th>
                  <th className="px-3 py-2.5 text-right">Volume</th>
                  <th className="px-3 py-2.5 text-right">Rel. Vol</th>
                  <th className="px-3 py-2.5 text-right">vs Bench</th>
                  <th className="px-3 py-2.5 text-right">Trend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {moverRows.map((t) => (
                  <tr key={t.quote.symbol} onClick={() => setSelectedDrawerSec(t)} className="cursor-pointer hover:bg-[var(--bg-hover)]">
                    <td className="px-3 py-2.5 font-sans">
                      <div className="font-semibold text-[var(--ink-primary)]">{t.quote.name}</div>
                      <div className="font-mono text-[10px] text-[var(--ink-muted)]">{t.quote.symbol} · {t.marketStatusLabel}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right">{formatQuotePrice(t.quote.price, t.quote.currencySymbol, prefs.currencyDisplay, t.quote.currency, t.quote.usdToInr)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold" style={{ color: toneStyle(t.quote.changePct).color }}>{formatSignedPct(t.quote.changePct)}</td>
                    <td className="px-3 py-2.5 text-right text-[var(--ink-secondary)]">{t.quote.gapPct !== null ? formatSignedPct(t.quote.gapPct) : '—'}</td>
                    <td className="px-3 py-2.5 text-right text-[var(--ink-secondary)]">{formatCompactNumber(t.quote.volume)}</td>
                    <td className="px-3 py-2.5 text-right">{t.quote.relativeVolume !== null ? `${t.quote.relativeVolume.toFixed(2)}×` : '—'}</td>
                    <td className="px-3 py-2.5 text-right" style={{ color: toneStyle(t.benchmarkRelativePp).color }}>
                      {t.benchmarkRelativePp !== null ? formatSignedPct(t.benchmarkRelativePp, ' pp') : '—'}
                    </td>
                    <td className="px-3 py-2.5"><div className="flex justify-end"><CompactSparkline points={t.quote.sparkline} positive={t.quote.changePct >= 0} /></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-[var(--ink-muted)]">
            Relative volume uses completed session volume vs Yahoo 3M average baseline when available. During open equity sessions, RVOL is paused to avoid comparing partial intraday volume against a full trading day.
          </p>
        </section>
      ) : null}

      {/* SECTORS TAB */}
      {prefs.subTab === 'sectors' ? (
        <section className="space-y-3">
          <div className="axiom-card flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3.5">
            <div className="text-xs text-[var(--ink-secondary)]">
              Preferring verified sector indices where returned; otherwise equal-weighted constituent samples (disclosed per sector).
            </div>
            <div className="flex gap-1">
              {(['1D', '1W', '1M', '3M', 'YTD', '1Y'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSectorRange(r)}
                  className={`rounded-md px-2.5 py-1 font-mono text-[10.5px] font-semibold ${
                    sectorRange === r ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]' : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Sector Heatmap */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {sectorSummaries.map((s) => {
              const st = toneStyle(s.changePct);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSectorId(selectedSectorId === s.id ? null : s.id)}
                  className="rounded-2xl border p-3.5 text-left transition-transform hover:scale-[1.01]"
                  style={{ backgroundColor: st.bg, borderColor: st.border }}
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] font-mono uppercase text-[var(--ink-muted)]">
                    <span>{s.market === 'india' ? 'India' : 'US'}</span>
                    <span>{s.isOfficialIndex ? 'Index' : `Sample (${s.constituentCount})`}</span>
                  </div>
                  <div className="mt-1 truncate text-xs font-bold text-[var(--ink-primary)]">{s.name}</div>
                  <div className="mt-1 font-mono text-base font-bold tabular-nums" style={{ color: st.color }}>
                    {formatSignedPct(s.changePct)}
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-[var(--ink-secondary)]">
                    {s.advances}↑ / {s.declines}↓ · News: {s.newsCount}
                  </div>
                </button>
              );
            })}
          </div>

          {selectedSector ? (
            <div className="axiom-card space-y-3 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[var(--ink-primary)]">{selectedSector.name}</h3>
                  <p className="text-[11px] text-[var(--ink-muted)]">{selectedSector.methodology}</p>
                </div>
                <button type="button" onClick={() => setSelectedSectorId(null)} className="rounded-lg border border-[var(--border-strong)] p-1.5">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {selectedSector.constituents.map((c) => {
                  const tr = allTrending.find((x) => x.quote.symbol === c.symbol);
                  return (
                    <button
                      key={c.symbol}
                      type="button"
                      onClick={() => tr && setSelectedDrawerSec(tr)}
                      className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-left text-xs hover:border-[var(--border-strong)]"
                    >
                      <span className="truncate font-semibold text-[var(--ink-primary)]">{c.name}</span>
                      <span className="font-mono font-semibold" style={{ color: toneStyle(c.changePct).color }}>
                        {formatSignedPct(c.changePct)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* EVENTS TAB */}
      {prefs.subTab === 'events' ? (
        <section className="space-y-3">
          {([
            ['just_announced', 'Just Announced'],
            ['today', 'Today'],
            ['upcoming', 'Upcoming'],
            ['completed', 'Recently Completed'],
          ] as const).map(([key, title]) => {
            const list = groupedEvents[key];
            return (
              <div key={key} className="axiom-card rounded-2xl p-4">
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
                  {title} ({list.length})
                </h2>
                {list.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--ink-muted)]">No events verified in this window.</p>
                ) : (
                  <div className="mt-2.5 divide-y divide-[var(--border-hairline)] text-xs">
                    {list.map((ev) => (
                      <div key={ev.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[var(--ink-muted)]">
                            <span className="uppercase">{ev.category.replace(/_/g, ' ')}</span>
                            <span>· {ev.isConfirmed ? 'Confirmed' : 'Estimated / Reported'}</span>
                            <span>· {ev.source}</span>
                          </div>
                          <div className="mt-0.5 font-semibold text-[var(--ink-primary)]">{ev.title}</div>
                          {ev.detail ? <div className="text-[11px] text-[var(--ink-secondary)]">{ev.detail}</div> : null}
                        </div>
                        <div className="shrink-0 text-right font-mono text-[10.5px] text-[var(--ink-muted)]">
                          <div>{formatMarketTimestamp(ev.date, ev.timezone)}</div>
                          <div>{ev.timezone}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ) : null}

      {/* WATCHLIST TAB */}
      {prefs.subTab === 'watchlist' ? (
        <section className="space-y-3">
          <div className="axiom-card flex flex-wrap items-center gap-1.5 rounded-2xl p-3">
            {([
              ['all', `All Watchlists (${watchlistSymbols.length})`],
              ['india', `India (${indianWatchlist.length})`],
              ['global', `Global (${globalWatchlist.length})`],
              ['crypto', `Crypto (${cryptoWatchlist.length})`],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setWatchlistBucket(id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  watchlistBucket === id ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]' : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeWatchSyms.size === 0 ? (
            <div className="axiom-card rounded-2xl p-8 text-center">
              <Star className="mx-auto h-6 w-6 text-[var(--ink-muted)]" />
              <p className="mt-2 text-sm font-semibold text-[var(--ink-primary)]">No instruments in this watchlist yet.</p>
              <button
                type="button"
                onClick={() => updatePrefs({ subTab: 'trending' })}
                className="mt-3 rounded-xl bg-[var(--accent-solid-bg)] px-4 py-2 text-xs font-bold text-[var(--accent-solid-ink)]"
              >
                Explore Trending Securities
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="axiom-card rounded-2xl p-4">
                <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
                  Watchlist Activity ({watchlistSecurities.length})
                </h3>
                <div className="mt-2 divide-y divide-[var(--border-hairline)] text-xs">
                  {watchlistSecurities.map((t) => (
                    <button
                      key={t.quote.symbol}
                      type="button"
                      onClick={() => setSelectedDrawerSec(t)}
                      className="flex w-full items-center justify-between py-2.5 text-left hover:bg-[var(--bg-hover)]"
                    >
                      <div>
                        <div className="font-semibold text-[var(--ink-primary)]">{t.quote.name}</div>
                        <div className="font-mono text-[10px] text-[var(--ink-muted)]">
                          Activity {t.activityScore ?? '—'} · {t.sentimentLabel}
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <div>{formatQuotePrice(t.quote.price, t.quote.currencySymbol)}</div>
                        <div style={{ color: toneStyle(t.quote.changePct).color }} className="text-[10.5px] font-semibold">
                          {formatSignedPct(t.quote.changePct)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
              <div className="axiom-card rounded-2xl p-4">
                <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
                  Watchlist News ({watchlistNews.length})
                </h3>
                {watchlistNews.length === 0 ? (
                  <p className="mt-3 text-xs text-[var(--ink-muted)]">No recent mapped stories for this watchlist.</p>
                ) : (
                  <div className="mt-2 divide-y divide-[var(--border-hairline)] text-xs">
                    {watchlistNews.slice(0, 10).map((art) => (
                      <a key={art.id} href={art.url} target="_blank" rel="noopener noreferrer" className="block py-2.5 hover:underline">
                        <div className="font-mono text-[10px] text-[var(--ink-muted)]">{art.source} · {art.securities.filter((s) => activeWatchSyms.has(s.symbol)).map((s) => s.symbol).join(', ')}</div>
                        <div className="mt-0.5 font-semibold text-[var(--ink-primary)]">{art.title}</div>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* PORTFOLIO TAB */}
      {prefs.subTab === 'portfolio' ? (
        <PortfolioIntelTab
          quotes={intel?.quotes || []}
          trending={allTrending}
          articles={articles}
          onSelectSecurity={setSelectedDrawerSec}
          onOpenPortfolio={onOpenPortfolio}
        />
      ) : null}

      {/* Drawers */}
      <WhyMovingDrawer
        security={selectedDrawerSec}
        currencyDisplay={prefs.currencyDisplay}
        isWatchlisted={selectedDrawerSec ? watchSet.has(selectedDrawerSec.quote.symbol.toUpperCase()) : false}
        onClose={() => setSelectedDrawerSec(null)}
        onOpenTerminal={(sym) => {
          setSelectedDrawerSec(null);
          onNavigateToAsset(sym, true);
        }}
        onToggleWatchlist={onToggleWatchlistSymbol}
        onOpenVirtual={(intent, sym, spot) => {
          setSelectedDrawerSec(null);
          onOpenVirtual(intent, sym, spot);
        }}
        onCreateAlert={(sym, px) => {
          setSelectedDrawerSec(null);
          setAlertPrefill({ symbol: sym, price: px });
          setAlertsOpen(true);
        }}
      />

      <AlertCenterDrawer
        open={alertsOpen}
        rules={rules}
        history={alertHistory}
        prefill={alertPrefill}
        browserNotifications={prefs.browserNotifications}
        onToggleBrowserNotifications={(enabled) => updatePrefs({ browserNotifications: enabled })}
        onSaveRule={(rule) => {
          const next = [rule, ...rules];
          setRules(next);
          saveAlertRules(next);
        }}
        onToggleRule={(id) => {
          const next = rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
          setRules(next);
          saveAlertRules(next);
        }}
        onDeleteRule={(id) => {
          const next = rules.filter((r) => r.id !== id);
          setRules(next);
          saveAlertRules(next);
        }}
        onMarkAllRead={() => {
          const next = alertHistory.map((h) => ({ ...h, read: true }));
          setAlertHistory(next);
          saveAlertHistory(next);
        }}
        onClose={() => setAlertsOpen(false)}
      />
    </div>
  );
}
