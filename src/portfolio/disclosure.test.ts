import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse, inspect, workbook } from './csv';
import { book } from './model';
import { indexListings, validISIN, reconcile, allocate } from './holdings';
import master from './listings.json';
const opts = {
  b: book(),
  master: indexListings(master.listings),
  account: 'Main',
  asset: 'Indian' as const,
  currency: 'INR',
  format: 'Auto',
  skip: [],
  keep: [],
  batch: 'one',
};
const fixture = process.env.AXIOM_DISCLOSURE;
it.runIf(fixture)('reconciles the original monthly disclosure locally', async () => {
  const f = await workbook(readFileSync(fixture!) as unknown as ArrayBuffer);
  const review = inspect(f, opts);
  const a = review.analysis!;
  const rows = a.lines.map((x, i) => ({
    ...x,
    status: review.preview[i].status,
    issues: review.preview[i].issues,
  }));
  const summary = reconcile(rows, a.published, 'INR');
  expect(rows).toHaveLength(343);
  expect(rows.filter((r) => r.status === 'Ready')).toHaveLength(63);
  expect(rows.filter((r) => r.status === 'Unsupported')).toHaveLength(46);
  expect(rows.filter((r) => r.status === 'Needs Review')).toHaveLength(0);
  expect(review.preview.filter((r) => r.autoFixes.length)).toHaveLength(0);
  expect(
    rows
      .filter((r) => r.asset === 'REIT' && r.status === 'Ready')
      .map((r) => r.symbol)
      .sort(),
  ).toEqual(['BIRET-RR', 'EMBASSY-RR', 'KRT-RR']);
  expect(
    rows
      .filter((r) => r.asset === 'International equity' && r.status === 'Ready')
      .map((r) => r.symbol)
      .sort(),
  ).toEqual(['AMZN', 'GOOGL', 'MSFT', 'NFLX']);
  expect(review.preview.filter((r) => r.analysisOnly)).toHaveLength(4);
  expect(review.pending).toHaveLength(59);
  expect(summary.unresolved.toFixed()).toBe('0');
  expect(a.exposure).toBe('-19809178000');
  expect(f.start).toBe(3);
  expect(f.detectedStatementDate).toBe('2026-10-31');
  expect(f.scale).toBe(100000);
  expect(a.published).toBe('1467845325000');
  expect(summary.diff!.lte(a.tolerance)).toBe(true);
  expect(rows.slice(2, 7).map((x) => x.symbol)).toEqual([
    'HDFCBANK',
    'POWERGRID',
    'ITC',
    'ICICIBANK',
    'COALINDIA',
  ]);
  expect(rows.filter((r) => r.n > 144).every((r) => r.status === 'Excluded')).toBe(true);
});
it('separates secondary schedules and preserves negative cash', () => {
  const f = parse(
    'Fund portfolio\nInstrument,Security ISIN,Quantity,Market Value (Rs. in Crores),% to net assets\nExample Bank,INE040A01034,10,2,100%\nSub Total,,,2,\nNet Receivables,,,(0.1),\nGrand Total,,,1.9,100%\nDerivatives\nOption,,2,500,',
  );
  const r = inspect(f, opts),
    a = r.analysis!;
  const rows = a.lines.map((x, i) => ({
    ...x,
    status: r.preview[i].status,
    issues: r.preview[i].issues,
  }));
  expect(f.document).toContain('disclosure');
  expect(reconcile(rows, a.published, 'INR').diff?.toFixed()).toBe('0');
  expect(rows[0].symbol).toBe('HDFCBANK');
  expect(allocate(rows.slice(0, 1), '2000000', a.published, false).positions[0].units).toBe('1');
  expect(validISIN('INE040A01033')).toBe(false);
});

import { money } from './HoldingsReview';
it('uses a preferred verified listing, respects overrides and handles no master', () => {
  const f = parse(
    'Instrument,Instrument ISIN,Quantity,Current Value\nExample Bank,ine040a01034,1,300',
  );
  const dual = indexListings([
    ['INE040A01034', 'BANK', 'Example Bank', 'NSE'],
    ['INE040A01034', '543210', 'Example Bank', 'BSE'],
  ]);
  expect(inspect(f, { ...opts, master: dual }).preview[0].status).toBe('Needs Review');
  expect(inspect(f, { ...opts, master: dual, exchange: 'BSE' }).pending[0].symbol).toBe(
    '543210.BO',
  );
  expect(inspect(f, { ...opts, master: undefined }).preview[0].status).toBe('Needs Review');
  f.rows[0].edits = { symbol: 'OTHER.NS', exchange: 'NSE' };
  expect(inspect(f, opts).pending[0].symbol).toBe('OTHER.NS');
  f.rows[0].edits = {};
  expect(inspect(f, opts).pending[0].symbol).toBe('HDFCBANK.NS');
  expect(inspect(f, { ...opts, resetSuggestions: true }).pending).toHaveLength(0);
});
it('formats currency without altering precision', () => {
  expect(money('692.79999756')).toBe('₹692.80');
  expect(money('1467845325000', 'INR', true)).toBe('₹1,46,784.53 Cr');
});
it('retains foreign reporting units and separates duplicates', () => {
  const f = parse(
    'Symbol,ISIN,Quantity,Market Value (INR millions),Exchange\nABC,US02079K3059,2,5,NASDAQ\nABC,US02079K3059,2,5,NASDAQ',
  );
  const r = inspect(f, opts);
  expect(r.analysis?.lines[0]).toMatchObject({
    asset: 'International equity',
    reporting: 'INR',
    value: '5000000',
  });
  expect(r.preview.map((x) => x.status)).toEqual(['Needs Review', 'Duplicate']);
  expect(r.pending).toHaveLength(0);
});
it('processes 100000 independent trade records with complete replay', () => {
  const lines = Array.from({ length: 100000 }, (_, i) => 'TCS,2025-01-02,NSE,BUY,1,100,' + i);
  const f = parse(
    'symbol,trade_date,exchange,trade_type,quantity,price,trade_id\n' + lines.join('\n'),
  );
  const r = inspect(f, opts);
  expect(r.approved.length).toBe(100000);
  expect(r.projected[0][2]).toBe('100000');
}, 60000);

import { seal, unseal } from './backup';
it('keeps the control independent and restores a simulated snapshot without ledger entries', async () => {
  const f = parse(
    'Symbol,Quantity,Market Value (Rs. in Lakhs)\nTCS.NS,2,4\nCash,,1\nGrand Total,,5',
  );
  const r = inspect(f, { ...opts, scale: 1000 });
  const a = r.analysis!;
  const rows = a.lines
    .map((x, i) => ({ ...x, status: r.preview[i].status, issues: r.preview[i].issues }))
    .slice(0, 2);
  expect(reconcile(rows, a.published, 'INR').diff?.toFixed()).toBe('495000');
  const b = {
    ...book(),
    disclosures: [
      {
        name: 'Snapshot',
        date: '2025-01-01',
        currency: 'INR',
        rows,
        whole: false,
        published: a.published,
        target: '10000',
      },
    ],
  };
  const [restored] = await unseal(await seal([b], 'testing only'), 'testing only');
  expect(restored.disclosures).toEqual(b.disclosures);
  expect(restored.rows).toHaveLength(0);
});

it('stops at incompatible headers and leaves unsupported model weights unallocated', () => {
  const f = parse(
    'Symbol,Quantity,Market Value,Weight\nTCS.NS,2,80,80%\nCash,,20,20%\nSymbol,Market Value,Quantity,Section\nTCS.NS,50,250,Exposure',
  );
  const review = inspect(f, opts);
  const rows = review.analysis!.lines.map((x, i) => ({
    ...x,
    status: review.preview[i].status,
    issues: review.preview[i].issues,
  }));
  expect(rows.map((r) => r.status)).toEqual(['Ready', 'Unsupported', 'Excluded', 'Excluded']);
  expect(reconcile(rows, '100', 'INR').diff?.isZero()).toBe(true);
  const model = allocate(rows.slice(0, 2), '100', '100', false);
  expect(model.residual).toBe('20');
  expect(model.unallocated).toBe('20');
});

it('resolves US share classes by identifier, with no implied ledger conversion', () => {
  const f = parse(
    'Fund portfolio\nInstrument,ISIN,Quantity,Market Value (INR),Weight\nAlphabet Inc,US02079K3059,2,100,100%',
  );
  const r = inspect(f, opts);
  expect(r.preview[0]).toMatchObject({
    symbol: 'GOOGL',
    exchange: 'NASDAQ',
    currency: 'INR',
    reference: '50',
    analysisOnly: true,
    status: 'Ready',
  });
  expect(r.approved.concat(r.pending)).toHaveLength(0);
  expect(inspect(f, { ...opts, fund: false }).preview[0].status).toBe('Needs Review');
  f.rows[0].edits.isin = 'US02079K3058';
  expect(inspect(f, opts).preview[0].status).not.toBe('Ready');
});
