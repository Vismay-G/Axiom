import { ChevronDown, ChevronRight } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  computeLookThroughExposure,
  computeOverlapMatrix,
  formatDdMmmYyyy,
  formatInrCompact,
  formatPct2,
  getAllMfSnapshots,
  normalizeSchemeFamilyKey,
  type LookThroughPositionInput,
  type MfPortfolioSnapshot,
} from '../../mutualFunds';
import type { Holding } from '../../portfolio/report';

interface PortfolioLookThroughPanelProps {
  holdings: Holding[];
  baseCurrency: string;
  hidden: boolean;
  onOpenEquity?: (symbol: string) => void;
  onOpenFund?: (symbol: string) => void;
}

export function PortfolioLookThroughPanel({
  holdings,
  baseCurrency,
  hidden,
  onOpenEquity,
  onOpenFund,
}: PortfolioLookThroughPanelProps) {
  const [snapshots, setSnapshots] = useState<MfPortfolioSnapshot[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [groupBy, setGroupBy] = useState<'security' | 'sector' | 'country' | 'assetClass'>('security');
  const [subTab, setSubTab] = useState<'exposure' | 'overlap'>('exposure');

  useEffect(() => {
    void getAllMfSnapshots().then(setSnapshots).catch(() => undefined);
  }, []);

  const positions = useMemo<LookThroughPositionInput[]>(() => {
    const snapByCode = new Map<string, string>();
    for (const s of snapshots) {
      if (s.schemeCode) snapByCode.set(s.schemeCode, s.schemeFamilyKey);
    }
    return holdings
      .filter((h) => h.active && h.value != null && h.value > 0)
      .map((h) => {
        const isFund = h.t.asset === 'Fund' || /ETF|BEES/i.test(h.t.symbol + h.t.name);
        const code = h.t.symbol.replace(/^AMFI:/i, '');
        const matchedFamily =
          snapByCode.get(code) ||
          snapshots.find(
            (s) =>
              s.schemeName.toLowerCase().includes((h.t.name || '').toLowerCase().split(' - ')[0]) &&
              (h.t.name || '').length > 5,
          )?.schemeFamilyKey ||
          (isFund ? normalizeSchemeFamilyKey('', h.t.name || h.t.symbol) : null);
        return {
          id: h.id,
          name: h.t.name || h.t.symbol,
          asset: h.t.asset,
          symbol: h.t.symbol,
          resolvedSymbol: isFund ? h.t.symbol : h.t.symbol,
          isin: h.t.isin || null,
          sector: h.t.sector || 'Unclassified',
          country: h.t.asset === 'Foreign' ? 'International' : 'India',
          currency: h.t.currency || baseCurrency,
          marketValue: h.value || 0,
          isFundOrEtf: isFund,
          schemeFamilyKey: matchedFamily,
        };
      });
  }, [holdings, snapshots, baseCurrency]);

  const lt = useMemo(
    () => computeLookThroughExposure(positions, snapshots),
    [positions, snapshots],
  );

  const ownedSnaps = useMemo(() => {
    const keys = new Set(positions.map((p) => p.schemeFamilyKey).filter(Boolean) as string[]);
    const latest = new Map<string, MfPortfolioSnapshot>();
    for (const s of snapshots) {
      if (!keys.has(s.schemeFamilyKey)) continue;
      const prev = latest.get(s.schemeFamilyKey);
      if (!prev || s.snapshotDate > prev.snapshotDate) latest.set(s.schemeFamilyKey, s);
    }
    return Array.from(latest.values());
  }, [positions, snapshots]);

  const overlap = useMemo(
    () => (ownedSnaps.length >= 2 ? computeOverlapMatrix(ownedSnaps) : null),
    [ownedSnaps],
  );

  if (hidden) {
    return (
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs text-[var(--ink-muted)]">
        Show values to inspect Look-Through portfolio exposure and mutual fund overlap.
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="micro-label">Estimated Look-Through Exposure</span>
          <h3 className="mt-0.5 text-sm font-bold text-[var(--ink-primary)]">
            Direct + Indirect Mutual Fund Exposure
          </h3>
          <p className="text-[11px] text-[var(--ink-muted)]">
            Uses your current market value × latest disclosed AMC monthly holdings. Uncovered funds are kept intact as unresolved — never dropped or redistributed.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setSubTab('exposure')}
            className={`rounded-lg px-3 py-1 font-semibold ${
              subTab === 'exposure' ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            Look-Through Exposure
          </button>
          <button
            type="button"
            onClick={() => setSubTab('overlap')}
            className={`rounded-lg px-3 py-1 font-semibold ${
              subTab === 'overlap' ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            Owned Funds Overlap ({ownedSnaps.length})
          </button>
        </div>
      </div>

      {subTab === 'exposure' ? (
        <>
          {/* Reconciliation & Coverage Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
              <div className="text-[10px] text-[var(--ink-muted)]">Total Portfolio</div>
              <div className="font-mono text-sm font-bold text-[var(--ink-primary)]">{formatInrCompact(lt.totalPortfolioValue)}</div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
              <div className="text-[10px] text-[var(--ink-muted)]">Covered (Direct + Disclosed)</div>
              <div className="font-mono text-sm font-bold text-[var(--ink-primary)]">{formatInrCompact(lt.coveredValue)}</div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
              <div className="text-[10px] text-[var(--ink-muted)]">Unresolved / Undisclosed</div>
              <div className="font-mono text-sm font-bold text-[var(--ink-primary)]">{formatInrCompact(lt.uncoveredValue)}</div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
              <div className="text-[10px] text-[var(--ink-muted)]">Oldest Disclosure</div>
              <div className="font-mono text-sm font-bold text-[var(--ink-primary)]">
                {lt.oldestDisclosureDate ? formatDdMmmYyyy(lt.oldestDisclosureDate) : 'None imported'}
              </div>
            </div>
          </div>

          {/* Before vs After Diversification */}
          <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Hidden Concentration — Direct vs Look-Through
            </div>
            <table className="w-full min-w-[440px] text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[var(--border-divider)] text-[10px] text-[var(--ink-muted)]">
                  <th className="py-1 text-left font-sans">Metric</th>
                  <th className="py-1 text-right font-sans">Direct Portfolio</th>
                  <th className="py-1 text-right font-sans">Look-Through Portfolio</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-[var(--border-hairline)]">
                  <td className="py-1.5 font-sans text-[var(--ink-secondary)]">Holding Count</td>
                  <td className="py-1.5 text-right">{lt.directMetrics.holdingCount}</td>
                  <td className="py-1.5 text-right font-bold">{lt.lookThroughMetrics.holdingCount}</td>
                </tr>
                <tr className="border-b border-[var(--border-hairline)]">
                  <td className="py-1.5 font-sans text-[var(--ink-secondary)]">Largest Effective Position</td>
                  <td className="py-1.5 text-right">{formatPct2(lt.directMetrics.largestPositionPct)}</td>
                  <td className="py-1.5 text-right font-bold">{formatPct2(lt.lookThroughMetrics.largestPositionPct)}</td>
                </tr>
                <tr className="border-b border-[var(--border-hairline)]">
                  <td className="py-1.5 font-sans text-[var(--ink-secondary)]">Top 5 Concentration</td>
                  <td className="py-1.5 text-right">{formatPct2(lt.directMetrics.top5ConcentrationPct)}</td>
                  <td className="py-1.5 text-right font-bold">{formatPct2(lt.lookThroughMetrics.top5ConcentrationPct)}</td>
                </tr>
                <tr className="border-b border-[var(--border-hairline)]">
                  <td className="py-1.5 font-sans text-[var(--ink-secondary)]">Top 10 Concentration</td>
                  <td className="py-1.5 text-right">{formatPct2(lt.directMetrics.top10ConcentrationPct)}</td>
                  <td className="py-1.5 text-right font-bold">{formatPct2(lt.lookThroughMetrics.top10ConcentrationPct)}</td>
                </tr>
                <tr>
                  <td className="py-1.5 font-sans text-[var(--ink-secondary)]">HHI / Effective Holdings</td>
                  <td className="py-1.5 text-right">
                    {lt.directMetrics.hhi.toFixed(3)} ({lt.directMetrics.effectiveHoldings.toFixed(1)})
                  </td>
                  <td className="py-1.5 text-right font-bold">
                    {lt.lookThroughMetrics.hhi.toFixed(3)} ({lt.lookThroughMetrics.effectiveHoldings.toFixed(1)})
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Deterministic Observations */}
          {lt.observations.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--ink-secondary)]">
              {lt.observations.map((o, i) => (
                <div key={i}>
                  <strong className="font-mono text-[var(--ink-primary)]">{o.metric}</strong> — {o.text}
                </div>
              ))}
            </div>
          )}

          {/* Dimension Switcher */}
          <div className="flex flex-wrap gap-1.5">
            {(['security', 'sector', 'country', 'assetClass'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroupBy(g)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold capitalize ${
                  groupBy === g
                    ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                    : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                }`}
              >
                {g === 'assetClass' ? 'Asset Class' : g}
              </button>
            ))}
          </div>

          {groupBy === 'security' ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--border-divider)] text-[10px] uppercase text-[var(--ink-muted)]">
                    <th className="py-2 text-left font-sans">Security</th>
                    <th className="px-2 py-2 text-right font-sans">Direct</th>
                    <th className="px-2 py-2 text-right font-sans">Fund Indirect</th>
                    <th className="px-2 py-2 text-right font-sans">Total</th>
                    <th className="px-2 py-2 text-right font-sans">Eff. Weight</th>
                    <th className="px-2 py-2 text-right font-sans">Funds</th>
                    <th className="py-2 pl-2 text-right font-sans">Coverage</th>
                  </tr>
                </thead>
                <tbody>
                  {lt.rows.slice(0, 40).map((r) => {
                    const isOpen = expandedId === r.canonicalId;
                    return (
                      <Fragment key={r.canonicalId}>
                        <tr className="border-b border-[var(--border-hairline)] hover:bg-[var(--bg-hover)]">
                          <td className="py-2 font-sans">
                            <button
                              type="button"
                              onClick={() => setExpandedId(isOpen ? null : r.canonicalId)}
                              className="inline-flex items-center gap-1 text-left font-semibold text-[var(--ink-primary)]"
                            >
                              {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                              <span>{r.instrumentName}</span>
                            </button>
                          </td>
                          <td className="px-2 py-2 text-right text-[var(--ink-secondary)]">{formatInrCompact(r.directValue)}</td>
                          <td className="px-2 py-2 text-right text-[var(--ink-secondary)]">{formatInrCompact(r.indirectValue)}</td>
                          <td className="px-2 py-2 text-right font-bold text-[var(--ink-primary)]">{formatInrCompact(r.totalValue)}</td>
                          <td className="px-2 py-2 text-right font-bold text-[var(--ink-primary)]">{formatPct2(r.effectiveWeightPct)}</td>
                          <td className="px-2 py-2 text-right text-[var(--ink-muted)]">{r.contributingFundsCount}</td>
                          <td className="py-2 pl-2 text-right font-sans">
                            <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--ink-secondary)]">
                              {r.coverageStatus}
                            </span>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr key={`${r.canonicalId}-exp`} className="bg-[var(--bg-surface)]">
                            <td colSpan={7} className="px-6 py-2.5 text-[11px]">
                              <div className="space-y-1">
                                {r.sources.map((src, i) => (
                                  <div key={i} className="flex items-center justify-between gap-2">
                                    <span className="font-sans text-[var(--ink-secondary)]">
                                      {src.sourceLabel}
                                      {src.snapshotDate ? ` (as of ${formatDdMmmYyyy(src.snapshotDate)})` : ''}
                                    </span>
                                    <span className="font-mono font-semibold text-[var(--ink-primary)]">
                                      {formatInrCompact(src.marketValue)} ({formatPct2(src.effectiveWeightPct)})
                                    </span>
                                  </div>
                                ))}
                              </div>
                              <div className="mt-2 flex gap-3">
                                {r.resolvedSymbol && r.coverageStatus !== 'unresolved' && onOpenEquity && (
                                  <button type="button" onClick={() => onOpenEquity(r.resolvedSymbol!)} className="font-sans font-semibold underline">
                                    Open Equity Terminal →
                                  </button>
                                )}
                                {r.resolvedSymbol?.startsWith('AMFI:') && onOpenFund && (
                                  <button type="button" onClick={() => onOpenFund(r.resolvedSymbol!)} className="font-sans font-semibold underline">
                                    Open Mutual Fund Terminal →
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              {(groupBy === 'sector'
                ? lt.lookThroughMetrics.sectorConcentration.map((x) => ({ k: x.sector, v: x.value, w: x.weightPct }))
                : groupBy === 'country'
                  ? lt.lookThroughMetrics.countryConcentration.map((x) => ({ k: x.country, v: x.value, w: x.weightPct }))
                  : lt.lookThroughMetrics.assetClassConcentration.map((x) => ({ k: x.assetClass, v: x.value, w: x.weightPct }))
              ).map((item) => (
                <div key={item.k}>
                  <div className="mb-0.5 flex justify-between text-xs">
                    <span className="text-[var(--ink-primary)]">{item.k}</span>
                    <span className="font-mono font-semibold tabular-nums text-[var(--ink-primary)]">
                      {formatInrCompact(item.v)} · {formatPct2(item.w)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-panel)]">
                    <div className="h-full rounded-full bg-[var(--accent-solid-bg)]" style={{ width: `${Math.min(100, item.w)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : !overlap ? (
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-center text-xs text-[var(--ink-secondary)]">
          Import monthly disclosures for at least two mutual funds owned in this portfolio to compute pairwise portfolio overlap.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr>
                <th className="p-2 text-left font-sans text-[10px] uppercase text-[var(--ink-muted)]">Fund</th>
                {overlap.funds.map((f) => (
                  <th key={f.schemeFamilyKey} className="p-2 text-center font-sans text-[10px] text-[var(--ink-primary)]">
                    {f.schemeName.split(' - ')[0].slice(0, 16)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {overlap.funds.map((rowFund, i) => (
                <tr key={rowFund.schemeFamilyKey} className="border-t border-[var(--border-hairline)]">
                  <td className="p-2 font-sans font-semibold text-[var(--ink-primary)]">{rowFund.schemeName.split(' - ')[0]}</td>
                  {overlap.matrix[i].map((cell, j) => (
                    <td key={j} className="p-2 text-center font-bold text-[var(--ink-primary)]">
                      {cell ? `${cell.weightedOverlapPct.toFixed(1)}%` : '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
