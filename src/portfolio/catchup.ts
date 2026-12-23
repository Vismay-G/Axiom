import { books, persist, history } from './virtualStorage';
import { simulate, type Virtual } from './simulation';
import { iso, day } from './analytics';

let running: Promise<void> | undefined;
export const failures = new Map<string, string>();
export function catchUp() {
  return (running ??= processPlans().finally(() => {
    running = undefined;
  }));
}
export async function advance(b: Virtual, end: string) {
  const keys = [
    ...new Set(
      b.config.symbol
        .toUpperCase()
        .split(',')
        .map((x) => x.trim()),
    ),
  ];
  const data = await history(keys, b.base, true);
  const config = { ...b.config, end };
  const next = simulate(config, data, keys, {
    ...b,
    asOf: end,
    config,
    processed: b.processed || b.asOf,
  });
  return {
    ...next,
    entries: [...(b.entries || []), ...(next.entries || [])],
    processed: end,
    missed: [...b.missed, ...next.missed],
  };
}
async function processPlans() {
  const completed = iso(Date.now() - day * 2);
  for (const b of await books()) {
    if (!b.ongoing || b.paused || b.archived || b.config.mode === 'Paper') continue;
    const end = b.until && b.until < completed ? b.until : completed;
    if ((b.processed || b.asOf!) >= end) continue;
    try {
      await persist(await advance(b, end));
      failures.delete(b.id);
    } catch (e) {
      failures.set(b.id, (e as Error).message);
    }
  }
}
