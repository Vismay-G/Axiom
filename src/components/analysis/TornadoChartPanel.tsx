import { ChevronDown, ChevronUp, Info, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import {
  computeTornadoAnalysis,
  getDefaultTornadoShocks,
} from '../../engine/tornado';
import { formatMoney } from '../../engine/valuation';
import type {
  DcfAssumptions,
  ScheduleOverrides,
  SensitivityVariableKey,
  TickerProfile,
  TornadoBarItem,
  TornadoShockMap,
  TornadoUnitMode,
  ValuationMethodology,
  WaccInputs,
} from '../../types/valuation';
import { TermLabel } from '../TermPopover';

interface TornadoChartPanelProps {
  ticker: TickerProfile;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  overrides: ScheduleOverrides;
  methodology: ValuationMethodology;
  shocks: TornadoShockMap;
  onChangeShocks: (next: TornadoShockMap) => void;
  onResetShocks: () => void;
  expanded?: boolean;
}

export function TornadoChartPanel({
  ticker,
  assumptions,
  waccInputs,
  overrides,
  methodology,
  shocks,
  onChangeShocks,
  onResetShocks,
  expanded = false,
}: TornadoChartPanelProps) {
  const [unitMode, setUnitMode] = useState<TornadoUnitMode>('currency');
  const [activeVar, setActiveVar] = useState<SensitivityVariableKey | null>(null);
  const [shocksOpen, setShocksOpen] = useState(false);

  const sym = ticker.currencySymbol;
  const defaults = useMemo(
    () => getDefaultTornadoShocks(methodology, assumptions.terminalMethod),
    [methodology, assumptions.terminalMethod],
  );

  const result = useMemo(
    () =>
      computeTornadoAnalysis(
        ticker,
        assumptions,
        waccInputs,
        overrides,
        shocks,
      ),
    [ticker, assumptions, waccInputs, overrides, shocks],
  );

  const maxAbsSpan = useMemo(() => {
    let maxSpan = 1;
    for (const item of result.items) {
      const deltas =
        unitMode === 'currency'
          ? [item.lowDeltaCurrency, item.highDeltaCurrency]
          : [item.lowDeltaPct, item.highDeltaPct];
      for (const d of deltas) {
        if (d !== null && Math.abs(d) > maxSpan) {
          maxSpan = Math.abs(d);
        }
      }
    }
    return maxSpan * 1.2;
  }, [result.items, unitMode]);

  const width = 760;
  const rowH = expanded ? 56 : 50;
  const padTop = 34;
  const padBottom = 20;
  const labelW = 192;
  const rightPad = 78;
  const plotW = width - labelW - rightPad;
  const centerX = labelW + plotW / 2;
  const svgHeight = padTop + result.items.length * rowH + padBottom;

  const mapDeltaX = (delta: number) =>
    centerX + (delta / Math.max(1e-6, maxAbsSpan)) * (plotW / 2);

  const formatDelta = (delta: number | null) => {
    if (delta === null) return 'N/A';
    const clean = Math.abs(delta) < 0.05 ? 0 : delta;
    const sign = clean > 0 ? '+' : clean < 0 ? '-' : '';
    const abs = Math.abs(clean);
    if (unitMode === 'percent') {
      return `${sign}${abs.toFixed(1)}%`;
    }
    if (abs >= 1000) {
      return `${sign}${sym}${Math.round(abs).toLocaleString('en-US')}`;
    }
    return `${sign}${sym}${abs.toFixed(0)}`;
  };

  const inspectedItem: TornadoBarItem | null =
    (activeVar ? result.items.find((i) => i.variable === activeVar) : null) ??
    result.topDriver;

  const updateShock = (key: SensitivityVariableKey, raw: string) => {
    const val = parseFloat(raw);
    if (!Number.isFinite(val) || val < 0) return;
    onChangeShocks({
      ...shocks,
      [key]: Math.min(val, key === 'retentionRatio' ? 40 : 25),
    });
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-bold tracking-tight text-[var(--ink-primary)]">
            <TermLabel term="Tornado Chart">Assumption impact ranking</TermLabel>
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
            {(
              [
                { id: 'currency', label: `${sym} Impact` },
                { id: 'percent', label: '% Impact' },
              ] as const
            ).map((opt) => {
              const active = unitMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setUnitMode(opt.id)}
                  className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onResetShocks}
            className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Shocks</span>
          </button>
        </div>
      </div>

      {/* Override Disclosure */}
      {result.overrideDisclosure ? (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs text-[var(--ink-secondary)]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
          <span>{result.overrideDisclosure}</span>
        </div>
      ) : null}

      {/* Spacious SVG Tornado Chart */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-[var(--ink-muted)]">
          <span>
            Base Case Anchor:{' '}
            <strong className="text-[var(--ink-primary)]">
              {formatMoney(result.baseFairValue, sym)}/sh
            </strong>
          </span>
          <div className="flex items-center gap-4 text-[11px]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: 'var(--neg-color)' }}
              />
              Downside Impact
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: 'var(--pos-color)' }}
              />
              Upside Impact
            </span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${width} ${svgHeight}`}
          className="w-full select-none"
          role="img"
          aria-label="Tornado sensitivity chart ranking assumptions by fair value impact"
        >
          {/* Prominent Central Base Case Label */}
          <rect
            x={centerX - 64}
            y={4}
            width={128}
            height={20}
            rx={6}
            fill="var(--bg-panel)"
            stroke="var(--border-strong)"
            strokeWidth={1}
          />
          <text
            x={centerX}
            y={17.5}
            textAnchor="middle"
            fill="var(--ink-primary)"
            fontSize="10.5"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            BASE {formatMoney(result.baseFairValue, sym, 0)}
          </text>

          {/* Outer Guides */}
          <line
            x1={labelW}
            x2={labelW}
            y1={padTop}
            y2={svgHeight - padBottom}
            stroke="var(--grid-line)"
            strokeWidth={1}
            strokeDasharray="3 3"
          />
          <line
            x1={width - rightPad}
            x2={width - rightPad}
            y1={padTop}
            y2={svgHeight - padBottom}
            stroke="var(--grid-line)"
            strokeWidth={1}
            strokeDasharray="3 3"
          />

          {/* Horizontal Diverging Bars */}
          {result.items.map((item, idx) => {
            const yTop = padTop + idx * rowH;
            const barH = expanded ? 28 : 24;
            const barY = yTop + (rowH - barH) / 2;
            const isActive = activeVar === item.variable;

            const dLow =
              unitMode === 'currency' ? item.lowDeltaCurrency : item.lowDeltaPct;
            const dHigh =
              unitMode === 'currency' ? item.highDeltaCurrency : item.highDeltaPct;

            const validDeltas = [dLow, dHigh].filter(
              (v): v is number => v !== null,
            );

            const segments: Array<{
              x: number;
              w: number;
              isPos: boolean;
              label: string;
              textX: number;
              anchor: 'start' | 'end';
            }> = [];

            if (validDeltas.length === 2) {
              const negSide = Math.min(0, dLow!, dHigh!);
              const posSide = Math.max(0, dLow!, dHigh!);
              if (negSide < -1e-6 && posSide > 1e-6) {
                const x1 = mapDeltaX(negSide);
                segments.push({
                  x: x1,
                  w: Math.max(2, centerX - x1),
                  isPos: false,
                  label: formatDelta(negSide),
                  textX: x1 - 7,
                  anchor: 'end',
                });
                const x2 = mapDeltaX(posSide);
                segments.push({
                  x: centerX,
                  w: Math.max(2, x2 - centerX),
                  isPos: true,
                  label: formatDelta(posSide),
                  textX: x2 + 7,
                  anchor: 'start',
                });
              } else if (posSide > 1e-6) {
                const minPos = Math.min(dLow!, dHigh!);
                const xStart = mapDeltaX(Math.max(0, minPos));
                const xEnd = mapDeltaX(posSide);
                segments.push({
                  x: xStart,
                  w: Math.max(3, xEnd - xStart),
                  isPos: true,
                  label: formatDelta(posSide),
                  textX: xEnd + 7,
                  anchor: 'start',
                });
              } else if (negSide < -1e-6) {
                const maxNeg = Math.max(dLow!, dHigh!);
                const xStart = mapDeltaX(negSide);
                const xEnd = mapDeltaX(Math.min(0, maxNeg));
                segments.push({
                  x: xStart,
                  w: Math.max(3, xEnd - xStart),
                  isPos: false,
                  label: formatDelta(negSide),
                  textX: xStart - 7,
                  anchor: 'end',
                });
              }
            } else if (validDeltas.length === 1) {
              const only = validDeltas[0];
              if (only >= 0) {
                const xEnd = mapDeltaX(only);
                segments.push({
                  x: centerX,
                  w: Math.max(2, xEnd - centerX),
                  isPos: true,
                  label: formatDelta(only),
                  textX: xEnd + 7,
                  anchor: 'start',
                });
              } else {
                const xStart = mapDeltaX(only);
                segments.push({
                  x: xStart,
                  w: Math.max(2, centerX - xStart),
                  isPos: false,
                  label: formatDelta(only),
                  textX: xStart - 7,
                  anchor: 'end',
                });
              }
            }

            return (
              <g
                key={item.variable}
                className="cursor-pointer"
                onMouseEnter={() => setActiveVar(item.variable)}
                onMouseLeave={() => setActiveVar(null)}
                onClick={() =>
                  setActiveVar((prev) =>
                    prev === item.variable ? null : item.variable,
                  )
                }
              >
                {isActive ? (
                  <rect
                    x={4}
                    y={yTop + 2}
                    width={width - 8}
                    height={rowH - 4}
                    rx={8}
                    fill="var(--bg-hover)"
                    opacity={0.75}
                  />
                ) : null}

                <text
                  x={labelW - 14}
                  y={barY + barH / 2 + 4.5}
                  textAnchor="end"
                  fill={isActive ? 'var(--ink-primary)' : 'var(--ink-secondary)'}
                  fontSize="12.5"
                  fontWeight={isActive || idx === 0 ? '700' : '500'}
                  fontFamily="Satoshi, sans-serif"
                >
                  {item.label}
                </text>

                {segments.map((seg, sIdx) => (
                  <g key={`seg-${sIdx}`}>
                    <rect
                      x={seg.x}
                      y={barY}
                      width={seg.w}
                      height={barH}
                      rx={5}
                      fill={seg.isPos ? 'var(--pos-color)' : 'var(--neg-color)'}
                      fillOpacity={isActive ? 0.94 : 0.8}
                    />
                    <text
                      x={seg.textX}
                      y={barY + barH / 2 + 4}
                      textAnchor={seg.anchor}
                      fill={seg.isPos ? 'var(--pos-ink)' : 'var(--neg-ink)'}
                      fontSize="11.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {seg.label}
                    </text>
                  </g>
                ))}

                {item.direction === 'invalid' ? (
                  <text
                    x={centerX + 10}
                    y={barY + barH / 2 + 4}
                    fill="var(--ink-muted)"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    N/A (Invalid bounds)
                  </text>
                ) : null}
              </g>
            );
          })}

          {/* Prominent Central Vertical Base Reference Line */}
          <line
            x1={centerX}
            x2={centerX}
            y1={padTop - 8}
            y2={svgHeight - padBottom}
            stroke="var(--ink-primary)"
            strokeWidth={2}
          />
        </svg>

        {/* Interactive Inspection Bar */}
        {inspectedItem ? (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-2 font-mono text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-[var(--ink-primary)]">
                {inspectedItem.label}
              </span>
              <span className="text-[var(--ink-muted)]">
                (Base {inspectedItem.baseInput.toFixed(1)}
                {inspectedItem.unit} · Shock ±{inspectedItem.shockMagnitude.toFixed(1)}
                {inspectedItem.unit})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <span>
                Low ({inspectedItem.lowInput.toFixed(1)}
                {inspectedItem.unit}):{' '}
                <strong>
                  {inspectedItem.lowValue !== null
                    ? formatMoney(inspectedItem.lowValue, sym)
                    : 'N/A'}
                </strong>
              </span>
              <span>
                High ({inspectedItem.highInput.toFixed(1)}
                {inspectedItem.unit}):{' '}
                <strong>
                  {inspectedItem.highValue !== null
                    ? formatMoney(inspectedItem.highValue, sym)
                    : 'N/A'}
                </strong>
              </span>
              <span className="text-[var(--ink-primary)]">
                Swing:{' '}
                <strong>{formatMoney(inspectedItem.rangeAbs, sym, 0)}</strong>
              </span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Dynamic Insight Banner */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-sm font-medium leading-relaxed text-[var(--ink-primary)]">
        {result.insightText}
      </div>

      {/* Collapsible Editable Shock Magnitudes */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <button
          type="button"
          onClick={() => setShocksOpen((prev) => !prev)}
          aria-expanded={shocksOpen}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-[var(--ink-primary)]"
        >
          <span>Adjust Shock Magnitudes (±)</span>
          <div className="flex items-center gap-2">
            <span className="hidden font-mono text-[11px] font-normal text-[var(--ink-muted)] sm:inline">
              Set 0 for zero impact
            </span>
            {shocksOpen ? (
              <ChevronUp className="h-4 w-4 text-[var(--ink-muted)]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[var(--ink-muted)]" />
            )}
          </div>
        </button>

        <AnimatePresence initial={false}>
          {shocksOpen ? (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-1 gap-2 border-t border-[var(--border-hairline)] p-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {result.items.map((item) => {
                  const defVal = defaults[item.variable] ?? item.defaultShock;
                  return (
                    <label
                      key={`shock-${item.variable}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-[var(--ink-secondary)]">
                        {item.label}
                      </span>
                      <div className="flex shrink-0 items-center gap-1 font-mono">
                        <span className="text-[11px] text-[var(--ink-muted)]">±</span>
                        <input
                          type="number"
                          min="0"
                          max={item.variable === 'retentionRatio' ? 40 : 25}
                          step={item.unit === 'x' ? 0.5 : 0.25}
                          aria-label={`${item.label} shock magnitude`}
                          value={item.shockMagnitude}
                          onChange={(e) => updateShock(item.variable, e.target.value)}
                          className="w-14 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-right text-xs font-bold text-[var(--ink-primary)] outline-none focus:border-[var(--border-strong)]"
                        />
                        <span className="w-5 text-[10.5px] text-[var(--ink-muted)]">
                          {item.unit === '%' ? 'pp' : 'x'}
                        </span>
                      </div>
                      {Math.abs(item.shockMagnitude - defVal) > 0.01 ? (
                        <span className="sr-only">Modified from {defVal}</span>
                      ) : null}
                    </label>
                  );
                })}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
