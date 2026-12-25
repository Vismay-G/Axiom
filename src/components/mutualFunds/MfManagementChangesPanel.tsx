import { useMemo, useState } from 'react';
import {
  diffPortfolioSnapshots,
  formatDdMmmYyyy,
  formatPct2,
  formatPp,
  saveMfMetadataOverride,
  type MfPortfolioSnapshot,
  type MfSchemeMetadataOverride,
} from '../../mutualFunds';

interface MfManagementPanelProps {
  schemeFamilyKey: string;
  schemeCode?: string;
  schemeName: string;
  metadata: MfSchemeMetadataOverride | null;
  onMetadataSaved: (next: MfSchemeMetadataOverride) => void;
}

export function MfManagementPanel({
  schemeFamilyKey,
  schemeCode,
  schemeName,
  metadata,
  onMetadataSaved,
}: MfManagementPanelProps) {
  const [editing, setEditing] = useState(false);
  const [fundManager, setFundManager] = useState(metadata?.fundManager || '');
  const [managerStartDate, setManagerStartDate] = useState(metadata?.managerStartDate || '');
  const [aumCrores, setAumCrores] = useState(metadata?.aumCrores?.toString() || '');
  const [expenseRatioPct, setExpenseRatioPct] = useState(metadata?.expenseRatioPct?.toString() || '');
  const [exitLoad, setExitLoad] = useState(metadata?.exitLoad || '');
  const [minSip, setMinSip] = useState(metadata?.minSip?.toString() || '');
  const [riskometer, setRiskometer] = useState(metadata?.riskometer || '');
  const [benchmark, setBenchmark] = useState(metadata?.benchmark || '');
  const [investmentObjective, setInvestmentObjective] = useState(metadata?.investmentObjective || '');
  const [sourceUrl, setSourceUrl] = useState(metadata?.sourceUrl || '');
  const [sourceLabel, setSourceLabel] = useState(metadata?.sourceLabel || 'Official AMC Factsheet');

  const handleSave = async () => {
    const next: MfSchemeMetadataOverride = {
      schemeFamilyKey,
      amfiCode: schemeCode,
      fundManager: fundManager.trim() || null,
      managerStartDate: managerStartDate || null,
      aumCrores: aumCrores ? Number(aumCrores) : null,
      expenseRatioPct: expenseRatioPct ? Number(expenseRatioPct) : null,
      exitLoad: exitLoad.trim() || null,
      minSip: minSip ? Number(minSip) : null,
      riskometer: riskometer.trim() || null,
      benchmark: benchmark.trim() || null,
      investmentObjective: investmentObjective.trim() || null,
      sourceLabel: sourceLabel.trim() || 'User-verified AMC document',
      sourceUrl: sourceUrl.trim() || undefined,
      effectiveDate: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString(),
    };
    await saveMfMetadataOverride(next);
    onMetadataSaved(next);
    setEditing(false);
  };

  return (
    <section className="axiom-card space-y-4 rounded-3xl p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="micro-label">Fund Management &amp; Verified Factsheet Metadata</span>
          <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
            {schemeName}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="h-9 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)]"
        >
          {editing ? 'Cancel' : metadata ? 'Edit Verified Factsheet' : 'Attach AMC Factsheet Metadata'}
        </button>
      </div>

      {editing ? (
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Fund Manager
            <input value={fundManager} onChange={(e) => setFundManager(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Manager Start Date
            <input type="date" value={managerStartDate} onChange={(e) => setManagerStartDate(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            AUM (₹ Crore)
            <input type="number" step="0.01" value={aumCrores} onChange={(e) => setAumCrores(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 font-mono text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Expense Ratio (TER %)
            <input type="number" step="0.01" value={expenseRatioPct} onChange={(e) => setExpenseRatioPct(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 font-mono text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Exit Load
            <input value={exitLoad} onChange={(e) => setExitLoad(e.target.value)} placeholder="e.g. 2% within 365 days" className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Minimum SIP (₹)
            <input type="number" value={minSip} onChange={(e) => setMinSip(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 font-mono text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Riskometer
            <input value={riskometer} onChange={(e) => setRiskometer(e.target.value)} placeholder="e.g. Very High" className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Official Benchmark
            <input value={benchmark} onChange={(e) => setBenchmark(e.target.value)} placeholder="e.g. NIFTY 500 TRI" className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Source Reference URL
            <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://..." className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)] sm:col-span-2">
            Published Investment Objective (from SID/Factsheet)
            <textarea rows={2} value={investmentObjective} onChange={(e) => setInvestmentObjective(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2 text-xs text-[var(--ink-primary)]" />
          </label>
          <label className="text-[11px] text-[var(--ink-secondary)]">
            Source Label
            <input value={sourceLabel} onChange={(e) => setSourceLabel(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs text-[var(--ink-primary)]" />
          </label>
          <div className="flex items-end justify-end sm:col-span-2 lg:col-span-3">
            <button
              type="button"
              onClick={() => void handleSave()}
              className="h-9 rounded-xl bg-[var(--accent-solid-bg)] px-4 text-xs font-semibold text-[var(--accent-solid-ink)]"
            >
              Save Locally
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Current Fund Manager', metadata?.fundManager || 'Unavailable'],
              ['Management Start', metadata?.managerStartDate ? formatDdMmmYyyy(metadata.managerStartDate) : 'Unavailable'],
              ['Co-Managers', metadata?.coManagers?.join(', ') || 'Unavailable'],
              ['Source Attribution', metadata?.sourceLabel || 'Not supplied by AMFI/MFapi'],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">{k}</div>
                <div className="mt-1 text-sm font-bold text-[var(--ink-primary)]">{v}</div>
              </div>
            ))}
          </div>
          {metadata?.sourceUrl && (
            <a
              href={metadata.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-medium text-[var(--ink-primary)] underline"
            >
              Open AMC Source Document →
            </a>
          )}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-xs text-[var(--ink-secondary)]">
            <strong className="text-[var(--ink-primary)]">Data integrity note:</strong> Free public AMFI &amp; MFapi feeds do not include fund manager tenure histories, biographies, or other managed schemes. AXIOM never fabricates manager qualifications or attributes a scheme’s entire NAV track record to its current manager. Attach verified factsheet data above to persist it locally.
          </div>
        </div>
      )}
    </section>
  );
}

interface MfPortfolioChangesPanelProps {
  snapshots: MfPortfolioSnapshot[];
  onOpenEquitySymbol?: (symbol: string) => void;
}

export function MfPortfolioChangesPanel({
  snapshots,
  onOpenEquitySymbol,
}: MfPortfolioChangesPanelProps) {
  const [prevId, setPrevId] = useState(snapshots[1]?.id || '');
  const [currId, setCurrId] = useState(snapshots[0]?.id || '');
  const [filter, setFilter] = useState<'all' | 'New' | 'Exited' | 'Qty Increased' | 'Qty Decreased' | 'Weight Changed Only'>('all');

  const currSnap = snapshots.find((s) => s.id === currId) || snapshots[0] || null;
  const prevSnap = snapshots.find((s) => s.id === prevId) || snapshots[1] || null;

  const diff = useMemo(() => {
    if (!prevSnap || !currSnap || prevSnap.id === currSnap.id) return null;
    const orderedPrev = prevSnap.snapshotDate <= currSnap.snapshotDate ? prevSnap : currSnap;
    const orderedCurr = prevSnap.snapshotDate <= currSnap.snapshotDate ? currSnap : prevSnap;
    return diffPortfolioSnapshots(orderedPrev, orderedCurr);
  }, [prevSnap, currSnap]);

  if (snapshots.length < 2) {
    return (
      <section className="axiom-card rounded-3xl p-8 text-center">
        <h3 className="text-sm font-bold text-[var(--ink-primary)]">
          Import at least two monthly disclosures to track portfolio changes
        </h3>
        <p className="mx-auto mt-1 max-w-md text-xs text-[var(--ink-secondary)]">
          Upload consecutive AMC monthly portfolio spreadsheets in the <strong>Holdings</strong> tab to inspect new entries, exits, quantity shifts, sector rotation, and weight changes in percentage points.
        </p>
      </section>
    );
  }

  const visibleChanges =
    diff?.allChanges.filter((c) => (filter === 'all' ? true : c.status === filter)) || [];

  return (
    <section className="axiom-card space-y-4 rounded-3xl p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="micro-label">Monthly Portfolio Change Tracking</span>
          <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
            Snapshot Comparison
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select value={prevSnap?.id || ''} onChange={(e) => setPrevId(e.target.value)} className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[var(--ink-primary)]">
            {snapshots.map((s) => (
              <option key={s.id} value={s.id}>Prev: {formatDdMmmYyyy(s.snapshotDate)}</option>
            ))}
          </select>
          <span className="text-[var(--ink-muted)]">→</span>
          <select value={currSnap?.id || ''} onChange={(e) => setCurrId(e.target.value)} className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[var(--ink-primary)]">
            {snapshots.map((s) => (
              <option key={s.id} value={s.id}>Curr: {formatDdMmmYyyy(s.snapshotDate)}</option>
            ))}
          </select>
        </div>
      </div>

      {diff && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ['New Entries', String(diff.newEntries.length)],
              ['Exited / Absent', String(diff.exits.length)],
              ['Qty Increased', String(diff.qtyIncreases.length)],
              ['Cash Shift', formatPp(diff.cashChangePp)],
              ['Top-10 Shift', formatPp(diff.top10ChangePp)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                <div className="text-[10px] text-[var(--ink-muted)]">{k}</div>
                <div className="mt-1 font-mono text-sm font-bold text-[var(--ink-primary)] tabular-nums">{v}</div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-[var(--ink-primary)]">
            {diff.warnings.join(' ')}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['all', 'New', 'Exited', 'Qty Increased', 'Qty Decreased', 'Weight Changed Only'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilter(st)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                  filter === st
                    ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                    : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                }`}
              >
                {st === 'all' ? `All (${diff.allChanges.length})` : st}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[var(--border-divider)] text-[10px] uppercase text-[var(--ink-muted)]">
                  <th className="py-2 text-left font-sans">Security</th>
                  <th className="px-2 py-2 text-right font-sans">Prev Qty</th>
                  <th className="px-2 py-2 text-right font-sans">Curr Qty</th>
                  <th className="px-2 py-2 text-right font-sans">Qty Δ</th>
                  <th className="px-2 py-2 text-right font-sans">Prev %</th>
                  <th className="px-2 py-2 text-right font-sans">Curr %</th>
                  <th className="px-2 py-2 text-right font-sans">Change (pp)</th>
                  <th className="py-2 pl-2 text-right font-sans">Classification</th>
                </tr>
              </thead>
              <tbody>
                {visibleChanges.slice(0, 60).map((c) => (
                  <tr key={c.canonicalId} className="border-b border-[var(--border-hairline)]" title={c.attributionNote}>
                    <td className="py-2 font-sans font-semibold text-[var(--ink-primary)]">
                      {c.resolvedSymbol && onOpenEquitySymbol ? (
                        <button type="button" onClick={() => onOpenEquitySymbol(c.resolvedSymbol!)} className="hover:underline">
                          {c.instrumentName}
                        </button>
                      ) : (
                        c.instrumentName
                      )}
                    </td>
                    <td className="px-2 py-2 text-right text-[var(--ink-muted)]">
                      {c.prevQty != null ? c.prevQty.toLocaleString('en-IN') : '—'}
                    </td>
                    <td className="px-2 py-2 text-right text-[var(--ink-primary)]">
                      {c.currQty != null ? c.currQty.toLocaleString('en-IN') : '—'}
                    </td>
                    <td className="px-2 py-2 text-right text-[var(--ink-secondary)]">
                      {c.qtyChange != null ? `${c.qtyChange > 0 ? '+' : ''}${c.qtyChange.toLocaleString('en-IN')}` : '—'}
                    </td>
                    <td className="px-2 py-2 text-right text-[var(--ink-muted)]">{formatPct2(c.prevWeightPct)}</td>
                    <td className="px-2 py-2 text-right text-[var(--ink-primary)]">{formatPct2(c.currWeightPct)}</td>
                    <td
                      className="px-2 py-2 text-right font-bold"
                      style={{
                        color:
                          c.weightChangePp > 0
                            ? 'var(--pos-ink)'
                            : c.weightChangePp < 0
                              ? 'var(--neg-ink)'
                              : 'var(--ink-muted)',
                      }}
                    >
                      {formatPp(c.weightChangePp)}
                    </td>
                    <td className="py-2 pl-2 text-right font-sans">
                      <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                        {c.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
