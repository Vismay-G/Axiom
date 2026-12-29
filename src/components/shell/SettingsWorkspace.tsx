import { Download, RotateCcw, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import type { AssetWorkspace, ThemeMode } from '../../types/valuation';
import { APP_VERSION_LABEL } from '../LeftIconRail';
import { LAYOUT_PRESETS } from '../../workspace/layout';
import { downloadTextFile } from '../../workspace/tableUtils';
import type { LayoutPresetId, WorkspacePreferences } from '../../workspace/types';
import { modKeyLabel } from '../../workspace/platform';
import type { SettingsSectionId } from './SecondarySidebar';

interface SettingsWorkspaceProps {
  section: SettingsSectionId;
  theme: ThemeMode;
  onToggleTheme: () => void;
  prefs: WorkspacePreferences;
  onUpdatePrefs: (patch: Partial<WorkspacePreferences>) => void;
  onApplyPreset: (id: Exclude<LayoutPresetId, 'custom'>) => void;
  onSaveCustomPreset: (name: string) => void;
  onApplyCustomPreset: (id: string) => void;
  onResetLayout: () => void;
  onExportBackup: () => string;
  onImportBackup: (raw: string) => Promise<void>;
  onResetAll: () => void;
  stats: {
    watchlists: number;
    smartWatchlists: number;
    notes: number;
    savedModels: number;
    customTickers: number;
    overrides: number;
  };
}

export function SettingsWorkspace({
  section,
  theme,
  onToggleTheme,
  prefs,
  onUpdatePrefs,
  onApplyPreset,
  onSaveCustomPreset,
  onApplyCustomPreset,
  onResetLayout,
  onExportBackup,
  onImportBackup,
  onResetAll,
  stats,
}: SettingsWorkspaceProps) {
  const [presetName, setPresetName] = useState('');
  const [statusInput, setStatusInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleImportFile = async (file?: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      await onImportBackup(text);
      setFeedback('Workspace backup restored successfully.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to restore backup.');
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      {feedback ? (
        <div className="mb-4 rounded-[7px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[12px] text-[var(--ink-primary)]">
          {feedback}
        </div>
      ) : null}

      {section === 'general' ? (
        <div className="space-y-4">
          <header>
            <h1 className="text-[19px] font-semibold tracking-tight text-[var(--ink-primary)]">General</h1>
            <p className="mt-1 text-[12.5px] text-[var(--ink-muted)]">Startup experience and default research workspace preferences.</p>
          </header>
          <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] divide-y divide-[var(--border-divider)]">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <div className="text-[13px] font-medium text-[var(--ink-primary)]">Default workspace</div>
                <div className="text-[11.5px] text-[var(--ink-muted)]">Asset class selected on fresh sessions</div>
              </div>
              <select
                value={prefs.defaultWorkspace}
                onChange={(e) => onUpdatePrefs({ defaultWorkspace: e.target.value as AssetWorkspace })}
                className="h-8 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px]"
              >
                <option value="indian_stocks">Indian Stocks</option>
                <option value="global_stocks">Foreign Stocks</option>
                <option value="mutual_funds">Mutual Funds</option>
                <option value="crypto">Crypto</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <div className="text-[13px] font-medium text-[var(--ink-primary)]">Default research mode</div>
                <div className="text-[11.5px] text-[var(--ink-muted)]">Beginner-friendly Snapshot or full Research Terminal</div>
              </div>
              <select
                value={prefs.defaultExperience}
                onChange={(e) => onUpdatePrefs({ defaultExperience: e.target.value as 'snapshot' | 'terminal' })}
                className="h-8 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px]"
              >
                <option value="terminal">Terminal</option>
                <option value="snapshot">Snapshot</option>
              </select>
            </div>
            <label className="flex items-center justify-between gap-3 p-4">
              <div>
                <div className="text-[13px] font-medium text-[var(--ink-primary)]">Restore previous session</div>
                <div className="text-[11.5px] text-[var(--ink-muted)]">Reopen your last active instrument and panel sizes on launch</div>
              </div>
              <input
                type="checkbox"
                checked={prefs.restorePreviousSession}
                onChange={(e) => onUpdatePrefs({ restorePreviousSession: e.target.checked })}
              />
            </label>
          </div>
          <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] p-4">
            <div className="text-[13px] font-medium text-[var(--ink-primary)]">Custom research statuses</div>
            <p className="mt-0.5 text-[11.5px] text-[var(--ink-muted)]">Add personal statuses to use in the Asset Inspector and Research Board.</p>
            <div className="mt-2.5 flex gap-2">
              <input
                value={statusInput}
                onChange={(e) => setStatusInput(e.target.value)}
                placeholder="e.g. Deep Dive, Awaiting Earnings"
                className="h-8 flex-1 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px]"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = statusInput.trim();
                  if (!clean) return;
                  if (!prefs.customResearchStatuses.includes(clean)) {
                    onUpdatePrefs({ customResearchStatuses: [...prefs.customResearchStatuses, clean] });
                  }
                  setStatusInput('');
                }}
                className="axiom-btn axiom-btn-primary"
              >
                Add
              </button>
            </div>
            {prefs.customResearchStatuses.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {prefs.customResearchStatuses.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() =>
                      onUpdatePrefs({
                        customResearchStatuses: prefs.customResearchStatuses.filter((x) => x !== s),
                      })
                    }
                    className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11.5px] text-[var(--ink-primary)] hover:bg-[var(--neg-bg)] hover:text-[var(--neg-ink)]"
                  >
                    {s} ×
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : section === 'appearance' ? (
        <div className="space-y-4">
          <header>
            <h1 className="text-[19px] font-semibold tracking-tight text-[var(--ink-primary)]">Appearance</h1>
            <p className="mt-1 text-[12.5px] text-[var(--ink-muted)]">Zero-blue Light Mode default and neutral charcoal Dark Mode.</p>
          </header>
          <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] divide-y divide-[var(--border-divider)]">
            <div className="flex items-center justify-between p-4">
              <div>
                <div className="text-[13px] font-medium text-[var(--ink-primary)]">Color theme</div>
                <div className="text-[11.5px] text-[var(--ink-muted)]">Currently using {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</div>
              </div>
              <button type="button" onClick={onToggleTheme} className="axiom-btn axiom-btn-secondary">
                Switch to {theme === 'dark' ? 'Light' : 'Dark'}
              </button>
            </div>
            <div className="flex items-center justify-between p-4">
              <div>
                <div className="text-[13px] font-medium text-[var(--ink-primary)]">Content density</div>
                <div className="text-[11.5px] text-[var(--ink-muted)]">Controls financial table row height and spacing</div>
              </div>
              <div className="flex rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5">
                {(['compact', 'comfortable'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onUpdatePrefs({ density: d })}
                    className={`rounded-[4px] px-2.5 py-1 text-[11.5px] font-medium capitalize ${
                      prefs.density === d
                        ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                        : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between p-4">
              <div>
                <div className="text-[13px] font-medium text-[var(--ink-primary)]">Watchlist row labels</div>
                <div className="text-[11.5px] text-[var(--ink-muted)]">Show symbol only or symbol + company name</div>
              </div>
              <select
                value={prefs.watchlistDisplayMode}
                onChange={(e) => onUpdatePrefs({ watchlistDisplayMode: e.target.value as 'symbol' | 'symbol_name' })}
                className="h-8 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px]"
              >
                <option value="symbol_name">Symbol &amp; company name</option>
                <option value="symbol">Symbol only</option>
              </select>
            </div>
            <div className="flex items-center justify-between p-4">
              <div>
                <div className="text-[13px] font-medium text-[var(--ink-primary)]">Watchlist quote metric</div>
                <div className="text-[11.5px] text-[var(--ink-muted)]">Display daily percentage only or price + percentage</div>
              </div>
              <select
                value={prefs.watchlistMetricMode}
                onChange={(e) => onUpdatePrefs({ watchlistMetricMode: e.target.value as 'pct' | 'price_pct' })}
                className="h-8 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px]"
              >
                <option value="pct">Percentage only</option>
                <option value="price_pct">Price &amp; percentage</option>
              </select>
            </div>
          </div>
        </div>
      ) : section === 'markets' ? (
        <div className="space-y-4">
          <header>
            <h1 className="text-[19px] font-semibold tracking-tight text-[var(--ink-primary)]">Market preferences</h1>
            <p className="mt-1 text-[12.5px] text-[var(--ink-muted)]">Configure default currency and sidebar benchmark ticker.</p>
          </header>
          <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] divide-y divide-[var(--border-divider)]">
            <div className="flex items-center justify-between p-4">
              <div>
                <div className="text-[13px] font-medium text-[var(--ink-primary)]">Sidebar footer benchmark</div>
                <div className="text-[11.5px] text-[var(--ink-muted)]">Shown in the market status footer</div>
              </div>
              <select
                value={prefs.marketFooterIndex}
                onChange={(e) => onUpdatePrefs({ marketFooterIndex: e.target.value as WorkspacePreferences['marketFooterIndex'] })}
                className="h-8 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px]"
              >
                <option value="NIFTY50">NIFTY 50</option>
                <option value="SENSEX">SENSEX</option>
                <option value="SP500">S&amp;P 500</option>
                <option value="BTC">Bitcoin</option>
                <option value="PORTFOLIO">Portfolio</option>
              </select>
            </div>
            <div className="flex items-center justify-between p-4">
              <div>
                <div className="text-[13px] font-medium text-[var(--ink-primary)]">Default reporting currency</div>
                <div className="text-[11.5px] text-[var(--ink-muted)]">Preferred display currency across summaries</div>
              </div>
              <select
                value={prefs.defaultCurrency}
                onChange={(e) => onUpdatePrefs({ defaultCurrency: e.target.value as 'INR' | 'USD' })}
                className="h-8 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px]"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
          </div>
        </div>
      ) : section === 'formatting' ? (
        <div className="space-y-4">
          <header>
            <h1 className="text-[19px] font-semibold tracking-tight text-[var(--ink-primary)]">Financial formatting</h1>
            <p className="mt-1 text-[12.5px] text-[var(--ink-muted)]">All numerical values use tabular monospace alignment.</p>
          </header>
          <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[13px] font-medium text-[var(--ink-primary)]">Number format</div>
                <div className="text-[11.5px] text-[var(--ink-muted)]">Example: {prefs.numberFormat === 'indian' ? '12,34,567.89' : prefs.numberFormat === 'compact' ? '1.23M' : '1,234,567.89'}</div>
              </div>
              <select
                value={prefs.numberFormat}
                onChange={(e) => onUpdatePrefs({ numberFormat: e.target.value as WorkspacePreferences['numberFormat'] })}
                className="h-8 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px]"
              >
                <option value="standard">Standard (1,234,567.89)</option>
                <option value="indian">Indian (12,34,567.89)</option>
                <option value="compact">Compact (1.23M)</option>
              </select>
            </div>
          </div>
        </div>
      ) : section === 'workspace' ? (
        <div className="space-y-4">
          <header className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h1 className="text-[19px] font-semibold tracking-tight text-[var(--ink-primary)]">Workspace &amp; layout presets</h1>
              <p className="mt-1 text-[12.5px] text-[var(--ink-muted)]">Desktop panel widths and visibility are remembered separately from mobile drawers.</p>
            </div>
            <button type="button" onClick={onResetLayout} className="axiom-btn axiom-btn-secondary">
              <RotateCcw className="h-3.5 w-3.5" />
              Reset layout
            </button>
          </header>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {(['analyst', 'investor', 'market_monitor', 'researcher', 'minimal'] as const).map((id) => {
              const p = LAYOUT_PRESETS[id];
              const active = prefs.activePresetId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onApplyPreset(id)}
                  className={`rounded-[8px] border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-[var(--ink-primary)] bg-[var(--bg-selected)]'
                      : 'border-[var(--border-divider)] bg-[var(--bg-panel)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-[var(--ink-primary)]">{p.name}</span>
                    {active ? <span className="rounded-[4px] bg-[var(--accent-solid-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-solid-ink)]">Active</span> : null}
                  </div>
                  <p className="mt-1 text-[11.5px] text-[var(--ink-muted)]">{p.description}</p>
                </button>
              );
            })}
          </div>

          <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] p-4">
            <div className="text-[13px] font-medium text-[var(--ink-primary)]">Save current layout</div>
            <div className="mt-2 flex gap-2">
              <input
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="e.g. Wide Earnings Review"
                className="h-8 flex-1 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!presetName.trim()) return;
                  onSaveCustomPreset(presetName);
                  setPresetName('');
                  setFeedback('Custom layout saved.');
                }}
                className="axiom-btn axiom-btn-primary"
              >
                Save layout
              </button>
            </div>
            {prefs.customPresets.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {prefs.customPresets.map((cp) => (
                  <button
                    key={cp.id}
                    type="button"
                    onClick={() => onApplyCustomPreset(cp.id)}
                    className="axiom-btn axiom-btn-secondary"
                  >
                    {cp.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : section === 'shortcuts' ? (
        <div className="space-y-4">
          <header>
            <h1 className="text-[19px] font-semibold tracking-tight text-[var(--ink-primary)]">Keyboard shortcuts</h1>
            <p className="mt-1 text-[12.5px] text-[var(--ink-muted)]">Shortcuts pause automatically when typing in inputs, tables, or research notes.</p>
          </header>
          <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] divide-y divide-[var(--border-divider)] text-[12.5px]">
            {[
              ['Open command palette', `${modKeyLabel()} + K`],
              ['Quick search', '/'],
              ['Exit Focus Mode / close modal', 'Escape'],
              ['Navigate table cells (Prices & Financials)', 'Arrow keys'],
              ['Extend range selection (Prices & Financials)', 'Shift + Arrow / Shift + Click'],
              ['Copy selected cells as TSV (Prices & Financials)', `${modKeyLabel()} + C`],
              ['Edit Forecast cell override (Forecast tab)', 'Click cell'],
              ['Resize panel splitter', 'Arrow Left / Right (focused)'],
            ].map(([label, keys]) => (
              <div key={label} className="flex items-center justify-between px-4 py-2.5">
                <span className="text-[var(--ink-primary)]">{label}</span>
                <kbd className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-secondary)]">
                  {keys}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      ) : section === 'data' ? (
        <div className="space-y-4">
          <header>
            <h1 className="text-[19px] font-semibold tracking-tight text-[var(--ink-primary)]">Data management</h1>
            <p className="mt-1 text-[12.5px] text-[var(--ink-muted)]">All research notes, models, watchlists, and portfolios stay local on this device.</p>
          </header>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {[
              ['Custom watchlists', stats.watchlists],
              ['Smart watchlists', stats.smartWatchlists],
              ['Research notes', stats.notes],
              ['Saved models', stats.savedModels],
              ['Custom tickers', stats.customTickers],
              ['Forecast overrides', stats.overrides],
            ].map(([label, count]) => (
              <div key={String(label)} className="rounded-[7px] border border-[var(--border-divider)] bg-[var(--bg-panel)] p-3">
                <div className="text-[11px] text-[var(--ink-muted)]">{label}</div>
                <div className="mt-1 font-mono text-[18px] font-semibold tabular-nums text-[var(--ink-primary)]">{count}</div>
              </div>
            ))}
          </div>

          <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] p-4 space-y-3">
            <div>
              <div className="text-[13px] font-medium text-[var(--ink-primary)]">Workspace backup &amp; restore</div>
              <p className="text-[11.5px] text-[var(--ink-muted)]">Includes watchlists, smart lists, research profiles, saved valuation models, notes, folders, templates, activity log, and layout preferences.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    `axiom-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`,
                    onExportBackup(),
                    'application/json',
                  );
                  setFeedback('Backup file downloaded.');
                }}
                className="axiom-btn axiom-btn-primary"
              >
                <Download className="h-3.5 w-3.5" />
                Export workspace backup (.json)
              </button>
              <button type="button" onClick={() => fileRef.current?.click()} className="axiom-btn axiom-btn-secondary">
                <Upload className="h-3.5 w-3.5" />
                Restore backup
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  void handleImportFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          <div className="rounded-[8px] border border-[var(--neg-border)] bg-[var(--bg-panel)] p-4">
            <div className="text-[13px] font-medium text-[var(--neg-ink)]">Reset local workspace</div>
            <p className="mt-1 text-[11.5px] text-[var(--ink-muted)]">Clears saved assumptions, overrides, watchlists, notes, and custom tickers stored in this browser. Does not affect exported backups.</p>
            {!confirmReset ? (
              <button type="button" onClick={() => setConfirmReset(true)} className="axiom-btn axiom-btn-danger mt-3">
                <RotateCcw className="h-3.5 w-3.5" />
                Reset terminal data
              </button>
            ) : (
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetAll();
                    setConfirmReset(false);
                    setFeedback('Local terminal data reset.');
                  }}
                  className="axiom-btn axiom-btn-danger"
                >
                  Confirm full reset
                </button>
                <button type="button" onClick={() => setConfirmReset(false)} className="axiom-btn axiom-btn-secondary">
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <header>
            <h1 className="text-[19px] font-semibold tracking-tight text-[var(--ink-primary)]">About AXIOM</h1>
            <p className="mt-1 text-[12.5px] text-[var(--ink-muted)]">Multi-Asset Valuation &amp; Personal Research Terminal</p>
          </header>
          <div className="rounded-[8px] border border-[var(--border-divider)] bg-[var(--bg-panel)] p-4 space-y-2 text-[12.5px]">
            <div className="flex justify-between"><span className="text-[var(--ink-muted)]">Version</span><span className="font-mono font-semibold text-[var(--ink-primary)]">{APP_VERSION_LABEL}</span></div>
            <div className="flex justify-between"><span className="text-[var(--ink-muted)]">Architecture</span><span className="text-[var(--ink-primary)]">Local-first, zero-cost deterministic engines</span></div>
            <div className="flex justify-between"><span className="text-[var(--ink-muted)]">Privacy</span><span className="text-[var(--ink-primary)]">Private notes, models &amp; ledgers stay on-device</span></div>
            <div className="flex justify-between"><span className="text-[var(--ink-muted)]">Valuation Engines</span><span className="text-[var(--ink-primary)]">FCFF DCF, Residual Income, Crypto Scenarios, SIP</span></div>
          </div>
        </div>
      )}
    </div>
  );
}
