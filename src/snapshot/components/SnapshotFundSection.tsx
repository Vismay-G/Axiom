import { ArrowUpRight, Info } from 'lucide-react';
import type { FundSnapshotModel } from '../types/snapshot';
import { formatFundCurrency } from '../utils/formatters';
import { DataKindBadge, SnapshotExplanation } from './SnapshotExplanation';

interface SnapshotFundPrimaryProps {
  model: FundSnapshotModel;
}

export function SnapshotFundPrimary({ model }: SnapshotFundPrimaryProps) {
  return (
    <div className="space-y-4">
      {/* Historical Performance (1Y / 3Y / 5Y) */}
      <section className="axiom-card rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="micro-label">Historical Returns</span>
            <h2 className="mt-0.5 text-base font-bold text-[var(--ink-primary)]">
              How has it performed?
            </h2>
          </div>
          <span className="font-mono text-[10px] text-[var(--ink-muted)]">
            Annualized (CAGR)
          </span>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2.5">
          {model.performance.map((p) => {
            const isPos = (p.cagrPct ?? 0) >= 0;
            return (
              <div
                key={p.period}
                className="axiom-subcard rounded-2xl p-3 text-center sm:text-left"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="micro-label">{p.period}</span>
                  <span className="hidden sm:inline-flex">
                    <DataKindBadge kind={p.dataKind} />
                  </span>
                </div>
                <div
                  className="mt-1.5 font-mono text-base font-bold tabular-nums sm:text-lg"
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

        <p className="mt-3 text-[11px] text-[var(--ink-muted)]">
          Past returns show historical NAV growth up to {model.navDate} and do not guarantee future performance.
        </p>
      </section>

      {/* Historical Growth Illustration */}
      <section className="axiom-card rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="micro-label">Growth Example</span>
            <h2 className="mt-0.5 text-base font-bold text-[var(--ink-primary)]">
              Historical investment illustration
            </h2>
          </div>
          <DataKindBadge kind={model.growthIllustration.dataKind} />
        </div>

        {model.growthIllustration.available ? (
          <div className="mt-3 space-y-2.5">
            <div className="axiom-subcard flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
              <div>
                <span className="micro-label">
                  {model.growthIllustration.baseAmountFormatted} invested {model.growthIllustration.periodLabel}
                </span>
                <div className="mt-1 font-mono text-xl font-bold text-[var(--ink-primary)] tabular-nums">
                  {model.growthIllustration.endingValueFormatted}
                </div>
              </div>
              {model.growthIllustration.returnPct !== null ? (
                <span
                  className="rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums"
                  style={
                    model.growthIllustration.returnPct >= 0
                      ? {
                          color: 'var(--pos-ink)',
                          backgroundColor: 'var(--pos-bg)',
                          borderColor: 'var(--pos-border)',
                        }
                      : {
                          color: 'var(--neg-ink)',
                          backgroundColor: 'var(--neg-bg)',
                          borderColor: 'var(--neg-border)',
                        }
                  }
                >
                  {model.growthIllustration.returnPct >= 0 ? '+' : ''}
                  {model.growthIllustration.returnPct.toFixed(1)}% total
                </span>
              ) : null}
            </div>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              {model.growthIllustration.explanation}
            </p>
          </div>
        ) : (
          <p className="mt-3 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 text-xs text-[var(--ink-muted)]">
            {model.growthIllustration.explanation}
          </p>
        )}
      </section>

      {/* Plain-English Fund Terms */}
      <section className="axiom-card rounded-3xl p-5">
        <h2 className="text-base font-bold text-[var(--ink-primary)]">
          Key fund terms in plain English
        </h2>
        <div className="mt-3 space-y-2">
          {model.termsExplained.map((item) => (
            <SnapshotExplanation key={item.term} title={item.term}>
              <p>{item.explanation}</p>
            </SnapshotExplanation>
          ))}
        </div>
      </section>
    </div>
  );
}

interface SnapshotFundSecondaryProps {
  model: FundSnapshotModel;
  onOpenTerminal: () => void;
}

export function SnapshotFundSecondary({
  model,
  onOpenTerminal,
}: SnapshotFundSecondaryProps) {
  const sym = model.currencySymbol;
  const cur = model.currency;
  const sip = model.rawSip;
  const proj = model.rawProjection;

  return (
    <div className="space-y-4">
      {/* Hypothetical SIP Projection */}
      <section className="axiom-card rounded-3xl p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="micro-label">Hypothetical Future Illustration</span>
            <h2 className="mt-0.5 text-lg font-bold text-[var(--ink-primary)]">
              SIP compounding preview
            </h2>
          </div>
          <DataKindBadge kind="ESTIMATED" />
        </div>

        <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
          Illustrates investing{' '}
          <strong className="text-[var(--ink-primary)]">
            {formatFundCurrency(sip.monthlySip, cur, sym)}/month
          </strong>{' '}
          {sip.initialLumpSum > 0
            ? `plus ${formatFundCurrency(sip.initialLumpSum, cur, sym)} upfront `
            : ''}
          over{' '}
          <strong className="text-[var(--ink-primary)]">{sip.horizonYears} years</strong>{' '}
          at an assumed{' '}
          <strong className="text-[var(--ink-primary)]">
            {sip.expectedCagrPct.toFixed(1)}%
          </strong>{' '}
          annual return ({sip.annualStepUpPct.toFixed(0)}% yearly step-up).
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="axiom-subcard rounded-2xl p-3">
            <span className="micro-label">Total Invested</span>
            <div className="mt-1 font-mono text-base font-bold text-[var(--ink-primary)] tabular-nums">
              {formatFundCurrency(proj.totalInvested, cur, sym)}
            </div>
          </div>
          <div className="axiom-subcard rounded-2xl p-3">
            <span className="micro-label">Hypothetical Value</span>
            <div className="mt-1 font-mono text-base font-bold text-[var(--ink-primary)] tabular-nums">
              {formatFundCurrency(proj.finalCorpus, cur, sym)}
            </div>
          </div>
        </div>

        <p className="mt-3 text-[11px] font-medium text-[var(--ink-secondary)]">
          Projected values are hypothetical illustrations based on your return assumption—not a guaranteed investment outcome, and historical returns may not continue.
        </p>

        <button
          type="button"
          onClick={onOpenTerminal}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent-solid-bg)] px-4 py-2.5 text-xs font-bold text-[var(--accent-solid-ink)] transition-opacity hover:opacity-90"
        >
          <span>Customize SIP sliders in Terminal</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </section>

      {/* Honest Data Requirements Notice */}
      <section className="axiom-card rounded-3xl p-5">
        <div className="flex items-start gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-secondary)]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-bold text-[var(--ink-primary)]">
              Information not provided by current feed
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              AXIOM does not fabricate missing fund details. The following require an expanded fund data provider:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[var(--ink-secondary)]">
              {model.futureDataRequirements.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
