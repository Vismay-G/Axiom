import { EyeOff, Pause, Play, Settings2 } from 'lucide-react';
import { useState } from 'react';
import type { MarketIndicatorItem, TickerStripConfig, UniverseQuoteItem } from '../../intelligence/types';
import { formatQuotePrice, formatSignedPct } from './tickerFormat';

interface GlobalTickerStripProps {
  config: TickerStripConfig;
  indicators: MarketIndicatorItem[];
  quotes: UniverseQuoteItem[];
  watchlistSymbols: string[];
  portfolioSymbols: string[];
  isReplayActive: boolean;
  onUpdateConfig: (next: TickerStripConfig) => void;
  onSelectSymbol: (symbol: string) => void;
}

export function GlobalTickerStrip({
  config,
  indicators,
  quotes,
  watchlistSymbols,
  portfolioSymbols,
  isReplayActive,
  onUpdateConfig,
  onSelectSymbol,
}: GlobalTickerStripProps) {
  const [paused, setPaused] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Strictly suppress live prices during historical Time Travel replay
  if (isReplayActive || !config.enabled) return null;

  const watchSet = new Set(watchlistSymbols.map((s) => s.toUpperCase()));
  const portSet = new Set(portfolioSymbols.map((s) => s.toUpperCase()));
  const customSet = new Set(config.customSymbols.map((s) => s.toUpperCase()));

  let items: Array<{ symbol: string; label: string; price: string; changePct: number | null }> = [];
  if (config.source === 'indices') {
    items = indicators
      .filter((i) => i.isAvailable && i.price !== null)
      .slice(0, 14)
      .map((i) => ({
        symbol: i.symbol,
        label: i.name,
        price: formatQuotePrice(i.price, i.currencySymbol),
        changePct: i.changePct,
      }));
  } else {
    const filtered = quotes.filter((q) => {
      if (config.source === 'watchlist') return watchSet.has(q.symbol);
      if (config.source === 'portfolio') return portSet.has(q.symbol);
      if (config.source === 'crypto') return q.isCrypto;
      if (config.source === 'custom') return customSet.has(q.symbol);
      return true;
    });
    const list =
      config.source === 'trending'
        ? [...filtered].sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct)).slice(0, 12)
        : filtered.slice(0, 14);
    items = list.map((q) => ({
      symbol: q.symbol,
      label: q.symbol.replace(/\.(NS|BO)$/, '').replace(/-USD$/, ''),
      price: formatQuotePrice(q.price, q.currencySymbol),
      changePct: q.changePct,
    }));
  }

  if (items.length === 0) return null;

  return (
    <div
      className="relative flex h-8 w-full items-center gap-2 border-b border-[var(--border-divider)] bg-[var(--bg-header)] px-3 text-[11px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="min-w-0 flex-1 overflow-x-auto no-scrollbar">
        <div
          className={`flex w-max items-center gap-5 whitespace-nowrap font-mono ${
            !config.staticMode && !paused ? 'axiom-ticker-scroll' : ''
          }`}
          style={
            !config.staticMode
              ? { animationDuration: `${Math.max(18, config.speedSeconds)}s` }
              : undefined
          }
        >
          {items.map((it) => {
            const pos = (it.changePct ?? 0) >= 0;
            return (
              <button
                key={it.symbol}
                type="button"
                onClick={() => onSelectSymbol(it.symbol)}
                className="inline-flex items-center gap-1.5 text-[var(--ink-primary)] hover:opacity-75"
              >
                <span className="font-sans text-[10.5px] font-semibold text-[var(--ink-secondary)]">
                  {it.label}
                </span>
                <span className="tabular-nums font-semibold">{it.price}</span>
                <span
                  className="tabular-nums text-[10.5px] font-semibold"
                  style={{ color: it.changePct === null ? 'var(--ink-muted)' : pos ? 'var(--pos-ink)' : 'var(--neg-ink)' }}
                >
                  {formatSignedPct(it.changePct)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1 border-l border-[var(--border-hairline)] pl-2">
        <button
          type="button"
          onClick={() => onUpdateConfig({ ...config, staticMode: !config.staticMode })}
          aria-label={config.staticMode ? 'Resume ticker scroll' : 'Static ticker mode'}
          title={config.staticMode ? 'Enable scroll' : 'Pause / static'}
          className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
        >
          {config.staticMode ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
        </button>
        <button
          type="button"
          onClick={() => setSettingsOpen((prev) => !prev)}
          aria-label="Configure ticker strip"
          className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
        >
          <Settings2 className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => onUpdateConfig({ ...config, enabled: false })}
          aria-label="Hide ticker strip"
          className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
        >
          <EyeOff className="h-3 w-3" />
        </button>
      </div>

      {settingsOpen ? (
        <div className="absolute right-3 top-9 z-40 w-60 space-y-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-3 text-xs shadow-xl">
          <label className="block space-y-1">
            <span className="font-semibold text-[var(--ink-secondary)]">Strip Source</span>
            <select
              value={config.source}
              onChange={(e) => onUpdateConfig({ ...config, source: e.target.value as TickerStripConfig['source'] })}
              className="h-8 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[var(--ink-primary)]"
            >
              <option value="indices">Major Indices</option>
              <option value="watchlist">Watchlist</option>
              <option value="portfolio">Portfolio</option>
              <option value="trending">Trending</option>
              <option value="crypto">Cryptocurrency</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="font-semibold text-[var(--ink-secondary)]">Scroll Speed ({config.speedSeconds}s)</span>
            <input
              type="range"
              min={20}
              max={90}
              value={config.speedSeconds}
              onChange={(e) => onUpdateConfig({ ...config, speedSeconds: Number(e.target.value) })}
              className="w-full accent-[var(--accent-solid-bg)]"
            />
          </label>
        </div>
      ) : null}
    </div>
  );
}
