import {
  Bell,
  BriefcaseBusiness,
  Calculator,
  CalendarDays,
  Command,
  Download,
  ListPlus,
  Loader2,
  Maximize2,
  Moon,
  NotebookPen,
  Search,
  Settings,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { searchMutualFunds, searchTickers } from '../../services/api';
import type { GlobalLiveMatch, GlobalSavedAsset } from '../GlobalSearchModal';
import type {
  CustomWatchlist,
  ResearchNote,
  SavedValuationModel,
} from '../../workspace/types';
import { InstrumentLogo } from './InstrumentLogo';

export interface CommandPaletteAction {
  id: string;
  command: string;
  label: string;
  description: string;
  shortcut?: string;
  icon: typeof Command;
  run: () => void;
}

interface GlobalCommandPaletteProps {
  open: boolean;
  onClose: () => void;
  savedAssets: GlobalSavedAsset[];
  watchlists: CustomWatchlist[];
  notes: ResearchNote[];
  savedModels: SavedValuationModel[];
  recentCommands: string[];
  onRecordCommand: (cmd: string) => void;
  onSelectSavedAsset: (asset: GlobalSavedAsset) => void;
  onSelectLiveAsset: (match: GlobalLiveMatch) => Promise<void>;
  onSelectWatchlist: (wl: CustomWatchlist) => void;
  onSelectNote: (note: ResearchNote) => void;
  onSelectModel: (model: SavedValuationModel) => void;
  commands: CommandPaletteAction[];
}

export function GlobalCommandPalette({
  open,
  onClose,
  savedAssets,
  watchlists,
  notes,
  savedModels,
  recentCommands,
  onRecordCommand,
  onSelectSavedAsset,
  onSelectLiveAsset,
  onSelectWatchlist,
  onSelectNote,
  onSelectModel,
  commands,
}: GlobalCommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [liveMatches, setLiveMatches] = useState<GlobalLiveMatch[]>([]);
  const [loadingLive, setLoadingLive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIdx(0);
    setLiveMatches([]);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  // Debounced live market lookup when query doesn't start with '/'
  useEffect(() => {
    if (!open) return;
    const clean = query.trim();
    if (clean.length < 2 || clean.startsWith('/')) {
      setLiveMatches([]);
      setLoadingLive(false);
      return;
    }
    let cancelled = false;
    setLoadingLive(true);
    const timer = window.setTimeout(async () => {
      try {
        const [inRes, glRes, crRes, mfRes] = await Promise.allSettled([
          searchTickers(clean, { scope: 'in' }),
          searchTickers(clean, { scope: 'global' }),
          searchTickers(clean, { scope: 'crypto' }),
          searchMutualFunds(clean),
        ]);
        if (cancelled) return;
        const out: GlobalLiveMatch[] = [];
        const savedKeys = new Set(savedAssets.map((a) => a.id.toUpperCase()));
        const pushQuotes = (
          res: PromiseSettledResult<Array<{ symbol: string; name: string; exchange: string }>>,
          ws: GlobalLiveMatch['workspace'],
          badge: string,
        ) => {
          if (res.status !== 'fulfilled') return;
          for (const q of res.value.slice(0, 3)) {
            if (savedKeys.has(q.symbol.toUpperCase())) continue;
            out.push({
              id: q.symbol,
              symbol: q.symbol,
              name: q.name,
              workspace: ws,
              badge: q.exchange || badge,
              sublabel: badge,
              source: 'yahoo',
            });
          }
        };
        pushQuotes(inRes, 'indian_stocks', 'NSE/BSE');
        pushQuotes(glRes, 'global_stocks', 'GLOBAL');
        pushQuotes(crRes, 'crypto', 'CRYPTO');
        if (mfRes.status === 'fulfilled') {
          for (const m of mfRes.value.slice(0, 3)) {
            if (savedKeys.has(m.id.toUpperCase())) continue;
            out.push({
              id: m.id,
              symbol: m.symbol,
              name: m.name,
              workspace: 'mutual_funds',
              badge: m.plan.toUpperCase(),
              sublabel: m.sublabel,
              source: m.source,
            });
          }
        }
        setLiveMatches(out);
      } finally {
        if (!cancelled) setLoadingLive(false);
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, savedAssets]);

  const flatResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    const isCmdMode = q.startsWith('/');
    const items: Array<{
      id: string;
      group: string;
      title: string;
      subtitle: string;
      right?: string;
      icon?: typeof Command;
      asset?: GlobalSavedAsset;
      run: () => void;
    }> = [];

    // Commands
    const matchedCmds = commands.filter((c) => {
      if (!q) return recentCommands.includes(c.command) || items.length < 6;
      const needle = isCmdMode ? q.slice(1) : q;
      if (!needle) return true;
      return (
        c.command.toLowerCase().includes(needle) ||
        c.label.toLowerCase().includes(needle) ||
        c.description.toLowerCase().includes(needle)
      );
    });

    if (isCmdMode) {
      for (const c of matchedCmds) {
        items.push({
          id: `cmd_${c.id}`,
          group: 'Commands',
          title: `${c.command}  ·  ${c.label}`,
          subtitle: c.description,
          right: c.shortcut,
          icon: c.icon,
          run: () => {
            onRecordCommand(c.command);
            c.run();
            onClose();
          },
        });
      }
      return items;
    }

    // Instruments
    const matchedAssets = savedAssets
      .filter((a) => {
        if (!q) return true;
        return (
          a.symbol.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q) ||
          a.sublabel.toLowerCase().includes(q)
        );
      })
      .slice(0, q ? 8 : 5);
    for (const a of matchedAssets) {
      items.push({
        id: `asset_${a.workspace}_${a.id}`,
        group: 'Instruments',
        title: a.symbol,
        subtitle: `${a.name} · ${a.badge}`,
        right: a.priceText,
        asset: a,
        run: () => {
          onSelectSavedAsset(a);
          onClose();
        },
      });
    }

    // Watchlists
    const matchedWls = watchlists
      .filter((w) => !q || w.name.toLowerCase().includes(q) || (w.description || '').toLowerCase().includes(q))
      .slice(0, q ? 4 : 2);
    for (const w of matchedWls) {
      items.push({
        id: `wl_${w.id}`,
        group: 'Watchlists',
        title: w.name,
        subtitle: `${w.items.length} instrument${w.items.length === 1 ? '' : 's'}`,
        icon: ListPlus,
        run: () => {
          onSelectWatchlist(w);
          onClose();
        },
      });
    }

    // Notes
    const matchedNotes = notes
      .filter((n) => !n.trashedAt && (!q || n.title.toLowerCase().includes(q) || n.plainText.toLowerCase().includes(q)))
      .slice(0, q ? 5 : 2);
    for (const n of matchedNotes) {
      items.push({
        id: `note_${n.id}`,
        group: 'Research Notes',
        title: n.title,
        subtitle: n.plainText.slice(0, 80) || 'Empty note',
        icon: NotebookPen,
        run: () => {
          onSelectNote(n);
          onClose();
        },
      });
    }

    // Saved Models
    const matchedModels = savedModels
      .filter((m) => !m.archived && (!q || m.name.toLowerCase().includes(q) || m.instrumentId.toLowerCase().includes(q)))
      .slice(0, q ? 4 : 2);
    for (const m of matchedModels) {
      items.push({
        id: `mdl_${m.id}`,
        group: 'Saved Valuation Models',
        title: `${m.name} (${m.instrumentId})`,
        subtitle: `Fair value ${m.currencySymbol}${m.calculatedFairValue.toFixed(2)}`,
        icon: Calculator,
        run: () => {
          onSelectModel(m);
          onClose();
        },
      });
    }

    // Quick Commands
    for (const c of matchedCmds.slice(0, q ? 6 : 6)) {
      items.push({
        id: `cmd_${c.id}`,
        group: 'Commands',
        title: c.label,
        subtitle: `${c.command} — ${c.description}`,
        right: c.shortcut,
        icon: c.icon,
        run: () => {
          onRecordCommand(c.command);
          c.run();
          onClose();
        },
      });
    }

    // Live market matches
    for (const lm of liveMatches.slice(0, 6)) {
      items.push({
        id: `live_${lm.workspace}_${lm.id}`,
        group: 'Live Market Search',
        title: lm.symbol,
        subtitle: `${lm.name} · ${lm.badge}`,
        right: 'Add & Open',
        run: () => {
          void onSelectLiveAsset(lm).finally(onClose);
        },
      });
    }

    return items;
  }, [
    commands,
    liveMatches,
    notes,
    onClose,
    onRecordCommand,
    onSelectLiveAsset,
    onSelectModel,
    onSelectNote,
    onSelectSavedAsset,
    onSelectWatchlist,
    query,
    recentCommands,
    savedAssets,
    savedModels,
    watchlists,
  ]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(Math.max(0, flatResults.length - 1), i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && flatResults[selectedIdx]) {
        e.preventDefault();
        flatResults[selectedIdx].run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flatResults, onClose, open, selectedIdx]);

  if (!open) return null;

  const grouped = flatResults.reduce<Array<{ name: string; items: Array<{ item: (typeof flatResults)[number]; idx: number }> }>>(
    (acc, item, idx) => {
      let group = acc.find((g) => g.name === item.group);
      if (!group) {
        group = { name: item.group, items: [] };
        acc.push(group);
      }
      group.items.push({ item, idx });
      return acc;
    },
    [],
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-3 pt-[10vh] backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global command palette"
    >
      <div
        className="w-full max-w-[600px] overflow-hidden rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-12 items-center gap-2.5 border-b border-[var(--border-divider)] px-3.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search securities, notes, watchlists, models or type / for commands..."
            className="h-full flex-1 bg-transparent text-[13.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none"
          />
          {loadingLive ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--ink-muted)]" /> : null}
          <kbd className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[min(460px,62vh)] overflow-y-auto p-1.5">
          {grouped.length === 0 ? (
            <div className="py-10 text-center text-[12.5px] text-[var(--ink-muted)]">
              No matching instruments, notes, or commands.
            </div>
          ) : (
            grouped.map((g) => (
              <div key={g.name} className="mb-1.5 last:mb-0">
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                  {g.name}
                </div>
                {g.items.map(({ item, idx }) => {
                  const active = idx === selectedIdx;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={item.run}
                      className={`flex w-full items-center justify-between gap-3 rounded-[6px] px-2.5 py-2 text-left transition-colors ${
                        active ? 'bg-[var(--bg-selected)]' : 'hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {item.asset ? (
                          <InstrumentLogo
                            symbol={item.asset.symbol}
                            name={item.asset.name}
                            assetClass={item.asset.workspace}
                            size="sm"
                          />
                        ) : Icon ? (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]">
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                        ) : (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]">
                            <TrendingUp className="h-3.5 w-3.5" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-[12.5px] font-medium text-[var(--ink-primary)]">
                            {item.title}
                          </div>
                          <div className="truncate text-[11px] text-[var(--ink-muted)]">
                            {item.subtitle}
                          </div>
                        </div>
                      </div>
                      {item.right ? (
                        <span className="shrink-0 font-mono text-[11px] text-[var(--ink-muted)]">
                          {item.right}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-divider)] bg-[var(--bg-surface)] px-3 py-1.5 text-[10.5px] text-[var(--ink-muted)]">
          <span>↑↓ navigate · Enter select · Type / for commands</span>
          <div className="hidden items-center gap-2 sm:flex">
            <span>/note</span>
            <span>/watchlist</span>
            <span>/focus</span>
            <span>/theme</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export const COMMAND_ICONS = {
  Bell,
  BriefcaseBusiness,
  Calculator,
  CalendarDays,
  Download,
  ListPlus,
  Maximize2,
  Moon,
  NotebookPen,
  Settings,
  Sparkles,
};
