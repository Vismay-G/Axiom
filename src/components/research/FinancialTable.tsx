import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Columns3,
  Copy,
  Download,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeSelectionStats,
  downloadTextFile,
  formatSelectionAsCsv,
  formatSelectionAsTsv,
  isCellInSelection,
  normalizeSelection,
  type CellCoord,
  type SelectionRange,
} from '../../workspace/tableUtils';
import { formatShortcut } from '../../workspace/platform';
import type { DensityMode } from '../../workspace/types';

export interface FinancialTableColumn<T> {
  id: string;
  label: string;
  align?: 'left' | 'right';
  numeric?: boolean;
  unit?: string;
  sticky?: boolean;
  defaultWidth?: number;
  hiddenByDefault?: boolean;
  sortValue?: (row: T) => string | number | null | undefined;
  rawValue?: (row: T) => unknown;
  render: (row: T, rowIndex: number) => React.ReactNode;
  exportValue: (row: T) => string | number;
}

interface FinancialTableProps<T extends { id: string }> {
  title?: string;
  subtitle?: string;
  rows: T[];
  columns: FinancialTableColumn<T>[];
  density?: DensityMode;
  onChangeDensity?: (d: DensityMode) => void;
  exportFilename?: string;
  toolbarExtra?: React.ReactNode;
  onRowClick?: (row: T, rowIndex: number, ev: React.MouseEvent) => void;
  selectedRowIds?: Set<string>;
  statusBarExtra?: React.ReactNode;
  maxHeightClass?: string;
}

export function FinancialTable<T extends { id: string }>({
  title,
  subtitle,
  rows,
  columns,
  density: externalDensity,
  onChangeDensity,
  exportFilename = 'axiom-table',
  toolbarExtra,
  onRowClick,
  selectedRowIds,
  statusBarExtra,
  maxHeightClass = 'max-h-[540px]',
}: FinancialTableProps<T>) {
  const [internalDensity, setInternalDensity] = useState<DensityMode>(externalDensity || 'compact');
  const density = externalDensity || internalDensity;
  const setDensity = (d: DensityMode) => {
    setInternalDensity(d);
    onChangeDensity?.(d);
  };

  const [sortState, setSortState] = useState<{ colId: string; dir: 'asc' | 'desc' } | null>(null);
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(
    () => new Set(columns.filter((c) => c.hiddenByDefault).map((c) => c.id)),
  );
  const [colWidths, setColWidths] = useState<Record<string, number>>({});
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [selection, setSelection] = useState<SelectionRange | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols.has(c.id)),
    [columns, hiddenCols],
  );

  const sortedRows = useMemo(() => {
    if (!sortState) return rows;
    const col = columns.find((c) => c.id === sortState.colId);
    if (!col || !col.sortValue) return rows;
    const mul = sortState.dir === 'asc' ? 1 : -1;
    return rows.slice().sort((a, b) => {
      const va = col.sortValue!(a);
      const vb = col.sortValue!(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === 'number' && typeof vb === 'number') {
        return (va - vb) * mul;
      }
      return String(va).localeCompare(String(vb)) * mul;
    });
  }, [columns, rows, sortState]);

  const toggleSort = (colId: string) => {
    setSortState((prev) => {
      if (!prev || prev.colId !== colId) return { colId, dir: 'desc' };
      if (prev.dir === 'desc') return { colId, dir: 'asc' };
      return null;
    });
  };

  useEffect(() => {
    if (!isDragging) return;
    const onUp = () => setIsDragging(false);
    window.addEventListener('pointerup', onUp);
    return () => window.removeEventListener('pointerup', onUp);
  }, [isDragging]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  const copySelected = useCallback(
    async (withHeaders: boolean) => {
      if (!selection) {
        // Copy all visible rows if no explicit cell selection
        const headers = visibleColumns.map((c) => c.label);
        const grid = sortedRows.map((r) => visibleColumns.map((c) => String(c.exportValue(r) ?? '')));
        const tsv = formatSelectionAsTsv(grid, withHeaders ? headers : undefined);
        try {
          await navigator.clipboard.writeText(tsv);
        } catch {
          // Ignore clipboard permissions
        }
        setCopyFeedback(`Copied ${sortedRows.length} rows`);
        window.setTimeout(() => setCopyFeedback(null), 1600);
        return;
      }
      const b = normalizeSelection(selection);
      const selCols = visibleColumns.slice(b.minCol, b.maxCol + 1);
      const selRows = sortedRows.slice(b.minRow, b.maxRow + 1);
      const headers = withHeaders ? selCols.map((c) => c.label) : undefined;
      const grid = selRows.map((r) => selCols.map((c) => String(c.exportValue(r) ?? '')));
      const tsv = formatSelectionAsTsv(grid, headers);
      try {
        await navigator.clipboard.writeText(tsv);
      } catch {
        // Ignore
      }
      setCopyFeedback(`Copied ${selRows.length}×${selCols.length} cells`);
      window.setTimeout(() => setCopyFeedback(null), 1600);
    },
    [selection, sortedRows, visibleColumns],
  );

  const exportCsv = () => {
    const headers = visibleColumns.map((c) => c.label);
    const grid = sortedRows.map((r) => visibleColumns.map((c) => String(c.exportValue(r) ?? '')));
    downloadTextFile(
      `${exportFilename}.csv`,
      formatSelectionAsCsv(grid, headers),
      'text/csv;charset=utf-8',
    );
  };

  const exportXlsx = async () => {
    const XLSX = await import('xlsx');
    const headers = visibleColumns.map((c) => c.label);
    const data = [
      headers,
      ...sortedRows.map((r) => visibleColumns.map((c) => c.exportValue(r))),
    ];
    const ws = XLSX.utils.aoa_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data');
    XLSX.writeFile(wb, `${exportFilename}.xlsx`);
  };

  const selectionStats = useMemo(() => {
    if (!selection) return null;
    const b = normalizeSelection(selection);
    const values: Array<{ raw: unknown; unit?: string }> = [];
    for (let r = b.minRow; r <= b.maxRow; r++) {
      const row = sortedRows[r];
      if (!row) continue;
      for (let c = b.minCol; c <= b.maxCol; c++) {
        const col = visibleColumns[c];
        if (!col) continue;
        values.push({
          raw: col.rawValue ? col.rawValue(row) : col.exportValue(row),
          unit: col.unit,
        });
      }
    }
    return computeSelectionStats(values);
  }, [selection, sortedRows, visibleColumns]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
      if (selection) {
        e.preventDefault();
        void copySelected(e.shiftKey);
      }
      return;
    }
    if (!selection) return;
    const maxR = Math.max(0, sortedRows.length - 1);
    const maxC = Math.max(0, visibleColumns.length - 1);
    let { row, col } = selection.end;
    if (e.key === 'ArrowDown') row = Math.min(maxR, row + 1);
    else if (e.key === 'ArrowUp') row = Math.max(0, row - 1);
    else if (e.key === 'ArrowRight') col = Math.min(maxC, col + 1);
    else if (e.key === 'ArrowLeft') col = Math.max(0, col - 1);
    else if (e.key === 'Escape') {
      setSelection(null);
      return;
    } else return;

    e.preventDefault();
    const nextEnd: CellCoord = { row, col };
    setSelection(e.shiftKey ? { start: selection.start, end: nextEnd } : { start: nextEnd, end: nextEnd });
  };

  const rowPad = density === 'compact' ? 'py-1.5 px-2.5 text-[12px]' : 'py-2.5 px-3 text-[12.5px]';

  const startResizeCol = (colId: string, startX: number, initialWidth: number) => {
    const onMove = (e: PointerEvent) => {
      setColWidths((prev) => ({
        ...prev,
        [colId]: Math.max(64, Math.min(360, Math.round(initialWidth + (e.clientX - startX)))),
      }));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const tableContent = (
    <div
      className={`flex flex-col rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] ${
        fullscreen ? 'fixed inset-3 z-50 shadow-2xl' : ''
      }`}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-divider)] px-3 py-2">
        <div className="min-w-0">
          {title ? <h3 className="text-[13px] font-semibold text-[var(--ink-primary)]">{title}</h3> : null}
          {subtitle ? <p className="text-[11px] text-[var(--ink-muted)]">{subtitle}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {toolbarExtra}
          <div className="hidden items-center rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 sm:flex">
            {(['compact', 'comfortable'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDensity(d)}
                className={`rounded-[3px] px-1.5 py-0.5 text-[10.5px] font-medium capitalize ${
                  density === d
                    ? 'bg-[var(--bg-panel)] text-[var(--ink-primary)] shadow-sm'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                {d === 'compact' ? 'Compact' : 'Comfy'}
              </button>
            ))}
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setColMenuOpen((p) => !p)}
              title="Toggle columns"
              className="axiom-btn axiom-btn-secondary h-7 px-2 text-[11px]"
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Cols</span>
            </button>
            {colMenuOpen ? (
              <div
                onMouseLeave={() => setColMenuOpen(false)}
                className="absolute right-0 top-8 z-30 w-44 rounded-[7px] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1.5 shadow-lg"
              >
                {columns.map((c) => {
                  const visible = !hiddenCols.has(c.id);
                  return (
                    <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-[4px] px-2 py-1 text-[11.5px] hover:bg-[var(--bg-hover)]">
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={() => {
                          setHiddenCols((prev) => {
                            const next = new Set(prev);
                            if (next.has(c.id)) next.delete(c.id);
                            else if (next.size < columns.length - 1) next.add(c.id);
                            return next;
                          });
                        }}
                      />
                      <span className="truncate">{c.label}</span>
                    </label>
                  );
                })}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => void copySelected(true)}
            title="Copy selected cells (or visible table) as Excel TSV"
            className="axiom-btn axiom-btn-secondary h-7 px-2 text-[11px]"
          >
            <Copy className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{copyFeedback || 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            title="Export CSV"
            className="axiom-btn axiom-btn-secondary h-7 px-2 text-[11px]"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void exportXlsx()}
            title="Export XLSX"
            className="axiom-btn axiom-btn-secondary h-7 px-2 text-[11px]"
          >
            <span>XLSX</span>
          </button>
          <button
            type="button"
            onClick={() => setFullscreen((p) => !p)}
            title={fullscreen ? 'Exit fullscreen' : 'Fullscreen table'}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen table'}
            className="axiom-icon-btn h-7 w-7 border border-[var(--border-hairline)]"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Scrollable Grid */}
      <div
        ref={tableContainerRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className={`overflow-auto outline-none ${fullscreen ? 'flex-1' : maxHeightClass}`}
      >
        <table className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-[var(--bg-surface)]">
            <tr className="border-b border-[var(--border-divider)]">
              {visibleColumns.map((col) => {
                const isSorted = sortState?.colId === col.id;
                const w = colWidths[col.id] || col.defaultWidth;
                return (
                  <th
                    key={col.id}
                    style={w ? { width: `${w}px`, minWidth: `${w}px` } : undefined}
                    className={`relative select-none whitespace-nowrap px-2.5 py-2 text-[11px] font-semibold text-[var(--ink-muted)] ${
                      col.align === 'right' || col.numeric ? 'text-right' : 'text-left'
                    } ${col.sticky ? 'sticky left-0 z-20 bg-[var(--bg-surface)]' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => (col.sortValue ? toggleSort(col.id) : undefined)}
                      className={`inline-flex items-center gap-1 ${col.sortValue ? 'hover:text-[var(--ink-primary)]' : 'cursor-default'}`}
                    >
                      <span>{col.label}</span>
                      {col.sortValue ? (
                        isSorted ? (
                          sortState?.dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                        ) : (
                          <ArrowUpDown className="h-2.5 w-2.5 opacity-40" />
                        )
                      ) : null}
                    </button>
                    <span
                      onPointerDown={(e) => {
                        e.preventDefault();
                        const th = e.currentTarget.parentElement;
                        startResizeCol(col.id, e.clientX, th?.getBoundingClientRect().width || 110);
                      }}
                      className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize hover:bg-[var(--border-strong)]"
                    />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-divider)]">
            {sortedRows.length === 0 ? (
              <tr>
                <td colSpan={visibleColumns.length} className="px-4 py-10 text-center text-[12px] text-[var(--ink-muted)]">
                  No records available.
                </td>
              </tr>
            ) : (
              sortedRows.map((row, rIdx) => {
                const isRowMarked = selectedRowIds?.has(row.id);
                return (
                  <tr
                    key={row.id}
                    onClick={(e) => onRowClick?.(row, rIdx, e)}
                    className={`transition-colors hover:bg-[var(--bg-hover)] ${
                      isRowMarked ? 'bg-[var(--bg-selected)]' : ''
                    } ${onRowClick ? 'cursor-pointer' : ''}`}
                  >
                    {visibleColumns.map((col, cIdx) => {
                      const inSel = isCellInSelection(rIdx, cIdx, selection);
                      const isActiveCell =
                        selection?.end.row === rIdx && selection?.end.col === cIdx;
                      return (
                        <td
                          key={col.id}
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            const coord = { row: rIdx, col: cIdx };
                            if (e.shiftKey && selection) {
                              setSelection({ start: selection.start, end: coord });
                            } else {
                              setSelection({ start: coord, end: coord });
                              setIsDragging(true);
                            }
                          }}
                          onPointerEnter={() => {
                            if (isDragging && selection) {
                              setSelection({ start: selection.start, end: { row: rIdx, col: cIdx } });
                            }
                          }}
                          className={`select-none whitespace-nowrap ${rowPad} ${
                            col.align === 'right' || col.numeric ? 'text-right font-mono tabular-nums' : 'text-left'
                          } ${col.sticky ? 'sticky left-0 bg-[var(--bg-panel)]' : ''} ${
                            inSel ? 'axiom-cell-selected' : ''
                          } ${isActiveCell ? 'axiom-cell-active' : ''}`}
                        >
                          {col.render(row, rIdx)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Live Spreadsheet Status Bar */}
      {(selectionStats || statusBarExtra || sortedRows.length > 0) ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-divider)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[10.5px] tabular-nums text-[var(--ink-muted)]">
          <div className="flex flex-wrap items-center gap-3">
            <span>Rows: {sortedRows.length}</span>
            {selectionStats && selectionStats.count > 0 ? (
              <>
                <span>Selected: {selectionStats.count}</span>
                {selectionStats.numericCount > 0 ? (
                  <>
                    <span>Sum: <strong className="text-[var(--ink-primary)]">{selectionStats.sum?.toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong></span>
                    <span>Avg: <strong className="text-[var(--ink-primary)]">{selectionStats.average?.toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong></span>
                    <span>Min: {selectionStats.min?.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
                    <span>Max: {selectionStats.max?.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
                    <span>Med: {selectionStats.median?.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
                    {selectionStats.mixedUnits ? (
                      <span className="text-[var(--warn-ink)]">Mixed units selected</span>
                    ) : null}
                  </>
                ) : null}
              </>
            ) : (
              <span>Drag or Shift+click cells for stats · {formatShortcut('C')} to copy</span>
            )}
          </div>
          {statusBarExtra ? <div>{statusBarExtra}</div> : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      {fullscreen ? <div className="fixed inset-0 z-40 bg-black/45" onClick={() => setFullscreen(false)} /> : null}
      {tableContent}
    </>
  );
}
