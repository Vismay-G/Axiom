import { matrix } from './correlations.worker';
import { it, expect } from 'vitest';
import {
  link,
  irr,
  episodes,
  concentration,
  risk,
  compound,
  contribution,
  iso,
  day,
  rolling,
} from './analytics';
import { reconstruct } from './history.worker';
import { blank, book, today } from './model';
function path(values: number[], flows: number[] = [], step = 1) {
  return link(
    values.map((value, i) => ({
      date: iso(i * day * step),
      value,
      flow: flows[i] || 0,
      index: value,
    })),
  );
}
it('absolute return and linked growth', () => {
  const x = path([100000, 110000])[1];
  expect((x.value - x.capital) / x.capital).toBeCloseTo(0.1);
  expect(x.wealth - 1).toBeCloseTo(0.1);
});
it('end-of-day deposits buy equivalent units without investment gains', () => {
  const x = path([100000, 210000, 231000], [0, 100000]);
  expect(x[2].wealth - 1).toBeCloseTo(0.21);
  expect(x[1].draw).toBe(0);
});
it('365-day investor returns', () =>
  expect(irr(path([100000, 110000], [], 365)).rate).toBeCloseTo(0.1, 8));
it('drawdowns distinguish recovery from depth', () => {
  const e = episodes(path([100, 75, 90, 100, 95]));
  expect(e).toHaveLength(2);
  expect(e[0].depth).toBe(-0.25);
  expect(1 / (1 + e[0].depth) - 1).toBeCloseTo(0.333333, 6);
  expect(e[1].recovery).toBe('Open');
});
it('effective holdings', () =>
  expect(concentration([0.25, 0.25, 0.25, 0.25])).toEqual({ hhi: 0.25, effective: 4 }));
it('identical variable series', () => {
  const a = [0.12, 0.03, -0.01],
    s = risk(a, a, 0);
  expect(s.beta).toBe(1);
  expect(s.correlation).toBeCloseTo(1);
  expect(s.tracking).toBe(0);
  expect(s.information).toBeNaN();
  expect(risk([0, 0], [0, 0], 0).beta).toBeNaN();
});
it('calendar compounding', () => expect(compound([0.1, -0.1])).toBeCloseTo(-0.01));
it('gain on a five percent weight', () => expect(contribution(0.05 * 0.2, 1, 1)).toBeCloseTo(0.01));
it('rolling windows never use future prices', () => {
  const x = rolling(path([100, 80, 90]), 0, 2);
  expect(x[1][0]).toBeNaN();
  expect(x[2][0]).toBeCloseTo(-0.1);
});
it('replay includes dividends once and refuses stale closes', () => {
  const date = iso(Date.parse(today()) - 9 * day),
    t = { ...blank(), symbol: 'TCS', qty: '10', price: '100', date };
  const b = {
    ...book(),
    rows: [
      t,
      {
        ...blank(),
        type: 'DIVIDEND' as const,
        symbol: 'TCS',
        price: '10',
        date: iso(Date.parse(date) + day),
      },
    ],
  };
  const { history } = reconstruct({
    b,
    account: '',
    currency: 'INR',
    weights: [],
    data: { 'TCS.NS': { points: [[date, 100]], currency: 'INR', fetched: 0 } },
  });
  expect(link(history)[1].wealth).toBeCloseTo(1.01);
  expect(history.at(-1)?.value).toBeNaN();
});
const end = today(),
  start = iso(Date.parse(end) - day);
const quote = {
  currency: 'INR',
  fetched: 1,
  points: [
    [start, 100],
    [end, 110],
  ] as [string, number][],
};
const purchase = { ...blank(), symbol: 'TCS', date: start, qty: '10', price: '100' };
const options = {
  currency: 'INR',
  account: '',
  weights: [] as [string, number][],
  data: { 'TCS.NS': quote },
};
it('does not invent basis or backdate an unknown-cost snapshot', () => {
  const r = reconstruct({ ...options, b: { ...book(), pending: [{ ...purchase, price: '' }] } });
  expect(r.unknown).toBe(true);
  expect(r.history[1].unreal).toBeNaN();
  expect(link(r.history)[1].wealth).toBeCloseTo(1.1);
});
it('nets transfers and prices account boundaries at the transfer close', () => {
  const b = {
    ...book(),
    accounts: ['Main', 'Other'],
    rows: [
      purchase,
      { ...blank(), symbol: 'TCS', qty: '5', type: 'TRANSFER_OUT' as const, peer: 'Other' },
    ],
  };
  const all = reconstruct({ ...options, b }).history;
  expect(all[1].accounts).toEqual({ Main: 550, Other: 550 });
  expect(all[1].flow).toBe(0);
  const main = reconstruct({ ...options, b, account: 'Main' }).history;
  expect(main[1].flow).toBe(-550);
  expect(link(main)[1].wealth).toBeCloseTo(1.1);
});
it('compares converted portfolio and daily weighted index with no double splits', () => {
  const b = {
    ...book(),
    rows: [purchase, { ...blank(), symbol: 'TCS', qty: '2', type: 'STOCK_SPLIT' as const }],
  };
  const r = reconstruct({
    ...options,
    b,
    weights: [
      ['TCS.NS', 0.5],
      ['B', 0.5],
    ],
    currency: 'USD',
    data: {
      'TCS.NS': {
        ...quote,
        points: [
          [start, 100],
          [end, 55],
        ],
        splits: [{ date: end, factor: 2 }],
      },
      B: {
        ...quote,
        points: [
          [start, 100],
          [end, 100],
        ],
      },
      'INRUSD=X': {
        currency: 'USD',
        points: [
          [start, 0.01],
          [end, 0.02],
        ],
        fetched: 1,
      },
    },
  });
  const x = link(r.history)[1];
  expect(x.wealth).toBeCloseTo(2.2);
  expect(x.relative).toBeCloseTo(2.1);
  expect(r.history[1].unreal).toBeCloseTo(2);
});
it('cash-only withdrawal is not a loss', () => {
  const b = {
    ...book(),
    cash: true,
    rows: [
      { ...blank(), date: start, type: 'DEPOSIT' as const, price: '1000' },
      { ...blank(), type: 'WITHDRAWAL' as const, price: '300' },
    ],
  };
  expect(link(reconstruct({ ...options, b }).history)[1].wealth).toBe(1);
});
it('replays 100,000 events and 200 securities', () => {
  const b = {
    ...book(),
    rows: Array.from({ length: 100000 }, (_, i) => ({
      ...purchase,
      id: String(i),
      symbol: 'TEST' + (i % 200),
      ref: 'execution' + i,
    })),
  };
  const data = Object.fromEntries(
    Array.from({ length: 200 }, (_, i) => ['TEST' + i + '.NS', quote]),
  );
  const r = reconstruct({ ...options, b, data });
  expect(r.history[1].value).toBe(110000000);
  expect(link(r.history)[1].wealth).toBeCloseTo(1.1);
}, 120000);
it('matches actual common closes without filling missing days', () => {
  const a = new Map([
    ['a', 10],
    ['b', 50],
    ['c', 12],
    ['d', 9],
  ]);
  const b = new Map([
    ['a', 20],
    ['c', 24],
    ['d', 18],
  ]);
  const pair = matrix([a, b])[0][1];
  expect(pair.n).toBe(2);
  expect(pair.v).toBeCloseTo(1);
});
it('benchmark simulation matches dated deposits and withdrawals', () => {
  const x = link(
    [100, 110, 121].map((index, i) => ({
      index,
      value: [100, 210, 211][i],
      date: iso(day * i),
      flow: [0, 100, -20][i],
    })),
  );
  expect(x[2].equivalent).toBeCloseTo(211);
  expect(x[2].relative).toBeCloseTo(1.21);
  expect(x[2].wealth).toBeCloseTo(1.21);
});
it('corrected sale replays FIFO and closed positions', () => {
  const sell = { ...blank(), symbol: 'TCS', type: 'SELL' as const, price: '120', qty: '10' };
  const r = reconstruct({ ...options, b: { ...book(), rows: [purchase, sell] } });
  expect(r.history[1].value).toBe(0);
  expect(r.history[1].trades[0].real).toBe(200);
  const corrected = reconstruct({
    ...options,
    b: { ...book(), rows: [purchase, { ...sell, qty: '5' }] },
  });
  expect(corrected.history[1].unreal).toBe(50);
  expect(corrected.history[1].trades[0].real).toBe(100);
  expect(link(corrected.history)[1].wealth).toBeCloseTo(1.15);
});
