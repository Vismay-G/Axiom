import { SOVEREIGN_YIELDS } from '../data/sovereignYields';

interface SovereignYieldsCardProps {
  currentRiskFreeRate: number;
  onSelectRiskFreeRate: (yield10Y: number) => void;
}

export function SovereignYieldsCard({
  currentRiskFreeRate,
  onSelectRiskFreeRate,
}: SovereignYieldsCardProps) {
  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <span className="micro-label">Sovereign Curves</span>
          <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
            Global Benchmark Yields
          </h2>
        </div>
        <span className="font-mono text-[11px] text-[var(--ink-muted)]">
          Click any 10Y yield → Rf
        </span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <table className="w-full text-left font-mono text-[13px]">
          <thead>
            <tr className="border-b border-[var(--border-hairline)] text-[11px] text-[var(--ink-muted)]">
              <th className="px-3.5 py-2.5 font-medium">SOVEREIGN MARKET</th>
              <th className="px-3 py-2.5 text-right font-medium">5Y YIELD</th>
              <th className="px-3.5 py-2.5 text-right font-medium">10Y YIELD (Rf)</th>
            </tr>
          </thead>
          <tbody>
            {SOVEREIGN_YIELDS.map((row) => {
              const isSelected =
                Math.abs(row.yield10Y - currentRiskFreeRate) < 0.015;
              return (
                <tr
                  key={row.code}
                  onClick={() => onSelectRiskFreeRate(row.yield10Y)}
                  className={`cursor-pointer border-b border-[var(--border-hairline)] last:border-b-0 transition-colors ${
                    isSelected
                      ? 'bg-[var(--bg-hover)]'
                      : 'hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <td className="px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ink-secondary)]">
                        {row.code}
                      </span>
                      <span className="font-sans text-[13px] font-medium text-[var(--ink-primary)]">
                        {row.country}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--ink-secondary)]">
                    {row.yield5Y.toFixed(2)}%
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        isSelected
                          ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                          : 'border border-[var(--border-strong)] bg-[var(--bg-panel)] text-[var(--ink-primary)]'
                      }`}
                    >
                      {row.yield10Y.toFixed(2)}%
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
