import 'fake-indexeddb/auto';
import { applyFuture } from './paper';
import { it, expect } from 'vitest';
import { aligned, complete, weightsFor } from './alignment';
import { generate, distribute, makePlan, costs, cents } from './planning';
import { simulate, defaults, trade, create } from './simulation';
import { books, persist } from './virtualStorage';
import { report } from './report';
import { replay } from './engine';
import type { Series } from './markets';
import { profile } from './demos';
import { day, iso } from './analytics';
const start = '2024-01-01',
  end = '2024-03-31';
const c = { ...defaults(), start, end, capital: 10000 };
const a = makePlan('AAA.NS', c, 2500),
  b = makePlan('AMFI:101', c, 3500);
const series = (price: number): Series => ({
  currency: 'INR',
  fetched: 1,
  points: Array.from({ length: 91 }, (_, i) => [iso(Date.parse(start) + i * day), price]),
});
const data = { [a.symbol]: series(100), [b.symbol]: series(10) };
const keys = Object.keys(data);
it('respects unequal budgets, percentage conversion and residual cash', () => {
  const x = simulate({ ...c, plans: [a, b] }, data, keys);
  expect(replay(x).holdings.map((h) => +h.qty)).toEqual([25, 350]);
  expect(+replay(x).cash).toBe(4000);
  expect(cents((c.capital * 35) / 100)).toBe(b.amount);
  expect(() => generate({ ...c, plans: [a, { ...b, amount: 9999 }] })).toThrow();
});
it('distributes odd cents only on request', () => {
  expect(distribute([a, b, { ...b, id: '3' }], 100).map((x) => x.amount)).toEqual([
    33.34, 33.33, 33.33,
  ]);
  expect(distribute([a, b], 10000, true).map((x) => x.amount)).toEqual([4500, 5500]);
});
const sip = { ...b, kind: 'Lump sum + SIP', recurring: 100, monthDay: 31 };
it('independent weekly and month-end schedules including leap February', () => {
  const weekly = {
    ...makePlan('BTC-USD', c),
    kind: 'SIP',
    frequency: 'Weekly',
    recurring: 210,
    weekday: 1,
  };
  const events = generate({ ...c, plans: [sip, weekly] });
  expect(events.filter((e) => e.symbol === b.symbol).map((e) => e.date)).toEqual([
    start,
    '2024-01-31',
    '2024-02-29',
    '2024-03-31',
  ]);
  expect(events.filter((e) => e.amount === 210)).toHaveLength(13);
});
it('steps, pauses, overrides and caps individual installments', () => {
  const p = {
    ...sip,
    effective: '2024-02-01',
    step: 10,
    fixed: 20,
    cap: 125,
    pauses: '2024-02-01/2024-02-29',
  };
  const cfg = { ...c, plans: [p] };
  const e = generate(cfg);
  expect(e.map((x) => x.amount)).toEqual([3500, 100, 125, 125]);
  expect(e[2].skip).toBe(true);
  expect(generate({ ...cfg, overrides: { [e[1].id]: 0 } })[1].skip).toBe(true);
});
it('moves a weekend across a holiday without duplicates', () => {
  const cfg = { ...c, plans: [{ ...b, start: '2024-01-06' }] };
  const d = {
    [b.symbol]: {
      ...series(10),
      points: series(10).points.filter(([d]) => d < '2024-01-06' || d > '2024-01-08'),
    },
  };
  const x = simulate(cfg, d, [b.symbol]);
  expect(x.rows[1].date).toBe('2024-01-09');
  expect(simulate(cfg, d, [b.symbol], x).rows).toEqual(x.rows);
});
it('separates salary, SIP funding and partial fills', () => {
  const p = { ...sip, amount: 9900, recurring: 150, short: 'Invest available' };
  const x = simulate({ ...c, plans: [p] }, data, [b.symbol]);
  expect(x.entries?.map((e) => e.status)).toEqual([
    'Executed',
    'Partial',
    'Insufficient cash',
    'Insufficient cash',
  ]);
  expect(+replay(x).cash).toBe(0);
  for (const external of [true, false]) {
    const v = simulate(
      {
        ...c,
        plans: [{ ...p, funding: external ? 'External contribution' : 'Recurring deposits' }],
        deposit: external ? undefined : { ...makePlan('', c), kind: 'SIP', recurring: 150 },
      },
      data,
      [b.symbol],
    );
    expect(report(v, '', data, end).deposits).toBe(10450);
    expect(+replay(v).cash).toBe(100);
  }
});
it('rejects pre-inception fills and retains pending status', () => {
  const v = simulate(
    { ...c, plans: [a, { ...sip, amount: 7400, short: 'Pending', recurring: 200 }] },
    { ...data, [a.symbol]: { ...series(100), points: series(100).points.slice(2) } },
    keys,
  );
  expect(v.entries?.[0].status).toBe('Missing coverage');
  expect(
    simulate({ ...c, plans: [{ ...sip, amount: 10000, short: 'Pending' }] }, data, [b.symbol])
      .entries?.[1].status,
  ).toBe('Pending');
});
it('reproduces Bandhan NAV and common NIFTY close, avoiding the intraday mark', () => {
  const k = 'AMFI:152326',
    first = '2025-12-23',
    last = '2026-12-22',
    live = '2026-12-23';
  const cfg = { ...c, capital: 100000, start: first, end: live, benchmark: 'NIFTY 50' };
  const plans = [makePlan(k, cfg, 100000)];
  // Daily synthetic observations exercise the seven-day freshness guard without altering the observed endpoints.
  const middle = (price: number) =>
    Array.from({ length: 363 }, (_, i): [string, number] => [
      iso(Date.parse(first) + (i + 1) * day),
      price,
    ]);
  // Yahoo ^NSEI one-minute bar, 10:54 IST, while the latest published scheme NAV was still Dec 22.
  const minute = { timestamp: new Date('2026-12-23T05:24:00Z'), close: 25362.05078125 };
  const local = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(
    minute.timestamp,
  );
  expect(local).toBe(live);
  expect((minute.close / 26177.15 - 1) * 100).toBeCloseTo(-3.11, 2);
  expect((13.742 / 13.589 - minute.close / 26177.15) * 100).toBeCloseTo(4.24, 2);
  const d: Record<string, Series> = {
    [k]: { ...series(1), points: [[first, 13.589], ...middle(13.589), [last, 13.742]] },
    '^NSEI': {
      ...series(1),
      points: [[first, 26177.15], ...middle(26177.15), [last, 25465.2], [local, minute.close]],
      provisional: live,
    },
  };
  expect(complete(d, '^NSEI', live, 'INR')).toBe(false);
  const free = simulate({ ...cfg, plans }, d, [k]);
  const net = simulate({ ...cfg, plans, costs: { ...costs(), mode: 'Estimated' } }, d, [k]);
  const r = report(net, '', d, live);
  expect(r.charges).toBe(5);
  expect(+r.open[0].qty).toBeCloseTo(99995 / 13.589, 8);
  expect(r.value).toBeCloseTo(101120.85, 2);
  expect(report(free, '', d, live).value! - r.value!).toBeGreaterThan(5);
  const comparison = aligned(report(free, '', d, live), d, free).points.at(-1)!;
  expect(comparison.date).toBe(last);
  expect(comparison.relative - 1).toBeCloseTo(-0.0272, 4);
  expect(comparison.wealth - comparison.relative).toBeCloseTo(0.0385, 4);
});
it('tests capped brokerage, sale costs, stamp effective date and TRI isolation', () => {
  const v = create({ ...c, costs: { ...costs(), mode: 'Custom', buy: 1, cap: 5, dp: 10 } });
  expect(+trade(v, data, a.symbol, start, 'Buy', 0, 1005).qty).toBe(10);
  expect(+trade(v, data, a.symbol, start, 'Buy', 10).brokerage).toBe(5);
  expect(+trade(v, data, a.symbol, start, 'Sell', 10).brokerage).toBe(10);
  const old = '2020-06-30';
  const pre = create({ ...c, start: old, costs: { ...costs(), mode: 'Estimated' } });
  expect(
    +trade(
      pre,
      { [b.symbol]: { ...series(1), points: [[old, 10]] } },
      b.symbol,
      old,
      'Buy',
      0,
      1000,
    ).brokerage,
  ).toBe(0);
  expect(weightsFor('NIFTY 50 TRI')).toEqual([]);
  expect(weightsFor('Custom', '^NSEI:60,^GSPC:40')).toHaveLength(2);
});
it('keeps saved plans untouched until persistence and preserves eight profiles', async () => {
  const x = simulate({ ...c, plans: [a] }, data, [a.symbol]);
  await persist(x);
  const [saved] = await books();
  const draft = simulate({ ...saved.config, plans: [{ ...a, amount: 5000 }] }, data, [a.symbol]);
  expect(+replay(draft).cash).toBe(5000);
  expect(+replay((await books())[0]).cash).toBe(7500);
  for (let i = 0; i < 8; i++) expect(profile(i).mode).toBe('Demo');
});

it('applies a future paper SIP once, preserving completed trades and blocking backdating', () => {
  const original = simulate({ ...c, mode: 'Paper', plans: [a] }, data, [a.symbol]);
  const plan = { ...b, kind: 'SIP', first: '2024-02-01', recurring: 150 };
  const book = {
    ...original,
    future: { config: { ...original.config, plans: [plan] }, through: '2024-01-31' },
  };
  const feb = applyFuture(book, data, '2024-02-29');
  expect(feb.rows.slice(0, original.rows.length)).toEqual(original.rows);
  expect(feb.rows.length).toBe(original.rows.length + 1);
  expect(() => applyFuture(feb, data, '2024-02-29')).toThrow();
  expect(applyFuture(feb, data, end).rows.length).toBe(feb.rows.length + 1);
});
it('previews and excludes a percentage sale without charging an unsold holding', () => {
  const cfg = {
    ...c,
    plans: [{ ...b, exits: end + '/50' }],
    costs: { ...costs(), mode: 'Custom', exit: 1 },
  };
  const sale = simulate(cfg, data, [b.symbol]).entries!.at(-1)!;
  expect(sale.charges).toBe(17.5);
  expect(sale.status).toBe('Sold');
  expect(simulate({ ...cfg, overrides: { [sale.id]: 0 } }, data, [b.symbol]).rows).toHaveLength(2);
});
