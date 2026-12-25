import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  computeMfPerformanceAndRisk,
  computeOverlapMatrix,
  formatDdMmmYyyy,
  formatPct2,
  formatRatio,
  getLatestSnapshotsMap,
  type MfOverlapResult,
  type MfOverlapScope,
  type MfPortfolioSnapshot,
} from '../../mutualFunds';
import { fetchMutualFundDetail } from '../../services/api';
import type { MutualFundProfile } from '../../types/valuation';

interface MfCompareOverlapPanelProps {
  activeFund: MutualFundProfile;
  allFunds: MutualFundProfile[];
  compareIds: string[];
  snapshots: MfPortfolioSnapshot[];
  onSetCompareIds: (ids: string[]) => void;
  onOpenEquitySymbol?: (symbol: string) => void;
  initialSubView?: 'compare' | 'overlap';
}

const COMPARE_COLORS = ['#111113', '#16A34A', '#D97706', '#DC2626', '#64748B'];

function overlapCellShade(pct: number): string {
  // Restrained neutral sequential scale — overlap is a neutral measurement!
  if (pct >= 60) return 'rgba(113, 113, 122, 0.38)';
  if (pct >= 40) return 'rgba(113, 113, 122, 0.26)';
  if (pct >= 20) return 'rgba(113, 113, 122, 0.16)';
  if (pct > 0) return 'rgba(113, 113, 122, 0.08)';
  return 'transparent';
}

export function MfCompareOverlapPanel({
  activeFund,
  allFunds,
  compareIds,
  snapshots,
  onSetCompareIds,
  onOpenEquitySymbol,
  initialSubView = 'compare',
}: MfCompareOverlapPanelProps) {
  const [subView, setSubView] = useState<'compare' | 'overlap'>(initialSubView);
  const [loadedFunds, setLoadedFunds] = useState<Map<string, MutualFundProfile>>(new Map());
  const [useCommonPeriod, setUseCommonPeriod] = useState(true);
  const [pickerId, setPickerId] = useState('');

  // Overlap state
  const [scope, setScope] = useState<MfOverlapScope>('total');
  const [includeCash, setIncludeCash] = useState(false);
  const [normalizeSleeve, setNormalizeSleeve] = useState(false);
  const [selectedOverlapKeys, setSelectedOverlapKeys] = useState<string[]>([]);
  const [activePair, setActivePair] = useState<MfOverlapResult | null>(null);

  const effectiveCompareIds = useMemo(() => {
    const base = compareIds.length > 0 ? compareIds : [activeFund.id];
    return Array.from(new Set(base)).slice(0, 5);
  }, [compareIds, activeFund.id]);

  // Fetch live full history for selected comparison funds lazily
  useEffect(() => {
    let alive = true;
    for (const id of effectiveCompareIds) {
      if (loadedFunds.has(id)) continue;
      const existing = allFunds.find((f) => f.id === id);
      if (existing) {
        setLoadedFunds((prev) => new Map(prev).set(id, existing));
      }
      void fetchMutualFundDetail(id)
        .then((live) => {
          if (alive && live) {
            setLoadedFunds((prev) => new Map(prev).set(id, live));
          }
        })
        .catch(() => undefined);
    }
    return () => {
      alive = false;
    };
  }, [effectiveCompareIds, allFunds, loadedFunds]);

  const compareFunds = useMemo(
    () =>
      effectiveCompareIds
        .map((id) => loadedFunds.get(id) || allFunds.find((f) => f.id === id))
        .filter((f): f is MutualFundProfile => Boolean(f)),
    [effectiveCompareIds, loadedFunds, allFunds],
  );

  // Common start date across selected funds
  const commonStartDate = useMemo(() => {
    if (compareFunds.length === 0) return null;
    const starts = compareFunds.map((f) => f.history[0]?.date).filter(Boolean).sort();
    return starts.at(-1) || null;
  }, [compareFunds]);

  const comparisonRows = useMemo(
    () =>
      compareFunds.map((f, idx) => {
        const pts =
          useCommonPeriod && commonStartDate
            ? f.history.filter((p) => p.date >= commonStartDate)
            : f.history;
        const perf = computeMfPerformanceAndRisk(pts);
        return { fund: f, pts, perf, color: COMPARE_COLORS[idx % COMPARE_COLORS.length] };
      }),
    [compareFunds, useCommonPeriod, commonStartDate],
  );

  // Overlap snapshots available from local disclosure store
  const latestSnapMap = useMemo(() => getLatestSnapshotsMap(snapshots), [snapshots]);
  const availableSnaps = useMemo(
    () => Array.from(latestSnapMap.values()).sort((a, b) => a.schemeName.localeCompare(b.schemeName)),
    [latestSnapMap],
  );

  useEffect(() => {
    if (selectedOverlapKeys.length === 0 && availableSnaps.length >= 2) {
      setSelectedOverlapKeys(availableSnaps.slice(0, 4).map((s) => s.schemeFamilyKey));
    }
  }, [availableSnaps, selectedOverlapKeys.length]);

  const chosenSnaps = useMemo(
    () =>
      availableSnaps.filter((s) => selectedOverlapKeys.includes(s.schemeFamilyKey)).slice(0, 10),
    [availableSnaps, selectedOverlapKeys],
  );

  const overlapMatrix = useMemo(
    () =>
      chosenSnaps.length >= 2
        ? computeOverlapMatrix(chosenSnaps, { scope, includeCash, normalizeSleeve })
        : null,
    [chosenSnaps, scope, includeCash, normalizeSleeve],
  );

  const renderGrowth1LChart = () => {
    const valid = comparisonRows.filter((r) => r.pts.length >= 2);
    if (valid.length === 0) {
      return (
        <div className="flex h-44 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs text-[var(--ink-muted)]">
          Add funds with historical NAVs to view normalized Growth of ₹1,00,000.
        </div>
      );
    }
    const w = 780;
    const h = 250;
    const padL = 62;
    const padR = 16;
    const padT = 18;
    const padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const allDates = Array.from(new Set(valid.flatMap((r) => r.pts.map((p) => p.date)))).sort();
    const series = valid.map((r) => {
      const base = r.pts[0].nav;
      const map = new Map(r.pts.map((p) => [p.date, (p.nav / base) * 100000]));
      let last = 100000;
      const vals = allDates.map((d) => {
        const v = map.get(d);
        if (v != null) last = v;
        return last;
      });
      return { ...r, vals };
    });

    const flat = series.flatMap((s) => s.vals);
    const lo = Math.min(...flat) * 0.96;
    const hi = Math.max(...flat) * 1.04;
    const xOf = (i: number) => padL + (i / Math.max(1, allDates.length - 1)) * plotW;
    const yOf = (v: number) => padT + plotH - ((v - lo) / Math.max(1, hi - lo)) * plotH;

    return (
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
        <div className="mb-2 flex flex-wrap gap-3 text-[11px]">
          {series.map((s) => (
            <span key={s.fund.id} className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
              {s.fund.name.split(' - ')[0]}
            </span>
          ))}
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} className="block w-full" style={{ height: `${h}px` }}>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const v = hi - f * (hi - lo);
            const y = padT + f * plotH;
            return (
              <g key={f}>
                <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="var(--grid-line)" strokeDasharray="3 4" />
                <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="var(--ink-muted)" className="font-mono">
                  ₹{Math.round(v / 1000)}k
                </text>
              </g>
            );
          })}
          {series.map((s) => {
            const step = Math.max(1, Math.floor(s.vals.length / 260));
            const d = s.vals
              .map((v, i) => (i % step === 0 || i === s.vals.length - 1 ? `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}` : ''))
              .filter(Boolean)
              .join(' ');
            return <path key={s.fund.id} d={d} fill="none" stroke={s.color} strokeWidth="2.1" />;
          })}
          <text x={padL} y={h - 6} fontSize="10" fill="var(--ink-muted)" className="font-mono">
            {formatDdMmmYyyy(allDates[0])}
          </text>
          <text x={w - padR} y={h - 6} textAnchor="end" fontSize="10" fill="var(--ink-muted)" className="font-mono">
            {formatDdMmmYyyy(allDates.at(-1))}
          </text>
        </svg>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setSubView('compare')}
            className={`rounded-[9px] px-3.5 py-1.5 font-semibold ${
              subView === 'compare'
                ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                : 'text-[var(--ink-secondary)]'
            }`}
          >
            Multi-Fund Comparison ({compareFunds.length}/5)
          </button>
          <button
            type="button"
            onClick={() => setSubView('overlap')}
            className={`rounded-[9px] px-3.5 py-1.5 font-semibold ${
              subView === 'overlap'
                ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                : 'text-[var(--ink-secondary)]'
            }`}
          >
            Portfolio Overlap Calculator ({availableSnaps.length} disclosed)
          </button>
        </div>
      </div>

      {subView === 'compare' ? (
        <section className="axiom-card space-y-4 rounded-3xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="micro-label">Side-by-Side Fund Comparison</span>
              <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                Compare Up to 5 Mutual Funds
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Add fund to comparison"
                value={pickerId}
                onChange={(e) => setPickerId(e.target.value)}
                className="h-9 max-w-[240px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)]"
              >
                <option value="">Add fund from watchlist…</option>
                {allFunds
                  .filter((f) => !effectiveCompareIds.includes(f.id))
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                disabled={!pickerId || effectiveCompareIds.length >= 5}
                onClick={() => {
                  if (pickerId && effectiveCompareIds.length < 5) {
                    onSetCompareIds([...effectiveCompareIds, pickerId]);
                    setPickerId('');
                  }
                }}
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-[var(--accent-solid-bg)] px-3 text-xs font-semibold text-[var(--accent-solid-ink)] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {compareFunds.map((f, idx) => (
                <span
                  key={f.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-primary)]"
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: COMPARE_COLORS[idx % COMPARE_COLORS.length] }} />
                  {f.name.split(' - ')[0]}
                  {compareFunds.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove ${f.name}`}
                      onClick={() => onSetCompareIds(effectiveCompareIds.filter((x) => x !== f.id))}
                      className="text-[var(--ink-muted)] hover:text-[var(--neg-ink)]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            <label className="inline-flex items-center gap-2 text-[11px] text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={useCommonPeriod}
                onChange={(e) => setUseCommonPeriod(e.target.checked)}
              />
              Align to common period {commonStartDate ? `(from ${formatDdMmmYyyy(commonStartDate)})` : ''}
            </label>
          </div>

          {!useCommonPeriod && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-[var(--ink-primary)]">
              Comparing full individual histories — funds may have unequal time periods. Higher or lower NAV alone never indicates cheapness or expensiveness.
            </div>
          )}

          {renderGrowth1LChart()}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-divider)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  <th className="py-2 text-left">Metric</th>
                  {comparisonRows.map((r) => (
                    <th key={r.fund.id} className="px-2 py-2 text-right">
                      {r.fund.name.split(' - ')[0]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {[
                  ['Plan', (r: (typeof comparisonRows)[number]) => r.fund.plan],
                  ['Latest NAV', (r: (typeof comparisonRows)[number]) => `${r.fund.currencySymbol}${r.fund.latestNav.toFixed(4)}`],
                  ['1Y Return', (r: (typeof comparisonRows)[number]) => formatPct2(r.fund.cagr1Y, true)],
                  ['3Y CAGR', (r: (typeof comparisonRows)[number]) => formatPct2(r.fund.cagr3Y, true)],
                  ['5Y CAGR', (r: (typeof comparisonRows)[number]) => formatPct2(r.fund.cagr5Y, true)],
                  ['Period Return', (r: (typeof comparisonRows)[number]) => formatPct2(r.perf.absoluteReturnPct, true)],
                  ['Period CAGR', (r: (typeof comparisonRows)[number]) => formatPct2(r.perf.cagrPct, true)],
                  ['Volatility', (r: (typeof comparisonRows)[number]) => formatPct2(r.perf.riskMetrics?.annualizedVolPct)],
                  ['Sharpe Ratio', (r: (typeof comparisonRows)[number]) => formatRatio(r.perf.riskMetrics?.sharpe)],
                  ['Sortino Ratio', (r: (typeof comparisonRows)[number]) => formatRatio(r.perf.riskMetrics?.sortino)],
                  ['Max Drawdown', (r: (typeof comparisonRows)[number]) => formatPct2(r.perf.maxDrawdownPct)],
                  ['Recovery Days', (r: (typeof comparisonRows)[number]) => r.perf.maxRecoveryDays != null ? `${r.perf.maxRecoveryDays}d` : '—'],
                ].map(([label, fn]) => (
                  <tr key={label as string} className="border-b border-[var(--border-hairline)]">
                    <td className="py-2 font-sans font-medium text-[var(--ink-secondary)]">{label as string}</td>
                    {comparisonRows.map((r) => (
                      <td key={r.fund.id} className="px-2 py-2 text-right font-semibold text-[var(--ink-primary)]">
                        {(fn as (x: typeof r) => string)(r)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-[var(--ink-muted)]">
            Note: NAV level reflects unit history since launch and does not indicate valuation cheapness. Percentage returns and common-period CAGRs are the proper comparison basis.
          </p>
        </section>
      ) : (
        <section className="axiom-card space-y-4 rounded-3xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="micro-label">Weighted Portfolio Overlap Engine</span>
              <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
                Pairwise Overlap Heatmap (2–10 Funds)
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                Formula: <code className="font-mono">Σ min(weight A, weight B)</code> matched strictly by verified ISIN or canonical security ID. Overlap is a neutral measurement — neither inherently good nor bad.
              </p>
            </div>
          </div>

          {availableSnaps.length < 2 ? (
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--ink-secondary)]">
              Import monthly AMC portfolio disclosures for at least <strong>two</strong> mutual funds in the <strong>Holdings</strong> tab to compute weighted overlap and inspect shared securities.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {availableSnaps.map((s) => {
                  const selected = selectedOverlapKeys.includes(s.schemeFamilyKey);
                  return (
                    <button
                      key={s.schemeFamilyKey}
                      type="button"
                      onClick={() =>
                        setSelectedOverlapKeys((prev) =>
                          selected
                            ? prev.filter((k) => k !== s.schemeFamilyKey)
                            : prev.length < 10
                              ? [...prev, s.schemeFamilyKey]
                              : prev,
                        )
                      }
                      className={`rounded-xl border px-3 py-1.5 text-left text-xs ${
                        selected
                          ? 'border-[var(--accent-solid-bg)] bg-[var(--accent-solid-bg)] font-semibold text-[var(--accent-solid-ink)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
                      }`}
                    >
                      <div>{s.schemeName.split(' - ')[0]}</div>
                      <div className={`text-[10px] ${selected ? 'opacity-80' : 'text-[var(--ink-muted)]'}`}>
                        {formatDdMmmYyyy(s.snapshotDate)} · {s.holdings.length} holdings
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Scope controls */}
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <div className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
                  {(['total', 'equity', 'debt', 'issuer', 'sector'] as MfOverlapScope[]).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setScope(sc)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize ${
                        scope === sc
                          ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                          : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
                  <input type="checkbox" checked={includeCash} onChange={(e) => setIncludeCash(e.target.checked)} />
                  Include cash
                </label>
                {(scope === 'equity' || scope === 'debt') && (
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
                    <input type="checkbox" checked={normalizeSleeve} onChange={(e) => setNormalizeSleeve(e.target.checked)} />
                    Normalize inside {scope} sleeve
                  </label>
                )}
              </div>

              {/* Heatmap Matrix */}
              {overlapMatrix && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px] border-collapse text-xs">
                    <thead>
                      <tr>
                        <th className="p-2 text-left text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                          Fund
                        </th>
                        {overlapMatrix.funds.map((f) => (
                          <th key={f.schemeFamilyKey} className="p-2 text-center text-[10px] font-semibold text-[var(--ink-primary)]">
                            {f.schemeName.split(' - ')[0].slice(0, 18)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {overlapMatrix.funds.map((rowFund, i) => (
                        <tr key={rowFund.schemeFamilyKey} className="border-t border-[var(--border-hairline)]">
                          <td className="p-2 font-semibold text-[var(--ink-primary)]">
                            {rowFund.schemeName.split(' - ')[0]}
                            <div className="font-mono text-[10px] font-normal text-[var(--ink-muted)]">
                              {formatDdMmmYyyy(rowFund.snapshotDate)}
                            </div>
                          </td>
                          {overlapMatrix.matrix[i].map((cell, j) => {
                            if (!cell) {
                              return (
                                <td key={j} className="p-2 text-center font-mono text-[11px] text-[var(--ink-muted)]">
                                  —
                                </td>
                              );
                            }
                            return (
                              <td key={j} className="p-1.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => setActivePair(cell)}
                                  style={{ backgroundColor: overlapCellShade(cell.weightedOverlapPct) }}
                                  className="w-full rounded-xl border border-[var(--border-hairline)] px-2 py-2.5 font-mono transition-colors hover:border-[var(--border-strong)]"
                                >
                                  <div className="text-sm font-bold text-[var(--ink-primary)] tabular-nums">
                                    {cell.weightedOverlapPct.toFixed(1)}%
                                  </div>
                                  <div className="text-[10px] text-[var(--ink-muted)]">
                                    {cell.sharedCount} shared
                                  </div>
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pair Breakdown Drawer/Card */}
              {activePair && (
                <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                        {activePair.fundA.name.split(' - ')[0]} × {activePair.fundB.name.split(' - ')[0]}
                      </h3>
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        Basis: {activePair.basisLabel} · Jaccard similarity:{' '}
                        <span className="font-mono font-semibold text-[var(--ink-primary)]">
                          {activePair.jaccardSimilarityPct.toFixed(1)}%
                        </span>{' '}
                        · Unique: {activePair.uniqueACount} / {activePair.uniqueBCount}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActivePair(null)}
                      className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    >
                      Close
                    </button>
                  </div>

                  {activePair.warnings.length > 0 && (
                    <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-[var(--ink-primary)]">
                      {activePair.warnings.join(' ')}
                    </div>
                  )}

                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[520px] border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border-divider)] text-[10px] uppercase text-[var(--ink-muted)]">
                          <th className="py-1.5 text-left">Shared Security</th>
                          <th className="py-1.5 text-left">Sector</th>
                          <th className="py-1.5 text-right">Fund A %</th>
                          <th className="py-1.5 text-right">Fund B %</th>
                          <th className="py-1.5 text-right">Overlap (min)</th>
                        </tr>
                      </thead>
                      <tbody className="font-mono tabular-nums">
                        {activePair.sharedSecurities.slice(0, 20).map((s) => (
                          <tr key={s.key} className="border-b border-[var(--border-hairline)]">
                            <td className="py-1.5 font-sans font-medium text-[var(--ink-primary)]">
                              {s.resolvedSymbol && onOpenEquitySymbol ? (
                                <button type="button" onClick={() => onOpenEquitySymbol(s.resolvedSymbol!)} className="hover:underline">
                                  {s.instrumentName}
                                </button>
                              ) : (
                                s.instrumentName
                              )}
                            </td>
                            <td className="py-1.5 font-sans text-[var(--ink-muted)]">{s.sector}</td>
                            <td className="py-1.5 text-right text-[var(--ink-secondary)]">{s.weightA.toFixed(2)}%</td>
                            <td className="py-1.5 text-right text-[var(--ink-secondary)]">{s.weightB.toFixed(2)}%</td>
                            <td className="py-1.5 text-right font-bold text-[var(--ink-primary)]">{s.overlapWeight.toFixed(2)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
