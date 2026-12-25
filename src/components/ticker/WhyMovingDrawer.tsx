import {
  Activity,
  Bell,
  ExternalLink,
  GitCompare,
  History,
  Play,
  Star,
  TrendingUp,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { formatMarketTimestamp } from '../../intelligence/marketStatus';
import type { NormalizedNewsArticle, TrendingSecurity } from '../../intelligence/types';
import { fetchPriceChart } from '../../services/api';
import type { PriceChartResponse } from '../../types/valuation';
import {
  formatCompactNumber,
  formatQuotePrice,
  formatSignedPct,
  sentimentStyle,
  statusDotColor,
  toneStyle,
} from './tickerFormat';

interface WhyMovingDrawerProps {
  security: TrendingSecurity | null;
  currencyDisplay: 'INR' | 'USD';
  isWatchlisted: boolean;
  onClose: () => void;
  onOpenTerminal: (symbol: string) => void;
  onToggleWatchlist: (symbol: string) => void;
  onOpenVirtual: (intent: 0 | 1 | 2, symbol: string, spotPrice?: number) => void;
  onCreateAlert: (symbol: string, currentPrice: number) => void;
}

export function WhyMovingDrawer({
  security,
  currencyDisplay,
  isWatchlisted,
  onClose,
  onOpenTerminal,
  onToggleWatchlist,
  onOpenVirtual,
  onCreateAlert,
}: WhyMovingDrawerProps) {
  const [chartData, setChartData] = useState<PriceChartResponse | null>(null);
  const [chartRange, setChartRange] = useState<'1M' | '6M' | '1Y'>('1M');
  const [loadingChart, setLoadingChart] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<NormalizedNewsArticle | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!security) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [security, onClose]);

  useEffect(() => {
    if (!security) return;
    let cancelled = false;
    setLoadingChart(true);
    setSelectedEvent(null);
    setHoverIdx(null);
    void fetchPriceChart(security.quote.symbol, chartRange)
      .then((res) => {
        if (!cancelled) setChartData(res);
      })
      .catch(() => {
        if (!cancelled) setChartData(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingChart(false);
      });
    return () => {
      cancelled = true;
    };
  }, [security?.quote.symbol, chartRange]);

  const svgModel = useMemo(() => {
    const pts = chartData?.quotes || [];
    if (pts.length < 2) return null;
    const w = 520;
    const h = 156;
    const padX = 8;
    const padY = 14;
    const closes = pts.map((p) => p.close);
    const min = Math.min(...closes);
    const max = Math.max(...closes);
    const span = Math.max(1e-6, max - min);
    const xOf = (i: number) => padX + (i / (pts.length - 1)) * (w - padX * 2);
    const yOf = (v: number) => h - padY - ((v - min) / span) * (h - padY * 2);
    const path = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.close).toFixed(1)}`)
      .join(' ');
    const positive = closes[closes.length - 1] >= closes[0];

    // Map news publication dates onto nearest chart point
    const markers = (security?.articles || [])
      .filter((a) => !a.isSyndicated && !a.dateUncertain)
      .slice(0, 6)
      .map((art) => {
        const day = art.publishedAt.slice(0, 10);
        let bestIdx = -1;
        let bestDiff = Infinity;
        pts.forEach((p, idx) => {
          const diff = Math.abs(Date.parse(p.date.slice(0, 10)) - Date.parse(day));
          if (diff < bestDiff && diff <= 3 * 86_400_000) {
            bestDiff = diff;
            bestIdx = idx;
          }
        });
        return bestIdx >= 0 ? { art, idx: bestIdx, x: xOf(bestIdx), y: yOf(pts[bestIdx].close) } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return { pts, w, h, path, positive, min, max, xOf, yOf, markers };
  }, [chartData, security?.articles]);

  return (
    <AnimatePresence>
      {security ? (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px]"
            aria-hidden="true"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={`Why is ${security.quote.name} moving?`}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[580px] flex-col border-l border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
          >
            {/* Header */}
            <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border-divider)] px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-base font-bold text-[var(--ink-primary)]">
                    {security.quote.name}
                  </h2>
                  <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-secondary)]">
                    {security.quote.exchange}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--ink-muted)]">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: statusDotColor(security.marketStatus) }}
                    />
                    {security.marketStatusLabel}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-baseline gap-2.5 font-mono">
                  <span className="text-xl font-bold tabular-nums text-[var(--ink-primary)]">
                    {formatQuotePrice(
                      security.quote.price,
                      security.quote.currencySymbol,
                      currencyDisplay,
                      security.quote.currency,
                      security.quote.usdToInr,
                    )}
                  </span>
                  <span
                    className="rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums"
                    style={{
                      color: toneStyle(security.quote.changePct).color,
                      backgroundColor: toneStyle(security.quote.changePct).bg,
                      borderColor: toneStyle(security.quote.changePct).border,
                    }}
                  >
                    {formatSignedPct(security.quote.changePct)}
                  </span>
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    {security.quote.symbol} · {formatMarketTimestamp(security.quote.marketTime, security.quote.exchangeTimezone)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close research drawer"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            {/* Body */}
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
              {/* Activity Overview */}
              <section className="space-y-3">
                <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  <Activity className="h-3.5 w-3.5" />
                  <span>Activity Overview</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {[
                    {
                      k: 'Activity Score',
                      v: security.activityScore !== null ? `${security.activityScore}/100` : 'N/A',
                      sub: security.activityLabel,
                    },
                    {
                      k: 'Sentiment',
                      v: security.sentimentLabel,
                      sub: security.sentimentScore !== null ? `Score ${security.sentimentScore >= 0 ? '+' : ''}${security.sentimentScore}` : 'No mapped news',
                      style: sentimentStyle(security.sentimentLabel),
                    },
                    {
                      k: 'Confidence',
                      v: `${security.confidence}/100`,
                      sub: 'Evidence quality only',
                    },
                    {
                      k: 'Relative Volume',
                      v: security.quote.relativeVolume !== null ? `${security.quote.relativeVolume.toFixed(2)}×` : 'N/A',
                      sub: security.quote.volume !== null ? `Vol ${formatCompactNumber(security.quote.volume)}` : 'Volume unavailable',
                    },
                    {
                      k: 'vs Benchmark',
                      v: security.benchmarkRelativePp !== null ? formatSignedPct(security.benchmarkRelativePp, ' pp') : 'N/A',
                      sub: security.quote.benchmarkSymbol || '—',
                    },
                    {
                      k: 'vs Sector',
                      v: security.sectorRelativePp !== null ? formatSignedPct(security.sectorRelativePp, ' pp') : 'N/A',
                      sub: security.quote.sector,
                    },
                  ].map((m) => (
                    <div
                      key={m.k}
                      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5"
                    >
                      <div className="text-[10px] font-medium uppercase tracking-wide text-[var(--ink-muted)]">
                        {m.k}
                      </div>
                      <div
                        className="mt-1 truncate font-mono text-sm font-bold tabular-nums text-[var(--ink-primary)]"
                        style={m.style ? { color: m.style.color } : undefined}
                      >
                        {m.v}
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-[var(--ink-muted)]">
                        {m.sub}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
                  Directional signal: <strong className="text-[var(--ink-primary)]">{security.directionalSignal}</strong>. Confidence measures source &amp; data completeness, not future price probability.
                </p>

                {/* Component breakdown */}
                <details className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
                  <summary className="cursor-pointer font-semibold text-[var(--ink-primary)]">
                    Activity score components ({security.components.filter((c) => c.available).length}/{security.components.length} available)
                  </summary>
                  <div className="mt-2 space-y-1.5 font-mono text-[11px]">
                    {security.components.map((comp) => (
                      <div key={comp.key} className="flex items-center justify-between gap-2">
                        <span className="truncate font-sans text-[var(--ink-secondary)]">
                          {comp.label} ({Math.round((comp.available ? comp.effectiveWeight : comp.weight) * 100)}%{comp.available ? ' eff.' : ' base'})
                        </span>
                        <span className="shrink-0 tabular-nums text-[var(--ink-primary)]">
                          {comp.available ? `${comp.score}/100 · ${comp.rawDisplay}` : 'Unavailable'}
                        </span>
                      </div>
                    ))}
                  </div>
                </details>
              </section>

              {/* Supporting Chart */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Price Action &amp; Event Markers
                  </span>
                  <div className="flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
                    {(['1M', '6M', '1Y'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setChartRange(r)}
                        className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          chartRange === r
                            ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                            : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                  {loadingChart ? (
                    <div className="h-[156px] animate-pulse rounded-xl bg-[var(--bg-hover)]" />
                  ) : svgModel ? (
                    <div>
                      <svg
                        viewBox={`0 0 ${svgModel.w} ${svgModel.h}`}
                        className="h-[156px] w-full cursor-crosshair"
                        onMouseLeave={() => setHoverIdx(null)}
                        onMouseMove={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                          setHoverIdx(Math.round(ratio * (svgModel.pts.length - 1)));
                        }}
                      >
                        <line x1={8} x2={svgModel.w - 8} y1={svgModel.h / 2} y2={svgModel.h / 2} stroke="var(--grid-line)" strokeDasharray="3 3" />
                        <path
                          d={svgModel.path}
                          fill="none"
                          stroke={svgModel.positive ? 'var(--pos-color)' : 'var(--neg-color)'}
                          strokeWidth={1.8}
                        />
                        {hoverIdx !== null ? (
                          <line
                            x1={svgModel.xOf(hoverIdx)}
                            x2={svgModel.xOf(hoverIdx)}
                            y1={6}
                            y2={svgModel.h - 6}
                            stroke="var(--ink-muted)"
                            strokeDasharray="2 2"
                          />
                        ) : null}
                        {svgModel.markers.map((mk) => (
                          <g
                            key={mk.art.id}
                            className="cursor-pointer"
                            onClick={() => setSelectedEvent(mk.art)}
                          >
                            <circle
                              cx={mk.x}
                              cy={mk.y}
                              r={5}
                              fill="var(--accent-solid-bg)"
                              stroke="var(--bg-panel)"
                              strokeWidth={1.5}
                            />
                          </g>
                        ))}
                      </svg>
                      <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[var(--ink-muted)]">
                        <span>
                          {hoverIdx !== null
                            ? `${svgModel.pts[hoverIdx].date.slice(0, 10)} · ${formatQuotePrice(svgModel.pts[hoverIdx].close, security.quote.currencySymbol)}`
                            : `${svgModel.pts[0].date.slice(0, 10)} — ${svgModel.pts[svgModel.pts.length - 1].date.slice(0, 10)}`}
                        </span>
                        <span>{svgModel.markers.length} mapped event marker{svgModel.markers.length === 1 ? '' : 's'}</span>
                      </div>
                      {selectedEvent ? (
                        <div className="mt-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2 text-[11px]">
                          <div className="font-semibold text-[var(--ink-primary)]">{selectedEvent.title}</div>
                          <div className="mt-0.5 flex items-center justify-between text-[var(--ink-muted)]">
                            <span>{selectedEvent.source} · {formatMarketTimestamp(selectedEvent.publishedAt)}</span>
                            <a href={selectedEvent.url} target="_blank" rel="noopener noreferrer" className="underline">
                              Source
                            </a>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <p className="py-12 text-center text-xs text-[var(--ink-muted)]">
                      Historical chart data is unavailable for this symbol right now.
                    </p>
                  )}
                </div>
              </section>

              {/* Catalysts */}
              <section className="space-y-2">
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Possible Catalysts
                </h3>
                {security.catalysts.length === 0 ? (
                  <p className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2.5 text-xs text-[var(--ink-secondary)]">
                    No confirmed catalyst identified.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {security.catalysts.map((c) => (
                      <li
                        key={c.id}
                        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-bold uppercase text-[var(--ink-muted)]">
                            {c.kind === 'confirmed' ? 'Confirmed Event' : 'Possible Explanation'}
                            {c.category ? ` · ${c.category}` : ''}
                          </span>
                          {c.timestamp ? (
                            <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                              {formatMarketTimestamp(c.timestamp)}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 font-medium leading-snug text-[var(--ink-primary)]">
                          {c.summary}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                          <span>{c.sourceLabel}</span>
                          {c.sourceUrl ? (
                            <a
                              href={c.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-[var(--ink-primary)] hover:underline"
                            >
                              Read original
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Chronological Developments */}
              {security.articles.length > 0 ? (
                <section className="space-y-2">
                  <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Recent Developments ({security.independentSources} independent)
                  </h3>
                  <div className="space-y-1.5">
                    {security.articles.slice(0, 8).map((art) => (
                      <a
                        key={art.id}
                        href={art.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 text-xs transition-colors hover:border-[var(--border-strong)]"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--ink-muted)]">
                          <span>{art.source}{art.isSyndicated ? ' · Syndicated' : ''}</span>
                          <span style={{ color: sentimentStyle(art.sentiment.label).color }}>
                            {art.sentiment.label}
                          </span>
                        </div>
                        <div className="mt-1 font-medium text-[var(--ink-primary)]">{art.title}</div>
                      </a>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>

            {/* Quick Actions Footer */}
            <footer className="flex shrink-0 flex-wrap gap-1.5 border-t border-[var(--border-divider)] bg-[var(--bg-header)] px-4 py-3">
              <button
                type="button"
                onClick={() => onOpenTerminal(security.quote.symbol)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent-solid-bg)] px-3 text-xs font-bold text-[var(--accent-solid-ink)] hover:opacity-90"
              >
                <TrendingUp className="h-3.5 w-3.5" />
                Open Terminal
              </button>
              <button
                type="button"
                onClick={() => onToggleWatchlist(security.quote.symbol)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Star className="h-3.5 w-3.5" fill={isWatchlisted ? '#fbbf24' : 'none'} stroke={isWatchlisted ? '#b77906' : 'currentColor'} />
                {isWatchlisted ? 'Watchlisted' : 'Watchlist'}
              </button>
              <button
                type="button"
                onClick={() => onOpenVirtual(2, security.quote.symbol, security.quote.price)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                <GitCompare className="h-3.5 w-3.5" />
                Compare
              </button>
              <button
                type="button"
                onClick={() => onOpenVirtual(1, security.quote.symbol, security.quote.price)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                <History className="h-3.5 w-3.5" />
                Simulate
              </button>
              <button
                type="button"
                onClick={() => onOpenVirtual(0, security.quote.symbol, security.quote.price)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Play className="h-3.5 w-3.5" />
                Invest Virtually
              </button>
              <button
                type="button"
                onClick={() => onCreateAlert(security.quote.symbol, security.quote.price)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Bell className="h-3.5 w-3.5" />
                Alert
              </button>
            </footer>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}
