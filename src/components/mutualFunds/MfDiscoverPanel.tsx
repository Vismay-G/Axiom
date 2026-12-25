import { Bookmark, Check, ChevronLeft, ChevronRight, GitCompare, Search, SlidersHorizontal, Star, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  deleteScreenerPreset,
  formatDdMmmYyyy,
  formatNav,
  getScreenerPresets,
  REPRESENTATIVE_INDIAN_FUNDS,
  saveScreenerPreset,
  type ScreenerPreset,
} from '../../mutualFunds';

export interface CatalogItem {
  id: string;
  schemeCode: string;
  schemeName: string;
  displayName: string;
  amc: string;
  isinGrowth: string | null;
  isinReinvest: string | null;
  schemeFamilyKey: string;
  plan: string;
  option: string;
  broadCategory: string;
  category: string;
  subcategory: string;
  rawCategory: string;
  structure: string;
  latestNav: number | null;
  navDate: string | null;
}

interface MfDiscoverPanelProps {
  activeId: string;
  watchlistIds: Set<string>;
  compareIds: string[];
  onOpenFund: (id: string) => void;
  onToggleWatchlist: (item: CatalogItem) => void;
  onToggleCompare: (id: string, name?: string) => void;
  onJumpToCompare: () => void;
}

interface CatalogResponse {
  totalUniverse: number;
  totalMatched: number;
  page: number;
  limit: number;
  provider: string;
  latestNavDate: string | null;
  facets?: { amcCount: number; categories: string[] };
  items: CatalogItem[];
}

const BROAD_CATEGORIES = [
  'all',
  'Equity',
  'Debt',
  'Hybrid',
  'Index / ETF',
  'Solution Oriented',
  'International / FoF',
  'Gold / Commodity',
] as const;

const ALL_COLS = [
  { id: 'category', label: 'Category' },
  { id: 'plan', label: 'Plan / Option' },
  { id: 'nav', label: 'NAV' },
  { id: 'navDate', label: 'NAV Date' },
  { id: 'isin', label: 'ISIN' },
  { id: 'structure', label: 'Structure' },
] as const;

export function MfDiscoverPanel({
  activeId,
  watchlistIds,
  compareIds,
  onOpenFund,
  onToggleWatchlist,
  onToggleCompare,
  onJumpToCompare,
}: MfDiscoverPanelProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [broadCategory, setBroadCategory] = useState('all');
  const [category, setCategory] = useState('all');
  const [plan, setPlan] = useState('Direct');
  const [option, setOption] = useState('Growth');
  const [structure, setStructure] = useState('all');
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<'name' | 'nav' | 'amc'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [visibleCols, setVisibleCols] = useState<string[]>([
    'category',
    'plan',
    'nav',
    'navDate',
    'structure',
  ]);
  const [showColsMenu, setShowColsMenu] = useState(false);

  const [data, setData] = useState<CatalogResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [presets, setPresets] = useState<ScreenerPreset[]>([]);
  const [presetName, setPresetName] = useState('');

  useEffect(() => {
    void getScreenerPresets().then(setPresets).catch(() => undefined);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(t);
  }, [query]);

  const fetchCatalog = useCallback(async () => {
    const ctrl = new AbortController();
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        action: 'catalog',
        q: debouncedQuery,
        broadCategory,
        category,
        plan,
        option,
        structure,
        page: String(page),
        limit: '25',
      });
      const res = await fetch(`/api/mf?${qs.toString()}`, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`Catalog returned HTTP ${res.status}`);
      const json = (await res.json()) as CatalogResponse;
      setData(json);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        setError('Unable to reach live AMFI scheme master. Quick shortcuts remain available below.');
      }
    } finally {
      setLoading(false);
    }
    return () => ctrl.abort();
  }, [debouncedQuery, broadCategory, category, plan, option, structure, page]);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  const sortedItems = useMemo(() => {
    const arr = [...(data?.items || [])];
    arr.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'nav') cmp = (a.latestNav ?? 0) - (b.latestNav ?? 0);
      else if (sortBy === 'amc') cmp = a.amc.localeCompare(b.amc);
      else cmp = a.displayName.localeCompare(b.displayName);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [data?.items, sortBy, sortDir]);

  const totalPages = data ? Math.max(1, Math.ceil(data.totalMatched / data.limit)) : 1;

  const handleSort = (col: 'name' | 'nav' | 'amc') => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir(col === 'nav' ? 'desc' : 'asc');
    }
  };

  const handleSavePreset = async () => {
    const clean = presetName.trim();
    if (!clean) return;
    const preset: ScreenerPreset = {
      id: `preset-${Date.now()}`,
      name: clean,
      createdAt: new Date().toISOString(),
      filters: {
        query,
        broadCategory,
        category,
        plan,
        option,
        minAum: '',
        maxTer: '',
        minAgeYears: '',
        maxMinSip: '',
        riskometer: 'all',
        sortBy,
        sortDir,
      },
    };
    await saveScreenerPreset(preset);
    setPresets((prev) => [preset, ...prev]);
    setPresetName('');
  };

  const applyPreset = (p: ScreenerPreset) => {
    setQuery(p.filters.query);
    setBroadCategory(p.filters.broadCategory);
    setCategory(p.filters.category);
    setPlan(p.filters.plan);
    setOption(p.filters.option);
    setSortBy((p.filters.sortBy as 'name' | 'nav' | 'amc') || 'name');
    setSortDir(p.filters.sortDir || 'asc');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Representative quick shortcuts */}
      <section className="axiom-card rounded-3xl p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="micro-label">Indian Mutual Fund Discovery</span>
            <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
              Featured Research Schemes
            </h2>
          </div>
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-secondary)]">
            {data
              ? `${data.totalUniverse.toLocaleString('en-IN')} AMFI schemes · ${data.facets?.amcCount ?? '—'} AMCs`
              : 'Loading AMFI scheme universe…'}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {REPRESENTATIVE_INDIAN_FUNDS.map((f) => {
            const id = `AMFI:${f.schemeCode}`;
            const isActive = activeId.toUpperCase() === id;
            return (
              <button
                key={f.schemeCode}
                type="button"
                onClick={() => onOpenFund(id)}
                className={`rounded-xl border px-3 py-1.5 text-left text-xs transition-colors ${
                  isActive
                    ? 'border-[var(--accent-solid-bg)] bg-[var(--accent-solid-bg)] font-semibold text-[var(--accent-solid-ink)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <div>{f.displayName}</div>
                <div
                  className={`text-[10px] ${isActive ? 'text-[var(--accent-solid-ink)]/75' : 'text-[var(--ink-muted)]'}`}
                >
                  {f.amc} · Direct Growth
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Screener Filter Bar */}
      <section className="axiom-card rounded-3xl p-4 sm:p-5">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by scheme name, AMC, AMFI code, ISIN, or category…"
                className="h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-2 focus:outline-[var(--ink-primary)]"
              />
            </div>

            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={onJumpToCompare}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent-solid-bg)] px-3.5 text-xs font-semibold text-[var(--accent-solid-ink)]"
              >
                <GitCompare className="h-3.5 w-3.5" />
                <span>Compare ({compareIds.length})</span>
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowColsMenu((v) => !v)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Columns</span>
              </button>
              {showColsMenu && (
                <div className="absolute right-0 top-11 z-20 w-44 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-2 shadow-xl">
                  {ALL_COLS.map((c) => {
                    const checked = visibleCols.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setVisibleCols((prev) =>
                            checked ? prev.filter((x) => x !== c.id) : [...prev, c.id],
                          )
                        }
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                      >
                        <span>{c.label}</span>
                        {checked && <Check className="h-3.5 w-3.5" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {BROAD_CATEGORIES.map((bc) => {
              const active = broadCategory === bc;
              return (
                <button
                  key={bc}
                  type="button"
                  onClick={() => {
                    setBroadCategory(bc);
                    setCategory('all');
                    setPage(1);
                  }}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                      : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {bc === 'all' ? 'All Categories' : bc}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <select
              aria-label="Plan filter"
              value={plan}
              onChange={(e) => {
                setPlan(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)]"
            >
              <option value="all">All Plans</option>
              <option value="Direct">Direct Plan</option>
              <option value="Regular">Regular Plan</option>
              <option value="ETF">ETF</option>
            </select>

            <select
              aria-label="Option filter"
              value={option}
              onChange={(e) => {
                setOption(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)]"
            >
              <option value="all">All Options</option>
              <option value="Growth">Growth</option>
              <option value="IDCW">IDCW / Dividend</option>
            </select>

            <select
              aria-label="Structure filter"
              value={structure}
              onChange={(e) => {
                setStructure(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)]"
            >
              <option value="all">All Structures</option>
              <option value="Open-Ended">Open-Ended</option>
              <option value="Close-Ended">Close-Ended</option>
              <option value="Index Fund">Index Fund</option>
              <option value="ETF">ETF</option>
              <option value="Fund of Funds">Fund of Funds</option>
            </select>

            <select
              aria-label="Subcategory filter"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)]"
            >
              <option value="all">All Subcategories</option>
              {(data?.facets?.categories || []).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Saved Screener Presets */}
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-2.5">
            <Bookmark className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Save current screener preset…"
              className="h-8 w-48 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)]"
            />
            <button
              type="button"
              onClick={() => void handleSavePreset()}
              disabled={!presetName.trim()}
              className="h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] disabled:opacity-40"
            >
              Save
            </button>
            {presets.map((p) => (
              <span
                key={p.id}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="font-medium text-[var(--ink-primary)] hover:underline"
                >
                  {p.name}
                </button>
                <button
                  type="button"
                  aria-label={`Delete preset ${p.name}`}
                  onClick={() => {
                    void deleteScreenerPreset(p.id);
                    setPresets((prev) => prev.filter((x) => x.id !== p.id));
                  }}
                  className="text-[var(--ink-muted)] hover:text-[var(--neg-ink)]"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        {/* Coverage Notice */}
        <p className="mt-3 text-[11px] text-[var(--ink-muted)]">
          Source: official AMFI <code className="font-mono">NAVAll.txt</code> scheme master
          (cached 6h). AUM, TER, exit load, Sharpe ratio, and multi-year CAGRs load lazily inside
          each scheme terminal or remain explicitly <em>Unavailable</em> when not published by AMFI —
          avoiding bulk downloads across thousands of funds.
        </p>

        {error && (
          <div className="mt-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
            {error}
          </div>
        )}

        {/* Results Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-divider)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                <th className="py-2 pr-2">
                  <button type="button" onClick={() => handleSort('name')} className="hover:text-[var(--ink-primary)]">
                    Fund Name {sortBy === 'name' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                  </button>
                </th>
                {visibleCols.includes('category') && <th className="px-2 py-2">Category</th>}
                {visibleCols.includes('plan') && <th className="px-2 py-2">Plan / Option</th>}
                {visibleCols.includes('nav') && (
                  <th className="px-2 py-2 text-right">
                    <button type="button" onClick={() => handleSort('nav')} className="hover:text-[var(--ink-primary)]">
                      NAV {sortBy === 'nav' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </button>
                  </th>
                )}
                {visibleCols.includes('navDate') && <th className="px-2 py-2">NAV Date</th>}
                {visibleCols.includes('structure') && <th className="px-2 py-2">Structure</th>}
                {visibleCols.includes('isin') && <th className="px-2 py-2">ISIN</th>}
                <th className="py-2 pl-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && sortedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[var(--ink-muted)]">
                    Loading official AMFI scheme catalog…
                  </td>
                </tr>
              ) : sortedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[var(--ink-muted)]">
                    No matching schemes found. Try broadening filters.
                  </td>
                </tr>
              ) : (
                sortedItems.map((item) => {
                  const starred = watchlistIds.has(item.id.toUpperCase());
                  const inCompare = compareIds.includes(item.id);
                  return (
                    <tr
                      key={item.id}
                      className="border-b border-[var(--border-hairline)] transition-colors hover:bg-[var(--bg-hover)]"
                    >
                      <td className="py-2.5 pr-2">
                        <button
                          type="button"
                          onClick={() => onOpenFund(item.id)}
                          className="text-left font-semibold text-[var(--ink-primary)] hover:underline"
                        >
                          {item.displayName}
                        </button>
                        <div className="text-[10px] text-[var(--ink-muted)]">{item.amc}</div>
                      </td>
                      {visibleCols.includes('category') && (
                        <td className="px-2 py-2.5 text-[var(--ink-secondary)]">
                          <div>{item.subcategory || item.category}</div>
                          <div className="text-[10px] text-[var(--ink-muted)]">{item.broadCategory}</div>
                        </td>
                      )}
                      {visibleCols.includes('plan') && (
                        <td className="px-2 py-2.5">
                          <span className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink-secondary)]">
                            {item.plan} · {item.option}
                          </span>
                        </td>
                      )}
                      {visibleCols.includes('nav') && (
                        <td className="px-2 py-2.5 text-right font-mono font-semibold text-[var(--ink-primary)] tabular-nums">
                          {formatNav(item.latestNav)}
                        </td>
                      )}
                      {visibleCols.includes('navDate') && (
                        <td className="px-2 py-2.5 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                          {formatDdMmmYyyy(item.navDate)}
                        </td>
                      )}
                      {visibleCols.includes('structure') && (
                        <td className="px-2 py-2.5 text-[var(--ink-secondary)]">{item.structure}</td>
                      )}
                      {visibleCols.includes('isin') && (
                        <td className="px-2 py-2.5 font-mono text-[10px] text-[var(--ink-muted)]">
                          {item.isinGrowth || '—'}
                        </td>
                      )}
                      <td className="py-2.5 pl-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title={inCompare ? 'Remove from comparison' : 'Add to comparison'}
                            onClick={() => onToggleCompare(item.id, item.displayName)}
                            className={`inline-flex h-7 items-center rounded-lg border px-2 text-[10px] font-semibold ${
                              inCompare
                                ? 'border-[var(--accent-solid-bg)] bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                            }`}
                          >
                            {inCompare ? 'Added' : 'Compare'}
                          </button>
                          <button
                            type="button"
                            aria-label={starred ? 'Remove from watchlist' : 'Add to watchlist'}
                            onClick={() => onToggleWatchlist(item)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${starred ? 'fill-amber-400 text-amber-400' : ''}`}
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {data && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
            <span className="font-mono tabular-nums">
              Showing {(data.page - 1) * data.limit + 1}–
              {Math.min(data.page * data.limit, data.totalMatched)} of{' '}
              {data.totalMatched.toLocaleString('en-IN')} matched ({data.totalUniverse.toLocaleString('en-IN')} total)
            </span>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-medium text-[var(--ink-primary)] disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <span className="px-2 font-mono tabular-nums">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-medium text-[var(--ink-primary)] disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
