import { ArrowUpRight, ExternalLink, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatRelativeTime } from '../../components/AssetHeadlinesCard';
import { fetchFinancialNews } from '../../services/api';
import type { NewsItem } from '../../types/valuation';

interface SnapshotNewsProps {
  symbol: string;
  query: string;
  assetName: string;
  onOpenAllNews: () => void;
}

export function SnapshotNews({
  symbol,
  query,
  assetName,
  onOpenAllNews,
}: SnapshotNewsProps) {
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const seqRef = useRef(0);

  const loadNews = useCallback(() => {
    const seq = ++seqRef.current;
    setLoading(true);
    setError(false);

    fetchFinancialNews({ symbol, q: query })
      .then((res) => {
        if (seqRef.current !== seq) return;
        const cleanQuery = query.toLowerCase().split(' ')[0] || '';
        const cleanSym = symbol.toUpperCase().replace(/\.(NS|BO)$/i, '');
        const relevant = res.items.filter((item) => {
          const hay = `${item.title} ${item.snippet || ''}`.toLowerCase();
          const hasTicker =
            item.mentionedTickers?.some((t) => t.toUpperCase() === symbol.toUpperCase()) ||
            item.relatedTickers?.some((t) => t.toUpperCase() === symbol.toUpperCase());
          return (
            Boolean(hasTicker) ||
            (cleanSym.length >= 2 && hay.includes(cleanSym.toLowerCase())) ||
            (cleanQuery.length >= 3 && hay.includes(cleanQuery))
          );
        });
        setItems((relevant.length > 0 ? relevant : res.items).slice(0, 6));
      })
      .catch(() => {
        if (seqRef.current !== seq) return;
        setError(true);
      })
      .finally(() => {
        if (seqRef.current === seq) setLoading(false);
      });
  }, [symbol, query]);

  useEffect(() => {
    loadNews();
  }, [loadNews]);

  return (
    <section
      id="snapshot-news"
      className="scroll-mt-28 space-y-4 border-t border-[var(--border-divider)] pt-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[22px] font-semibold tracking-tight text-[var(--ink-primary)]">
            Recent news
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            Third-party headlines matching {assetName} ({symbol})
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadNews}
            disabled={loading}
            aria-label="Refresh headlines"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onOpenAllNews}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
          >
            <span>All news</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="divide-y divide-[var(--border-hairline)]">
          {[0, 1, 2].map((i) => (
            <div key={i} className="py-3.5">
              <div className="h-4 w-3/4 animate-pulse rounded bg-[var(--bg-surface)]" />
              <div className="mt-1.5 h-3 w-1/3 animate-pulse rounded bg-[var(--bg-surface)]" />
            </div>
          ))}
        </div>
      ) : error ? (
        <p className="py-4 text-xs text-[var(--ink-muted)]">
          Recent news headlines are unavailable right now.
        </p>
      ) : items.length === 0 ? (
        <p className="py-4 text-xs text-[var(--ink-muted)]">
          No recent third-party headlines matched {symbol}.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
          {items.map((item) => (
            <li key={item.id}>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start justify-between gap-4 py-3.5 transition-colors hover:bg-[var(--bg-hover)]/45"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--ink-muted)]">
                    <span className="font-medium text-[var(--ink-secondary)]">
                      {item.publisher}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTime(item.publishedAt)}</span>
                    {item.topic ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="uppercase">{item.topic}</span>
                      </>
                    ) : null}
                  </div>
                  <p className="text-sm font-medium leading-snug text-[var(--ink-primary)] group-hover:underline">
                    {item.title}
                  </p>
                </div>
                <ExternalLink
                  className="mt-1 h-4 w-4 shrink-0 text-[var(--ink-muted)] opacity-55 transition-opacity group-hover:text-[var(--ink-primary)] group-hover:opacity-100"
                  aria-hidden="true"
                />
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
