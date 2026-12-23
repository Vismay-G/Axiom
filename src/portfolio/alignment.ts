import { ticker, type Book } from './model';
import { quote, type Report } from './report';
import type { Markets } from './markets';
import { indexes, mark } from './virtualRisk';
import { link } from './analytics';
export function weightsFor(name: string, spec = ''): [string, number][] {
  if (name !== 'Custom') return indexes[name] ? [[indexes[name], 1]] : [];
  const pairs = spec
    .toUpperCase()
    .split(',')
    .map((part): [string, number] => {
      const [k, v, extra] = part.trim().split(':');
      return [k, extra ? NaN : +v / 100];
    });
  return pairs.length <= 12 &&
    pairs.every(([k, n]) => /^\^?[A-Z0-9&.-]{1,24}$/.test(k) && n > 0) &&
    Math.abs(pairs.reduce((a, x) => a + x[1], 0) - 1) < 1e-9
    ? pairs
    : [];
}
export function complete(data: Markets, key: string, date: string, base: string) {
  const series = data[key];
  if (!series || quote(series, date)?.[0] !== date || series.provisional === date) return false;
  if (series.currency === base) return true;
  const fx = data[series.currency + base + '=X'];
  return fx?.provisional !== date && quote(fx, date)?.[0] === date;
}
export function common<T extends { date: string }>(rows: T[], eligible: (x: T) => boolean) {
  const first = rows.findIndex(eligible);
  let last = rows.length - 1;
  while (last > first && last >= 0 && !eligible(rows[last])) last--;
  return first >= 0 && last > first ? rows.slice(first, last + 1) : [];
}
export function aligned(r: Report, data: Markets, b: Pick<Book, 'benchmark' | 'customIndex'>) {
  const weights = weightsFor(b.benchmark || '', b.customIndex);
  const keys = [...new Set(r.rows.map((h) => ticker(h.t)))];
  const instruments = [...keys, ...weights.map((w) => w[0])];
  const eligible = (date: string) => instruments.every((k) => complete(data, k, date, r.base));
  const history =
    weights.length && keys.length
      ? common(r.history, (x) => x.value != null && eligible(x.date))
      : [];
  let index = 1,
    prior: number[] = [];
  const points = link(
    (history.length ? history : r.history).map((x, i, rows) => {
      const levels = weights.map(([key]) => mark(data, key, x.date, r.base));
      if (!history.length || levels.some((v) => !(v > 0))) index = NaN;
      else if (i) index *= weights.reduce((sum, [, w], j) => sum + (w * levels[j]) / prior[j], 0);
      prior = levels;
      return { date: x.date, index, value: x.value ?? NaN, flow: x.net - (rows[i - 1]?.net || 0) };
    }),
  );
  return {
    points,
    eligible,
    history: history.length ? history : r.history,
    available: history.length > 0 && Number.isFinite(index),
  };
}
