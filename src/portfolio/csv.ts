import { documents, classify, prepare, validISIN, cleanId, type Index } from './holdings';
import Papa from 'papaparse';
import {
  today,
  blank,
  buy,
  sell,
  fees,
  assets,
  uid,
  D,
  ticker,
  key,
  type Tx,
  type Book,
} from './model';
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
  // oxlint-disable-next-line no-control-regex -- Guard CSV exports against leading control characters.
  '\ufeff' + Papa.unparse(rows, { escapeFormulae: /^[\s\u0000-\u001f]*[=+@-]|^[\t\r]/ });
export const ledgerCsv = (rows: Tx[]) =>
  csv([Object.values(fields), ...rows.map((t) => keys.map((k) => t[k]))]);
const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const aliases: Record<string, string> = {
  stockname: 'symbol',
  tradetimestamp: 'time',
  exchangesegment: 'segment',
  transactioncharges: 'exchangeFee',
  tradingcode: 'symbol',
  tradedon: 'date',
  tradedatetime: 'date',
  txndatetime: 'date',
  txndate: 'date',
  settlementdate: 'settlement',
  transactiontype: 'type',
  buysellindicator: 'type',
  bs: 'type',
  buysellflag: 'type',
  transaction: 'type',
  stockcode: 'symbol',
  scripcode: 'symbol',
  scripname: 'symbol',
  tradingsym: 'symbol',
  amficode: 'symbol',
  schemecode: 'symbol',
  schemename: 'name',
  executedquantity: 'qty',
  tradeqty: 'qty',
  tradedquantity: 'qty',
  tradedqty: 'qty',
  noofunits: 'qty',
  balanceunits: 'qty',
  nav: 'price',
  traderate: 'price',
  executionprice: 'price',
  buyprice: 'avg',
  tradeno: 'ref',
  tradenumber: 'ref',
  exchangetradeid: 'ref',
  orderid: 'order',
  orderno: 'order',
  foliono: 'folio',
  folio: 'folio',
  exchangetransactioncharges: 'exchangeFee',
  securitiestransactiontax: 'stt',
  stampduty: 'stamp',
  totalgst: 'gst',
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

export const extra = {
  order: 'Order ID',
  folio: 'Folio',
  weight: 'Portfolio weight',
  avg: 'Acquisition price',
  current: 'Market price',
  value: 'Market value',
  invested: 'Acquisition value',
  amount: 'Amount',
  segment: 'Segment',
  portfolio: 'Portfolio',
  category: 'Category',
};
for (const [k, v] of Object.entries({
  symbol: 'ticker scrip stock nameoftheinstrument company security securityname',
  isin: 'isincode securityisin instrumentisin internationalsecuritiesidentificationnumber scripisin isinnumber',
  weight:
    'weight tonetassets ofnetassets netassets toaum portfolioweight percentageofnetassets weightage',
  sector: 'industryrating industry',
  date: 'executiondate asofdate',
  type: 'type side buysell',
  qty: 'quantityavailable units shares netqty holdingqty',
  avg: 'avg average avgprice averageprice avgcost buyavg',
  price: 'rate impliedpricenative',
  current: 'ltp closingprice currentprice',
  value: 'marketvalue marketfairvalue presentvalue currentvalue',
  invested: 'investedvalue acquisitionvalue',
  amount: 'amount netvalue',
  brokerage: 'charges fees totalcharges',
  currency: 'ccy',
  segment: 'segment',
  portfolio: 'portfolio',
  category: 'category',
}))
  for (const a of v.split(' ')) aliases[a] = k;
const field = (v: string) =>
  aliases[
    clean(
      v.replace(
        /\b(?:rs|rupees|inr|usd|eur|gbp|in|millions?|billions?|lakhs?|lacs?|crores?|cr|thousands?)\b/gi,
        '',
      ),
    )
  ];
const strong = new Set(
  'symbol name isin qty avg current price value invested amount date time type exchange brokerage taxes other'.split(
    ' ',
  ),
);
const score = (row: string[]) => new Set(row.map(field).filter((k) => strong.has(k))).size;
type Sheet = {
  cas?: import('./cas').Cas;
  accountId?: string;
  name: string;
  filename?: string;
  grid: string[][];
  epoch?: boolean;
  excel?: boolean;
};
function best(grid: string[][]) {
  const scores = grid.slice(0, 35).map(score),
    max = Math.max(0, ...scores);
  return { max, index: max >= 2 ? scores.indexOf(max) : 0 };
}
export async function workbook(bytes: ArrayBuffer, filename = '') {
  const X = await import('xlsx');
  const w = X.read(bytes, {
    type: 'array',
    cellFormula: false,
    cellHTML: false,
  });
  const sheets = w.SheetNames.map((name) => {
    const sheet = w.Sheets[name],
      range = X.utils.decode_range(sheet['!ref'] || 'A1');
    if ((range.e.r + 1) * (range.e.c + 1) > 4000000)
      throw Error('Trim unused worksheet rows and columns');
    range.s = { r: 0, c: 0 };
    const grid = X.utils
      .sheet_to_json<string[]>(sheet, {
        range,
        header: 1,
        raw: true,
        defval: '',
        blankrows: true,
      })
      .map((row) => row.map(String));
    return {
      name,
      filename,
      grid: grid.length ? grid : [[]],
      excel: true,
      epoch: !!w.Workbook?.WBProps?.date1904,
    };
  });
  const scores = sheets.map(({ grid }) => {
    const { index, max } = best(grid);
    const keys = new Set(grid[index]?.map(field));
    const financial =
      (keys.has('symbol') || keys.has('isin') || keys.has('name')) &&
      keys.has('qty') &&
      (keys.has('value') || keys.has('price') || keys.has('avg') || keys.has('current'));
    return max + (financial ? 10 : 0) + (keys.has('weight') && keys.has('isin') ? 2 : 0);
  });
  return normalize(sheets, scores.indexOf(Math.max(...scores)));
}
export function parse(text: string) {
  const raw = text.replace(/^\uFEFF/, '');
  const choices = [',', ';', '\t'].map((delimiter) => ({
    delimiter,
    data: Papa.parse<string[]>(raw, { delimiter, preview: 35 }).data,
  }));
  const choice = choices.sort(
    (a, b) =>
      best(b.data).max - best(a.data).max ||
      Math.max(...b.data.slice(0, 35).map((r) => r.length)) -
        Math.max(...a.data.slice(0, 35).map((r) => r.length)),
  )[0];
  const out = Papa.parse<string[]>(raw, { delimiter: choice.delimiter });
  if (out.errors.length)
    throw Error('Malformed CSV quoting. Check row ' + (1 + (out.errors[0].row || 0)));
  return normalize([{ name: 'Delimited text', grid: out.data }]);
}
function multiplier(text: string) {
  return /\bbillions?\b/i.test(text)
    ? 1e9
    : /\bmillions?\b/i.test(text)
      ? 1e6
      : /\b(lakhs?|lacs?)\b/i.test(text)
        ? 1e5
        : /\b(crores?|cr)\b/i.test(text)
          ? 1e7
          : /\bthousands?\b/i.test(text)
            ? 1000
            : 0;
}
export function normalize(sheets: Sheet[], index = 0, manual?: number) {
  const { grid, epoch, excel } = sheets[index];
  const { max, index: found } = best(grid),
    start = manual ?? found;
  if (!grid[start]) throw Error('No table found');
  const header = grid[start].map((c) => c.trim().replace(/\s+/g, ' '));
  const map: Mapping = {};
  header.forEach((c, i) => {
    const k = field(c);
    if (
      typeof k === 'string' &&
      (map[k] === undefined || clean(c) === clean(fields[k as Field] || ''))
    )
      map[k] = String(i);
  });
  const qualifiedColumn = header.findIndex((c) =>
    /^(symbol|tradingsymbol|ticker)$/i.test(clean(c)),
  );
  if (qualifiedColumn >= 0) {
    const original = header.findIndex((c) =>
      /^(company|nameoftheinstrument|securityname)$/i.test(clean(c)),
    );
    if (original >= 0 && !map.name) map.name = String(original);
    map.symbol = String(qualifiedColumn);
  }
  if (
    !map.date &&
    map.time !== undefined &&
    ['orderexecutiontime', 'tradetimestamp'].includes(clean(header[+map.time]))
  )
    map.date = map.time;
  if (!map.symbol && map.name !== undefined) {
    map.symbol = map.name;
    delete map.name;
  }
  if (!map.price && !map.qty && map.amount !== undefined) map.price = map.amount;
  const banner = grid
    .slice(0, start)
    .map((r) => r.join(' '))
    .join(' ');
  const pattern =
    /\b(?:\d{4}-\d\d-\d\d|\d{1,2}[-/]\d{1,2}[-/]\d{4}|\d{1,2}[- ]\w{3,9}[- ]\d{4}|[A-Za-z]{3,9} \d{1,2},? \d{4})\b/;
  const stamp = (banner
    .split(/as (?:on|of)|statement end(?:ing|ed)?/i)
    .pop()
    ?.match(pattern) || banner.match(pattern))?.[0];
  let detectedStatementDate = '';
  if (stamp)
    try {
      detectedStatementDate = dateOf(stamp, 'DMY');
    } catch {}
  const valueHeader = header[+map.value] || '';
  const nearby = grid
    .slice(start + 1, start + 4)
    .filter((r) => r.filter((x) => x.trim()).length <= 2)
    .map((r) => r.join(' '))
    .join(' ');
  const snapshot = !!(
    (map.symbol || map.isin) &&
    map.qty &&
    !map.type &&
    (map.avg || map.price || map.value || map.current || map.invested)
  );
  const rows = grid.slice(start + 1).map((r, i) => {
    const cells = r,
      parts = cells.map((c) => c.trim()).filter(Boolean),
      first = parts[0] || '';
    const reason =
      /\b(treps?|reverse repo|futures?|options?|treasury bills?|commercial paper|certificates? of deposit)\b/i.test(
        [first, cells[+map.symbol], cells[+map.segment], cells[+map.category]].join(' '),
      )
        ? 'Unsupported instrument'
        : !parts.length ||
            cells.every((c, j) => clean(c) === clean(header[j] || '')) ||
            /^(?:(?:grand |sub[ -]?)?total(?:$|\s*[:(]|\s+portfolio\b)|net receivables|nil$|disclaimer|notes?:|footnote|\*|#)/i.test(
              first,
            ) ||
            (parts.length === 1 && !cells[+map.qty] && !cells[+map.price] && !cells[+map.type])
          ? 'Statement heading or note'
          : '';
    return { cells, n: start + i + 2, reason, edits: {} as Mapping };
  });
  return {
    cas: sheets[index].cas,
    accountId: sheets[index].accountId,
    title:
      grid
        .slice(0, start)
        .flat()
        .find((c) => c.trim())
        ?.trim() || sheets[index].name,
    document:
      sheets[index].cas && map.type
        ? 'Detailed CAS'
        : classify(
            banner +
              ' ' +
              (sheets[index].filename || '') +
              ' ' +
              sheets[index].name +
              ' ' +
              header.join(' '),
            map,
            snapshot,
          ),
    reporting: /₹|\b(?:rs|inr|rupees)\b/i.test(banner + ' ' + valueHeader)
      ? 'INR'
      : (valueHeader + ' ' + banner)
          .match(/\b(USD|EUR|GBP|CAD|JPY|AUD|CHF|HKD|SGD)\b/i)?.[0]
          .toUpperCase() || '',
    sheets,
    index,
    start,
    epoch,
    excel,
    uncertain: max < 2 && manual === undefined,
    header,
    map,
    rows,
    snapshot,
    detectedStatementDate,
    scale: multiplier(valueHeader) || multiplier(nearby) || multiplier(banner) || 1,
    inr: /₹|\b(?:rs|inr)\b/i.test(banner + ' ' + valueHeader),
    zerodha:
      header.join(',') ===
      'symbol,isin,trade_date,exchange,segment,series,trade_type,auction,quantity,price,trade_id,order_id,order_execution_time',
  };
}
export type FileData = ReturnType<typeof parse>;
export function dateOf(s: string, format: string) {
  if (!s) return '';
  s = s.replace(/^(\d{4}-\d\d-\d\d)[T ].*$/, '$1');
  const named = s.match(/^(?:(\d{1,2})[ -])?([a-z]+)(?: (\d{1,2}),?)?[ -](\d{4})$/i);
  if (named) {
    const m =
      'jan feb mar apr may jun jul aug sep oct nov dec'
        .split(' ')
        .indexOf(named[2].slice(0, 3).toLowerCase()) + 1;
    if (!m || !(named[1] || named[3])) throw Error('Invalid date');
    return [named[4], String(m).padStart(2, '0'), (named[1] || named[3]).padStart(2, '0')].join(
      '-',
    );
  }
  const p = s.split(/[./-]/);
  if (p.length !== 3) throw Error('Check date format');
  if (p[0].length === 4) return [p[0], ...p.slice(1).map((x) => x.padStart(2, '0'))].join('-');
  if (format === 'Auto' && +p[0] <= 12 && +p[1] <= 12 && p[0] !== p[1])
    throw Error('Ambiguous date. Select DMY or MDY.');
  const us = format === 'MDY' || (format === 'Auto' && +p[1] > 12);
  return [p[2], p[us ? 0 : 1].padStart(2, '0'), p[us ? 1 : 0].padStart(2, '0')].join('-');
}
export function numeric(s: string) {
  const v = s
    .replace(/\s/g, '')
    .replace(/^\((.+)\)$/, '-$1')
    .replace(/^(-?)[₹$£€]/, '$1')
    .replace(/^[₹$£€]\s*/, '');
  if (v.includes(',') && !/^-?(?:\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d+)?$/.test(v))
    throw Error('Check numeric grouping');
  return v.replaceAll(',', '');
}
export type Options = {
  fund?: boolean;
  master?: Index;
  mapping?: Record<string, { symbol: string; exchange: string }>;
  resetSuggestions?: boolean;

  b: Book;
  account: string;
  currency: string;
  asset: Tx['asset'];
  format: string;
  skip: number[];
  keep: number[];
  exchange?: string;
  snapshot?: boolean;
  statement?: string;
  defaultAction?: string;
  scale?: number;

  prices?: Record<string, { currency: string; price?: number }>;
  complete?: boolean;
  broker?: string;
  openings?: number[];
  replace?: number[];
  batch: string;
};
export function inspect(file: FileData, o: Options, progress?: (value: number) => void) {
  const b = { ...o.b, rows: [...o.b.rows], pending: [...(o.b.pending || [])] };
  const replaced: Tx[] = [],
    restored: Tx[] = [];
  const approvedOpenings = new Set(o.openings);
  const replace = new Set(o.replace);
  const existing = new Map<string, Tx>(),
    consumed = new Set<string>();
  const identity = (t: Tx) => JSON.stringify([t.account, t.asset, t.isin || ticker(t), t.currency]);
  const folios = new Map<string, string>();
  const openings = new Map<string, Tx>();
  const openingKey = (t: Tx) => JSON.stringify([t.account, t.asset, ticker(t), t.currency]);
  for (const t of [...b.rows, ...b.pending])
    if (!t.void) {
      if (t.folio) folios.set(t.account, t.folio);
      if (t.type === 'OPENING_BALANCE') {
        openings.set(identity(t), t);
        openings.set(openingKey(t), t);
      }
    }
  const signature = (t: Tx) =>
    JSON.stringify([
      identity(t),
      t.date,
      buy(t) ? 'BUY' : sell(t) ? 'SELL' : t.type,
      new D(t.qty || 0).toFixed(6),
    ]);
  const buckets = new Map<string, Tx[]>();
  const skip = new Set(o.skip),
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
      t.folio || '',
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
  for (const t of b.rows)
    if (!t.void) {
      register(t);
      const ref = fingerprints(t).ref;
      if (ref) existing.set(ref, t);
      const k = signature(t),
        list = buckets.get(k) || [];
      list.push(t);
      buckets.set(k, list);
    }
  const distributions: Tx[] = [],
    approved: Tx[] = [],
    pending: Tx[] = [];
  const snapshot = o.snapshot ?? file.snapshot;
  const analysis = snapshot ? prepare(file, o, o.master ?? new Map()) : undefined;
  const positions = snapshot
    ? replay({
        ...b,
        rows: b.rows.filter((t) => !o.statement || t.date <= o.statement),
      }).holdings
    : [];
  let valuation = new D(0);
  const quantities = new Map<string, InstanceType<typeof D>>();
  const identities = (t: Tx, account = t.account) =>
    [ticker(t), t.isin].filter(Boolean).map((id) => JSON.stringify([account, t.asset, id]));
  const scope = new Map<string, Tx>(),
    reportedIds = new Set<string>();
  function record(t: Tx, account: string, qty: string) {
    if (o.complete && account === o.account) scope.set(key(t), t);
    for (const k of identities(t, account))
      quantities.set(k, (quantities.get(k) ?? new D(0)).plus(qty));
  }
  for (const h of positions)
    for (const lot of h.lots) if (lot.qty.gt(0)) record(h.t, lot.account, lot.qty.toFixed());
  for (const t of b.pending || [])
    if (!o.statement || t.date <= o.statement) record(t, t.account, t.qty);
  const listings = new Map<string, Tx | null>();
  for (const x of b.rows)
    if (!x.void && x.isin) {
      const id = x.asset + x.isin;
      listings.set(id, listings.has(id) && listings.get(id)?.exchange !== x.exchange ? null : x);
    }

  let purchases = new D(0),
    sales = purchases,
    charges = purchases,
    net = purchases,
    bought = purchases,
    sold = purchases;
  const preview = file.rows.map(({ cells, n, reason, edits }, i) => {
    if (i % 2500 === 0) progress?.(Math.round((90 * i) / file.rows.length));
    const line = analysis?.lines[i];
    if (line) reason = line.reason;
    const t = blank(o.account, o.currency);
    t.asset = o.asset;
    t.batch = o.batch;
    let reinvest = false;
    let comparison: Tx | undefined,
      ledger = '',
      reconciliation = '';
    t.broker = o.broker;
    t.type = '' as Tx['type'];
    const autoFixes: string[] = [],
      issues: string[] = [];
    const get = (k: string) => edits[k] ?? cells[+file.map[k]]?.trim() ?? '';
    let reference = '',
      analysisOnly = false;
    t.date = '';
    t.exchange = '';
    let status = 'Ready',
      issue = '',
      fee = '',
      amount = '';
    try {
      if (edits.resolved) autoFixes.push(edits.resolved + ' → ' + edits.symbol);
      if (reason) {
        t.currency = '';
        t.symbol = get('symbol') || cells.find((c) => c.trim()) || '';
        throw Error(reason);
      }
      for (const k of keys) t[k] = (get(k) || t[k]) as never;
      if (file.cas?.broker && t.asset === 'Indian') t.broker = file.cas.broker;
      t.order = get('order');
      t.folio = file.accountId || get('folio');
      t.reportedAmount = get('amount');
      if (t.folio) {
        if (folios.has(t.account) && folios.get(t.account) !== t.folio)
          issues.push('Choose a separate destination account for each folio');
        else if (!skip.has(n)) folios.set(t.account, t.folio);
      }
      if (/^(NSE|BSE)[_ -]?(?:EQ|CM)$/i.test(get('segment')) && !t.exchange)
        t.exchange = get('segment').slice(0, 3).toUpperCase();
      if (/^(FO|F&O|NFO|BFO|MCX|CDS|(?:BSE|NSE)[_ -]?(?:FO|FNO))$/i.test(get('segment')))
        throw Error('Unsupported derivatives segment');
      const qualified = t.symbol.match(/^(NSE|BSE):(.+)$/i);
      if (qualified) {
        t.exchange = qualified[1].toUpperCase();
        t.symbol = qualified[2];
      }
      if (line) {
        t.isin = line.isin;
        t.symbol = line.symbol;
        t.exchange = line.exchange;
        t.name = get('name') || line.name;
        if (line.asset === 'International equity') t.asset = 'Foreign';
        else if (
          line.asset === 'Domestic equity' &&
          /^(equity|stock|domestic equity)$/i.test(t.asset)
        )
          t.asset = 'Indian';
        if (line.problem) issues.push(line.problem);
        if (!line.reason && line.reporting !== file.reporting && file.reporting)
          issues.push('Verify reported currency against the statement heading');
        if (line.source)
          t.notes = [t.notes, line.source + ' · ' + line.confidence].filter(Boolean).join(' · ');
        if (!get('currency') && file.reporting) t.currency = file.reporting;
      }
      if (!snapshot && !get('account')) autoFixes.push('Default account · ' + t.account);
      if (!snapshot && !fees.some((k) => get(k))) autoFixes.push('Missing charges assumed zero');
      if (snapshot) {
        if (get('type')) issues.push('Remove action mapping to confirm snapshot');
        t.type = 'OPENING_BALANCE';
        t.date = t.date || (o.statement ?? (file.detectedStatementDate || today()));

        t.price = get('avg');
      } else {
        const raw = t.type.toUpperCase().replace(/[ -]+/g, '_');
        if (/STP|SWITCH|SWP|IDCW/.test(raw)) t.notes = [raw, t.notes].filter(Boolean).join(' ');
        reinvest = /^(IDCW|DIVIDEND)_REINVESTMENT$/.test(raw);
        const actions: Mapping = {
          IDCW_REINVESTMENT: 'BUY',
          DIVIDEND_REINVESTMENT: 'BUY',
          LUMP_SUM: 'BUY',
          LUMPSUM: 'BUY',
          SWP: 'REDEMPTION',
          REDEEM: 'REDEMPTION',
          STP_IN: 'BUY',
          STP_OUT: 'REDEMPTION',
          SWITCH_IN: 'BUY',
          SWITCH_OUT: 'REDEMPTION',
          IDCW_PAYOUT: 'DIVIDEND',
          DIVIDEND_PAYOUT: 'DIVIDEND',
          UNIT_TRANSFER_IN: 'TRANSFER_IN',
          UNIT_TRANSFER_OUT: 'TRANSFER_OUT',
          B: 'BUY',
          PURCHASE: 'BUY',
          S: 'SELL',
        };
        t.type = (
          Object.hasOwn(actions, raw) ? actions[raw] : raw || o.defaultAction || ''
        ) as Tx['type'];
        if (t.type !== get('type'))
          autoFixes.push((get('type') || 'Default action') + ' → ' + t.type);
        if (!t.date && o.statement) {
          t.date = o.statement;
          autoFixes.push('Default date · ' + t.date);
        }
        if (!t.type) issues.push('Missing action');
        if (/^(CREDIT|DEBIT|ALLOTMENT)$/.test(raw))
          issues.push('Ambiguous action · verify transfer or trade');
      }
      if (!t.date) issues.push('Missing date');
      if (snapshot || buy(t) || sell(t) || !t.type) {
        if (!t.qty) issues.push('Missing quantity');
        if (!t.symbol && !t.isin) issues.push('Missing instrument');
        if (!snapshot && !t.price) issues.push('Missing unit price');
      }
      if (!file.excel && cells.length !== file.header.length) issues.push('Wrong column count');
      if (file.zerodha && cells[4] !== 'EQ') issues.push('Only equity segment supported');
      t.isin = cleanId(t.isin);
      const matched =
        !o.resetSuggestions && validISIN(t.isin) ? listings.get(t.asset + t.isin) : null;
      if (!snapshot && validISIN(t.isin) && t.asset === 'Indian' && !edits.symbol) {
        const candidates = o.master
          ?.get('i' + t.isin)
          ?.filter((r) => !t.exchange || r[3] === t.exchange.toUpperCase());
        if (candidates?.length === 1) {
          const [, symbol, , exchange] = candidates[0];
          if (
            !t.symbol ||
            t.symbol.includes(' ') ||
            [symbol, symbol.replace(/-RR$/, '')].includes(
              t.symbol.toUpperCase().replace(/\.(NS|BO)$/, ''),
            )
          ) {
            t.name = t.name || (t.symbol.includes(' ') ? t.symbol : '');
            t.symbol = symbol;
            t.exchange = exchange;
          } else issues.push('Ticker conflicts with ISIN · check the trade');
        }
      }

      if (
        matched &&
        !edits.symbol &&
        (!t.exchange || matched.exchange === t.exchange.toUpperCase()) &&
        (!t.symbol || t.symbol.includes(' '))
      ) {
        t.symbol = matched.symbol;
        t.exchange = matched.exchange;
        autoFixes.push('Matched ledger ISIN');
      }
      const suffix = t.symbol.toUpperCase().split('.').pop();
      if (!t.exchange && /\.(NS|BO)$/i.test(t.symbol)) t.exchange = suffix === 'NS' ? 'NSE' : 'BSE';
      if (
        !t.exchange &&
        o.exchange &&
        t.asset === 'Indian' &&
        (!line || line.asset === 'Domestic equity') &&
        t.symbol
      ) {
        t.exchange = o.exchange;
        autoFixes.push('Default exchange · ' + o.exchange);
      }
      if (
        snapshot &&
        t.asset === 'Indian' &&
        /^(NSE|BSE)$/i.test(t.exchange) &&
        /^[A-Z0-9&_-]+$/i.test(t.symbol)
      ) {
        t.symbol += t.exchange.toUpperCase() === 'NSE' ? '.NS' : '.BO';
        autoFixes.push('Confirmed listing · ' + t.symbol);
      }
      if (snapshot && t.asset === 'Indian' && !t.exchange)
        issues.push('Choose a verified exchange or apply a preferred listing');
      if (
        snapshot &&
        /^(company|name|nameoftheinstrument|securityname)$/i.test(
          clean(file.header[+file.map.symbol] || ''),
        ) &&
        !matched &&
        !line?.source &&
        !(t.exchange && /^[A-Z0-9&_-]+$/.test(t.symbol)) &&
        !edits.symbol &&
        !t.symbol.includes('.')
      )
        issues.push('Resolve company name to symbol');
      if (snapshot && !t.symbol && !issues.includes('Resolve company name to symbol'))
        issues.push('Select a trading symbol in Resolve securities');
      const money = [
        t.price,
        get('current'),
        get('value'),
        get('invested'),
        snapshot ? get('price') : '',
      ].join(' ');
      const reported =
        /₹/.test(money) || file.inr
          ? 'INR'
          : /€/.test(money)
            ? 'EUR'
            : /£/.test(money)
              ? 'GBP'
              : /\bUSD\b/.test(money)
                ? 'USD'
                : '';
      if (
        !get('currency') &&
        !file.reporting &&
        (reported || /^(NSE|BSE|NASDAQ|NYSE)$/i.test(t.exchange))
      ) {
        t.currency = reported || (/^(NASDAQ|NYSE)$/i.test(t.exchange) ? 'USD' : 'INR');
        autoFixes.push('Inferred ' + t.currency);
      }
      // A fund's reporting currency is valid for analysis, never a substitute for ledger FX.
      analysisOnly = !!(
        line?.tradingCurrency &&
        (o.fund ?? file.document === documents[3]) &&
        line.reporting !== line.tradingCurrency &&
        line.value &&
        line.reference &&
        line.reporting === t.currency
      );
      if (
        (reported && t.currency.toUpperCase() !== reported) ||
        (!analysisOnly && /^(NASDAQ|NYSE)$/i.test(t.exchange) && t.currency !== 'USD') ||
        (/^(NSE|BSE)$/i.test(t.exchange) && t.currency !== 'INR')
      )
        issues.push('Reporting and trading currency differ · verify currency and FX');
      t.asset = assets.find((a) => a.toUpperCase() === t.asset.toUpperCase()) || t.asset;
      if (!t.exchange)
        t.exchange =
          t.asset === 'Indian'
            ? snapshot
              ? ''
              : 'NSE'
            : t.asset === 'Fund'
              ? 'AMFI'
              : t.asset === 'Crypto'
                ? 'CRYPTO'
                : '';
      t.type = t.type.toUpperCase().replaceAll(' ', '_') as Tx['type'];
      for (const k of ['exchange', 'symbol', 'currency', 'isin'] as const)
        t[k] = t[k].toUpperCase();
      if ((buy(t) || sell(t)) && file.map.price === undefined && !edits.price)
        throw Error('Map the unit price. Do not use the total trade amount.');
      if (
        (t.price.startsWith('₹') && t.currency !== 'INR') ||
        (t.price.startsWith('€') && t.currency !== 'EUR') ||
        (t.price.startsWith('£') && t.currency !== 'GBP') ||
        (t.price.startsWith('$') && t.currency === 'INR')
      )
        throw Error('Price symbol and currency differ');

      for (const k of [...fees, 'price', 'qty', 'fx'] as const) {
        const raw = t[k];
        t[k] = numeric(raw);
        if (raw !== t[k]) autoFixes.push(k + ' · ' + raw + ' → ' + t[k]);
      }
      for (const k of ['date', 'settlement'] as const) {
        const raw = t[k];
        if (file.excel && /^\d+(\.\d+)?$/.test(raw)) {
          const n = Math.floor(+raw);
          if (!file.epoch && n === 60) throw Error('Invalid Excel date');
          t[k] = new Date(
            Date.UTC(
              file.epoch ? 1904 : 1899,
              file.epoch ? 0 : 11,
              file.epoch ? 1 : n < 60 ? 31 : 30,
            ) +
              n * 86400000,
          )
            .toISOString()
            .slice(0, 10);
        } else t[k] = dateOf(raw, o.format);
        if (raw !== t[k]) autoFixes.push(raw + ' → ' + t[k]);
      }
      t.time =
        t.time
          .split(/[T ]/)
          .pop()
          ?.replace(/\.\d+Z?$|Z$/, '') || '';
      if (file.excel && /^\d+\.\d+$/.test(t.time))
        t.time = new Date(Math.round(+t.time * 86400) * 1000).toISOString().slice(11, 19);
      if (snapshot) {
        const qty = new D(t.qty || 0),
          scale = o.scale ?? file.scale;
        if (qty.gt(0)) {
          const value = get('value') ? new D(numeric(get('value'))).mul(scale) : null;
          if (value && !value.isFinite()) issues.push('Invalid market value');
          if (![1, 1000, 100000, 1000000, 10000000, 1000000000].includes(scale))
            issues.push('Invalid multiplier');
          if (value && scale !== 1) autoFixes.push('Market value × ' + scale);
          if (!t.price && get('invested')) {
            t.price = new D(numeric(get('invested'))).div(qty).toDecimalPlaces(18).toFixed();
            autoFixes.push('Acquisition value ÷ quantity');
          }
          reference = numeric(get('current') || get('price'));
          if (reference && reference !== get('current') && reference !== get('price'))
            autoFixes.push('Reference · ' + (get('current') || get('price')) + ' → ' + reference);
          if (!reference && value) {
            reference = value.div(qty).toFixed();
            autoFixes.push('Price derived from Market Value ÷ Quantity');
          }
          if (reference) {
            const reconstructed = qty.mul(reference);
            if (!reconstructed.isFinite() || !reconstructed.gt(0))
              issues.push('Invalid reference valuation');
            if (value && reconstructed.minus(value).abs().gt(qty.plus(scale).mul(0.005)))
              issues.push('Market total differs · check multiplier');
            if (t.currency === 'INR' && reconstructed.isFinite() && !skip.has(n))
              valuation = valuation.plus(value ?? reconstructed);
            t.notes = [t.notes, 'Reference ' + t.currency + ' ' + reference]
              .filter(Boolean)
              .join(' · ');
          }
        }
        if (!t.price && !reference) issues.push('Missing cost or reference price');
        for (const id of identities(t)) reportedIds.add(id);
        const prior = identities(t)
          .map((k) => quantities.get(k))
          .find(Boolean);
        ledger = prior?.toFixed() || '0';
        reconciliation = !prior
          ? 'Missing in AXIOM'
          : prior.eq(qty)
            ? 'Matched'
            : qty.gt(0) && prior.div(qty).isInteger()
              ? 'Possible Corporate Action'
              : 'Quantity Mismatch';
        const quote = o.prices?.[ticker(t)];
        if (
          reconciliation === 'Matched' &&
          t.date === o.statement &&
          reference &&
          quote?.price &&
          quote.currency === t.currency &&
          new D(reference).minus(quote.price).abs().gt('0.01')
        )
          reconciliation = 'Valuation Mismatch';
        if (prior)
          issues.push(
            'Existing position · ' +
              prior.toFixed() +
              ' units vs ' +
              t.qty +
              ' reported. Reconcile before import.',
          );
        if (!skip.has(n) && qty.gt(0) && t.symbol) record(t, t.account, t.qty);
      }
      if (issues.length) {
        if (
          snapshot &&
          t.symbol.includes(' ') &&
          !issues.includes('Resolve company name to symbol')
        )
          issues.push('Resolve company name to symbol');
        throw Error(issues[0]);
      }
      const unknown = snapshot && !t.price;
      // Validate the instrument and quantity without supplying a fictitious basis.
      const a = validate(t, b, unknown);
      if (unknown) {
        autoFixes.push('Cost unknown · held outside returns');
        if (!analysisOnly && !skip.has(n)) {
          t.reference = reference;
          pending.push(t);
        }
      }
      fee = a.charges.toString();
      amount = ['OPENING_BALANCE', 'TRANSFER_IN', 'TRANSFER_OUT'].includes(t.type)
        ? '0'
        : a.net.toString();
      if (!analysisOnly && !unknown && !skip.has(n)) {
        const ref = fingerprints(t).ref;
        comparison = ref ? existing.get(ref) : undefined;
        const group = buckets.get(signature(t));
        if (!comparison && group) {
          while (group.length && consumed.has(group.at(-1)!.id)) group.pop();
          const candidate = group.at(-1);
          if (
            candidate &&
            (!candidate.ref || !ref || candidate.broker !== t.broker) &&
            (!candidate.folio || !t.folio || candidate.folio === t.folio) &&
            (!candidate.time || !t.time || candidate.time === t.time)
          )
            comparison = group.pop();
        }
        if (comparison) consumed.add(comparison.id);
        if (
          reinvest &&
          (!t.reportedAmount || !new D(numeric(t.reportedAmount)).abs().eq(a.net.abs()))
        )
          throw Error('Reinvestment needs an exact distribution amount matching net cost');
        if ((buy(t) || sell(t)) && t.reportedAmount) {
          const reported = new D(numeric(t.reportedAmount)).abs();
          if (
            reported.minus(a.gross).abs().gt('0.01') &&
            reported.minus(a.net.abs()).abs().gt('0.01')
          )
            throw Error(
              'Reported amount differs from gross and net. Check units, price and charges.',
            );
        }
        status = register(t);
        if (comparison && status !== 'Duplicate') {
          const old = validate(comparison, b);
          status =
            old.net.minus(a.net).abs().gt('0.01') ||
            new D(comparison.price || 0)
              .minus(t.price || 0)
              .abs()
              .gt('0.0001') ||
            status === 'Conflict'
              ? 'Conflict'
              : 'Warning';
          if (replace.has(n)) {
            if (replaced.includes(comparison)) throw Error('Existing record already paired');
            replaced.push(comparison);
            status = 'Ready';
            autoFixes.push('Replace ' + comparison.id);
          } else if (keep.has(n) && status === 'Conflict') {
            if (ref && existing.has(ref)) {
              t.notes += ' Original ref ' + t.ref;
              t.ref = '';
            }
            status = 'Warning';
          }
        }
        const opening = openings.get(identity(t)) || openings.get(openingKey(t));
        if (
          !snapshot &&
          opening &&
          t.date <= opening.date &&
          status !== 'Duplicate' &&
          (buy(t) || sell(t))
        ) {
          if (!approvedOpenings.has(n))
            throw Error(
              'History overlaps opening ' +
                opening.qty +
                ' on ' +
                opening.date +
                '. Reconcile before replacement.',
            );
          if (!replaced.includes(opening) && !restored.includes(opening)) {
            if (b.pending.includes(opening)) restored.push(opening);
            else replaced.push(opening);
          }
        }
        if (status === 'Warning') issue = 'Similar execution. Confirm separate fill.';
        if (status === 'Duplicate') issue = 'Execution ID already present';
        if (status === 'Conflict') issue = 'Material terms differ';
        if (status === 'Ready' || (status === 'Warning' && keep.has(n))) {
          if (reinvest) {
            const payout: Tx = {
              ...t,
              id: uid(),
              type: 'DIVIDEND',
              qty: '',
              ref: '',
              price: a.net.abs().toFixed(),
              notes: 'Reinvested distribution · ' + t.id,
            };
            for (const fee of fees) payout[fee] = '';
            net = net.plus(validate(payout, b).cost);
            distributions.push(payout);
            autoFixes.push('Include matching distribution ' + payout.price);
          }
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
      status = reason
        ? reason.startsWith('Unsupported')
          ? 'Unsupported'
          : 'Excluded'
        : line?.duplicate
          ? 'Duplicate'
          : line &&
              issues.some((x) => /symbol|exchange|currency|listing|ISIN|Existing position/.test(x))
            ? 'Needs Review'
            : 'Error';
      issue = (err as Error).message;
      if (!issues.includes(issue)) issues.push(issue);
      issue = issues[0];
    }
    return {
      n,
      status: skip.has(n) ? 'Excluded' : status,
      exchange: t.exchange,
      analysisOnly,
      issue,
      issues: issues.length ? issues : issue ? [issue] : [],
      info: line
        ? autoFixes.filter((x) =>
            /listing|exchange|Inferred|Cost unknown|Price derived|Market value ×|ledger ISIN/.test(
              x,
            ),
          )
        : [],
      autoFixes: line
        ? autoFixes.filter(
            (x) =>
              !/listing|exchange|Inferred|Cost unknown|Price derived|Market value ×|ledger ISIN/.test(
                x,
              ),
          )
        : autoFixes,
      comparison,
      ledger,
      reconciliation,
      account: t.account,
      reference,
      reason,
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
    const ids = new Set(replaced.map((t) => t.id));
    b.rows = b.rows.filter((t) => !ids.has(t.id));
    for (const opening of [...replaced, ...restored].filter((t) => t.type === 'OPENING_BALANCE')) {
      const asOf = replay(
        {
          ...b,
          rows: b.rows.concat(approved).filter((t) => t.date <= opening.date),
        },
        opening.account,
      );
      const qty = asOf.holdings.find(
        (h) =>
          identity({ ...h.t, account: opening.account }) === identity(opening) ||
          openingKey({ ...h.t, account: opening.account }) === openingKey(opening),
      )?.qty;
      if (!qty?.eq(opening.qty))
        throw Error(
          'Opening mismatch. History reconstructs ' +
            (qty || 0) +
            ' of ' +
            opening.qty +
            '. Retain opening and obtain missing history.',
        );
    }
    projected = replay({ ...b, rows: b.rows.concat(approved) }).holdings.map((h) => [
      h.t.symbol,
      h.t.exchange,
      h.qty.toString(),
      h.cost.toFixed(2),
    ]);
  } catch (e) {
    error = (e as Error).message;
  }
  const controls: {
    symbol: string;
    ledger: string;
    qty: string;
    difference: string;
    status: string;
    date: string;
  }[] = [];
  if (!snapshot && !error && file.cas?.controls.length) {
    const dated = new Map<string, Map<string, InstanceType<typeof D>>>();
    for (const c of file.cas.controls) {
      if (!dated.has(c.date)) {
        const totals = new Map<string, InstanceType<typeof D>>();
        const add = (t: Tx, q: string) => {
          for (const id of new Set([t.symbol.replace(/\.(NS|BO)$/, ''), t.isin].filter(Boolean)))
            totals.set(id, (totals.get(id) || new D(0)).plus(q));
        };
        try {
          const asOf = replay(
            { ...b, rows: b.rows.concat(approved).filter((t) => t.date <= c.date) },
            o.account,
          );
          for (const h of asOf.holdings) add(h.t, h.qty.toFixed());
          for (const t of b.pending) if (t.account === o.account && t.date <= c.date) add(t, t.qty);
        } catch (e) {
          error = (e as Error).message;
          break;
        }
        dated.set(c.date, totals);
      }
      const totals = dated.get(c.date)!;
      const ledger = totals.get(c.isin) ?? totals.get(c.symbol) ?? new D(0);
      const diff = new D(c.qty).minus(ledger);
      controls.push({
        symbol: c.symbol || c.isin,
        ledger: ledger.toFixed(),
        qty: c.qty,
        date: c.date,
        difference: (diff.gt(0) ? '+' : '') + diff.toFixed(),
        status: diff.isZero()
          ? 'Matched'
          : ledger.isZero()
            ? 'Missing in AXIOM'
            : 'Quantity Mismatch',
      });
    }
  }
  const absent = o.complete
    ? [...scope.values()].flatMap((t) => {
        const ids = identities(t, o.account);
        if (ids.some((id) => reportedIds.has(id))) return [];
        return [
          {
            symbol: t.symbol,
            ledger: quantities.get(ids[0])?.toFixed() || '0',
            account: o.account,
          },
        ];
      })
    : [];
  return {
    controls,
    absent,
    preview,
    distributions,
    replaced,
    restored,
    approved,
    pending,
    analysis,
    valuation: valuation.toFixed(),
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
  const duplicatesOnly =
    review.preview.some((r) => r.status === 'Duplicate') &&
    review.preview.every((r) => ['Duplicate', 'Excluded'].includes(r.status));
  if (review.error || (!duplicatesOnly && !review.approved.length && !review.pending.length))
    throw Error('No valid batch');
  const id = (review.approved[0] ?? review.pending[0])?.batch || uid();
  const ids = new Set(review.replaced.map((x) => x.id));
  return {
    ...b,
    rows: b.rows
      .map((t) => (ids.has(t.id) ? { ...t, void: true, replacedBy: id } : t))
      .concat(review.approved, review.distributions),
    pending: [
      ...(b.pending || []).filter((t) => !review.restored.some((x) => x.id === t.id)),
      ...review.pending,
    ],
    batches: [
      ...b.batches,
      {
        id,
        restored: review.restored,
        count: review.approved.length + review.pending.length + review.distributions.length,
        date: new Date().toISOString(),
        source,
      },
    ],
  };
}
