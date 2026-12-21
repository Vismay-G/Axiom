import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { formatUsdCompact } from '../../engine/crypto';
import type { CryptoSnapshotModel } from '../types/snapshot';

interface SnapshotCryptoPrimaryProps {
  model: CryptoSnapshotModel;
}

export function SnapshotCryptoPrimary({ model }: SnapshotCryptoPrimaryProps) {
  const token = model.rawToken;
  const val = model.rawValuation;
  const maxVal = Math.max(token.marketCap, token.fdv, val.impliedFdv, 1);

  return (
    <section className="space-y-4 border-t border-[var(--border-divider)] pt-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
          Supply &amp; dilution breakdown
        </h2>
        <span className="font-mono text-xs text-[var(--ink-muted)]">
          FDV / MCap {val.fdvToMcap.toFixed(2)}×
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          {
            label: 'Liquid Market Cap',
            val: token.marketCap,
            text: formatUsdCompact(token.marketCap),
            fill: 'var(--ink-secondary)',
          },
          {
            label: 'Current FDV (100% Unlocked)',
            val: token.fdv,
            text: formatUsdCompact(token.fdv),
            fill: 'var(--ink-muted)',
          },
          {
            label: 'Base Scenario Target MCap',
            val: model.rawAssumptions.targetMarketCapUsd * 1e9,
            text: formatUsdCompact(model.rawAssumptions.targetMarketCapUsd * 1e9),
            fill: 'var(--chart-fcff)',
          },
        ].map((row) => {
          const widthPct = Math.min(100, Math.max(6, (row.val / maxVal) * 100));
          return (
            <div key={row.label} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="text-[var(--ink-secondary)]">{row.label}</span>
                <span className="font-mono font-semibold text-[var(--ink-primary)] tabular-nums">
                  {row.text}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--slider-track)]">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${widthPct}%`, backgroundColor: row.fill }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

interface SnapshotCryptoSecondaryProps {
  model: CryptoSnapshotModel;
  onOpenTerminal?: () => void;
}

export function SnapshotCryptoSecondary({ model }: SnapshotCryptoSecondaryProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
          Hypothetical scenarios
        </h2>
        <span className="text-[11px] text-[var(--ink-muted)]">Not price forecasts</span>
      </div>

      {/* Clean 3-row borderless scenario comparison */}
      <div className="divide-y divide-[var(--border-hairline)]/80 border-y border-[var(--border-hairline)]">
        {model.scenarios.map((sc) => {
          const isPos = sc.changeFromSpotPct >= 0;
          const open = expandedId === sc.id;
          return (
            <div key={sc.id}>
              <button
                type="button"
                onClick={() => setExpandedId((prev) => (prev === sc.id ? null : sc.id))}
                aria-expanded={open}
                className="flex min-h-[44px] w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)]/60"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-primary)]">
                  <span>{sc.label}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[var(--ink-muted)] transition-transform ${open ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </span>

                <span className="flex items-baseline gap-3 font-mono tabular-nums">
                  <span className="text-sm font-semibold text-[var(--ink-primary)]">
                    {sc.impliedPriceFormatted}
                  </span>
                  <span
                    className="w-16 text-right text-xs font-semibold"
                    style={{ color: isPos ? 'var(--pos-ink)' : 'var(--neg-ink)' }}
                  >
                    {isPos ? '+' : '−'}
                    {Math.abs(sc.changeFromSpotPct).toFixed(1)}%
                  </span>
                </span>
              </button>

              {open ? (
                <div className="pb-3 pt-0.5 text-xs text-[var(--ink-secondary)]">
                  <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                    Target MCap: {sc.targetMarketCapFormatted} · Dilution: {sc.supplyDilutionPct}%
                  </div>
                  <p className="mt-1 leading-relaxed">{sc.note}</p>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
        Hypothetical mathematical scenarios showing implied price = Target Market Cap ÷ Diluted Supply. Never guaranteed forecasts.
      </p>
    </section>
  );
}
