import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Info,
  Plus,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeMultiplePremiumPct,
  computePeerTableStats,
  computeSpreadPp,
  deriveSelectedCompanyMetrics,
  sanitizeAndDeduplicatePeers,
} from '../engine/peers';
import { formatCompactScale } from '../engine/valuation';
import { fetchLivePeers, searchTickers } from '../services/api';
import type {
  PeerComparisonResponse,
  PeerMultiple,
  TickerProfile,
  ValuationMethodology,
} from '../types/valuation';
import { AssetSearchModal, type AssetSearchMatch } from './AssetSearchModal';
import { ConceptLabel } from './TermPopover';

type PeerSortKey =
  | 'name'
  | 'marketCap'
  | 'pe'
  | 'evEbitda'
  | 'evSales'
  | 'pb'
  | 'roe'
  | 'roa'
  | 'operatingMargin'
  | 'revenueGrowth';

interface PeerColumnDef {
  key: PeerSortKey;
  label: string;
  tipTitle: string;
  tipDef: string;
  isSpreadPp?: boolean;
  isMultiple?: boolean;
}

interface PeerMultiplesCardProps {
  ticker: TickerProfile;
  methodology: ValuationMethodology;
  spacious?: boolean;
  customPeerSymbols?: string[];
  onChangeCustomPeers?: (nextSymbols: string[] | null) => void;
  onPeersHydrated?: (symbol: string, peers: PeerMultiple[]) => void;
  onOpenPeerValuation?: (symbol: string) => void;
}

const clientPeerCache = new Map<string, PeerComparisonResponse>();

function formatPeerMarketCap(
  mcap: number | null | undefined,
  curSym: string,
  curCode?: string,
): string {
  if (typeof mcap !== 'number' || !Number.isFinite(mcap) || mcap <= 0) return 'N/A';
  const unit: 'Cr' | 'M' = curCode === 'INR' || curSym === '₹' ? 'Cr' : 'M';
  return formatCompactScale(mcap, curSym || '$', unit);
}

function formatRatio(val: number | null | undefined, decimals = 1, suffix = '×'): string {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return 'N/A';
  return `${val.toFixed(decimals)}${suffix}`;
}

function formatSignedRate(val: number | null | undefined, decimals = 1): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  return `${val.toFixed(decimals)}%`;
}

function formatDiff(val: number | null, suffix: '%' | ' pp'): string {
  if (val === null || !Number.isFinite(val)) return 'N/A';
  const clean = Math.abs(val) < 0.05 ? 0 : val;
  if (clean === 0) return `0.0${suffix}`;
  return `${clean > 0 ? '+' : '−'}${Math.abs(clean).toFixed(1)}${suffix}`;
}

export function PeerMultiplesCard({
  ticker,
  methodology,
  spacious = false,
  customPeerSymbols,
  onChangeCustomPeers,
  onPeersHydrated,
  onOpenPeerValuation,
}: PeerMultiplesCardProps) {
  const isBank = methodology === 'residual_income';
  const [sortKey, setSortKey] = useState<PeerSortKey>('marketCap');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [addOpen, setAddOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [liveResponse, setLiveResponse] = useState<PeerComparisonResponse | null>(null);
  const requestSeqRef = useRef(0);

  const customKey =
    customPeerSymbols && customPeerSymbols.length > 0
      ? customPeerSymbols.map((s) => s.toUpperCase()).join(',')
      : 'auto';

  const loadPeers = useCallback(
    async (refresh = false) => {
      const seq = ++requestSeqRef.current;
      const cacheKey = `${ticker.symbol.toUpperCase()}::${customKey}`;
      if (!refresh && clientPeerCache.has(cacheKey)) {
        const hit = clientPeerCache.get(cacheKey)!;
        setLiveResponse(hit);
        if (hit.peers.length > 0) {
          onPeersHydrated?.(ticker.symbol, hit.peers);
        }
        return;
      }

      setLoading(true);
      try {
        const res = await fetchLivePeers(ticker.symbol, {
          customPeers:
            customPeerSymbols && customPeerSymbols.length > 0
              ? customPeerSymbols
              : undefined,
          refresh,
        });
        if (requestSeqRef.current !== seq) return;
        clientPeerCache.set(cacheKey, res);
        setLiveResponse(res);
        if (res.peers.length > 0) {
          onPeersHydrated?.(ticker.symbol, res.peers);
        }
      } finally {
        if (requestSeqRef.current === seq) {
          setLoading(false);
        }
      }
    },
    [ticker.symbol, customKey, customPeerSymbols, onPeersHydrated],
  );

  useEffect(() => {
    void loadPeers(false);
  }, [loadPeers]);

  const rawPeers = useMemo(() => {
    if (liveResponse && liveResponse.symbol.toUpperCase() === ticker.symbol.toUpperCase()) {
      return liveResponse.peers;
    }
    if (ticker.provenance?.hasSyntheticPeers) return [];
    return ticker.peers;
  }, [liveResponse, ticker.symbol, ticker.peers, ticker.provenance?.hasSyntheticPeers]);

  const cleanPeers = useMemo(
    () => sanitizeAndDeduplicatePeers(rawPeers, ticker, isBank),
    [rawPeers, ticker, isBank],
  );

  const selectedMetrics = useMemo(
    () => deriveSelectedCompanyMetrics(ticker),
    [ticker],
  );

  const columns: PeerColumnDef[] = useMemo(
    () =>
      isBank
        ? [
            {
              key: 'marketCap',
              label: 'Market Cap',
              tipTitle: 'Market Capitalisation',
              tipDef: 'Total equity market value in reporting currency (quoted Share Price × Diluted Shares).',
              isMultiple: false,
            },
            {
              key: 'pe',
              label: 'P/E (TTM)',
              tipTitle: 'Price / Earnings (Trailing 12M)',
              tipDef: 'Market capitalisation divided by trailing 12-month net income. Marked N/A when earnings are negative.',
              isMultiple: true,
            },
            {
              key: 'pb',
              label: 'P/B',
              tipTitle: 'Price / Book Value',
              tipDef: 'Primary bank valuation multiple comparing equity market value against shareholders’ net book value.',
              isMultiple: true,
            },
            {
              key: 'roe',
              label: 'ROE',
              tipTitle: 'Return on Equity (TTM)',
              tipDef: 'Trailing net income divided by shareholders’ book equity — core profitability driver in Residual Income banking models.',
              isSpreadPp: true,
            },
            {
              key: 'roa',
              label: 'ROA',
              tipTitle: 'Return on Assets (TTM)',
              tipDef: 'Net income divided by total bank assets — measures asset efficiency independent of deposit leverage.',
              isSpreadPp: true,
            },
            {
              key: 'revenueGrowth',
              label: 'Rev Growth',
              tipTitle: 'YoY Revenue Growth',
              tipDef: 'Trailing year-over-year net revenue / net interest + fee income growth rate.',
              isSpreadPp: true,
            },
          ]
        : [
            {
              key: 'marketCap',
              label: 'Market Cap',
              tipTitle: 'Market Capitalisation',
              tipDef: 'Total equity market value in the company’s reporting currency.',
            },
            {
              key: 'pe',
              label: 'P/E (TTM)',
              tipTitle: 'Price / Earnings (Trailing 12M)',
              tipDef: 'Share price divided by trailing 12-month EPS. Omitted (N/A) when trailing earnings are negative.',
              isMultiple: true,
            },
            {
              key: 'evEbitda',
              label: 'EV/EBITDA',
              tipTitle: 'Enterprise Value / EBITDA',
              tipDef: 'Capital-structure-neutral valuation multiple comparing Enterprise Value to trailing EBITDA.',
              isMultiple: true,
            },
            {
              key: 'evSales',
              label: 'EV/Sales',
              tipTitle: 'Enterprise Value / Revenue',
              tipDef: 'Enterprise Value divided by trailing 12-month revenue.',
              isMultiple: true,
            },
            {
              key: 'pb',
              label: 'P/B',
              tipTitle: 'Price / Book Value',
              tipDef: 'Equity market value divided by book value of equity.',
              isMultiple: true,
            },
            {
              key: 'roe',
              label: 'ROE',
              tipTitle: 'Return on Equity (TTM)',
              tipDef: 'Trailing 12-month net income as a percentage of shareholders’ equity.',
              isSpreadPp: true,
            },
            {
              key: 'operatingMargin',
              label: 'Op Margin',
              tipTitle: 'Operating Margin (EBIT %)',
              tipDef: 'Operating profit (EBIT) divided by revenue over the trailing 12 months.',
              isSpreadPp: true,
            },
            {
              key: 'revenueGrowth',
              label: 'Rev Growth',
              tipTitle: 'YoY Revenue Growth',
              tipDef: 'Trailing year-over-year top-line revenue growth rate.',
              isSpreadPp: true,
            },
          ],
    [isBank],
  );

  const sortedPeers = useMemo(() => {
    const getSortVal = (p: PeerMultiple): number | string | null => {
      switch (sortKey) {
        case 'name':
          return p.name.toLowerCase();
        case 'marketCap':
          return p.marketCap ?? null;
        case 'pe':
          return p.pe ?? null;
        case 'evEbitda':
          return p.evEbitda ?? null;
        case 'evSales':
          return p.evSales ?? null;
        case 'pb':
          return p.pb ?? null;
        case 'roe':
          return p.roe ?? null;
        case 'roa':
          return p.roa ?? null;
        case 'operatingMargin':
          return p.operatingMargin ?? null;
        case 'revenueGrowth':
          return p.revenueGrowth ?? null;
        default:
          return null;
      }
    };

    return [...cleanPeers].sort((a, b) => {
      const av = getSortVal(a);
      const bv = getSortVal(b);
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      const na = Number(av);
      const nb = Number(bv);
      return sortDir === 'asc' ? na - nb : nb - na;
    });
  }, [cleanPeers, sortKey, sortDir]);

  const stats = useMemo(
    () => computePeerTableStats(cleanPeers, ticker.currency),
    [cleanPeers, ticker.currency],
  );

  const toggleSort = (key: PeerSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const handleSearchPeer = useCallback(async (q: string): Promise<AssetSearchMatch[]> => {
    const quotes = await searchTickers(q, { scope: 'all' });
    return quotes
      .filter((item) => {
        const qt = (item.quoteType || '').toUpperCase();
        return qt === '' || qt === 'EQUITY';
      })
      .map((item) => ({
        id: item.symbol,
        symbol: item.symbol,
        name: item.name,
        sublabel: `${item.exchange}${item.quoteType ? ` · ${item.quoteType}` : ''}`,
        badge: item.exchange,
      }));
  }, []);

  const handleAddPeer = (match: AssetSearchMatch) => {
    const symToAdd = match.symbol.trim().toUpperCase();
    if (!symToAdd || symToAdd === ticker.symbol.toUpperCase()) return;
    const baseList =
      customPeerSymbols && customPeerSymbols.length > 0
        ? customPeerSymbols
        : cleanPeers.map((p) => p.ticker);
    const next = Array.from(new Set([...baseList.map((s) => s.toUpperCase()), symToAdd]));
    onChangeCustomPeers?.(next);
  };

  const handleRemovePeer = (peerSym: string) => {
    const upper = peerSym.toUpperCase();
    const baseList =
      customPeerSymbols && customPeerSymbols.length > 0
        ? customPeerSymbols
        : cleanPeers.map((p) => p.ticker);
    const next = baseList.map((s) => s.toUpperCase()).filter((s) => s !== upper);
    onChangeCustomPeers?.(next);
  };

  const handleResetPeers = () => {
    clientPeerCache.delete(`${ticker.symbol.toUpperCase()}::auto`);
    onChangeCustomPeers?.(null);
    void loadPeers(true);
  };

  const freshnessLabel = useMemo(() => {
    const f = liveResponse?.freshness;
    if (loading) return 'Updating live comparables…';
    if (f === 'live') return 'Live market data';
    if (f === 'delayed') return 'Delayed quote data (~15m) · TTM';
    if (f === 'cached') return 'Cached comparable set · TTM';
    if (f === 'illustrative') return 'Bundled reference set (offline)';
    if (cleanPeers.length > 0 && cleanPeers.every((p) => p.isSeed || p.freshness === 'illustrative')) {
      return 'Bundled reference set';
    }
    return 'Comparable data unavailable';
  }, [liveResponse?.freshness, loading, cleanPeers]);

  const getCellValue = (
    src: {
      marketCap?: number | null;
      marketCapCurrency?: string;
      currency?: string;
      pe?: number | null;
      evEbitda?: number | null;
      evSales?: number | null;
      pb?: number | null;
      roe?: number | null;
      roa?: number | null;
      operatingMargin?: number | null;
      revenueGrowth?: number | null;
    },
    colKey: PeerSortKey,
    curSym: string,
    curCode?: string,
  ): string => {
    switch (colKey) {
      case 'marketCap':
        return formatPeerMarketCap(src.marketCap, curSym, curCode);
      case 'pe':
        return formatRatio(src.pe, 1);
      case 'evEbitda':
        return formatRatio(src.evEbitda, 1);
      case 'evSales':
        return formatRatio(src.evSales, 1);
      case 'pb':
        return formatRatio(src.pb, 2);
      case 'roe':
        return formatSignedRate(src.roe, 1);
      case 'roa':
        return formatSignedRate(src.roa, 2);
      case 'operatingMargin':
        return formatSignedRate(src.operatingMargin, 1);
      case 'revenueGrowth':
        return formatSignedRate(src.revenueGrowth, 1);
      default:
        return 'N/A';
    }
  };

  const getStatForCol = (colKey: PeerSortKey) => {
    switch (colKey) {
      case 'marketCap':
        return stats.marketCap;
      case 'pe':
        return stats.pe;
      case 'evEbitda':
        return stats.evEbitda;
      case 'evSales':
        return stats.evSales;
      case 'pb':
        return stats.pb;
      case 'roe':
        return stats.roe;
      case 'roa':
        return stats.roa;
      case 'operatingMargin':
        return stats.operatingMargin;
      case 'revenueGrowth':
        return stats.revenueGrowth;
      default:
        return { value: null, count: 0 };
    }
  };

  const isCustomized = Boolean(customPeerSymbols);

  return (
    <section className={spacious ? 'space-y-5' : 'axiom-card rounded-3xl p-4'}>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-divider)] pb-4">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-[22px]">
            Peer comparison
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)]">
            <span>{ticker.industry || ticker.sector}</span>
            <span aria-hidden="true">·</span>
            <span>
              {cleanPeers.length} comparable{cleanPeers.length === 1 ? '' : 's'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              {loading ? <RefreshCw className="h-3 w-3 animate-spin" /> : null}
              <span>{freshnessLabel}</span>
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add peer</span>
          </button>
          <button
            type="button"
            onClick={() => void loadPeers(true)}
            disabled={loading}
            title="Refresh comparable company metrics"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {isCustomized ? (
            <button
              type="button"
              onClick={handleResetPeers}
              title="Restore automatically discovered peers"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Empty State or Borderless Financial Comparison Table */}
      {cleanPeers.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-12 text-center">
          <p className="text-sm font-medium text-[var(--ink-primary)]">
            {loading
              ? 'Loading comparable companies…'
              : 'Comparable companies are currently unavailable.'}
          </p>
          <p className="mt-1 max-w-md text-xs text-[var(--ink-muted)]">
            {loading
              ? `Fetching verified industry peers for ${ticker.symbol}.`
              : 'No verified comparables could be retrieved automatically, and synthetic peers are disabled to preserve data integrity.'}
          </p>
          {!loading ? (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-solid-bg)] px-4 py-2 text-xs font-semibold text-[var(--accent-solid-ink)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Peer</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div className="w-full overflow-x-auto axiom-table-frame">
          <table className="w-full min-w-[680px] border-collapse text-right text-sm tabular-nums">
            <thead>
              <tr className="border-b border-[var(--border-divider)] text-[12px] font-medium text-[var(--ink-muted)]">
                <th className="sticky left-0 z-10 min-w-[190px] bg-[var(--bg-canvas)] py-3 pr-4 text-left font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)]"
                  >
                    <span>Company</span>
                    {sortKey === 'name' ? (
                      sortDir === 'asc' ? (
                        <ArrowUp className="h-3 w-3" />
                      ) : (
                        <ArrowDown className="h-3 w-3" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3 w-3 opacity-45" />
                    )}
                  </button>
                </th>
                {columns.map((col) => {
                  const activeSort = sortKey === col.key;
                  return (
                    <th key={col.key} className="whitespace-nowrap px-3 py-3 font-medium">
                      <div className="inline-flex items-center justify-end gap-1">
                        <ConceptLabel
                          title={col.tipTitle}
                          definition={col.tipDef}
                          className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ink-muted)]"
                        >
                          <Info className="h-3 w-3 opacity-60" />
                        </ConceptLabel>
                        <button
                          type="button"
                          onClick={() => toggleSort(col.key)}
                          className={`inline-flex items-center gap-1 transition-colors hover:text-[var(--ink-primary)] ${
                            activeSort ? 'font-semibold text-[var(--ink-primary)]' : ''
                          }`}
                        >
                          <span>{col.label}</span>
                          {activeSort ? (
                            sortDir === 'asc' ? (
                              <ArrowUp className="h-3 w-3" />
                            ) : (
                              <ArrowDown className="h-3 w-3" />
                            )
                          ) : null}
                        </button>
                      </div>
                    </th>
                  );
                })}
                <th className="w-9 py-3 pl-2" aria-label="Peer actions" />
              </tr>
            </thead>
            <tbody>
              {/* Selected Company Row (subtle neutral shading, excluded from median) */}
              <tr className="border-b border-[var(--border-divider)] bg-[var(--bg-surface)] font-medium text-[var(--ink-primary)]">
                <td className="sticky left-0 z-10 bg-[var(--bg-surface)] py-3 pr-4 text-left">
                  <div className="font-semibold text-[var(--ink-primary)]">
                    {ticker.name}
                  </div>
                  <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                    {ticker.symbol} · Selected
                  </div>
                </td>
                {columns.map((col) => (
                  <td
                    key={`sel-${col.key}`}
                    className="whitespace-nowrap px-3 py-3 font-mono text-[13.5px] font-semibold text-[var(--ink-primary)]"
                  >
                    {getCellValue(
                      selectedMetrics,
                      col.key,
                      ticker.currencySymbol,
                      ticker.currency,
                    )}
                  </td>
                ))}
                <td className="py-3 pl-2" />
              </tr>

              {/* Genuine Comparable Rows */}
              {sortedPeers.map((peer) => (
                <tr
                  key={peer.ticker}
                  className="group border-b border-[var(--border-hairline)] transition-colors hover:bg-[var(--bg-hover)]/60"
                >
                  <td className="sticky left-0 z-10 bg-[var(--bg-canvas)] py-3 pr-4 text-left transition-colors group-hover:bg-[var(--bg-hover)]">
                    {onOpenPeerValuation ? (
                      <button
                        type="button"
                        onClick={() => onOpenPeerValuation(peer.ticker)}
                        title={`Open ${peer.ticker} valuation`}
                        className="group/btn flex items-start gap-1 text-left"
                      >
                        <div>
                          <div className="font-medium text-[var(--ink-primary)] group-hover/btn:underline">
                            {peer.name}
                          </div>
                          <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                            {peer.ticker}
                            {peer.exchange ? ` · ${peer.exchange}` : ''}
                          </div>
                        </div>
                        <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] opacity-0 transition-opacity group-hover/btn:opacity-100" />
                      </button>
                    ) : (
                      <div>
                        <div className="font-medium text-[var(--ink-primary)]">
                          {peer.name}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                          {peer.ticker}
                        </div>
                      </div>
                    )}
                  </td>

                  {columns.map((col) => (
                    <td
                      key={`${peer.ticker}-${col.key}`}
                      className="whitespace-nowrap px-3 py-3 font-mono text-[13.5px] text-[var(--ink-secondary)]"
                    >
                      {getCellValue(
                        peer,
                        col.key,
                        peer.currency || ticker.currencySymbol,
                        peer.marketCapCurrency,
                      )}
                    </td>
                  ))}

                  <td className="py-3 pl-2 text-right">
                    {onChangeCustomPeers ? (
                      <button
                        type="button"
                        onClick={() => handleRemovePeer(peer.ticker)}
                        aria-label={`Remove ${peer.ticker} from peer comparison`}
                        title="Remove peer"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-muted)] opacity-65 transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)] hover:opacity-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}

              {/* Subtle Divider + Peer Median */}
              <tr className="border-t border-[var(--border-strong)] font-semibold text-[var(--ink-primary)]">
                <td className="sticky left-0 z-10 bg-[var(--bg-canvas)] py-3.5 pr-4 text-left text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                  Peer median
                </td>
                {columns.map((col) => {
                  const st = getStatForCol(col.key);
                  let display = 'N/A';
                  if (st.value !== null && st.count > 0) {
                    if (col.key === 'marketCap') {
                      display = formatPeerMarketCap(
                        st.value,
                        ticker.currencySymbol,
                        ticker.currency,
                      );
                    } else if (col.key === 'roe' || col.key === 'operatingMargin' || col.key === 'revenueGrowth') {
                      display = `${st.value.toFixed(1)}%`;
                    } else if (col.key === 'roa') {
                      display = `${st.value.toFixed(2)}%`;
                    } else if (col.key === 'pb') {
                      display = `${st.value.toFixed(2)}×`;
                    } else {
                      display = `${st.value.toFixed(1)}×`;
                    }
                  }
                  return (
                    <td
                      key={`med-${col.key}`}
                      className="whitespace-nowrap px-3 py-3.5 font-mono text-[13.5px] font-semibold text-[var(--ink-primary)]"
                    >
                      <span>{display}</span>
                      {st.count > 0 ? (
                        <span className="ml-1 text-[10px] font-normal text-[var(--ink-muted)]">
                          ({st.count})
                        </span>
                      ) : null}
                    </td>
                  );
                })}
                <td className="py-3.5 pl-2" />
              </tr>

              {/* Premium / Discount vs Peer Median */}
              <tr className="border-b border-[var(--border-divider)] text-xs text-[var(--ink-muted)]">
                <td className="sticky left-0 z-10 bg-[var(--bg-canvas)] py-3 pr-4 text-left font-medium">
                  Premium / Discount
                </td>
                {columns.map((col) => {
                  const st = getStatForCol(col.key);
                  const selVal = selectedMetrics[col.key as keyof typeof selectedMetrics];
                  if (col.isMultiple) {
                    const prem = computeMultiplePremiumPct(selVal, st);
                    return (
                      <td
                        key={`prem-${col.key}`}
                        className="whitespace-nowrap px-3 py-3 font-mono text-[12.5px] font-medium text-[var(--ink-secondary)]"
                      >
                        {formatDiff(prem, '%')}
                      </td>
                    );
                  }
                  if (col.isSpreadPp) {
                    const diffPp = computeSpreadPp(selVal, st);
                    return (
                      <td
                        key={`prem-${col.key}`}
                        className="whitespace-nowrap px-3 py-3 font-mono text-[12.5px] font-medium"
                        style={{
                          color:
                            diffPp === null
                              ? 'var(--ink-muted)'
                              : diffPp >= 0
                                ? 'var(--pos-ink)'
                                : 'var(--neg-ink)',
                        }}
                      >
                        {formatDiff(diffPp, ' pp')}
                      </td>
                    );
                  }
                  return (
                    <td
                      key={`prem-${col.key}`}
                      className="whitespace-nowrap px-3 py-3 font-mono text-[12.5px] text-[var(--ink-muted)]"
                    >
                      —
                    </td>
                  );
                })}
                <td className="py-3 pl-2" />
              </tr>
            </tbody>
          </table>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
            <span>
              Numbers in parentheses show valid comparable count (N/A and negative-earnings multiples excluded). Selected company excluded from medians.
            </span>
            {liveResponse?.note ? <span>{liveResponse.note}</span> : null}
          </div>
        </div>
      )}

      {/* Add Peer Modal using Universal Equity Search */}
      <AssetSearchModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        placeholder="Search listed competitors (e.g. ICICIBANK.NS, INFY.NS, MSFT, DELL)..."
        liveSectionLabel="Matching Listed Equities"
        savedSectionLabel="Current Comparable Set"
        savedItems={cleanPeers.map((p) => ({
          id: p.ticker,
          symbol: p.ticker,
          name: p.name,
          sublabel: p.exchange || 'Comparable Equity',
          priceText: p.pe ? `${p.pe.toFixed(1)}× P/E` : 'N/A',
          dayChangePct: 0,
        }))}
        activeId=""
        hasRemovedSeeds={isCustomized}
        onRestoreDefaults={handleResetPeers}
        onSelectSaved={(sym) => {
          onOpenPeerValuation?.(sym);
          setAddOpen(false);
        }}
        onSearchRemote={handleSearchPeer}
        onSelectRemote={async (m) => {
          handleAddPeer(m);
          setAddOpen(false);
        }}
      />
    </section>
  );
}
