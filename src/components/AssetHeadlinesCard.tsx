import { ExternalLink, Newspaper, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { fetchFinancialNews } from '../services/api';
import type { NewsItem } from '../types/valuation';

interface AssetHeadlinesCardProps {
  symbol: string;
  query: string;
  title?: string;
  maxItems?: number;
}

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

export function AssetHeadlinesCard({
  symbol,
  query,
  title = 'Latest Headlines',
  maxItems = 3,
}: AssetHeadlinesCardProps) {
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(
    async (refresh = false) => {
      setLoading(true);
      setError(false);
      try {
        const res = await fetchFinancialNews({ symbol, q: query, refresh });
        setItems(res.items.slice(0, maxItems));
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    [symbol, query, maxItems],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="micro-label flex items-center gap-1.5">
            <Newspaper className="h-3 w-3" />
            Contextual Feed · {symbol}
          </span>
          <h3 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
            {title}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={loading}
          title="Refresh asset headlines"
          className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 font-mono text-[11px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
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
              className="group flex items-start justify-between gap-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
            >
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
