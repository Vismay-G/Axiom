import type {
  SensitivityMatrix,
  TickerProfile,
  ValuationMethodology,
} from '../types/valuation';
import { LearnSubtitle, TermLabel } from './TermPopover';

interface SensitivityMatrixCardProps {
  ticker: TickerProfile;
  matrix: SensitivityMatrix;
  methodology: ValuationMethodology;
  onSnapCoordinates: (wacc: number, terminalGrowth: number) => void;
}

function getSemanticTileStyle(
  upsidePct: number,
  isCurrent: boolean,
  isInvalid: boolean,
): { backgroundColor: string; color: string; borderColor: string } {
  if (isInvalid) {
    return {
      backgroundColor: 'var(--bg-surface)',
      color: 'var(--ink-muted)',
      borderColor: 'var(--border-hairline)',
    };
  }

  if (isCurrent) {
    return {
      backgroundColor: 'var(--accent-solid-bg)',
      color: 'var(--accent-solid-ink)',
      borderColor: 'var(--accent-solid-bg)',
    };
  }

  if (upsidePct >= 12) {
    return {
      backgroundColor: 'rgba(34, 197, 94, 0.22)',
      color: 'var(--ink-primary)',
      borderColor: 'rgba(34, 197, 94, 0.42)',
    };
  }
  if (upsidePct >= 2) {
    return {
      backgroundColor: 'rgba(34, 197, 94, 0.11)',
      color: 'var(--ink-primary)',
      borderColor: 'rgba(34, 197, 94, 0.24)',
    };
  }
  if (upsidePct <= -12) {
    return {
      backgroundColor: 'rgba(239, 68, 68, 0.22)',
      color: 'var(--ink-primary)',
      borderColor: 'rgba(239, 68, 68, 0.42)',
    };
  }
  if (upsidePct <= -2) {
    return {
      backgroundColor: 'rgba(239, 68, 68, 0.11)',
      color: 'var(--ink-primary)',
      borderColor: 'rgba(239, 68, 68, 0.24)',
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
  matrix,
  methodology,
  onSnapCoordinates,
}: SensitivityMatrixCardProps) {
  const sym = ticker.currencySymbol;
  const isBank = methodology === 'residual_income';

  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="micro-label">5×5 Sensitivity Matrix</span>
          <h2 className="mt-0.5 text-sm font-bold text-[var(--ink-primary)]">
            {isBank ? (
              'Cost of Equity (Ke) vs Terminal g'
            ) : (
              <>
                <TermLabel term="WACC">WACC</TermLabel> vs{' '}
                <TermLabel term="Terminal Value">Terminal Growth Rate (g)</TermLabel>
              </>
            )}
          </h2>
          <LearnSubtitle text="Shows how fair value changes if risk (WACC) or long-term growth shifts—click any tile to test." />
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] text-[var(--ink-muted)]">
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
          <span>· Click tile to snap</span>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <div className="w-full min-w-[420px]">
          {/* Column Headers (WACC / Ke) */}
          <div className="mb-2 grid grid-cols-6 gap-2 text-center font-mono text-[11px] text-[var(--ink-muted)]">
            <div className="flex items-center justify-center text-[10px] uppercase">
              g \ {isBank ? 'Ke' : 'WACC'}
            </div>
            {matrix.waccAxis.map((w, idx) => (
              <div
                key={`w-${idx}`}
                className={`py-1 ${
                  idx === 2
                    ? 'font-bold text-[var(--ink-primary)]'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                {w.toFixed(1)}%
              </div>
            ))}
          </div>

          {/* Rows */}
          <div className="space-y-2">
            {matrix.cells.map((row, rIdx) => (
              <div key={`r-${rIdx}`} className="grid grid-cols-6 gap-2">
                {/* Row Header (Terminal g) */}
                <div
                  className={`flex items-center justify-center font-mono text-[11px] ${
                    rIdx === 2
                      ? 'font-bold text-[var(--ink-primary)]'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {matrix.tgAxis[rIdx].toFixed(1)}%
                </div>

                {/* 5 Tiles */}
                {row.map((cell, cIdx) => {
                  const style = getSemanticTileStyle(
                    cell.upsidePct,
                    cell.isCurrent,
                    cell.isInvalid,
                  );

                  return (
                    <button
                      key={`c-${rIdx}-${cIdx}`}
                      type="button"
                      disabled={cell.isInvalid}
                      onClick={() =>
                        onSnapCoordinates(cell.wacc, cell.terminalGrowth)
                      }
                      title={
                        cell.isInvalid
                          ? 'g >= WACC (Non-convergent)'
                          : `${isBank ? 'Ke' : 'WACC'} ${cell.wacc.toFixed(2)}% · g ${cell.terminalGrowth.toFixed(2)}% → ${sym}${cell.intrinsicPerShare.toFixed(2)} (${cell.upsidePct >= 0 ? '+' : ''}${cell.upsidePct.toFixed(1)}%)`
                      }
                      style={style}
                      className={`flex h-11 flex-col items-center justify-center rounded-2xl border px-2 font-mono transition-transform hover:scale-[1.03] disabled:cursor-not-allowed disabled:opacity-40 ${
                        cell.isCurrent ? 'font-bold shadow-sm' : 'font-medium'
                      }`}
                    >
                      {cell.isInvalid ? (
                        <span className="text-[10px]">N/A</span>
                      ) : (
                        <>
                          <span className="text-[11px] leading-tight">
                            {sym}
                            {cell.intrinsicPerShare >= 1000
                              ? Math.round(cell.intrinsicPerShare).toLocaleString('en-US')
                              : cell.intrinsicPerShare.toFixed(0)}
                          </span>
                          <span
                            className="text-[9px] leading-tight opacity-85"
                            style={{
                              color: cell.isCurrent
                                ? 'var(--accent-solid-ink)'
                                : cell.upsidePct >= 0
                                  ? 'var(--pos-color)'
                                  : 'var(--neg-color)',
                            }}
                          >
                            {cell.upsidePct >= 0 ? '+' : ''}
                            {cell.upsidePct.toFixed(0)}%
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
