import { syncWindow, generate, pricing, type Settings, type Entry } from './planning';
import { D, blank, book, uid, today, now, type Book, type Tx } from './model';
import { amounts, replay } from './engine';
import { iso, day, shift } from './analytics';
import type { Markets } from './markets';
import { validDate } from './xirr';
export const periods: Record<string, number> = {
  Once: 0,
  Daily: -1,
  Weekly: -7,
  Fortnightly: -14,
  Monthly: 1,
  Quarterly: 3,
  'Half-yearly': 6,
  Annual: 12,
  Custom: 0,
};
export const defaults = () => ({
  ...({} as Settings),
  name: 'My simulation',
  mode: 'Historical',
  base: 'INR',
  capital: 100000,
  start: shift(today(), 12),
  end: today(),
  symbol: 'HDFCBANK.NS',
  amount: 100000,
  frequency: 'Once',
  step: 0,
  fixed: 0,
  cap: 0,
  fee: 0,
  rate: 0,
  skip: '',
  custom: '',
  external: false,
  fraction: true,
  reinvest: false,
  exits: '',
  benchmark: 'NIFTY 50',
});
export type Config = ReturnType<typeof defaults>;
export type Order = {
  id: string;
  symbol: string;
  side: string;
  type: string;
  qty: number;
  limit: number;
  stop: number;
  placed: string;
  status: string;
  reserve: number;
  slip: number;
  expiry: string;
  fill?: string;
};
export type Virtual = Book & {
  future?: { config: Config; through: string };
  ongoing?: boolean;
  paused?: boolean;
  until?: string;
  processed?: string;
  kind: 'virtual';
  config: Config;
  orders: Order[];
  journal: {
    symbol?: string;
    target?: number;
    entry?: number;
    id: string;
    date: string;
    created: string;
    modified: string;
    text: string;
    snapshot: string;
  }[];
  gross?: { value: number; gain: number; deposits: number; count: number };
  entries?: Entry[];
  missed: string[];
  original?: Tx[];
};
export function instrument(symbol: string, currency: string): Tx {
  const fund = symbol.startsWith('AMFI:'),
    india = /\.(NS|BO)$/.test(symbol),
    crypto = symbol.endsWith('-USD');
  return {
    ...blank('Main', currency),
    symbol,
    asset: fund ? 'Fund' : india ? 'Indian' : crypto ? 'Crypto' : 'Foreign',
    exchange: fund
      ? 'AMFI'
      : india
        ? symbol.endsWith('.NS')
          ? 'NSE'
          : 'BSE'
        : crypto
          ? 'Crypto'
          : 'Global',
  };
}
export function schedule(c: Config) {
  const n = periods[c.frequency],
    out: { date: string; amount: number; skip: boolean }[] = [];
  const dates =
    c.frequency === 'Custom'
      ? c.custom
          .split(',')
          .map((x) => x.trim())
          .sort()
      : [];
  if (
    new Set(dates).size !== dates.length ||
    (c.frequency === 'Custom' && !dates.length) ||
    !validDate(c.start) ||
    !validDate(c.end) ||
    c.start > c.end ||
    c.end > today() ||
    +c.start.slice(0, 4) < 1900 ||
    dates.some((d) => !validDate(d) || d < c.start || d > c.end)
  )
    throw Error('Check investment dates');
  for (let i = 0; ; i++) {
    const date = dates.length
      ? dates[i]
      : n < 0
        ? iso(Date.parse(c.start) - i * n * day)
        : shift(c.start, -i * n);
    if (!date || date > c.end) break;
    const years =
      +date.slice(0, 4) - +c.start.slice(0, 4) - Number(date.slice(5) < c.start.slice(5));
    const amount = D.min(
      c.cap || Infinity,
      new D(c.amount).times(new D(c.step).div(100).plus(1).pow(years)).plus(years * c.fixed),
    ).toDecimalPlaces(2);
    out.push({
      date,
      amount: +amount,
      skip: c.skip
        .split(',')
        .map((x) => x.trim())
        .includes(date),
    });
    if (!n && !dates.length) break;
  }
  return out;
}
export function create(c: Config): Virtual {
  schedule(c.plans ? { ...c, frequency: 'Once' } : c);
  if (
    c.step < 0 ||
    c.fixed < 0 ||
    c.cap < 0 ||
    !c.name.trim() ||
    !(c.capital > 0) ||
    c.fee < 0 ||
    c.rate < 0 ||
    c.amount <= 0
  )
    throw Error('Check name, capital, amount and fees');
  return {
    ...book(c.name, c.base),
    cash: true,
    kind: 'virtual',
    config: c,
    benchmark: c.benchmark,
    customIndex: c.customIndex,
    asOf: c.end,
    orders: [],
    journal: [],
    missed: [],
    rows: [
      {
        ...blank('Main', c.base),
        date: c.start,
        type: 'DEPOSIT',
        ref: 'initial-capital',
        price: new D(c.capital).toFixed(),
      },
    ],
  };
}
export function append(b: Virtual, t: Tx) {
  if (b.rows.some((r) => r.id === t.id)) return b;
  const next = { ...b, rows: [...b.rows, t] };
  const r = replay(next);
  if (r.issues.length) throw Error(r.issues[0].msg);
  return next;
}
export function trade(
  b: Virtual,
  data: Markets,
  symbol: string,
  date: string,
  side: string,
  qty: number | string,
  budget = 0,
  id: string = uid(),
  slip = 0,
) {
  const s = data[symbol],
    price = s?.points.find((x) => x[0] === date)?.[1];
  if (slip < 0 || slip >= 10000) throw Error('Invalid slippage');
  if (!price || date > b.asOf! || date < b.config.start) throw Error('No eligible close or NAV');
  const fx =
    s.currency === b.base
      ? 1
      : data[s.currency + b.base + '=X']?.points.find((x) => x[0] === date)?.[1];
  if (!fx) throw Error('Missing same-day FX');
  if (
    b.config.plans &&
    s.currency !== b.base &&
    data[s.currency + b.base + '=X']?.provisional === date
  )
    throw Error('Missing completed same-day FX');
  const t = instrument(symbol, s.currency),
    c = b.config,
    buy = side === 'Buy',
    rules = pricing(c, t, date, buy),
    p = new D(price)
      .times(
        new D(slip)
          .plus(rules.slip)
          .times(buy ? 1 : -1)
          .div(10000)
          .plus(1),
      )
      .toDecimalPlaces(12);
  if (!p.gt(0) || slip + rules.slip >= 10000) throw Error('Invalid spread or slippage');
  const limit = new D(budget).times(new D(1).minus(rules.stamp));
  let net = limit;
  if (budget && rules.fee(net).gt(0)) {
    let lower = new D(0),
      upper = limit;
    for (let i = 0; i < 100; i++) {
      const mid = lower.plus(upper).div(2);
      if (mid.plus(rules.fee(mid)).lte(limit)) lower = mid;
      else upper = mid;
    }
    const rounded = lower.toDecimalPlaces(18);
    net = rounded.plus(rules.fee(rounded)).lte(limit) ? rounded : lower;
  }
  const units = budget
    ? net
        .div(fx)
        .div(p)
        .toDecimalPlaces(c.fraction && ['Crypto', 'Fund'].includes(t.asset) ? 10 : 0, D.ROUND_FLOOR)
    : new D(qty);
  if (
    !units.gt(0) ||
    (!units.isInteger() && (!c.fraction || !['Crypto', 'Fund'].includes(t.asset)))
  )
    throw Error('Check budget or fractional units');
  const gross = p.times(units).times(fx);
  const stamp = budget ? new D(budget).times(rules.stamp) : gross.times(rules.stamp);
  const charge = rules.fee(gross).plus(stamp).div(fx).toDecimalPlaces(12, D.ROUND_DOWN);
  return {
    ...t,
    id,
    ref: id,
    date,
    type: buy ? ('BUY' as const) : ('SELL' as const),
    qty: units.toFixed(),
    price: p.toFixed(),
    fx: new D(fx).toFixed(),
    brokerage: charge.toFixed(),
    notes: s.source || 'Daily close',
  };
}
export function simulate(
  c: Config,
  data: Markets,
  symbols: string[],
  seed?: Virtual,
  actionsOnly = false,
  cutoff = c.end,
) {
  if (!seed) c = syncWindow(c);
  seed ??= create(c);
  let b = { ...seed, rows: [...seed.rows], missed: [] as string[] };
  const tasks: { date: string; priority: number; run: () => void }[] = [];
  if (c.plans && !actionsOnly && symbols.some((k) => !c.plans!.some((p) => p.symbol === k)))
    throw Error('Configure each selected investment.');
  const events = !actionsOnly && c.plans ? generate(c).filter((e) => e.date <= cutoff) : [];
  const entries: Entry[] = [];
  if (c.plans && !actionsOnly) b.entries = entries;
  const legacy = actionsOnly || c.plans ? [] : schedule(c);
  let cash = new D(0);
  for (const row of seed.rows) cash = cash.plus(amounts(row, b.base).cost);
  for (const e of events.filter((e) => !e.symbol)) {
    const id = b.id + e.id;
    if (seed.rows.some((x) => x.id === id) || (seed.processed && e.date <= seed.processed))
      continue;
    const entry = { ...e, charges: 0, status: e.skip ? 'Skipped' : 'Deposit', execution: e.date };
    entries.push(entry);
    if (!e.skip)
      tasks.push({
        date: e.date,
        priority: -1,
        run() {
          b.rows.push({
            ...blank('Main', c.base),
            id,
            ref: id,
            type: 'DEPOSIT',
            date: e.date,
            price: String(e.amount),
          });
        },
      });
  }
  for (const symbol of new Set(symbols)) {
    const s = data[symbol],
      points = s?.points.filter((x) => x[0] <= cutoff && (!c.plans || s.provisional !== x[0]));
    if (!points?.length || (!actionsOnly && !c.plans && points[0][0] > c.start))
      throw Error(
        s?.points[0] && s.points[0][0] > cutoff
          ? 'Historical prices for ' +
              symbol +
              ' are available from ' +
              s.points[0][0] +
              '. Choose a later valuation date.'
          : symbol +
              ' · Historical prices are unavailable for the requested period. Check listing or inception.',
      );
    let cursor = 0;
    const plan = c.plans
      ? events.filter((e) => e.symbol === symbol)
      : legacy.map((e) => ({
          ...e,
          id: '-' + symbol + '-' + e.date,
          symbol,
          kind: 'Purchase',
          external: c.external,
          policy: 'Reject',
        }));
    for (const e of plan) {
      const { date, skip } = e;
      if (seed.processed && date <= seed.processed) continue;
      while (points[cursor]?.[0] < date) cursor++;
      const actual = points[cursor]?.[0],
        id = seed.id + e.id;
      if (seed.rows.some((x) => x.id === id)) continue;
      const entry: Entry = { ...e, charges: 0, status: 'Scheduled' };
      entries.push(entry);
      if (!actual && seed.ongoing && !skip) throw Error('Awaiting next session for ' + symbol);
      if (
        skip ||
        date < points[0][0] ||
        !actual ||
        Date.parse(actual) - Date.parse(date) > 7 * day
      ) {
        entry.status = skip ? 'Skipped' : 'Missing coverage';
        b.missed.push(symbol + ' ' + date);
        continue;
      }
      entry.execution = actual;
      tasks.push({
        date: actual,
        priority: 2,
        run() {
          let budget = new D(e.amount)
            .div(c.plans ? 1 : symbols.length)
            .toDecimalPlaces(10, D.ROUND_DOWN);
          if (!e.external && budget.gt(cash) && c.plans) {
            if (e.policy === 'Invest available' && cash.gt(0)) {
              budget = cash.toDecimalPlaces(2, D.ROUND_DOWN);
              entry.status = 'Partial';
            } else {
              entry.status =
                e.policy === 'Request deposit'
                  ? 'Deposit required'
                  : e.policy === 'Pending'
                    ? 'Pending'
                    : 'Insufficient cash';
              b.missed.push(symbol + ' ' + date);
              return;
            }
          }
          let tx: Tx;
          try {
            tx = trade(b, data, symbol, actual, 'Buy', 0, +budget, id);
          } catch (err) {
            if (!c.plans) throw err;
            entry.status = (err as Error).message;
            b.missed.push(symbol + ' ' + date);
            return;
          }
          tx.notes += ' · requested ' + date;
          if (e.external)
            b.rows.push({
              ...blank('Main', c.base),
              id: id + '-cash',
              ref: id + '-cash',
              date: actual,
              type: 'DEPOSIT',
              price: budget.toFixed(),
            });
          b.rows.push(tx);
          entry.spent = +amounts(tx, b.base).cost.neg();
          entry.charges = +new D(tx.brokerage).times(tx.fx);
          if (entry.status === 'Scheduled') entry.status = 'Executed';
        },
      });
    }
    const exits = [
      c.exits,
      ...(c.plans || []).filter((p) => p.symbol === symbol).map((p) => p.exits),
    ]
      .filter(Boolean)
      .join(',');
    const saleIds = new Set<string>();
    if (!actionsOnly && exits.trim())
      for (const request of exits.split(',')) {
        const [wanted, percent, kind] = request.trim().split('/');
        if (
          !validDate(wanted) ||
          wanted < c.start ||
          wanted > c.end ||
          !(+percent > 0 && +percent <= 100) ||
          (kind && kind !== 'withdraw')
        )
          throw Error('Use YYYY-MM-DD/percent or YYYY-MM-DD/percent/withdraw');
        if (wanted > cutoff || (seed.processed && wanted <= seed.processed)) continue;
        const actual = points.find(([d]) => d >= wanted)?.[0];
        if (!actual || Date.parse(actual) - Date.parse(wanted) > 7 * day)
          throw Error('No exit session in range');
        const key = '-exit-' + symbol + '-' + wanted;
        if (saleIds.has(key)) throw Error('Combine exits for the same investment and date.');
        saleIds.add(key);
        const id = seed.id + key;
        const share = c.overrides?.[key] ?? +percent;
        if (!Number.isFinite(share) || share < 0 || share > 100)
          throw Error('Sale percentage must be between 0 and 100.');
        const sale: Entry = {
          id: key,
          date: wanted,
          symbol,
          amount: share,
          kind: kind ? 'Withdraw %' : 'Sell %',
          external: false,
          policy: '',
          skip: !share,
          status: share ? 'Scheduled' : 'Skipped',
          charges: 0,
        };
        if (c.plans) entries.push(sale);
        if (!share) continue;
        if (seed.rows.some((t) => t.id === id)) continue;
        tasks.push({
          date: actual,
          priority: 3,
          run() {
            const h = replay({
              ...b,
              rows: b.rows.filter((t) => t.date <= actual),
            }).holdings.find((x) => x.t.symbol === symbol);
            if (!h?.qty.gt(0)) throw Error('No position for exit');
            const units = h.qty
              .times(share)
              .div(100)
              .toDecimalPlaces(['Crypto', 'Fund'].includes(h.t.asset) ? 18 : 0, D.ROUND_DOWN);
            const t = trade(b, data, symbol, actual, 'Sell', units.toFixed(), 0, id);

            sale.charges = +new D(t.brokerage).times(t.fx);
            sale.execution = actual;
            sale.status = 'Sold';
            sale.spent = +amounts(t, b.base).cost.neg();
            t.notes += ' · exit requested ' + wanted;
            b.rows.push(t);
            if (kind === 'withdraw') {
              const net = new D(t.price)
                .times(units)
                .minus(t.brokerage)
                .times(t.fx)
                .toDecimalPlaces(12, D.ROUND_DOWN);
              b.rows.push({
                ...blank('Main', c.base),
                date: actual,
                type: 'WITHDRAWAL',
                id: id + '-out',
                ref: id + '-out',
                price: net.toFixed(),
              });
            }
          },
        });
      }
    for (const a of [...(s.splits || []), ...(s.dividends || [])]) {
      const split = 'factor' in a,
        id = b.id + symbol + a.date + (split ? 'split' : 'div');
      if (
        (seed.processed && a.date <= seed.processed) ||
        a.date < c.start ||
        a.date > cutoff ||
        b.rows.some(
          (t) =>
            t.id === id ||
            (t.date === a.date &&
              t.symbol === symbol &&
              t.type === (split ? 'STOCK_SPLIT' : 'DIVIDEND')),
        )
      )
        continue;
      tasks.push({
        date: a.date,
        priority: split ? 0 : 1,
        run() {
          const h = replay({
            ...b,
            rows: b.rows.filter(
              (t) => t.date < a.date || (t.date === a.date && t.type === 'STOCK_SPLIT'),
            ),
          }).holdings.find((h) => h.t.symbol === symbol);
          if (!h?.qty.gt(0)) return;
          const t = {
            ...instrument(symbol, s.currency),
            date: a.date,
            id,
            ref: id,
            notes: s.source || 'Historical action',
          };
          if ('factor' in a)
            b.rows.push({
              ...t,
              type: 'STOCK_SPLIT',
              qty: new D(a.factor).toFixed(),
            });
          else {
            const fx =
              s.currency === c.base
                ? 1
                : data[s.currency + c.base + '=X']?.points.find((x) => x[0] === a.date)?.[1];
            if (!fx) throw Error('Missing distribution FX');
            const gross = h.qty.times(a.amount).toDecimalPlaces(12);
            b.rows.push({
              ...t,
              type: 'DIVIDEND',
              price: gross.toFixed(),
              fx: String(fx),
            });
            if (
              (c.plans ? c.plans.some((p) => p.symbol === symbol && p.reinvest) : c.reinvest) &&
              gross.times(fx).gte(c.fee)
            ) {
              try {
                b.rows.push(
                  trade(b, data, symbol, a.date, 'Buy', 0, +gross.times(fx), id + '-drip'),
                );
              } catch {
                b.missed.push(symbol + ' reinvestment ' + a.date);
              }
            }
          }
        },
      });
    }
  }
  for (const task of tasks.sort(
    (a, b) => a.date.localeCompare(b.date) || a.priority - b.priority,
  )) {
    const before = b.rows.length;
    task.run();
    for (let i = before; i < b.rows.length; i++) cash = cash.plus(amounts(b.rows[i], b.base).cost);
  }
  entries.sort((x, y) => x.date.localeCompare(y.date));
  b.rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      Number(b.type === 'STOCK_SPLIT') - Number(a.type === 'STOCK_SPLIT'),
  );
  const result = replay(b);
  if (result.issues.length) throw Error(result.issues[0].msg);
  return b;
}
export function scenario(
  capital: number,
  entry: number,
  target: number,
  fee: number,
  dividend = 0,
) {
  const q = new D(capital).minus(fee).div(entry).floor(),
    cash = new D(capital).minus(fee).minus(q.times(entry));
  const value = q.times(new D(target).plus(dividend)).plus(cash);
  return {
    qty: +q,
    cash: +cash,
    value: +value,
    gain: +value.minus(capital),
    ret: +value.div(capital).minus(1),
  };
}
export function extend(b: Virtual, data: Markets, end: string) {
  if (end < b.asOf! || end > today() || !validDate(end))
    throw Error('Choose a later date up to today');
  const config = { ...b.config, end };
  const keys = [...new Set(b.rows.map((t) => t.symbol).filter(Boolean))];
  const v = simulate(config, data, keys, { ...b, asOf: end, processed: undefined, config }, true);
  return { ...v, missed: [...b.missed, ...v.missed] };
}
export function snapshot(b: Virtual, date: string) {
  return { ...b, asOf: date, rows: b.rows.filter((t) => t.date <= date) };
}
export function pending(b: Virtual) {
  return b.orders.filter((o) => o.status === 'Pending');
}
export function reserve(b: Virtual, o: Order) {
  const r = replay(b),
    orders = pending(b);
  if (!(o.qty > 0) || o.reserve < 0 || !Number.isFinite(o.reserve)) throw Error('Invalid order');
  if (o.side === 'Buy' && orders.reduce((v, x) => v.minus(x.reserve), r.cash).lt(o.reserve))
    throw Error('Insufficient cash');
  if (
    o.side === 'Sell' &&
    orders
      .filter((x) => x.side === 'Sell' && x.symbol === o.symbol)
      .reduce(
        (v, x) => v.minus(x.qty),
        r.holdings.find((h) => h.t.symbol === o.symbol)?.qty || new D(0),
      )
      .lt(o.qty)
  )
    throw Error('Insufficient units');
  return { ...b, orders: [...b.orders, o] };
}
export { now };
