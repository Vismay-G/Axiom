import { ArrowUpRight, ExternalLink, Newspaper } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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

  useEffect(() => {
    const seq = ++seqRef.current;
    setLoading(true);
    setError(false);
    setItems([]);

    fetchFinancialNews({ symbol, q: query })
      .then((res) => {
        if (seqRef.current !== seq) return;
        const cleanQuery = query.toLowerCase().split(' ')[0] || '';
        const cleanSym = symbol.toUpperCase().replace(/\.(NS|BO)$/i, '');
        // Prefer headlines that mention the company/symbol directly so unrelated market news isn't presented as asset-specific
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
        setItems((relevant.length > 0 ? relevant : res.items).slice(0, 3));
      })
      .catch(() => {
        if (seqRef.current !== seq) return;
        setError(true);
      })
      .finally(() => {
        if (seqRef.current === seq) setLoading(false);
      });
  }, [symbol, query]);

  return (
    <section className="axiom-card rounded-3xl p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="micro-label flex items-center gap-1.5">
            <Newspaper className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Recent Coverage</span>
          </span>
          <h2 className="mt-0.5 text-base font-bold text-[var(--ink-primary)]">
            What&apos;s happening
          </h2>
        </div>

        <button
          type="button"
          onClick={onOpenAllNews}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 font-mono text-[11px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          <span>All news</span>
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
        External headlines matching {assetName} ({symbol}). Headlines are third-party reports and do not imply causation for daily price moves.
      </p>

      <div className="mt-3">
        {loading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-14 animate-pulse rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
              />
            ))}
          </div>
        ) : error ? (
          <p className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--ink-muted)]">
            Recent news headlines are unavailable right now.
          </p>
        ) : items.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--ink-muted)]">
            No recent asset-specific headlines found for {symbol}.
          </p>
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start justify-between gap-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[var(--ink-muted)]">
                    <span className="font-semibold text-[var(--ink-secondary)]">
                      {item.publisher}
                    </span>
                    <span>·</span>
                    <span>{formatRelativeTime(item.publishedAt)}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-[var(--ink-primary)] group-hover:underline">
                    {item.title}
                  </p>
                </div>
                <ExternalLink
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)]"
                  aria-hidden="true"
                />
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
