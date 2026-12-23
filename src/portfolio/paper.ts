import { simulate, extend, append, pending, trade, type Virtual, type Order } from './simulation';
import { today, D } from './model';
import type { Markets } from './markets';
import { replay } from './engine';
// Only completed sessions strictly after placement, including UTC+14 markets.
export function settle(input: Virtual, data: Markets, clock = new Date()) {
  let b = {
    ...input,
    asOf: today(),
    orders: input.orders.map((o) => ({ ...o })),
  };
  const dates = new Set<string>();
  for (const o of pending(b))
    for (const [date] of data[o.symbol]?.points || [])
      if (
        date > o.placed.slice(0, 10) &&
        Date.parse(date) > Date.parse(o.placed) + 14 * 3600000 &&
        Date.parse(date) + 36 * 3600000 < +clock
      )
        dates.add(date);
  for (const date of [...dates].sort())
    for (const o of pending(b)) {
      const s = data[o.symbol];
      if (!s || s.source === 'Local CSV' || Date.parse(date) <= Date.parse(o.placed) + 14 * 3600000)
        continue;
      if (o.expiry && date > o.expiry) {
        o.status = 'Expired';
        continue;
      }
      const price = s.points.find((x) => x[0] === date)?.[1];
      if (!price) continue;
      if (s.splits?.some((x) => x.date > o.placed.slice(0, 10) && x.date <= date)) {
        o.status = 'Rejected';
        continue;
      }
      if (o.type.startsWith('Stop') && !o.fill) {
        if (o.side === 'Buy' ? price >= o.stop : price <= o.stop) o.fill = 'Triggered ' + date;
        continue;
      }
      if (o.fill && o.fill.slice(-10) >= date) continue;
      try {
        const t = trade(b, data, o.symbol, date, o.side, o.qty, 0, o.id, o.slip);
        if (
          o.type.toLowerCase().includes('limit') &&
          (o.side === 'Buy' ? +t.price > o.limit : +t.price < o.limit)
        )
          continue;
        const next = append(b, t);
        const other = pending(b)
          .filter((x) => x.id !== o.id)
          .reduce((n, x) => n.plus(x.reserve), new D(0));
        if (replay(next).cash.lt(other)) throw Error('Reserved');
        b.rows = next.rows;
        o.status = 'Executed';
        o.fill = date + ' · ' + t.price + ' + ' + t.brokerage;
      } catch (e) {
        if (!(e as Error).message.includes('FX')) o.status = 'Rejected';
      }
    }
  for (const o of pending(b))
    if (o.expiry && Date.parse(o.expiry) + 36 * 3600000 < +clock) o.status = 'Expired';
  return extend(b, data, b.asOf);
}
export const ticket = (): Order => ({
  id: '',
  placed: '',
  symbol: '',
  qty: 1,
  side: 'Buy',
  type: 'Market',
  limit: 0,
  stop: 0,
  slip: 0,
  status: 'Pending',
  reserve: 0,
  expiry: '',
});

// A user-approved batch can only append sessions after the saved cutoff.
export function applyFuture(b: Virtual, data: Markets, cutoff: string) {
  const plan = b.future;
  if (
    !plan ||
    b.config.mode !== 'Paper' ||
    cutoff <= plan.through ||
    cutoff >= today() ||
    cutoff > plan.config.end
  )
    throw Error('No completed dates due yet.');
  if (pending(b).length) throw Error('Settle or cancel outstanding orders first.');
  if (b.rows.some((t) => t.date > plan.through))
    throw Error('A newer trade exists. Save a prospective schedule before continuing.');
  const config = plan.config;
  const keys = [...new Set(config.plans?.map((p) => p.symbol))];
  if (keys.some((k) => data[k]?.source === 'Local CSV'))
    throw Error('Paper schedules require market history.');
  const result = simulate(
    config,
    data,
    keys,
    { ...b, config, processed: plan.through, ongoing: true },
    false,
    cutoff,
  );
  return {
    ...b,
    rows: result.rows,
    future: { config, through: cutoff },
    entries: [...(b.entries || []), ...(result.entries || [])],
    missed: [...b.missed, ...result.missed],
  };
}
