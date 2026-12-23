import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { book } from './model';
import { replay } from './engine';
import { report } from './report';
import { defaults, simulate, create, schedule, scenario, snapshot, reserve } from './simulation';
import { settle, ticket } from './paper';
import { books, persist } from './virtualStorage';
import type { Series } from './markets';
const start = '2023-01-02',
  end = '2023-04-03',
  symbol = 'TEST.NS';
const c = { ...defaults(), start, end, symbol };
function run(capital: number, p: number, v: number, k = symbol, extra: Partial<Series> = {}) {
  const base = k === 'BTC-USD' ? 'USD' : 'INR';
  const data = {
    [k]: {
      currency: base,
      fetched: 1,
      points: [
        [start, p],
        [end, v],
      ],
      ...extra,
    } as Series,
  };
  const b = simulate({ ...c, base, capital, amount: capital, symbol: k }, data, [k]);
  const a = report(b, '', data, end);
  return [
    Number(a.open[0].qty),
    a.cash,
    a.securities,
    a.value,
    a.gain,
    a.gain! / capital,
    a.open[0].avg,
    a.income,
  ];
}
it('equity', () =>
  expect(run(100000, 500, 650).slice(0, 6)).toEqual([200, 0, 130000, 130000, 30000, 0.3]));
it('whole units', () =>
  expect(run(10000, 1500, 1800).slice(0, 6)).toEqual([6, 1000, 10800, 11800, 1800, 0.18]));
it('SIP, next session and repeated processing', () => {
  const k = 'AMFI:123',
    s = {
      ...c,
      end: '2023-03-30',
      frequency: 'Monthly',
      amount: 1000,
      capital: 3000,
    };
  const data = {
    [k]: {
      currency: 'INR',
      fetched: 1,
      points: [
        [start, 10],
        ['2023-02-03', 20],
        ['2023-03-02', 25],
        [s.end, 30],
      ],
    } as Series,
  };
  const b = simulate(s, data, [k]),
    r = report(b, '', data, s.end);
  expect([+r.open[0].qty, r.deposits, r.value, r.gain, b.rows[2].date]).toEqual([
    190,
    3000,
    5700,
    2700,
    '2023-02-03',
  ]);
  expect(simulate(s, data, [k], b).rows).toEqual(b.rows);
});
it('crypto', () =>
  expect(run(1000, 20000, 50000, 'BTC-USD').slice(0, 6)).toEqual([0.05, 0, 2500, 2500, 1500, 1.5]));
it('split', () =>
  expect(
    run(100000, 1000, 500, symbol, {
      splits: [{ date: end, factor: 2 }],
    }).slice(0, 7),
  ).toEqual([200, 0, 100000, 100000, 0, 0, 500]));
it('income once', () =>
  expect(run(100000, 1000, 1000, symbol, { dividends: [{ date: end, amount: 10 }] })).toEqual([
    100, 1000, 100000, 101000, 1000, 0.01, 1000, 1000,
  ]));
const data = {
  [symbol]: {
    currency: 'INR',
    fetched: 1,
    points: [
      [start, 500],
      [end, 650],
    ],
  } as Series,
};
it('replay and rebuild', () => {
  const b = simulate(c, data, [symbol]);
  expect(report(snapshot(b, start), '', data, start).value).toBe(100000);
  expect(report(snapshot(b, end), '', data, end).value).toBe(130000);
  expect(replay(snapshot(b, end)).cash.toString()).toEqual(replay(b).cash.toString());
  expect(() => simulate({ ...c, start: '2022-12-31' }, data, [symbol])).toThrow();
  expect(() => simulate({ ...c, capital: 1 }, data, [symbol])).toThrow();
});
it('isolated reset, duplication, conflict and deletion', async () => {
  const real = book(),
    before = report(real, '', {}, end),
    v = simulate(c, data, [symbol]);
  await persist(v);
  const [saved] = await books();
  await persist({ ...saved, name: 'Copy', id: 'copy', changes: 0 });
  await persist({ ...saved, rows: create(c).rows });
  await expect(persist(saved)).rejects.toThrow();
  for (const b of await books()) await persist(b, true);
  expect(await books()).toEqual([]);
  expect(report(real, '', {}, end)).toEqual(before);
});
it('targets', () =>
  expect([750, 1150, 1400].map((x) => scenario(100000, 1000, x, 0).value)).toEqual([
    75000, 115000, 140000,
  ]));
it('step up and skip', () =>
  expect(
    schedule({
      ...c,
      end: '2024-01-02',
      frequency: 'Annual',
      amount: 5000,
      step: 10,
      skip: start,
    }),
  ).toEqual([
    { date: start, amount: 5000, skip: true },
    { date: '2024-01-02', amount: 5500, skip: false },
  ]));
it('reserves, delayed close and cancellation', () => {
  const o = {
    ...ticket(),
    id: 'order',
    symbol,
    placed: start + 'T10:00:00Z',
    reserve: 60000,
  };
  const v = reserve(create(c), o);
  expect(() => reserve(v, o)).toThrow();
  expect(settle(v, data, new Date(end)).rows.length).toBe(1);
  expect(settle({ ...v, orders: [{ ...o, status: 'Cancelled' }] }, data).rows.length).toBe(1);
  expect(settle(v, data).rows[1].price).toBe('650');
});
it('partial sale followed by withdrawal and full exit', () => {
  const prices = {
    [symbol]: {
      ...data[symbol],
      points: [
        [start, 500],
        ['2023-03-01', 600],
        [end, 650],
      ],
    } as Series,
  };
  const b = simulate({ ...c, exits: '2023-03-01/50/withdraw,2023-04-03/100' }, prices, [symbol]);
  const r = report(b, '', prices, end);
  expect([r.withdrawals, r.value, r.real, r.open.length]).toEqual([60000, 65000, 25000, 0]);
});
it('uses historical FX and refuses missing execution FX', () => {
  const series = {
    ABC: { ...data[symbol], currency: 'USD' },
    'USDINR=X': {
      ...data[symbol],
      points: [
        [start, 80],
        [end, 82],
      ],
    } as Series,
  };
  expect(() => simulate(c, { ABC: series.ABC }, ['ABC'])).toThrow('FX');
  const b = simulate(c, series, ['ABC']);
  expect(b.rows[1].fx).toBe('80');
  expect(report(b, '', series, end).value).toBe(126600);
});
it('rejects unavailable NAVs and duplicate custom dates', () => {
  expect(() =>
    simulate({ ...c, start: '2022-01-01' }, { 'AMFI:123': data[symbol] }, ['AMFI:123']),
  ).toThrow();
  expect(() => schedule({ ...c, frequency: 'Custom', custom: start + ',' + start })).toThrow();
});
it('distinguishes outside contributions from funded purchases', () => {
  const r = report(simulate({ ...c, external: true }, data, [symbol]), '', data, end);
  expect([r.deposits, r.cash, r.gain]).toEqual([200000, 100000, 30000]);
});
