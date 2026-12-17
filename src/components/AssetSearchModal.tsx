import { ArrowRight, Globe, Loader2, RotateCcw, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

export interface AssetSearchMatch {
  id: string;
  symbol: string;
  name: string;
  sublabel: string;
  badge?: string;
}

export interface AssetSavedItem {
  id: string;
  symbol: string;
  name: string;
  sublabel: string;
  priceText: string;
  dayChangePct: number;
}

interface AssetSearchModalProps {
  open: boolean;
  onClose: () => void;
  placeholder: string;
  liveSectionLabel: string;
  savedSectionLabel: string;
  savedItems: AssetSavedItem[];
  activeId: string;
  hasRemovedSeeds: boolean;
  onRestoreDefaults: () => void;
  onSelectSaved: (id: string) => void;
  onSearchRemote: (query: string) => Promise<AssetSearchMatch[]>;
  onSelectRemote: (match: AssetSearchMatch) => Promise<void>;
}

export function AssetSearchModal({
  open,
  onClose,
  placeholder,
  liveSectionLabel,
  savedSectionLabel,
  savedItems,
  activeId,
  hasRemovedSeeds,
  onRestoreDefaults,
  onSelectSaved,
  onSearchRemote,
  onSelectRemote,
}: AssetSearchModalProps) {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [remoteMatches, setRemoteMatches] = useState<AssetSearchMatch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setRemoteMatches([]);
      setError(null);
      setLoadingId(null);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) {
      setRemoteMatches([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await onSearchRemote(q);
        if (!cancelled) setRemoteMatches(res);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, open, onSearchRemote]);

  const trimmed = query.trim().toUpperCase();
  const filteredSaved = savedItems.filter(
    (item) =>
      item.symbol.toUpperCase().includes(trimmed) ||
      item.name.toUpperCase().includes(trimmed) ||
      item.sublabel.toUpperCase().includes(trimmed),
  );
  const savedIds = new Set(savedItems.map((i) => i.id.toUpperCase()));
  const filteredRemote = remoteMatches.filter(
    (m) => !savedIds.has(m.id.toUpperCase()),
  );

  const handleLoadRemote = async (match: AssetSearchMatch) => {
    setLoadingId(match.id);
    setError(null);
    try {
      await onSelectRemote(match);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load asset.');
    } finally {
      setLoadingId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    const exact = savedItems.find(
      (i) => i.id.toUpperCase() === trimmed || i.symbol.toUpperCase() === trimmed,
    );
    if (exact) {
      onSelectSaved(exact.id);
      onClose();
      return;
    }
    if (filteredRemote.length > 0) {
      await handleLoadRemote(filteredRemote[0]);
      return;
    }
    await handleLoadRemote({
      id: trimmed,
      symbol: trimmed,
      name: trimmed,
      sublabel: 'Direct Lookup',
    });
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
                  placeholder={placeholder}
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
                disabled={!trimmed || loadingId !== null}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-solid-bg)] px-4 text-xs font-bold text-[var(--accent-solid-ink)] transition-transform hover:scale-[1.02] disabled:opacity-40"
              >
                {loadingId ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5" />
                )}
                <span>Fetch</span>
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
              {filteredRemote.length > 0 ? (
                <div>
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="micro-label flex items-center gap-1.5">
                      <Globe className="h-3 w-3" />
                      {liveSectionLabel}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                      {filteredRemote.length} Live
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {filteredRemote.map((m) => {
                      const isLoading = loadingId === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={loadingId !== null}
                          onClick={() => void handleLoadRemote(m)}
                          className="flex w-full items-center justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
                        >
                          <div className="min-w-0 pr-3">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[var(--ink-primary)]">
                                {m.symbol}
                              </span>
                              {m.badge ? (
                                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[9px] text-[var(--ink-muted)]">
                                  {m.badge}
                                </span>
                              ) : null}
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
                              <span>Add</span>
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
                  <span className="micro-label">{savedSectionLabel}</span>
                  <div className="flex items-center gap-2">
                    {hasRemovedSeeds ? (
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
                      {filteredSaved.length} Saved
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {filteredSaved.map((item) => {
                    const isActive = item.id === activeId;
                    const isPos = item.dayChangePct >= 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectSaved(item.id);
                          onClose();
                        }}
                        className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                          isActive
                            ? 'border-[var(--border-strong)] bg-[var(--bg-hover)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <div className="min-w-0 pr-3">
                          <div className="font-mono text-xs font-bold text-[var(--ink-primary)]">
                            {item.symbol}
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
