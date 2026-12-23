import { day, risk, shift, compound } from './analytics';
import { quote, type Report } from './report';
import type { Markets } from './markets';
export const indexes: Record<string, string> = {
  'NIFTY 50': '^NSEI',
  SENSEX: '^BSESN',
  'S&P 500': '^GSPC',
  'NASDAQ 100': '^NDX',
  Bitcoin: 'BTC-USD',
};
export function mark(data: Markets, key: string, date: string, base: string) {
  const s = data[key],
    p = quote(s, date);
  if (!p || Date.parse(date) - Date.parse(p[0]) > day * 7) return NaN;
  const fx =
    s.currency === base ? ([date, 1] as const) : quote(data[s.currency + base + '=X'], date);
  if (!fx || Date.parse(date) - Date.parse(fx[0]) > day * 7) return NaN;
  const factor = s.splits?.reduce((v, a) => (a.date > date ? v * a.factor : v), 1) || 1;
  return (p[1] * fx[1]) / factor;
}
// Reprice fixed hypothetical weights over common sessions. No trades or ledger mutations.
export function estimate(r: Report, data: Markets, benchmark: string, symbol: string) {
  const ks = [...new Set([...r.open.map((h) => h.t.symbol), symbol, benchmark])];
  const dates =
    data[benchmark]?.points.map((x) => x[0]).filter((d) => d >= shift(r.date, 12) && d <= r.date) ||
    [];
  const aligned = dates
    .map((d) => ks.map((k) => mark(data, k, d, r.base)))
    .filter((row) => row.every(Number.isFinite));
  if (aligned.length < 31 || !r.value || aligned.length < dates.length * 0.95) return;
  const returns = aligned.slice(1).map((row, i) => row.map((p, j) => p / aligned[i][j] - 1));
  const weighted = returns.map((row) =>
    r.open.reduce((v, h) => v + (row[ks.indexOf(h.t.symbol)] * (h.value ?? NaN)) / r.value!, 0),
  );
  return {
    ...risk(
      weighted,
      returns.map((row) => row[ks.indexOf(benchmark)]),
      0,
      252,
    ),
    assetCorrelation: risk(
      weighted,
      returns.map((row) => row[ks.indexOf(symbol)]),
      0,
      252,
    ).correlation,
  };
}
export function months(rows: { date: string; ret: number }[]) {
  const groups = new Map<string, number[]>();
  for (const x of rows.slice(1)) {
    const k = x.date.slice(0, 7);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(x.ret);
  }
  return new Map([...groups].map(([k, values]) => [k, compound(values)]));
}
