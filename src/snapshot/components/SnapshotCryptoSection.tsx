import { ArrowUpRight } from 'lucide-react';
import type { CryptoSnapshotModel } from '../types/snapshot';
import { DataKindBadge, SnapshotExplanation } from './SnapshotExplanation';

interface SnapshotCryptoPrimaryProps {
  model: CryptoSnapshotModel;
}

export function SnapshotCryptoPrimary({ model }: SnapshotCryptoPrimaryProps) {
  return (
    <div className="space-y-4">
      <section className="axiom-card rounded-3xl p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="micro-label">Token Metrics</span>
            <h2 className="mt-0.5 text-base font-bold text-[var(--ink-primary)]">
              Supply, size and trading activity
            </h2>
          </div>
          <span className="font-mono text-[10px] text-[var(--ink-muted)]">
            Non-equity asset
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {model.keyMetrics.map((m) => (
            <article key={m.id} className="axiom-subcard rounded-2xl p-3.5">
              <div className="flex items-start justify-between gap-2">
                <span className="micro-label">{m.label}</span>
                <DataKindBadge kind={m.dataKind} />
              </div>
              <div className="mt-1.5 font-mono text-base font-bold text-[var(--ink-primary)] tabular-nums">
                {m.value}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {m.plainExplanation}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="axiom-card rounded-3xl p-5">
        <h2 className="text-base font-bold text-[var(--ink-primary)]">
          Crypto concepts explained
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

interface SnapshotCryptoSecondaryProps {
  model: CryptoSnapshotModel;
  onOpenTerminal: () => void;
}

export function SnapshotCryptoSecondary({
  model,
  onOpenTerminal,
}: SnapshotCryptoSecondaryProps) {
  return (
    <section className="axiom-card rounded-3xl p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="micro-label">Hypothetical Scenarios</span>
          <h2 className="mt-0.5 text-lg font-bold text-[var(--ink-primary)]">
            What if network value changes?
          </h2>
        </div>
        <DataKindBadge kind="ESTIMATED" />
      </div>

      <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
        These are <strong>hypothetical market-cap scenarios</strong> showing how implied coin price responds to different total network sizes and supply dilution—not intrinsic business valuations.
      </p>

      <div className="mt-3 space-y-2.5">
        {model.scenarios.map((sc) => {
          const isPos = sc.changeFromSpotPct >= 0;
          return (
            <div key={sc.id} className="axiom-subcard rounded-2xl p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--ink-primary)]">
                  {sc.label} Scenario
                </span>
                <span className="font-mono text-sm font-bold text-[var(--ink-primary)] tabular-nums">
                  {sc.impliedPriceFormatted}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--ink-muted)]">
                <span>
                  Target MCap: {sc.targetMarketCapFormatted} · Dilution: {sc.supplyDilutionPct}%
                </span>
                <span
                  style={{
                    color: isPos ? 'var(--pos-ink)' : 'var(--neg-ink)',
                  }}
                >
                  {isPos ? '+' : ''}
                  {sc.changeFromSpotPct.toFixed(1)}% vs spot
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--ink-secondary)]">
                {sc.note}
              </p>
            </div>
          );
        })}
      </div>

      <p className="mt-3 text-[11px] font-medium text-[var(--ink-secondary)]">
        Hypothetical scenarios are mathematical illustrations only and do not predict future token prices.
      </p>

      <button
        type="button"
        onClick={onOpenTerminal}
        className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent-solid-bg)] px-4 py-2.5 text-xs font-bold text-[var(--accent-solid-ink)] transition-opacity hover:opacity-90"
      >
        <span>Adjust Scenario Sliders in Terminal</span>
        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </section>
  );
}
