import { ArrowLeftRight, ArrowUpRight, ChevronDown, Info, RotateCcw } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { ContextualNumericEditor } from './shared/ContextualNumericEditor';
import {
  applyVariableOverride,
  getVariableMetaList,
} from '../engine/analysisHelpers';
import {
  computeAdvancedSensitivityMatrix,
  createDefaultSensitivityConfig,
} from '../engine/sensitivity';
import { formatMoney } from '../engine/valuation';
import type {
  AdvancedSensitivityCell,
  AdvancedSensitivityConfig,
  DcfAssumptions,
  ScheduleOverrides,
  SensitivityGridSize,
  SensitivityVariableKey,
  TickerProfile,
  ValuationMethodology,
  WaccInputs,
} from '../types/valuation';
import { TermLabel } from './TermPopover';

interface SensitivityMatrixCardProps {
  ticker: TickerProfile;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  overrides: ScheduleOverrides;
  methodology: ValuationMethodology;
  config: AdvancedSensitivityConfig;
  onChangeConfig: (next: AdvancedSensitivityConfig) => void;
  onResetConfig: () => void;
  onApplyCellToModel: (patch: Partial<DcfAssumptions>) => void;
  embedded?: boolean;
  expanded?: boolean;
}

function formatSignedPctClean(val: number, decimals: number): string {
  const threshold = decimals === 0 ? 0.5 : 0.05;
  const clean = Math.abs(val) < threshold ? 0 : val;
  if (clean === 0) return decimals === 0 ? '0%' : '0.0%';
  return `${clean > 0 ? '+' : '-'}${Math.abs(clean).toFixed(decimals)}%`;
}

function getSemanticTileStyle(
  upsidePct: number,
  isBaseCenter: boolean,
  isInvalid: boolean,
): { backgroundColor: string; color: string; borderColor: string } {
  if (isInvalid) {
    return {
      backgroundColor: 'var(--bg-surface)',
      color: 'var(--ink-muted)',
      borderColor: 'var(--border-hairline)',
    };
  }

  if (isBaseCenter) {
    return {
      backgroundColor: 'transparent',
      color: 'var(--accent-solid-ink)',
      borderColor: 'var(--accent-solid-bg)',
    };
  }

  if (upsidePct >= 15) {
    return {
      backgroundColor: 'rgba(16, 185, 129, 0.22)',
      color: 'var(--pos-ink)',
      borderColor: 'rgba(5, 150, 105, 0.36)',
    };
  }
  if (upsidePct >= 3) {
    return {
      backgroundColor: 'rgba(16, 185, 129, 0.11)',
      color: 'var(--pos-ink)',
      borderColor: 'rgba(5, 150, 105, 0.22)',
    };
  }
  if (upsidePct <= -15) {
    return {
      backgroundColor: 'rgba(239, 68, 68, 0.20)',
      color: 'var(--neg-ink)',
      borderColor: 'rgba(220, 38, 38, 0.36)',
    };
  }
  if (upsidePct <= -3) {
    return {
      backgroundColor: 'rgba(239, 68, 68, 0.10)',
      color: 'var(--neg-ink)',
      borderColor: 'rgba(220, 38, 38, 0.22)',
    };
  }

  return {
    backgroundColor: 'var(--bg-surface)',
    color: 'var(--ink-secondary)',
    borderColor: 'var(--border-hairline)',
  };
}

export function SensitivityMatrixCard({
  ticker,
  assumptions,
  waccInputs,
  overrides,
  methodology,
  config,
  onChangeConfig,
  onResetConfig,
  onApplyCellToModel,
  embedded = false,
  expanded = false,
}: SensitivityMatrixCardProps) {
  const [hoveredCoord, setHoveredCoord] = useState<[number, number] | null>(null);
  const [pinnedCoord, setPinnedCoord] = useState<[number, number] | null>(null);
  const [editingStepAxis, setEditingStepAxis] = useState<{
    axis: 'x' | 'y';
    anchorEl: HTMLElement | null;
  } | null>(null);

  const sym = ticker.currencySymbol;
  const metas = useMemo(
    () => getVariableMetaList(methodology, assumptions.terminalMethod),
    [methodology, assumptions.terminalMethod],
  );

  const result = useMemo(
    () =>
      computeAdvancedSensitivityMatrix(
        ticker,
        assumptions,
        waccInputs,
        overrides,
        config,
      ),
    [ticker, assumptions, waccInputs, overrides, config],
  );

  const xMeta = metas.find((m) => m.key === result.config.xVar) ?? metas[0];
  const yMeta = metas.find((m) => m.key === result.config.yVar) ?? metas[1] ?? metas[0];

  const handleSelectX = (nextX: SensitivityVariableKey) => {
    const nextMeta = metas.find((m) => m.key === nextX);
    if (nextX === result.config.yVar) {
      // Swap axes cleanly to prevent selecting the same variable on both axes
      onChangeConfig({
        ...result.config,
        xVar: nextX,
        yVar: result.config.xVar,
        xStep: result.config.yStep,
        yStep: result.config.xStep,
      });
      return;
    }
    onChangeConfig({
      ...result.config,
      xVar: nextX,
      xStep: nextMeta?.defaultStep ?? result.config.xStep,
    });
  };

  const handleSelectY = (nextY: SensitivityVariableKey) => {
    const nextMeta = metas.find((m) => m.key === nextY);
    if (nextY === result.config.xVar) {
      onChangeConfig({
        ...result.config,
        xVar: result.config.yVar,
        yVar: nextY,
        xStep: result.config.yStep,
        yStep: result.config.xStep,
      });
      return;
    }
    onChangeConfig({
      ...result.config,
      yVar: nextY,
      yStep: nextMeta?.defaultStep ?? result.config.yStep,
    });
  };

  const handleSwapAxes = () => {
    onChangeConfig({
      ...result.config,
      xVar: result.config.yVar,
      yVar: result.config.xVar,
      xStep: result.config.yStep,
      yStep: result.config.xStep,
    });
  };

  const activeCoord = hoveredCoord ?? pinnedCoord;
  const inspectedCell: AdvancedSensitivityCell | null = activeCoord
    ? result.cells[activeCoord[0]]?.[activeCoord[1]] ?? null
    : null;

  const half = Math.floor(result.config.gridSize / 2);
  const gridColTemplate =
    result.config.gridSize === 7
      ? `minmax(62px, 0.85fr) repeat(7, minmax(52px, 1fr))`
      : result.config.gridSize === 5
        ? `minmax(64px, 0.85fr) repeat(5, minmax(50px, 1fr))`
        : `minmax(68px, 0.9fr) repeat(3, minmax(68px, 1fr))`;

  const applyCell = (cell: AdvancedSensitivityCell) => {
    if (cell.isInvalid) return;
    let patch = applyVariableOverride(assumptions, result.config.xVar, cell.xValue);
    patch = applyVariableOverride(patch, result.config.yVar, cell.yValue);
    onApplyCellToModel(patch);
  };

  const stepUnitDisplay = (rawUnit: string) =>
    rawUnit === '%' ? 'pp' : rawUnit === 'x' ? '×' : rawUnit;

  const content = (
    <div className="space-y-4">
      {/* Row 1: Single Clean Heading + Compact Neutral Segmented Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-[22px]">
            <TermLabel term="Sensitivity Analysis">Sensitivity analysis</TermLabel>
          </h3>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            {yMeta.shortLabel} vs {xMeta.shortLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Sensitivity grid size"
            className="inline-flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
          >
            {([3, 5, 7] as SensitivityGridSize[]).map((sz) => {
              const active = result.config.gridSize === sz;
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={() =>
                    onChangeConfig({ ...result.config, gridSize: sz })
                  }
                  className={`min-h-[30px] rounded-lg px-2.5 font-mono text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[var(--accent-solid-bg)] font-semibold text-[var(--accent-solid-ink)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {sz}×{sz}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Sensitivity display mode"
            className="inline-flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
          >
            {(
              [
                { id: 'fair_value', label: 'Fair Value' },
                { id: 'upside_pct', label: 'Upside %' },
              ] as const
            ).map((mode) => {
              const active = result.config.displayMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() =>
                    onChangeConfig({ ...result.config, displayMode: mode.id })
                  }
                  className={`min-h-[30px] rounded-lg px-2.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[var(--accent-solid-bg)] font-semibold text-[var(--accent-solid-ink)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setPinnedCoord(null);
              onResetConfig();
            }}
            aria-label="Reset sensitivity axes"
            title="Reset sensitivity configuration"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Row 2: Compact Inline Axis Selectors & Click-to-Edit Step Intervals */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-y border-[var(--border-divider)] py-2.5 text-xs">
        {/* Y-Axis Inline Group */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[var(--ink-muted)]">Rows:</span>
          <div className="relative inline-flex items-center">
            <select
              aria-label="Sensitivity Y-Axis Variable"
              value={result.config.yVar}
              onChange={(e) =>
                handleSelectY(e.target.value as SensitivityVariableKey)
              }
              className="min-h-[32px] appearance-none rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-1 pl-2.5 pr-7 text-xs font-medium text-[var(--ink-primary)] outline-none transition-colors hover:border-[var(--border-strong)]"
            >
              {metas.map((m) => (
                <option key={`y-${m.key}`} value={m.key}>
                  {m.shortLabel}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            onClick={(e) =>
              setEditingStepAxis({ axis: 'y', anchorEl: e.currentTarget })
            }
            aria-label="Edit Y-axis step interval"
            title={`Edit ${yMeta.shortLabel} step interval`}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 py-1 font-mono text-xs text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <span className="text-[var(--ink-muted)]">Step</span>
            <span className="font-semibold text-[var(--ink-primary)]">
              {result.config.yStep} {stepUnitDisplay(yMeta.unit)}
            </span>
          </button>
        </div>

        {/* Central Axis Swap */}
        <button
          type="button"
          onClick={handleSwapAxes}
          aria-label="Swap row and column axes"
          title="Swap X and Y axes"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
        </button>

        {/* X-Axis Inline Group */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[var(--ink-muted)]">Cols:</span>
          <div className="relative inline-flex items-center">
            <select
              aria-label="Sensitivity X-Axis Variable"
              value={result.config.xVar}
              onChange={(e) =>
                handleSelectX(e.target.value as SensitivityVariableKey)
              }
              className="min-h-[32px] appearance-none rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-1 pl-2.5 pr-7 text-xs font-medium text-[var(--ink-primary)] outline-none transition-colors hover:border-[var(--border-strong)]"
            >
              {metas.map((m) => (
                <option key={`x-${m.key}`} value={m.key}>
                  {m.shortLabel}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            onClick={(e) =>
              setEditingStepAxis({ axis: 'x', anchorEl: e.currentTarget })
            }
            aria-label="Edit X-axis step interval"
            title={`Edit ${xMeta.shortLabel} step interval`}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 py-1 font-mono text-xs text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <span className="text-[var(--ink-muted)]">Step</span>
            <span className="font-semibold text-[var(--ink-primary)]">
              {result.config.xStep} {stepUnitDisplay(xMeta.unit)}
            </span>
          </button>
        </div>
      </div>

      {/* Override Disclosure & Dynamic Summary */}
      {result.overrideDisclosure ? (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
          <span>{result.overrideDisclosure}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[var(--ink-secondary)]">{result.summaryText}</span>
        <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: 'var(--neg-color)' }}
            />
            Downside
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: 'var(--pos-color)' }}
            />
            Upside
          </span>
          <span>· Spot {formatMoney(ticker.spotPrice, sym, 0)}</span>
        </div>
      </div>

      {/* Contained Horizontal Scroll Matrix with Sticky Row Headers */}
      <div className="w-full max-w-full overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2">
        <div className="w-max min-w-full space-y-1.5">
          {/* Column Headers */}
          <div
            className="grid items-center gap-1.5 text-center font-mono text-xs"
            style={{ gridTemplateColumns: gridColTemplate }}
          >
            <div className="sticky left-0 z-20 flex max-w-[78px] items-center justify-center rounded-xl bg-[var(--bg-surface)] px-1 py-1 text-center text-[10px] font-semibold uppercase leading-tight whitespace-normal text-[var(--ink-muted)]">
              {yMeta.shortLabel} \ {xMeta.shortLabel}
            </div>
            {result.xAxis.map((xVal, cIdx) => {
              const isColHovered = hoveredCoord?.[1] === cIdx;
              const isColCenter = cIdx === half;
              return (
                <div
                  key={`sx-${cIdx}`}
                  className={`rounded-full py-1 transition-colors ${
                    isColHovered
                      ? 'bg-[var(--bg-hover)] font-bold text-[var(--ink-primary)]'
                      : isColCenter
                        ? 'font-bold text-[var(--ink-primary)]'
                        : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {xVal.toFixed(xMeta.decimals)}
                  {xMeta.unit}
                </div>
              );
            })}
          </div>

          {/* Matrix Rows */}
          {result.cells.map((row, rIdx) => {
            const isRowHovered = hoveredCoord?.[0] === rIdx;
            const isRowCenter = rIdx === half;
            return (
              <div
                key={`sr-${rIdx}`}
                className="grid items-center gap-1.5"
                style={{ gridTemplateColumns: gridColTemplate }}
              >
                <div
                  className={`sticky left-0 z-10 flex h-11 items-center justify-center rounded-xl bg-[var(--bg-surface)] px-1.5 font-mono text-xs transition-colors ${
                    isRowHovered
                      ? 'bg-[var(--bg-hover)] font-bold text-[var(--ink-primary)]'
                      : isRowCenter
                        ? 'font-bold text-[var(--ink-primary)]'
                        : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {result.yAxis[rIdx].toFixed(yMeta.decimals)}
                  {yMeta.unit}
                </div>

                {row.map((cell, cIdx) => {
                  const style = getSemanticTileStyle(
                    cell.upsidePct,
                    cell.isBaseCenter,
                    cell.isInvalid,
                  );
                  const isPinned =
                    pinnedCoord?.[0] === rIdx && pinnedCoord?.[1] === cIdx;

                  const pctDecimalsPrimary = 1;
                  const pctDecimalsSecondary = Math.abs(cell.upsidePct) < 10 ? 1 : 0;

                  const primaryLabel =
                    result.config.displayMode === 'upside_pct'
                      ? formatSignedPctClean(cell.upsidePct, pctDecimalsPrimary)
                      : `${sym}${
                          cell.fairValue >= 1000
                            ? Math.round(cell.fairValue).toLocaleString('en-US')
                            : cell.fairValue.toFixed(0)
                        }`;

                  const secondaryLabel =
                    result.config.displayMode === 'upside_pct'
                      ? `${sym}${
                          cell.fairValue >= 1000
                            ? Math.round(cell.fairValue).toLocaleString('en-US')
                            : cell.fairValue.toFixed(0)
                        }`
                      : formatSignedPctClean(cell.upsidePct, pctDecimalsSecondary);

                  return (
                    <motion.button
                      key={`sc-${rIdx}-${cIdx}`}
                      type="button"
                      whileHover={cell.isInvalid ? undefined : { scale: 1.03 }}
                      transition={{ type: 'spring', stiffness: 450, damping: 28 }}
                      onMouseEnter={() => setHoveredCoord([rIdx, cIdx])}
                      onMouseLeave={() => setHoveredCoord(null)}
                      onClick={() => setPinnedCoord([rIdx, cIdx])}
                      title={
                        cell.isInvalid
                          ? cell.invalidReason
                          : `${xMeta.shortLabel} ${cell.xValue.toFixed(xMeta.decimals)}${xMeta.unit} · ${yMeta.shortLabel} ${cell.yValue.toFixed(yMeta.decimals)}${yMeta.unit} → ${formatMoney(cell.fairValue, sym)} (${formatSignedPctClean(cell.upsidePct, 1)})`
                      }
                      style={style}
                      className={`relative flex ${expanded ? 'h-14' : 'h-12'} flex-col items-center justify-center overflow-hidden rounded-xl border px-1.5 font-mono ${
                        cell.isBaseCenter ? 'font-bold shadow-sm' : 'font-medium'
                      } ${
                        isPinned && !cell.isBaseCenter
                          ? 'ring-2 ring-[var(--ink-primary)]'
                          : ''
                      } ${cell.isInvalid ? 'cursor-help opacity-55' : 'cursor-pointer'}`}
                    >
                      {cell.isBaseCenter ? (
                        <span className="absolute inset-0 rounded-xl bg-[var(--accent-solid-bg)]" />
                      ) : null}

                      {cell.isInvalid ? (
                        <span className="relative z-10 text-[11px]">N/A</span>
                      ) : (
                        <>
                          <span
                            className="relative z-10 text-[12px] leading-tight"
                            style={{
                              color: cell.isBaseCenter
                                ? 'var(--accent-solid-ink)'
                                : undefined,
                            }}
                          >
                            {primaryLabel}
                          </span>
                          <span
                            className="relative z-10 text-[10px] leading-tight"
                            style={{
                              color: cell.isBaseCenter
                                ? 'var(--accent-solid-ink)'
                                : cell.upsidePct >= 0
                                  ? 'var(--pos-ink)'
                                  : 'var(--neg-ink)',
                            }}
                          >
                            {secondaryLabel}
                          </span>
                        </>
                      )}
                    </motion.button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* Hover / Tap Inspector Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 font-mono text-[11px]">
        {inspectedCell ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-[var(--ink-primary)]">
                {xMeta.shortLabel} {inspectedCell.xValue.toFixed(xMeta.decimals)}
                {xMeta.unit} · {yMeta.shortLabel}{' '}
                {inspectedCell.yValue.toFixed(yMeta.decimals)}
                {yMeta.unit}
              </span>
              {inspectedCell.isBaseCenter ? (
                <span className="rounded-full bg-[var(--accent-solid-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-solid-ink)]">
                  BASE
                </span>
              ) : null}
              {inspectedCell.isInvalid ? (
                <span className="font-sans text-[var(--neg-ink)]">
                  {inspectedCell.invalidReason}
                </span>
              ) : (
                <span className="text-[var(--ink-secondary)]">
                  → Fair Value{' '}
                  <strong className="text-[var(--ink-primary)]">
                    {formatMoney(inspectedCell.fairValue, sym)}
                  </strong>{' '}
                  ({formatSignedPctClean(inspectedCell.upsidePct, 1)})
                </span>
              )}
            </div>

            {!inspectedCell.isInvalid && !inspectedCell.isBaseCenter ? (
              <button
                type="button"
                onClick={() => applyCell(inspectedCell)}
                className="inline-flex h-6 items-center gap-1 rounded-full bg-[var(--accent-solid-bg)] px-2.5 font-sans text-[10.5px] font-bold text-[var(--accent-solid-ink)]"
              >
                <span>Apply Cell</span>
                <ArrowUpRight className="h-3 w-3" />
              </button>
            ) : null}
          </>
        ) : (
          <span className="font-sans text-[var(--ink-muted)]">
            Hover or tap any matrix cell to inspect exact assumptions, invalid bounds, or apply to model.
          </span>
        )}
      </div>

      {/* Contextual Step Interval Editor */}
      <ContextualNumericEditor
        open={editingStepAxis !== null}
        anchorEl={editingStepAxis?.anchorEl ?? null}
        title={
          editingStepAxis
            ? `${editingStepAxis.axis === 'y' ? yMeta.shortLabel : xMeta.shortLabel} step`
            : ''
        }
        subtitle={
          editingStepAxis?.axis === 'y' ? 'Row axis step interval' : 'Column axis step interval'
        }
        unitLabel={
          editingStepAxis
            ? stepUnitDisplay(
                editingStepAxis.axis === 'y' ? yMeta.unit : xMeta.unit,
              )
            : 'pp'
        }
        initialValue={
          editingStepAxis
            ? editingStepAxis.axis === 'y'
              ? result.config.yStep
              : result.config.xStep
            : 0.5
        }
        decimals={2}
        min={0.05}
        max={20}
        baselineLabel="Default step"
        baselineFormatted={
          editingStepAxis
            ? `${(editingStepAxis.axis === 'y' ? yMeta.defaultStep : xMeta.defaultStep)} ${stepUnitDisplay(editingStepAxis.axis === 'y' ? yMeta.unit : xMeta.unit)}`
            : undefined
        }
        hasOverride={
          editingStepAxis
            ? editingStepAxis.axis === 'y'
              ? result.config.yStep !== yMeta.defaultStep
              : result.config.xStep !== xMeta.defaultStep
            : false
        }
        onApply={(val) => {
          if (!editingStepAxis) return;
          onChangeConfig({
            ...result.config,
            ...(editingStepAxis.axis === 'y' ? { yStep: val } : { xStep: val }),
          });
          setEditingStepAxis(null);
        }}
        onRestore={() => {
          if (!editingStepAxis) return;
          onChangeConfig({
            ...result.config,
            ...(editingStepAxis.axis === 'y'
              ? { yStep: yMeta.defaultStep }
              : { xStep: xMeta.defaultStep }),
          });
          setEditingStepAxis(null);
        }}
        onCancel={() => setEditingStepAxis(null)}
      />
    </div>
  );

  if (embedded) return content;

  return <section className="axiom-card rounded-3xl p-4">{content}</section>;
}

export { createDefaultSensitivityConfig };
