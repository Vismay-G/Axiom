import { Pencil, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { buildOverrideKey } from '../engine/dcf';
import type {
  ForecastRow,
  GlossaryTermKey,
  OverrideField,
  ScheduleOverrides,
  TickerProfile,
  ValuationMethodology,
} from '../types/valuation';
import { LearnSubtitle, TermLabel } from './TermPopover';

interface ScheduleTableCardProps {
  ticker: TickerProfile;
  rows: ForecastRow[];
  methodology: ValuationMethodology;
  overrides: ScheduleOverrides;
  rippleYearIndex?: number | null;
  onSetOverride: (yearIndex: number, field: OverrideField, value: number) => void;
  onResetOverrides: () => void;
}

interface LineSpec {
  label: string;
  term?: GlossaryTermKey;
  field?: OverrideField;
  getter: (row: ForecastRow) => number;
  isFactor?: boolean;
  isEmphasis?: boolean;
}

export function ScheduleTableCard({
  ticker,
  rows,
  methodology,
  overrides,
  rippleYearIndex = null,
  onSetOverride,
  onResetOverrides,
}: ScheduleTableCardProps) {
  const [editingCell, setEditingCell] = useState<{
    yearIndex: number;
    field: OverrideField;
    draft: string;
  } | null>(null);

  const isBank = methodology === 'residual_income';
  const overrideCount = Object.keys(overrides).length;
  const estSet = new Set(ticker.estimatedFields || []);

  const lines: LineSpec[] = isBank
    ? [
        { label: 'Beg. Book Value', field: 'bookValue', getter: (r) => r.beginningBookValue },
        { label: 'Net Income', field: 'netIncome', getter: (r) => r.netIncome },
        { label: 'Equity Charge (Ke)', getter: (r) => r.equityCharge },
        { label: 'Excess Return', term: 'Residual Income', getter: (r) => r.excessReturn, isEmphasis: true },
        { label: 'PV Factor (PVF @ Ke)', term: 'Discount Factor', getter: (r) => r.discountFactor, isFactor: true },
        { label: 'Present Value (PV)', getter: (r) => r.pvExcessReturn, isEmphasis: true },
        { label: 'End. Book Value', getter: (r) => r.endingBookValue },
      ]
    : [
        { label: 'Revenue', field: 'revenue', getter: (r) => r.revenue },
        { label: 'EBIT', field: 'ebit', getter: (r) => r.ebit },
        { label: 'EBIT (1 - t) [NOPAT]', term: 'NOPAT', getter: (r) => r.nopat },
        { label: 'Add: Depreciation & Amort.', term: 'D&A', field: 'da', getter: (r) => r.da },
        { label: 'Less: Capital Exp. (CapEx)', term: 'CapEx', field: 'capex', getter: (r) => r.capex },
        { label: 'Less: Change in Working Cap.', term: 'ΔNWC', field: 'nwcChange', getter: (r) => r.nwcChange },
        { label: 'Free Cash Flow (FCFF)', term: 'FCFF', getter: (r) => r.fcff, isEmphasis: true },
        { label: 'PV Factor (PVF @ WACC)', term: 'Discount Factor', getter: (r) => r.discountFactor, isFactor: true },
        { label: 'Present Value (PV)', getter: (r) => r.pvFcff, isEmphasis: true },
      ];

  const commitEdit = () => {
    if (!editingCell) return;
    const parsed = parseFloat(editingCell.draft.replace(/,/g, ''));
    if (Number.isFinite(parsed)) {
      onSetOverride(editingCell.yearIndex, editingCell.field, parsed);
    }
    setEditingCell(null);
  };

  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="micro-label">
            {isBank ? 'Excess Return Schedule' : 'Inline-Editable FCFF Schedule'}
          </span>
          <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
            {rows.length}-Year Forecast ({ticker.currencySymbol} {ticker.unitLabel})
          </h2>
          <LearnSubtitle text="Year-by-year operating cash flow projection; click any input cell to type your own estimate." />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--ink-muted)]">
            <Pencil className="h-3 w-3" />
            Click any cell to edit
          </span>
          <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--ink-secondary)]">
            Overrides ({overrideCount})
          </span>
          {overrideCount > 0 ? (
            <button
              type="button"
              onClick={onResetOverrides}
              className="inline-flex h-6 items-center gap-1 rounded-full bg-[var(--accent-solid-bg)] px-2.5 font-mono text-[11px] font-bold text-[var(--accent-solid-ink)] transition-transform hover:scale-[1.03]"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>Reset</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Strict internal horizontal scrolling container */}
      <div className="w-full max-w-full overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <table className="w-max min-w-full border-collapse text-right font-mono text-[13px]">
          <thead>
            <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[11px] text-[var(--ink-muted)]">
              <th className="sticky left-0 z-10 min-w-[186px] bg-[var(--bg-panel)] px-3 py-2 text-left font-medium">
                LINE ITEM
              </th>
              {rows.map((r) => (
                <th
                  key={r.label}
                  className="min-w-[88px] px-2.5 py-2 font-semibold text-[var(--ink-secondary)]"
                >
                  {r.label}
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
                  className={`border-b border-[var(--border-hairline)] last:border-b-0 ${
                    line.isEmphasis ? 'bg-[var(--bg-surface-2)]' : ''
                  }`}
                >
                  <td
                    className={`sticky left-0 z-10 px-3 py-2 text-left font-sans text-xs ${
                      line.isEmphasis
                        ? 'bg-[var(--bg-surface-2)] font-bold text-[var(--ink-primary)]'
                        : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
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
                          className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--ink-muted)]"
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
                    const isEditing =
                      editingCell &&
                      field &&
                      editingCell.yearIndex === row.yearIndex &&
                      editingCell.field === field;

                    const isRippleTarget =
                      rippleYearIndex === row.yearIndex && line.isEmphasis;

                    return (
                      <td
                        key={`${line.label}-${row.yearIndex}`}
                        onClick={() => {
                          if (!field || isEditing) return;
                          setEditingCell({
                            yearIndex: row.yearIndex,
                            field,
                            draft: Math.round(val).toString(),
                          });
                        }}
                        title={
                          field
                            ? 'Click to override value inline'
                            : 'Calculated line item'
                        }
                        style={
                          isRippleTarget
                            ? {
                                backgroundColor: 'var(--pos-bg)',
                                color: 'var(--pos-ink)',
                              }
                            : undefined
                        }
                        className={`px-2.5 py-2 transition-colors duration-300 ${
                          field
                            ? 'cursor-pointer hover:bg-[var(--bg-hover)] hover:outline hover:outline-1 hover:-outline-offset-2 hover:outline-[var(--border-strong)]'
                            : ''
                        } ${
                          isOverridden
                            ? 'border border-dashed border-[var(--ink-primary)] font-bold text-[var(--ink-primary)]'
                            : line.isEmphasis
                              ? 'font-bold text-[var(--ink-primary)]'
                              : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        {isEditing ? (
                          <input
                            autoFocus
                            value={editingCell.draft}
                            onChange={(e) =>
                              setEditingCell({
                                ...editingCell,
                                draft: e.target.value,
                              })
                            }
                            onBlur={commitEdit}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitEdit();
                              if (e.key === 'Escape') setEditingCell(null);
                            }}
                            className="w-18 rounded-md border border-[var(--ink-primary)] bg-[var(--bg-panel)] px-1.5 py-0.5 text-right font-mono text-[13px] text-[var(--ink-primary)] focus:outline-none"
                          />
                        ) : line.isFactor ? (
                          val.toFixed(3)
                        ) : (
                          Math.round(val).toLocaleString('en-US')
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
