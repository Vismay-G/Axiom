import { motion } from 'motion/react';
import { useState } from 'react';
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
      backgroundColor: 'transparent',
      color: 'var(--accent-solid-ink)',
      borderColor: 'var(--accent-solid-bg)',
    };
  }

  if (upsidePct >= 12) {
    return {
      backgroundColor: 'rgba(16, 185, 129, 0.20)',
      color: 'var(--pos-ink)',
      borderColor: 'rgba(5, 150, 105, 0.36)',
    };
  }
  if (upsidePct >= 2) {
    return {
      backgroundColor: 'rgba(16, 185, 129, 0.10)',
      color: 'var(--pos-ink)',
      borderColor: 'rgba(5, 150, 105, 0.22)',
    };
  }
  if (upsidePct <= -12) {
    return {
      backgroundColor: 'rgba(239, 68, 68, 0.19)',
      color: 'var(--neg-ink)',
      borderColor: 'rgba(220, 38, 38, 0.36)',
    };
  }
  if (upsidePct <= -2) {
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
  matrix,
  methodology,
  onSnapCoordinates,
}: SensitivityMatrixCardProps) {
  const [hoveredCoord, setHoveredCoord] = useState<[number, number] | null>(null);
  const sym = ticker.currencySymbol;
  const isBank = methodology === 'residual_income';

  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="micro-label">5×5 Sensitivity Matrix</span>
          <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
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
          <span>· Click tile to snap</span>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <div className="w-full min-w-[440px]">
          {/* Column Headers (WACC / Ke) */}
          <div className="mb-2 grid grid-cols-6 gap-2 text-center font-mono text-xs text-[var(--ink-muted)]">
            <div className="flex items-center justify-center text-[11px] uppercase">
              g \ {isBank ? 'Ke' : 'WACC'}
            </div>
            {matrix.waccAxis.map((w, idx) => {
              const isColHovered = hoveredCoord?.[1] === idx;
              const isColActive = idx === 2;
              return (
                <div
                  key={`w-${idx}`}
                  className={`rounded-full py-1 transition-colors ${
                    isColHovered
                      ? 'bg-[var(--bg-hover)] font-bold text-[var(--ink-primary)]'
                      : isColActive
                        ? 'font-bold text-[var(--ink-primary)]'
                        : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {w.toFixed(1)}%
                </div>
              );
            })}
          </div>

          {/* Rows */}
          <div className="space-y-2">
            {matrix.cells.map((row, rIdx) => {
              const isRowHovered = hoveredCoord?.[0] === rIdx;
              const isRowActive = rIdx === 2;
              return (
                <div key={`r-${rIdx}`} className="grid grid-cols-6 gap-2">
                  {/* Row Header (Terminal g) */}
                  <div
                    className={`flex items-center justify-center rounded-full font-mono text-xs transition-colors ${
                      isRowHovered
                        ? 'bg-[var(--bg-hover)] font-bold text-[var(--ink-primary)]'
                        : isRowActive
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
                      <motion.button
                        key={`c-${rIdx}-${cIdx}`}
                        type="button"
                        disabled={cell.isInvalid}
                        whileHover={cell.isInvalid ? undefined : { scale: 1.04 }}
                        transition={{ type: 'spring', stiffness: 450, damping: 28 }}
                        onMouseEnter={() => setHoveredCoord([rIdx, cIdx])}
                        onMouseLeave={() => setHoveredCoord(null)}
                        onClick={() =>
                          onSnapCoordinates(cell.wacc, cell.terminalGrowth)
                        }
                        title={
                          cell.isInvalid
                            ? 'g >= WACC (Non-convergent)'
                            : `${isBank ? 'Ke' : 'WACC'} ${cell.wacc.toFixed(2)}% · g ${cell.terminalGrowth.toFixed(2)}% → ${sym}${cell.intrinsicPerShare.toFixed(2)} (${cell.upsidePct >= 0 ? '+' : ''}${cell.upsidePct.toFixed(1)}%)`
                        }
                        style={style}
                        className={`relative flex h-12 flex-col items-center justify-center overflow-hidden rounded-2xl border px-2 font-mono disabled:cursor-not-allowed disabled:opacity-40 ${
                          cell.isCurrent ? 'font-bold shadow-sm' : 'font-medium'
                        }`}
                      >
                        {cell.isCurrent ? (
                          <motion.span
                            layoutId="sensitivity-active-tile"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-2xl bg-[var(--accent-solid-bg)]"
                          />
                        ) : null}

                        {cell.isInvalid ? (
                          <span className="relative z-10 text-xs">N/A</span>
                        ) : (
                          <>
                            <span
                              className="relative z-10 text-[13px] leading-tight"
                              style={{
                                color: cell.isCurrent
                                  ? 'var(--accent-solid-ink)'
                                  : undefined,
                              }}
                            >
                              {sym}
                              {cell.intrinsicPerShare >= 1000
                                ? Math.round(cell.intrinsicPerShare).toLocaleString('en-US')
                                : cell.intrinsicPerShare.toFixed(0)}
                            </span>
                            <span
                              className="relative z-10 text-[10.5px] leading-tight"
                              style={{
                                color: cell.isCurrent
                                  ? 'var(--accent-solid-ink)'
                                  : cell.upsidePct >= 0
                                    ? 'var(--pos-ink)'
                                    : 'var(--neg-ink)',
                              }}
                            >
                              {cell.upsidePct >= 0 ? '+' : ''}
                              {cell.upsidePct.toFixed(0)}%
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
      </div>
    </section>
  );
}
