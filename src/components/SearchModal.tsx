import { ArrowRight, Globe, Loader2, RotateCcw, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { searchTickers } from '../services/api';
import type { SearchQuote, TickerProfile } from '../types/valuation';

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  scope: 'in' | 'global';
  tickers: TickerProfile[];
  activeSymbol: string;
  hasRemovedSeeds?: boolean;
  onRestoreDefaults?: () => void;
  onSelectExisting: (symbol: string) => void;
  onLookupLiveTicker: (symbol: string) => Promise<void>;
}

export function SearchModal({
  open,
  onClose,
  scope,
  tickers,
  activeSymbol,
  hasRemovedSeeds = false,
  onRestoreDefaults,
  onSelectExisting,
  onLookupLiveTicker,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [loadingSymbol, setLoadingSymbol] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [liveQuotes, setLiveQuotes] = useState<SearchQuote[]>([]);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setLiveQuotes([]);
      setError(null);
      setLoadingSymbol(null);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Debounced 300ms live search via /api/search?q=...
  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) {
      setLiveQuotes([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const quotes = await searchTickers(q, { scope });
        if (!cancelled) {
          setLiveQuotes(quotes);
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, open, scope]);

  const trimmed = query.trim().toUpperCase();
  const filteredTracked = tickers.filter(
    (t) =>
      t.symbol.toUpperCase().includes(trimmed) ||
      t.name.toUpperCase().includes(trimmed) ||
      t.sector.toUpperCase().includes(trimmed),
  );

  const exactTracked = tickers.find(
    (t) => t.symbol.toUpperCase() === trimmed,
  );

  const trackedSymbols = new Set(tickers.map((t) => t.symbol.toUpperCase()));
  const remoteQuotes = liveQuotes.filter(
    (q) => !trackedSymbols.has(q.symbol.toUpperCase()),
  );

  const loadSymbol = async (sym: string) => {
    const upper = sym.trim().toUpperCase();
    if (!upper) return;
    const local = tickers.find((t) => t.symbol.toUpperCase() === upper);
    if (local) {
      onSelectExisting(local.symbol);
      onClose();
      return;
    }

    setLoadingSymbol(upper);
    setError(null);
    try {
      await onLookupLiveTicker(upper);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to fetch ticker symbol.',
      );
    } finally {
      setLoadingSymbol(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    if (exactTracked) {
      onSelectExisting(exactTracked.symbol);
      onClose();
      return;
    }
    if (remoteQuotes.length > 0 && !trimmed.includes('.')) {
      await loadSymbol(remoteQuotes[0].symbol);
      return;
    }
    await loadSymbol(trimmed);
  };

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-16 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-4 shadow-2xl"
          >
            <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
              <div className="flex flex-1 items-center gap-3 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 focus-within:border-[var(--ink-primary)]">
                <Search className="h-4 w-4 text-[var(--ink-muted)]" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setError(null);
                  }}
                  placeholder={
                    scope === 'in'
                      ? 'Search Indian stocks (RELIANCE.NS, INFY.NS, TATAMOTORS.NS)...'
                      : 'Search US & global stocks (NVDA, AAPL, 7267.T, ASML)...'
                  }
                  className="w-full bg-transparent font-mono text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
                />
                {searching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--ink-muted)]" />
                ) : query ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="rounded-full p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={!trimmed || loadingSymbol !== null}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-solid-bg)] px-4 text-xs font-bold text-[var(--accent-solid-ink)] transition-transform hover:scale-[1.02] disabled:opacity-40"
              >
                {loadingSymbol ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5" />
                )}
                <span>{exactTracked ? 'Open' : 'Fetch'}</span>
              </button>
            </form>

            {error ? (
              <div
                className="mt-3 rounded-2xl border border-dashed px-3.5 py-2.5 text-xs"
                style={{
                  borderColor: 'var(--neg-color)',
                  backgroundColor: 'var(--neg-bg)',
                  color: 'var(--ink-primary)',
                }}
              >
                {error}
              </div>
            ) : null}

            <div className="mt-4 max-h-80 space-y-4 overflow-y-auto pr-1">
              {/* Live Global / NSE / BSE Autocomplete Results */}
              {remoteQuotes.length > 0 ? (
                <div>
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="micro-label flex items-center gap-1.5">
                      <Globe className="h-3 w-3" />
                      {scope === 'in' ? 'NSE / BSE Live Matches' : 'US & Global Live Matches'}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                      {remoteQuotes.length} Live
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {remoteQuotes.map((quote) => {
                      const isLoading = loadingSymbol === quote.symbol.toUpperCase();
                      return (
                        <button
                          key={quote.symbol}
                          type="button"
                          disabled={loadingSymbol !== null}
                          onClick={() => void loadSymbol(quote.symbol)}
                          className="flex w-full items-center justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
                        >
                          <div className="min-w-0 pr-3">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[var(--ink-primary)]">
                                {quote.symbol}
                              </span>
                              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[9px] text-[var(--ink-muted)]">
                                {quote.exchange}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-[var(--ink-muted)]">
                              {quote.name}
                            </p>
                          </div>

                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 py-1 font-mono text-[10px] font-medium text-[var(--ink-primary)]">
                            {isLoading ? (
                              <>
                                <Loader2 className="h-3 w-3 animate-spin" />
                                <span>Loading</span>
                              </>
                            ) : (
                              <span>Load Live</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Tracked Equities */}
              <div>
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="micro-label">Tracked Watchlist</span>
                  <div className="flex items-center gap-2">
                    {hasRemovedSeeds && onRestoreDefaults ? (
                      <button
                        type="button"
                        onClick={onRestoreDefaults}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                      >
                        <RotateCcw className="h-2.5 w-2.5" />
                        <span>Reset defaults</span>
                      </button>
                    ) : null}
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                      {filteredTracked.length} Saved
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {filteredTracked.map((ticker) => {
                    const isActive = ticker.symbol === activeSymbol;
                    const isPos = ticker.dayChangePct >= 0;
                    return (
                      <button
                        key={ticker.symbol}
                        type="button"
                        onClick={() => {
                          onSelectExisting(ticker.symbol);
                          onClose();
                        }}
                        className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                          isActive
                            ? 'border-[var(--border-strong)] bg-[var(--bg-hover)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <div className="min-w-0 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[var(--ink-primary)]">
                              {ticker.symbol}
                            </span>
                            <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[9px] text-[var(--ink-muted)]">
                              {ticker.exchange}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-[var(--ink-muted)]">
                            {ticker.name} · {ticker.sector}
                          </p>
                        </div>

                        <div className="shrink-0 text-right font-mono">
                          <div className="text-xs font-semibold text-[var(--ink-primary)]">
                            {ticker.currencySymbol}
                            {ticker.spotPrice.toLocaleString('en-US', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </div>
                          <div
                            className="text-[10px] font-semibold"
                            style={{
                              color: isPos ? 'var(--pos-color)' : 'var(--neg-color)',
                            }}
                          >
                            {isPos ? '▲' : '▼'}{' '}
                            {Math.abs(ticker.dayChangePct).toFixed(2)}%
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
