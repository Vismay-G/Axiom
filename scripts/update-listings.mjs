// Refresh from public bulk feeds, or supply the four downloaded files in source order.
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
const sources = [
  'https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv',
  'https://assets.upstox.com/market-quote/instruments/exchange/NSE.json.gz',
  'https://www.ssga.com/us/en/intermediary/library-content/products/fund-data/etfs/us/holdings-daily-us-en-spy.xlsx',
  'https://www.ishares.com/us/products/239726/ishares-core-s-p-500-etf/latest-holdings.csv',
];
const [eq, nse, spy, ivv] = await Promise.all(
  sources.map(async (url, i) => {
    if (process.argv[i + 2]) return fs.readFileSync(process.argv[i + 2]);
    const res = await fetch(url);
    if (!res.ok) throw Error('Master refresh failed: ' + res.status);
    return Buffer.from(await res.arrayBuffer());
  }),
);
const csv = (text) =>
  Papa.parse(text, { header: true, skipEmptyLines: 'greedy', transformHeader: (s) => s.trim() });
const { data, errors } = csv(eq.toString());
const equities = data
  .filter((r) => r.SERIES === 'EQ')
  .map((r) => [r['ISIN NUMBER'], r.SYMBOL, r['NAME OF COMPANY'], 'NSE']);
const instruments = JSON.parse((nse[0] === 31 ? gunzipSync(nse) : nse).toString());
const trusts = instruments
  .filter((r) => r.segment === 'NSE_EQ' && r.instrument_type === 'RR' && r.isin)
  .map((r) => [r.isin, r.trading_symbol + '-' + r.instrument_type, r.name, 'NSE'])
  .sort((a, b) => a[0].localeCompare(b[0]));
// The US identifier is the nine-character CUSIP inside a validated US ISIN.
// Join two bulk feeds by share-class ticker. Never infer a venue from country.
const text = ivv.toString();
const venues = new Map();
for (const row of csv(text.slice(text.indexOf('Ticker,Name,'))).data) {
  if (row.Type !== 'EQUITY' || row.Location !== 'United States' || row['Market Currency'] !== 'USD')
    continue;
  const venue = row.Exchange === 'New York Stock Exchange Inc.' ? 'NYSE' : row.Exchange;
  if (['NASDAQ', 'NYSE'].includes(venue))
    venues.set(row.Ticker, venues.has(row.Ticker) ? null : venue);
}
const workbook = XLSX.read(spy);
const sheet = workbook.Sheets[workbook.SheetNames[0]];
const range = XLSX.utils
  .sheet_to_json(sheet, { header: 1 })
  .findIndex((r) => r.includes('Identifier') && r.includes('Ticker'));
if (range < 0) throw Error('Missing US identifier header');
const us = XLSX.utils
  .sheet_to_json(sheet, { range })
  .filter(
    (r) =>
      venues.get(r.Ticker) && r['Local Currency'] === 'USD' && /^[A-Z0-9]{8}\d$/.test(r.Identifier),
  )
  .map((r) => ['CUSIP:' + r.Identifier, r.Ticker, r.Name, venues.get(r.Ticker)])
  .sort((a, b) => a[0].localeCompare(b[0]));
const listings = [...equities, ...trusts, ...us];
if (
  errors.length ||
  equities.length < 1000 ||
  !trusts.length ||
  us.length < 100 ||
  listings.some((r) => r.some((x) => !x))
)
  throw Error('Incomplete listing feeds');
fs.writeFileSync(
  'src/portfolio/listings.json',
  JSON.stringify({ sources, asOf: new Date().toISOString().slice(0, 10), listings }),
);
console.log({ equities: equities.length, trusts: trusts.length, us: us.length });
