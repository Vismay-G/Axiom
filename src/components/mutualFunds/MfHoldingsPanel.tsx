import { Download, FileSpreadsheet, Search, Trash2, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  deleteMfSnapshot,
  diffPortfolioSnapshots,
  exportHoldingsToCsv,
  finalizeDisclosureSnapshot,
  formatDdMmmYyyy,
  formatInrCompact,
  formatPct2,
  formatPp,
  parseLocalAmcDisclosureFile,
  saveMfSnapshot,
  type MfHoldingItem,
  type MfPortfolioSnapshot,
  type ParsedDisclosurePreview,
} from '../../mutualFunds';

interface MfHoldingsPanelProps {
  schemeFamilyKey: string;
  schemeCode?: string;
  schemeName: string;
  amc: string;
  snapshots: MfPortfolioSnapshot[];
  onSnapshotsChanged: () => void;
  onOpenEquitySymbol?: (symbol: string) => void;
}

export function MfHoldingsPanel({
  schemeFamilyKey,
  schemeCode,
  schemeName,
  amc,
  snapshots,
  onSnapshotsChanged,
  onOpenEquitySymbol,
}: MfHoldingsPanelProps) {
  const [selectedSnapId, setSelectedSnapId] = useState<string>('');
  const [q, setQ] = useState('');
  const [sectorFilter, setSectorFilter] = useState('all');
  const [assetFilter, setAssetFilter] = useState('all');
  const [topN, setTopN] = useState<'5' | '10' | '25' | 'all'>('all');
  const [sortBy, setSortBy] = useState<'weight' | 'value' | 'qty' | 'name'>('weight');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Local AMC disclosure importer state
  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [preview, setPreview] = useState<ParsedDisclosurePreview | null>(null);
  const [previewFileName, setPreviewFileName] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [pubDate, setPubDate] = useState('');
  const [saveNotice, setSaveNotice] = useState('');

  const activeSnap = useMemo(
    () => snapshots.find((s) => s.id === selectedSnapId) || snapshots[0] || null,
    [snapshots, selectedSnapId],
  );

  const prevSnap = useMemo(() => {
    if (!activeSnap) return null;
    const idx = snapshots.findIndex((s) => s.id === activeSnap.id);
    return idx >= 0 && idx + 1 < snapshots.length ? snapshots[idx + 1] : null;
  }, [snapshots, activeSnap]);

  const diffMap = useMemo(() => {
    if (!activeSnap || !prevSnap) return new Map<string, { prevWeight: number; changePp: number; status: string }>();
    const d = diffPortfolioSnapshots(prevSnap, activeSnap);
    return new Map(
      d.allChanges.map((c) => [c.canonicalId, { prevWeight: c.prevWeightPct, changePp: c.weightChangePp, status: c.status }]),
    );
  }, [activeSnap, prevSnap]);

  const sectors = useMemo(() => {
    if (!activeSnap) return [];
    return Array.from(new Set(activeSnap.holdings.map((h) => h.sector))).sort();
  }, [activeSnap]);

  const assetClasses = useMemo(() => {
    if (!activeSnap) return [];
    return Array.from(new Set(activeSnap.holdings.map((h) => h.assetClass))).sort();
  }, [activeSnap]);

  const filteredHoldings = useMemo(() => {
    if (!activeSnap) return [];
    const list = activeSnap.holdings.filter((h) => {
      if (sectorFilter !== 'all' && h.sector !== sectorFilter) return false;
      if (assetFilter !== 'all' && h.assetClass !== assetFilter) return false;
      if (q.trim()) {
        const hay = `${h.instrumentName} ${h.isin || ''} ${h.resolvedSymbol || ''} ${h.sector}`.toLowerCase();
        if (!hay.includes(q.trim().toLowerCase())) return false;
      }
      return true;
    });
    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') cmp = a.instrumentName.localeCompare(b.instrumentName);
      else if (sortBy === 'value') cmp = a.marketValue - b.marketValue;
      else if (sortBy === 'qty') cmp = (a.quantity ?? 0) - (b.quantity ?? 0);
      else cmp = a.weightPct - b.weightPct;
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return topN === 'all' ? list : list.slice(0, Number(topN));
  }, [activeSnap, sectorFilter, assetFilter, q, sortBy, sortDir, topN]);

  const sectorBreakdown = useMemo(() => {
    if (!activeSnap) return [];
    const map = new Map<string, number>();
    for (const h of activeSnap.holdings) {
      if (!h.isDerivative) map.set(h.sector, (map.get(h.sector) || 0) + h.weightPct);
    }
    return Array.from(map.entries())
      .map(([sector, weightPct]) => ({ sector, weightPct }))
      .sort((a, b) => b.weightPct - a.weightPct)
      .slice(0, 8);
  }, [activeSnap]);

  const assetBreakdown = useMemo(() => {
    if (!activeSnap) return [];
    const map = new Map<string, number>();
    for (const h of activeSnap.holdings) {
      if (!h.isDerivative) map.set(h.assetClass, (map.get(h.assetClass) || 0) + h.weightPct);
    }
    return Array.from(map.entries())
      .map(([assetClass, weightPct]) => ({ assetClass, weightPct }))
      .sort((a, b) => b.weightPct - a.weightPct);
  }, [activeSnap]);

  const handleFilePick = async (file: File) => {
    setImporting(true);
    setImportError('');
    setSaveNotice('');
    setPreview(null);
    try {
      const parsed = await parseLocalAmcDisclosureFile(file, 'INR');
      setPreview(parsed);
      setPreviewFileName(file.name);
      setEffectiveDate(parsed.detectedDate);
      setPubDate('');
    } catch (e) {
      setImportError((e as Error).message || 'Could not parse disclosure file.');
    } finally {
      setImporting(false);
    }
  };

  const handleSaveSnapshot = async () => {
    if (!preview) return;
    const snap = finalizeDisclosureSnapshot({
      preview,
      schemeFamilyKey,
      schemeCode,
      schemeName,
      amc,
      snapshotDate: effectiveDate || preview.detectedDate,
      publicationDate: pubDate || null,
      currency: 'INR',
      sourceName: previewFileName,
    });
    await saveMfSnapshot(snap);
    setPreview(null);
    setSaveNotice(`Saved ${snap.holdings.length} underlying holdings effective ${formatDdMmmYyyy(snap.snapshotDate)} locally.`);
    setSelectedSnapId(snap.id);
    onSnapshotsChanged();
  };

  const handleDownloadCsv = (snap: MfPortfolioSnapshot) => {
    const csv = exportHoldingsToCsv(snap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${snap.schemeName.replace(/[^a-z0-9]+/gi, '_')}_${snap.snapshotDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir(col === 'name' ? 'asc' : 'desc');
    }
  };

  const ageDays = activeSnap
    ? Math.round((Date.now() - Date.parse(activeSnap.snapshotDate)) / 86_400_000)
    : null;

  return (
    <div className="space-y-5">
      {/* Local AMC Monthly Disclosure Importer */}
      <section className="axiom-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="micro-label">Local AMC Portfolio Disclosure Engine</span>
            <h2 className="mt-0.5 text-[15px] font-bold text-[var(--ink-primary)]">
              Import Monthly Portfolio Disclosure (.xlsx, .xls, .csv, .pdf)
            </h2>
            <p className="mt-1 max-w-2xl text-xs text-[var(--ink-secondary)]">
              Official AMFI &amp; MFapi feeds do not publish monthly holdings JSON. Import official AMC spreadsheets locally on your device — stored independently from your personal transaction ledger and shared across Direct &amp; Regular variants of this scheme family.
            </p>
          </div>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv,.tsv,.pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFilePick(f);
                e.currentTarget.value = '';
              }}
            />
            <button
              type="button"
              disabled={importing}
              onClick={() => fileRef.current?.click()}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--accent-solid-bg)] px-4 text-xs font-semibold text-[var(--accent-solid-ink)] disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{importing ? 'Parsing…' : 'Select AMC File'}</span>
            </button>
          </div>
        </div>

        {importError && (
          <div className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-[var(--neg-ink)]">
            {importError}
          </div>
        )}
        {saveNotice && (
          <div className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-[var(--pos-ink)]">
            {saveNotice}
          </div>
        )}

        {preview && (
          <div className="mt-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
                <FileSpreadsheet className="h-4 w-4" />
                <span>{previewFileName}</span>
                <span className="rounded bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
                  {preview.lines.length} rows parsed
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                Cancel
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="text-[11px] font-medium text-[var(--ink-secondary)]">
                Effective Snapshot Date
                <input
                  type="date"
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs text-[var(--ink-primary)]"
                />
              </label>
              <label className="text-[11px] font-medium text-[var(--ink-secondary)]">
                Publication Date (optional, for Replay)
                <input
                  type="date"
                  value={pubDate}
                  onChange={(e) => setPubDate(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs text-[var(--ink-primary)]"
                />
              </label>
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5 text-[11px]">
                <div className="text-[var(--ink-muted)]">Published Control Total</div>
                <div className="font-mono font-bold text-[var(--ink-primary)]">
                  {preview.publishedTotalValue != null ? formatInrCompact(preview.publishedTotalValue) : 'Not detected'}
                </div>
                {preview.derivativeNotionalTotal !== 0 && (
                  <div className="text-[10px] text-[var(--ink-muted)]">
                    Separate derivatives: {formatInrCompact(preview.derivativeNotionalTotal)}
                  </div>
                )}
              </div>
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => void handleSaveSnapshot()}
                className="h-9 rounded-xl bg-[var(--accent-solid-bg)] px-4 text-xs font-semibold text-[var(--accent-solid-ink)]"
              >
                Save Disclosure to {schemeName}
              </button>
            </div>
          </div>
        )}
      </section>

      {!activeSnap ? (
        <section className="axiom-card rounded-3xl p-8 text-center">
          <div className="mx-auto max-w-md space-y-2">
            <h3 className="text-sm font-bold text-[var(--ink-primary)]">
              No monthly portfolio disclosure imported yet
            </h3>
            <p className="text-xs text-[var(--ink-secondary)]">
              Upload this scheme’s official AMC monthly portfolio Excel, CSV, or text-based PDF above to unlock underlying holdings, overlap analysis, look-through exposure, and monthly change tracking.
            </p>
          </div>
        </section>
      ) : (
        <>
          {/* Snapshot summary & selector */}
          <section className="axiom-card rounded-3xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="micro-label">Underlying Portfolio Holdings</span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                      ageDays != null && ageDays > 60
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    Effective {formatDdMmmYyyy(activeSnap.snapshotDate)}
                    {ageDays != null ? ` · ${ageDays}d old` : ''}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[var(--ink-secondary)]">
                  <span>
                    Securities: <strong className="font-mono text-[var(--ink-primary)]">{activeSnap.holdings.length}</strong>
                  </span>
                  <span>
                    Resolved: <strong className="font-mono text-[var(--ink-primary)]">{formatPct2(activeSnap.resolvedWeightPct)}</strong>
                  </span>
                  <span>
                    Unresolved: <strong className="font-mono text-[var(--ink-primary)]">{formatPct2(activeSnap.unresolvedWeightPct)}</strong>
                  </span>
                  <span>
                    Cash &amp; Equiv: <strong className="font-mono text-[var(--ink-primary)]">{formatPct2(activeSnap.cashWeightPct)}</strong>
                  </span>
                  <span>
                    Source: <strong className="text-[var(--ink-primary)]">{activeSnap.sourceName}</strong>
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {snapshots.length > 1 && (
                  <select
                    aria-label="Snapshot date"
                    value={activeSnap.id}
                    onChange={(e) => setSelectedSnapId(e.target.value)}
                    className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)]"
                  >
                    {snapshots.map((s) => (
                      <option key={s.id} value={s.id}>
                        {formatDdMmmYyyy(s.snapshotDate)} ({s.holdings.length})
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => handleDownloadCsv(activeSnap)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--ink-primary)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  aria-label="Delete disclosure snapshot"
                  onClick={() => {
                    void deleteMfSnapshot(activeSnap.id).then(onSnapshotsChanged);
                  }}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--neg-ink)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {activeSnap.warnings.length > 0 && (
              <div className="mt-3 space-y-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-[11px] text-[var(--ink-secondary)]">
                {activeSnap.warnings.map((w, i) => (
                  <div key={i}>• {w}</div>
                ))}
              </div>
            )}

            {/* Sector & Asset Allocation Bars */}
            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Sector Allocation
                </h3>
                <div className="space-y-2">
                  {sectorBreakdown.map((s) => (
                    <div key={s.sector}>
                      <div className="mb-0.5 flex justify-between text-xs">
                        <span className="truncate text-[var(--ink-primary)]">{s.sector}</span>
                        <span className="font-mono font-semibold text-[var(--ink-primary)] tabular-nums">
                          {formatPct2(s.weightPct)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-panel)]">
                        <div
                          className="h-full rounded-full bg-[var(--accent-solid-bg)]"
                          style={{ width: `${Math.min(100, Math.max(1, s.weightPct))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Asset Class Allocation
                </h3>
                <div className="space-y-2">
                  {assetBreakdown.map((a) => (
                    <div key={a.assetClass}>
                      <div className="mb-0.5 flex justify-between text-xs">
                        <span className="truncate text-[var(--ink-primary)]">{a.assetClass}</span>
                        <span className="font-mono font-semibold text-[var(--ink-primary)] tabular-nums">
                          {formatPct2(a.weightPct)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-panel)]">
                        <div
                          className="h-full rounded-full bg-[#64748B]"
                          style={{ width: `${Math.min(100, Math.max(1, a.weightPct))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Filters */}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Filter holdings by name, ISIN, symbol, sector…"
                  className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-8 pr-3 text-xs text-[var(--ink-primary)]"
                />
              </div>
              <select value={sectorFilter} onChange={(e) => setSectorFilter(e.target.value)} className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)]">
                <option value="all">All Sectors</option>
                {sectors.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select value={assetFilter} onChange={(e) => setAssetFilter(e.target.value)} className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)]">
                <option value="all">All Asset Classes</option>
                {assetClasses.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
              <div className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-[11px]">
                {(['5', '10', '25', 'all'] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTopN(n)}
                    className={`rounded-lg px-2.5 py-1 font-semibold ${
                      topN === n ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]' : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {n === 'all' ? 'All' : `Top ${n}`}
                  </button>
                ))}
              </div>
            </div>

            {/* Holdings Table */}
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-divider)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    <th className="py-2 pr-2">
                      <button type="button" onClick={() => toggleSort('name')}>Instrument</button>
                    </th>
                    <th className="px-2 py-2">Sector</th>
                    <th className="px-2 py-2">Asset Class</th>
                    <th className="px-2 py-2 text-right">
                      <button type="button" onClick={() => toggleSort('qty')}>Quantity</button>
                    </th>
                    <th className="px-2 py-2 text-right">
                      <button type="button" onClick={() => toggleSort('value')}>Market Value</button>
                    </th>
                    <th className="px-2 py-2 text-right">
                      <button type="button" onClick={() => toggleSort('weight')}>Weight %</button>
                    </th>
                    {prevSnap && <th className="px-2 py-2 text-right">Prev %</th>}
                    {prevSnap && <th className="px-2 py-2 text-right">Change</th>}
                    <th className="py-2 pl-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHoldings.map((h: MfHoldingItem) => {
                    const chg = diffMap.get(h.canonicalId);
                    const canOpen = Boolean(h.resolvedSymbol && onOpenEquitySymbol && !h.isCashEquivalent);
                    return (
                      <tr key={h.id} className="border-b border-[var(--border-hairline)] hover:bg-[var(--bg-hover)]">
                        <td className="py-2.5 pr-2">
                          {canOpen ? (
                            <button
                              type="button"
                              onClick={() => onOpenEquitySymbol!(h.resolvedSymbol!)}
                              className="text-left font-semibold text-[var(--ink-primary)] hover:underline"
                            >
                              {h.instrumentName}
                            </button>
                          ) : (
                            <span className="font-semibold text-[var(--ink-primary)]">{h.instrumentName}</span>
                          )}
                          <div className="font-mono text-[10px] text-[var(--ink-muted)]">
                            {[h.isin, h.resolvedSymbol].filter(Boolean).join(' · ') || 'No verified identifier'}
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-[var(--ink-secondary)]">{h.sector}</td>
                        <td className="px-2 py-2.5 text-[var(--ink-secondary)]">{h.assetClass}</td>
                        <td className="px-2 py-2.5 text-right font-mono tabular-nums text-[var(--ink-secondary)]">
                          {h.quantity != null ? h.quantity.toLocaleString('en-IN') : '—'}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono tabular-nums text-[var(--ink-primary)]">
                          {formatInrCompact(h.marketValue)}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono font-bold tabular-nums text-[var(--ink-primary)]">
                          {formatPct2(h.weightPct)}
                        </td>
                        {prevSnap && (
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-[var(--ink-muted)]">
                            {chg ? formatPct2(chg.prevWeight) : '—'}
                          </td>
                        )}
                        {prevSnap && (
                          <td
                            className="px-2 py-2.5 text-right font-mono tabular-nums"
                            style={{
                              color:
                                chg && chg.changePp > 0
                                  ? 'var(--pos-ink)'
                                  : chg && chg.changePp < 0
                                    ? 'var(--neg-ink)'
                                    : 'var(--ink-muted)',
                            }}
                          >
                            {chg ? formatPp(chg.changePp) : '—'}
                          </td>
                        )}
                        <td className="py-2.5 pl-2 text-right">
                          <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                            {chg?.status || (h.validIsin ? 'Verified' : h.resolutionConfidence)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
