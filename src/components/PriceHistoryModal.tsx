import { ArrowUpRight, Loader2, TrendingDown, TrendingUp, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { isEtfOrFund } from '../engine/valuation';
import { useElementSize } from '../hooks/useElementSize';
import { fetchPriceChart } from '../services/api';
import type {
  ChartRange,
  PriceChartResponse,
  TickerProfile,
} from '../types/valuation';

interface PriceHistoryModalProps {
  ticker: TickerProfile | null;
  fairValuePerShare: number | null;
  onClose: () => void;
  onOpenAsset?: (symbol: string) => void;
}

const RANGES: ChartRange[] = ['1D', '1W', '1M', '6M', '1Y', '5Y', 'MAX'];

export function PriceHistoryModal({
  ticker,
  fairValuePerShare,
  onClose,
  onOpenAsset,
}: PriceHistoryModalProps) {
  const [range, setRange] = useState<ChartRange>('1Y');
  const [chartData, setChartData] = useState<PriceChartResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [overlayFairValue, setOverlayFairValue] = useState(false);

  const isEtf = ticker ? isEtfOrFund(ticker) : false;
  const allowFairOverlay =
    !isEtf &&
    fairValuePerShare !== null &&
    fairValuePerShare > 0 &&
    range !== '1D' &&
    range !== '1W';

  useEffect(() => {
    if (!ticker) return;
    setHoverIdx(null);
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchPriceChart(ticker.symbol, range)
      .then((res) => {
        if (!cancelled) setChartData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load chart.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [ticker, range]);

  useEffect(() => {
    if (!ticker) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ticker, onClose]);

  const { ref: modalChartBoxRef, width: measuredBoxW } =
    useElementSize<HTMLDivElement>(760, 272);

  const quotes = chartData?.quotes || [];
  const firstClose = quotes[0]?.close ?? ticker?.spotPrice ?? 0;
  const lastClose = quotes[quotes.length - 1]?.close ?? ticker?.spotPrice ?? 0;
  const periodChangePct =
    firstClose > 0 ? ((lastClose - firstClose) / firstClose) * 100 : 0;
  const isPositive = periodChangePct >= 0;
  const strokeColor = isPositive ? 'var(--pos-color)' : 'var(--neg-color)';
  const sym = chartData?.meta.currencySymbol || ticker?.currencySymbol || '$';

  const svgW = Math.max(280, measuredBoxW - 16);
  const svgH = 272;
  const padL = 14;
  const padR = 72;
  const padTop = 18;
  const padBot = 26;
  const plotW = Math.max(120, svgW - padL - padR);
  const plotH = svgH - padTop - padBot;

  const { minVal, maxVal, linePath, areaPath, pts, fairY } = useMemo(() => {
    if (quotes.length === 0) {
      return {
        minVal: 0,
        maxVal: 100,
        linePath: '',
        areaPath: '',
        pts: [] as Array<{ x: number; y: number }>,
        fairY: null as number | null,
      };
    }

    const closes = quotes.map((q) => q.close);
    let min = Math.min(...closes);
    let max = Math.max(...closes);
    if (overlayFairValue && allowFairOverlay && fairValuePerShare) {
      min = Math.min(min, fairValuePerShare);
      max = Math.max(max, fairValuePerShare);
    }
    if (Math.abs(max - min) < 1e-6) {
      min *= 0.95;
      max *= 1.05;
    }
    const pad = (max - min) * 0.1;
    min -= pad;
    max += pad;
    const span = Math.max(1e-6, max - min);

    const n = Math.max(1, quotes.length - 1);
    const points = quotes.map((q, i) => ({
      x: quotes.length === 1 ? padL + plotW / 2 : padL + (i / n) * plotW,
      y: padTop + plotH - ((q.close - min) / span) * plotH,
    }));

    const lp = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ');
    const baseline = padTop + plotH;
    const ap =
      points.length >= 2
        ? `${lp} L ${points[points.length - 1].x.toFixed(2)} ${baseline.toFixed(2)} L ${points[0].x.toFixed(2)} ${baseline.toFixed(2)} Z`
        : '';

    const fy =
      overlayFairValue && allowFairOverlay && fairValuePerShare
        ? padTop + plotH - ((fairValuePerShare - min) / span) * plotH
        : null;

    return { minVal: min, maxVal: max, linePath: lp, areaPath: ap, pts: points, fairY: fy };
  }, [quotes, overlayFairValue, allowFairOverlay, fairValuePerShare, plotW, plotH]);

  const activeCandle =
    hoverIdx !== null && quotes[hoverIdx]
      ? quotes[hoverIdx]
      : quotes[quotes.length - 1] || null;
  const activePt = hoverIdx !== null && pts[hoverIdx] ? pts[hoverIdx] : null;

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    if (range === '1D' || range === '1W') {
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <AnimatePresence>
      {ticker ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
          >
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-base font-bold text-[var(--ink-primary)]">
                    {ticker.symbol}
                  </span>
                  <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
                    {ticker.exchange}
                  </span>
                  {isEtf ? (
                    <span className="rounded-full bg-[var(--accent-solid-bg)] px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--accent-solid-ink)]">
                      ETF / FUND
                    </span>
                  ) : null}
                  {onOpenAsset ? (
                    <button
                      type="button"
                      onClick={() => {
                        const sym = ticker.symbol;
                        onClose();
                        onOpenAsset(sym);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-solid-bg)] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[var(--accent-solid-ink)] transition-opacity hover:opacity-90"
                    >
                      <span>Open Model</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>
                <p className="mt-0.5 text-sm text-[var(--ink-secondary)]">
                  {ticker.name}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="font-mono text-xl font-bold text-[var(--ink-primary)]">
                    {sym}
                    {(activeCandle?.close ?? ticker.spotPrice).toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </div>
                  <span
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold"
                    style={{
                      color: isPositive ? 'var(--pos-ink)' : 'var(--neg-ink)',
                      backgroundColor: isPositive ? 'var(--pos-bg)' : 'var(--neg-bg)',
                      borderColor: isPositive ? 'var(--pos-border)' : 'var(--neg-border)',
                    }}
                  >
                    {isPositive ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    {isPositive ? '+' : ''}
                    {periodChangePct.toFixed(2)}% ({range})
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close price chart"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Timeframe Selector + Overlay Fair Value Toggle */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
                {RANGES.map((r) => {
                  const active = range === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRange(r)}
                      className={`relative rounded-full px-3 py-1 font-mono text-xs font-bold transition-opacity ${
                        active
                          ? 'text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)] hover:opacity-95'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {active ? (
                        <motion.span
                          layoutId="chart-range-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-[var(--accent-solid-bg)]"
                        />
                      ) : null}
                      <span className="relative z-10">{r}</span>
                    </button>
                  );
                })}
              </div>

              {allowFairOverlay ? (
                <button
                  type="button"
                  onClick={() => setOverlayFairValue((prev) => !prev)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-all ${
                    overlayFairValue
                      ? 'bg-[var(--accent-solid-bg)] font-bold text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)] hover:opacity-90'
                      : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span>Overlay Fair Value ({sym}{Math.round(fairValuePerShare!)})</span>
                </button>
              ) : null}
            </div>

            {/* Interactive Scrubbing OHLCV Readout */}
            {activeCandle ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 font-mono text-xs">
                <span className="font-semibold text-[var(--ink-primary)]">
                  {formatDate(activeCandle.date)}
                </span>
                <div className="flex flex-wrap items-center gap-3 text-[var(--ink-secondary)]">
                  <span>O: {sym}{activeCandle.open.toFixed(2)}</span>
                  <span>H: {sym}{activeCandle.high.toFixed(2)}</span>
                  <span>L: {sym}{activeCandle.low.toFixed(2)}</span>
                  <span className="font-bold text-[var(--ink-primary)]">
                    C: {sym}{activeCandle.close.toFixed(2)}
                  </span>
                  <span>
                    Vol: {activeCandle.volume.toLocaleString('en-US')}
                  </span>
                </div>
              </div>
            ) : null}

            {/* Interactive SVG Area Chart */}
            <div
              ref={modalChartBoxRef}
              className="axiom-subcard relative mt-3 h-72 w-full overflow-hidden rounded-2xl p-2"
            >
              {loading ? (
                <div className="flex h-full items-center justify-center gap-2 text-xs text-[var(--ink-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="font-mono">Loading {range} market candles...</span>
                </div>
              ) : error ? (
                <div className="flex h-full items-center justify-center text-xs text-[var(--neg-ink)]">
                  {error}
                </div>
              ) : (
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  style={{ height: `${svgH}px` }}
                  className="block w-full select-none"
                  onMouseLeave={() => setHoverIdx(null)}
                >
                  <defs>
                    <linearGradient id="priceModalGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
                      <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Price Gridlines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                    const y = padTop + plotH * (1 - t);
                    const val = minVal + (maxVal - minVal) * t;
                    return (
                      <g key={t}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={padL + plotW}
                          y2={y}
                          stroke="var(--grid-line)"
                          strokeWidth={1}
                          strokeDasharray="3 3"
                        />
                        <text
                          x={padL + plotW + 8}
                          y={y + 3}
                          fill="var(--ink-muted)"
                          fontSize="10"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {sym}
                          {val >= 1000 ? Math.round(val).toLocaleString('en-US') : val.toFixed(1)}
                        </text>
                      </g>
                    );
                  })}

                  {areaPath ? <path d={areaPath} fill="url(#priceModalGrad)" /> : null}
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

                  {/* Fair Value Overlay Dashed Line */}
                  {fairY !== null && fairValuePerShare ? (
                    <g>
                      <line
                        x1={padL}
                        y1={fairY}
                        x2={padL + plotW}
                        y2={fairY}
                        stroke="var(--ink-primary)"
                        strokeWidth={1.5}
                        strokeDasharray="5 4"
                      />
                      <rect
                        x={padL + plotW - 118}
                        y={Math.max(4, fairY - 22)}
                        width={116}
                        height={18}
                        rx={9}
                        fill="var(--accent-solid-bg)"
                      />
                      <text
                        x={padL + plotW - 60}
                        y={Math.max(16, fairY - 10)}
                        textAnchor="middle"
                        fill="var(--accent-solid-ink)"
                        fontSize="9.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        Fair: {sym}{Math.round(fairValuePerShare)}
                      </text>
                    </g>
                  ) : null}

                  {/* Magnetic Scrubbing Crosshair */}
                  {activePt ? (
                    <g>
                      <line
                        x1={activePt.x}
                        y1={padTop}
                        x2={activePt.x}
                        y2={padTop + plotH}
                        stroke="var(--ink-muted)"
                        strokeWidth={1}
                        strokeDasharray="2 2"
                      />
                      <circle cx={activePt.x} cy={activePt.y} r={6.5} fill={strokeColor} fillOpacity={0.22} />
                      <circle
                        cx={activePt.x}
                        cy={activePt.y}
                        r={3.5}
                        fill={strokeColor}
                        stroke="var(--bg-panel)"
                        strokeWidth={1.5}
                      />
                    </g>
                  ) : null}

                  {/* Hover Hit Overlay */}
                  {pts.map((pt, i) => {
                    const sliceW = plotW / Math.max(1, pts.length);
                    return (
                      <rect
                        key={i}
                        x={pt.x - sliceW / 2}
                        y={padTop}
                        width={sliceW}
                        height={plotH}
                        fill="transparent"
                        onMouseEnter={() => setHoverIdx(i)}
                      />
                    );
                  })}
                </svg>
              )}
            </div>

            {/* Compact Stat Chips */}
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="axiom-subcard rounded-2xl px-3 py-2 font-mono">
                <div className="micro-label">Day Range</div>
                <div className="mt-0.5 text-xs font-bold text-[var(--ink-primary)]">
                  {sym}{(chartData?.meta.dayLow ?? ticker.spotPrice).toFixed(1)} – {sym}
                  {(chartData?.meta.dayHigh ?? ticker.spotPrice).toFixed(1)}
                </div>
              </div>
              <div className="axiom-subcard rounded-2xl px-3 py-2 font-mono">
                <div className="micro-label">52W High</div>
                <div className="mt-0.5 text-xs font-bold text-[var(--ink-primary)]">
                  {sym}{(chartData?.meta.fiftyTwoWeekHigh ?? ticker.week52High).toFixed(2)}
                </div>
              </div>
              <div className="axiom-subcard rounded-2xl px-3 py-2 font-mono">
                <div className="micro-label">52W Low</div>
                <div className="mt-0.5 text-xs font-bold text-[var(--ink-primary)]">
                  {sym}{(chartData?.meta.fiftyTwoWeekLow ?? ticker.week52Low).toFixed(2)}
                </div>
              </div>
              <div className="axiom-subcard rounded-2xl px-3 py-2 font-mono">
                <div className="micro-label">Period Return</div>
                <div
                  className="mt-0.5 text-xs font-bold"
                  style={{ color: isPositive ? 'var(--pos-ink)' : 'var(--neg-ink)' }}
                >
                  {isPositive ? '+' : ''}
                  {periodChangePct.toFixed(2)}%
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
