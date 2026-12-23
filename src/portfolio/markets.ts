import { useState, useEffect } from 'react';
import { connect } from './storage';
import { ticker, type Book } from './model';
export type Series = {
  fullHistory?: boolean;
  name?: string;
  provisional?: string;
  points: [string, number][];
  currency: string;
  fetched: number;
  dividends?: { date: string; amount: number }[];
  source?: string;
  failed?: boolean;
  splits?: { date: string; factor: number }[];
};
export type Markets = Record<string, Series>;
export function useMarkets(b: Book, active: boolean) {
  const [data, set] = useState<Markets>({}),
    [busy, wait] = useState(false),
    [refresh, trigger] = useState(0);
  useEffect(() => {
    if (!active) return;
    const abort = new AbortController(),
      signal = abort.signal;
    const queue = [
      ...new Set(
        b.rows
          .concat(b.pending || [])
          .flatMap((t) =>
            t.void || !t.symbol
              ? []
              : [ticker(t), ...(t.currency === b.base ? [] : [t.currency + b.base + '=X'])],
          ),
      ),
    ];
    async function run() {
      wait(true);
      const db = await connect();
      try {
        const cache: Markets = {};
        await Promise.all(
          queue.map(async (k) => {
            const s = await db.get('markets', k);
            if (s) cache[k] = s;
          }),
        );
        if (!signal.aborted) set({ ...cache });
        async function worker() {
          while (queue.length && !signal.aborted) {
            const k = queue.shift()!,
              old = cache[k];
            if (old && Date.now() - old.fetched < (refresh ? 30000 : 900000)) continue;
            try {
              const fund = k.startsWith('AMFI:');
              const r = await fetch(
                (fund ? '/api/mf?interval=1d&symbol=' : '/api/prices?symbol=') +
                  encodeURIComponent(k),
                { signal: AbortSignal.any([signal, AbortSignal.timeout(18000)]) },
              );
              if (!r.ok) throw Error();
              const j = await r.json();
              const s: Series = {
                ...(fund
                  ? {
                      currency: 'INR',
                      name: j.name,
                      points: j.history.map((p: { date: string; nav: number }) => [p.date, p.nav]),
                    }
                  : j),
                fetched: Date.now(),
              };
              if (
                !s.points.length ||
                s.points.some(([d, v]) => !Number.isFinite(Date.parse(d)) || !(v > 0))
              )
                throw Error();
              cache[k] = s;
              await db.put('markets', s, k);
            } catch {
              if (old) cache[k] = { ...old, failed: true };
            }
          }
        }
        await Promise.all([worker(), worker(), worker()]);
        if (!signal.aborted) set({ ...cache });
      } finally {
        db.close();
      }
    }
    void run()
      .catch(() => {
        if (!signal.aborted) set({});
      })
      .finally(() => {
        if (!signal.aborted) wait(false);
      });
    return () => abort.abort();
  }, [b.rows, b.pending, b.base, active, refresh]);
  return { data, busy, refresh: () => trigger((r) => r + 1) };
}
