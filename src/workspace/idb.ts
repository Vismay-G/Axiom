import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  ActivityTimelineEvent,
  NoteFolder,
  NoteTemplate,
  ResearchNote,
  ResearchProfile,
  SavedValuationModel,
} from './types';

interface AxiomResearchSchema extends DBSchema {
  notes: { key: string; value: ResearchNote };
  folders: { key: string; value: NoteFolder };
  templates: { key: string; value: NoteTemplate };
  researchProfiles: { key: string; value: ResearchProfile };
  savedModels: { key: string; value: SavedValuationModel };
  activity: { key: string; value: ActivityTimelineEvent };
}

const DB_NAME = 'axiom_research_v1';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<AxiomResearchSchema>> | null = null;
const memoryFallback = {
  notes: new Map<string, ResearchNote>(),
  folders: new Map<string, NoteFolder>(),
  templates: new Map<string, NoteTemplate>(),
  researchProfiles: new Map<string, ResearchProfile>(),
  savedModels: new Map<string, SavedValuationModel>(),
  activity: new Map<string, ActivityTimelineEvent>(),
};

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

async function getDb(): Promise<IDBPDatabase<AxiomResearchSchema> | null> {
  if (!hasIndexedDb()) return null;
  if (!dbPromise) {
    dbPromise = openDB<AxiomResearchSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('notes')) {
          db.createObjectStore('notes', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('folders')) {
          db.createObjectStore('folders', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('templates')) {
          db.createObjectStore('templates', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('researchProfiles')) {
          db.createObjectStore('researchProfiles', { keyPath: 'instrumentId' });
        }
        if (!db.objectStoreNames.contains('savedModels')) {
          db.createObjectStore('savedModels', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('activity')) {
          db.createObjectStore('activity', { keyPath: 'id' });
        }
      },
    });
  }
  try {
    return await dbPromise;
  } catch {
    return null;
  }
}

export type ResearchStoreName =
  | 'notes'
  | 'folders'
  | 'templates'
  | 'researchProfiles'
  | 'savedModels'
  | 'activity';

type StoreValue<K extends ResearchStoreName> = AxiomResearchSchema[K]['value'];

export async function idbGetAll<K extends ResearchStoreName>(
  store: K,
): Promise<Array<StoreValue<K>>> {
  const db = await getDb();
  if (!db) {
    return Array.from(memoryFallback[store].values() as Iterable<StoreValue<K>>);
  }
  try {
    return (await db.getAll(store)) as Array<StoreValue<K>>;
  } catch {
    return Array.from(memoryFallback[store].values() as Iterable<StoreValue<K>>);
  }
}

export async function idbPut<K extends ResearchStoreName>(
  store: K,
  value: StoreValue<K>,
): Promise<void> {
  const key =
    store === 'researchProfiles'
      ? (value as ResearchProfile).instrumentId
      : (value as { id: string }).id;
  (memoryFallback[store] as Map<string, StoreValue<K>>).set(key, value);
  const db = await getDb();
  if (!db) return;
  try {
    await db.put(store, value as never);
  } catch {
    // Keep memory copy if IndexedDB quota or private browsing fails
  }
}

export async function idbDelete(
  store: ResearchStoreName,
  key: string,
): Promise<void> {
  memoryFallback[store].delete(key);
  const db = await getDb();
  if (!db) return;
  try {
    await db.delete(store, key);
  } catch {
    // Ignore
  }
}

export async function idbReplaceAll<K extends ResearchStoreName>(
  store: K,
  items: Array<StoreValue<K>>,
): Promise<void> {
  memoryFallback[store].clear();
  for (const item of items) {
    const key =
      store === 'researchProfiles'
        ? (item as ResearchProfile).instrumentId
        : (item as { id: string }).id;
    (memoryFallback[store] as Map<string, StoreValue<K>>).set(key, item);
  }
  const db = await getDb();
  if (!db) return;
  try {
    const tx = db.transaction(store, 'readwrite');
    await tx.store.clear();
    for (const item of items) {
      await tx.store.put(item as never);
    }
    await tx.done;
  } catch {
    // Ignore
  }
}

export async function idbClearAllResearch(): Promise<void> {
  (Object.keys(memoryFallback) as ResearchStoreName[]).forEach((k) => {
    memoryFallback[k].clear();
  });
  const db = await getDb();
  if (!db) return;
  try {
    const stores: ResearchStoreName[] = [
      'notes',
      'folders',
      'templates',
      'researchProfiles',
      'savedModels',
      'activity',
    ];
    const tx = db.transaction(stores, 'readwrite');
    await Promise.all(stores.map((s) => tx.objectStore(s).clear()));
    await tx.done;
  } catch {
    // Ignore
  }
}

const CHANNEL_NAME = 'axiom-research-sync';
const TAB_INSTANCE_ID = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export function broadcastResearchChange(store: ResearchStoreName, itemId?: string): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage({ store, itemId, at: Date.now(), senderId: TAB_INSTANCE_ID });
    ch.close();
  } catch {
    // Ignore
  }
}

export function subscribeResearchChanges(
  handler: (payload: { store: ResearchStoreName; itemId?: string; at: number }) => void,
): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.onmessage = (ev) => {
      if (ev.data && ev.data.store && ev.data.senderId !== TAB_INSTANCE_ID) {
        handler(ev.data);
      }
    };
    return () => ch.close();
  } catch {
    return () => {};
  }
}
