import { expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { openDB, deleteDB } from 'idb';
import { read, write } from './storage';
import { seal, unseal, restore } from './backup';
import { inspect, parse, ledgerCsv, commitBatch, dateOf, numeric } from './csv';
import { blank, book, undo, revise, type Tx } from './model';
import { report } from './report';
import { workbook } from './excel';
import { replay } from './engine';
const buy = { ...blank(), date: '2024-01-01', symbol: 'TCS', price: '100', qty: '10' };
const b = { ...book(), rows: [buy] };
const opts = {
  b: book(),
  account: 'Main',
  currency: 'INR',
  asset: 'Indian' as const,
  format: 'Auto',
  skip: [],
  keep: [],
  batch: 'import',
};
const market = {
  'TCS.NS': {
    currency: 'INR',
    fetched: 1,
    points: [
      ['2024-01-01', 110],
      ['2024-01-02', 120],
      ['2024-01-03', 130],
      ['2024-01-04', 140],
    ] as [string, number][],
  },
};
const extra = (type: Tx['type'], date: string, qty: string, price: string): Tx => ({
  ...blank(),
  type,
  date,
  qty,
  price,
  symbol: 'TCS',
});
it('rebuilds historical holdings before and after sales, including consolidated accounts', () => {
  const book = {
    ...b,
    rows: [buy, extra('SELL', '2024-01-02', '4', '120'), extra('SELL', '2024-01-03', '6', '130')],
  };
  for (const scope of ['', 'Main']) {
    const r = report(book, scope, market, '2024-01-04');
    expect(r.history.map((x) => x.value)).toEqual([1100, 720, 0, 0]);
    expect(r.real).toBe(260);
    expect(r.irr.flows).toHaveLength(3);
    expect(report(structuredClone(book), scope, market, '2024-01-04').history).toEqual(r.history);
  }
});
it('does not double count retained income, deposits or purchases', () => {
  const deposit = { ...extra('DEPOSIT', '2024-01-01', '', '1100'), symbol: '' };
  const div = extra('DIVIDEND', '2024-01-02', '', '20');
  const r = report({ ...b, cash: true, rows: [deposit, buy, div] }, '', market, '2024-01-03');
  expect([r.cash, r.value, r.gain]).toEqual([120, 1420, 320]);
  expect(r.irr.flows.filter((x) => x.included).map((x) => x.amount)).toEqual([-1100, 1420]);
});
it('withholds incomplete prices, FX and unbalanced account returns', () => {
  expect(report(b, '', {}).value).toBeNull();
  expect(report({ ...b, cash: true }, '', market).irr.rate).toBeNull();
  const foreign = {
    ...b,
    rows: [
      {
        ...buy,
        asset: 'Foreign' as const,
        symbol: 'ABC',
        exchange: 'NYSE',
        currency: 'USD',
        fx: '80',
      },
    ],
  };
  const stocks = { ABC: { ...market['TCS.NS'], currency: 'USD' } };
  expect(report(foreign, '', stocks).value).toBeNull();
  const m = {
    ...stocks,
    'USDINR=X': {
      currency: 'INR',
      points: [
        ['2024-01-01', 81],
        ['2024-01-02', 82],
      ] as [string, number][],
      fetched: 0,
    },
  };
  expect(report(foreign, '', m, '2024-01-02').history.map((h) => h.value)).toEqual([89100, 98400]);
});
it('maps BOM, preamble, tab, semicolon, quoted Indian amounts, currencies and ambiguous dates', () => {
  for (const sep of [';', '\t']) {
    const file = parse(
      '\ufeffExport\nTrade Date;Trading Symbol;Trade Type;Qty;Trade Price;Notes\n03/04/2024;TCS;BUY;2;"₹1,20,000.25";"one, two"'.replaceAll(
        ';',
        sep,
      ),
    );
    expect(inspect(file, opts).preview[0].issue).toMatch(/Ambiguous/);
    expect(inspect(file, { ...opts, format: 'DMY' }).approved[0]).toMatchObject({
      date: '2024-04-03',
      price: '120000.25',
      notes: 'one, two',
    });
  }
  expect(numeric('1,234,567.00')).toBe('1234567.00');
  expect(dateOf('04/03/2024', 'MDY')).toBe('2024-04-03');
  expect(() => parse('symbol,price\nTCS,"abc')).toThrow();
});
it('recognises the Zerodha equity header, rejects corrupt quantities and keeps separate fills', () => {
  const f = parse(
    'symbol,isin,trade_date,exchange,segment,series,trade_type,auction,quantity,price,trade_id,order_id,order_execution_time\n' +
      ['1', '2', '3']
        .map(
          (id) =>
            'TCS,INE467B01029,2024-01-02,NSE,EQ,EQ,buy,false,' +
            (id === '3' ? 'abc' : '2') +
            ',100,' +
            id +
            ',55,2024-01-02T10:00:00',
        )
        .join('\n'),
  );
  expect(f.zerodha).toBe(true);
  const r = inspect(f, opts);
  expect(r.preview.map((x) => x.status)).toEqual(['Ready', 'Ready', 'Error']);
  const existing = commitBatch(opts.b, r, 'test');
  expect(inspect(f, { ...opts, b: existing }).preview[0].status).toBe('Duplicate');
  expect(replay(undo(existing, 'import')).events).toHaveLength(0);
});
it('handles overlapping CSVs and manual entries without dropping lookalike fills', () => {
  const a = { ...buy, ref: 'one' };
  const f = parse(ledgerCsv([a, { ...a, price: '120' }, buy, { ...a, ref: 'two' }]));
  expect(inspect(f, { ...opts, b: { ...b, rows: [a] } }).preview.map((x) => x.status)).toEqual([
    'Duplicate',
    'Conflict',
    'Warning',
    'Ready',
  ]);
  expect(inspect(parse(ledgerCsv([buy, buy])), { ...opts, keep: [3] }).approved).toHaveLength(2);
  expect(ledgerCsv([{ ...buy, notes: '=cmd()' }])).toContain("'=cmd()");
});
it('restores encrypted history, rejects corruption, conflicting merges and wrong passwords', async () => {
  const file = await seal([b], 'testing-only');
  const [saved] = await unseal(file, 'testing-only');
  expect(saved).toEqual(b);
  expect(restore([b], saved, 'Merge')[0].rows).toHaveLength(1);
  expect(restore([b], saved, 'New')[1].id).not.toBe(b.id);
  expect(() => restore([b], { ...saved, rows: [revise(buy, { qty: '2' })] }, 'Merge')).toThrow();
  await expect(unseal(file, 'wrong-password')).rejects.toThrow();
  await expect(unseal(file.slice(0, -1), 'testing-only')).rejects.toThrow();
});
it('consolidates selected accounts and preserves paired transfers and cash', () => {
  const rows = [
    buy,
    { ...extra('TRANSFER_IN', '2024-01-02', '4', ''), account: 'Two', peer: 'Main' },
    { ...extra('TRANSFER_OUT', '2024-01-02', '', '50'), symbol: '', peer: 'Two' },
    { ...buy, id: 'other', account: 'Three' },
  ];
  const portfolio = { ...b, accounts: ['Main', 'Two', 'Three'], rows };
  const r = report(portfolio, ['Main', 'Two'], market, '2024-01-04');
  expect(r.value).toBe(1400);
  expect(r.partialTransfers).toBe(false);
  expect(+replay(portfolio, 'Two').cash).toBe(50);
  expect(+replay(portfolio, 'Two').holdings[0].cost).toBe(400);
  expect(report(portfolio, 'Two', market, '2024-01-04').irr.rate).toBeNull();
});
it('preserves split basis and withholds valuations for unrecorded corporate actions', () => {
  const quotes = { 'TCS.NS': { ...market['TCS.NS'], splits: [{ date: '2024-01-02', factor: 2 }] } };
  expect(report(b, '', quotes, '2024-01-03').value).toBeNull();
  const r = report(
    { ...b, rows: [buy, extra('STOCK_SPLIT', '2024-01-02', '2', '')] },
    '',
    quotes,
    '2024-01-03',
  );
  expect(r.history.map((x) => x.value)).toEqual([1100, 2400, 2600]);
  expect(r.cost).toBe(1000);
});
it('rejects failed writes without damaging persisted state', async () => {
  await deleteDB('axiom-portfolio');
  const state = await read();
  await expect(
    write({ ...state, books: [{ ...b, name: (() => 1) as unknown as string }] }),
  ).rejects.toThrow();
  expect(await read()).toEqual(state);
});
it('migrates version one and rejects stale writes without partial changes', async () => {
  await deleteDB('axiom-portfolio');
  const db = await openDB('axiom-portfolio', 1, {
    upgrade(db) {
      db.createObjectStore('ledger');
    },
  });
  await db.put('ledger', { books: [b], active: b.id, rev: 1 }, 'state');
  db.close();
  const state = await read();
  expect(state.hidden).toBe(false);
  await write({ ...state, hidden: true });
  await expect(write({ ...state, books: [] })).rejects.toThrow();
  expect((await read()).books).toEqual([b]);
});
it('round trips nine Excel sheets with dates, formulas and cached application results', async () => {
  const r = report(b, '', market, '2025-01-01');
  const w = await workbook(r);
  const out = await w.xlsx.writeBuffer();
  await w.xlsx.load(out);
  expect(w.worksheets).toHaveLength(9);
  expect(w.worksheets[1].getCell('F2').result).toEqual(r.value);
  expect(w.worksheets[6].getCell('A2').value).toBeInstanceOf(Date);
  expect(w.worksheets[6].getCell('B4').result).toBeCloseTo(r.irr.rate!);
});
