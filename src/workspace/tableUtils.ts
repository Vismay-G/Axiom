export interface CellCoord {
  row: number;
  col: number;
}

export interface SelectionRange {
  start: CellCoord;
  end: CellCoord;
}

export interface SelectionBounds {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
}

export function normalizeSelection(range: SelectionRange): SelectionBounds {
  return {
    minRow: Math.min(range.start.row, range.end.row),
    maxRow: Math.max(range.start.row, range.end.row),
    minCol: Math.min(range.start.col, range.end.col),
    maxCol: Math.max(range.start.col, range.end.col),
  };
}

export function isCellInSelection(
  row: number,
  col: number,
  range: SelectionRange | null,
): boolean {
  if (!range) return false;
  const b = normalizeSelection(range);
  return row >= b.minRow && row <= b.maxRow && col >= b.minCol && col <= b.maxCol;
}

export interface NumericSelectionStats {
  count: number;
  numericCount: number;
  sum: number | null;
  average: number | null;
  min: number | null;
  max: number | null;
  median: number | null;
  mixedUnits: boolean;
}

export function computeSelectionStats(
  values: Array<{ raw: unknown; unit?: string }>,
): NumericSelectionStats {
  const nums: number[] = [];
  const units = new Set<string>();
  for (const v of values) {
    if (typeof v.raw === 'number' && Number.isFinite(v.raw)) {
      nums.push(v.raw);
      if (v.unit) units.add(v.unit);
    }
  }
  if (nums.length === 0) {
    return {
      count: values.length,
      numericCount: 0,
      sum: null,
      average: null,
      min: null,
      max: null,
      median: null,
      mixedUnits: false,
    };
  }
  const sorted = nums.slice().sort((a, b) => a - b);
  const sum = nums.reduce((acc, n) => acc + n, 0);
  const average = sum / nums.length;
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return {
    count: values.length,
    numericCount: nums.length,
    sum,
    average,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    median,
    mixedUnits: units.size > 1,
  };
}

export function formatSelectionAsTsv(
  grid: string[][],
  headers?: string[],
): string {
  const sanitize = (cell: string) =>
    cell.replace(/\t/g, ' ').replace(/\r?\n/g, ' ');
  const lines: string[] = [];
  if (headers && headers.length > 0) {
    lines.push(headers.map(sanitize).join('\t'));
  }
  for (const row of grid) {
    lines.push(row.map(sanitize).join('\t'));
  }
  return lines.join('\n');
}

export function formatSelectionAsCsv(
  grid: string[][],
  headers?: string[],
): string {
  const esc = (cell: string) => {
    const clean = String(cell ?? '');
    if (/[",\n\r]/.test(clean)) {
      return `"${clean.replace(/"/g, '""')}"`;
    }
    return clean;
  };
  const lines: string[] = [];
  if (headers && headers.length > 0) {
    lines.push(headers.map(esc).join(','));
  }
  for (const row of grid) {
    lines.push(row.map(esc).join(','));
  }
  return lines.join('\n');
}

export interface TwoDateReturnResult {
  fromDate: string;
  toDate: string;
  fromPrice: number;
  toPrice: number;
  absChange: number;
  pctReturn: number;
  days: number;
  annualizedReturnPct: number | null;
}

export function computeTwoDateReturn(
  a: { date: string; price: number },
  b: { date: string; price: number },
): TwoDateReturnResult | null {
  if (!Number.isFinite(a.price) || !Number.isFinite(b.price) || a.price <= 0 || b.price <= 0) {
    return null;
  }
  const ta = Date.parse(a.date);
  const tb = Date.parse(b.date);
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return null;
  const [start, end, startMs, endMs] =
    ta <= tb ? [a, b, ta, tb] : [b, a, tb, ta];
  const days = Math.max(0, Math.round((endMs - startMs) / 86_400_000));
  const absChange = end.price - start.price;
  const pctReturn = (absChange / start.price) * 100;
  const years = days / 365.25;
  const annualizedReturnPct =
    days >= 30 && years > 0
      ? (Math.pow(end.price / start.price, 1 / years) - 1) * 100
      : null;
  return {
    fromDate: start.date.slice(0, 10),
    toDate: end.date.slice(0, 10),
    fromPrice: start.price,
    toPrice: end.price,
    absChange,
    pctReturn,
    days,
    annualizedReturnPct,
  };
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
