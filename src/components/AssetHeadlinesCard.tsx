import { ArrowUpRight, ExternalLink, Newspaper, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { fetchFinancialNews } from '../services/api';
import type { NewsItem, NewsTopic } from '../types/valuation';

interface AssetHeadlinesCardProps {
  symbol: string;
  query: string;
  title?: string;
  maxItems?: number;
  onOpenAllNews?: () => void;
}

const headlinesCache = new Map<
  string,
  { expiresAt: number; items: NewsItem[] }
>();
const HEADLINES_TTL_MS = 90_000;

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - Date.parse(iso);
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function topicBorderColor(topic?: NewsTopic): string {
  switch (topic) {
    case 'EARNINGS':
      return '#10B981';
    case 'MACRO':
      return '#F59E0B';
    case 'MARKET RISK':
      return '#EF4444';
    case 'CRYPTO':
      return '#8B5CF6';
    case 'CORPORATE':
    default:
      return 'var(--accent-solid-bg)';
  }
}

export function AssetHeadlinesCard({
  symbol,
  query,
  title = 'Latest Headlines',
  maxItems = 3,
  onOpenAllNews,
}: AssetHeadlinesCardProps) {
  const cacheKey = `${symbol.toUpperCase()}::${query.toLowerCase()}`;
  const [items, setItems] = useState<NewsItem[]>(() => {
    const cached = headlinesCache.get(cacheKey);
    return cached && cached.expiresAt > Date.now()
      ? cached.items.slice(0, maxItems)
      : [];
  });
  const [loading, setLoading] = useState(() => {
    const cached = headlinesCache.get(cacheKey);
    return !(cached && cached.expiresAt > Date.now());
  });
  const [error, setError] = useState(false);

  const load = useCallback(
    async (refresh = false) => {
      if (!refresh) {
        const cached = headlinesCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
          setItems(cached.items.slice(0, maxItems));
          setLoading(false);
          setError(false);
          return;
        }
      }
      setLoading(true);
      setError(false);
      try {
        const res = await fetchFinancialNews({ symbol, q: query, refresh });
        headlinesCache.set(cacheKey, {
          expiresAt: Date.now() + HEADLINES_TTL_MS,
          items: res.items,
        });
        setItems(res.items.slice(0, maxItems));
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    [cacheKey, symbol, query, maxItems],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="micro-label flex items-center gap-1.5">
            <Newspaper className="h-3 w-3 shrink-0" />
            <span className="truncate">Contextual Feed · {symbol}</span>
          </span>
          <h3 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
            {title}
          </h3>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {onOpenAllNews ? (
            <button
              type="button"
              onClick={onOpenAllNews}
              className="inline-flex h-7 items-center gap-0.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 font-mono text-[11px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <span>All News</span>
              <ArrowUpRight className="h-3 w-3" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={loading}
            title="Refresh asset headlines"
            className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 font-mono text-[11px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {loading && items.length === 0 ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
            />
          ))}
        </div>
      ) : error && items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--ink-muted)]">
          Live headlines temporarily unavailable offline. Check connection or refresh.
        </p>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--ink-muted)]">
          No recent headlines found for {symbol}.
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative flex items-start justify-between gap-2.5 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-2.5 pl-4 pr-3 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
            >
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-[6px]"
                style={{ backgroundColor: topicBorderColor(item.topic) }}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[var(--ink-muted)]">
                  <span className="font-semibold text-[var(--ink-secondary)]">
                    {item.publisher}
                  </span>
                  <span>·</span>
                  <span>{formatRelativeTime(item.publishedAt)}</span>
                  {item.topic ? (
                    <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--ink-muted)]">
                      {item.topic}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-[var(--ink-primary)] group-hover:underline">
                  {item.title}
                </p>
              </div>
              <ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)]" />
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
