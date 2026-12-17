import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { formatCompactScale } from '../engine/valuation';
import type {
  ForecastRow,
  HorizonYears,
  TickerProfile,
  ValuationMethodology,
} from '../types/valuation';
import { LearnSubtitle, TermLabel } from './TermPopover';

interface HeroTrajectoryChartProps {
  ticker: TickerProfile;
  rows: ForecastRow[];
  horizonYears: HorizonYears;
  methodology: ValuationMethodology;
  onChangeHorizon: (h: HorizonYears) => void;
}

type SeriesKey = 'fcff' | 'pv' | 'cumPv';

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx.toFixed(2)} ${p0.y.toFixed(2)}, ${cx.toFixed(2)} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }
  return d;
}

function buildAreaPath(
  points: { x: number; y: number }[],
  baselineY: number,
): string {
  if (points.length < 2) return '';
  const curve = buildSmoothPath(points);
  const last = points[points.length - 1];
  const first = points[0];
  return `${curve} L ${last.x.toFixed(2)} ${baselineY.toFixed(2)} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
}

export function HeroTrajectoryChart({
  ticker,
  rows,
  horizonYears,
  methodology,
  onChangeHorizon,
}: HeroTrajectoryChartProps) {
  const [visible, setVisible] = useState<Record<SeriesKey, boolean>>({
    fcff: true,
    pv: true,
    cumPv: true,
  });
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const isBank = methodology === 'residual_income';
  const sym = ticker.currencySymbol;
  const unit = ticker.unitLabel;

  const seriesMeta: {
    key: SeriesKey;
    label: string;
    stroke: string;
    width: number;
    dash?: string;
  }[] = [
    {
      key: 'fcff',
      label: isBank ? 'Excess Ret.' : 'FCFF',
      stroke: 'var(--chart-fcff)',
      width: 2.4,
    },
    {
      key: 'pv',
      label: 'Disc. PV',
      stroke: 'var(--chart-pv)',
      width: 1.85,
      dash: '6 4',
    },
    {
      key: 'cumPv',
      label: 'Cumul. PV (R)',
      stroke: 'var(--chart-cumpv)',
      width: 1.5,
      dash: '2 4',
    },
  ];

  const width = 680;
  const height = 250;
  const padLeft = 56;
  const padRight = 98;
  const padTop = 20;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const baselineY = padTop + plotH;

  const { leftMin, leftMax, leftTicks, coords } = useMemo(() => {
    const leftValues: number[] = [];
    rows.forEach((r) => {
      if (visible.fcff) leftValues.push(r.fcff);
      if (visible.pv) leftValues.push(r.pvFcff);
    });
    if (leftValues.length === 0) {
      rows.forEach((r) => leftValues.push(r.fcff));
    }
    if (leftValues.length === 0) leftValues.push(0, 100);

    let lMin = Math.min(0, ...leftValues);
    let lMax = Math.max(...leftValues);
    if (Math.abs(lMax - lMin) < 1) lMax = lMin + 100;
    const lPad = (lMax - lMin) * 0.12;
    lMin = lMin < 0 ? lMin - lPad : 0;
    lMax = lMax + lPad;

    const cumValues = rows.map((r) => r.cumulativePv);
    let rMin = Math.min(0, ...cumValues);
    let rMax = Math.max(...cumValues);
    if (Math.abs(rMax - rMin) < 1) rMax = rMin + 100;
    const rPad = (rMax - rMin) * 0.12;
    rMin = rMin < 0 ? rMin - rPad : 0;
    rMax = rMax + rPad;

    const tickCount = 4;
    const tks: number[] = [];
    for (let i = 0; i <= tickCount; i++) {
      tks.push(lMin + ((lMax - lMin) * i) / tickCount);
    }

    const n = Math.max(1, rows.length - 1);
    const mapX = (idx: number) =>
      rows.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / n) * plotW;
    const mapLeftY = (val: number) =>
      padTop + plotH - ((val - lMin) / (lMax - lMin)) * plotH;
    const mapRightY = (val: number) =>
      padTop + plotH - ((val - rMin) / (rMax - rMin)) * plotH;

    return {
      leftMin: lMin,
      leftMax: lMax,
      leftTicks: tks,
      coords: {
        fcff: rows.map((r, i) => ({ x: mapX(i), y: mapLeftY(r.fcff), val: r.fcff })),
        pv: rows.map((r, i) => ({ x: mapX(i), y: mapLeftY(r.pvFcff), val: r.pvFcff })),
        cumPv: rows.map((r, i) => ({
          x: mapX(i),
          y: mapRightY(r.cumulativePv),
          val: r.cumulativePv,
        })),
      },
    };
  }, [rows, visible, plotW, plotH]);

  const rightEdgePills = useMemo(() => {
    const active = seriesMeta
      .filter((s) => visible[s.key] && coords[s.key].length > 0)
      .map((s) => {
        const last = coords[s.key][coords[s.key].length - 1];
        return {
          key: s.key,
          x: last.x,
          y: Math.min(padTop + plotH - 10, Math.max(padTop + 10, last.y)),
          val: last.val,
        };
      })
      .sort((a, b) => a.y - b.y);

    for (let i = 1; i < active.length; i++) {
      if (active[i].y - active[i - 1].y < 23) {
        active[i].y = active[i - 1].y + 23;
      }
    }
    const maxY = padTop + plotH - 8;
    for (let i = active.length - 1; i >= 0; i--) {
      if (active[i].y > maxY) {
        active[i].y = maxY - (active.length - 1 - i) * 23;
      }
    }
    return active;
  }, [coords, visible, plotH]);

  const toggleSeries = (key: SeriesKey) => {
    setVisible((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.fcff && !next.pv && !next.cumPv) return prev;
      return next;
    });
  };

  const activeRow = hoverIdx !== null ? rows[hoverIdx] : null;
  const activeX =
    hoverIdx !== null && coords.fcff[hoverIdx] ? coords.fcff[hoverIdx].x : null;

  const formatAxisTick = (val: number) => {
    if (Math.abs(val) >= 100_000) return `${(val / 100_000).toFixed(1)}L`;
    if (Math.abs(val) >= 1_000) return `${(val / 1_000).toFixed(0)}k`;
    return val.toFixed(0);
  };

  const formatPillVal = (val: number) => {
    if (Math.abs(val) >= 100_000) return `${sym}${(val / 100_000).toFixed(1)}L`;
    if (Math.abs(val) >= 1_000) return `${sym}${(val / 1_000).toFixed(1)}k`;
    return `${sym}${Math.round(val)}`;
  };

  const fcffAreaD = visible.fcff ? buildAreaPath(coords.fcff, baselineY) : '';

  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="micro-label">Trajectory Engine</span>
          <h2 className="mt-0.5 truncate text-[15px] font-bold text-[var(--ink-primary)]">
            {isBank
              ? 'Excess Return & PV Trajectory'
              : 'Cash Flow & Present Value'}
          </h2>
          <LearnSubtitle text="Compares yearly cash generated (emerald) against what it's worth in today's money (charcoal)." />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
          <div className="flex items-center gap-1">
            {seriesMeta.map((s) => {
              const on = visible[s.key];
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => toggleSeries(s.key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    on
                      ? 'border-[var(--border-strong)] bg-[var(--bg-hover)] text-[var(--ink-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-muted)] opacity-60'
                  }`}
                >
                  <span
                    className="h-2 w-2.5 rounded-full"
                    style={{
                      backgroundColor: on ? s.stroke : 'var(--border-strong)',
                    }}
                  />
                  <span>
                    {s.key === 'fcff' ? (
                      <TermLabel term={isBank ? 'Residual Income' : 'FCFF'} hoverOnly>
                        {s.label}
                      </TermLabel>
                    ) : (
                      s.label
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
            {([5, 10] as const).map((h) => {
              const active = horizonYears === h;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => onChangeHorizon(h)}
                  className={`relative rounded-full px-2.5 py-1 font-mono text-[11px] font-bold transition-opacity ${
                    active
                      ? 'text-[var(--accent-solid-ink)] hover:text-[var(--accent-solid-ink)] hover:opacity-95'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="horizon-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[var(--accent-solid-bg)]"
                    />
                  ) : null}
                  <span className="relative z-10">{h}Y</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive SVG Chart */}
      <div className="axiom-subcard relative w-full overflow-hidden rounded-2xl p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-56 w-full select-none"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="fcffEmeraldGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-fcff)" stopOpacity="0.20" />
              <stop offset="100%" stopColor="var(--chart-fcff)" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Dashed Gridlines */}
          {leftTicks.map((tk, idx) => {
            const y =
              padTop + plotH - ((tk - leftMin) / (leftMax - leftMin)) * plotH;
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  stroke="var(--grid-line)"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3}
                  textAnchor="end"
                  fill="var(--ink-muted)"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatAxisTick(tk)}
                </text>
              </g>
            );
          })}

          {/* X-Axis Labels */}
          {rows.map((r, i) => {
            const x = coords.fcff[i]?.x ?? padLeft;
            return (
              <text
                key={r.label}
                x={x}
                y={height - 8}
                textAnchor="middle"
                fill={hoverIdx === i ? 'var(--ink-primary)' : 'var(--ink-muted)'}
                fontSize="10.5"
                fontWeight={hoverIdx === i ? '700' : '500'}
                fontFamily="JetBrains Mono, monospace"
              >
                {r.label}
              </text>
            );
          })}

          {/* Translucent Emerald Gradient Area Fill under Primary FCFF */}
          {fcffAreaD ? <path d={fcffAreaD} fill="url(#fcffEmeraldGrad)" /> : null}

          {/* Cubic-Bezier Paths */}
          {seriesMeta.map((s) => {
            if (!visible[s.key]) return null;
            const pts = coords[s.key];
            const d = buildSmoothPath(pts);
            return (
              <path
                key={s.key}
                d={d}
                fill="none"
                stroke={s.stroke}
                strokeWidth={s.width}
                strokeDasharray={s.dash}
                strokeLinecap="round"
              />
            );
          })}

          {/* Spring-Damped Magnetic Crosshair & Glowing Ring Dots */}
          {activeX !== null && hoverIdx !== null ? (
            <g>
              <motion.line
                initial={false}
                animate={{ x1: activeX, x2: activeX }}
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                y1={padTop}
                y2={padTop + plotH}
                stroke="var(--ink-muted)"
                strokeWidth={1.25}
                strokeDasharray="3 3"
              />
              {seriesMeta.map((s) => {
                if (!visible[s.key]) return null;
                const pt = coords[s.key][hoverIdx];
                if (!pt) return null;
                return (
                  <g key={s.key}>
                    <motion.circle
                      initial={false}
                      animate={{ cx: pt.x, cy: pt.y }}
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      r={7}
                      fill={s.stroke}
                      fillOpacity={0.2}
                    />
                    <motion.circle
                      initial={false}
                      animate={{ cx: pt.x, cy: pt.y }}
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      r={3.75}
                      fill={s.stroke}
                      stroke="var(--bg-panel)"
                      strokeWidth={1.5}
                    />
                  </g>
                );
              })}
            </g>
          ) : null}

          {/* Collision-Resolved Pinned Right-Edge Value Pills */}
          {rightEdgePills.map((pill) => {
            const label = formatPillVal(pill.val);
            const isPrimary = pill.key === 'fcff';
            const isPv = pill.key === 'pv';
            return (
              <g
                key={pill.key}
                transform={`translate(${pill.x + 10}, ${pill.y - 9.5})`}
              >
                <rect
                  x={0}
                  y={0}
                  width={80}
                  height={19}
                  rx={9.5}
                  fill={
                    isPrimary
                      ? 'var(--chart-fcff)'
                      : isPv
                        ? 'var(--bg-panel)'
                        : 'var(--bg-surface)'
                  }
                  stroke={
                    isPrimary
                      ? 'var(--chart-fcff)'
                      : isPv
                        ? 'var(--chart-pv)'
                        : 'var(--border-strong)'
                  }
                  strokeWidth={1}
                />
                <text
                  x={40}
                  y={13}
                  textAnchor="middle"
                  fill={isPrimary ? '#FFFFFF' : 'var(--ink-primary)'}
                  fontSize="9.5"
                  fontWeight={isPrimary ? '700' : '600'}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* Invisible Hover Hit Columns */}
          {rows.map((r, i) => {
            const x = coords.fcff[i]?.x ?? padLeft;
            const sliceW = plotW / Math.max(1, rows.length);
            return (
              <rect
                key={`hit-${r.label}`}
                x={x - sliceW / 2}
                y={padTop}
                width={sliceW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
              />
            );
          })}
        </svg>

        {/* Smooth Frosted Floating Tooltip */}
        {activeRow ? (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14 }}
            className="pointer-events-none absolute left-4 top-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)]/92 px-3 py-2 shadow-xl backdrop-blur-md"
          >
            <div className="mb-1 flex items-center justify-between gap-4 font-mono text-[11px] font-bold text-[var(--ink-primary)]">
              <span>{activeRow.label} PROJECTION</span>
              <span className="text-[var(--ink-muted)]">
                DF {activeRow.discountFactor.toFixed(3)}x
              </span>
            </div>
            <div className="space-y-0.5 font-mono text-[11px]">
              {visible.fcff ? (
                <div
                  className="flex items-center justify-between gap-4"
                  style={{ color: 'var(--chart-fcff)' }}
                >
                  <span>{isBank ? 'Excess Return' : 'FCFF'}</span>
                  <span className="font-bold">
                    {formatCompactScale(activeRow.fcff, sym, unit)}
                  </span>
                </div>
              ) : null}
              {visible.pv ? (
                <div className="flex items-center justify-between gap-4 text-[var(--ink-secondary)]">
                  <span>Discounted PV</span>
                  <span>{formatCompactScale(activeRow.pvFcff, sym, unit)}</span>
                </div>
              ) : null}
              {visible.cumPv ? (
                <div className="flex items-center justify-between gap-4 text-[var(--ink-muted)]">
                  <span>Cumulative PV</span>
                  <span>
                    {formatCompactScale(activeRow.cumulativePv, sym, unit)}
                  </span>
                </div>
              ) : null}
            </div>
          </motion.div>
        ) : null}
      </div>
    </section>
  );
}
