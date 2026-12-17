import { ArrowUpRight } from 'lucide-react';
import { motion } from 'motion/react';
import { formatCompactScale } from '../engine/valuation';
import type { TickerProfile, ValuationResult } from '../types/valuation';
import { NumberTicker } from './NumberTicker';
import { TermLabel } from './TermPopover';

interface ValuationSnapshotCardProps {
  ticker: TickerProfile;
  valuation: ValuationResult;
  rippleActive?: boolean;
  onOpenPriceChart?: (ticker: TickerProfile) => void;
}

export function ValuationSnapshotCard({
  ticker,
  valuation,
  rippleActive = false,
  onOpenPriceChart,
}: ValuationSnapshotCardProps) {
  const sym = ticker.currencySymbol;
  const unit = ticker.unitLabel;
  const isBank = valuation.methodology === 'residual_income';
  const isUpside = valuation.upsidePct >= 0;

  const rangeSpan = Math.max(0.01, ticker.week52High - ticker.week52Low);
  const spotPosPct = Math.min(
    100,
    Math.max(0, ((ticker.spotPrice - ticker.week52Low) / rangeSpan) * 100),
  );
  const intrinsicPosPct = Math.min(
    100,
    Math.max(
      0,
      ((valuation.bridge.intrinsicPerShare - ticker.week52Low) / rangeSpan) * 100,
    ),
  );

  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="micro-label">Intrinsic Valuation</span>
          <h2 className="mt-0.5 truncate text-[15px] font-bold text-[var(--ink-primary)]">
            {ticker.name}
          </h2>
        </div>

        <span
          className="inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 font-mono text-[13px] font-bold"
          style={{
            color: isUpside ? 'var(--pos-ink)' : 'var(--neg-ink)',
            backgroundColor: isUpside ? 'var(--pos-bg)' : 'var(--neg-bg)',
            borderColor: isUpside ? 'var(--pos-border)' : 'var(--neg-border)',
          }}
        >
          {isUpside ? '▲' : '▼'}{' '}
          <NumberTicker
            value={Math.abs(valuation.upsidePct)}
            suffix="%"
            decimals={1}
          />
        </span>
      </div>

      {/* Hero Intrinsic Value vs Current Price with Override Ripple Flash */}
      <motion.div
        animate={
          rippleActive
            ? {
                boxShadow: [
                  '0 0 0 0px var(--pos-border)',
                  '0 0 0 4px var(--pos-border)',
                  '0 0 0 0px var(--pos-border)',
                ],
              }
            : { boxShadow: '0 0 0 0px transparent' }
        }
        transition={{ duration: 0.65, ease: 'easeOut' }}
        className="axiom-subcard mt-3 flex items-baseline justify-between gap-3 rounded-2xl p-3.5"
      >
        <div className="min-w-0">
          <div className="micro-label">Fair Value / Share</div>
          <div className="mt-1 text-[26px] font-bold leading-tight tracking-tight text-[var(--ink-primary)]">
            <NumberTicker
              value={valuation.bridge.intrinsicPerShare}
              prefix={sym}
              decimals={2}
            />
          </div>
        </div>

        {onOpenPriceChart ? (
          <button
            type="button"
            onClick={() => onOpenPriceChart(ticker)}
            title={`Expand ${ticker.symbol} price history chart`}
            className="group shrink-0 cursor-pointer rounded-xl border border-transparent px-2.5 py-1.5 text-right transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
          >
            <div className="micro-label flex items-center justify-end gap-1">
              <span>Current Spot</span>
              <ArrowUpRight
                className="h-3 w-3 text-[var(--ink-muted)] opacity-55 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--ink-primary)] group-hover:opacity-100"
                aria-hidden="true"
              />
            </div>
            <div className="mt-0.5 font-mono text-base font-semibold text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)]">
              {sym}
              {ticker.spotPrice.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
          </button>
        ) : (
          <div className="shrink-0 text-right">
            <div className="micro-label">Current Spot</div>
            <div className="mt-1 font-mono text-base font-semibold text-[var(--ink-secondary)]">
              {sym}
              {ticker.spotPrice.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
          </div>
        )}
      </motion.div>

      {/* Secondary KPI Pills */}
      <div className="mt-2.5 grid grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)_minmax(0,1.18fr)] gap-2">
        <div className="axiom-subcard rounded-2xl px-2.5 py-2">
          <div className="micro-label">
            {isBank ? 'Cost of Eq' : <TermLabel term="WACC">WACC</TermLabel>}
          </div>
          <div className="mt-1 font-mono text-[13px] font-bold text-[var(--ink-primary)]">
            <NumberTicker
              value={valuation.effectiveDiscountRate}
              suffix="%"
              decimals={2}
            />
          </div>
        </div>

        <div className="axiom-subcard rounded-2xl px-2.5 py-2">
          <div className="micro-label">
            {isBank ? (
              'Implied P/B'
            ) : (
              <TermLabel term="Exit EV/EBITDA">Exit EV/EBITDA</TermLabel>
            )}
          </div>
          <div className="mt-1 font-mono text-[13px] font-bold text-[var(--ink-primary)]">
            {isBank
              ? `${valuation.impliedPb.toFixed(2)}x`
              : `${valuation.impliedExitEvEbitda.toFixed(1)}x`}
          </div>
        </div>

        <div className="axiom-subcard rounded-2xl px-2.5 py-2">
          <div className="micro-label">
            {isBank ? (
              <TermLabel term="Equity Value">Equity Val</TermLabel>
            ) : (
              <TermLabel term="Enterprise Value">Enterprise Val</TermLabel>
            )}
          </div>
          <div className="mt-1 whitespace-nowrap font-mono text-[12.5px] font-bold text-[var(--ink-primary)]">
            {formatCompactScale(
              isBank
                ? valuation.bridge.equityValue
                : valuation.bridge.enterpriseValue,
              sym,
              unit,
            )}
          </div>
        </div>
      </div>

      {/* Minimal Matte-Obsidian 52-Week Price Range Bar */}
      <div className="axiom-subcard mt-3 rounded-2xl px-3 py-2.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="micro-label">52-Week Range vs Fair Value</span>
          <span className="font-mono text-[11px] text-[var(--ink-muted)]">
            ● Spot · ◆ Fair
          </span>
        </div>

        <div className="relative h-2 w-full rounded-full bg-[var(--bg-surface-2)]">
          <div
            className="absolute top-0 h-full rounded-full bg-[var(--accent-solid-bg)] opacity-75 transition-all duration-200"
            style={{
              left: `${Math.min(spotPosPct, intrinsicPosPct)}%`,
              width: `${Math.max(4, Math.abs(intrinsicPosPct - spotPosPct))}%`,
            }}
          />
          <div
            title={`Spot: ${sym}${ticker.spotPrice.toFixed(2)}`}
            className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-panel)] bg-[var(--ink-muted)]"
            style={{ left: `${spotPosPct}%` }}
          />
          <div
            title={`Intrinsic: ${sym}${valuation.bridge.intrinsicPerShare.toFixed(2)}`}
            className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[3px] border-2 border-[var(--bg-panel)] bg-[var(--accent-solid-bg)]"
            style={{ left: `${intrinsicPosPct}%` }}
          />
        </div>

        <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-[var(--ink-muted)]">
          <span>
            L {sym}
            {ticker.week52Low.toLocaleString('en-US', { maximumFractionDigits: 0 })}
          </span>
          <span>
            H {sym}
            {ticker.week52High.toLocaleString('en-US', { maximumFractionDigits: 0 })}
          </span>
        </div>
      </div>
    </section>
  );
}
