import type { TickerProfile, ValuationMethodology } from '../types/valuation';
import { LearnSubtitle } from './TermPopover';

interface PeerMultiplesCardProps {
  ticker: TickerProfile;
  methodology: ValuationMethodology;
}

export function PeerMultiplesCard({
  ticker,
  methodology,
}: PeerMultiplesCardProps) {
  const isBank = methodology === 'residual_income';

  return (
    <section className="axiom-card rounded-3xl p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="micro-label">Relative Comps</span>
          <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
            Peer Multiples
          </h2>
          <LearnSubtitle text="Compares this stock's price ratios against similar companies in its industry." />
        </div>
        <span className="truncate font-mono text-[11px] text-[var(--ink-muted)]">
          {ticker.sector}
        </span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <table className="w-full text-right font-mono text-[13px]">
          <thead>
            <tr className="border-b border-[var(--border-hairline)] text-[11px] text-[var(--ink-muted)]">
              <th className="px-3 py-2 text-left font-medium">TICKER</th>
              <th className="px-2 py-2 font-medium">P/E</th>
              <th className="px-2 py-2 font-medium">
                {isBank ? 'P/B' : 'EV/EBITDA'}
              </th>
              <th className="px-3 py-2 font-medium">EV/SALES</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-[var(--border-strong)] bg-[var(--bg-hover)] font-bold text-[var(--ink-primary)]">
              <td className="px-3 py-2 text-left">
                <span>{ticker.symbol}</span>
                <span className="ml-1.5 rounded-full bg-[var(--accent-solid-bg)] px-1.5 py-0.5 text-[8px] font-bold text-[var(--accent-solid-ink)]">
                  ACTIVE
                </span>
              </td>
              <td className="px-2 py-2">{ticker.peRatio.toFixed(1)}x</td>
              <td className="px-2 py-2">
                {isBank
                  ? `${ticker.pbRatio.toFixed(2)}x`
                  : `${ticker.evEbitdaRatio.toFixed(1)}x`}
              </td>
              <td className="px-3 py-2">{ticker.evSalesRatio.toFixed(1)}x</td>
            </tr>

            {ticker.peers.map((peer) => (
              <tr
                key={peer.ticker}
                className="border-b border-[var(--border-hairline)] text-[var(--ink-secondary)] last:border-b-0 hover:bg-[var(--bg-hover)]"
              >
                <td className="px-3 py-2 text-left">
                  <div className="font-semibold text-[var(--ink-primary)]">
                    {peer.ticker}
                  </div>
                  <div className="font-sans text-[11px] text-[var(--ink-muted)]">
                    {peer.name}
                  </div>
                </td>
                <td className="px-2 py-2">{peer.pe.toFixed(1)}x</td>
                <td className="px-2 py-2">
                  {isBank
                    ? `${(peer.pb ?? 2.2).toFixed(2)}x`
                    : `${peer.evEbitda.toFixed(1)}x`}
                </td>
                <td className="px-3 py-2">{peer.evSales.toFixed(1)}x</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
