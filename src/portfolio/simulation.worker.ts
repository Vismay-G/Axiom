import { report } from './report';
import { simulate } from './simulation';
self.onmessage = ({ data }) => {
  try {
    self.postMessage({
      books: data.groups.map((symbols: string[]) => {
        const b = simulate(data.config, data.data, symbols);
        if (b.config.costs && b.config.costs.mode !== 'No transaction costs')
          try {
            const free = simulate(
              { ...b.config, fee: 0, rate: 0, costs: undefined },
              data.data,
              symbols,
            );
            const r = report(free, '', data.data, b.asOf);
            const sameSchedule =
              b.entries?.every(
                (e, i) =>
                  e.status === free.entries?.[i]?.status &&
                  e.execution === free.entries?.[i]?.execution &&
                  e.status !== 'Partial',
              ) ?? true;
            if (sameSchedule && r.value != null && r.gain != null)
              b.gross = {
                value: r.value,
                gain: r.gain,
                deposits: r.deposits,
                count: b.rows.length,
              };
          } catch {
            /* A different lot count can invalidate a redemption. */
          }
        return b;
      }),
    });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
