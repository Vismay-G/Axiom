import { report } from './report';
import { tables } from './cas';
import { rowsOf } from './statements';
import { expect, it } from 'vitest';
import { detect, lines, profiles, statement } from './statements';
import { inspect, commitBatch, parse } from './csv';
import { book, blank, undo, revise, type Tx } from './model';
import { replay } from './engine';
const o = {
  b: book(),
  account: 'Main',
  asset: 'Indian' as const,
  currency: 'INR',
  batch: 'new',
  skip: [],
  keep: [],
  format: 'DMY',
};
const heading = [
  'Period 01-Jan-2024 to 31-Jan-2024',
  'Folio No: 12345678',
  'Direct Growth AMFI 120503 ISIN INF123456789',
  'Date Transaction Amount Units NAV Balance',
];
it('orders fragments, carries account context and ignores repeated headers', () => {
  expect(
    lines(
      ['B', 'A'].map((str, i) => ({
        str,
        transform: [1, 0, 0, 1, 20 - i * 10, 100],
      })),
    ),
  ).toEqual(['A B']);
  for (const issuer of profiles.slice(8)) {
    const f = statement([
      issuer,
      ...heading,
      '12-Jan-2024 SIP',
      '100 1 100 1',
      'Page 2',
      heading[3],
      '13-Jan-2024 SIP 100 1 100 2',
    ]);
    expect(f.detectedStatementDate).toBe('2024-01-31');
    expect(f.snapshot).toBe(false);
    expect(inspect(f, o).approved).toHaveLength(2);
  }
  expect(() => statement([])).toThrow(/Scanned/);
  expect(statement(['NSDL', 'As on 31-Jan-2024', 'INE467B01029 TCS 10 100 1000']).snapshot).toBe(
    true,
  );
});
it('recognizes branded synthetic tradebooks and preserves partial fills', () => {
  for (const brand of profiles.slice(1, 8)) {
    const f = parse(
      brand +
        '\nTrade Date,Stock Code,B/S,Trade Qty,Trade Rate,Trade No,Order ID\n12/01/2024,NSE:TCS,B,1,100,X,A\n12/01/2024,NSE:TCS,B,1,100,Y,A',
    );
    expect(detect(f, '')).toBe(brand);
    const r = inspect(f, { ...o, broker: brand });
    expect(r.approved.map((t) => t.order)).toEqual(['A', 'A']);
    const b = commitBatch(o.b, r, brand);
    expect(inspect(f, { ...o, b, broker: brand }).preview[0].status).toBe('Duplicate');
    expect(inspect(f, { ...o, b, broker: 'CDSL' }).preview[0].status).toBe('Warning');
  }
});
const trade = parse('Date,Symbol,Qty,Price,Action\n2024-01-02,TCS,2,100,BUY');
const opening: Tx = {
  ...blank(),
  type: 'OPENING_BALANCE',
  date: '2024-02-01',
  symbol: 'TCS',
  qty: '2',
  price: '',
};
it('only replaces a reconciled unknown opening and restores it on undo', () => {
  const opts = { ...o, b: { ...o.b, pending: [opening] }, openings: [2] };
  const r = inspect(trade, opts);
  expect(r.error).toBe('');
  const b = commitBatch(opts.b, r, 'test');
  expect(b.pending).toHaveLength(0);
  expect(undo(b, 'new').pending).toEqual([opening]);
  expect(() => undo({ ...b, rows: [revise(b.rows[0], { qty: '3' })] }, 'new')).toThrow(/edits/);
  expect(
    inspect(trade, {
      ...opts,
      b: { ...o.b, pending: [{ ...opening, qty: '3' }] },
    }).error,
  ).toMatch(/mismatch/);
});
it('books fractional fund legs and cash-neutral reinvestment', () => {
  const f = parse(
    'Date,Scheme Code,Action,Units,NAV,Amount,Asset Type\n' +
      ['SIP', 'STP In', 'STP Out', 'Switch-in', 'Switch-out', 'SWP', 'IDCW reinvestment']
        .map((a, i) => '2024-01-0' + (i + 1) + ',120503,' + a + ',0.25,100,25,Fund')
        .join('\n'),
  );
  const r = inspect(f, o);
  expect(r.approved).toHaveLength(7);
  const result = replay(commitBatch(o.b, r, 'CAMS'));
  expect(result.cash.toFixed()).toBe('0');
  expect(result.holdings[0].qty.toFixed()).toBe('0.25');
});

it('limits absent holdings to confirmed coverage and the statement date', () => {
  const b = {
    ...o.b,
    rows: [
      { ...blank(), symbol: 'TCS', qty: '2', price: '10', date: '2024-01-01' },
      { ...blank(), symbol: 'INFY', qty: '1', price: '20', date: '2024-03-01' },
    ],
  };
  const f = parse('Symbol,Quantity,Current Price,Exchange\nRELIANCE.NS,1,10,NSE');
  const opts = { ...o, b, snapshot: true, statement: '2024-02-01' };
  expect(inspect(f, opts).absent).toEqual([]);
  expect(inspect(f, { ...opts, complete: true }).absent.map((x) => x.symbol)).toEqual(['TCS']);
});

it('values accepted unknown costs separately from acquisition metrics', () => {
  const f = parse('Symbol,Quantity,Current Price,Exchange\nTCS.NS,2,500,NSE');
  const review = inspect(f, { ...o, snapshot: true, statement: '2026-06-30' });
  expect(review.pending).toHaveLength(1);
  const b = commitBatch(o.b, review, 'snapshot');
  const before = report(b, 'Main', {}, '2026-06-29');
  expect(before.open).toHaveLength(0);
  const r = report(b, 'Main', {}, '2026-06-30');
  expect(r.open[0].qty.toFixed()).toBe('2');
  expect(r.open[0].avg).toBeNull();
  expect(r.value).toBe(1000);
  expect(r.gain).toBeNull();
  expect(r.irr.rate).toBeNull();
  expect(r.history).toEqual([]);
  expect(
    report(
      b,
      'Main',
      { 'TCS.NS': { currency: 'INR', fetched: 1, points: [['2026-07-01', 510]] } },
      '2026-07-01',
    ).value,
  ).toBe(1020);
  expect(b.pending![0].price).toBe('');
});
it('rebuilds reordered columns and reports invalid input on its original page', () => {
  const row = (page: number, ...values: string[]) => ({
    ...rowsOf(
      values.map((str, i) => ({ str, transform: [1, 0, 0, 1, [25, 106, 245, 305, 480][i], 400] })),
    )[0],
    page,
  });
  const header = ['Price', 'Date', 'Quantity', 'Symbol', 'Transaction'];
  const f = tables([
    row(1, 'CDSL Consolidated Account Statement'),
    row(1, ...header),
    row(1, '1,25,000.00', '01-Jun-2026', '2', 'TEST', 'BUY'),
    row(2, ...header),
    row(2, '125,000.00', '02-Jun-2026', '(1)', 'TEST', 'SELL'),
    row(2, 'invalid', '03-Jun-2026', '2', 'TEST', 'BUY'),
  ]);
  expect(f.cas?.diagnostics).toMatchObject([
    { page: 2, section: 'Equity transactions', reason: 'Invalid number in price' },
  ]);
  expect(inspect(f, o).approved.map((t) => [t.type, t.price, t.qty])).toEqual([
    ['BUY', '125000.00', '2'],
    ['SELL', '125000.00', '1'],
  ]);
});
