import {
  ArrowRight,
  Coins,
  Globe2,
  IndianRupee,
  Loader2,
  PieChart,
  Search,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  GlobalLiveMatch,
  GlobalSavedAsset,
} from '../../components/GlobalSearchModal';
import { searchMutualFunds, searchTickers } from '../../services/api';
import type { AssetWorkspace } from '../../types/valuation';

interface ExampleAsset {
  id: string;
  symbol: string;
  name: string;
  label: string;
  workspace: AssetWorkspace;
  badge: string;
}

const EXAMPLE_ASSETS: ReadonlyArray<ExampleAsset> = [
  {
    id: 'RELIANCE.NS',
    symbol: 'RELIANCE.NS',
    name: 'Reliance Industries Ltd.',
    label: 'Energy & Digital',
    workspace: 'indian_stocks',
    badge: 'NSE',
  },
  {
    id: 'TCS.NS',
    symbol: 'TCS.NS',
    name: 'Tata Consultancy Services',
    label: 'IT Services',
    workspace: 'indian_stocks',
    badge: 'NSE',
  },
  {
    id: 'HDFCBANK.NS',
    symbol: 'HDFCBANK.NS',
    name: 'HDFC Bank Limited',
    label: 'Banking',
    workspace: 'indian_stocks',
    badge: 'NSE',
  },
  {
    id: 'AAPL',
    symbol: 'AAPL',
    name: 'Apple Inc.',
    label: 'Global Tech',
    workspace: 'global_stocks',
    badge: 'NASDAQ',
  },
  {
    id: 'MSFT',
    symbol: 'MSFT',
    name: 'Microsoft Corporation',
    label: 'Cloud & AI',
    workspace: 'global_stocks',
    badge: 'NASDAQ',
  },
  {
    id: 'AMFI:122639',
    symbol: 'AMFI:122639',
    name: 'Parag Parikh Flexi Cap Fund',
    label: 'Direct Mutual Fund',
    workspace: 'mutual_funds',
    badge: 'DIRECT',
  },
  {
    id: 'SPY',
    symbol: 'SPY',
    name: 'SPDR S&P 500 ETF Trust',
    label: 'Global Index ETF',
    workspace: 'mutual_funds',
    badge: 'ETF',
  },
  {
    id: 'BTC-USD',
    symbol: 'BTC-USD',
    name: 'Bitcoin',
    label: 'Cryptocurrency',
    workspace: 'crypto',
    badge: 'CRYPTO',
  },
  {
    id: 'ETH-USD',
    symbol: 'ETH-USD',
    name: 'Ethereum',
    label: 'Cryptocurrency',
    workspace: 'crypto',
    badge: 'CRYPTO',
  },
];

const CATEGORY_SHORTCUTS: ReadonlyArray<{
  id: AssetWorkspace;
  label: string;
  desc: string;
  icon: typeof IndianRupee;
}> = [
  {
    id: 'indian_stocks',
    label: 'Indian Stocks',
    desc: 'NSE & BSE companies',
    icon: IndianRupee,
  },
  {
    id: 'global_stocks',
    label: 'Foreign Stocks',
    desc: 'US & global equities',
    icon: Globe2,
  },
  {
    id: 'mutual_funds',
    label: 'Mutual Funds & ETFs',
    desc: 'AMFI schemes & ETFs',
    icon: PieChart,
  },
  {
    id: 'crypto',
    label: 'Crypto',
    desc: 'Major digital assets',
    icon: Coins,
  },
];

interface SnapshotEmptyStateProps {
  savedAssets: GlobalSavedAsset[];
  onSelectSaved: (asset: GlobalSavedAsset) => void;
  onSelectLive: (match: GlobalLiveMatch) => Promise<void>;
  onSelectCategory: (workspace: AssetWorkspace) => void;
  onSwitchToTerminal: () => void;
}

export function SnapshotEmptyState({
  savedAssets,
  onSelectSaved,
  onSelectLive,
  onSelectCategory,
  onSwitchToTerminal,
}: SnapshotEmptyStateProps) {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [matches, setMatches] = useState<GlobalLiveMatch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const searchSeqRef = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setMatches([]);
      setSearching(false);
      return;
    }

    const seq = ++searchSeqRef.current;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const [tickerRes, mfRes] = await Promise.all([
          searchTickers(q, { scope: 'all' }).catch(() => []),
          searchMutualFunds(q).catch(() => []),
        ]);
        if (searchSeqRef.current !== seq) return;

        const out: GlobalLiveMatch[] = [];
        const seen = new Set<string>();
        for (const t of tickerRes) {
          const sym = t.symbol.toUpperCase();
          if (seen.has(sym)) continue;
          seen.add(sym);
          const qt = t.quoteType.toUpperCase();
          const workspace: AssetWorkspace =
            qt === 'CRYPTOCURRENCY' || sym.endsWith('-USD')
              ? 'crypto'
              : qt === 'MUTUALFUND' || sym.includes('BEES.NS')
                ? 'mutual_funds'
                : sym.endsWith('.NS') || sym.endsWith('.BO')
                  ? 'indian_stocks'
                  : 'global_stocks';
          out.push({
            id: sym,
            symbol: sym,
            name: t.name,
            workspace,
            badge: t.exchange || (workspace === 'crypto' ? 'CRYPTO' : 'EQUITY'),
            sublabel: `${t.exchange || 'Market'} · ${workspace.replace('_', ' ')}`,
            source: 'yahoo',
          });
        }

        for (const m of mfRes) {
          const key = m.id.toUpperCase();
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({
            id: m.id,
            symbol: m.source === 'amfi' ? `AMFI:${m.schemeCode || m.symbol}` : m.symbol,
            name: m.name,
            workspace: 'mutual_funds',
            badge: m.plan.toUpperCase(),
            sublabel: m.sublabel,
            source: m.source === 'amfi' ? 'amfi' : 'yahoo',
          });
        }

        setMatches(out.slice(0, 8));
      } finally {
        if (searchSeqRef.current === seq) setSearching(false);
      }
    }, 240);

    return () => {
      window.clearTimeout(timer);
    };
  }, [query]);

  const handlePickExample = async (ex: ExampleAsset) => {
    const saved = savedAssets.find(
      (s) =>
        s.workspace === ex.workspace &&
        (s.id.toUpperCase() === ex.id.toUpperCase() ||
          s.symbol.toUpperCase() === ex.symbol.toUpperCase()),
    );
    if (saved) {
      onSelectSaved(saved);
      return;
    }

    setLoadingId(ex.id);
    setError(null);
    try {
      await onSelectLive({
        id: ex.id,
        symbol: ex.symbol,
        name: ex.name,
        workspace: ex.workspace,
        badge: ex.badge,
        sublabel: ex.label,
        source: ex.id.startsWith('AMFI:') ? 'amfi' : 'yahoo',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load example asset.');
    } finally {
      setLoadingId(null);
    }
  };

  const handlePickLive = async (match: GlobalLiveMatch) => {
    setLoadingId(match.id);
    setError(null);
    try {
      await onSelectLive(match);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load asset.');
    } finally {
      setLoadingId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = query.trim().toUpperCase();
    if (!clean) return;
    if (matches.length > 0) {
      await handlePickLive(matches[0]);
      return;
    }
    const saved = savedAssets.find(
      (s) => s.symbol.toUpperCase() === clean || s.name.toUpperCase().includes(clean),
    );
    if (saved) {
      onSelectSaved(saved);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-1 py-4 sm:py-8">
      {/* Editorial Hero */}
      <section className="axiom-card rounded-3xl p-6 sm:p-10">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1 font-mono text-[11px] font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
            AXIOM Snapshot
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-4xl">
            Investing, explained.
          </h1>
          <p className="mt-2.5 text-base text-[var(--ink-secondary)] sm:text-lg">
            Understand an investment in 30 seconds.
          </p>

          {/* Search Form */}
          <form onSubmit={handleSubmit} className="mt-6">
            <div className="flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 shadow-sm focus-within:border-[var(--ink-primary)]">
              <Search className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setError(null);
                }}
                aria-label="Search a company, mutual fund or cryptocurrency"
                placeholder="Search a company, mutual fund or cryptocurrency"
                className="w-full min-w-0 bg-transparent text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
              />
              {searching ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--ink-muted)]" />
              ) : null}
            </div>
          </form>

          {error ? (
            <p
              role="alert"
              className="mt-3 rounded-2xl border px-3.5 py-2 text-xs text-[var(--neg-ink)]"
              style={{
                backgroundColor: 'var(--neg-bg)',
                borderColor: 'var(--neg-border)',
              }}
            >
              {error}
            </p>
          ) : null}

          {/* Live Inline Search Matches */}
          {matches.length > 0 ? (
            <div className="mt-3 space-y-1.5 text-left">
              {matches.map((m) => (
                <button
                  key={`${m.workspace}-${m.id}`}
                  type="button"
                  disabled={loadingId !== null}
                  onClick={() => void handlePickLive(m)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[var(--ink-primary)]">
                        {m.symbol}
                      </span>
                      <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
                        {m.badge}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">
                      {m.name}
                    </p>
                  </div>
                  {loadingId === m.id ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--ink-primary)]" />
                  ) : (
                    <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                  )}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Category Shortcuts */}
        <div className="mt-8 border-t border-[var(--border-hairline)] pt-6">
          <p className="micro-label mb-3 text-center">Explore by Asset Class</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {CATEGORY_SHORTCUTS.map((cat) => {
              const Icon = cat.icon;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectCategory(cat.id)}
                  className="flex flex-col items-start gap-1 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
                >
                  <Icon className="h-4 w-4 text-[var(--ink-primary)]" aria-hidden="true" />
                  <span className="mt-1 text-xs font-bold text-[var(--ink-primary)]">
                    {cat.label}
                  </span>
                  <span className="text-[11px] text-[var(--ink-muted)]">{cat.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Discoverable Example Assets */}
        <div className="mt-7 border-t border-[var(--border-hairline)] pt-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="micro-label">Example Investments</span>
            <button
              type="button"
              onClick={onSwitchToTerminal}
              className="text-xs font-semibold text-[var(--ink-secondary)] underline-offset-4 hover:text-[var(--ink-primary)] hover:underline"
            >
              Open full Terminal instead
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {EXAMPLE_ASSETS.map((ex) => (
              <button
                key={ex.id}
                type="button"
                disabled={loadingId !== null}
                onClick={() => void handlePickExample(ex)}
                className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-bold text-[var(--ink-primary)]">
                      {ex.name}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-[var(--ink-muted)]">
                    <span>{ex.symbol}</span>
                    <span>·</span>
                    <span>{ex.label}</span>
                  </div>
                </div>
                {loadingId === ex.id ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--ink-muted)]" />
                ) : (
                  <span className="shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-secondary)]">
                    {ex.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
