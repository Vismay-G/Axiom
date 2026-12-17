import { ArrowRight, Globe, Loader2, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { searchMutualFunds, searchTickers } from '../services/api';
import type { AssetWorkspace } from '../types/valuation';

export interface GlobalSavedAsset {
  id: string;
  symbol: string;
  name: string;
  workspace: AssetWorkspace;
  badge: string;
  sublabel: string;
  priceText: string;
  dayChangePct: number;
}

export interface GlobalLiveMatch {
  id: string;
  symbol: string;
  name: string;
  workspace: AssetWorkspace;
  badge: string;
  sublabel: string;
  source: 'yahoo' | 'amfi';
}

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  savedItems: GlobalSavedAsset[];
  onSelectSaved: (item: GlobalSavedAsset) => void;
  onSelectLive: (match: GlobalLiveMatch) => Promise<void>;
}

function classifyYahooMatch(q: {
  symbol: string;
  name: string;
  exchange: string;
  quoteType: string;
}): GlobalLiveMatch {
  const upper = q.symbol.toUpperCase();
  const qt = q.quoteType.toUpperCase();

  if (qt === 'CRYPTOCURRENCY' || upper.endsWith('-USD')) {
    return {
      id: upper,
      symbol: upper,
      name: q.name,
      workspace: 'crypto',
      badge: 'CRYPTO',
      sublabel: 'Crypto · Yahoo Finance',
      source: 'yahoo',
    };
  }
  if (qt === 'MUTUALFUND' || upper.includes('BEES.NS')) {
    return {
      id: upper,
      symbol: upper,
      name: q.name,
      workspace: 'mutual_funds',
      badge: qt === 'ETF' ? 'ETF' : 'FUND',
      sublabel: `${q.exchange} · Fund / ETF`,
      source: 'yahoo',
    };
  }
  if (upper.endsWith('.NS') || upper.endsWith('.BO')) {
    return {
      id: upper,
      symbol: upper,
      name: q.name,
      workspace: 'indian_stocks',
      badge: upper.endsWith('.BO') ? 'BSE' : 'NSE',
      sublabel: `${q.exchange} · Indian Equity`,
      source: 'yahoo',
    };
  }
  return {
    id: upper,
    symbol: upper,
    name: q.name,
    workspace: 'global_stocks',
    badge: q.exchange || 'GLOBAL',
    sublabel: `${q.exchange || 'Global'} · Equity`,
    source: 'yahoo',
  };
}

export function GlobalSearchModal({
  open,
  onClose,
  savedItems,
  onSelectSaved,
  onSelectLive,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [liveMatches, setLiveMatches] = useState<GlobalLiveMatch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setLiveMatches([]);
      setError(null);
      setLoadingKey(null);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) {
      setLiveMatches([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const [tickerRes, mfRes] = await Promise.all([
          searchTickers(q, { scope: 'all' }).catch(() => []),
          searchMutualFunds(q).catch(() => []),
        ]);
        if (cancelled) return;

        const merged = new Map<string, GlobalLiveMatch>();
        for (const t of tickerRes) {
          const item = classifyYahooMatch(t);
          merged.set(item.symbol.toUpperCase(), item);
        }
        for (const m of mfRes) {
          const key = m.id.toUpperCase();
          if (!merged.has(key) && !merged.has(m.symbol.toUpperCase())) {
            merged.set(key, {
              id: m.id,
              symbol: m.source === 'amfi' ? `AMFI:${m.schemeCode || m.symbol}` : m.symbol,
              name: m.name,
              workspace: 'mutual_funds',
              badge: m.plan.toUpperCase(),
              sublabel: m.sublabel,
              source: m.source === 'amfi' ? 'amfi' : 'yahoo',
            });
          }
        }
        setLiveMatches(Array.from(merged.values()).slice(0, 14));
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, open]);

  const trimmed = query.trim().toUpperCase();
  const filteredSaved = useMemo(() => {
    if (!trimmed) return savedItems.slice(0, 12);
    return savedItems.filter(
      (item) =>
        item.symbol.toUpperCase().includes(trimmed) ||
        item.name.toUpperCase().includes(trimmed) ||
        item.badge.toUpperCase().includes(trimmed) ||
        item.sublabel.toUpperCase().includes(trimmed),
    );
  }, [savedItems, trimmed]);

  const savedKeys = useMemo(() => {
    const s = new Set<string>();
    for (const item of savedItems) {
      s.add(item.id.toUpperCase());
      s.add(item.symbol.toUpperCase());
    }
    return s;
  }, [savedItems]);

  const remoteMatches = useMemo(
    () =>
      liveMatches.filter(
        (m) =>
          !savedKeys.has(m.id.toUpperCase()) &&
          !savedKeys.has(m.symbol.toUpperCase()),
      ),
    [liveMatches, savedKeys],
  );

  const handleLoadLive = async (match: GlobalLiveMatch) => {
    setLoadingKey(match.id);
    setError(null);
    try {
      await onSelectLive(match);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load asset.');
    } finally {
      setLoadingKey(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    const exactSaved = savedItems.find(
      (item) =>
        item.id.toUpperCase() === trimmed || item.symbol.toUpperCase() === trimmed,
    );
    if (exactSaved) {
      onSelectSaved(exactSaved);
      onClose();
      return;
    }
    if (remoteMatches.length > 0) {
      await handleLoadLive(remoteMatches[0]);
      return;
    }
    const inferred = classifyYahooMatch({
      symbol: trimmed,
      name: trimmed,
      exchange: '',
      quoteType: trimmed.endsWith('-USD') ? 'CRYPTOCURRENCY' : 'EQUITY',
    });
    await handleLoadLive(inferred);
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
                  placeholder="Search Indian & global stocks, mutual funds, or crypto..."
                  className="w-full bg-transparent font-mono text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
                />
                {searching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--ink-muted)]" />
                ) : query ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="rounded-full p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={!trimmed || loadingKey !== null}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-solid-bg)] px-4 text-xs font-bold text-[var(--accent-solid-ink)] transition-transform hover:scale-[1.02] disabled:opacity-40"
              >
                {loadingKey ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5" />
                )}
                <span>Open</span>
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
              {remoteMatches.length > 0 ? (
                <div>
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="micro-label flex items-center gap-1.5">
                      <Globe className="h-3 w-3" />
                      All Markets Live Matches
                    </span>
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                      {remoteMatches.length} Live
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {remoteMatches.map((m) => {
                      const isLoading = loadingKey === m.id;
                      return (
                        <button
                          key={`${m.workspace}-${m.id}`}
                          type="button"
                          disabled={loadingKey !== null}
                          onClick={() => void handleLoadLive(m)}
                          className="flex w-full cursor-pointer items-center justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
                        >
                          <div className="min-w-0 pr-3">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[var(--ink-primary)]">
                                {m.symbol}
                              </span>
                              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[9px] font-semibold text-[var(--ink-muted)]">
                                {m.badge}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-[var(--ink-primary)]">
                              {m.name}
                            </p>
                            <p className="truncate text-[11px] text-[var(--ink-muted)]">
                              {m.sublabel}
                            </p>
                          </div>

                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 py-1 font-mono text-[10px] font-medium text-[var(--ink-primary)]">
                            {isLoading ? (
                              <>
                                <Loader2 className="h-3 w-3 animate-spin" />
                                <span>Loading</span>
                              </>
                            ) : (
                              <span>Open</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div>
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="micro-label">All Watchlists</span>
                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                    {filteredSaved.length} Tracked
                  </span>
                </div>
                <div className="space-y-1.5">
                  {filteredSaved.map((item) => {
                    const isPos = item.dayChangePct >= 0;
                    return (
                      <button
                        key={`${item.workspace}-${item.id}`}
                        type="button"
                        onClick={() => {
                          onSelectSaved(item);
                          onClose();
                        }}
                        className="flex w-full cursor-pointer items-center justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
                      >
                        <div className="min-w-0 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[var(--ink-primary)]">
                              {item.symbol}
                            </span>
                            <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[9px] font-semibold text-[var(--ink-muted)]">
                              {item.badge}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-[var(--ink-muted)]">
                            {item.name} · {item.sublabel}
                          </p>
                        </div>

                        <div className="shrink-0 text-right font-mono">
                          <div className="text-xs font-semibold text-[var(--ink-primary)]">
                            {item.priceText}
                          </div>
                          <div
                            className="text-[10px] font-semibold"
                            style={{
                              color: isPos ? 'var(--pos-color)' : 'var(--neg-color)',
                            }}
                          >
                            {isPos ? '▲' : '▼'} {Math.abs(item.dayChangePct).toFixed(2)}%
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
