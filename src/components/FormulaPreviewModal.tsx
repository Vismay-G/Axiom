import { FileSpreadsheet, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  DcfAssumptions,
  TickerProfile,
  ValuationResult,
  WaccInputs,
} from '../types/valuation';

interface FormulaPreviewModalProps {
  open: boolean;
  onClose: () => void;
  ticker: TickerProfile;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  valuation: ValuationResult;
}

export function FormulaPreviewModal({
  open,
  onClose,
  ticker,
  assumptions,
  waccInputs,
  valuation,
}: FormulaPreviewModalProps) {
  const isBank = valuation.methodology === 'residual_income';

  const sheets = [
    {
      name: 'Assumptions',
      rows: [
        ['B4', 'Active Ticker', ticker.symbol],
        ['B5', 'Risk-Free Rate (Rf)', `${waccInputs.riskFreeRate.toFixed(2)}%`],
        ['B6', 'Beta (β)', `${waccInputs.beta.toFixed(2)}`],
        ['B7', 'Equity Risk Premium', `${waccInputs.equityRiskPremium.toFixed(2)}%`],
        ['B8', 'Cost of Equity (Ke)', `=B5+B6*B7 (${valuation.costOfEquity.toFixed(2)}%)`],
        ['B9', 'Effective WACC', `=(1-B11)*B8+B11*B10*(1-B12) (${valuation.wacc.toFixed(2)}%)`],
        ['B13', 'Terminal Growth (g)', `${assumptions.terminalGrowth.toFixed(2)}%`],
      ],
    },
    {
      name: 'DCF_Model',
      rows: isBank
        ? [
            ['C5', 'Beg. Book Value (Y1)', `=Assumptions!B14 (${Math.round(valuation.rows[0]?.beginningBookValue ?? 0)})`],
            ['C6', 'Net Income (Y1)', `=C5*Assumptions!B15`],
            ['C7', 'Equity Charge', `=C5*Assumptions!B8`],
            ['C8', 'Excess Return', `=C6-C7`],
            ['C10', 'PV of Excess Returns', `=SUM(C9:L9)`],
            ['C12', 'Intrinsic Equity Value', `=C5+C10+C11`],
          ]
        : [
            ['C5', 'Revenue (Y1)', `=Assumptions!B14*(1+Assumptions!B15)`],
            ['C6', 'EBIT (Y1)', `=C5*Assumptions!B16`],
            ['C7', 'NOPAT (Y1)', `=C6*(1-Assumptions!B12)`],
            ['C11', 'Unlevered FCFF (Y1)', `=C7+C8-C9-C10`],
            ['C13', 'PV of Explicit FCFF', `=NPV(Assumptions!B9,C11:L11)`],
            ['C14', 'PV of Terminal Value', `=(L11*(1+Assumptions!B13)/(Assumptions!B9-Assumptions!B13))/((1+Assumptions!B9)^10)`],
            ['C15', 'Enterprise Value', `=SUM(C13:C14)`],
            ['C19', 'Intrinsic Value / Share', `=(C15+C16-C17-C18)/Assumptions!B20`],
          ],
    },
    {
      name: 'Sensitivity_Matrix',
      rows: [
        ['C4:G4', 'WACC Axis (±1.0%)', valuation.sensitivity.waccAxis.map((w) => `${w.toFixed(1)}%`).join(' | ')],
        ['B5:B9', 'Terminal g Axis (±1.0%)', valuation.sensitivity.tgAxis.map((g) => `${g.toFixed(1)}%`).join(' | ')],
        ['E7', 'Center Formula Ref', `=(DCF_Model!$C$13 + (DCF_Model!$L$11*(1+$B7)/(E$4-$B7))/((1+E$4)^10) + DCF_Model!$C$16 - DCF_Model!$C$17) / Assumptions!$B$20`],
      ],
    },
    {
      name: 'Reverse DCF',
      rows: [
        ['B3', 'Target Share Price', `${ticker.currencySymbol}${ticker.spotPrice.toFixed(2)}`],
        ['B6', isBank ? 'Solved Implied ROE' : 'Solved Implied Growth', 'Bounded numerical root (editable/solved)'],
        ['B12', 'Reconstructed Share Price', '=MAX(0,B30/Assumptions!$B$6)'],
        ['B13', 'Pricing Residual', '=B12-B3'],
      ],
    },
    {
      name: 'Scenarios',
      rows: [
        ['B15:D15', 'Bear / Base / Bull FV', '=MAX(0,B14/Assumptions!$B$6)'],
        ['B18', 'Probability Sum Check', '=SUM(B11:D11) (must equal 100%)'],
        ['B19', 'Prob.-Weighted Fair Value', '=IF(ABS(B18-1)<0.001,B15*B11+C15*C11+D15*D11,"Invalid")'],
      ],
    },
    {
      name: 'Sensitivity',
      rows: [
        ['C4:...', 'Dynamic N×N Matrix', 'Supports 3×3, 5×5, and 7×7 with Conditional Formatting'],
      ],
    },
    {
      name: 'Tornado Analysis',
      rows: [
        ['B3', 'Base Fair Value Anchor', '=DCF_Model!$B$24'],
        ['I6:J12', 'Downside / Upside Impact', '=G6-$B$3 / =H6-$B$3'],
        ['K6:K12', 'Ranked Valuation Swing', '=ABS(H6-G6)'],
      ],
    },
  ];

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]">
                  <FileSpreadsheet className="h-4 w-4" />
                </span>
                <div>
                  <span className="micro-label">Offline Formula Preview</span>
                  <h2 className="text-base font-bold text-[var(--ink-primary)]">
                    {ticker.symbol}_AXIOM_DCF.xlsx Specification
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
              The <code className="font-mono text-[var(--ink-primary)]">/api/export-xlsx</code> serverless endpoint is unavailable in standalone Vite mode (use <code className="font-mono text-[var(--ink-primary)]">vercel dev</code> locally or open the deployed Vercel app). Below is the exact live-formula workbook generated by AXIOM.
            </div>

            <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
              {sheets.map((sheet) => (
                <div
                  key={sheet.name}
                  className="axiom-subcard rounded-2xl p-3"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[var(--ink-primary)]">
                      Sheet: {sheet.name}
                    </span>
                    <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[9px] text-[var(--ink-muted)]">
                      LIVE FORMULAS
                    </span>
                  </div>
                  <div className="space-y-1 font-mono text-[11px]">
                    {sheet.rows.map(([cell, desc, formula]) => (
                      <div
                        key={`${sheet.name}-${cell}`}
                        className="grid grid-cols-12 items-center gap-2 rounded-xl bg-[var(--bg-panel)] px-2.5 py-1.5"
                      >
                        <span className="col-span-2 text-[var(--ink-muted)]">{cell}</span>
                        <span className="col-span-4 font-sans text-[var(--ink-secondary)]">
                          {desc}
                        </span>
                        <span className="col-span-6 truncate text-right text-[var(--ink-primary)]">
                          {formula}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
