import { Loader2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchPriceChart } from '../../services/api';
import type {
  ChartCandle,
  ChartRange,
  MutualFundNavPoint,
} from '../../types/valuation';
import { formatSnapshotDate, formatSnapshotPrice } from '../utils/formatters';

type SnapshotChartPeriod = ChartRange | '3Y';

interface SnapshotPriceChartProps {
  mode: 'market' | 'amfi_nav';
  symbol: string;
  currencySymbol: string;
  kind: 'equity' | 'fund' | 'crypto';
  amfiHistory?: MutualFundNavPoint[];
  returnNote: string;
}

const MARKET_RANGES: ChartRange[] = ['1D', '1W', '1M', '1Y', '5Y', 'MAX'];

export function SnapshotPriceChart({
  mode,
  symbol,
  currencySymbol,
  kind,
  amfiHistory = [],
  returnNote,
}: SnapshotPriceChartProps) {
  const [period, setPeriod] = useState<SnapshotChartPeriod>('1Y');
  const [candles, setCandles] = useState<ChartCandle[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const reqSeqRef = useRef(0);

  // Determine supported periods for AMFI NAV history dynamically from actual date span
  const supportedPeriods = useMemo<SnapshotChartPeriod[]>(() => {
    if (mode !== 'amfi_nav') {
      return MARKET_RANGES;
    }
    const valid = amfiHistory
      .map((p) => ({ ...p, ms: Date.parse(p.date) }))
      .filter((p) => Number.isFinite(p.ms) && p.nav > 0)
      .sort((a, b) => a.ms - b.ms);
    if (valid.length < 2) return [];
    const spanDays = (valid[valid.length - 1].ms - valid[0].ms) / 86_400_000;
    const out: SnapshotChartPeriod[] = [];
    if (spanDays >= 25) out.push('1M');
    if (spanDays >= 170) out.push('6M');
    if (spanDays >= 330) out.push('1Y');
    if (spanDays >= 3 * 330) out.push('3Y');
    if (spanDays >= 5 * 330) out.push('5Y');
    out.push('MAX');
    return out;
  }, [mode, amfiHistory]);

  // Keep selected period valid when switching between market and AMFI assets
  useEffect(() => {
    if (supportedPeriods.length === 0) return;
    if (!supportedPeriods.includes(period)) {
      setPeriod(
        supportedPeriods.includes('1Y')
          ? '1Y'
          : supportedPeriods[supportedPeriods.length - 1],
      );
    }
  }, [supportedPeriods, period]);

  // Fetch market chart with sequence guard against rapid asset switching
  useEffect(() => {
    setHoverIdx(null);
    if (mode === 'amfi_nav') {
      setLoading(false);
      setError(null);
      return;
    }

    const seq = ++reqSeqRef.current;
    const range: ChartRange = period === '3Y' ? '5Y' : period;
    setLoading(true);
    setError(null);
    setCandles([]);

    fetchPriceChart(symbol, range)
      .then((res) => {
        if (reqSeqRef.current !== seq) return;
        setCandles(res.quotes || []);
      })
      .catch(() => {
        if (reqSeqRef.current !== seq) return;
        setCandles([]);
        setError('Historical price series is currently unavailable for this period.');
      })
      .finally(() => {
        if (reqSeqRef.current === seq) {
          setLoading(false);
        }
      });
  }, [mode, symbol, period]);

  const series = useMemo(() => {
    if (mode === 'amfi_nav') {
      const parsed = amfiHistory
        .map((p) => ({ date: p.date, close: p.nav, ms: Date.parse(p.date) }))
        .filter((p) => Number.isFinite(p.ms) && p.close > 0)
        .sort((a, b) => a.ms - b.ms);
      if (parsed.length === 0) return [];
      const latestMs = parsed[parsed.length - 1].ms;
      const daysMap: Record<string, number> = {
        '1M': 32,
        '6M': 185,
        '1Y': 366,
        '3Y': 3 * 366,
        '5Y': 5 * 366,
      };
      const days = daysMap[period];
      const filtered = days
        ? parsed.filter((p) => p.ms >= latestMs - days * 86_400_000)
        : parsed;
      return (filtered.length >= 2 ? filtered : parsed).map((p) => ({
        date: p.date,
        value: p.close,
      }));
    }

    return candles.map((c) => ({ date: c.date, value: c.close }));
  }, [mode, amfiHistory, period, candles]);

  const firstVal = series[0]?.value ?? 0;
  const lastVal = series[series.length - 1]?.value ?? 0;
  const changePct =
    firstVal > 0 ? ((lastVal - firstVal) / firstVal) * 100 : null;
  const isPositive = (changePct ?? 0) >= 0;
  const strokeColor = isPositive ? 'var(--pos-color)' : 'var(--neg-color)';

  const svgW = 720;
  const svgH = 220;
  const padL = 8;
  const padR = 8;
  const padT = 14;
  const padBot = 14;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padBot;

  const { linePath, areaPath, pts } = useMemo(() => {
    if (series.length < 2) {
      return {
        linePath: '',
        areaPath: '',
        pts: [] as Array<{ x: number; y: number }>,
      };
    }
    const vals = series.map((s) => s.value);
    let min = Math.min(...vals);
    let max = Math.max(...vals);
    if (Math.abs(max - min) < 1e-6) {
      min *= 0.96;
      max *= 1.04;
    }
    const span = Math.max(1e-6, max - min);
    const n = series.length - 1;
    const points = series.map((s, i) => ({
      x: padL + (i / n) * plotW,
      y: padT + plotH - ((s.value - min) / span) * plotH,
    }));
    const lp = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ');
    const baseline = padT + plotH;
    const ap = `${lp} L ${points[points.length - 1].x.toFixed(2)} ${baseline.toFixed(2)} L ${points[0].x.toFixed(2)} ${baseline.toFixed(2)} Z`;
    return { linePath: lp, areaPath: ap, pts: points };
  }, [series, plotW, plotH]);

  const activePoint =
    hoverIdx !== null && series[hoverIdx]
      ? series[hoverIdx]
      : series[series.length - 1] || null;
  const activeCoord = hoverIdx !== null && pts[hoverIdx] ? pts[hoverIdx] : null;

  return (
    <section
      className="axiom-card rounded-3xl p-4 sm:p-5"
      aria-label={`${symbol} historical chart`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="micro-label">
            {mode === 'amfi_nav' ? 'Historical NAV' : 'Price History'}
          </span>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {activePoint ? (
              <span className="font-mono text-sm font-bold text-[var(--ink-primary)] tabular-nums">
                {formatSnapshotPrice(activePoint.value, currencySymbol, kind)}
              </span>
            ) : null}
            {changePct !== null ? (
              <span
                className="rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums"
                style={{
                  color: isPositive ? 'var(--pos-ink)' : 'var(--neg-ink)',
                  backgroundColor: isPositive ? 'var(--pos-bg)' : 'var(--neg-bg)',
                  borderColor: isPositive ? 'var(--pos-border)' : 'var(--neg-border)',
                }}
              >
                {isPositive ? '+' : ''}
                {changePct.toFixed(1)}% ({period})
              </span>
            ) : null}
            {activePoint ? (
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                {formatSnapshotDate(activePoint.date)}
              </span>
            ) : null}
          </div>
        </div>

        {/* Supported Period Selector */}
        {supportedPeriods.length > 0 ? (
          <div
            role="group"
            aria-label="Chart time period"
            className="flex flex-wrap items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1"
          >
            {supportedPeriods.map((p) => {
              const active = period === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  aria-pressed={active}
                  className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* SVG Plot */}
      <div className="axiom-subcard mt-3 h-52 w-full overflow-hidden rounded-2xl p-2 sm:h-60">
        {loading ? (
          <div className="flex h-full items-center justify-center gap-2 text-xs text-[var(--ink-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="font-mono">Loading {period} history...</span>
          </div>
        ) : error || series.length < 2 ? (
          <div className="flex h-full items-center justify-center px-4 text-center text-xs text-[var(--ink-muted)]">
            {error || 'Not enough historical data points to render a chart for this period.'}
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            role="img"
            aria-label={`${symbol} ${period} price chart${changePct !== null ? `, change ${changePct.toFixed(1)}%` : ''}`}
            className="h-full w-full select-none"
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id={`snapGrad-${symbol}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.18" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {[0.25, 0.5, 0.75].map((t) => {
              const y = padT + plotH * t;
              return (
                <line
                  key={t}
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  stroke="var(--grid-line)"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
              );
            })}

            {areaPath ? (
              <path d={areaPath} fill={`url(#snapGrad-${symbol})`} />
            ) : null}
            {linePath ? (
              <path
                d={linePath}
                fill="none"
                stroke={strokeColor}
                strokeWidth={2.25}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}

            {activeCoord ? (
              <g>
                <line
                  x1={activeCoord.x}
                  y1={padT}
                  x2={activeCoord.x}
                  y2={padT + plotH}
                  stroke="var(--ink-muted)"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
                <circle
                  cx={activeCoord.x}
                  cy={activeCoord.y}
                  r={4}
                  fill={strokeColor}
                  stroke="var(--bg-panel)"
                  strokeWidth={1.5}
                />
              </g>
            ) : null}

            {pts.map((pt, i) => {
              const sliceW = plotW / Math.max(1, pts.length);
              return (
                <rect
                  key={i}
                  x={pt.x - sliceW / 2}
                  y={padT}
                  width={sliceW}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(i)}
                  onTouchStart={() => setHoverIdx(i)}
                />
              );
            })}
          </svg>
        )}
      </div>

      <p className="mt-2 text-[11px] text-[var(--ink-muted)]">{returnNote}</p>
    </section>
  );
}
