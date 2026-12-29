import { useCallback, useEffect, useRef, useState } from 'react';
import { buildWorkspaceBackup, parseWorkspaceBackup } from './backup';
import {
  broadcastResearchChange,
  idbClearAllResearch,
  idbDelete,
  idbGetAll,
  idbPut,
  idbReplaceAll,
  subscribeResearchChanges,
} from './idb';
import {
  clampInspectorWidth,
  clampSecondaryWidth,
  createDefaultWorkspacePrefs,
  LAYOUT_PRESETS,
  loadWorkspacePrefs,
  saveWorkspacePrefs,
} from './layout';
import {
  createNoteFolder,
  createResearchNote,
  duplicateResearchNote,
  restoreNoteRevision,
  updateNoteWithRevision,
} from './notes';
import {
  appendActivityDeduped,
  appendModelVersion,
  createActivityEvent,
  createEmptyResearchProfile,
  createSavedValuationModel,
} from './research';
import {
  createSmartWatchlistFromTemplate,
  loadSmartWatchlists,
  saveSmartWatchlists,
  type SmartTemplateDef,
} from './smartWatchlists';
import type {
  ActivityEventCategory,
  ActivityTimelineEvent,
  CustomLayoutPreset,
  CustomWatchlist,
  DesktopLayoutState,
  LayoutPresetId,
  NoteColorLabel,
  NoteFolder,
  NoteLinkRef,
  NoteTemplate,
  ResearchNote,
  ResearchProfile,
  SavedValuationModel,
  SmartWatchlist,
  WatchlistInstrumentRef,
  WorkspacePreferences,
} from './types';
import {
  addInstrumentToWatchlist,
  canonicalInstrumentId,
  createWatchlist,
  dedupeInstrumentRefs,
  deleteWatchlist,
  duplicateWatchlist,
  loadWatchlistsState,
  makeId,
  moveInstrumentBetweenWatchlists,
  removeInstrumentFromWatchlist,
  renameWatchlist,
  reorderInstrumentInWatchlist,
  reorderWatchlists,
  saveWatchlistsState,
  updateInstrumentNoteInWatchlist,
} from './watchlists';
import type {
  AssetWorkspace,
  DcfAssumptions,
  ScheduleOverrides,
  TickerProfile,
  ValuationResult,
  WaccInputs,
} from '../types/valuation';

export interface WorkspaceMigrationSeed {
  inItems: WatchlistInstrumentRef[];
  globalItems: WatchlistInstrumentRef[];
  mfItems: WatchlistInstrumentRef[];
  cryptoItems: WatchlistInstrumentRef[];
}

export function useWorkspaceStore(migrationSeed: WorkspaceMigrationSeed) {
  const initialWatchlists = useRef(loadWatchlistsState(migrationSeed)).current;
  const [favorites, setFavorites] = useState<WatchlistInstrumentRef[]>(
    initialWatchlists.favorites,
  );
  const [watchlists, setWatchlists] = useState<CustomWatchlist[]>(
    initialWatchlists.watchlists,
  );
  const [activeWatchlistId, setActiveWatchlistId] = useState<string | null>(
    initialWatchlists.watchlists[0]?.id || null,
  );
  const [smartWatchlists, setSmartWatchlists] = useState<SmartWatchlist[]>(() =>
    loadSmartWatchlists(),
  );
  const [prefs, setPrefs] = useState<WorkspacePreferences>(() => loadWorkspacePrefs());

  const [notes, setNotes] = useState<ResearchNote[]>([]);
  const [folders, setFolders] = useState<NoteFolder[]>([]);
  const [customTemplates, setCustomTemplates] = useState<NoteTemplate[]>([]);
  const [profiles, setProfiles] = useState<Record<string, ResearchProfile>>({});
  const [savedModels, setSavedModels] = useState<SavedValuationModel[]>([]);
  const [activity, setActivity] = useState<ActivityTimelineEvent[]>([]);
  const [conflictNoteId, setConflictNoteId] = useState<string | null>(null);
  const [loadedIdb, setLoadedIdb] = useState(false);

  // Hydrate IndexedDB stores
  const reloadFromIdb = useCallback(async () => {
    const [n, f, t, p, m, a] = await Promise.all([
      idbGetAll('notes'),
      idbGetAll('folders'),
      idbGetAll('templates'),
      idbGetAll('researchProfiles'),
      idbGetAll('savedModels'),
      idbGetAll('activity'),
    ]);
    setNotes(n.sort((x, y) => Date.parse(y.updatedAt) - Date.parse(x.updatedAt)));
    setFolders(f.sort((x, y) => x.order - y.order));
    setCustomTemplates(t);
    const profileMap: Record<string, ResearchProfile> = {};
    for (const item of p) profileMap[item.instrumentId] = item;
    setProfiles(profileMap);
    setSavedModels(m.sort((x, y) => Date.parse(y.updatedAt) - Date.parse(x.updatedAt)));
    setActivity(a.sort((x, y) => Date.parse(bTime(y)) - Date.parse(bTime(x))));
    setLoadedIdb(true);
  }, []);

  useEffect(() => {
    void reloadFromIdb();
    const unsub = subscribeResearchChanges((ev) => {
      if (ev.store === 'notes' && ev.itemId) {
        setConflictNoteId(ev.itemId);
      }
      void reloadFromIdb();
    });
    return unsub;
  }, [reloadFromIdb]);

  // Persist localStorage slices
  useEffect(() => {
    saveWatchlistsState({ version: 1, favorites, watchlists });
  }, [favorites, watchlists]);

  useEffect(() => {
    saveSmartWatchlists(smartWatchlists);
  }, [smartWatchlists]);

  useEffect(() => {
    saveWorkspacePrefs(prefs);
  }, [prefs]);

  // Activity logger (deduplicated)
  const logActivity = useCallback(
    (params: {
      instrumentId: string;
      category: ActivityEventCategory;
      title: string;
      detail?: string;
      source?: 'personal' | 'market';
      dedupKey?: string;
      linkTarget?: ActivityTimelineEvent['linkTarget'];
    }) => {
      const event = createActivityEvent(params);
      setActivity((prev) => {
        const next = appendActivityDeduped(prev, event);
        if (next !== prev) {
          void idbPut('activity', event);
          broadcastResearchChange('activity', event.id);
        }
        return next;
      });
    },
    [],
  );

  // Preferences & Layout actions
  const updatePrefs = useCallback((patch: Partial<WorkspacePreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateDesktopLayout = useCallback((patch: Partial<DesktopLayoutState>) => {
    setPrefs((prev) => ({
      ...prev,
      activePresetId: 'custom',
      desktop: {
        ...prev.desktop,
        ...patch,
        secondarySidebarWidth:
          patch.secondarySidebarWidth !== undefined
            ? clampSecondaryWidth(patch.secondarySidebarWidth)
            : prev.desktop.secondarySidebarWidth,
        inspectorWidth:
          patch.inspectorWidth !== undefined
            ? clampInspectorWidth(patch.inspectorWidth)
            : prev.desktop.inspectorWidth,
      },
    }));
  }, []);

  const applyLayoutPreset = useCallback((presetId: Exclude<LayoutPresetId, 'custom'>) => {
    const preset = LAYOUT_PRESETS[presetId];
    if (!preset) return;
    setPrefs((prev) => ({
      ...prev,
      activePresetId: presetId,
      desktop: {
        ...preset.desktop,
        sidebarGroups: preset.desktop.sidebarGroups.map((g) => ({ ...g })),
      },
    }));
  }, []);

  const saveCustomLayoutPreset = useCallback((name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setPrefs((prev) => {
      const preset: CustomLayoutPreset = {
        id: makeId('lay'),
        name: clean,
        layout: {
          ...prev.desktop,
          sidebarGroups: prev.desktop.sidebarGroups.map((g) => ({ ...g })),
        },
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        activePresetId: 'custom',
        customPresets: [...prev.customPresets, preset],
      };
    });
  }, []);

  const applyCustomLayoutPreset = useCallback((id: string) => {
    setPrefs((prev) => {
      const found = prev.customPresets.find((p) => p.id === id);
      if (!found) return prev;
      return {
        ...prev,
        activePresetId: 'custom',
        desktop: {
          ...found.layout,
          secondarySidebarWidth: clampSecondaryWidth(found.layout.secondarySidebarWidth),
          inspectorWidth: clampInspectorWidth(found.layout.inspectorWidth),
        },
      };
    });
  }, []);

  const resetLayout = useCallback(() => {
    const def = createDefaultWorkspacePrefs();
    setPrefs((prev) => ({
      ...prev,
      activePresetId: 'analyst',
      desktop: def.desktop,
      expandedSidebarGroups: {},
    }));
  }, []);

  const recordRecentInstrument = useCallback((instrumentId: string) => {
    const key = canonicalInstrumentId(instrumentId);
    setPrefs((prev) => {
      const next = [key, ...prev.recentInstrumentIds.filter((x) => x !== key)].slice(0, 16);
      return { ...prev, recentInstrumentIds: next };
    });
  }, []);

  const recordRecentCommand = useCallback((cmd: string) => {
    setPrefs((prev) => ({
      ...prev,
      recentCommands: [cmd, ...prev.recentCommands.filter((c) => c !== cmd)].slice(0, 10),
    }));
  }, []);

  // Favorites & Custom Watchlists
  const toggleFavorite = useCallback(
    (item: WatchlistInstrumentRef) => {
      const key = canonicalInstrumentId(item.id);
      setFavorites((prev) => {
        const exists = prev.some((x) => canonicalInstrumentId(x.id) === key);
        if (exists) {
          return prev.filter((x) => canonicalInstrumentId(x.id) !== key);
        }
        return dedupeInstrumentRefs([{ ...item, id: key }, ...prev]);
      });
    },
    [],
  );

  const isFavorite = useCallback(
    (instrumentId: string) => {
      const key = canonicalInstrumentId(instrumentId);
      return favorites.some((f) => canonicalInstrumentId(f.id) === key);
    },
    [favorites],
  );

  const createNamedWatchlist = useCallback(
    (name: string, options?: { description?: string; icon?: string; items?: WatchlistInstrumentRef[] }) => {
      const wl = createWatchlist(name, { ...options, order: watchlists.length });
      setWatchlists((prev) => [...prev, wl]);
      setActiveWatchlistId(wl.id);
      return wl;
    },
    [watchlists.length],
  );

  const editWatchlist = useCallback(
    (id: string, name: string, description?: string, icon?: string) => {
      setWatchlists((prev) => renameWatchlist(prev, id, name, description, icon));
    },
    [],
  );

  const cloneWatchlist = useCallback((id: string) => {
    setWatchlists((prev) => duplicateWatchlist(prev, id));
  }, []);

  const removeWatchlist = useCallback((id: string) => {
    setWatchlists((prev) => deleteWatchlist(prev, id));
    setActiveWatchlistId((prev) => (prev === id ? null : prev));
  }, []);

  const toggleWatchlistCollapsed = useCallback((id: string) => {
    setWatchlists((prev) =>
      prev.map((w) => (w.id === id ? { ...w, collapsed: !w.collapsed } : w)),
    );
  }, []);

  const toggleWatchlistPinned = useCallback((id: string) => {
    setWatchlists((prev) =>
      prev.map((w) => (w.id === id ? { ...w, pinned: !w.pinned } : w)),
    );
  }, []);

  const reorderWatchlistList = useCallback((fromIdx: number, toIdx: number) => {
    setWatchlists((prev) => reorderWatchlists(prev, fromIdx, toIdx));
  }, []);

  const addToWatchlist = useCallback(
    (watchlistId: string, item: WatchlistInstrumentRef) => {
      setWatchlists((prev) => addInstrumentToWatchlist(prev, watchlistId, item));
      const wlName = watchlists.find((w) => w.id === watchlistId)?.name || 'watchlist';
      logActivity({
        instrumentId: item.id,
        category: 'watchlist',
        title: `Added to ${wlName}`,
        detail: `${item.symbol} added to custom watchlist`,
        dedupKey: `wl_add_${watchlistId}_${new Date().toISOString().slice(0, 10)}`,
        linkTarget: { kind: 'watchlist', id: watchlistId },
      });
    },
    [logActivity, watchlists],
  );

  const removeFromWatchlist = useCallback(
    (watchlistId: string, instrumentId: string) => {
      setWatchlists((prev) => removeInstrumentFromWatchlist(prev, watchlistId, instrumentId));
      const wlName = watchlists.find((w) => w.id === watchlistId)?.name || 'watchlist';
      logActivity({
        instrumentId,
        category: 'watchlist',
        title: `Removed from ${wlName}`,
        dedupKey: `wl_rm_${watchlistId}_${Date.now()}`,
      });
    },
    [logActivity, watchlists],
  );

  const moveBetweenWatchlists = useCallback(
    (fromId: string, toId: string, instrumentId: string) => {
      setWatchlists((prev) => moveInstrumentBetweenWatchlists(prev, fromId, toId, instrumentId));
    },
    [],
  );

  const reorderInsideWatchlist = useCallback(
    (watchlistId: string, fromIdx: number, toIdx: number) => {
      setWatchlists((prev) => reorderInstrumentInWatchlist(prev, watchlistId, fromIdx, toIdx));
    },
    [],
  );

  const setWatchlistItemNote = useCallback(
    (watchlistId: string, instrumentId: string, note: string) => {
      setWatchlists((prev) =>
        updateInstrumentNoteInWatchlist(prev, watchlistId, instrumentId, note),
      );
    },
    [],
  );

  const importWatchlistObject = useCallback((wl: CustomWatchlist) => {
    setWatchlists((prev) => [...prev, { ...wl, order: prev.length }]);
  }, []);

  // Smart Watchlists
  const addSmartWatchlistFromTemplate = useCallback(
    (template: SmartTemplateDef) => {
      const swl = createSmartWatchlistFromTemplate(template, smartWatchlists.length);
      setSmartWatchlists((prev) => [...prev, swl]);
      return swl;
    },
    [smartWatchlists.length],
  );

  const saveSmartWatchlist = useCallback((swl: SmartWatchlist) => {
    setSmartWatchlists((prev) => {
      const exists = prev.some((x) => x.id === swl.id);
      if (exists) return prev.map((x) => (x.id === swl.id ? swl : x));
      return [...prev, { ...swl, order: prev.length }];
    });
  }, []);

  const removeSmartWatchlist = useCallback((id: string) => {
    setSmartWatchlists((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const toggleSmartWatchlistCollapsed = useCallback((id: string) => {
    setSmartWatchlists((prev) =>
      prev.map((w) => (w.id === id ? { ...w, collapsed: !w.collapsed } : w)),
    );
  }, []);

  // Personal Research Profile
  const getResearchProfile = useCallback(
    (instrumentId: string): ResearchProfile | undefined =>
      profiles[canonicalInstrumentId(instrumentId)],
    [profiles],
  );

  const saveResearchProfile = useCallback(
    (
      instrumentId: string,
      symbol: string,
      name: string,
      assetClass: AssetWorkspace,
      patch: Partial<ResearchProfile>,
    ) => {
      const key = canonicalInstrumentId(instrumentId);
      const prev = profiles[key] || createEmptyResearchProfile(key, symbol, name, assetClass);
      const next: ResearchProfile = {
        ...prev,
        ...patch,
        instrumentId: key,
        symbol,
        name,
        assetClass,
        updatedAt: new Date().toISOString(),
      };
      setProfiles((all) => ({ ...all, [key]: next }));
      void idbPut('researchProfiles', next);
      broadcastResearchChange('researchProfiles', key);

      if (patch.status !== undefined && patch.status !== prev.status) {
        logActivity({
          instrumentId: key,
          category: 'research',
          title: `Status changed to ${patch.status}`,
          detail: `Previous: ${prev.status}`,
        });
      }
      if (patch.conviction !== undefined && patch.conviction !== prev.conviction) {
        logActivity({
          instrumentId: key,
          category: 'research',
          title: `Conviction set to ${patch.conviction ?? 'Unset'}/5`,
          detail: prev.conviction ? `Previous: ${prev.conviction}/5` : undefined,
        });
      }
      if (patch.thesis !== undefined && patch.thesis !== prev.thesis && patch.thesis.trim()) {
        logActivity({
          instrumentId: key,
          category: 'research',
          title: 'Updated investment thesis',
          detail: patch.thesis.slice(0, 120),
          dedupKey: `thesis_${new Date().toISOString().slice(0, 13)}`,
        });
      }
      if (patch.targetEntryPrice !== undefined && patch.targetEntryPrice !== prev.targetEntryPrice) {
        logActivity({
          instrumentId: key,
          category: 'research',
          title: `Updated target entry price`,
          detail: patch.targetEntryPrice !== null ? `${patch.targetEntryPrice}` : 'Cleared',
        });
      }
      if (patch.nextReviewDate !== undefined && patch.nextReviewDate !== prev.nextReviewDate) {
        logActivity({
          instrumentId: key,
          category: 'review',
          title: patch.nextReviewDate ? `Scheduled review for ${patch.nextReviewDate}` : 'Cleared review date',
          linkTarget: { kind: 'calendar', id: key },
        });
      }
      return next;
    },
    [logActivity, profiles],
  );

  // Saved Valuation Models
  const saveNewModel = useCallback(
    (params: {
      ticker: TickerProfile;
      name: string;
      description?: string;
      assumptions: DcfAssumptions;
      waccInputs: WaccInputs;
      overrides: ScheduleOverrides;
      valuation: ValuationResult;
      isPreferred?: boolean;
    }) => {
      const model = createSavedValuationModel(params);
      setSavedModels((prev) => {
        const cleaned = params.isPreferred
          ? prev.map((m) =>
              m.instrumentId === model.instrumentId ? { ...m, isPreferred: false } : m,
            )
          : prev;
        return [model, ...cleaned];
      });
      void idbPut('savedModels', model);
      broadcastResearchChange('savedModels', model.id);
      logActivity({
        instrumentId: model.instrumentId,
        category: 'valuation',
        title: `Saved model "${model.name}"`,
        detail: `Fair value ${model.currencySymbol}${model.calculatedFairValue.toFixed(2)} (${model.impliedUpsidePct >= 0 ? '+' : ''}${model.impliedUpsidePct.toFixed(1)}%)`,
        linkTarget: { kind: 'model', id: model.id },
      });
      return model;
    },
    [logActivity],
  );

  const updateModelNewVersion = useCallback(
    (
      modelId: string,
      params: {
        assumptions: DcfAssumptions;
        waccInputs: WaccInputs;
        overrides: ScheduleOverrides;
        valuation: ValuationResult;
        spotPrice: number;
        note?: string;
      },
    ) => {
      setSavedModels((prev) =>
        prev.map((m) => {
          if (m.id !== modelId) return m;
          const next = appendModelVersion(m, params);
          void idbPut('savedModels', next);
          broadcastResearchChange('savedModels', next.id);
          logActivity({
            instrumentId: next.instrumentId,
            category: 'valuation',
            title: `Updated "${next.name}" (v${next.versions.length})`,
            detail: `Fair value ${next.currencySymbol}${next.calculatedFairValue.toFixed(2)}`,
            linkTarget: { kind: 'model', id: next.id },
          });
          return next;
        }),
      );
    },
    [logActivity],
  );

  const renameSavedModel = useCallback((modelId: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setSavedModels((prev) =>
      prev.map((m) => {
        if (m.id !== modelId) return m;
        const next = { ...m, name: clean, updatedAt: new Date().toISOString() };
        void idbPut('savedModels', next);
        return next;
      }),
    );
  }, []);

  const duplicateSavedModel = useCallback((modelId: string) => {
    const src = savedModels.find((m) => m.id === modelId);
    if (!src) return;
    const now = new Date().toISOString();
    const copy: SavedValuationModel = {
      ...src,
      id: makeId('mdl'),
      name: `${src.name} (Copy)`,
      isPreferred: false,
      createdAt: now,
      updatedAt: now,
    };
    setSavedModels((prev) => [copy, ...prev]);
    void idbPut('savedModels', copy);
  }, [savedModels]);

  const setPreferredModel = useCallback((modelId: string) => {
    const target = savedModels.find((m) => m.id === modelId);
    if (!target) return;
    setSavedModels((prev) =>
      prev.map((m) => {
        if (m.instrumentId !== target.instrumentId) return m;
        const next = { ...m, isPreferred: m.id === modelId };
        if (next.isPreferred !== m.isPreferred) void idbPut('savedModels', next);
        return next;
      }),
    );
  }, [savedModels]);

  const toggleArchiveModel = useCallback((modelId: string) => {
    setSavedModels((prev) =>
      prev.map((m) => {
        if (m.id !== modelId) return m;
        const next = { ...m, archived: !m.archived, updatedAt: new Date().toISOString() };
        void idbPut('savedModels', next);
        return next;
      }),
    );
  }, []);

  const deleteSavedModel = useCallback((modelId: string) => {
    setSavedModels((prev) => prev.filter((m) => m.id !== modelId));
    void idbDelete('savedModels', modelId);
  }, []);

  // Notes & Folders
  const createNote = useCallback(
    (params?: {
      title?: string;
      html?: string;
      folderId?: string | null;
      tags?: string[];
      colorLabel?: NoteColorLabel;
      links?: NoteLinkRef[];
      template?: NoteTemplate;
    }) => {
      const note = createResearchNote(params);
      setNotes((prev) => [note, ...prev]);
      void idbPut('notes', note);
      broadcastResearchChange('notes', note.id);
      const instLink = note.links.find((l) => l.kind === 'instrument');
      if (instLink) {
        logActivity({
          instrumentId: instLink.id,
          category: 'note',
          title: `Created note "${note.title}"`,
          linkTarget: { kind: 'note', id: note.id },
        });
      }
      return note;
    },
    [logActivity],
  );

  const updateNote = useCallback(
    (
      id: string,
      patch: Partial<Pick<ResearchNote, 'title' | 'html' | 'folderId' | 'tags' | 'colorLabel' | 'pinned' | 'favorite' | 'archived' | 'trashedAt' | 'links'>>,
      forceRevision = false,
    ) => {
      setNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const next = updateNoteWithRevision(n, patch, forceRevision);
          void idbPut('notes', next);
          broadcastResearchChange('notes', next.id);
          return next;
        }),
      );
      setConflictNoteId((cur) => (cur === id ? null : cur));
    },
    [],
  );

  const duplicateNote = useCallback((id: string) => {
    const src = notes.find((n) => n.id === id);
    if (!src) return null;
    const copy = duplicateResearchNote(src);
    setNotes((prev) => [copy, ...prev]);
    void idbPut('notes', copy);
    return copy;
  }, [notes]);

  const restoreNoteRev = useCallback((noteId: string, revId: string) => {
    setNotes((prev) =>
      prev.map((n) => {
        if (n.id !== noteId) return n;
        const next = restoreNoteRevision(n, revId);
        void idbPut('notes', next);
        return next;
      }),
    );
  }, []);

  const trashNote = useCallback((id: string) => {
    updateNote(id, { trashedAt: new Date().toISOString(), pinned: false });
  }, [updateNote]);

  const restoreTrashedNote = useCallback((id: string) => {
    updateNote(id, { trashedAt: null });
  }, [updateNote]);

  const deleteNotePermanently = useCallback((id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    void idbDelete('notes', id);
  }, []);

  const addFolder = useCallback((name: string, parentId: string | null = null) => {
    const folder = createNoteFolder(name, parentId, folders.length);
    setFolders((prev) => [...prev, folder]);
    void idbPut('folders', folder);
    return folder;
  }, [folders.length]);

  const renameFolder = useCallback((id: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setFolders((prev) =>
      prev.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, name: clean };
        void idbPut('folders', next);
        return next;
      }),
    );
  }, []);

  const deleteFolder = useCallback((id: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== id && f.parentId !== id));
    void idbDelete('folders', id);
    setNotes((prev) =>
      prev.map((n) => {
        if (n.folderId !== id) return n;
        const next = { ...n, folderId: null };
        void idbPut('notes', next);
        return next;
      }),
    );
  }, []);

  const saveCustomTemplate = useCallback((tpl: Omit<NoteTemplate, 'id' | 'isBuiltIn'>) => {
    const created: NoteTemplate = {
      ...tpl,
      id: makeId('tpl'),
      isBuiltIn: false,
    };
    setCustomTemplates((prev) => [...prev, created]);
    void idbPut('templates', created);
    return created;
  }, []);

  // Backup / Restore / Clear
  const exportFullBackupJson = useCallback(() => {
    const backup = buildWorkspaceBackup({
      favorites,
      watchlists,
      smartWatchlists,
      researchProfiles: Object.values(profiles),
      savedModels,
      notes,
      folders,
      customTemplates,
      activityEvents: activity,
      preferences: prefs,
    });
    return JSON.stringify(backup, null, 2);
  }, [
    activity,
    customTemplates,
    favorites,
    folders,
    notes,
    prefs,
    profiles,
    savedModels,
    smartWatchlists,
    watchlists,
  ]);

  const importFullBackupJson = useCallback(async (rawJson: string) => {
    const b = parseWorkspaceBackup(rawJson);
    setFavorites(b.favorites);
    setWatchlists(b.watchlists);
    setSmartWatchlists(b.smartWatchlists);
    setPrefs(b.preferences);
    await Promise.all([
      idbReplaceAll('notes', b.notes),
      idbReplaceAll('folders', b.folders),
      idbReplaceAll('templates', b.customTemplates),
      idbReplaceAll('researchProfiles', b.researchProfiles),
      idbReplaceAll('savedModels', b.savedModels),
      idbReplaceAll('activity', b.activityEvents),
    ]);
    await reloadFromIdb();
  }, [reloadFromIdb]);

  const clearAllWorkspaceData = useCallback(async () => {
    await idbClearAllResearch();
    setNotes([]);
    setFolders([]);
    setCustomTemplates([]);
    setProfiles({});
    setSavedModels([]);
    setActivity([]);
    resetLayout();
  }, [resetLayout]);

  return {
    loadedIdb,
    prefs,
    updatePrefs,
    updateDesktopLayout,
    applyLayoutPreset,
    saveCustomLayoutPreset,
    applyCustomLayoutPreset,
    resetLayout,
    recordRecentInstrument,
    recordRecentCommand,
    favorites,
    toggleFavorite,
    isFavorite,
    watchlists,
    activeWatchlistId,
    setActiveWatchlistId,
    createNamedWatchlist,
    editWatchlist,
    cloneWatchlist,
    removeWatchlist,
    toggleWatchlistCollapsed,
    toggleWatchlistPinned,
    reorderWatchlistList,
    addToWatchlist,
    removeFromWatchlist,
    moveBetweenWatchlists,
    reorderInsideWatchlist,
    setWatchlistItemNote,
    importWatchlistObject,
    smartWatchlists,
    addSmartWatchlistFromTemplate,
    saveSmartWatchlist,
    removeSmartWatchlist,
    toggleSmartWatchlistCollapsed,
    profiles,
    getResearchProfile,
    saveResearchProfile,
    savedModels,
    saveNewModel,
    updateModelNewVersion,
    renameSavedModel,
    duplicateSavedModel,
    setPreferredModel,
    toggleArchiveModel,
    deleteSavedModel,
    notes,
    folders,
    customTemplates,
    conflictNoteId,
    clearConflictNote: () => setConflictNoteId(null),
    createNote,
    updateNote,
    duplicateNote,
    restoreNoteRev,
    trashNote,
    restoreTrashedNote,
    deleteNotePermanently,
    addFolder,
    renameFolder,
    deleteFolder,
    saveCustomTemplate,
    activity,
    logActivity,
    exportFullBackupJson,
    importFullBackupJson,
    clearAllWorkspaceData,
  };
}

function bTime(e: ActivityTimelineEvent): string {
  return e.timestamp || '1970-01-01T00:00:00Z';
}
