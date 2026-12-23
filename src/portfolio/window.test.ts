import { it, expect, vi, afterEach } from 'vitest';
import { day, iso } from './analytics';
import { generate, makePlan, syncWindow } from './planning';
import { defaults, simulate } from './simulation';
import { report } from './report';
import type { Series } from './markets';
const symbol = 'TCS.NS';
const end = '2026-12-23';
const initial = { ...defaults(), symbol, capital: 100000, start: '2025-12-23', end };
const make = (start: string) => makePlan(symbol, { start }, initial.capital);
const cfg = (start: string) => syncWindow({ ...initial, plans: [make(start)] });
afterEach(() => vi.useRealTimers());
function clock() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-23T12:00:00Z'));
}
// Observed contemporaneous entry closes. Synthetic intervening marks isolate
// date math and duration from dividend and corporate action history.
function prices(session: string, price: number): Record<string, Series> {
  const points: [string, number][] = [['2009-12-31', price]];
  for (let t = Date.parse(session); t < Date.parse(end); t += day) points.push([iso(t), price]);
  points.push([end, 2500]);
  return { [symbol]: { currency: 'INR', points, fetched: 1 } };
}
it.each([
  ['2025-01-01', '2025-01-01', 4112.45, 24],
  ['2023-01-01', '2023-01-02', 3261.45, 30],
  ['2020-01-01', '2020-01-01', 2167.6, 46],
  ['2015-01-01', '2015-01-01', 2545.55, 39],
  ['2010-01-01', '2010-01-04', 751.65, 133],
] as const)(
  'replays TCS from %s through the unchanged valuation date',
  (start, session, price, qty) => {
    clock();
    const c = cfg(start),
      data = prices(session, price);
    expect(c.start).toBe(start);
    const v = simulate({ ...c, start: initial.start }, data, [symbol]);
    expect(v.rows[1]).toMatchObject({ date: session, price: String(price), qty: String(qty) });
    const r = report(v, '', data, end);
    const days = (Date.parse(end) - Date.parse(start)) / day;
    expect(r.history).toHaveLength(days + 1);
    expect(r.history[0].date).toBe(start);
    expect(r.history.at(-1)?.date).toBe(end);
    expect(r.history.every((x) => x.value != null)).toBe(true);
    const terminal = 100000 + qty * (2500 - price);
    expect(r.value).toBeCloseTo(terminal, 2);
    expect(r.irr.rate).toBeCloseTo((terminal / 100000) ** (365 / days) - 1, 6);
  },
);
it('schedules all monthly TCS installments from January 2015 despite a hidden later lump sum date', () => {
  clock();
  const first = '2015-01-01';
  const c = syncWindow({
    ...initial,
    plans: [
      {
        ...make(initial.start),
        first,
        kind: 'SIP',
        recurring: 10000,
        funding: 'External contribution',
      },
    ],
  });
  const data = prices(first, 2545.55);
  const v = simulate({ ...c, start: initial.start }, data, [symbol]);
  expect(v.entries).toHaveLength(144);
  expect(v.entries?.[0]).toMatchObject({ execution: first, status: 'Executed' });
  expect(v.entries?.at(-1)).toMatchObject({ execution: '2026-12-01', status: 'Executed' });
  expect(v.rows.filter((x) => x.type === 'BUY')).toHaveLength(144);
  expect(report(v, '', data, end).deposits).toBe(1540000);
});
it('tracks independent investments, extras and deposits without moving sibling dates', () => {
  clock();
  const plans = [
    make('2015-01-01'),
    makePlan('RELIANCE.NS', { start: '2018-01-01' }, 500),
    makePlan('BTC-USD', { start: '2020-01-01' }, 500),
  ];
  const c = syncWindow({ ...initial, plans, end: '2024-06-01' });
  expect(c.start).toBe('2015-01-01');
  expect(c.plans).toBe(plans);
  expect(c.end).toBe('2024-06-01');
  expect(syncWindow({ ...c, plans: plans.slice(1) }).start).toBe('2018-01-01');
  expect(
    syncWindow({ ...c, deposit: { ...makePlan('', { start: '2011-01-01' }), recurring: 100 } })
      .start,
  ).toBe('2011-01-01');
  expect(
    syncWindow({ ...c, plans: [{ ...plans[0], kind: 'Custom', extras: '2009-02-10/100' }] }).start,
  ).toBe('2009-02-10');
});
it('respects fixed, paper and invalid windows', () => {
  clock();
  const c = { ...initial, plans: [make('2015-01-01')] };
  const fixed = syncWindow({ ...c, fixedStart: true });
  expect(fixed.start).toBe(initial.start);
  expect(() => generate(fixed)).toThrow(/before the selected/);
  expect(syncWindow({ ...c, mode: 'Paper' }).start).toBe(initial.start);
  expect(() => generate({ ...cfg('2015-01-01'), end: '2026-12-24' })).toThrow(/future/);
  expect(() => generate(cfg('2026-12-24'))).toThrow(/valuation date/);
  expect(() => generate(cfg('2015-02-29'))).toThrow(/calendar/);
  expect(() =>
    generate({
      ...c,
      plans: [{ ...make(c.start), kind: 'SIP', recurring: 10, end: '2025-01-01' }],
    }),
  ).toThrow(/Last installment/);
});
it('never fills before inception or across a gap longer than seven days', () => {
  clock();
  const data = prices('2010-01-12', 751.65);
  for (const start of ['2009-12-30', '2010-01-01']) {
    const v = simulate(cfg(start), data, [symbol]);
    expect(v.entries?.[0].status).toBe('Missing coverage');
    expect(v.rows.some((x) => x.type === 'BUY')).toBe(false);
  }
});
