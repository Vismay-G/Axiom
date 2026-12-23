import { remember } from './presentation';
import { openDB } from 'idb';
import Papa from 'papaparse';
import type { Virtual } from './simulation';
import type { Markets, Series } from './markets';
import { validDate } from './xirr';
import { currency } from './engine';
import { today } from './model';
const db = () =>
  openDB('axiom-virtual-v1', 1, {
    upgrade(d) {
      d.createObjectStore('books');
      d.createObjectStore('prices');
    },
  });
export async function books(): Promise<Virtual[]> {
  return (await db()).getAll('books');
}
export async function persist(b: Virtual, remove = false) {
  const tx = (await db()).transaction('books', 'readwrite');
  const old = await tx.store.get(b.id);
  if ((old?.changes ?? 0) !== b.changes)
    throw Error('Changed in another tab. Reload before editing.');
  if (remove) await tx.store.delete(b.id);
  else
    await tx.store.put({ ...b, changes: b.changes + 1, updated: new Date().toISOString() }, b.id);
  await tx.done;
}
const requests = new Map<string, Promise<Series>>();
function validate(k: string, s: Series) {
  if (
    !currency(s.currency) ||
    !s.points?.length ||
    s.points.some(
      ([d, v], i) =>
        !validDate(d) || !Number.isFinite(v) || v <= 0 || (i > 0 && d <= s.points[i - 1][0]),
    )
  )
    throw Error('Invalid or duplicate historical data for ' + k);
  return s;
}
async function load(k: string, refresh: boolean) {
  if (!/^(AMFI:\d+|\^?[A-Z0-9&.-]{1,24}|[A-Z]{6}=X)$/.test(k))
    throw Error('Use a public market symbol or AMFI:scheme code');
  const store = await db(),
    old: Series = await store.get('prices', k);
  if (
    old &&
    (old.source === 'Local CSV' ||
      (!refresh && (k.startsWith('AMFI:') || old.fullHistory) && Date.now() - old.fetched < 900000))
  )
    return old;
  const fund = k.startsWith('AMFI:');
  const r = await fetch(
    (fund ? '/api/mf?interval=1d&symbol=' : '/api/prices?full=1&symbol=') + encodeURIComponent(k),
    { signal: AbortSignal.timeout(25000), cache: 'no-store' },
  );
  if (!r.ok)
    throw Error(
      k +
        (r.status === 429
          ? ' · Rate limited, retry later'
          : ' · History unavailable. Try local CSV.'),
    );
  const j = await r.json();
  const s = validate(k, {
    ...(fund
      ? {
          currency: 'INR',
          name: j.name,
          points: j.history.map((x: { date: string; nav: number }) => [x.date, x.nav]),
        }
      : j),
    source: fund
      ? 'MFapi NAV'
      : j.archiveDates?.length
        ? 'Yahoo + NSE archive · ' + j.archiveDates.join(', ')
        : 'Yahoo close',
    fetched: Date.now(),
  });
  await store.put('prices', s, k);
  return s;
}
export async function history(symbols: string[], base: string, refresh = false) {
  const data: Markets = {};
  const queue = [...new Set(symbols)];
  async function run() {
    while (queue.length) {
      const k = queue.shift()!;
      if (!requests.has(k))
        requests.set(
          k,
          load(k, refresh).finally(() => requests.delete(k)),
        );
      const s = (data[k] = await requests.get(k)!);
      if (s.currency !== base) {
        if (k.endsWith('=X')) throw Error('FX currency mismatch');
        const fx = s.currency + base + '=X';
        if (!data[fx] && !queue.includes(fx)) queue.push(fx);
      }
    }
  }
  await Promise.all([run(), run(), run()]);
  remember(data);
  return data;
}
export async function csvPrices(text: string) {
  const result = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: 'greedy',
  });
  if (result.errors.length || !result.data.length) throw Error('Check CSV headers and rows');
  const groups: Markets = Object.create(null);
  for (const x of result.data) {
    if (!x.Symbol || x['Adjustment Type'] !== 'Raw' || !validDate(x.Date) || x.Date > today())
      throw Error('Use ISO dates, symbols and Raw closes only');
    const s = (groups[x.Symbol] ??= {
      currency: x.Currency,
      points: [],
      source: 'Local CSV',
      fetched: Date.now(),
    } as Series);
    if (x.Currency !== s.currency) throw Error('Currency changed');
    s.points.push([x.Date, Number(x.Close)]);
  }
  for (const [k, s] of Object.entries(groups)) {
    s.points.sort(([a], [b]) => a.localeCompare(b));
    validate(k, s);
  }
  const tx = (await db()).transaction('prices', 'readwrite');
  for (const [k, s] of Object.entries(groups)) await tx.store.put(s, k);
  await tx.done;
  return Object.keys(groups);
}
export async function clearLocal() {
  const d = await db();
  const tx = d.transaction('prices', 'readwrite');
  for await (const c of tx.store) if (c.value.source === 'Local CSV') await c.delete();
  await tx.done;
}
