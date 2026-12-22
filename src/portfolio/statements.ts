import { dateOf, normalize, type FileData } from './csv';
export const profiles = [
  'Generic',
  'Zerodha',
  'Groww',
  'Angel One',
  'Upstox',
  'Dhan',
  'ICICI Direct',
  'HDFC Securities',
  'CDSL',
  'NSDL',
  'CAMS',
  'KFintech',
  'MF Central',
];
// Header hints are advisory. Shared aliases and row validation still apply.
const hints: Record<string, string[]> = {
  Zerodha: ['tradingsymbol', 'orderexecutiontime', 'auction'],
  Groww: ['stockname', 'ordertype', 'tradeid'],
  'Angel One': ['scripname', 'buysell', 'tradeno'],
  Upstox: ['tradingsymbol', 'tradetimestamp', 'orderid'],
  Dhan: ['securityid', 'exchangesegment', 'tradedquantity'],
  'ICICI Direct': ['stockcode', 'action', 'transactioncharges'],
  'HDFC Securities': ['scripcode', 'buysell', 'traderate'],
};
export function detect(f: FileData, name: string) {
  const banner = f.sheets[f.index].grid.slice(0, f.start).flat().join(' ');
  const match = (s: string) =>
    profiles
      .slice(1)
      .find((p) =>
        new RegExp('\\b' + p.replace(' ', '\\s*') + '\\b', 'i').test(s.replace(/[_-]/g, ' ')),
      );
  const cols = new Set(f.header.map((c) => c.toLowerCase().replace(/[^a-z0-9]/g, '')));
  const candidates = Object.keys(hints).filter((k) => hints[k].every((h) => cols.has(h)));
  return f.zerodha
    ? 'Zerodha'
    : match(banner) || match(name) || (candidates.length === 1 ? candidates[0] : 'Generic');
}
export const mask = (s: string) =>
  s.replace(/[a-z]{5}\d{4}[a-z]|\b(?:IN)?\d{6,}(?:\/\d+)?/gi, (v) => '••••' + v.slice(-4));
type Fragment = { str: string; transform: number[] };
export function lines(items: Fragment[]) {
  return rowsOf(items).map((r) => r.text);
}
export function rowsOf(items: Fragment[]) {
  const rows: { y: number; cells: Fragment[] }[] = [];
  for (const item of items
    .filter((i) => i.str.trim())
    .sort((a, b) => b.transform[5] - a.transform[5])) {
    const y = item.transform[5];
    if (!rows.length || Math.abs(rows.at(-1)!.y - y) > 2) rows.push({ y, cells: [] });
    rows.at(-1)!.cells.push(item);
  }
  return rows.map((r) => ({
    cells: r.cells,
    text: r.cells
      .sort((a, b) => a.transform[4] - b.transform[4])
      .map((i) => i.str.trim())
      .join(' ')
      .replace(/\s+/g, ' '),
  }));
}
const date = /\b(?:\d{4}-\d\d-\d\d|\d{1,2}[-/ ](?:[a-z]{3,9}|\d\d)[-/ ]\d{4})\b/gi;
const isin = /\bIN[A-Z0-9]{9}\d\b/;
const number = /^\(?-?[\d,]+(?:\.\d+)?\)?$/;
export function statement(rows: string[]) {
  if (!rows.length)
    throw Error('Scanned or image-only PDF. Select a text-based statement. OCR is unavailable.');
  const brand = ['MF Central', 'KFintech', 'CAMS', 'NSDL', 'CDSL'].find((p) =>
    new RegExp('\\b' + p.replace(' ', '\\s*') + '\\b', 'i').test(rows.join(' ')),
  );
  if (!brand) throw Error('Unrecognized CAS issuer');
  const depository = ['CDSL', 'NSDL'].includes(brand);
  const period =
    rows
      .find((s) => /period|from|as (?:on|at)|valuation date/i.test(s) && s.match(date))
      ?.match(date) || [];
  const end = period.length ? dateOf(period.at(-1)!, 'DMY') : '';
  const sheets: FileData['sheets'] = [];
  const groups = new Map<string, string[][]>();
  let account = '',
    scheme = '',
    code = '',
    id = '',
    header = '',
    wrap = '',
    missed = 0,
    opening = '';
  for (let s of rows) {
    if (wrap && !s.match(date) && !/^page|date.*units/i.test(s)) {
      s = wrap + ' ' + s;
      wrap = '';
    }

    const acct = s.match(
      /(?:folio(?: no\.?| number)?|demat account|bo id|client id|dp id)\s*[:#-]?\s*([A-Z0-9/-]*\d[A-Z0-9/-]*)/i,
    );
    if (acct) {
      if (account !== acct[1]) {
        scheme = code = id = opening = wrap = '';
        account = acct[1];
      }
      continue;
    }
    if (/date.*(?:transaction|description|particulars).*units/i.test(s)) {
      header = s.toLowerCase();
      continue;
    }
    if (/opening balance/i.test(s)) {
      opening = s.split(' ').at(-1)!;
      continue;
    }
    if (/page \d|consolidated account statement|^statement period/i.test(s)) continue;
    const found = s.match(isin)?.[0];
    const parts = s.split(' '),
      nums: string[] = [];
    while (parts.length && number.test(parts.at(-1)!)) nums.unshift(parts.pop()!);
    const d = s.match(date)?.[0];
    if (found) {
      id = found;
      code = s.match(/AMFI(?: code)?\s*:?\s*(\d+)/i)?.[1] || '';
      scheme = parts
        .join(' ')
        .replace(id, '')
        .replace(/ISIN\s*:?\s*/i, '')
        .trim();
      opening = '';
    }
    const fund =
      id.startsWith('INF') && (!depository || !!code || /fund|growth|idcw/i.test(scheme));
    const base = [code, id, mask(scheme), fund ? 'Fund' : 'Indian', fund ? 'AMFI' : '', 'INR'];
    function add(mode: string, cols: string[], values: string[]) {
      const name = mode + ' ' + (account ? '••••' + account.slice(-4) : 'Unassigned');
      const key = mode + '|' + account;
      if (!groups.has(key)) {
        const grid = [['Symbol', 'ISIN', 'Name', 'Asset Type', 'Exchange', 'Currency', ...cols]];
        groups.set(key, grid);
        sheets.push({ accountId: account, name: name + ' · ' + (sheets.length + 1), grid });
      }
      groups.get(key)!.push([...base, ...values]);
    }
    if (d && s.startsWith(d)) {
      const desc = (wrap + ' ' + parts.join(' ').slice(d.length)).trim();
      wrap = '';
      const cols: string[] = header.match(/amount|value|units|nav|price|balance|charges/g) || [];
      if (!nums.length) {
        wrap = s;
        continue;
      }
      if (!id || cols.length !== nums.length || !cols.includes('units')) {
        missed++;
        continue;
      }
      const val = (k: string) => nums[cols.indexOf(k)]?.replace(/[(),-]/g, '') || '';
      const action =
        desc.match(
          /(?:idcw|dividend)[ -]+(?:reinvestment|payout)|switch[ -]+(?:in|out)|stp[ -]+(?:in|out)|transfer[ -]+(?:in|out)|redemption|purchase|sip|swp|buy|sell/i,
        )?.[0] || desc;
      const amount = val('amount') || val('value');
      add(
        'Transactions',
        ['Date', 'Action', 'Units', 'Price', 'Amount', 'Charges', 'Notes'],
        [
          dateOf(d, 'DMY'),
          action,
          val('units'),
          /payout/i.test(action) ? amount : val('nav') || val('price'),
          amount,
          val('charges'),
          mask(desc) + ' · ' + (opening ? 'Opening ' + opening : '') + ' Closing ' + val('balance'),
        ],
      );
    } else if ((found || /closing balance/i.test(s)) && nums.length >= 3 && id) {
      add('Holdings', ['Quantity', 'Current Price', 'Market Value'], nums.slice(-3));
    } else if (wrap && nums.length) {
      missed++;
      wrap = '';
    } else if (!found && id && /direct|regular|growth|idcw/i.test(s) && !nums.length)
      scheme += ' ' + s;
  }
  if (!sheets.length)
    throw Error('Unsupported CAS layout. No recognized transaction or holdings table.');
  return {
    ...normalize(sheets),
    detectedStatementDate: end,
    issuer: brand,
    period: period.join(' – '),
    missed: missed + Number(!!wrap),
  };
}
