import {
  Archive,
  Copy,
  GitCompareArrows,
  History,
  Pencil,
  Plus,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  DcfAssumptions,
  ScheduleOverrides,
  TickerProfile,
  ValuationResult,
  WaccInputs,
} from '../../types/valuation';
import { compareTwoModels } from '../../workspace/research';
import type { SavedValuationModel } from '../../workspace/types';

interface SavedModelsPanelProps {
  ticker: TickerProfile;
  currentAssumptions: DcfAssumptions;
  currentWacc: WaccInputs;
  currentOverrides: ScheduleOverrides;
  currentValuation: ValuationResult;
  models: SavedValuationModel[];
  onSaveNew: (name: string, description: string, isPreferred: boolean) => void;
  onUpdateNewVersion: (modelId: string, note: string) => void;
  onLoadModel: (model: SavedValuationModel) => void;
  onRename: (modelId: string, name: string) => void;
  onDuplicate: (modelId: string) => void;
  onSetPreferred: (modelId: string) => void;
  onToggleArchive: (modelId: string) => void;
  onDelete: (modelId: string) => void;
  onOpenNoteForModel?: (model: SavedValuationModel) => void;
}

export function SavedModelsPanel({
  ticker,
  currentValuation,
  models,
  onSaveNew,
  onUpdateNewVersion,
  onLoadModel,
  onRename,
  onDuplicate,
  onSetPreferred,
  onToggleArchive,
  onDelete,
  onOpenNoteForModel,
}: SavedModelsPanelProps) {
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [historyModelId, setHistoryModelId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const visibleModels = useMemo(
    () =>
      models
        .filter((m) => m.instrumentId.toUpperCase() === ticker.symbol.toUpperCase())
        .filter((m) => (showArchived ? true : !m.archived)),
    [models, showArchived, ticker.symbol],
  );

  const comparePair = useMemo(() => {
    if (compareIds.length !== 2) return null;
    const a = visibleModels.find((m) => m.id === compareIds[0]);
    const b = visibleModels.find((m) => m.id === compareIds[1]);
    if (!a || !b) return null;
    return { a, b, rows: compareTwoModels(a, b) };
  }, [compareIds, visibleModels]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const historyModel = visibleModels.find((m) => m.id === historyModelId) || null;

  return (
    <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-divider)] px-3.5 py-2.5">
        <div>
          <h3 className="text-[13px] font-semibold text-[var(--ink-primary)]">
            Saved valuation models
          </h3>
          <p className="text-[11px] text-[var(--ink-muted)]">
            Current live estimate: {ticker.currencySymbol}
            {currentValuation.bridge.intrinsicPerShare.toLocaleString(ticker.currency === 'INR' ? 'en-IN' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (
            {currentValuation.upsidePct >= 0 ? '+' : ''}
            {currentValuation.upsidePct.toFixed(1)}%)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            <span>Archived</span>
          </label>
          <button
            type="button"
            onClick={() => setShowSaveForm((p) => !p)}
            className="axiom-btn axiom-btn-primary h-7 px-2.5 text-[11.5px]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Save model</span>
          </button>
        </div>
      </div>

      {showSaveForm ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSaveNew(newName.trim() || 'Base Case', newDesc.trim(), visibleModels.length === 0);
            setNewName('');
            setNewDesc('');
            setShowSaveForm(false);
          }}
          className="flex flex-wrap items-center gap-2 border-b border-[var(--border-divider)] bg-[var(--bg-surface)] px-3.5 py-2.5"
        >
          <input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Model name (e.g. Base Case, Conservative, Post-Q3)"
            className="h-8 min-w-[200px] flex-1 rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 text-[12px]"
          />
          <input
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Optional note"
            className="h-8 w-48 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-[12px]"
          />
          <button type="submit" className="axiom-btn axiom-btn-primary h-8">
            Save snapshot
          </button>
          <button type="button" onClick={() => setShowSaveForm(false)} className="axiom-btn axiom-btn-ghost h-8">
            Cancel
          </button>
        </form>
      ) : null}

      {visibleModels.length === 0 ? (
        <div className="px-4 py-6 text-center text-[12px] text-[var(--ink-muted)]">
          No saved models for {ticker.symbol} yet. Save your active DCF assumptions to compare scenarios and track revisions over time.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead className="border-b border-[var(--border-divider)] bg-[var(--bg-surface)] text-[10.5px] font-semibold text-[var(--ink-muted)]">
              <tr>
                <th className="px-3 py-2">Model</th>
                <th className="px-2 py-2 text-right">Growth</th>
                <th className="px-2 py-2 text-right">{ticker.defaultAssumptions.roe > 0 && currentValuation.methodology === 'residual_income' ? 'ROE' : 'Margin'}</th>
                <th className="px-2 py-2 text-right">{currentValuation.methodology === 'residual_income' ? 'Ke' : 'WACC'}</th>
                <th className="px-2 py-2 text-right">Term.</th>
                <th className="px-2 py-2 text-right">Fair value</th>
                <th className="px-2 py-2 text-right">Upside</th>
                <th className="px-2 py-2 text-right">Updated</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-divider)]">
              {visibleModels.map((m) => {
                const isCompare = compareIds.includes(m.id);
                const isPos = m.impliedUpsidePct >= 0;
                return (
                  <tr key={m.id} className={isCompare ? 'bg-[var(--bg-selected)]' : 'hover:bg-[var(--bg-hover)]'}>
                    <td className="px-3 py-2">
                      {renamingId === m.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            onRename(m.id, renameText);
                            setRenamingId(null);
                          }}
                          className="flex items-center gap-1"
                        >
                          <input
                            autoFocus
                            value={renameText}
                            onChange={(e) => setRenameText(e.target.value)}
                            className="h-6 w-36 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-panel)] px-1.5 text-[11.5px]"
                          />
                          <button type="submit" className="text-[11px] font-semibold">Save</button>
                        </form>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onLoadModel(m)}
                            className="font-medium text-[var(--ink-primary)] hover:underline"
                          >
                            {m.name}
                          </button>
                          {m.isPreferred ? (
                            <span className="rounded-[4px] bg-[var(--accent-solid-bg)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--accent-solid-ink)]">
                              Preferred
                            </span>
                          ) : null}
                          {m.archived ? (
                            <span className="rounded-[4px] border border-[var(--border-hairline)] px-1 py-0.5 text-[9.5px] text-[var(--ink-muted)]">
                              Archived
                            </span>
                          ) : null}
                          <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                            v{m.versions.length}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums">{m.assumptions.revenueGrowth.toFixed(1)}%</td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums">
                      {(m.modelType === 'residual_income' ? m.assumptions.roe : m.assumptions.ebitMargin).toFixed(1)}%
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums">{m.effectiveDiscountRate.toFixed(2)}%</td>
                    <td className="px-2 py-2 text-right font-mono tabular-nums">
                      {m.assumptions.terminalMethod === 'multiple'
                        ? `${m.assumptions.exitMultiple.toFixed(1)}×`
                        : `${m.assumptions.terminalGrowth.toFixed(2)}%`}
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-semibold tabular-nums text-[var(--ink-primary)]">
                      {m.currencySymbol}{m.calculatedFairValue.toLocaleString(m.currency === 'INR' ? 'en-IN' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-medium tabular-nums" style={{ color: isPos ? 'var(--pos-ink)' : 'var(--neg-ink)' }}>
                      {isPos ? '+' : ''}{m.impliedUpsidePct.toFixed(1)}%
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-[10.5px] text-[var(--ink-muted)]">
                      {m.updatedAt.slice(0, 10)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateNewVersion(m.id, 'Saved current workspace assumptions as new version')}
                          title="Save current inputs as new version"
                          className="axiom-icon-btn h-6 w-6"
                        >
                          <RefreshCw className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleCompare(m.id)}
                          title="Select to compare (pick 2)"
                          className={`axiom-icon-btn h-6 w-6 ${isCompare ? 'bg-[var(--bg-selected)] text-[var(--ink-primary)]' : ''}`}
                        >
                          <GitCompareArrows className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryModelId(historyModelId === m.id ? null : m.id)}
                          title="Version history"
                          className="axiom-icon-btn h-6 w-6"
                        >
                          <History className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSetPreferred(m.id)}
                          title="Set as preferred model"
                          className="axiom-icon-btn h-6 w-6"
                        >
                          <Star className="h-3 w-3" fill={m.isPreferred ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(m.id);
                            setRenameText(m.name);
                          }}
                          title="Rename"
                          className="axiom-icon-btn h-6 w-6"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicate(m.id)}
                          title="Duplicate"
                          className="axiom-icon-btn h-6 w-6"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleArchive(m.id)}
                          title={m.archived ? 'Unarchive' : 'Archive'}
                          className="axiom-icon-btn h-6 w-6"
                        >
                          <Archive className="h-3 w-3" />
                        </button>
                        {confirmDeleteId === m.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDelete(m.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-[4px] bg-[var(--neg-color)] px-1.5 py-0.5 text-[10px] font-semibold text-white"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(m.id)}
                            title="Delete"
                            className="axiom-icon-btn h-6 w-6 text-[var(--neg-ink)]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Side-by-Side Comparison Diff */}
      {comparePair ? (
        <div className="border-t border-[var(--border-divider)] bg-[var(--bg-surface)] p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[var(--ink-primary)]">
              Comparing: {comparePair.a.name} vs {comparePair.b.name}
            </span>
            <button type="button" onClick={() => setCompareIds([])} className="text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]">
              Clear
            </button>
          </div>
          <div className="overflow-x-auto rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-panel)]">
            <table className="w-full text-[11.5px]">
              <thead className="border-b border-[var(--border-divider)] bg-[var(--bg-surface)] text-[10.5px] text-[var(--ink-muted)]">
                <tr>
                  <th className="px-3 py-1.5 text-left">Metric</th>
                  <th className="px-3 py-1.5 text-right">{comparePair.a.name}</th>
                  <th className="px-3 py-1.5 text-right">{comparePair.b.name}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-divider)]">
                {comparePair.rows.map((r) => (
                  <tr key={r.label} className={r.changed ? 'bg-[var(--bg-surface)]/70 font-medium' : ''}>
                    <td className="px-3 py-1.5 text-[var(--ink-secondary)]">{r.label}</td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums">{r.valueA}</td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums">{r.valueB}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Version History */}
      {historyModel ? (
        <div className="border-t border-[var(--border-divider)] bg-[var(--bg-surface)] p-3 text-[11.5px]">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-semibold text-[var(--ink-primary)]">Version history — {historyModel.name}</span>
            <div className="flex items-center gap-2">
              {onOpenNoteForModel ? (
                <button type="button" onClick={() => onOpenNoteForModel(historyModel)} className="text-[11px] underline">
                  Link note
                </button>
              ) : null}
              <button type="button" onClick={() => setHistoryModelId(null)} className="text-[11px] text-[var(--ink-muted)]">Close</button>
            </div>
          </div>
          <div className="space-y-1">
            {historyModel.versions.slice().reverse().map((v) => (
              <div key={v.version} className="flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 py-1.5">
                <span className="font-mono text-[11px]">
                  <strong>v{v.version}</strong> · {v.savedAt.slice(0, 16).replace('T', ' ')} · {v.note || 'Snapshot'}
                </span>
                <span className="font-mono font-semibold">
                  {historyModel.currencySymbol}{v.calculatedFairValue.toFixed(2)} ({v.impliedUpsidePct >= 0 ? '+' : ''}{v.impliedUpsidePct.toFixed(1)}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
