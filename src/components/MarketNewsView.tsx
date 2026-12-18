import {
  ArrowUpRight,
  Bookmark,
  Filter,
  Hash,
  Newspaper,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchFinancialNews, fetchMarketMovers } from '../services/api';
import type {
  MarketMoverItem,
  MoversResponse,
  NewsCategory,
  NewsItem,
  NewsTopic,
} from '../types/valuation';
import { formatRelativeTime } from './AssetHeadlinesCard';

export interface NewsPriceChartTarget {
  symbol: string;
  name?: string;
  price?: number;
  currencySymbol?: string;
  dayChangePct?: number;
  exchange?: string;
}

interface MarketNewsViewProps {
  watchlistSymbols: string[];
  onNavigateToAsset: (symbol: string) => void;
  onOpenPriceChart: (target: NewsPriceChartTarget) => void;
}

type PulseTab = 'gainers' | 'losers' | 'watchlist';
type WireCategoryFilter = NewsCategory | 'corporate_earnings';

const WIRE_CATEGORIES: ReadonlyArray<{ id: WireCategoryFilter; label: string }> = [
  { id: 'all', label: 'All Stories' },
  { id: 'india', label: 'India / NSE' },
  { id: 'global', label: 'Global Markets' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'corporate_earnings', label: 'Corporate & Earnings' },
];

const PULSE_TABS: ReadonlyArray<{ id: PulseTab; label: string }> = [
  { id: 'gainers', label: 'Top Gainers' },
  { id: 'losers', label: 'Top Losers' },
  { id: 'watchlist', label: 'Watchlist' },
];

const BOOKMARKS_KEY = 'axiom_news_bookmarks_v1';
const CUSTOM_TAGS_KEY = 'axiom_news_custom_tags';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesNewsKeyword(item: NewsItem, rawKeyword: string): boolean {
  const kw = rawKeyword.trim().toLowerCase();
  if (!kw) return true;

  const haystack = [
    item.title,
    item.snippet || '',
    item.publisher,
    item.topic || '',
    item.category,
    ...(item.mentionedTickers || []),
    ...(item.relatedTickers || []),
  ]
    .join(' ')
    .toLowerCase();

  if (kw.length <= 3 && /^[a-z0-9]+$/i.test(kw)) {
    const re = new RegExp(`(^|[^a-z0-9])${escapeRegex(kw)}([^a-z0-9]|$)`, 'i');
    return re.test(haystack);
  }
  return haystack.includes(kw);
}

function signalAccent(topic?: NewsTopic): {
  border: string;
  text: string;
  pillBg: string;
  pillBorder: string;
} {
  switch (topic) {
    case 'EARNINGS':
      return {
        border: '#10B981',
        text: 'var(--pos-ink)',
        pillBg: 'var(--pos-bg)',
        pillBorder: 'var(--pos-border)',
      };
    case 'MACRO':
      return {
        border: '#F59E0B',
        text: '#B45309',
        pillBg: 'rgba(245, 158, 11, 0.14)',
        pillBorder: 'rgba(245, 158, 11, 0.38)',
      };
    case 'MARKET RISK':
      return {
        border: '#EF4444',
        text: 'var(--neg-ink)',
        pillBg: 'var(--neg-bg)',
        pillBorder: 'var(--neg-border)',
      };
    case 'CRYPTO':
      return {
        border: '#8B5CF6',
        text: '#6D28D9',
        pillBg: 'rgba(139, 92, 246, 0.14)',
        pillBorder: 'rgba(139, 92, 246, 0.36)',
      };
    case 'CORPORATE':
    default:
      return {
        border: 'var(--accent-solid-bg)',
        text: 'var(--ink-secondary)',
        pillBg: 'var(--bg-surface)',
        pillBorder: 'var(--border-strong)',
      };
  }
}

function MiniSparkline({
  pts,
  positive,
}: {
  pts: number[];
  positive: boolean;
}) {
  const arr = pts.length >= 2 ? pts : [100, positive ? 102 : 98];
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  const span = Math.max(1e-6, max - min);
  const w = 44;
  const h = 18;
  const d = arr
    .map((v, i) => {
      const x = (i / Math.max(1, arr.length - 1)) * w;
      const y = h - 2 - ((v - min) / span) * (h - 4);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path
        d={d}
        fill="none"
        stroke={positive ? '#10B981' : '#EF4444'}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TickerChip({
  symbol,
  quote,
  onClick,
}: {
  symbol: string;
  quote?: MarketMoverItem;
  onClick: () => void;
}) {
  const hasQuote = Boolean(quote);
  const isPos = (quote?.dayChangePct ?? 0) >= 0;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick();
      }}
      title={`Open ${symbol} in AXIOM`}
      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] font-semibold transition-transform hover:scale-[1.03]"
      style={
        hasQuote
          ? {
              color: isPos ? 'var(--pos-ink)' : 'var(--neg-ink)',
              backgroundColor: isPos ? 'var(--pos-bg)' : 'var(--neg-bg)',
              borderColor: isPos ? 'var(--pos-border)' : 'var(--neg-border)',
            }
          : {
              color: 'var(--ink-secondary)',
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
            }
      }
    >
      <span>{symbol}</span>
      {hasQuote ? (
        <span>
          {isPos ? '▲' : '▼'} {isPos ? '+' : ''}
          {quote!.dayChangePct.toFixed(2)}%
        </span>
      ) : null}
    </button>
  );
}

export function MarketNewsView({
  watchlistSymbols,
  onNavigateToAsset,
  onOpenPriceChart,
}: MarketNewsViewProps) {
  const [wireCategory, setWireCategory] = useState<WireCategoryFilter>('all');
  const [items, setItems] = useState<NewsItem[]>([]);
  const [movers, setMovers] = useState<MoversResponse | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [pulseTab, setPulseTab] = useState<PulseTab>('gainers');
  const [moversLoading, setMoversLoading] = useState(true);
  const [watchlistOnly, setWatchlistOnly] = useState(false);
  const [tickerFilter, setTickerFilter] = useState<string | null>(null);
  const [topicFilters, setTopicFilters] = useState<NewsTopic[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [customTags, setCustomTags] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_TAGS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((t) => (typeof t === 'string' ? t.trim() : ''))
        .filter((t, idx, arr) => t.length > 0 && arr.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === idx);
    } catch {
      return [];
    }
  });
  const [activeCustomTags, setActiveCustomTags] = useState<string[]>([]);
  const [bookmarks, setBookmarks] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(BOOKMARKS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks));
    } catch {
      // Ignore quota errors
    }
  }, [bookmarks]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_TAGS_KEY, JSON.stringify(customTags));
    } catch {
      // Ignore quota errors
    }
  }, [customTags]);

  const pinCustomTag = useCallback(
    (rawTag: string) => {
      const clean = rawTag.trim().replace(/^#+/, '').trim();
      if (!clean) return;
      const existing = customTags.find(
        (t) => t.toLowerCase() === clean.toLowerCase(),
      );
      const canonical = existing || clean;
      if (!existing) {
        setCustomTags((prev) => [...prev, canonical]);
      }
      setActiveCustomTags((prev) =>
        prev.some((t) => t.toLowerCase() === canonical.toLowerCase())
          ? prev
          : [...prev, canonical],
      );
      setSearchQuery('');
    },
    [customTags],
  );

  const toggleCustomTag = useCallback((tag: string) => {
    setActiveCustomTags((prev) =>
      prev.some((t) => t.toLowerCase() === tag.toLowerCase())
        ? prev.filter((t) => t.toLowerCase() !== tag.toLowerCase())
        : [...prev, tag],
    );
  }, []);

  const deleteCustomTag = useCallback((tag: string) => {
    setCustomTags((prev) =>
      prev.filter((t) => t.toLowerCase() !== tag.toLowerCase()),
    );
    setActiveCustomTags((prev) =>
      prev.filter((t) => t.toLowerCase() !== tag.toLowerCase()),
    );
  }, []);

  const toggleTopicFilter = useCallback((topic: NewsTopic) => {
    setTopicFilters((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic],
    );
  }, []);

  const clearAllFilters = useCallback(() => {
    setWireCategory('all');
    setTopicFilters([]);
    setActiveCustomTags([]);
    setTickerFilter(null);
    setWatchlistOnly(false);
    setSearchQuery('');
  }, []);

  const toggleBookmark = useCallback((id: string) => {
    setBookmarks((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev],
    );
  }, []);

  const fetchCategoryParam: NewsCategory =
    wireCategory === 'corporate_earnings' ? 'all' : wireCategory;

  const loadNews = useCallback(async (cat: NewsCategory, refresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const newsRes = await fetchFinancialNews({ category: cat, refresh });
      setItems(newsRes.items);
      setFetchedAt(newsRes.fetchedAt);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to fetch live news wire.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMovers = useCallback(
    async (cat: WireCategoryFilter, refresh = false) => {
      setMoversLoading(true);
      try {
        const moversRes = await fetchMarketMovers(watchlistSymbols, refresh, cat);
        setMovers(moversRes);
      } catch {
        // Keep previous movers snapshot gracefully if offline
      } finally {
        setMoversLoading(false);
      }
    },
    [watchlistSymbols],
  );

  const loadAll = useCallback(
    async (cat: NewsCategory, wireCat: WireCategoryFilter, refresh = false) => {
      await Promise.all([loadNews(cat, refresh), loadMovers(wireCat, refresh)]);
    },
    [loadNews, loadMovers],
  );

  useEffect(() => {
    void loadNews(fetchCategoryParam, false);
  }, [fetchCategoryParam, loadNews]);

  useEffect(() => {
    void loadMovers(wireCategory, false);
  }, [wireCategory, loadMovers]);

  const watchlistSet = useMemo(
    () => new Set(watchlistSymbols.map((s) => s.toUpperCase())),
    [watchlistSymbols],
  );

  const mentionCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const syms = new Set(
        [...(item.mentionedTickers || []), ...(item.relatedTickers || [])].map((s) =>
          s.toUpperCase(),
        ),
      );
      for (const sym of syms) {
        if (!sym.startsWith('^')) {
          counts.set(sym, (counts.get(sym) || 0) + 1);
        }
      }
    }
    return counts;
  }, [items]);

  const trendingTickers = useMemo(() => {
    return Array.from(mentionCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([symbol, count]) => ({
        symbol,
        count,
        quote: movers?.quotesBySymbol?.[symbol],
      }));
  }, [mentionCounts, movers?.quotesBySymbol]);

  const topicBreakdown = useMemo(() => {
    const total = Math.max(1, items.length);
    const earningsCount = items.filter((i) => i.topic === 'EARNINGS').length;
    const macroCount = items.filter(
      (i) => i.topic === 'MACRO' || i.topic === 'MARKET RISK',
    ).length;
    const corpCount = items.filter((i) => i.topic === 'CORPORATE').length;
    const cryptoCount = items.filter((i) => i.topic === 'CRYPTO').length;

    return [
      {
        id: 'EARNINGS' as NewsTopic,
        label: 'Earnings & Financials',
        pct: Math.round((earningsCount / total) * 100),
        color: '#10B981',
      },
      {
        id: 'MACRO' as NewsTopic,
        label: 'Macro & Central Banks',
        pct: Math.round((macroCount / total) * 100),
        color: '#F59E0B',
      },
      {
        id: 'CORPORATE' as NewsTopic,
        label: 'Corporate & IPOs',
        pct: Math.round((corpCount / total) * 100),
        color: 'var(--accent-solid-bg)',
      },
      {
        id: 'CRYPTO' as NewsTopic,
        label: 'Crypto & Digital Assets',
        pct: Math.round((cryptoCount / total) * 100),
        color: '#8B5CF6',
      },
    ];
  }, [items]);

  const filteredItems = useMemo(() => {
    const trimmedSearch = searchQuery.trim();
    return items.filter((item) => {
      if (
        wireCategory === 'corporate_earnings' &&
        item.topic !== 'CORPORATE' &&
        item.topic !== 'EARNINGS'
      ) {
        return false;
      }
      if (topicFilters.length > 0) {
        const matchesAnyTopic = topicFilters.some((tf) =>
          tf === 'MACRO'
            ? item.topic === 'MACRO' || item.topic === 'MARKET RISK'
            : item.topic === tf,
        );
        if (!matchesAnyTopic) return false;
      }
      const itemTickers = [
        ...(item.mentionedTickers || []),
        ...(item.relatedTickers || []),
      ].map((s) => s.toUpperCase());

      if (tickerFilter && !itemTickers.includes(tickerFilter.toUpperCase())) {
        return false;
      }
      if (watchlistOnly) {
        if (!itemTickers.some((s) => watchlistSet.has(s))) return false;
      }
      if (activeCustomTags.length > 0) {
        const matchesAnyTag = activeCustomTags.some((tag) =>
          matchesNewsKeyword(item, tag),
        );
        if (!matchesAnyTag) return false;
      }
      if (trimmedSearch && !matchesNewsKeyword(item, trimmedSearch)) {
        return false;
      }
      return true;
    });
  }, [
    items,
    wireCategory,
    topicFilters,
    tickerFilter,
    watchlistOnly,
    watchlistSet,
    activeCustomTags,
    searchQuery,
  ]);

  // Promote the freshest story with metrics or snippet in top 5 as Lead Story
  const { leadStory, wireRows } = useMemo(() => {
    if (filteredItems.length === 0) {
      return { leadStory: null, wireRows: [] as NewsItem[] };
    }
    const idx = filteredItems
      .slice(0, 5)
      .findIndex((i) => Boolean(i.snippet) || (i.metrics && i.metrics.length > 0));
    const chosen = idx >= 0 ? idx : 0;
    return {
      leadStory: filteredItems[chosen],
      wireRows: filteredItems.filter((_, i) => i !== chosen),
    };
  }, [filteredItems]);

  const watchlistItems = useMemo(() => {
    return watchlistSymbols.map((sym) => {
      const upper = sym.toUpperCase();
      const q = movers?.quotesBySymbol?.[upper];
      return {
        symbol: upper,
        name: q?.name || upper,
        price: q?.price ?? null,
        currencySymbol:
          q?.currencySymbol ||
          (upper.endsWith('.NS') || upper.endsWith('.BO') ? '₹' : '$'),
        dayChangePct: q?.dayChangePct ?? 0,
        sparkline: q?.sparkline || [100, 101, 100.5, 101.5],
        mentions: mentionCounts.get(upper) || 0,
      };
    });
  }, [watchlistSymbols, movers?.quotesBySymbol, mentionCounts]);

  const hasActiveFilter = Boolean(
    wireCategory !== 'all' ||
      tickerFilter ||
      topicFilters.length > 0 ||
      activeCustomTags.length > 0 ||
      watchlistOnly ||
      searchQuery.trim().length > 0,
  );

  return (
    <div className="mx-auto max-w-[1720px] space-y-3">
      {/* Top Wire Control Strip */}
      <section className="axiom-card space-y-3 rounded-3xl px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <Newspaper className="h-4 w-4 text-[var(--ink-primary)]" />
              <h1 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
                Live Wire Feed · {filteredItems.length} Breaking Stories Today
              </h1>
            </div>

            {hasActiveFilter ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[10.5px] font-bold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <X className="h-3 w-3" />
                <span>Clear filters</span>
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {fetchedAt ? (
              <span className="hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--ink-muted)] sm:inline">
                Updated {formatRelativeTime(fetchedAt)}
              </span>
            ) : null}

            <button
              type="button"
              onClick={() => void loadAll(fetchCategoryParam, wireCategory, true)}
              disabled={loading || moversLoading}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-solid-bg)] px-3.5 text-xs font-bold text-[var(--accent-solid-ink)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading || moversLoading ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Preset Categories + Custom Tag Pills + Inline Search & Tag Input */}
        <div className="flex flex-col gap-2.5 border-t border-[var(--border-hairline)] pt-2.5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            <div
              role="tablist"
              aria-label="News Wire Categories"
              className="flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar max-w-full rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1"
            >
              {WIRE_CATEGORIES.map((cat) => {
                const active = wireCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setWireCategory(cat.id)}
                    className={`relative inline-flex h-7 shrink-0 items-center rounded-full px-3 text-xs leading-none whitespace-nowrap ${
                      active
                        ? 'font-bold text-[var(--accent-solid-ink)]'
                        : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="wire-category-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[var(--accent-solid-bg)]"
                      />
                    ) : null}
                    <span
                      className={`relative z-10 ${
                        active ? 'text-[var(--accent-solid-ink)]' : ''
                      }`}
                    >
                      {cat.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Saved Custom Topic Tag Pills */}
            {customTags.map((tag) => {
              const active = activeCustomTags.some(
                (t) => t.toLowerCase() === tag.toLowerCase(),
              );
              return (
                <div
                  key={tag}
                  className={`inline-flex h-8 items-center gap-1 rounded-full border pl-2.5 pr-1.5 font-mono text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-[var(--accent-solid-bg)] bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleCustomTag(tag)}
                    className="inline-flex items-center gap-1 text-inherit"
                    title={active ? `Disable #${tag} filter` : `Filter by #${tag}`}
                  >
                    <Hash className="h-3 w-3 opacity-75" />
                    <span>{tag}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteCustomTag(tag);
                    }}
                    aria-label={`Remove custom tag ${tag}`}
                    title={`Delete ${tag}`}
                    className={`flex h-4 w-4 items-center justify-center rounded-full transition-colors ${
                      active
                        ? 'text-[var(--accent-solid-ink)]/80 hover:bg-white/20 hover:text-[var(--accent-solid-ink)]'
                        : 'text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--neg-ink)]'
                    }`}
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              );
            })}

            {/* Active Non-Tag Filter Chips (Ticker / Topic / Watchlist) */}
            {tickerFilter ? (
              <button
                type="button"
                onClick={() => setTickerFilter(null)}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent-solid-bg)] px-2.5 font-mono text-[11px] font-bold text-[var(--accent-solid-ink)]"
              >
                <Filter className="h-3 w-3" />
                <span>{tickerFilter}</span>
                <X className="h-3 w-3" />
              </button>
            ) : null}

            {topicFilters.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => toggleTopicFilter(tf)}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent-solid-bg)] px-2.5 font-mono text-[11px] font-bold text-[var(--accent-solid-ink)]"
              >
                <Filter className="h-3 w-3" />
                <span>{tf}</span>
                <X className="h-3 w-3" />
              </button>
            ))}

            {watchlistOnly ? (
              <button
                type="button"
                onClick={() => setWatchlistOnly(false)}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent-solid-bg)] px-2.5 font-mono text-[11px] font-bold text-[var(--accent-solid-ink)]"
              >
                <Filter className="h-3 w-3" />
                <span>Watchlist Only</span>
                <X className="h-3 w-3" />
              </button>
            ) : null}
          </div>

          {/* Inline Custom Keyword & Tag Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              pinCustomTag(searchQuery);
            }}
            className="flex min-w-0 max-w-full items-center gap-1.5 sm:min-w-[270px] xl:min-w-[360px]"
          >
            <div className="relative min-w-0 flex-1 sm:min-w-[270px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter headlines or pin tag (e.g. RBI, AI)..."
                aria-label="Filter headlines or pin custom tag"
                className="h-8 w-full min-w-0 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-7 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-solid-bg)] focus:outline-none sm:min-w-[270px]"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
            <button
              type="submit"
              disabled={!searchQuery.trim()}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[var(--accent-solid-bg)] px-3 font-mono text-[11px] font-bold text-[var(--accent-solid-ink)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              title="Pin keyword as a toggleable custom tag pill"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Pin Tag</span>
            </button>
          </form>
        </div>
      </section>

      {error ? (
        <div
          className="rounded-3xl border border-dashed p-5 text-xs"
          style={{
            borderColor: 'var(--neg-color)',
            backgroundColor: 'var(--neg-bg)',
            color: 'var(--ink-primary)',
          }}
        >
          {error}
        </div>
      ) : null}

      {/* 2-Column Editorial Terminal: 68% Live Wire / 32% Market Pulse */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,68fr)_minmax(310px,32fr)] lg:items-start">
        {/* Left Column (68%): Lead Story + Scannable Live Wire */}
        <div className="min-w-0 space-y-3">
          {loading && items.length === 0 ? (
            <div className="space-y-3">
              <div className="axiom-card h-56 animate-pulse rounded-3xl p-5" />
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="axiom-card h-20 animate-pulse rounded-2xl p-4" />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="axiom-card rounded-3xl p-8 text-center">
              <p className="text-sm font-semibold text-[var(--ink-primary)]">
                No headlines match the current filter.
              </p>
              <button
                type="button"
                onClick={clearAllFilters}
                className="mt-3 rounded-full bg-[var(--accent-solid-bg)] px-4 py-1.5 font-mono text-xs font-bold text-[var(--accent-solid-ink)]"
              >
                Clear filters &amp; Show All Stories
              </button>
            </div>
          ) : (
            <>
              {/* Lead Story Card */}
              {leadStory ? (
                <article className="axiom-card relative overflow-hidden rounded-3xl p-5 pl-6 transition-colors hover:border-[var(--border-strong)]">
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-[6px]"
                    style={{
                      backgroundColor: signalAccent(leadStory.topic).border,
                    }}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[var(--accent-solid-bg)] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wide text-[var(--accent-solid-ink)]">
                        LEAD STORY
                      </span>
                      <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--ink-secondary)]">
                        {leadStory.publisher}
                      </span>
                      <span
                        className="rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase"
                        style={{
                          color: signalAccent(leadStory.topic).text,
                          backgroundColor: signalAccent(leadStory.topic).pillBg,
                          borderColor: signalAccent(leadStory.topic).pillBorder,
                        }}
                      >
                        {leadStory.topic || 'CORPORATE'} · {leadStory.category.toUpperCase()}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleBookmark(leadStory.id)}
                      aria-label={
                        bookmarks.includes(leadStory.id)
                          ? 'Remove bookmark'
                          : 'Bookmark story'
                      }
                      className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--ink-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                    >
                      <Bookmark
                        className="h-3.5 w-3.5"
                        fill={bookmarks.includes(leadStory.id) ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>

                  <a
                    href={leadStory.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group block"
                  >
                    <h2
                      className="mt-3 text-xl font-bold leading-snug text-[var(--ink-primary)] sm:text-[22px]"
                      style={{ fontFamily: "'Montserrat', var(--font-sans)" }}
                    >
                      {leadStory.title}
                    </h2>

                    {leadStory.snippet ? (
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
                        {leadStory.snippet}
                      </p>
                    ) : null}
                  </a>

                  {leadStory.metrics && leadStory.metrics.length > 0 ? (
                    <div className="mt-4 flex flex-wrap items-center gap-6 border-y border-[var(--border-hairline)] py-3 font-mono">
                      {leadStory.metrics.map((m, i) => (
                        <div key={`${m.value}-${i}`}>
                          <div
                            className="text-base font-bold"
                            style={{
                              color: m.value.startsWith('-')
                                ? 'var(--neg-ink)'
                                : m.value.startsWith('+')
                                  ? 'var(--pos-ink)'
                                  : 'var(--ink-primary)',
                            }}
                          >
                            {m.value}
                          </div>
                          <div className="text-[10px] uppercase text-[var(--ink-muted)]">
                            {m.label}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(leadStory.mentionedTickers || []).map((sym) => (
                        <TickerChip
                          key={sym}
                          symbol={sym}
                          quote={movers?.quotesBySymbol?.[sym]}
                          onClick={() => onNavigateToAsset(sym)}
                        />
                      ))}
                    </div>

                    <div className="flex items-center gap-3 font-mono text-[11px] text-[var(--ink-muted)]">
                      <span>
                        {leadStory.publisher} · {formatRelativeTime(leadStory.publishedAt)} ·{' '}
                        {leadStory.readMinutes || 2} min read
                      </span>
                      <a
                        href={leadStory.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-[var(--ink-primary)] hover:opacity-80"
                      >
                        <span>Read Full Story</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </article>
              ) : null}

              {/* High-Density Scannable Live Wire Rows */}
              <div className="space-y-2.5">
                {wireRows.map((item) => {
                  const accent = signalAccent(item.topic);
                  const saved = bookmarks.includes(item.id);
                  return (
                    <article
                      key={item.id}
                      className="axiom-card relative overflow-hidden rounded-2xl px-4 py-3 pl-5 transition-colors hover:border-[var(--border-strong)]"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 w-[6px]"
                        style={{ backgroundColor: accent.border }}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className="font-mono text-[10.5px] font-bold uppercase tracking-wide"
                          style={{ color: accent.text }}
                        >
                          {item.topic || 'CORPORATE'} · {item.publisher}
                        </span>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {(item.mentionedTickers || []).slice(0, 3).map((sym) => (
                            <TickerChip
                              key={sym}
                              symbol={sym}
                              quote={movers?.quotesBySymbol?.[sym]}
                              onClick={() => onNavigateToAsset(sym)}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="mt-1.5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-w-0 flex-1"
                        >
                          <h3 className="text-sm font-bold leading-snug text-[var(--ink-primary)] hover:opacity-80">
                            {item.title}
                          </h3>
                        </a>

                        <div className="flex shrink-0 items-center gap-2.5 font-mono text-[11px] text-[var(--ink-muted)]">
                          <span>
                            {formatRelativeTime(item.publishedAt)} · {item.readMinutes || 2}m read
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleBookmark(item.id)}
                            aria-label={saved ? 'Remove bookmark' : 'Bookmark story'}
                            className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                          >
                            <Bookmark
                              className="h-3.5 w-3.5"
                              fill={saved ? 'currentColor' : 'none'}
                            />
                          </button>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 font-bold text-[var(--ink-primary)] hover:opacity-80"
                          >
                            <span>Read</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Right Column (32%): Sticky Market Pulse Sidebar */}
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-6">
          {/* 1. Market Movers & Watchlist Switcher Card */}
          <section className="axiom-card rounded-3xl p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <span className="micro-label">
                  {pulseTab === 'watchlist'
                    ? 'Saved Watchlist Quotes'
                    : movers?.segmentLabel ||
                      (wireCategory === 'india'
                        ? 'NSE MARKET MOVERS'
                        : wireCategory === 'global'
                          ? 'GLOBAL MARKET MOVERS'
                          : wireCategory === 'crypto'
                            ? 'CRYPTO MARKET MOVERS'
                            : wireCategory === 'corporate_earnings'
                              ? 'EQUITY MARKET MOVERS'
                              : 'ALL-MARKET MOVERS')}
                </span>
                <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                  Market Pulse &amp; Watchlist
                </h2>
              </div>
              {moversLoading && pulseTab !== 'watchlist' ? (
                <RefreshCw
                  className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--ink-muted)]"
                  aria-label="Syncing market movers"
                />
              ) : null}
            </div>

            <div
              role="tablist"
              aria-label="Market Pulse Mode"
              className="mb-3 grid grid-cols-3 gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1"
            >
              {PULSE_TABS.map((t) => {
                const active = pulseTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPulseTab(t.id)}
                    className={`relative inline-flex h-8 items-center justify-center rounded-full px-2 text-[11px] leading-none ${
                      active
                        ? 'font-bold text-[var(--accent-solid-ink)]'
                        : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="pulse-tab-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[var(--accent-solid-bg)]"
                      />
                    ) : null}
                    <span
                      className={`relative z-10 ${
                        active ? 'text-[var(--accent-solid-ink)]' : ''
                      }`}
                    >
                      {t.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {pulseTab === 'watchlist' ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setWatchlistOnly((prev) => !prev)}
                  className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2 font-mono text-[11px] font-semibold transition-colors ${
                    watchlistOnly
                      ? 'border-[var(--accent-solid-bg)] bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span>Filter Wire to Watchlist Only</span>
                  <span>{watchlistOnly ? 'ON' : 'OFF'}</span>
                </button>

                <div className="space-y-1.5">
                  {watchlistItems.slice(0, 8).map((w) => {
                    const pos = w.dayChangePct >= 0;
                    return (
                      <div
                        key={w.symbol}
                        role="button"
                        tabIndex={0}
                        onClick={() => onNavigateToAsset(w.symbol)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onNavigateToAsset(w.symbol);
                          }
                        }}
                        title={`Open ${w.symbol} in AXIOM`}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-mono text-xs font-bold text-[var(--ink-primary)]">
                            {w.symbol}
                          </div>
                          <div className="truncate font-mono text-[10px] text-[var(--ink-muted)]">
                            {w.mentions} {w.mentions === 1 ? 'story' : 'stories'} · {w.name}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenPriceChart({
                              symbol: w.symbol,
                              name: w.name,
                              price: w.price ?? 0,
                              currencySymbol: w.currencySymbol,
                              dayChangePct: w.dayChangePct,
                            });
                          }}
                          title={`Expand ${w.symbol} price chart`}
                          className="-my-1 -mr-1 flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-2 py-1 transition-colors hover:bg-black/[0.04] [[data-theme=dark]_&]:hover:bg-white/[0.06]"
                        >
                          <MiniSparkline pts={w.sparkline} positive={pos} />

                          <div className="shrink-0 text-right font-mono">
                            <div className="text-xs font-semibold tabular-nums text-[var(--ink-primary)]">
                              {w.price !== null
                                ? `${w.currencySymbol}${w.price.toLocaleString('en-US', {
                                    minimumFractionDigits: w.price > 0 && w.price < 1 ? 4 : 2,
                                    maximumFractionDigits: w.price > 0 && w.price < 1 ? 4 : 2,
                                  })}`
                                : '—'}
                            </div>
                            <div
                              className="text-[10px] font-bold"
                              style={{ color: pos ? 'var(--pos-ink)' : 'var(--neg-ink)' }}
                            >
                              {pos ? '▲ +' : '▼ '}
                              {w.dayChangePct.toFixed(2)}%
                            </div>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                {(pulseTab === 'gainers' ? movers?.gainers : movers?.losers)?.map(
                  (m) => {
                    const pos = m.dayChangePct >= 0;
                    return (
                      <div
                        key={m.symbol}
                        role="button"
                        tabIndex={0}
                        onClick={() => onNavigateToAsset(m.symbol)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onNavigateToAsset(m.symbol);
                          }
                        }}
                        title={`Open ${m.symbol} in AXIOM`}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-mono text-xs font-bold text-[var(--ink-primary)]">
                            {m.symbol}
                          </div>
                          <div className="truncate text-[11px] text-[var(--ink-muted)]">
                            {m.name}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenPriceChart({
                              symbol: m.symbol,
                              name: m.name,
                              price: m.price,
                              currencySymbol: m.currencySymbol,
                              dayChangePct: m.dayChangePct,
                            });
                          }}
                          title={`Expand ${m.symbol} price chart`}
                          className="-my-1 -mr-1 flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-2 py-1 transition-colors hover:bg-black/[0.04] [[data-theme=dark]_&]:hover:bg-white/[0.06]"
                        >
                          <MiniSparkline pts={m.sparkline} positive={pos} />

                          <div className="shrink-0 text-right font-mono">
                            <div className="text-xs font-semibold tabular-nums text-[var(--ink-primary)]">
                              {m.currencySymbol}
                              {m.price.toLocaleString('en-US', {
                                minimumFractionDigits: m.price > 0 && m.price < 1 ? 4 : 2,
                                maximumFractionDigits: m.price > 0 && m.price < 1 ? 4 : 2,
                              })}
                            </div>
                            <span
                              className="inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-bold"
                              style={{
                                color: pos ? 'var(--pos-ink)' : 'var(--neg-ink)',
                                backgroundColor: pos ? 'var(--pos-bg)' : 'var(--neg-bg)',
                                borderColor: pos
                                  ? 'var(--pos-border)'
                                  : 'var(--neg-border)',
                              }}
                            >
                              {pos ? '▲ +' : '▼ '}
                              {m.dayChangePct.toFixed(2)}%
                            </span>
                          </div>
                        </button>
                      </div>
                    );
                  },
                ) || (
                  <p className="py-4 text-center font-mono text-xs text-[var(--ink-muted)]">
                    Loading live market movers...
                  </p>
                )}
              </div>
            )}
          </section>

          {/* 2. Trending Tickers in the News */}
          <section className="axiom-card rounded-3xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <span className="micro-label">Feed Mentions</span>
                <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                  Trending Tickers in News
                </h2>
              </div>
              {tickerFilter ? (
                <button
                  type="button"
                  onClick={() => setTickerFilter(null)}
                  className="font-mono text-[11px] font-semibold text-[var(--ink-primary)] hover:underline"
                >
                  Clear
                </button>
              ) : null}
            </div>

            {trendingTickers.length === 0 ? (
              <p className="font-mono text-xs text-[var(--ink-muted)]">
                Scanning feed mentions...
              </p>
            ) : (
              <div className="space-y-1.5">
                {trendingTickers.map((t) => {
                  const selected = tickerFilter === t.symbol;
                  const pos = (t.quote?.dayChangePct ?? 0) >= 0;
                  return (
                    <div
                      key={t.symbol}
                      role="button"
                      tabIndex={0}
                      onClick={() => onNavigateToAsset(t.symbol)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onNavigateToAsset(t.symbol);
                        }
                      }}
                      title={`Open ${t.symbol} in AXIOM`}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left transition-colors ${
                        selected
                          ? 'border-[var(--accent-solid-bg)] bg-[var(--bg-hover)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-xs font-bold text-[var(--ink-primary)]">
                          {t.symbol}
                        </div>
                        <div className="font-mono text-[10px] text-[var(--ink-muted)]">
                          {t.count} {t.count === 1 ? 'mention' : 'mentions'}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {t.quote ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenPriceChart({
                                symbol: t.symbol,
                                name: t.quote?.name || t.symbol,
                                price: t.quote?.price ?? 0,
                                currencySymbol: t.quote?.currencySymbol,
                                dayChangePct: t.quote?.dayChangePct ?? 0,
                              });
                            }}
                            title={`Expand ${t.symbol} price chart`}
                            className="-my-1 flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1 transition-colors hover:bg-black/[0.04] [[data-theme=dark]_&]:hover:bg-white/[0.06]"
                          >
                            <MiniSparkline pts={t.quote.sparkline} positive={pos} />
                            <span
                              className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold"
                              style={{
                                color: pos ? 'var(--pos-ink)' : 'var(--neg-ink)',
                                backgroundColor: pos ? 'var(--pos-bg)' : 'var(--neg-bg)',
                                borderColor: pos
                                  ? 'var(--pos-border)'
                                  : 'var(--neg-border)',
                              }}
                            >
                              {pos ? '▲ +' : '▼ '}
                              {t.quote.dayChangePct.toFixed(2)}%
                            </span>
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTickerFilter((prev) =>
                              prev === t.symbol ? null : t.symbol,
                            );
                          }}
                          title={
                            selected
                              ? `Clear ${t.symbol} news filter`
                              : `Filter news wire to ${t.symbol}`
                          }
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                            selected
                              ? 'border-[var(--accent-solid-bg)] bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                              : 'border-[var(--border-strong)] bg-[var(--bg-panel)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          {selected ? 'Filtered' : 'Filter'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Topic & Sector Breakdown */}
          <section className="axiom-card rounded-3xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <span className="micro-label">Live Distribution</span>
                <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                  Topic & Sector Breakdown
                </h2>
              </div>
              {topicFilters.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setTopicFilters([])}
                  className="font-mono text-[11px] font-semibold text-[var(--ink-primary)] hover:underline"
                >
                  Clear
                </button>
              ) : null}
            </div>

            <div className="space-y-3">
              {topicBreakdown.map((row) => {
                const selected = topicFilters.includes(row.id);
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => toggleTopicFilter(row.id)}
                    className={`block w-full cursor-pointer rounded-xl border p-1.5 text-left transition-colors ${
                      selected
                        ? 'border-[var(--border-strong)] bg-[var(--bg-hover)]'
                        : 'border-transparent hover:bg-[var(--bg-surface)]'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--ink-primary)]">
                        {row.label}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-[var(--ink-secondary)]">
                        {row.pct}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--slider-track)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(4, row.pct)}%`,
                          backgroundColor: row.color,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
