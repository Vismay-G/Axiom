import type { AssetWorkspace } from '../types/valuation';
import { reorderItems } from './layout';
import type { CustomWatchlist, WatchlistInstrumentRef } from './types';

export const CUSTOM_WATCHLISTS_KEY = 'axiom_custom_watchlists_v1';
export const FAVORITES_KEY = 'axiom_favorites_v1';

export interface WatchlistsStorageState {
  version: 1;
  favorites: WatchlistInstrumentRef[];
  watchlists: CustomWatchlist[];
}

export function makeId(prefix = 'wl'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function canonicalInstrumentId(id: string): string {
  return id.trim().toUpperCase();
}

export function createWatchlist(
  name: string,
  options?: {
    description?: string;
    icon?: string;
    items?: WatchlistInstrumentRef[];
    order?: number;
  },
): CustomWatchlist {
  const now = new Date().toISOString();
  return {
    id: makeId('wl'),
    name: name.trim() || 'Untitled watchlist',
    description: options?.description?.trim() || undefined,
    icon: options?.icon || undefined,
    pinned: false,
    collapsed: false,
    order: options?.order ?? 0,
    items: dedupeInstrumentRefs(options?.items || []),
    createdAt: now,
    updatedAt: now,
  };
}

export function dedupeInstrumentRefs(
  items: WatchlistInstrumentRef[],
): WatchlistInstrumentRef[] {
  const seen = new Set<string>();
  const out: WatchlistInstrumentRef[] = [];
  for (const item of items) {
    const key = canonicalInstrumentId(item.id);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ ...item, id: key });
  }
  return out;
}

export function migrateLegacyWatchlists(seed: {
  inItems: WatchlistInstrumentRef[];
  globalItems: WatchlistInstrumentRef[];
  mfItems: WatchlistInstrumentRef[];
  cryptoItems: WatchlistInstrumentRef[];
}): WatchlistsStorageState {
  const now = new Date().toISOString();
  const watchlists: CustomWatchlist[] = [];
  if (seed.inItems.length > 0) {
    watchlists.push({
      id: 'wl_migrated_in',
      name: 'Indian Equities',
      description: 'Migrated from your Indian Stocks workspace watchlist.',
      pinned: false,
      collapsed: false,
      order: 0,
      items: dedupeInstrumentRefs(seed.inItems),
      createdAt: now,
      updatedAt: now,
    });
  }
  if (seed.globalItems.length > 0) {
    watchlists.push({
      id: 'wl_migrated_global',
      name: 'Foreign Equities',
      description: 'Migrated from your Foreign Stocks workspace watchlist.',
      pinned: false,
      collapsed: true,
      order: 1,
      items: dedupeInstrumentRefs(seed.globalItems),
      createdAt: now,
      updatedAt: now,
    });
  }
  if (seed.mfItems.length > 0) {
    watchlists.push({
      id: 'wl_migrated_mf',
      name: 'Mutual Funds',
      description: 'Migrated from your Mutual Funds workspace watchlist.',
      pinned: false,
      collapsed: true,
      order: 2,
      items: dedupeInstrumentRefs(seed.mfItems),
      createdAt: now,
      updatedAt: now,
    });
  }
  if (seed.cryptoItems.length > 0) {
    watchlists.push({
      id: 'wl_migrated_crypto',
      name: 'Crypto',
      description: 'Migrated from your Crypto workspace watchlist.',
      pinned: false,
      collapsed: true,
      order: 3,
      items: dedupeInstrumentRefs(seed.cryptoItems),
      createdAt: now,
      updatedAt: now,
    });
  }

  const favorites = dedupeInstrumentRefs([
    ...seed.inItems.slice(0, 2),
    ...seed.globalItems.slice(0, 1),
  ]);

  return { version: 1, favorites, watchlists };
}

export function loadWatchlistsState(seed: {
  inItems: WatchlistInstrumentRef[];
  globalItems: WatchlistInstrumentRef[];
  mfItems: WatchlistInstrumentRef[];
  cryptoItems: WatchlistInstrumentRef[];
}): WatchlistsStorageState {
  try {
    const raw = localStorage.getItem(CUSTOM_WATCHLISTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WatchlistsStorageState>;
      const favRaw = localStorage.getItem(FAVORITES_KEY);
      const favorites = favRaw
        ? (JSON.parse(favRaw) as WatchlistInstrumentRef[])
        : Array.isArray(parsed.favorites)
          ? parsed.favorites
          : [];
      if (Array.isArray(parsed.watchlists)) {
        return {
          version: 1,
          favorites: dedupeInstrumentRefs(favorites),
          watchlists: parsed.watchlists
            .map((wl, i) => ({
              ...wl,
              order: typeof wl.order === 'number' ? wl.order : i,
              items: dedupeInstrumentRefs(Array.isArray(wl.items) ? wl.items : []),
            }))
            .sort((a, b) => a.order - b.order),
        };
      }
    }
  } catch {
    // Fall through to migration
  }
  const migrated = migrateLegacyWatchlists(seed);
  saveWatchlistsState(migrated);
  return migrated;
}

export function saveWatchlistsState(state: WatchlistsStorageState): void {
  try {
    localStorage.setItem(CUSTOM_WATCHLISTS_KEY, JSON.stringify(state));
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(state.favorites));
  } catch {
    // Ignore quota errors
  }
}

export function renameWatchlist(
  list: CustomWatchlist[],
  id: string,
  name: string,
  description?: string,
  icon?: string,
): CustomWatchlist[] {
  const clean = name.trim();
  if (!clean) return list;
  const now = new Date().toISOString();
  return list.map((wl) =>
    wl.id === id
      ? {
          ...wl,
          name: clean,
          description: description !== undefined ? description.trim() || undefined : wl.description,
          icon: icon !== undefined ? icon || undefined : wl.icon,
          updatedAt: now,
        }
      : wl,
  );
}

export function duplicateWatchlist(
  list: CustomWatchlist[],
  id: string,
): CustomWatchlist[] {
  const src = list.find((w) => w.id === id);
  if (!src) return list;
  const copy = createWatchlist(`${src.name} (Copy)`, {
    description: src.description,
    icon: src.icon,
    items: src.items.map((it) => ({ ...it })),
    order: list.length,
  });
  return [...list, copy];
}

export function deleteWatchlist(
  list: CustomWatchlist[],
  id: string,
): CustomWatchlist[] {
  return list
    .filter((w) => w.id !== id)
    .map((w, idx) => ({ ...w, order: idx }));
}

export function reorderWatchlists(
  list: CustomWatchlist[],
  fromIdx: number,
  toIdx: number,
): CustomWatchlist[] {
  return reorderItems(list, fromIdx, toIdx).map((wl, i) => ({
    ...wl,
    order: i,
  }));
}

export function addInstrumentToWatchlist(
  list: CustomWatchlist[],
  watchlistId: string,
  item: WatchlistInstrumentRef,
): CustomWatchlist[] {
  const key = canonicalInstrumentId(item.id);
  const now = new Date().toISOString();
  return list.map((wl) => {
    if (wl.id !== watchlistId) return wl;
    if (wl.items.some((x) => canonicalInstrumentId(x.id) === key)) return wl;
    return {
      ...wl,
      items: [...wl.items, { ...item, id: key, addedAt: item.addedAt || now }],
      updatedAt: now,
    };
  });
}

export function removeInstrumentFromWatchlist(
  list: CustomWatchlist[],
  watchlistId: string,
  instrumentId: string,
): CustomWatchlist[] {
  const key = canonicalInstrumentId(instrumentId);
  const now = new Date().toISOString();
  return list.map((wl) => {
    if (wl.id !== watchlistId) return wl;
    const nextItems = wl.items.filter((x) => canonicalInstrumentId(x.id) !== key);
    if (nextItems.length === wl.items.length) return wl;
    return { ...wl, items: nextItems, updatedAt: now };
  });
}

export function moveInstrumentBetweenWatchlists(
  list: CustomWatchlist[],
  fromWatchlistId: string,
  toWatchlistId: string,
  instrumentId: string,
): CustomWatchlist[] {
  if (fromWatchlistId === toWatchlistId) return list;
  const from = list.find((w) => w.id === fromWatchlistId);
  const key = canonicalInstrumentId(instrumentId);
  const found = from?.items.find((x) => canonicalInstrumentId(x.id) === key);
  if (!found) return list;
  const removed = removeInstrumentFromWatchlist(list, fromWatchlistId, key);
  return addInstrumentToWatchlist(removed, toWatchlistId, found);
}

export function reorderInstrumentInWatchlist(
  list: CustomWatchlist[],
  watchlistId: string,
  fromIdx: number,
  toIdx: number,
): CustomWatchlist[] {
  const now = new Date().toISOString();
  return list.map((wl) => {
    if (wl.id !== watchlistId) return wl;
    return { ...wl, items: reorderItems(wl.items, fromIdx, toIdx), updatedAt: now };
  });
}

export function updateInstrumentNoteInWatchlist(
  list: CustomWatchlist[],
  watchlistId: string,
  instrumentId: string,
  note: string,
): CustomWatchlist[] {
  const key = canonicalInstrumentId(instrumentId);
  const now = new Date().toISOString();
  return list.map((wl) => {
    if (wl.id !== watchlistId) return wl;
    return {
      ...wl,
      items: wl.items.map((it) =>
        canonicalInstrumentId(it.id) === key
          ? { ...it, note: note.trim() || undefined }
          : it,
      ),
      updatedAt: now,
    };
  });
}

export function exportWatchlistJson(wl: CustomWatchlist): string {
  return JSON.stringify(
    {
      schema: 'axiom_watchlist',
      version: 1,
      exportedAt: new Date().toISOString(),
      watchlist: wl,
    },
    null,
    2,
  );
}

export function parseWatchlistImport(rawJson: string): CustomWatchlist {
  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  const source =
    parsed.watchlist && typeof parsed.watchlist === 'object'
      ? (parsed.watchlist as Partial<CustomWatchlist>)
      : (parsed as Partial<CustomWatchlist>);
  if (!source.name || typeof source.name !== 'string') {
    throw new Error('Invalid watchlist file: missing watchlist name.');
  }
  const rawItems = Array.isArray(source.items) ? source.items : [];
  const validAssetClasses = new Set<AssetWorkspace>([
    'indian_stocks',
    'global_stocks',
    'mutual_funds',
    'crypto',
  ]);
  const items: WatchlistInstrumentRef[] = rawItems
    .filter((x): x is WatchlistInstrumentRef => Boolean(x && typeof x.id === 'string' && typeof x.symbol === 'string'))
    .map((x) => ({
      id: canonicalInstrumentId(x.id),
      symbol: x.symbol.trim(),
      name: typeof x.name === 'string' && x.name.trim() ? x.name.trim() : x.symbol.trim(),
      assetClass: validAssetClasses.has(x.assetClass) ? x.assetClass : 'indian_stocks',
      exchange: typeof x.exchange === 'string' ? x.exchange : undefined,
      addedAt: typeof x.addedAt === 'string' ? x.addedAt : new Date().toISOString(),
      note: typeof x.note === 'string' ? x.note : undefined,
    }));
  return createWatchlist(source.name, {
    description: typeof source.description === 'string' ? source.description : undefined,
    icon: typeof source.icon === 'string' ? source.icon : undefined,
    items,
  });
}

export function getWatchlistNavigationContext(
  watchlists: CustomWatchlist[],
  activeWatchlistId: string | null,
  activeInstrumentId: string,
): {
  watchlist: CustomWatchlist | null;
  index: number;
  total: number;
  prev: WatchlistInstrumentRef | null;
  next: WatchlistInstrumentRef | null;
} {
  const key = canonicalInstrumentId(activeInstrumentId);
  let wl = activeWatchlistId
    ? watchlists.find((w) => w.id === activeWatchlistId) || null
    : null;
  if (!wl || !wl.items.some((i) => canonicalInstrumentId(i.id) === key)) {
    wl =
      watchlists.find((w) =>
        w.items.some((i) => canonicalInstrumentId(i.id) === key),
      ) || null;
  }
  if (!wl || wl.items.length === 0) {
    return { watchlist: null, index: -1, total: 0, prev: null, next: null };
  }
  const index = wl.items.findIndex((i) => canonicalInstrumentId(i.id) === key);
  if (index === -1) {
    return { watchlist: wl, index: -1, total: wl.items.length, prev: null, next: null };
  }
  return {
    watchlist: wl,
    index,
    total: wl.items.length,
    prev: index > 0 ? wl.items[index - 1] : wl.items[wl.items.length - 1],
    next: index < wl.items.length - 1 ? wl.items[index + 1] : wl.items[0],
  };
}
