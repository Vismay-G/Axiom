import { AlertTriangle, ChevronDown, ChevronUp, Info, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { solveReverseDcf } from '../../engine/reverseDcf';
import { formatCompactScale, formatMoney } from '../../engine/valuation';
import { useElementSize } from '../../hooks/useElementSize';
import type {
  DcfAssumptions,
  ScheduleOverrides,
  TickerProfile,
  WaccInputs,
} from '../../types/valuation';
import { TermLabel } from '../TermPopover';

interface ReverseDcfPanelProps {
  ticker: TickerProfile;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  overrides: ScheduleOverrides;
  expanded?: boolean;
}

export function ReverseDcfPanel({
  ticker,
  assumptions,
  waccInputs,
  overrides,
  expanded = false,
}: ReverseDcfPanelProps) {
  const [customTargetInput, setCustomTargetInput] = useState<string>('');
  const [appliedTarget, setAppliedTarget] = useState<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [howExpanded, setHowExpanded] = useState(false);

  const sym = ticker.currencySymbol;
  const unit = ticker.unitLabel;

  const result = useMemo(
    () =>
      solveReverseDcf(ticker, assumptions, waccInputs, overrides, {
        targetPriceOverride: appliedTarget,
      }),
    [ticker, assumptions, waccInputs, overrides, appliedTarget],
  );

  const isBank = result.methodology === 'residual_income';
  const metricNoun = isBank ? 'Book value' : 'Revenue';

  const commitTargetInput = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setAppliedTarget(null);
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) {
      setAppliedTarget(parsed);
    }
  };

  const { ref: chartContainerRef, width: measuredW } = useElementSize<HTMLDivElement>(
    expanded ? 1040 : 760,
    expanded ? 320 : 256,
  );

  // Responsive SVG geometry matching measured container width (zero letterboxing)
  const width = Math.max(300, measuredW - 24);
  const height = expanded ? 320 : 256;
  const padLeft = width < 480 ? 48 : 58;
  const padRight = width < 480 ? 14 : 24;
  const padTop = 24;
  const padBottom = 34;
  const plotW = Math.max(120, width - padLeft - padRight);
  const plotH = height - padTop - padBottom;

  const chartData = useMemo(() => {
    const pts = result.trajectory;
    if (pts.length === 0) {
      return {
        points: [],
        yMin: 0,
        yMax: 100,
        yTicks: [0, 50, 100],
        dividerX: null as number | null,
        betweenAreaPath: '',
      };
    }

    const vals: number[] = [];
    pts.forEach((p) => {
      if (p.historicalValue !== null) vals.push(p.historicalValue);
      if (p.baseValue !== null) vals.push(p.baseValue);
      if (p.impliedValue !== null) vals.push(p.impliedValue);
    });
    const rawMin = vals.length > 0 ? Math.min(0, ...vals) : 0;
    const rawMax = vals.length > 0 ? Math.max(...vals) : 100;
    const span = Math.max(1, rawMax - rawMin);
    const yMin = rawMin < 0 ? rawMin - span * 0.1 : 0;
    const yMax = rawMax + span * 0.14;
    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + (yMax - yMin) * t);

    const n = Math.max(1, pts.length - 1);
    const mapX = (i: number) =>
      pts.length === 1 ? padLeft + plotW / 2 : padLeft + (i / n) * plotW;
    const mapY = (v: number) =>
      padTop + plotH - ((v - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;

    let lastHistIdx = -1;
    pts.forEach((p, i) => {
      if (p.kind === 'historical') lastHistIdx = i;
    });

    const mapped = pts.map((p, i) => ({
      ...p,
      x: mapX(i),
      histY: p.historicalValue !== null ? mapY(p.historicalValue) : null,
      baseY: p.baseValue !== null ? mapY(p.baseValue) : null,
      impliedY: p.impliedValue !== null ? mapY(p.impliedValue) : null,
    }));

    // Subtle shaded band between Base Case and Market-Implied projections
    const projPairs = mapped.filter((p) => p.baseY !== null && p.impliedY !== null);
    let betweenAreaPath = '';
    if (projPairs.length >= 2) {
      const upper = projPairs
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.baseY!.toFixed(2)}`)
        .join(' ');
      const lower = [...projPairs]
        .reverse()
        .map((p) => `L ${p.x.toFixed(2)} ${p.impliedY!.toFixed(2)}`)
        .join(' ');
      betweenAreaPath = `${upper} ${lower} Z`;
    }

    return {
      points: mapped,
      yMin,
      yMax,
      yTicks,
      dividerX: lastHistIdx >= 0 ? mapX(lastHistIdx) : null,
      betweenAreaPath,
    };
  }, [result.trajectory, plotW, plotH]);

  const buildPolyline = (
    pts: Array<{ x: number; y: number | null }>,
  ): string => {
    const valid = pts.filter(
      (p): p is { x: number; y: number } => p.y !== null,
    );
    if (valid.length < 2) return '';
    return valid
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ');
  };

  const histPath = buildPolyline(
    chartData.points.map((p) => ({ x: p.x, y: p.histY })),
  );
  const basePath = buildPolyline(
    chartData.points.map((p) => ({ x: p.x, y: p.baseY })),
  );
  const impliedPath = buildPolyline(
    chartData.points.map((p) => ({ x: p.x, y: p.impliedY })),
  );

  const formatTick = (val: number) => {
    if (Math.abs(val) >= 100_000) return `${(val / 100_000).toFixed(1)}L`;
    if (Math.abs(val) >= 1_000) return `${(val / 1_000).toFixed(0)}k`;
    return val.toFixed(0);
  };

  const hoveredPoint =
    hoverIdx !== null && chartData.points[hoverIdx]
      ? chartData.points[hoverIdx]
      : null;

  return (
    <div className="space-y-5">
      {/* Section Heading + Inline Target Price Input (matches mockup) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-lg font-bold tracking-tight text-[var(--ink-primary)]">
            <TermLabel term="Reverse DCF">
              {isBank ? 'Implied return on equity' : 'Implied revenue growth'}
            </TermLabel>
          </h3>
          <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--ink-muted)]">
            {assumptions.horizonYears}Y · {assumptions.terminalMethod === 'multiple' ? 'Exit Multiple' : 'Gordon Growth'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[var(--ink-muted)]">Target price</span>
          <label className="flex items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs">
            <span className="text-[var(--ink-muted)]">{sym}</span>
            <input
              type="number"
              inputMode="decimal"
              min="0.01"
              step="any"
              aria-label="Target Share Price for Reverse DCF"
              placeholder={ticker.spotPrice.toFixed(2)}
              value={customTargetInput}
              onChange={(e) => {
                setCustomTargetInput(e.target.value);
                commitTargetInput(e.target.value);
              }}
              className="w-24 bg-transparent text-right font-mono text-xs font-bold text-[var(--ink-primary)] outline-none"
            />
          </label>
          {appliedTarget !== null ? (
            <button
              type="button"
              onClick={() => {
                setCustomTargetInput('');
                setAppliedTarget(null);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Spot</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Guardrail / Override Banners */}
      {result.overrideDisclosure ? (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs text-[var(--ink-secondary)]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
          <span>{result.overrideDisclosure}</span>
        </div>
      ) : null}

      {result.status !== 'solved' ? (
        <div
          className="flex items-start gap-2.5 rounded-xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--neg-bg)',
            borderColor: 'var(--neg-border)',
            color: 'var(--neg-ink)',
          }}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-bold">
              {result.status === 'ambiguous_multiple'
                ? 'Multiple Implied Solutions Detected'
                : result.status === 'non_convergent'
                  ? 'Gordon Growth Convergence Guardrail'
                  : 'No Valid Bounded Solution'}
            </div>
            <p className="mt-1 leading-relaxed text-[var(--ink-primary)]">
              {result.statusMessage}
            </p>
          </div>
        </div>
      ) : null}

      {result.isEconomicallyExtreme && result.extremeNote ? (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs text-[var(--ink-secondary)]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-primary)]" />
          <span>{result.extremeNote}</span>
        </div>
      ) : null}

      {/* Spacious Horizontal Metrics Row with Vertical Dividers (matches mockup) */}
      <div className="grid grid-cols-1 gap-4 border-y border-[var(--border-hairline)] py-4 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-[var(--border-divider)]">
        <div className="sm:pr-6">
          <div className="micro-label">
            <TermLabel term="Market-Implied Growth">
              {isBank ? 'Market-Implied ROE' : 'Market-Implied'}
            </TermLabel>
          </div>
          <div
            className="mt-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums sm:text-[28px]"
            style={{
              color:
                result.solvedRatePct !== null
                  ? 'var(--pos-ink)'
                  : 'var(--ink-muted)',
            }}
          >
            {result.solvedRatePct !== null
              ? `${result.solvedRatePct.toFixed(2)}%`
              : 'N/A'}
          </div>
        </div>

        <div className="sm:px-6">
          <div className="micro-label">Base Case</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-[var(--ink-primary)] tabular-nums sm:text-[28px]">
            {result.baseForecastRatePct.toFixed(2)}%
          </div>
        </div>

        <div className="sm:pl-6">
          <div className="micro-label">{result.historicalMetricLabel}</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-[var(--ink-primary)] tabular-nums sm:text-[28px]">
            {result.historicalCagrPct !== null
              ? `${result.historicalCagrPct.toFixed(2)}%`
              : 'N/A'}
          </div>
        </div>
      </div>

      {/* Revenue / Book Value Trajectory Comparison Chart */}
      {chartData.points.length > 0 ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              {metricNoun} trajectory ({sym} {unit})
            </span>
            <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-[var(--ink-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-[var(--ink-primary)]" />
                Actual
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-[var(--ink-muted)]" />
                Base case
              </span>
              {result.status === 'solved' ? (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-0.5 w-4"
                    style={{ backgroundColor: 'var(--chart-fcff)' }}
                  />
                  Market-implied
                </span>
              ) : null}
            </div>
          </div>

          <div
            ref={chartContainerRef}
            className="relative rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3"
          >
            <svg
              viewBox={`0 0 ${width} ${height}`}
              style={{ height: `${height}px` }}
              className="block w-full select-none"
              role="img"
              aria-label={`Historical, Base Case, and Market-Implied ${metricNoun} comparison chart`}
              onMouseLeave={() => setHoverIdx(null)}
            >
              {/* Gridlines */}
              {chartData.yTicks.map((tk, idx) => {
                const y =
                  padTop +
                  plotH -
                  ((tk - chartData.yMin) /
                    Math.max(1e-6, chartData.yMax - chartData.yMin)) *
                    plotH;
                return (
                  <g key={`rdcf-grid-${idx}`}>
                    <line
                      x1={padLeft}
                      x2={padLeft + plotW}
                      y1={y}
                      y2={y}
                      stroke="var(--grid-line)"
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padLeft - 10}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="var(--ink-muted)"
                      fontSize="11"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {formatTick(tk)}
                    </text>
                  </g>
                );
              })}

              {/* Subtle Shaded Band Between Base & Market-Implied */}
              {chartData.betweenAreaPath ? (
                <path
                  d={chartData.betweenAreaPath}
                  fill="var(--chart-fcff)"
                  fillOpacity={0.12}
                />
              ) : null}

              {/* Actual vs Projected Divider */}
              {chartData.dividerX !== null ? (
                <line
                  x1={chartData.dividerX}
                  x2={chartData.dividerX}
                  y1={padTop}
                  y2={padTop + plotH}
                  stroke="var(--border-strong)"
                  strokeWidth={1.25}
                  strokeDasharray="4 4"
                />
              ) : null}

              {/* Paths */}
              {basePath ? (
                <path
                  d={basePath}
                  fill="none"
                  stroke="var(--ink-muted)"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  strokeLinecap="round"
                />
              ) : null}

              {impliedPath ? (
                <path
                  d={impliedPath}
                  fill="none"
                  stroke="var(--chart-fcff)"
                  strokeWidth={2.75}
                  strokeLinecap="round"
                />
              ) : null}

              {histPath ? (
                <path
                  d={histPath}
                  fill="none"
                  stroke="var(--ink-primary)"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
              ) : null}

              {/* Historical Solid Dots */}
              {chartData.points.map((p, idx) =>
                p.histY !== null ? (
                  <circle
                    key={`hdot-${idx}`}
                    cx={p.x}
                    cy={p.histY}
                    r={3.5}
                    fill="var(--ink-primary)"
                    stroke="var(--bg-panel)"
                    strokeWidth={1.2}
                  />
                ) : null,
              )}

              {/* X-Axis Labels */}
              {chartData.points.map((p, idx) => {
                const spacing =
                  chartData.points.length > 1
                    ? (chartData.points[chartData.points.length - 1].x - chartData.points[0].x) /
                      (chartData.points.length - 1)
                    : 60;
                const step = Math.max(1, Math.ceil(40 / Math.max(8, spacing)));
                const isLast = idx === chartData.points.length - 1;
                if (idx % step !== 0 && !isLast) return null;
                if (!isLast && chartData.points[chartData.points.length - 1].x - p.x < 34) {
                  return null;
                }
                const shortLabel =
                  p.label === 'LTM'
                    ? 'Now'
                    : p.label.startsWith('FY20')
                      ? `'${p.label.slice(4)}`
                      : p.label;
                return (
                  <text
                    key={`xlabel-${idx}`}
                    x={p.x}
                    y={height - 10}
                    textAnchor="middle"
                    fill={
                      hoverIdx === idx ? 'var(--ink-primary)' : 'var(--ink-muted)'
                    }
                    fontSize="10"
                    fontWeight={hoverIdx === idx ? '700' : '500'}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {shortLabel}
                  </text>
                );
              })}

              {/* Hover Crosshair */}
              {hoveredPoint ? (
                <g>
                  <line
                    x1={hoveredPoint.x}
                    x2={hoveredPoint.x}
                    y1={padTop}
                    y2={padTop + plotH}
                    stroke="var(--ink-muted)"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                  {hoveredPoint.baseY !== null ? (
                    <circle
                      cx={hoveredPoint.x}
                      cy={hoveredPoint.baseY}
                      r={4}
                      fill="var(--ink-muted)"
                      stroke="var(--bg-panel)"
                      strokeWidth={1.5}
                    />
                  ) : null}
                  {hoveredPoint.impliedY !== null ? (
                    <circle
                      cx={hoveredPoint.x}
                      cy={hoveredPoint.impliedY}
                      r={4.5}
                      fill="var(--chart-fcff)"
                      stroke="var(--bg-panel)"
                      strokeWidth={1.5}
                    />
                  ) : null}
                </g>
              ) : null}

              {/* Hit Columns */}
              {chartData.points.map((p, idx) => {
                const sliceW = plotW / Math.max(1, chartData.points.length);
                return (
                  <rect
                    key={`hit-${idx}`}
                    x={p.x - sliceW / 2}
                    y={padTop}
                    width={sliceW}
                    height={plotH}
                    fill="transparent"
                    onMouseEnter={() => setHoverIdx(idx)}
                    onTouchStart={() => setHoverIdx(idx)}
                  />
                );
              })}
            </svg>

            {hoveredPoint ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-1.5 font-mono text-[11px]">
                <span className="font-bold text-[var(--ink-primary)]">
                  {hoveredPoint.label === 'LTM' ? 'Today (LTM)' : hoveredPoint.label} (
                  {hoveredPoint.kind === 'historical' ? 'Actual' : 'Projected'})
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  {hoveredPoint.historicalValue !== null ? (
                    <span className="text-[var(--ink-primary)]">
                      Actual:{' '}
                      <strong>
                        {formatCompactScale(hoveredPoint.historicalValue, sym, unit)}
                      </strong>
                    </span>
                  ) : null}
                  {hoveredPoint.baseValue !== null ? (
                    <span className="text-[var(--ink-secondary)]">
                      Base:{' '}
                      <strong>
                        {formatCompactScale(hoveredPoint.baseValue, sym, unit)}
                      </strong>
                    </span>
                  ) : null}
                  {hoveredPoint.impliedValue !== null ? (
                    <span style={{ color: 'var(--pos-ink)' }}>
                      Implied:{' '}
                      <strong>
                        {formatCompactScale(hoveredPoint.impliedValue, sym, unit)}
                      </strong>
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Concise Interpretation Banner (matches mockup emerald-tinted banner) */}
      <div
        className="rounded-xl border px-4 py-3 text-sm font-medium leading-relaxed"
        style={
          result.status === 'solved'
            ? {
                backgroundColor: 'var(--pos-bg)',
                borderColor: 'var(--pos-border)',
                color: 'var(--pos-ink)',
              }
            : {
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }
        }
      >
        {result.narrative}
      </div>

      {/* Secondary Forecast Info + Technical "How is this calculated?" Accordion */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ink-secondary)]">
        <div className="flex flex-wrap items-center gap-4 font-mono">
          <span>
            {result.impliedTerminalMetricLabel}:{' '}
            <strong className="text-[var(--ink-primary)]">
              {result.impliedTerminalMetric !== null
                ? formatCompactScale(result.impliedTerminalMetric, sym, unit)
                : 'N/A'}
            </strong>
          </span>
          <span>
            Reconstructed Price:{' '}
            <strong className="text-[var(--ink-primary)]">
              {result.reconstructedPrice !== null
                ? formatMoney(result.reconstructedPrice, sym)
                : 'N/A'}
            </strong>
          </span>
          {result.diffVsBasePp !== null ? (
            <span>
              Spread vs Base:{' '}
              <strong className="text-[var(--ink-primary)]">
                {result.diffVsBasePp >= 0 ? '+' : ''}
                {result.diffVsBasePp.toFixed(2)}{' '}
                <TermLabel term="Percentage Points">pp</TermLabel>
              </strong>
            </span>
          ) : null}
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <button
          type="button"
          onClick={() => setHowExpanded((prev) => !prev)}
          aria-expanded={howExpanded}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-[var(--ink-primary)]"
        >
          <span>How is this calculated?</span>
          {howExpanded ? (
            <ChevronUp className="h-4 w-4 text-[var(--ink-muted)]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--ink-muted)]" />
          )}
        </button>
        <AnimatePresence initial={false}>
          {howExpanded ? (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="overflow-hidden"
            >
              <div className="space-y-2 border-t border-[var(--border-hairline)] px-4 py-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                <p>
                  {isBank
                    ? `AXIOM reuses the Residual Income engine over your ${assumptions.horizonYears}-year horizon, holding Cost of Equity (${waccInputs.riskFreeRate.toFixed(2)}% Rf, ${waccInputs.beta.toFixed(2)}x β), Retention (${assumptions.retentionRatio.toFixed(0)}%), and Terminal assumptions fixed while solving numerically for the constant ROE that equates intrinsic per-share value to ${formatMoney(result.targetPrice, sym)}.`
                    : `AXIOM reuses the Unlevered FCFF engine over your ${assumptions.horizonYears}-year horizon, holding Operating Margin (${assumptions.ebitMargin.toFixed(1)}%), Tax Rate (${assumptions.taxRate.toFixed(1)}%), Reinvestment (${assumptions.capexPctRev.toFixed(1)}% CapEx, ${assumptions.daPctRev.toFixed(1)}% D&A, ${assumptions.nwcPctDeltaRev.toFixed(1)}% ΔNWC), WACC, EV-to-Equity adjustments, and Terminal method fixed while solving numerically for the constant annual revenue growth rate that matches ${formatMoney(result.targetPrice, sym)}.`}
                </p>
                <p>
                  A bounded multi-interval root scanner and bisection solver verifies convergence, monotonicity, and root uniqueness so impossible or ambiguous pricing regimes are never masked by boundary clamping.
                </p>
                {result.reconstructedPrice !== null && result.pricingResidual !== null ? (
                  <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                    Solver Verification: Reconstructed{' '}
                    {formatMoney(result.reconstructedPrice, sym, 4)} vs Target{' '}
                    {formatMoney(result.targetPrice, sym, 4)} · Residual:{' '}
                    {result.pricingResidual >= 0 ? '+' : ''}
                    {formatMoney(result.pricingResidual, sym, 4)} (
                    {result.pricingResidualPct?.toFixed(4)}%)
                  </p>
                ) : null}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
