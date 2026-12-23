import { useSyncExternalStore } from 'react';
import { SEED_MUTUAL_FUNDS } from '../data/seedMutualFunds';
import { SEED_CRYPTO_TOKENS } from '../data/seedCrypto';
import { SEED_TICKERS } from '../data/seedTickers';
import { formatSignedPct } from '../snapshot/utils/formatters';
import { indexes } from './virtualRisk';
import { ticker, type Tx } from './model';
import type { Markets } from './markets';

const names = new Map<string, string>(
  [...SEED_MUTUAL_FUNDS, ...SEED_CRYPTO_TOKENS, ...SEED_TICKERS].map((t) => [t.symbol, t.name]),
);
for (const [name, key] of Object.entries(indexes)) names.set(key, name);
names.set('GC=F', 'Gold futures');
const subscribers = new Set<() => void>();
let revision = 0;
export function useInstrumentNames() {
  return useSyncExternalStore(
    (fn) => {
      subscribers.add(fn);
      return () => {
        subscribers.delete(fn);
      };
    },
    () => revision,
  );
}
export function remember(data: Markets) {
  let change = false;
  for (const [key, s] of Object.entries(data))
    if (s.name && typeof s.name === 'string' && !names.has(key)) {
      names.set(key, s.name);
      change = true;
    }
  if (change) {
    revision++;
    subscribers.forEach((fn) => fn());
  }
}
export function describe(value: string | Tx) {
  const t = typeof value === 'string' ? undefined : value;
  const key = typeof value === 'string' ? value : value.symbol ? ticker(value) : '';
  const symbol = t?.symbol ?? key;
  const fund = key.startsWith('AMFI:');
  const raw =
    names.get(key) ||
    names.get(symbol) ||
    t?.name ||
    (fund
      ? 'Mutual fund · ' + key.slice(-4)
      : key.endsWith('=X')
        ? key.slice(0, 3) + ' / ' + key.slice(3, 6)
        : key.replace(/^\^|\.(NS|BO)$/g, ''));
  const plan = raw.match(/\b(Direct|Regular)\b/i)?.[1];
  const option = raw.match(/\b(Growth|IDCW|Dividend)\b(?=[^a-z]*$)/i)?.[1];
  const name = fund ? raw.replace(/\s*[-–(]?\s*\b(Direct|Regular)\b.*$/i, '').trim() : raw;
  const subtitle = fund
    ? [plan && plan + ' Plan', option].filter(Boolean).join(' · ') || 'Mutual fund'
    : key.endsWith('-USD')
      ? key.split('-')[0] + ' · Cryptocurrency'
      : key.startsWith('^')
        ? 'Index'
        : key.endsWith('=F')
          ? 'Commodity'
          : key.endsWith('=X')
            ? 'Exchange rate'
            : [
                t?.exchange || (key.endsWith('.NS') ? 'NSE' : key.endsWith('.BO') ? 'BSE' : ''),
                /ETF|BeES/i.test(raw + key) ? 'ETF' : 'Equity',
              ]
                .filter(Boolean)
                .join(' · ');
  return {
    name,
    subtitle,
    details: [key, t?.exchange, t?.isin || isins.get(key)].filter(Boolean).join(' · '),
  };
}
export const label = (x: string | Tx) => describe(x).name;
export function Instrument({ value, compact = false }: { value: string | Tx; compact?: boolean }) {
  useInstrumentNames();
  const d = describe(value);
  return (
    <span className="inst" title={d.details}>
      {d.name}
      {!compact && <small>{d.subtitle}</small>}
    </span>
  );
}
export const when = (s?: string) =>
  s
    ? new Date(s.slice(0, 10)).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '—';
type Numeric = number | null | undefined;
export const toneClass = (n: Numeric) =>
  !n || !Number.isFinite(n) ? '' : n > 0 ? 'positive' : 'negative';
export function money(n: Numeric, base: string, signed = false, precision = 2) {
  if (n == null || !Number.isFinite(n)) return '—';
  return n
    .toLocaleString(base === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: base,
      minimumFractionDigits: 2,
      maximumFractionDigits: precision,
      signDisplay: signed ? 'exceptZero' : 'auto',
    })
    .replace('-', '−');
}
export function percent(n: Numeric, signed = false) {
  if (n == null || !Number.isFinite(n)) return '—';
  return (signed ? formatSignedPct(n * 100, 2) : (100 * n).toFixed(2) + '%').replace('-', '−');
}
export const signal = (n: Numeric, base?: string) => (
  <span className={toneClass(n)}>{base ? money(n, base, true) : percent(n, true)}</span>
);
export const units = (n: number, t: Tx) =>
  n.toLocaleString(t.currency === 'INR' ? 'en-IN' : 'en-US', {
    maximumFractionDigits: t.asset === 'Crypto' ? 8 : 4,
  });
export const price = (n: Numeric, t: Tx, currency = t.currency) =>
  money(
    n,
    currency,
    false,
    t.asset === 'Fund'
      ? 4
      : t.asset === 'Crypto' && n && n < 1
        ? Math.min(14, Math.max(6, 4 - Math.floor(Math.log10(n))))
        : 2,
  );
const resolving = new Set<string>();
const isins = new Map<string, string>();
export async function resolvePublicNames(symbols: string[]) {
  const master = (await import('./listings.json')).default;
  if (!isins.size)
    for (const [isin, symbol, name, exchange] of master.listings) {
      const key =
        exchange === 'NSE' ? symbol + '.NS' : exchange === 'BSE' ? symbol + '.BO' : symbol;
      if (!names.has(key)) names.set(key, name);
      if (!isin.includes(':')) isins.set(key, isin);
    }
  revision++;
  subscribers.forEach((fn) => fn());
  await Promise.all(
    [...new Set(symbols)]
      .filter((k) => !names.has(k) && !resolving.has(k) && !k.startsWith('AMFI:'))
      .map(async (k) => {
        resolving.add(k);
        try {
          const res = await fetch('/api/search?q=' + encodeURIComponent(k), {
            signal: AbortSignal.timeout(8000),
          });
          if (!res.ok) return;
          const data = await res.json();
          const name = data.quotes?.find((x: { symbol: string }) => x.symbol === k)?.name;
          if (name && name !== k) {
            names.set(k, name);
            revision++;
            subscribers.forEach((fn) => fn());
          }
        } catch {
          /* Retain the public ticker when the provider has no description. */
        } finally {
          resolving.delete(k);
        }
      }),
  );
}
export function metricClass(key: string, v: unknown) {
  if (
    !/gain|loss|XIRR|return|TWR|P&L|realised|realized|drawdown|CAGR|annualized|best|worst/i.test(
      key,
    ) ||
    typeof v !== 'string'
  )
    return '';
  return toneClass(Number(v.replace(/−/g, '-').replace(/[^\d.-]/g, '')));
}
export function readable(s: string) {
  return s.replace(/AMFI:\d+|\^[A-Z0-9]+|[A-Z&0-9]+\.(?:NS|BO)\b/g, (k) => label(k));
}

export function rememberMatch(symbol: string, name: string) {
  if (!name || names.has(symbol)) return;
  names.set(symbol, name);
  revision++;
  subscribers.forEach((fn) => fn());
}

export function localMarketMatches(query: string) {
  const normalized = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  const q = normalized(query);
  if (q.length < 2) return [];
  const hits = [];
  for (const [symbol, name] of names) {
    if (!/^(AMFI:\d+|[A-Z0-9&.-]{1,24})$/.test(symbol)) continue;
    const company = normalized(name),
      key = normalized(symbol.split('.')[0]);
    if (!company.includes(q) && !key.includes(q)) continue;
    const score =
      company === q || key === q ? 0 : company.startsWith(q) || key.startsWith(q) ? 1 : 2;
    hits.push({ symbol, name, score, sublabel: describe(symbol).subtitle });
  }
  return hits.sort((a, b) => a.score - b.score || a.name.length - b.name.length).slice(0, 8);
}
