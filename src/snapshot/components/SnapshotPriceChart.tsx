import { Loader2, Maximize2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useBackClose } from '../../hooks/useBackClose';
import { useElementSize } from '../../hooks/useElementSize';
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
  isIllustrativeFallback?: boolean;
}

const MARKET_RANGES: ChartRange[] = ['1D', '1W', '1M', '1Y', '5Y', 'MAX'];

function formatAxisTickDate(iso: string, period: SnapshotChartPeriod): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const d = new Date(ms);
  if (period === '1D' || period === '1W') {
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  if (period === '5Y' || period === 'MAX') {
    return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' });
}

export function SnapshotPriceChart({
  mode,
  symbol,
  currencySymbol,
  kind,
  amfiHistory = [],
  returnNote,
  isIllustrativeFallback = false,
}: SnapshotPriceChartProps) {
  const [period, setPeriod] = useState<SnapshotChartPeriod>('1Y');
  const [candles, setCandles] = useState<ChartCandle[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const reqSeqRef = useRef(0);

  const { ref: inlineChartBoxRef, width: inlineBoxW } =
    useElementSize<HTMLDivElement>(860, 340);
  const { ref: modalChartBoxRef, width: modalBoxW } =
    useElementSize<HTMLDivElement>(960, 380);

  useBackClose(expanded, () => setExpanded(false));

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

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
        .map((p) => ({ date: p.date, close: p.nav, volume: 0, ms: Date.parse(p.date) }))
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
      const target = filtered.length >= 2 ? filtered : parsed;
      return target.map((p) => ({ date: p.date, close: p.close, volume: 0 }));
    }

    return candles
      .filter((c) => Number.isFinite(c.close) && c.close > 0)
      .map((c) => ({
        date: c.date,
        close: c.close,
        volume: Number.isFinite(c.volume) && c.volume > 0 ? c.volume : 0,
      }));
  }, [mode, amfiHistory, candles, period]);

  const hasGenuineVolume =
    mode !== 'amfi_nav' &&
    !isIllustrativeFallback &&
    series.some((s) => s.volume > 0);

  const changePct = useMemo(() => {
    if (series.length < 2) return null;
    const first = series[0].close;
    const last = series[series.length - 1].close;
    if (first <= 0) return null;
    return ((last - first) / first) * 100;
  }, [series]);

  const activePoint =
    hoverIdx !== null && series[hoverIdx]
      ? series[hoverIdx]
      : series.length > 0
        ? series[series.length - 1]
        : null;

  const isPositive = (changePct ?? 0) >= 0;
  const strokeColor = isPositive ? 'var(--pos-color)' : 'var(--neg-color)';

  const renderSvgChart = (isModal: boolean) => {
    const measuredW = isModal ? modalBoxW : inlineBoxW;
    const svgW = Math.max(300, measuredW);
    const svgH = isModal ? 380 : svgW < 520 ? 300 : 340;
    const padR = 16;
    const padT = 18;
    const padB = 34;
    const volH = hasGenuineVolume ? 46 : 0;
    const volGap = hasGenuineVolume ? 14 : 0;
    const plotH = svgH - padT - padB - volH - volGap;

    if (loading) {
      return (
        <div className="flex h-[320px] items-center justify-center gap-2 text-xs text-[var(--ink-muted)] sm:h-[360px]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="font-mono">Loading {period} history...</span>
        </div>
      );
    }

    if (error || series.length < 2) {
      return (
        <div className="flex h-[320px] items-center justify-center px-4 text-center text-xs text-[var(--ink-muted)] sm:h-[360px]">
          {error || 'Not enough historical data points to render a chart for this period.'}
        </div>
      );
    }

    const closes = series.map((s) => s.close);
    const min = Math.min(...closes);
    const max = Math.max(...closes);
    const span = Math.max(1e-6, max - min);
    const maxVol = hasGenuineVolume ? Math.max(1, ...series.map((s) => s.volume)) : 1;

    const rawTicks = [0, 0.33, 0.67, 1].map((t) => ({
      frac: t,
      val: max - span * t,
      y: padT + plotH * t,
      label: formatSnapshotPrice(max - span * t, currencySymbol),
    }));
    const maxTickLen = rawTicks.reduce((m, tk) => Math.max(m, tk.label.length), 0);
    const padL = Math.max(svgW < 480 ? 64 : 74, Math.ceil(maxTickLen * 7.2) + 14);
    const plotW = Math.max(120, svgW - padL - padR);

    const pts = series.map((s, i) => ({
      x: padL + (i / Math.max(1, series.length - 1)) * plotW,
      y: padT + (1 - (s.close - min) / span) * plotH,
      vol: s.volume,
      close: s.close,
      date: s.date,
    }));

    const linePath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

    const yTicks = rawTicks;

    const xTickIndices = Array.from(
      new Set([
        0,
        Math.floor((series.length - 1) * 0.33),
        Math.floor((series.length - 1) * 0.67),
        series.length - 1,
      ]),
    );

    const activeCoord =
      hoverIdx !== null && pts[hoverIdx] ? pts[hoverIdx] : pts[pts.length - 1];
    const barW = Math.max(1.5, Math.min(8, (plotW / pts.length) * 0.65));

    return (
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        style={{ height: `${svgH}px` }}
        role="img"
        aria-label={`${symbol} ${period} price chart${changePct !== null ? `, change ${changePct.toFixed(1)}%` : ''}`}
        className="block w-full select-none"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={`snapGrad-${symbol}-${isModal ? 'm' : 'p'}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.16" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Horizontal Gridlines & Left Y-Axis Price Labels */}
        {yTicks.map((tk, idx) => (
          <g key={`yt-${idx}`}>
            <line
              x1={padL}
              y1={tk.y}
              x2={padL + plotW}
              y2={tk.y}
              stroke="var(--grid-line)"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
            <text
              x={padL - 8}
              y={tk.y + 4}
              textAnchor="end"
              fill="var(--ink-muted)"
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
            >
              {formatSnapshotPrice(tk.val, currencySymbol)}
            </text>
          </g>
        ))}

        {/* Genuine Volume Bars when Available */}
        {hasGenuineVolume
          ? pts.map((pt, i) => {
              const barH = (pt.vol / maxVol) * volH;
              const barY = padT + plotH + volGap + (volH - barH);
              const isUp = i === 0 || pt.close >= pts[i - 1].close;
              return (
                <rect
                  key={`vol-${i}`}
                  x={pt.x - barW / 2}
                  y={barY}
                  width={barW}
                  height={Math.max(1, barH)}
                  rx={1}
                  fill={isUp ? 'var(--pos-color)' : 'var(--neg-color)'}
                  opacity={hoverIdx === i ? 0.65 : 0.28}
                />
              );
            })
          : null}

        <path d={areaPath} fill={`url(#snapGrad-${symbol}-${isModal ? 'm' : 'p'})`} />
        <path
          d={linePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth={2.25}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* X-Axis Date Labels */}
        {xTickIndices.map((idx) => {
          const pt = pts[idx];
          if (!pt) return null;
          return (
            <text
              key={`xt-${idx}`}
              x={pt.x}
              y={svgH - 8}
              textAnchor={idx === 0 ? 'start' : idx === series.length - 1 ? 'end' : 'middle'}
              fill="var(--ink-muted)"
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
            >
              {formatAxisTickDate(pt.date, period)}
            </text>
          );
        })}

        {/* Active Crosshair */}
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
              r={4.5}
              fill={strokeColor}
              stroke="var(--bg-canvas)"
              strokeWidth={2}
            />
          </g>
        ) : null}

        {/* Touch & Mouse Scrub Hit Zones */}
        {pts.map((pt, i) => {
          const sliceW = plotW / Math.max(1, pts.length);
          return (
            <rect
              key={`hit-${i}`}
              x={pt.x - sliceW / 2}
              y={padT}
              width={sliceW}
              height={plotH + volGap + volH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
              onTouchStart={() => setHoverIdx(i)}
            />
          );
        })}
      </svg>
    );
  };

  return (
    <section className="space-y-3">
      {/* Clean Chart Controls Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2 className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
              {kind === 'fund' && mode === 'amfi_nav' ? 'NAV history' : 'Price history'}
            </h2>
            {changePct !== null ? (
              <span
                className="font-mono text-sm font-semibold tabular-nums"
                style={{ color: isPositive ? 'var(--pos-ink)' : 'var(--neg-ink)' }}
              >
                {isPositive ? '+' : '−'}
                {Math.abs(changePct).toFixed(1)}% ({period})
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-xs text-[var(--ink-muted)] tabular-nums">
            {activePoint ? (
              <>
                <span className="font-semibold text-[var(--ink-primary)]">
                  {formatSnapshotPrice(activePoint.close, currencySymbol)}
                </span>
                <span>·</span>
                <span>{formatSnapshotDate(activePoint.date)}</span>
              </>
            ) : null}
            {isIllustrativeFallback ? (
              <span className="rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--neg-ink)]">
                Illustrative fallback curve
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {supportedPeriods.length > 0 ? (
            <div
              role="group"
              aria-label="Chart time period"
              className="inline-flex flex-wrap items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
            >
              {supportedPeriods.map((p) => {
                const active = period === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriod(p)}
                    aria-pressed={active}
                    className={`min-h-[30px] rounded-lg px-2.5 font-mono text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[var(--accent-solid-bg)] font-semibold text-[var(--accent-solid-ink)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label="Expand price history chart"
            title="Expand chart"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Borderless Canvas Plot */}
      <div ref={inlineChartBoxRef} className="w-full overflow-hidden">
        {renderSvgChart(false)}
      </div>

      <p className="text-[11px] text-[var(--ink-muted)]">{returnNote}</p>

      {/* Expanded Chart Modal */}
      <AnimatePresence>
        {expanded ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setExpanded(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-0 backdrop-blur-sm sm:p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`${symbol} Expanded Price Chart`}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-full flex-col justify-between bg-[var(--bg-canvas)] p-5 shadow-2xl sm:h-auto sm:max-h-[90vh] sm:w-[92vw] sm:max-w-5xl sm:rounded-3xl sm:border sm:border-[var(--border-strong)] sm:p-7"
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs text-[var(--ink-muted)]">
                    {symbol} · {period}
                  </span>
                  <h3 className="text-lg font-semibold text-[var(--ink-primary)]">
                    {kind === 'fund' && mode === 'amfi_nav' ? 'NAV History' : 'Price History'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  aria-label="Close expanded chart"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div ref={modalChartBoxRef} className="w-full overflow-hidden">
                {renderSvgChart(true)}
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
