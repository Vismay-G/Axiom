import { expect, it } from 'vitest';
import { blank, book, revise, undo, type Tx } from './model';
import { replay } from './engine';
import { xirr } from './xirr';
export const b = { ...book(), accounts: ['Main', 'Other'] };
export const tx = (
  qty = '10',
  price = '100',
  type: Tx['type'] = 'BUY',
  extra: Partial<Tx> = {},
): Tx => ({ ...blank(), symbol: 'TCS', date: '2024-01-01', type, qty, price, ...extra });
const run = (...rows: Tx[]) => replay({ ...b, rows });
it('FIFO partial sale across lots', () => {
  const {
    holdings: [p],
    events: [a, c, s],
  } = run(tx('100'), tx('50', '120'), tx('120', '150', 'SELL'));
  expect([
    +a.cost + +c.cost,
    +s.matches[0].cost + +s.matches[1].cost,
    +s.cost,
    +s.real,
    +p.qty,
    +p.cost,
    +p.cost / +p.qty,
  ]).toEqual([-16000, 12400, 18000, 5600, 30, 3600, 120]);
});
it('charged exit and repurchase', () => {
  const rows = [
    tx('10', '100', 'BUY', { brokerage: '20' }),
    tx('10', '120', 'SELL', { gst: '10' }),
  ];
  const {
    events: [a, s],
    holdings: [p],
  } = run(...rows);
  expect([+a.cost, +s.cost, +s.real, +p.qty]).toEqual([-1020, 1190, 170, 0]);
  expect(+run(...rows, tx()).holdings[0].cost).toBe(1000);
});
it('fractional fund SIP, redemption and reinvestment', () => {
  const t = (qty: string, type: Tx['type']) =>
    tx(qty, '10', type, { asset: 'Fund', exchange: 'AMFI', symbol: '123456' });
  const r = run(
    t('0.1', 'SIP'),
    t('0.2', 'SIP'),
    t('0.3', 'REDEMPTION'),
    t('', 'DIVIDEND'),
    t('1', 'BUY'),
  );
  expect([+r.holdings[0].qty, +r.income, +r.cash]).toEqual([1, 10, 0]);
});
it('split, bonus and paired transfers preserve basis', () => {
  const rows = [
    tx(),
    tx('2', '', 'STOCK_SPLIT'),
    tx('5', '', 'BONUS'),
    tx('10', '', 'TRANSFER_OUT', { peer: 'Other' }),
  ];
  const r = replay({ ...b, rows }, 'Other');
  expect([+r.holdings[0].qty, +r.holdings[0].cost, +run(...rows).holdings[0].qty]).toEqual([
    10, 500, 25,
  ]);
  expect(() => run(...rows, tx('2', '', 'STOCK_SPLIT'))).toThrow();
});
it('replays corrections and refuses short sales across accounts, time and undo', () => {
  const a = tx('10', '100', 'BUY', { batch: 'a', time: '10:00' }),
    s = tx('10', '200', 'SELL', { time: '11:00' });
  for (const v of [
    revise(a, { qty: '1' }),
    revise(a, { account: 'Other' }),
    revise(a, { void: true }),
    revise(a, { time: '12:00' }),
  ])
    expect(() => run(v, s)).toThrow();
  expect(() => replay(undo({ ...b, rows: [a, s] }, 'a'))).toThrow();
  expect(+run(s, a).events[1].real).toBe(1000);
  expect(replay(book()).holdings).toEqual([]);
});
it('uses dated FX', () => {
  const a = tx('1', '100', 'BUY', { asset: 'Foreign', exchange: 'NYSE', currency: 'USD' });
  expect(() => run(a)).toThrow(/FX/);
  expect(
    +run({ ...a, fx: '80' }, { ...a, id: 'sale', type: 'SELL', fx: '82' }).events[1].real,
  ).toBe(200);
});
const solve = (values: number[], dates = ['2025-01-01', '2026-01-01', '2027-01-01']) =>
  xirr(values.map((amount, i) => ({ date: dates[i], amount, included: true, label: '' }))).rate;
it('annual, negative and irregular Excel XIRRs', () => {
  expect(solve([-100000, 110000])).toBeCloseTo(0.1, 10);
  expect(solve([-100, 80])).toBeCloseTo(-0.2, 10);
  expect(
    solve(
      [-10000, 2750, 4250, 3250, 2750],
      ['2008-01-01', '2008-03-01', '2008-10-30', '2009-02-15', '2009-04-01'],
    ),
  ).toBeCloseTo(0.373362535, 7);
});
it('declines ambiguous, same day, invalid and missing flows', () => {
  for (const v of [[], [1], [1, 2], [-100, 230, -132], [NaN, 2]]) expect(solve(v)).toBeNull();
  expect(solve([-1, 2], ['2025-01-01', '2025-01-01'])).toBeNull();
});
