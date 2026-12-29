import {
  autoUpdate,
  flip,
  FloatingPortal,
  offset,
  shift,
  useFloating,
} from '@floating-ui/react';
import { Pencil, Redo2, RotateCcw, Undo2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildOverrideKey } from '../engine/dcf';
import type {
  ForecastRow,
  GlossaryTermKey,
  OverrideField,
  ScheduleOverrides,
  TickerProfile,
  ValuationMethodology,
} from '../types/valuation';
import {
  ContextualNumericEditor,
  ReadOnlyFormulaPopover,
} from './shared/ContextualNumericEditor';
import { TermLabel } from './TermPopover';

interface ScheduleTableCardProps {
  ticker: TickerProfile;
  rows: ForecastRow[];
  baselineRows?: ForecastRow[];
  methodology: ValuationMethodology;
  overrides: ScheduleOverrides;
  rippleYearIndex?: number | null;
  onSetOverride: (yearIndex: number, field: OverrideField, value: number) => void;
  onReplaceOverrides?: (next: ScheduleOverrides) => void;
  onResetOverrides: () => void;
  borderless?: boolean;
  externalReviewOpen?: boolean;
  onExternalReviewOpenChange?: (open: boolean) => void;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  onTableScroll?: (scrollLeft: number) => void;
}

interface LineSpec {
  label: string;
  shortName: string;
  term?: GlossaryTermKey;
  field?: OverrideField;
  getter: (row: ForecastRow) => number;
  formulaDesc: (isBank: boolean) => string;
  isFactor?: boolean;
  isEmphasis?: boolean;
  dividerBefore?: boolean;
  minVal?: number;
}

export function ScheduleTableCard({
  ticker,
  rows,
  baselineRows,
  methodology,
  overrides,
  rippleYearIndex = null,
  onSetOverride,
  onReplaceOverrides,
  onResetOverrides,
  borderless = false,
  externalReviewOpen,
  onExternalReviewOpenChange,
  scrollRef,
  onTableScroll,
}: ScheduleTableCardProps) {
  const isBank = methodology === 'residual_income';
  const estSet = useMemo(() => new Set(ticker.estimatedFields || []), [ticker.estimatedFields]);
  const unitText = `${ticker.currencySymbol} ${ticker.unitLabel}`;

  const lines: LineSpec[] = useMemo(
    () =>
      isBank
        ? [
            {
              label: 'Opening book value',
              shortName: 'Opening book value',
              field: 'bookValue',
              getter: (r) => r.beginningBookValue,
              formulaDesc: () => 'Prior period closing equity plus retained earnings',
              minVal: 1,
            },
            {
              label: 'Net income',
              shortName: 'Net income',
              field: 'netIncome',
              getter: (r) => r.netIncome,
              formulaDesc: () => 'Opening book value × Return on equity',
            },
            {
              label: 'Equity charge',
              shortName: 'Equity charge',
              getter: (r) => r.equityCharge,
              formulaDesc: () => 'Opening book value × Cost of equity (Ke)',
            },
            {
              label: 'Excess return',
              shortName: 'Excess return',
              term: 'Residual Income',
              getter: (r) => r.excessReturn,
              formulaDesc: () => 'Net income − Equity charge',
              isEmphasis: true,
              dividerBefore: true,
            },
            {
              label: 'PV factor',
              shortName: 'PV factor',
              term: 'Discount Factor',
              getter: (r) => r.discountFactor,
              formulaDesc: () => '1 ÷ (1 + Ke)^n',
              isFactor: true,
            },
            {
              label: 'Present value',
              shortName: 'Present value',
              getter: (r) => r.pvExcessReturn,
              formulaDesc: () => 'Excess return × PV factor',
              isEmphasis: true,
            },
            {
              label: 'Closing book value',
              shortName: 'Closing book value',
              getter: (r) => r.endingBookValue,
              formulaDesc: () => 'Opening book value + (Net income × Retention ratio)',
              isEmphasis: true,
              dividerBefore: true,
            },
          ]
        : [
            {
              label: 'Revenue',
              shortName: 'Revenue',
              field: 'revenue',
              getter: (r) => r.revenue,
              formulaDesc: () => 'Prior revenue × (1 + Revenue growth CAGR)',
              minVal: 0.1,
            },
            {
              label: 'EBIT',
              shortName: 'EBIT',
              field: 'ebit',
              getter: (r) => r.ebit,
              formulaDesc: () => 'Revenue × Target operating (EBIT) margin',
            },
            {
              label: 'EBIT (1 − t) [NOPAT]',
              shortName: 'NOPAT',
              term: 'NOPAT',
              getter: (r) => r.nopat,
              formulaDesc: () => 'EBIT × (1 − Effective tax rate)',
              isEmphasis: true,
              dividerBefore: true,
            },
            {
              label: 'Add: D&A',
              shortName: 'D&A',
              term: 'D&A',
              field: 'da',
              getter: (r) => r.da,
              formulaDesc: () => 'Revenue × D&A % of revenue',
              minVal: 0,
            },
            {
              label: 'Less: CapEx',
              shortName: 'CapEx',
              term: 'CapEx',
              field: 'capex',
              getter: (r) => r.capex,
              formulaDesc: () => 'Revenue × CapEx % of revenue',
              minVal: 0,
            },
            {
              label: 'Less: ΔNWC',
              shortName: 'ΔNWC',
              term: 'ΔNWC',
              field: 'nwcChange',
              getter: (r) => r.nwcChange,
              formulaDesc: () => 'Incremental revenue × NWC % of ΔRevenue',
            },
            {
              label: 'Free cash flow (FCFF)',
              shortName: 'Free cash flow',
              term: 'FCFF',
              getter: (r) => r.fcff,
              formulaDesc: () => 'NOPAT + D&A − CapEx − ΔNWC',
              isEmphasis: true,
              dividerBefore: true,
            },
            {
              label: 'PV factor',
              shortName: 'PV factor',
              term: 'Discount Factor',
              getter: (r) => r.discountFactor,
              formulaDesc: () => '1 ÷ (1 + WACC)^n',
              isFactor: true,
            },
            {
              label: 'Present value (PV)',
              shortName: 'Present value',
              getter: (r) => r.pvFcff,
              formulaDesc: () => 'Free cash flow × PV factor',
              isEmphasis: true,
            },
          ],
    [isBank],
  );

  // Active editor / read-only formula popover state
  const [activeEdit, setActiveEdit] = useState<{
    yearIndex: number;
    field: OverrideField;
    line: LineSpec;
    anchorEl: HTMLElement | null;
  } | null>(null);

  const [readOnlyInspect, setReadOnlyInspect] = useState<{
    yearIndex: number;
    line: LineSpec;
    value: number;
    anchorEl: HTMLElement | null;
  } | null>(null);

  const [internalReviewOpen, setInternalReviewOpen] = useState(false);
  const reviewOpen = externalReviewOpen ?? internalReviewOpen;
  const setReviewOpen = onExternalReviewOpenChange ?? setInternalReviewOpen;

  // Undo / Redo snapshot stacks for forecast overrides
  const [undoStack, setUndoStack] = useState<ScheduleOverrides[]>([]);
  const [redoStack, setRedoStack] = useState<ScheduleOverrides[]>([]);
  const overridesRef = useRef(overrides);
  overridesRef.current = overrides;

  const cellRefs = useRef<Map<string, HTMLTableCellElement>>(new Map());
  const reviewBtnRef = useRef<HTMLButtonElement | null>(null);

  const commitOverridesSnapshot = useCallback(
    (next: ScheduleOverrides) => {
      setUndoStack((prev) => [...prev.slice(-19), overridesRef.current]);
      setRedoStack([]);
      if (onReplaceOverrides) {
        onReplaceOverrides(next);
      }
    },
    [onReplaceOverrides],
  );

  const handleApplyCellEdit = useCallback(
    (yearIndex: number, field: OverrideField, value: number) => {
      const key = buildOverrideKey(yearIndex, field);
      if (onReplaceOverrides) {
        commitOverridesSnapshot({
          ...overridesRef.current,
          [key]: value,
        });
      } else {
        setUndoStack((prev) => [...prev.slice(-19), overridesRef.current]);
        setRedoStack([]);
        onSetOverride(yearIndex, field, value);
      }
      setActiveEdit(null);
    },
    [commitOverridesSnapshot, onReplaceOverrides, onSetOverride],
  );

  const handleRestoreOne = useCallback(
    (yearIndex: number, field: OverrideField) => {
      const key = buildOverrideKey(yearIndex, field);
      if (overridesRef.current[key] === undefined) {
        setActiveEdit(null);
        return;
      }
      const next = { ...overridesRef.current };
      delete next[key];
      if (onReplaceOverrides) {
        commitOverridesSnapshot(next);
      } else {
        onResetOverrides();
      }
      setActiveEdit(null);
    },
    [commitOverridesSnapshot, onReplaceOverrides, onResetOverrides],
  );

  const handleUndo = useCallback(() => {
    if (!onReplaceOverrides || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r.slice(-19), overridesRef.current]);
    onReplaceOverrides(prev);
  }, [onReplaceOverrides, undoStack]);

  const handleRedo = useCallback(() => {
    if (!onReplaceOverrides || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u.slice(-19), overridesRef.current]);
    onReplaceOverrides(next);
  }, [onReplaceOverrides, redoStack]);

  const handleResetAllWithUndo = useCallback(() => {
    if (Object.keys(overridesRef.current).length === 0) return;
    if (onReplaceOverrides) {
      commitOverridesSnapshot({});
    } else {
      onResetOverrides();
    }
    setReviewOpen(false);
    setActiveEdit(null);
  }, [commitOverridesSnapshot, onReplaceOverrides, onResetOverrides, setReviewOpen]);

  // Tab navigation across eligible cells
  const editableCoords = useMemo(() => {
    const coords: Array<{ yearIndex: number; field: OverrideField; line: LineSpec }> = [];
    lines.forEach((line) => {
      if (!line.field) return;
      rows.forEach((r) => {
        coords.push({ yearIndex: r.yearIndex, field: line.field!, line });
      });
    });
    return coords;
  }, [lines, rows]);

  const stepEditableCell = useCallback(
    (direction: 'next' | 'prev') => {
      if (!activeEdit) return;
      const idx = editableCoords.findIndex(
        (c) => c.yearIndex === activeEdit.yearIndex && c.field === activeEdit.field,
      );
      if (idx === -1) return;
      const nextIdx =
        direction === 'next'
          ? (idx + 1) % editableCoords.length
          : (idx - 1 + editableCoords.length) % editableCoords.length;
      const target = editableCoords[nextIdx];
      const cellKey = buildOverrideKey(target.yearIndex, target.field);
      const el = cellRefs.current.get(cellKey) || null;
      setActiveEdit({
        yearIndex: target.yearIndex,
        field: target.field,
        line: target.line,
        anchorEl: el,
      });
    },
    [activeEdit, editableCoords],
  );

  // Override review entries
  const overrideEntries = useMemo(() => {
    const list: Array<{
      key: string;
      yearIndex: number;
      yearLabel: string;
      field: OverrideField;
      metricLabel: string;
      modelVal: number;
      overriddenVal: number;
      diff: number;
    }> = [];

    Object.entries(overrides).forEach(([key, overriddenVal]) => {
      const [yrStr, field] = key.split(':') as [string, OverrideField];
      const yearIndex = Number(yrStr);
      const line = lines.find((l) => l.field === field);
      const row = rows.find((r) => r.yearIndex === yearIndex);
      if (!line || !row) return;
      const baseRow = baselineRows?.find((r) => r.yearIndex === yearIndex) ?? row;
      const modelVal = line.getter(baseRow);
      list.push({
        key,
        yearIndex,
        yearLabel: row.label.replace('Year ', 'Y'),
        field,
        metricLabel: line.shortName,
        modelVal,
        overriddenVal,
        diff: overriddenVal - modelVal,
      });
    });

    return list.sort((a, b) => a.yearIndex - b.yearIndex);
  }, [overrides, lines, rows, baselineRows]);

  const { refs: reviewRefs, floatingStyles: reviewStyles } = useFloating({
    open: reviewOpen,
    elements: { reference: reviewBtnRef.current },
    placement: 'bottom-end',
    whileElementsMounted: autoUpdate,
    middleware: [offset(8), flip(), shift({ padding: 12 })],
  });

  useEffect(() => {
    if (!reviewOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setReviewOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (
        reviewRefs.floating.current &&
        !reviewRefs.floating.current.contains(t) &&
        (!reviewBtnRef.current || !reviewBtnRef.current.contains(t))
      ) {
        setReviewOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [reviewOpen, reviewRefs.floating, setReviewOpen]);

  const overrideCount = overrideEntries.length;

  const activeEditModelVal = useMemo(() => {
    if (!activeEdit) return undefined;
    const baseRow = baselineRows?.find((r) => r.yearIndex === activeEdit.yearIndex);
    const currRow = rows.find((r) => r.yearIndex === activeEdit.yearIndex);
    const rowToRead = baseRow ?? currRow;
    return rowToRead ? activeEdit.line.getter(rowToRead) : undefined;
  }, [activeEdit, baselineRows, rows]);

  const activeEditCurrentVal = useMemo(() => {
    if (!activeEdit) return 0;
    const currRow = rows.find((r) => r.yearIndex === activeEdit.yearIndex);
    return currRow ? activeEdit.line.getter(currRow) : 0;
  }, [activeEdit, rows]);

  const activeEditKey = activeEdit
    ? buildOverrideKey(activeEdit.yearIndex, activeEdit.field)
    : null;

  return (
    <div className={borderless ? 'space-y-3' : 'axiom-card rounded-3xl p-4 sm:p-5 space-y-3'}>
      {/* Compact Contextual Override / Undo Controls (shown only when needed) */}
      {(overrideCount > 0 || undoStack.length > 0 || redoStack.length > 0) ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {undoStack.length > 0 ? (
            <button
              type="button"
              onClick={handleUndo}
              title="Undo forecast edit"
              aria-label="Undo forecast edit"
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Undo</span>
            </button>
          ) : null}
          {redoStack.length > 0 ? (
            <button
              type="button"
              onClick={handleRedo}
              title="Redo forecast edit"
              aria-label="Redo forecast edit"
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              <Redo2 className="h-3.5 w-3.5" />
              <span>Redo</span>
            </button>
          ) : null}

          {overrideCount > 0 ? (
            <button
              ref={reviewBtnRef}
              type="button"
              onClick={() => setReviewOpen(!reviewOpen)}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 font-mono text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--ink-primary)]" />
              <span>
                {overrideCount} override{overrideCount === 1 ? '' : 's'}
              </span>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Flat Borderless Financial Statement Table */}
      <div
        ref={scrollRef}
        onScroll={(e) => onTableScroll?.(e.currentTarget.scrollLeft)}
        className="axiom-table-scroll w-full max-w-full overflow-x-auto axiom-table-frame"
      >
        <table className="w-max min-w-full border-collapse text-right font-mono text-[12.5px] tabular-nums">
          <thead>
            <tr className="border-b border-[var(--border-divider)] text-[11px] font-medium text-[var(--ink-muted)]">
              <th className="sticky left-0 z-10 min-w-[184px] whitespace-nowrap bg-[var(--bg-panel)] py-2 pr-3 text-left font-sans text-[11px] font-semibold uppercase tracking-wider">
                Line item
              </th>
              {rows.map((r) => (
                <th
                  key={r.label}
                  className="min-w-[74px] px-2 py-2 font-mono text-[11px] font-medium text-[var(--ink-muted)]"
                >
                  {r.label.replace('Year ', 'Y')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => {
              const isEstimated = line.field ? estSet.has(line.field) : false;
              return (
                <tr
                  key={line.label}
                  className={`transition-colors hover:bg-[var(--bg-hover)]/45 ${
                    line.dividerBefore
                      ? 'border-t border-[var(--border-strong)]/70'
                      : 'border-t border-[var(--border-hairline)]/60'
                  }`}
                >
                  <td
                    className={`sticky left-0 z-10 whitespace-nowrap bg-[var(--bg-panel)] py-1.5 pr-3 text-left font-sans text-[12.5px] ${
                      line.isEmphasis
                        ? 'font-semibold text-[var(--ink-primary)]'
                        : 'font-normal text-[var(--ink-secondary)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span>
                        {line.term ? (
                          <TermLabel term={line.term}>{line.label}</TermLabel>
                        ) : (
                          line.label
                        )}
                      </span>
                      {isEstimated ? (
                        <span
                          title="Estimated from sector averages where market feed reported missing data"
                          className="rounded border border-[var(--border-hairline)] px-1 py-0.5 font-mono text-[9.5px] font-medium text-[var(--ink-muted)]"
                        >
                          Est.
                        </span>
                      ) : null}
                    </span>
                  </td>

                  {rows.map((row) => {
                    const val = line.getter(row);
                    const field = line.field;
                    const key = field ? buildOverrideKey(row.yearIndex, field) : null;
                    const isOverridden = key ? overrides[key] !== undefined : false;
                    const isSelected = Boolean(
                      activeEdit &&
                        field &&
                        activeEdit.yearIndex === row.yearIndex &&
                        activeEdit.field === field,
                    );
                    const isRippleTarget =
                      rippleYearIndex === row.yearIndex && line.isEmphasis;
                    const formattedCell = line.isFactor
                      ? val.toFixed(3)
                      : Math.round(val).toLocaleString('en-US');

                    return (
                      <td
                        key={`${line.label}-${row.yearIndex}`}
                        ref={(el) => {
                          if (!key) return;
                          if (el) cellRefs.current.set(key, el);
                          else cellRefs.current.delete(key);
                        }}
                        style={
                          isRippleTarget
                            ? {
                                backgroundColor: 'var(--pos-bg)',
                                color: 'var(--pos-ink)',
                              }
                            : undefined
                        }
                        className="px-1 py-0.5"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            if (field) {
                              setReadOnlyInspect(null);
                              setActiveEdit({
                                yearIndex: row.yearIndex,
                                field,
                                line,
                                anchorEl: e.currentTarget,
                              });
                            } else {
                              setActiveEdit(null);
                              setReadOnlyInspect({
                                yearIndex: row.yearIndex,
                                line,
                                value: val,
                                anchorEl: e.currentTarget,
                              });
                            }
                          }}
                          className={`group/cell relative inline-flex w-full min-h-[28px] items-center justify-end gap-1 rounded-[5px] px-1.5 py-0.5 text-right transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ink-primary)] ${
                            field
                              ? isSelected
                                ? 'bg-[var(--bg-hover)] text-[var(--ink-primary)]'
                                : 'cursor-pointer hover:bg-[var(--bg-hover)]'
                              : 'cursor-help hover:bg-[var(--bg-hover)]/50'
                          } ${
                            line.isEmphasis || isOverridden
                              ? 'font-semibold text-[var(--ink-primary)]'
                              : val < 0
                                ? 'text-[var(--neg-ink)]'
                                : 'text-[var(--ink-secondary)]'
                          }`}
                        >
                          {field ? (
                            <Pencil
                              className="h-2.5 w-2.5 shrink-0 text-[var(--ink-muted)] opacity-0 transition-opacity group-hover/cell:opacity-70"
                              aria-hidden="true"
                            />
                          ) : null}
                          <span>{formattedCell}</span>
                          {isOverridden ? (
                            <span
                              title="Manual override applied"
                              className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[var(--ink-primary)]"
                            />
                          ) : null}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Contextual Numeric Editor (Desktop Floating UI / Mobile Bottom Sheet) */}
      <ContextualNumericEditor
        open={activeEdit !== null}
        anchorEl={activeEdit?.anchorEl ?? null}
        title={
          activeEdit
            ? `${activeEdit.line.shortName} · Y${activeEdit.yearIndex + 1}`
            : ''
        }
        subtitle={`${ticker.name} (${unitText})`}
        unitLabel={unitText}
        initialValue={activeEditCurrentVal}
        decimals={0}
        min={activeEdit?.line.minVal}
        formulaText={activeEdit ? activeEdit.line.formulaDesc(isBank) : undefined}
        baselineLabel="Model value"
        baselineFormatted={
          activeEditModelVal !== undefined
            ? `${Math.round(activeEditModelVal).toLocaleString('en-US')} ${unitText}`
            : undefined
        }
        hasOverride={Boolean(activeEditKey && overrides[activeEditKey] !== undefined)}
        onApply={(nextVal) => {
          if (!activeEdit) return;
          handleApplyCellEdit(activeEdit.yearIndex, activeEdit.field, nextVal);
        }}
        onRestore={() => {
          if (!activeEdit) return;
          handleRestoreOne(activeEdit.yearIndex, activeEdit.field);
        }}
        onCancel={() => setActiveEdit(null)}
        onStepCell={stepEditableCell}
      />

      {/* Read-Only Formula Explanation Popover */}
      <ReadOnlyFormulaPopover
        open={readOnlyInspect !== null}
        anchorEl={readOnlyInspect?.anchorEl ?? null}
        title={
          readOnlyInspect
            ? `${readOnlyInspect.line.shortName} · Y${readOnlyInspect.yearIndex + 1}`
            : ''
        }
        valueFormatted={
          readOnlyInspect
            ? readOnlyInspect.line.isFactor
              ? readOnlyInspect.value.toFixed(3)
              : `${Math.round(readOnlyInspect.value).toLocaleString('en-US')} ${unitText}`
            : ''
        }
        formulaText={
          readOnlyInspect ? readOnlyInspect.line.formulaDesc(isBank) : ''
        }
        onClose={() => setReadOnlyInspect(null)}
      />

      {/* Review Changes Floating Popover */}
      {reviewOpen && overrideCount > 0 ? (
        <FloatingPortal>
          <div
            ref={reviewRefs.setFloating}
            role="dialog"
            aria-label="Review forecast overrides"
            style={reviewStyles}
            className="z-[70] w-[360px] max-w-[calc(100vw-24px)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-4 shadow-xl"
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--border-divider)] pb-2.5">
              <div>
                <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                  Review changes ({overrideCount})
                </h3>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Manual overrides vs. base model calculation
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                aria-label="Close review panel"
                className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="max-h-[260px] space-y-2 overflow-y-auto pr-0.5">
              {overrideEntries.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--ink-primary)]">
                      {item.metricLabel} · {item.yearLabel}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                      Model {Math.round(item.modelVal).toLocaleString('en-US')} →{' '}
                      <strong className="text-[var(--ink-primary)]">
                        {Math.round(item.overriddenVal).toLocaleString('en-US')}
                      </strong>{' '}
                      ({item.diff >= 0 ? '+' : ''}
                      {Math.round(item.diff).toLocaleString('en-US')})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreOne(item.yearIndex, item.field)}
                    className="shrink-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-end border-t border-[var(--border-divider)] pt-2.5">
              <button
                type="button"
                onClick={handleResetAllWithUndo}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset all overrides</span>
              </button>
            </div>
          </div>
        </FloatingPortal>
      ) : null}
    </div>
  );
}
