import Papa from 'papaparse';
import { blank, buy, sell, fees, assets, uid, D, ticker, key, type Tx, type Book } from './model';
import { fingerprints, replay, validate } from './engine';
export const fields = {
  date: 'Date',
  account: 'Account',
  asset: 'Asset Type',
  symbol: 'Symbol',
  exchange: 'Exchange',
  isin: 'ISIN',
  type: 'Transaction Type',
  qty: 'Quantity',
  price: 'Price',
  currency: 'Currency',
  brokerage: 'Brokerage',
  taxes: 'Taxes',
  other: 'Other Charges',
  ref: 'Reference ID',
  notes: 'Notes',
  time: 'Time',
  settlement: 'Settlement',
  fx: 'FX',
  peer: 'Other account',
  name: 'Name',
  sector: 'Sector',
  stt: 'STT',
  gst: 'GST',
  stamp: 'Stamp duty',
  exchangeFee: 'Exchange charges',
};
type Field = keyof typeof fields;
export const keys = Object.keys(fields) as Field[];
export const csv = (rows: (string | number)[][]) =>
  '\ufeff' + Papa.unparse(rows, { escapeFormulae: /^[\s\u0000-\u001f]*[=+@\-]|^[\t\r]/ });
export const ledgerCsv = (rows: Tx[]) =>
  csv([Object.values(fields), ...rows.map((t) => keys.map((k) => t[k]))]);
const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const aliases: Record<string, string> = {
  tradedate: 'date',
  transactiondate: 'date',
  tradingsymbol: 'symbol',
  instrument: 'symbol',
  tradetype: 'type',
  action: 'type',
  qty: 'qty',
  tradeprice: 'price',
  unitprice: 'price',
  priceperunit: 'price',
  tradeid: 'ref',
  orderexecutiontime: 'time',
  assetclass: 'asset',
};
for (const k of keys) aliases[clean(fields[k])] = k;
export type Mapping = Record<string, string>;
export function parse(text: string) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  let start = 0,
    delimiter = ',',
    score = 0;
  lines.slice(0, 60).forEach((line, i) => {
    for (const sep of [',', ';', '\t']) {
      const cells = line.split(sep);
      const n =
        cells.filter((c) => Object.hasOwn(aliases, clean(c))).length * 100 +
        Math.min(99, cells.length);
      if (n > score) {
        score = n;
        start = i;
        delimiter = sep;
      }
    }
  });
  const out = Papa.parse<string[]>(lines.slice(start).join('\n'), {
    delimiter,
    skipEmptyLines: false,
  });
  if (out.errors.length)
    throw Error('Malformed CSV quoting. Check row ' + (start + 1 + (out.errors[0].row || 0)));
  const header = out.data.shift()!.map((c) => c.trim());
  if (header.length < 2 || out.data.length === 0) throw Error('No tabular rows found');
  const map: Mapping = {};
  header.forEach((c, i) => {
    const k = aliases[clean(c)];
    if (typeof k === 'string' && (map[k] === undefined || clean(c) === clean(fields[k as Field])))
      map[k] = String(i);
  });
  // Generic Amount is often the trade total. Never infer a unit price from it.
  if (!map.price && !map.qty && header.some((h) => clean(h) === 'amount'))
    map.price = String(header.findIndex((h) => clean(h) === 'amount'));
  const zerodha =
    header.join(',') ===
    'symbol,isin,trade_date,exchange,segment,series,trade_type,auction,quantity,price,trade_id,order_id,order_execution_time';
  return {
    header,
    map,
    zerodha,
    rows: out.data
      .map((cells, i) => ({ cells, n: i + start + 2 }))
      .filter((x) => x.cells.some((c) => c.trim())),
  };
}
export type FileData = ReturnType<typeof parse>;
export function dateOf(s: string, format: string) {
  if (!s) return '';
  const p = s.split(/[./-]/);
  if (p.length !== 3) throw Error('Check date format');
  if (p[0].length === 4) return [p[0], ...p.slice(1).map((x) => x.padStart(2, '0'))].join('-');
  if (format === 'Auto' && +p[0] <= 12 && +p[1] <= 12 && p[0] !== p[1])
    throw Error('Ambiguous date. Select DMY or MDY.');
  const us = format === 'MDY' || (format === 'Auto' && +p[1] > 12);
  return [p[2], p[us ? 0 : 1].padStart(2, '0'), p[us ? 1 : 0].padStart(2, '0')].join('-');
}
export function numeric(s: string) {
  const v = s.replace(/^[₹$£€]\s*/, '');
  if (v.includes(',') && !/^(?:\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d+)?$/.test(v))
    throw Error('Check numeric grouping');
  return v.replaceAll(',', '');
}
export type Options = {
  b: Book;
  account: string;
  currency: string;
  asset: Tx['asset'];
  format: string;
  skip: number[];
  keep: number[];
  batch: string;
};
export function inspect(file: FileData, o: Options, progress?: (value: number) => void) {
  const { b } = o,
    skip = new Set(o.skip),
    keep = new Set(o.keep);
  const refs = new Map<string, string>(),
    trades = new Map<string, string>();
  // A manual fill may lack the broker's timestamp, ISIN, fees or execution ID.
  const candidates = new Map<string, Set<string>>();
  function register(t: Tx) {
    const { ref, trade } = fingerprints(t);
    if (ref && refs.has(ref)) return refs.get(ref) === trade ? 'Duplicate' : 'Conflict';
    const similar = JSON.stringify([
      t.account,
      t.asset,
      t.exchange,
      ticker(t),
      t.date,
      t.type,
      t.currency,
      new D(t.qty || 0).toString(),
      new D(t.price || 0).toString(),
      t.peer,
    ]);
    const time = t.time.length === 5 ? t.time + ':00' : t.time;
    const prior = candidates.get(similar);
    const possible =
      (trades.has(trade) && (!ref || !trades.get(trade))) ||
      (!!prior &&
        (prior.has('any') ||
          (!time && prior.has('manual')) ||
          prior.has('manual:' + time) ||
          (!ref && (!time || prior.has('time:') || prior.has('time:' + time)))));
    if (!possible) {
      const times = prior ?? new Set<string>();
      times.add('time:' + time);
      if (!ref) {
        times.add('manual');
        times.add(time ? 'manual:' + time : 'any');
      }
      candidates.set(similar, times);
    }
    if (ref) refs.set(ref, trade);
    if (!possible || ref) trades.set(trade, ref);
    return possible ? 'Warning' : 'Ready';
  }
  b.rows.filter((t) => !t.void).forEach(register);
  const approved: Tx[] = [];
  let purchases = new D(0),
    sales = purchases,
    charges = purchases,
    net = purchases,
    bought = purchases,
    sold = purchases;
  const preview = file.rows.map(({ cells, n }, i) => {
    if (i % 2500 === 0) progress?.(Math.round((90 * i) / file.rows.length));
    const t = blank(o.account, o.currency);
    t.asset = o.asset;
    t.batch = o.batch;
    t.date = '';
    t.exchange = '';
    let status = 'Ready',
      issue = '',
      fee = '',
      amount = '';
    try {
      if (cells.length !== file.header.length) throw Error('Wrong column count');
      if (file.zerodha && cells[4] !== 'EQ') throw Error('Only equity segment supported');
      for (const k of keys) {
        const v = cells[+file.map[k]]?.trim();
        if (v) t[k] = v as never;
      }
      if (file.map.type === undefined || !cells[+file.map.type]?.trim())
        throw Error('Missing action');
      t.asset = assets.find((a) => a.toUpperCase() === t.asset.toUpperCase()) || t.asset;
      if (!t.exchange)
        t.exchange =
          t.asset === 'Indian'
            ? 'NSE'
            : t.asset === 'Fund'
              ? 'AMFI'
              : t.asset === 'Crypto'
                ? 'CRYPTO'
                : '';
      t.type = t.type.toUpperCase().replaceAll(' ', '_') as Tx['type'];
      for (const k of ['exchange', 'symbol', 'currency', 'isin'] as const)
        t[k] = t[k].toUpperCase();
      if ((buy(t) || sell(t)) && file.map.price === undefined)
        throw Error('Map the unit price. Do not use the total trade amount.');
      if (
        (t.price.startsWith('₹') && t.currency !== 'INR') ||
        (t.price.startsWith('€') && t.currency !== 'EUR') ||
        (t.price.startsWith('£') && t.currency !== 'GBP') ||
        (t.price.startsWith('$') && t.currency === 'INR')
      )
        throw Error('Price symbol and currency differ');
      for (const k of [...fees, 'price', 'qty', 'fx'] as const) t[k] = numeric(t[k]);
      t.date = dateOf(t.date, o.format);
      t.settlement = dateOf(t.settlement, o.format);
      t.time = t.time.split(/[T ]/).pop() || '';
      const a = validate(t, b);
      fee = a.charges.toString();
      amount = ['OPENING_BALANCE', 'TRANSFER_IN', 'TRANSFER_OUT'].includes(t.type)
        ? '0'
        : a.net.toString();
      if (!skip.has(n)) {
        status = register(t);
        if (status === 'Warning') issue = 'Similar execution. Confirm separate fill.';
        if (status === 'Duplicate') issue = 'Execution ID already present';
        if (status === 'Conflict') issue = 'Execution ID has different terms';
        if (status === 'Ready' || (status === 'Warning' && keep.has(n))) {
          approved.push(t);
          if (buy(t)) {
            purchases = purchases.minus(a.cost);
            bought = bought.plus(t.qty);
          }
          if (sell(t)) {
            sales = sales.plus(a.cost);
            sold = sold.plus(t.qty);
          }
          charges = charges.plus(
            a.charges.mul(a.fx).plus(['TAXES', 'FEES'].includes(t.type) ? a.gross.mul(a.fx) : 0),
          );
          if (!['OPENING_BALANCE', 'TRANSFER_IN', 'TRANSFER_OUT'].includes(t.type))
            net = net.plus(a.cost);
        }
      }
    } catch (err) {
      status = 'Error';
      issue = (err as Error).message;
    }
    return {
      n,
      status: skip.has(n) ? 'Excluded' : status,
      issue,
      date: t.date,
      symbol: t.symbol,
      currency: t.currency,
      type: t.type,
      qty: t.qty,
      price: t.price,
      fee,
      amount,
    };
  });
  progress?.(95);
  let error = '',
    projected: string[][] = [];
  try {
    projected = replay({ ...b, rows: b.rows.concat(approved) }).holdings.map((h) => [
      h.t.symbol,
      h.t.exchange,
      h.qty.toString(),
      h.cost.toFixed(2),
    ]);
  } catch (e) {
    error = (e as Error).message;
  }
  return {
    preview,
    approved,
    projected,
    error,
    summary: {
      bought: String(bought),
      purchases: String(purchases),
      sold: String(sold),
      sales: String(sales),
      charges: String(charges),
      net: String(net),
      instruments: new Set(approved.filter((t) => t.symbol).map(key)).size,
    },
  };
}
export type Review = ReturnType<typeof inspect>;
export function commitBatch(b: Book, review: Review, source: string) {
  if (review.error || !review.approved.length) throw Error('No valid batch');
  const id = review.approved[0].batch || uid();
  return {
    ...b,
    rows: b.rows.concat(review.approved),
    batches: [
      ...b.batches,
      { id, count: review.approved.length, date: new Date().toISOString(), source },
    ],
  };
}
