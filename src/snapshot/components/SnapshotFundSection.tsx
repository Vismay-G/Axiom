import type { FundSnapshotModel } from '../types/snapshot';
import { formatFundCurrency } from '../utils/formatters';

interface SnapshotFundPrimaryProps {
  model: FundSnapshotModel;
}

export function SnapshotFundPrimary({ model }: SnapshotFundPrimaryProps) {
  return (
    <section className="space-y-4 border-t border-[var(--border-divider)] pt-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
          Historical returns &amp; growth illustration
        </h2>
        <span className="font-mono text-xs text-[var(--ink-muted)]">
          NAV up to {model.navDate}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Annualized Returns */}
        <div className="grid grid-cols-3 gap-4 border-y border-[var(--border-hairline)] py-3">
          {model.performance.map((p) => {
            const isPos = (p.cagrPct ?? 0) >= 0;
            return (
              <div key={p.period}>
                <div className="text-xs text-[var(--ink-muted)]">{p.period} CAGR</div>
                <div
                  className="mt-1 font-mono text-lg font-semibold tabular-nums"
                  style={{
                    color:
                      p.cagrPct === null
                        ? 'var(--ink-muted)'
                        : isPos
                          ? 'var(--pos-ink)'
                          : 'var(--neg-ink)',
                  }}
                >
                  {p.formatted}
                </div>
              </div>
            );
          })}
        </div>

        {/* Historical Growth Example */}
        {model.growthIllustration.available ? (
          <div className="space-y-1.5 border-y border-[var(--border-hairline)] py-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-[var(--ink-muted)]">
                {model.growthIllustration.baseAmountFormatted} invested{' '}
                {model.growthIllustration.periodLabel}
              </span>
              {model.growthIllustration.returnPct !== null ? (
                <span
                  className="font-mono text-xs font-semibold tabular-nums"
                  style={{
                    color:
                      model.growthIllustration.returnPct >= 0
                        ? 'var(--pos-ink)'
                        : 'var(--neg-ink)',
                  }}
                >
                  {model.growthIllustration.returnPct >= 0 ? '+' : '−'}
                  {Math.abs(model.growthIllustration.returnPct).toFixed(1)}% total
                </span>
              ) : null}
            </div>
            <div className="font-mono text-lg font-semibold text-[var(--ink-primary)] tabular-nums">
              {model.growthIllustration.endingValueFormatted}
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              {model.growthIllustration.explanation}
            </p>
          </div>
        ) : (
          <p className="text-xs text-[var(--ink-muted)]">
            {model.growthIllustration.explanation}
          </p>
        )}
      </div>
    </section>
  );
}

interface SnapshotFundSecondaryProps {
  model: FundSnapshotModel;
  onOpenTerminal?: () => void;
}

export function SnapshotFundSecondary({ model }: SnapshotFundSecondaryProps) {
  const sip = model.rawSip;
  const proj = model.rawProjection;
  const sym = model.currencySymbol;

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
          SIP compounding projection
        </h2>
        <span className="font-mono text-xs text-[var(--ink-muted)]">
          {sip.horizonYears}Y @ {sip.expectedCagrPct.toFixed(1)}%
        </span>
      </div>

      <div className="flex items-baseline justify-between gap-4 border-y border-[var(--border-hairline)] py-3">
        <div>
          <div className="text-xs text-[var(--ink-muted)]">Projected corpus</div>
          <div className="mt-0.5 font-mono text-2xl font-semibold text-[var(--ink-primary)] tabular-nums">
            {formatFundCurrency(proj.finalCorpus, model.currency, sym)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs text-[var(--ink-muted)]">Wealth multiple</div>
          <div
            className="mt-0.5 font-mono text-lg font-semibold tabular-nums"
            style={{ color: 'var(--pos-ink)' }}
          >
            {proj.wealthMultiple.toFixed(2)}×
          </div>
        </div>
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="flex justify-between">
          <span className="text-[var(--ink-muted)]">Monthly SIP ({sip.annualStepUpPct}% step-up)</span>
          <span className="font-mono font-medium text-[var(--ink-primary)] tabular-nums">
            {formatFundCurrency(sip.monthlySip, model.currency, sym)}/mo
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--ink-muted)]">Total principal invested</span>
          <span className="font-mono font-medium text-[var(--ink-primary)] tabular-nums">
            {formatFundCurrency(proj.totalInvested, model.currency, sym)}
          </span>
        </div>
      </div>
    </section>
  );
}
