import { openDB } from 'idb';
import type {
  MfPortfolioSnapshot,
  MfSchemeMetadataOverride,
  ScreenerPreset,
} from './types';

const DB_NAME = 'axiom-mf-intelligence';
const DB_VERSION = 1;

export const mfDb = () =>
  openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('snapshots')) {
        const store = db.createObjectStore('snapshots', { keyPath: 'id' });
        store.createIndex('byFamily', 'schemeFamilyKey');
        store.createIndex('byDate', 'snapshotDate');
      }
      if (!db.objectStoreNames.contains('metadata')) {
        db.createObjectStore('metadata', { keyPath: 'schemeFamilyKey' });
      }
      if (!db.objectStoreNames.contains('presets')) {
        db.createObjectStore('presets', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('navCache')) {
        db.createObjectStore('navCache');
      }
    },
  });

function isIdbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

/* ── Portfolio Snapshots (independent from personal transaction ledger) ─── */

export async function saveMfSnapshot(snapshot: MfPortfolioSnapshot): Promise<void> {
  if (!isIdbAvailable()) return;
  const db = await mfDb();
  try {
    await db.put('snapshots', snapshot);
  } finally {
    db.close();
  }
}

export async function getAllMfSnapshots(asOfDate?: string): Promise<MfPortfolioSnapshot[]> {
  if (!isIdbAvailable()) return [];
  const db = await mfDb();
  try {
    const all = (await db.getAll('snapshots')) as MfPortfolioSnapshot[];
    return filterSnapshotsPointInTime(all, asOfDate).sort((a, b) =>
      b.snapshotDate.localeCompare(a.snapshotDate),
    );
  } finally {
    db.close();
  }
}

export async function getSnapshotsForFamily(
  schemeFamilyKey: string,
  asOfDate?: string,
): Promise<MfPortfolioSnapshot[]> {
  if (!isIdbAvailable()) return [];
  const db = await mfDb();
  try {
    const items = (await db.getAllFromIndex(
      'snapshots',
      'byFamily',
      schemeFamilyKey,
    )) as MfPortfolioSnapshot[];
    return filterSnapshotsPointInTime(items, asOfDate).sort((a, b) =>
      b.snapshotDate.localeCompare(a.snapshotDate),
    );
  } finally {
    db.close();
  }
}

export async function deleteMfSnapshot(id: string): Promise<void> {
  if (!isIdbAvailable()) return;
  const db = await mfDb();
  try {
    await db.delete('snapshots', id);
  } finally {
    db.close();
  }
}

/**
 * Enforces strict Time Travel / historical replay isolation:
 * - If publicationDate is known, requires publicationDate <= asOfDate.
 * - If publicationDate is unknown, applies a conservative 15-day disclosure lag
 *   after snapshotDate (AMC monthly disclosures in India are legally due by the 10th
 *   of the following month; +15 days avoids leaking future holdings).
 */
export function filterSnapshotsPointInTime(
  snapshots: MfPortfolioSnapshot[],
  asOfDate?: string,
): MfPortfolioSnapshot[] {
  if (!asOfDate) return snapshots;
  const cutoffMs = Date.parse(asOfDate.slice(0, 10));
  if (!Number.isFinite(cutoffMs)) return snapshots;
  return snapshots.filter((snap) => {
    if (snap.publicationDate) {
      return snap.publicationDate.slice(0, 10) <= asOfDate.slice(0, 10);
    }
    const snapMs = Date.parse(snap.snapshotDate.slice(0, 10));
    if (!Number.isFinite(snapMs)) return false;
    return snapMs + 15 * 86_400_000 <= cutoffMs;
  });
}

export function getLatestSnapshotsMap(
  snapshots: MfPortfolioSnapshot[],
  asOfDate?: string,
): Map<string, MfPortfolioSnapshot> {
  const filtered = filterSnapshotsPointInTime(snapshots, asOfDate);
  const map = new Map<string, MfPortfolioSnapshot>();
  for (const snap of filtered) {
    const existing = map.get(snap.schemeFamilyKey);
    if (!existing || snap.snapshotDate > existing.snapshotDate) {
      map.set(snap.schemeFamilyKey, snap);
    }
  }
  return map;
}

/* ── Verified local metadata overrides (AUM, TER, Manager, Exit Load) ───── */

export async function saveMfMetadataOverride(
  meta: MfSchemeMetadataOverride,
): Promise<void> {
  if (!isIdbAvailable()) return;
  const db = await mfDb();
  try {
    await db.put('metadata', meta);
  } finally {
    db.close();
  }
}

export async function getAllMfMetadataOverrides(): Promise<Map<string, MfSchemeMetadataOverride>> {
  const map = new Map<string, MfSchemeMetadataOverride>();
  if (!isIdbAvailable()) return map;
  const db = await mfDb();
  try {
    const rows = (await db.getAll('metadata')) as MfSchemeMetadataOverride[];
    for (const r of rows) map.set(r.schemeFamilyKey, r);
    return map;
  } finally {
    db.close();
  }
}

export async function getMfMetadataOverride(
  schemeFamilyKey: string,
): Promise<MfSchemeMetadataOverride | null> {
  if (!isIdbAvailable()) return null;
  const db = await mfDb();
  try {
    return ((await db.get('metadata', schemeFamilyKey)) as MfSchemeMetadataOverride | undefined) ?? null;
  } finally {
    db.close();
  }
}

/* ── Saved Screener Presets ─────────────────────────────────────────────── */

export async function saveScreenerPreset(preset: ScreenerPreset): Promise<void> {
  if (!isIdbAvailable()) return;
  const db = await mfDb();
  try {
    await db.put('presets', preset);
  } finally {
    db.close();
  }
}

export async function getScreenerPresets(): Promise<ScreenerPreset[]> {
  if (!isIdbAvailable()) return [];
  const db = await mfDb();
  try {
    const rows = (await db.getAll('presets')) as ScreenerPreset[];
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } finally {
    db.close();
  }
}

export async function deleteScreenerPreset(id: string): Promise<void> {
  if (!isIdbAvailable()) return;
  const db = await mfDb();
  try {
    await db.delete('presets', id);
  } finally {
    db.close();
  }
}

/* ── Cached full NAV series (TTL 6 hours) ───────────────────────────────── */

export async function getCachedNavSeries(
  code: string,
): Promise<{ points: Array<{ date: string; nav: number }>; fetchedAt: number } | null> {
  if (!isIdbAvailable()) return null;
  const db = await mfDb();
  try {
    const entry = (await db.get('navCache', code)) as
      | { points: Array<{ date: string; nav: number }>; fetchedAt: number }
      | undefined;
    if (!entry) return null;
    if (Date.now() - entry.fetchedAt > 6 * 60 * 60 * 1000) return null;
    return entry;
  } finally {
    db.close();
  }
}

export async function setCachedNavSeries(
  code: string,
  points: Array<{ date: string; nav: number }>,
): Promise<void> {
  if (!isIdbAvailable() || points.length === 0) return;
  const db = await mfDb();
  try {
    await db.put('navCache', { points, fetchedAt: Date.now() }, code);
  } finally {
    db.close();
  }
}
