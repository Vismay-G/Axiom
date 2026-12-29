import { Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import {
  SMART_OPERATORS,
  SMART_RULE_FIELDS,
  SMART_WATCHLIST_TEMPLATES,
  type SmartTemplateDef,
} from '../../workspace/smartWatchlists';
import type {
  CustomWatchlist,
  SmartEvaluationSummary,
  SmartRuleCondition,
  SmartRuleField,
  SmartRuleOperator,
  SmartWatchlist,
  WatchlistInstrumentRef,
} from '../../workspace/types';
import { makeId } from '../../workspace/watchlists';

/* ── Create / Edit Watchlist Dialog ───────────────────────────────────── */

export function WatchlistEditorModal({
  open,
  editing,
  onClose,
  onSave,
}: {
  open: boolean;
  editing: CustomWatchlist | null;
  onClose: () => void;
  onSave: (data: { name: string; description: string; icon: string }) => void;
}) {
  const [name, setName] = useState(editing?.name || '');
  const [description, setDescription] = useState(editing?.description || '');
  const [icon, setIcon] = useState(editing?.icon || '');

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-3"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={editing ? 'Edit watchlist' : 'Create watchlist'}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onSave({ name: name.trim(), description: description.trim(), icon: icon.trim() });
          onClose();
        }}
        className="w-full max-w-md rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-4 shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[14px] font-semibold text-[var(--ink-primary)]">
            {editing ? 'Edit Watchlist' : 'New Custom Watchlist'}
          </h3>
          <button type="button" onClick={onClose} className="axiom-icon-btn" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-[12px]">
          <label className="block">
            <span className="text-[11px] font-medium text-[var(--ink-muted)]">Name</span>
            <input
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Indian Banking, Long-Term Compounders"
              className="mt-1 h-8 w-full rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12.5px] text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-[var(--ink-muted)]">Description (optional)</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Short note about what belongs in this list"
              className="mt-1 w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12px] text-[var(--ink-primary)] outline-none focus:border-[var(--border-strong)]"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-[var(--ink-muted)]">Icon / Emoji (optional)</span>
            <input
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              placeholder="Optional single emoji"
              className="mt-1 h-8 w-36 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[12px]"
            />
          </label>
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="axiom-btn axiom-btn-secondary">Cancel</button>
          <button type="submit" className="axiom-btn axiom-btn-primary">
            {editing ? 'Save changes' : 'Create watchlist'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ── Smart Watchlist Builder Modal ────────────────────────────────────── */

export function SmartWatchlistBuilderModal({
  open,
  watchlists,
  onClose,
  onSave,
  onUseTemplate,
}: {
  open: boolean;
  watchlists: CustomWatchlist[];
  onClose: () => void;
  onSave: (swl: SmartWatchlist) => void;
  onUseTemplate: (tpl: SmartTemplateDef) => void;
}) {
  const [name, setName] = useState('');
  const [logic, setLogic] = useState<'AND' | 'OR'>('AND');
  const [universeKind, setUniverseKind] = useState<'all_supported' | 'favorites' | 'portfolio' | 'watchlist'>('all_supported');
  const [universeWlId, setUniverseWlId] = useState(watchlists[0]?.id || '');
  const [conditions, setConditions] = useState<SmartRuleCondition[]>([
    { id: makeId('cond'), field: 'peRatio', operator: 'lt', value: 25 },
  ]);

  if (!open) return null;

  const updateCond = (id: string, patch: Partial<SmartRuleCondition>) => {
    setConditions((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-3"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Create smart watchlist"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-divider)] px-4 py-3">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--ink-primary)]">Smart Watchlist Builder</h3>
            <p className="text-[11px] text-[var(--ink-muted)]">Deterministic rules with strict missing-metric handling (missing data never counts as zero).</p>
          </div>
          <button type="button" onClick={onClose} className="axiom-icon-btn"><X className="h-4 w-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-[12px]">
          {/* Predefined Templates */}
          <div>
            <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Quick Templates
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SMART_WATCHLIST_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.templateId}
                  type="button"
                  onClick={() => {
                    onUseTemplate(tpl);
                    onClose();
                  }}
                  className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
                >
                  + {tpl.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--ink-muted)]">Smart watchlist name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Value & Quality India"
                className="mt-1 h-8 w-full rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-[var(--ink-muted)]">Evaluation universe</span>
              <select
                value={universeKind}
                onChange={(e) => setUniverseKind(e.target.value as typeof universeKind)}
                className="mt-1 h-8 w-full rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2"
              >
                <option value="all_supported">Supported Workspace Universe</option>
                <option value="favorites">Favorites Only</option>
                <option value="portfolio">Portfolio Holdings</option>
                <option value="watchlist">Specific Watchlist</option>
              </select>
            </label>
          </div>

          {universeKind === 'watchlist' ? (
            <select
              value={universeWlId}
              onChange={(e) => setUniverseWlId(e.target.value)}
              className="h-8 w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2"
            >
              {watchlists.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          ) : null}

          <div className="space-y-2 rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-surface)] p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-medium text-[var(--ink-primary)]">Match conditions</span>
              <div className="flex rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-0.5">
                {(['AND', 'OR'] as const).map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => setLogic(op)}
                    className={`rounded-[3px] px-2 py-0.5 font-mono text-[10.5px] font-semibold ${
                      logic === op ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {op}
                  </button>
                ))}
              </div>
            </div>

            {conditions.map((c) => {
              const noVal = c.operator === 'available' || c.operator === 'unavailable';
              return (
                <div key={c.id} className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={c.field}
                    onChange={(e) => updateCond(c.id, { field: e.target.value as SmartRuleField })}
                    className="h-7 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 text-[11.5px]"
                  >
                    {SMART_RULE_FIELDS.map((f) => (
                      <option key={f.field} value={f.field}>{f.label}</option>
                    ))}
                  </select>
                  <select
                    value={c.operator}
                    onChange={(e) => updateCond(c.id, { operator: e.target.value as SmartRuleOperator })}
                    className="h-7 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 text-[11.5px]"
                  >
                    {SMART_OPERATORS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                  {!noVal ? (
                    <input
                      value={String(c.value ?? '')}
                      onChange={(e) => {
                        const val = e.target.value;
                        const num = Number(val);
                        updateCond(c.id, { value: val !== '' && Number.isFinite(num) ? num : val });
                      }}
                      placeholder="Value"
                      className="h-7 w-24 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 font-mono text-[11.5px]"
                    />
                  ) : null}
                  {c.operator === 'between' ? (
                    <input
                      value={String(c.valueTo ?? '')}
                      onChange={(e) => updateCond(c.id, { valueTo: Number(e.target.value) })}
                      placeholder="To"
                      className="h-7 w-24 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 font-mono text-[11.5px]"
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setConditions((p) => p.filter((x) => x.id !== c.id))}
                    className="axiom-icon-btn h-7 w-7 text-[var(--neg-ink)]"
                    aria-label="Remove condition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() =>
                setConditions((p) => [...p, { id: makeId('cond'), field: 'roePct', operator: 'gt', value: 15 }])
              }
              className="axiom-btn axiom-btn-secondary h-7 text-[11px]"
            >
              <Plus className="h-3 w-3" /> Add rule
            </button>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--border-divider)] px-4 py-3">
          <button type="button" onClick={onClose} className="axiom-btn axiom-btn-secondary">Cancel</button>
          <button
            type="button"
            onClick={() => {
              const now = new Date().toISOString();
              onSave({
                id: makeId('swl'),
                name: name.trim() || 'Custom Smart List',
                logic,
                groups: [{ id: makeId('grp'), logic, conditions }],
                universe:
                  universeKind === 'watchlist'
                    ? { kind: 'watchlist', watchlistId: universeWlId }
                    : { kind: universeKind },
                collapsed: false,
                order: 99,
                createdAt: now,
                updatedAt: now,
              });
              onClose();
            }}
            className="axiom-btn axiom-btn-primary"
          >
            Save smart list
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Smart Watchlist Screener Modal ───────────────────────────────────── */

export function SmartScreenerModal({
  smartWatchlist,
  summary,
  onClose,
  onDelete,
  onOpenInstrument,
}: {
  smartWatchlist: SmartWatchlist | null;
  summary: SmartEvaluationSummary | null;
  onClose: () => void;
  onDelete: (id: string) => void;
  onOpenInstrument: (item: WatchlistInstrumentRef) => void;
}) {
  if (!smartWatchlist || !summary) return null;
  const matched = summary.results.filter((r) => r.matched);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-divider)] px-4 py-3">
          <div>
            <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">{smartWatchlist.name}</h3>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Universe: {summary.universeLabel} · Matched: {summary.matchedCount}/{summary.evaluatedCount} · Missing data: {summary.missingDataCount} · Evaluated {new Date(summary.lastRefreshedAt).toLocaleTimeString()}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onDelete(smartWatchlist.id);
                onClose();
              }}
              className="axiom-btn axiom-btn-danger h-7 text-[11px]"
            >
              Delete
            </button>
            <button type="button" onClick={onClose} className="axiom-icon-btn"><X className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="flex-1 overflow-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead className="sticky top-0 bg-[var(--bg-surface)] text-[11px] text-[var(--ink-muted)]">
              <tr className="border-b border-[var(--border-divider)]">
                <th className="px-3 py-2">Instrument</th>
                <th className="px-3 py-2 text-right">Price</th>
                <th className="px-3 py-2 text-right">Day %</th>
                <th className="px-3 py-2 text-right">P/E</th>
                <th className="px-3 py-2 text-right">ROE %</th>
                <th className="px-3 py-2 text-right">Vs Fair Val.</th>
                <th className="px-3 py-2">Why it matched</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-divider)]">
              {matched.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[var(--ink-muted)]">
                    No securities in the evaluated universe satisfy these rules.
                  </td>
                </tr>
              ) : (
                matched.map((m) => (
                  <tr
                    key={m.candidate.id}
                    onClick={() => {
                      onOpenInstrument({
                        id: m.candidate.id,
                        symbol: m.candidate.symbol,
                        name: m.candidate.name,
                        assetClass: m.candidate.assetClass,
                        exchange: m.candidate.exchange,
                        addedAt: '',
                      });
                      onClose();
                    }}
                    className="cursor-pointer hover:bg-[var(--bg-hover)]"
                  >
                    <td className="px-3 py-2">
                      <div className="font-mono font-semibold text-[var(--ink-primary)]">{m.candidate.symbol}</div>
                      <div className="text-[11px] text-[var(--ink-muted)]">{m.candidate.name}</div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {m.candidate.spotPrice != null ? `${m.candidate.currencySymbol}${m.candidate.spotPrice.toFixed(2)}` : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums" style={{ color: (m.candidate.dayChangePct ?? 0) >= 0 ? 'var(--pos-ink)' : 'var(--neg-ink)' }}>
                      {m.candidate.dayChangePct != null ? `${m.candidate.dayChangePct >= 0 ? '+' : ''}${m.candidate.dayChangePct.toFixed(2)}%` : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {m.candidate.peRatio != null ? m.candidate.peRatio.toFixed(1) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {m.candidate.roePct != null ? `${m.candidate.roePct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {m.candidate.priceVsFairValuePct != null ? `${m.candidate.priceVsFairValuePct >= 0 ? '+' : ''}${m.candidate.priceVsFairValuePct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-[var(--ink-secondary)]">
                      {m.reasons.join(' · ') || 'Matched rule'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ── Watchlist Context Menu ───────────────────────────────────────────── */

export function WatchlistContextMenu({
  state,
  watchlists,
  onClose,
  onOpenTerminal,
  onOpenSnapshot,
  onAddToWatchlist,
  onMoveToWatchlist,
  onAddNote,
  onCreateAlert,
  onOpenVirtual,
  onRemove,
}: {
  state: { item: WatchlistInstrumentRef; watchlistId: string | null; rect: DOMRect } | null;
  watchlists: CustomWatchlist[];
  onClose: () => void;
  onOpenTerminal: (item: WatchlistInstrumentRef) => void;
  onOpenSnapshot: (item: WatchlistInstrumentRef) => void;
  onAddToWatchlist: (wlId: string, item: WatchlistInstrumentRef) => void;
  onMoveToWatchlist: (fromId: string, toId: string, id: string) => void;
  onAddNote: (item: WatchlistInstrumentRef) => void;
  onCreateAlert: (item: WatchlistInstrumentRef) => void;
  onOpenVirtual: (item: WatchlistInstrumentRef, intent: 0 | 1 | 2) => void;
  onRemove: (wlId: string, id: string) => void;
}) {
  if (!state) return null;
  const top = Math.min(window.innerHeight - 320, Math.max(8, state.rect.bottom + 2));
  const left = Math.min(window.innerWidth - 220, Math.max(8, state.rect.left));
  const otherWls = watchlists.filter((w) => w.id !== state.watchlistId);

  return (
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <div
        role="menu"
        style={{ top, left }}
        onClick={(e) => e.stopPropagation()}
        className="fixed w-52 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1 text-[12px] shadow-xl"
      >
        <div className="px-2 py-1 font-mono text-[10.5px] font-semibold text-[var(--ink-muted)]">
          {state.item.symbol}
        </div>
        <button type="button" onClick={() => { onOpenTerminal(state.item); onClose(); }} className="flex w-full rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]">Open in Terminal</button>
        <button type="button" onClick={() => { onOpenSnapshot(state.item); onClose(); }} className="flex w-full rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]">Open Snapshot</button>
        <div className="my-1 h-px bg-[var(--border-divider)]" />
        <button type="button" onClick={() => { onAddNote(state.item); onClose(); }} className="flex w-full rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]">Add research note</button>
        <button type="button" onClick={() => { onCreateAlert(state.item); onClose(); }} className="flex w-full rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]">Create alert</button>
        <button type="button" onClick={() => { onOpenVirtual(state.item, 2); onClose(); }} className="flex w-full rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]">Compare investment</button>
        <button type="button" onClick={() => { onOpenVirtual(state.item, 1); onClose(); }} className="flex w-full rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]">Historical simulation</button>
        <button type="button" onClick={() => { onOpenVirtual(state.item, 0); onClose(); }} className="flex w-full rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--bg-hover)]">Invest virtually</button>
        {otherWls.length > 0 ? (
          <>
            <div className="my-1 h-px bg-[var(--border-divider)]" />
            <div className="px-2 py-0.5 text-[10px] text-[var(--ink-muted)]">Add / Move to</div>
            {otherWls.slice(0, 4).map((w) => (
              <div key={w.id} className="flex items-center justify-between px-2 py-1 hover:bg-[var(--bg-hover)] rounded-[4px]">
                <button
                  type="button"
                  onClick={() => {
                    onAddToWatchlist(w.id, state.item);
                    onClose();
                  }}
                  className="truncate text-left text-[11.5px]"
                >
                  + {w.name}
                </button>
                {state.watchlistId ? (
                  <button
                    type="button"
                    onClick={() => {
                      onMoveToWatchlist(state.watchlistId!, w.id, state.item.id);
                      onClose();
                    }}
                    className="ml-2 shrink-0 text-[10px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  >
                    Move
                  </button>
                ) : null}
              </div>
            ))}
          </>
        ) : null}
        {state.watchlistId ? (
          <>
            <div className="my-1 h-px bg-[var(--border-divider)]" />
            <button
              type="button"
              onClick={() => {
                onRemove(state.watchlistId!, state.item.id);
                onClose();
              }}
              className="flex w-full rounded-[4px] px-2 py-1.5 text-left text-[var(--neg-ink)] hover:bg-[var(--neg-bg)]"
            >
              Remove from watchlist
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
