import { it, expect } from 'vitest';
import * as X from 'xlsx';
import { book, undo } from './model';
import { parse, inspect, workbook, commitBatch, numeric, dateOf } from './csv';
const opts = {
  b: book(),
  account: 'Main',
  asset: 'Indian' as const,
  currency: 'INR',
  format: 'Auto',
  skip: [],
  keep: [],
  batch: 'one',
};
async function fixture(rows: (string | number)[][], bookType: 'xls' | 'xlsx' = 'xlsx') {
  const w = X.utils.book_new();
  X.utils.book_append_sheet(w, X.utils.aoa_to_sheet([['Cover']]), 'Info');
  X.utils.book_append_sheet(w, X.utils.aoa_to_sheet(rows), 'Positions');
  return workbook(X.write(w, { bookType, type: 'array' }));
}
it('reads institutional disclosures and stages unknown basis without generating trades', async () => {
  const f = await fixture([
    ['Fund'],
    ['As on October 31, 2024'],
    [],
    ['Rs. in Lakhs'],
    ['Name of the instrument', 'Quantity', 'Market/Fair Value', 'Exchange'],
    ['Equity & Equity related'],
    ['TCS', 200, 12000, 'NSE'],
    ['Sub Total'],
    ['Index Futures', 2, 3],
    ['Disclaimer'],
    ['Example Limited', 3, 2],
  ]);
  expect(f).toMatchObject({
    index: 1,
    start: 4,
    scale: 100000,
    snapshot: true,
    detectedStatementDate: '2024-10-31',
  });
  const r = inspect(f, opts);
  expect(r.preview.filter((x) => x.status === 'Excluded')).toHaveLength(3);
  expect(r.preview.filter((x) => x.status === 'Unsupported')).toHaveLength(1);
  expect(r.preview[1]).toMatchObject({ n: 7, reference: '6000000' });
  expect(r.approved).toHaveLength(0);
  expect(r.preview.at(-1)?.status).toBe('Needs Review');
  const sim = inspect(f, { ...opts, skip: [11] });
  expect(sim.pending[0].qty).toBe('200');
  expect(sim.preview[1].reference).toBe('6000000');
  const b = commitBatch(opts.b, sim, 'test');
  expect(b.rows).toHaveLength(0);
  expect(inspect(f, { ...opts, b }).pending).toHaveLength(0);
  expect(undo(b, 'one').pending).toHaveLength(0);
});
it.each(['xls', 'xlsx'] as const)('preserves known cost and serial dates %s', async (type) => {
  const f = await fixture(
    [
      ['Symbol', 'ISIN', 'Quantity Available', 'Average Price', 'Date'],
      ['TCS.NS', 'INE467B01029', 5, '₹1,234.56', 45292],
    ],
    type,
  );
  const r = inspect(f, opts);
  expect(r.approved[0]).toMatchObject({
    price: '1234.56',
    type: 'OPENING_BALANCE',
    date: '2024-01-01',
  });
  expect(inspect({ ...f, epoch: true }, opts).preview[0].date).toBe('2028-01-02');
  expect(inspect(f, { ...opts, b: commitBatch(opts.b, r, 'test') }).approved).toHaveLength(0);
});
it('normalizes trades, missing actions and reporting currency', () => {
  const f = parse(
    'symbol\ttrade_date\texchange\ttrade_type\tquantity\tprice\nTCS\t2024-01-02\tNSE\tB\t2\t100\nTCS\t\tNSE\t\t\t',
  );
  const r = inspect(f, opts);
  expect(r.approved[0].type).toBe('BUY');
  expect(r.preview[1].type).toBe('');
  expect(r.preview[1].issues.length).toBeGreaterThan(2);
  expect(numeric('(₹1,23,456.70)')).toBe('-123456.70');
  expect(dateOf('31-Oct-2024', 'Auto')).toBe('2024-10-31');
  expect(
    inspect(parse('symbol,exchange,qty,market value\nMSFT,NASDAQ,3,₹100'), opts).preview[0].issue,
  ).toMatch(/currency/);
  expect(
    inspect(parse('symbol,exchange,qty,market value,ltp\nTCS,NSE,10,1000,100'), {
      ...opts,
      scale: 100000,
    }).preview[0].issue,
  ).toMatch(/multiplier/);
});

import { report } from './report';
import { seal, unseal } from './backup';
it('restores unpriced openings without a gain or IRR', async () => {
  const review = inspect(parse('Symbol,Quantity,Market Value\nTCS.NS,2,9000'), opts);
  const b = commitBatch(opts.b, review, 'Holdings');
  const [saved] = await unseal(await seal([b], 'testing only'), 'testing only');
  expect(saved.pending).toEqual(review.pending);
  expect(report(saved, '', {})).toMatchObject({ gain: null, irr: { rate: null } });
});
it('keeps manual edits, dates and trade basis independent', () => {
  const f = parse(
    'symbol,trade_date,exchange,trade_type,quantity,price\nTCS,2024-01-01T23:59:00-07:00,NSE,Purchase,1,100',
  );
  f.rows[0].edits.qty = '1.25';
  expect(inspect(f, opts).approved[0]).toMatchObject({
    qty: '1.25',
    type: 'BUY',
    date: '2024-01-01',
  });
  expect(f.rows[0].cells[4]).toBe('1');
  expect(inspect(parse('symbol,exchange,qty,price\nTCS,NSE,1,50'), opts).pending[0].price).toBe('');
});
