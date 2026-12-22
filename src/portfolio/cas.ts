import { SEED_MUTUAL_FUNDS } from '../data/seedMutualFunds';
import { dateOf, normalize, numeric } from './csv';
import { mask, profiles, statement, rowsOf } from './statements';
export type Control = {
  symbol: string;
  isin: string;
  qty: string;
  price: string;
  date: string;
  folio: string;
};
export type Cas = {
  broker: string;
  controls: Control[];
  supplementary: number;
  diagnostics: { page: number; section: string; text: string; reason: string }[];
};
const labels: Record<string, string> = {
  date: 'date',
  tradedate: 'date',
  transactiondate: 'date',
  symbol: 'symbol',
  tradingsymbol: 'symbol',
  isin: 'isin',
  type: 'type',
  transaction: 'type',
  description: 'type',
  particulars: 'type',
  quantity: 'qty',
  qty: 'qty',
  units: 'qty',
  closingunits: 'qty',
  price: 'price',
  nav: 'price',
  rate: 'price',
  marketprice: 'price',
  amount: 'amount',
  value: 'amount',
  tradeid: 'ref',
  marketvalue: 'value',
  folio: 'folio',
  balance: 'balance',
  charges: 'charges',
  exchange: 'exchange',
};
const clean = (s: string) => s.toLowerCase().replace(/\(inr\)|[^a-z0-9]/g, '');
const dt = /\b(?:\d{4}-\d\d-\d\d|\d{1,2}[-/ ](?:[a-z]{3,9}|\d\d)[-/ ]\d{4})\b/gi;
const security = /\bIN[A-Z0-9]{9}\d\b/;
type Row = ReturnType<typeof rowsOf>[number] & { page: number };
export function tables(rows: Row[]) {
  const text = rows.map((r) => r.text);
  const issuer = profiles
    .slice(8)
    .find((p) => new RegExp('\\b' + p.replace(' ', '\\s*') + '\\b', 'i').test(text.join(' ')));
  if (!issuer) return statement(text);
  const period = text.find((s) => /period|from|as on/i.test(s) && s.match(dt))?.match(dt) || [];
  const end = period.length ? dateOf(period.at(-1)!, 'DMY') : '';
  const cas: Cas = { broker: '', controls: [], diagnostics: [], supplementary: 0 };
  const grid = [
    [
      'Date',
      'Symbol',
      'ISIN',
      'Action',
      'Quantity',
      'Price',
      'Amount',
      'Trade ID',
      'Asset Type',
      'Exchange',
      'Name',
      'Folio',
      'Charges',
      'Currency',
      'Notes',
    ],
  ];
  let cols: { key: string; x: number }[] = [],
    fund = false,
    trade = false,
    section = '',
    scheme = '',
    folio = '',
    isin = '',
    exchange = '',
    closing = end,
    wrapped = '',
    recognized = false,
    sawTrades = false;
  for (const row of rows) {
    const s = row.text;
    const reject = (reason: string) =>
      cas.diagnostics.push({
        page: row.page,
        section,
        text: mask(
          s.replace(/((?:folio|client id|demat|pan)\s*(?:no\.?)?\s*[:#]?\s*)[\w/-]+/gi, '$1••••'),
        ),
        reason,
      });
    const header = row.cells.map((c) => ({ key: labels[clean(c.str)], x: c.transform[4] }));
    const has = (k: string) => header.some((c) => c.key === k);
    if (
      has('qty') &&
      has('price') &&
      (has('symbol') || has('isin') || has('folio') || has('type'))
    ) {
      recognized = true;
      cols = header;
      trade = has('date') || has('type');
      sawTrades ||= trade;
      if (has('symbol')) fund = false;
      if (has('folio') || /\bnav\b/i.test(s)) fund = true;
      section = (fund ? 'Mutual fund' : 'Equity') + (trade ? ' transactions' : ' holdings');
      continue;
    }
    if (
      /^(?:closing (?:holdings|balance)|(?:.*\/\s*)?(?:demat|equity|mutual fund) transactions)/i.test(
        s,
      )
    ) {
      cols = [];
      wrapped = '';
      if (/transactions/i.test(s)) {
        const next = /mutual fund/i.test(s);
        if (next !== fund) scheme = folio = isin = '';
        fund = next;
      }
      const d = s.match(dt)?.[0];
      if (d) closing = dateOf(d, 'DMY');
      cas.supplementary++;
      continue;
    }
    if (/broker\s/i.test(s)) {
      cas.broker =
        profiles.slice(1, 8).find((p) => s.toLowerCase().includes(p.toLowerCase())) || '';
      exchange = s.match(/\b(NSE|BSE)\b/i)?.[0] || '';
    }
    if (/folio\s*(?:no|number|:)/i.test(s)) {
      folio = s.match(/folio\s*(?:no\.?|number)?\s*[:#]?\s*([\w/-]+)/i)?.[1] || '';
      isin = s.match(security)?.[0] || '';
      fund = true;
      cols = [];
      cas.supplementary++;
      continue;
    }
    if (fund && /direct plan|regular plan|growth|idcw/i.test(s) && !s.match(dt)) {
      scheme = s;
      cas.supplementary++;
      continue;
    }
    if (fund && /^isin/i.test(s)) {
      isin = s.match(security)?.[0] || '';
      cas.supplementary++;
      continue;
    }
    if (
      /statement|^opening|^total|^page |^broker |^footer|^disclaimer/i.test(s) ||
      (row.cells.length === 1 && row.cells[0].transform[5] < 55 && !s.match(dt))
    ) {
      cas.supplementary++;
      continue;
    }
    if (!cols.length) {
      if (s.match(dt)) reject('No recognized column header');
      else cas.supplementary++;
      continue;
    }
    const v: Record<string, string> = {};
    for (const c of row.cells) {
      const x = c.transform[4];
      const col = cols.reduce((a, b) => (Math.abs(a.x - x) <= Math.abs(b.x - x) ? a : b));
      if (col.key) v[col.key] = [v[col.key], c.str.trim()].filter(Boolean).join(' ');
    }
    if (trade && v.type && !v.date && !v.qty) {
      wrapped += ' ' + v.type;
      continue;
    }
    if (!v.qty && !v.date && !v.price) {
      cas.supplementary++;
      continue;
    }
    try {
      const num = (k: string) => {
        const raw = numeric(v[k] || '');
        if (raw && !/^-?\d+(?:\.\d+)?$/.test(raw)) throw Error('Invalid number in ' + k);
        if (
          raw.startsWith('-') &&
          (k === 'price' ||
            (k === 'qty' && (!trade || !/sell|redeem|redemption|swp|out/i.test(v.type))))
        )
          throw Error('Verify negative ' + k + ' and transaction direction');
        return raw.replace(/^-/, '');
      };
      const qty = num('qty'),
        price = num('price');
      const id = v.isin || (fund ? isin : '');
      const code = schemeCode(scheme);
      const symbol = v.symbol || (fund ? code : '');
      if (!qty || !price || (!id && !symbol)) throw Error('Missing quantity, price or instrument');
      if (!trade) {
        if (!closing) throw Error('Missing valuation date');
        cas.controls.push({
          symbol,
          isin: id,
          qty,
          price,
          date: closing,
          folio: v.folio || (fund ? folio : ''),
        });
      } else {
        if (!v.date || (!v.type && !wrapped)) throw Error('Missing transaction date or action');
        const desc = (wrapped + ' ' + (v.type || '')).trim();
        wrapped = '';
        const action =
          desc.match(
            /\b(?:sip|redemption|swp|switch[ -](?:in|out)|stp[ -](?:in|out)|buy|sell|purchase)\b/i,
          )?.[0] || desc;
        grid.push([
          dateOf(v.date, 'DMY'),
          symbol,
          id,
          action,
          qty,
          price,
          num('amount'),
          v.ref || '',
          fund ? 'Fund' : 'Indian',
          fund ? 'AMFI' : v.exchange || exchange,
          fund ? scheme : '',
          fund ? folio : '',
          num('charges'),
          'INR',
          mask(desc),
        ]);
      }
    } catch (e) {
      reject((e as Error).message);
    }
  }
  if (!recognized) return statement(text);
  const detailed = sawTrades;
  const holdings = [
    [
      'Symbol',
      'ISIN',
      'Quantity',
      'Current Price',
      'Date',
      'Exchange',
      'Asset Type',
      'Folio',
      'Currency',
    ],
    ...cas.controls.map((c) => [
      c.symbol,
      c.isin,
      c.qty,
      c.price,
      c.date,
      c.folio ? 'AMFI' : exchange,
      c.folio ? 'Fund' : 'Indian',
      c.folio,
      'INR',
    ]),
  ];
  const f = normalize([
    { name: detailed ? 'Detailed CAS' : 'CAS holdings', grid: detailed ? grid : holdings, cas },
  ]);
  return {
    ...f,
    issuer,
    period: period.join(' – '),
    detectedStatementDate: end,
    missed: cas.diagnostics.length,
  };
}
function schemeCode(name: string) {
  const matches = SEED_MUTUAL_FUNDS.filter((f) => clean(f.name) === clean(name));
  return matches.length === 1 ? matches[0].schemeCode || '' : '';
}
