import { it, expect } from 'vitest';
import { book, blank, type Tx } from './model';
import { inspect, parse, ledgerCsv } from './csv';
import { periodGain, report } from './report';
import { xirr } from './xirr';
const b = book(),
  opts = {
    b,
    account: 'Main',
    currency: 'INR',
    format: 'Auto',
    asset: 'Indian' as const,
    skip: [],
    keep: [],
    batch: 'test',
  };
const t = (values: Partial<Tx> = {}): Tx => ({
  ...blank(),
  date: '2025-01-01',
  symbol: 'TCS',
  qty: '10',
  price: '100',
  ...values,
});
const market = {
  'TCS.NS': {
    currency: 'INR',
    fetched: 1,
    points: [
      ['2025-01-01', 110],
      ['2025-01-02', 120],
      ['2025-01-03', 150],
    ] as [string, number][],
  },
};
it('uses unit price even if total follows it and refuses implicit amount-only trade pricing', () => {
  const row = '2025-01-01,TCS,BUY,10,';
  const header = 'Date,Symbol,Action,Qty,';
  expect(inspect(parse(header + 'Price,Amount\n' + row + '100,1000'), opts).summary.purchases).toBe(
    '1000',
  );
  expect(inspect(parse(header + 'Amount\n' + row + '1000'), opts).approved).toHaveLength(0);
  expect(inspect(parse('Date,Action,Amount\n2025-01-01,DEPOSIT,800'), opts).summary.net).toBe(
    '800',
  );
});
it('flags similar manual fills missing broker metadata without blocking distinct executions', () => {
  const first = t();
  const imported = t({ time: '12:40:00', isin: 'INE467B01029', brokerage: '3', ref: '456' });
  const review = inspect(parse(ledgerCsv([imported])), { ...opts, b: { ...b, rows: [first] } });
  expect(review.preview[0].status).toBe('Warning');
  expect(review.approved).toHaveLength(0);
});
it('normalises execution times and rejects contradictory currency symbols', () => {
  const f = inspect(
    parse(ledgerCsv([t({ time: '10:15' }), t({ time: '10:15:00' }), t({ price: '$100' })])),
    opts,
  );
  expect(f.preview.map((x) => x.status)).toEqual(['Ready', 'Warning', 'Error']);
});
it('infers exchange from the asset on each mapped row', () => {
  const f = inspect(
    parse('Date,Symbol,Action,Qty,Price,Asset Type\n2025-01-01,120503,SIP,1,100,Fund'),
    opts,
  );
  expect(f.approved[0].exchange).toBe('AMFI');
});
it('respects the as-of cutoff for both sales and closing prices, including first-day fees', () => {
  const r = report(
    { ...b, rows: [t({ brokerage: '10' }), t({ date: '2025-01-03', type: 'SELL' })] },
    '',
    market,
    '2025-01-02',
  );
  expect(r.value).toBe(1200);
  expect(r.rows[0].change).toBeCloseTo(120 / 110 - 1);
  expect(periodGain(r, r.history[0], r.history[1])).toBe(190);
  expect(r.gain).toBe(190);
});
it('reports cash deficits against the actual sender of a transfer in', () => {
  const v = {
    ...b,
    cash: true,
    accounts: ['Main', 'Two'],
    rows: [t({ type: 'TRANSFER_IN', symbol: '', qty: '', peer: 'Two' })],
  };
  expect(report(v, 'Two', {}, '2025-01-01').value).toBeNull();
  expect(report(v, 'Main', {}, '2025-01-01').value).toBe(100);
});
it('does not invent a cash flow from decimal cancellation', () => {
  const amounts = [0.1, 0.2, -0.3, -1e-16];
  expect(
    xirr(
      amounts.map((amount, i) => ({
        amount,
        date: i < 3 ? '2025-01-01' : '2026-01-01',
        label: '',
        included: true,
      })),
    ).rate,
  ).toBeNull();
});
it('does not report exited XIRR on unresolved splits', () => {
  const quotes = { 'TCS.NS': { ...market['TCS.NS'], splits: [{ date: '2025-01-02', factor: 2 }] } };
  const r = report(
    { ...b, rows: [t(), t({ date: '2025-01-03', type: 'SELL', price: '150' })] },
    '',
    quotes,
    '2025-01-03',
  );
  expect(r.rows[0].irr.rate).toBeNull();
  expect(r.value).toBeNull();
});
