import { ArrowUpRight, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fetchPriceChart } from '../../services/api';
import type {
  AssetWorkspace,
  ChartCandle,
  ChartRange,
  MutualFundNavPoint,
} from '../../types/valuation';
import { computeTwoDateReturn } from '../../workspace/tableUtils';
import type { DensityMode } from '../../workspace/types';
import { FinancialTable, type FinancialTableColumn } from './FinancialTable';

interface HistoricalPriceRow {
  id: string;
  date: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number;
  adjClose: number | null;
  absChange: number | null;
  changePct: number | null;
  volume: number | null;
  turnover: number | null;
}

const PRESETS: ReadonlyArray<{ id: string; label: string; apiRange: ChartRange; days?: number }> = [
  { id: '1M', label: '1M', apiRange: '1M', days: 32 },
  { id: '3M', label: '3M', apiRange: '6M', days: 95 },
  { id: '6M', label: '6M', apiRange: '6M', days: 190 },
  { id: 'YTD', label: 'YTD', apiRange: '1Y' },
  { id: '1Y', label: '1Y', apiRange: '1Y', days: 370 },
  { id: '3Y', label: '3Y', apiRange: '5Y', days: 1100 },
  { id: '5Y', label: '5Y', apiRange: '5Y', days: 1850 },
  { id: '10Y', label: '10Y', apiRange: 'MAX', days: 3660 },
  { id: 'MAX', label: 'MAX', apiRange: 'MAX' },
];

type IntervalType = 'daily' | 'weekly' | 'monthly';

interface HistoricalPricesTabProps {
  symbol: string;
  name: string;
  workspace: AssetWorkspace;
  currencySymbol: string;
  fundHistory?: MutualFundNavPoint[];
  density?: DensityMode;
  onLaunchSimulation?: (symbol: string) => void;
}

function aggregateInterval(candles: ChartCandle[], interval: IntervalType): ChartCandle[] {
  if (interval === 'daily' || candles.length <= 1) return candles;
  const buckets = new Map<string, ChartCandle[]>();
  for (const c of candles) {
    const d = new Date(c.date);
    if (Number.isNaN(d.getTime())) continue;
    let key: string;
    if (interval === 'monthly') {
      key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    } else {
      const temp = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
      const day = temp.getUTCDay() || 7;
      temp.setUTCDate(temp.getUTCDate() - day + 1);
      key = temp.toISOString().slice(0, 10);
    }
    const list = buckets.get(key) || [];
    list.push(c);
    buckets.set(key, list);
  }
  const out: ChartCandle[] = [];
  for (const list of buckets.values()) {
    list.sort((a, b) => a.date.localeCompare(b.date));
    out.push({
      date: list[list.length - 1].date,
      open: list[0].open,
      high: Math.max(...list.map((x) => x.high)),
      low: Math.min(...list.map((x) => x.low)),
      close: list[list.length - 1].close,
      volume: list.reduce((acc, x) => acc + (x.volume || 0), 0),
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function HistoricalPricesTab({
  symbol,
  name,
  workspace,
  currencySymbol,
  fundHistory,
  density = 'compact',
  onLaunchSimulation,
}: HistoricalPricesTabProps) {
  const isFund = workspace === 'mutual_funds';
  const [presetId, setPresetId] = useState('1Y');
  const [interval, setInterval] = useState<IntervalType>('daily');
  const [newestFirst, setNewestFirst] = useState(true);
  const [dateSearch, setDateSearch] = useState('');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [rawCandles, setRawCandles] = useState<ChartCandle[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickedDates, setPickedDates] = useState<HistoricalPriceRow[]>([]);

  const activePreset = PRESETS.find((p) => p.id === presetId) || PRESETS[4];

  useEffect(() => {
    setPickedDates([]);
    if (isFund) {
      const converted: ChartCandle[] = (fundHistory || [])
        .map((pt) => ({
          date: pt.date,
          open: pt.nav,
          high: pt.nav,
          low: pt.nav,
          close: pt.nav,
          volume: 0,
        }))
        .sort((a, b) => a.date.localeCompare(b.date));
      setRawCandles(converted);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchPriceChart(symbol, activePreset.apiRange)
      .then((res) => {
        if (!cancelled) {
          setRawCandles((res.quotes || []).slice().sort((a, b) => a.date.localeCompare(b.date)));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to fetch price history.');
          setRawCandles([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activePreset.apiRange, fundHistory, isFund, symbol]);

  const rows = useMemo<HistoricalPriceRow[]>(() => {
    let filtered = rawCandles;
    if (customFrom || customTo) {
      filtered = filtered.filter((c) => {
        const d = c.date.slice(0, 10);
        if (customFrom && d < customFrom) return false;
        if (customTo && d > customTo) return false;
        return true;
      });
    } else if (activePreset.id === 'YTD') {
      const jan1 = `${new Date().getFullYear()}-01-01`;
      filtered = filtered.filter((c) => c.date.slice(0, 10) >= jan1);
    } else if (activePreset.days) {
      const cutoff = new Date(Date.now() - activePreset.days * 86_400_000).toISOString().slice(0, 10);
      filtered = filtered.filter((c) => c.date.slice(0, 10) >= cutoff);
    }

    const grouped = aggregateInterval(filtered, interval);
    const computed: HistoricalPriceRow[] = grouped.map((c, idx) => {
      const prev = idx > 0 ? grouped[idx - 1].close : null;
      const absChange = prev !== null ? c.close - prev : null;
      const changePct = prev !== null && prev > 0 ? (absChange! / prev) * 100 : null;
      const turnover = !isFund && c.volume > 0 ? c.volume * c.close : null;
      return {
        id: `${c.date}_${idx}`,
        date: c.date.slice(0, 10),
        open: isFund ? null : c.open,
        high: isFund ? null : c.high,
        low: isFund ? null : c.low,
        close: c.close,
        adjClose: null,
        absChange,
        changePct,
        volume: isFund ? null : c.volume,
        turnover,
      };
    });

    const searched = dateSearch.trim()
      ? computed.filter((r) => r.date.includes(dateSearch.trim()))
      : computed;

    return newestFirst ? searched.slice().reverse() : searched;
  }, [activePreset.days, activePreset.id, customFrom, customTo, dateSearch, interval, isFund, newestFirst, rawCandles]);

  const twoDateReturn = useMemo(() => {
    if (pickedDates.length !== 2) return null;
    return computeTwoDateReturn(
      { date: pickedDates[0].date, price: pickedDates[0].close },
      { date: pickedDates[1].date, price: pickedDates[1].close },
    );
  }, [pickedDates]);

  const fmtNum = (n: number | null, dec = 2) => {
    if (n === null || !Number.isFinite(n)) return '—';
    return n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  };

  const fmtVol = (n: number | null) => {
    if (n === null || !Number.isFinite(n) || n <= 0) return '—';
    if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
    return n.toLocaleString('en-US');
  };

  const columns: FinancialTableColumn<HistoricalPriceRow>[] = useMemo(() => {
    if (isFund) {
      return [
        {
          id: 'date',
          label: 'Date',
          sticky: true,
          sortValue: (r) => r.date,
          render: (r) => <span className="font-mono text-[var(--ink-primary)]">{r.date}</span>,
          exportValue: (r) => r.date,
        },
        {
          id: 'close',
          label: `NAV (${currencySymbol})`,
          numeric: true,
          unit: currencySymbol,
          sortValue: (r) => r.close,
          rawValue: (r) => r.close,
          render: (r) => <span className="font-semibold text-[var(--ink-primary)]">{fmtNum(r.close, 4)}</span>,
          exportValue: (r) => Number(r.close.toFixed(4)),
        },
        {
          id: 'abs',
          label: 'Change',
          numeric: true,
          unit: currencySymbol,
          sortValue: (r) => r.absChange,
          rawValue: (r) => r.absChange,
          render: (r) => (
            <span style={{ color: r.absChange === null ? 'var(--ink-muted)' : r.absChange >= 0 ? 'var(--pos-ink)' : 'var(--neg-ink)' }}>
              {r.absChange === null ? '—' : `${r.absChange >= 0 ? '+' : ''}${fmtNum(r.absChange, 4)}`}
            </span>
          ),
          exportValue: (r) => (r.absChange !== null ? Number(r.absChange.toFixed(4)) : ''),
        },
        {
          id: 'pct',
          label: 'Change %',
          numeric: true,
          unit: '%',
          sortValue: (r) => r.changePct,
          rawValue: (r) => r.changePct,
          render: (r) => (
            <span style={{ color: r.changePct === null ? 'var(--ink-muted)' : r.changePct >= 0 ? 'var(--pos-ink)' : 'var(--neg-ink)' }}>
              {r.changePct === null ? '—' : `${r.changePct >= 0 ? '+' : ''}${r.changePct.toFixed(2)}%`}
            </span>
          ),
          exportValue: (r) => (r.changePct !== null ? Number(r.changePct.toFixed(2)) : ''),
        },
      ];
    }

    const priceDec = workspace === 'crypto' ? 4 : 2;
    return [
      {
        id: 'date',
        label: 'Date',
        sticky: true,
        sortValue: (r) => r.date,
        render: (r) => <span className="font-mono text-[var(--ink-primary)]">{r.date}</span>,
        exportValue: (r) => r.date,
      },
      {
        id: 'open',
        label: 'Open',
        numeric: true,
        unit: currencySymbol,
        sortValue: (r) => r.open,
        rawValue: (r) => r.open,
        render: (r) => fmtNum(r.open, priceDec),
        exportValue: (r) => (r.open !== null ? Number(r.open.toFixed(priceDec)) : ''),
      },
      {
        id: 'high',
        label: 'High',
        numeric: true,
        unit: currencySymbol,
        sortValue: (r) => r.high,
        rawValue: (r) => r.high,
        render: (r) => fmtNum(r.high, priceDec),
        exportValue: (r) => (r.high !== null ? Number(r.high.toFixed(priceDec)) : ''),
      },
      {
        id: 'low',
        label: 'Low',
        numeric: true,
        unit: currencySymbol,
        sortValue: (r) => r.low,
        rawValue: (r) => r.low,
        render: (r) => fmtNum(r.low, priceDec),
        exportValue: (r) => (r.low !== null ? Number(r.low.toFixed(priceDec)) : ''),
      },
      {
        id: 'close',
        label: 'Close',
        numeric: true,
        unit: currencySymbol,
        sortValue: (r) => r.close,
        rawValue: (r) => r.close,
        render: (r) => <span className="font-semibold text-[var(--ink-primary)]">{fmtNum(r.close, priceDec)}</span>,
        exportValue: (r) => Number(r.close.toFixed(priceDec)),
      },
      {
        id: 'adjClose',
        label: 'Adj. Close',
        numeric: true,
        unit: currencySymbol,
        hiddenByDefault: true,
        sortValue: (r) => r.adjClose,
        rawValue: (r) => r.adjClose,
        render: (r) => fmtNum(r.adjClose, priceDec),
        exportValue: (r) => (r.adjClose !== null ? Number(r.adjClose.toFixed(priceDec)) : ''),
      },
      {
        id: 'abs',
        label: 'Change',
        numeric: true,
        unit: currencySymbol,
        sortValue: (r) => r.absChange,
        rawValue: (r) => r.absChange,
        render: (r) => (
          <span style={{ color: r.absChange === null ? 'var(--ink-muted)' : r.absChange >= 0 ? 'var(--pos-ink)' : 'var(--neg-ink)' }}>
            {r.absChange === null ? '—' : `${r.absChange >= 0 ? '+' : '−'}${fmtNum(Math.abs(r.absChange), priceDec)}`}
          </span>
        ),
        exportValue: (r) => (r.absChange !== null ? Number(r.absChange.toFixed(priceDec)) : ''),
      },
      {
        id: 'pct',
        label: 'Change %',
        numeric: true,
        unit: '%',
        sortValue: (r) => r.changePct,
        rawValue: (r) => r.changePct,
        render: (r) => (
          <span style={{ color: r.changePct === null ? 'var(--ink-muted)' : r.changePct >= 0 ? 'var(--pos-ink)' : 'var(--neg-ink)' }}>
            {r.changePct === null ? '—' : `${r.changePct >= 0 ? '+' : ''}${r.changePct.toFixed(2)}%`}
          </span>
        ),
        exportValue: (r) => (r.changePct !== null ? Number(r.changePct.toFixed(2)) : ''),
      },
      {
        id: 'volume',
        label: 'Volume',
        numeric: true,
        unit: 'vol',
        sortValue: (r) => r.volume,
        rawValue: (r) => r.volume,
        render: (r) => fmtVol(r.volume),
        exportValue: (r) => (r.volume !== null ? Math.round(r.volume) : ''),
      },
      {
        id: 'turnover',
        label: 'Turnover',
        numeric: true,
        unit: currencySymbol,
        hiddenByDefault: true,
        sortValue: (r) => r.turnover,
        rawValue: (r) => r.turnover,
        render: (r) => fmtVol(r.turnover),
        exportValue: (r) => (r.turnover !== null ? Math.round(r.turnover) : ''),
      },
    ];
  }, [currencySymbol, isFund, workspace]);

  const selectedRowIds = useMemo(() => new Set(pickedDates.map((d) => d.id)), [pickedDates]);

  const handleRowClick = (row: HistoricalPriceRow) => {
    setPickedDates((prev) => {
      if (prev.some((x) => x.id === row.id)) return prev.filter((x) => x.id !== row.id);
      if (prev.length >= 2) return [prev[1], row];
      return [...prev, row];
    });
  };

  return (
    <div className="space-y-3">
      {/* Range & Interval Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] px-3 py-2">
        <div className="flex flex-wrap items-center gap-0.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setCustomFrom('');
                setCustomTo('');
                setPresetId(p.id);
              }}
              className={`rounded-[4px] px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                presetId === p.id && !customFrom && !customTo
                  ? 'bg-[var(--bg-panel)] font-semibold text-[var(--ink-primary)] shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
            {(['daily', 'weekly', 'monthly'] as const).map((iv) => (
              <button
                key={iv}
                type="button"
                onClick={() => setInterval(iv)}
                className={`rounded-[4px] px-2 py-1 text-[11px] font-medium capitalize ${
                  interval === iv
                    ? 'bg-[var(--bg-panel)] font-semibold text-[var(--ink-primary)] shadow-sm'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                {iv}
              </button>
            ))}
          </div>

          <input
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
            aria-label="From date"
            className="h-7 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 font-mono text-[11px]"
          />
          <span className="text-[11px] text-[var(--ink-muted)]">–</span>
          <input
            type="date"
            value={customTo}
            onChange={(e) => setCustomTo(e.target.value)}
            aria-label="To date"
            className="h-7 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 font-mono text-[11px]"
          />
          <input
            type="search"
            value={dateSearch}
            onChange={(e) => setDateSearch(e.target.value)}
            placeholder="Find date"
            className="h-7 w-28 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-[11px]"
          />
          <button
            type="button"
            onClick={() => setNewestFirst((p) => !p)}
            className="axiom-btn axiom-btn-secondary h-7 px-2 text-[11px]"
          >
            {newestFirst ? 'Newest first' : 'Oldest first'}
          </button>
        </div>
      </div>

      {/* Two-Date Return Calculator Banner */}
      {twoDateReturn ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-[12px]">
          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
            <span className="font-sans font-medium text-[var(--ink-primary)]">
              {twoDateReturn.fromDate} → {twoDateReturn.toDate} ({twoDateReturn.days}d)
            </span>
            <span
              className="font-semibold"
              style={{ color: twoDateReturn.pctReturn >= 0 ? 'var(--pos-ink)' : 'var(--neg-ink)' }}
            >
              {twoDateReturn.absChange >= 0 ? '+' : ''}
              {currencySymbol}
              {twoDateReturn.absChange.toFixed(2)} ({twoDateReturn.pctReturn >= 0 ? '+' : ''}
              {twoDateReturn.pctReturn.toFixed(2)}%)
            </span>
            {twoDateReturn.annualizedReturnPct !== null ? (
              <span className="text-[var(--ink-secondary)]">
                Ann: {twoDateReturn.annualizedReturnPct >= 0 ? '+' : ''}
                {twoDateReturn.annualizedReturnPct.toFixed(2)}%
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {onLaunchSimulation ? (
              <button
                type="button"
                onClick={() => onLaunchSimulation(symbol)}
                className="axiom-btn axiom-btn-primary h-7 px-2.5 text-[11px]"
              >
                <span>Simulate</span>
                <ArrowUpRight className="h-3 w-3" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setPickedDates([])}
              className="axiom-btn axiom-btn-ghost h-7 px-2 text-[11px]"
            >
              Clear
            </button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="flex h-64 items-center justify-center gap-2 rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] text-[12px] text-[var(--ink-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading historical prices for {symbol}...</span>
        </div>
      ) : error ? (
        <div className="rounded-[8px] border border-[var(--neg-border)] bg-[var(--bg-panel)] p-6 text-center text-[12px] text-[var(--neg-ink)]">
          {error}
        </div>
      ) : (
        <FinancialTable
          title={`${name} — Historical ${isFund ? 'NAV' : 'Prices'}`}
          subtitle={`${symbol} · Unit: ${currencySymbol} · Click any 2 rows to calculate period return`}
          rows={rows}
          columns={columns}
          density={density}
          exportFilename={`${symbol.replace(/[^A-Za-z0-9._-]/g, '_')}_prices_${presetId}`}
          onRowClick={handleRowClick}
          selectedRowIds={selectedRowIds}
        />
      )}
    </div>
  );
}
