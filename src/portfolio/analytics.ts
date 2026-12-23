import { xirr } from './xirr';
export const day = 86400000;
export const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export const mean = (a: number[]) => sum(a) / a.length;
export const divide = (x: number, y: number) => (y ? x / y : NaN);
export function concentration(w: number[]) {
  const hhi = sum(w.map((x) => x * x));
  return { hhi, effective: divide(1, hhi) };
}
export function covariance(a: number[], b: number[]) {
  if (a.length < 2 || a.length !== b.length) return NaN;
  if (a.every((v) => v === a[0]) || b.every((v) => v === b[0]))
    return a.every(Number.isFinite) && b.every(Number.isFinite) ? 0 : NaN;
  const x = mean(a),
    y = mean(b);
  return sum(a.map((v, i) => (v - x) * (b[i] - y))) / (a.length - 1);
}
const sd = (a: number[]) => Math.sqrt(covariance(a, a));
export const corr = (a: number[], b: number[]) => divide(covariance(a, b), sd(a) * sd(b));
export const compound = (a: number[]) => a.reduce((x, y) => x * (1 + y), 1) - 1;
export const contribution = (gain: number, opening: number, priorWealth: number) =>
  priorWealth * divide(gain, opening);
export function risk(a: number[], b: number[], rf: number, n = 365) {
  const r = (1 + rf) ** (1 / n) - 1,
    excess = mean(a) - r,
    vol = sd(a),
    down = Math.sqrt(mean(a.map((x) => Math.min(0, x - r) ** 2)));
  const beta = divide(covariance(a, b), covariance(b, b)),
    alpha = excess - beta * (mean(b) - r);
  const active = a.map((x, i) => x - b[i]),
    tracking = sd(active) * Math.sqrt(n);
  const sorted = [...a].sort((x, y) => x - y);
  function tail(k: number) {
    const losses = sorted.slice(0, Math.ceil(a.length / k));
    return a.length >= k ? [-losses.at(-1)!, -mean(losses)] : [NaN, NaN];
  }
  function capture(sign: number) {
    const indexes = b.flatMap((v, i) => (v * sign > 0 ? [i] : []));
    return divide(mean(indexes.map((i) => a[i])), mean(indexes.map((i) => b[i])));
  }
  return {
    vol,
    annual: vol * Math.sqrt(n),
    down,
    beta,
    alpha,
    annualAlpha: alpha * n,
    tracking,
    information: divide(mean(active) * n, tracking),
    correlation: corr(a, b),
    sharpe: divide(excess * Math.sqrt(n), vol),
    sortino: divide(excess * Math.sqrt(n), down),
    treynor: divide(excess * n, beta),
    up: capture(1),
    downCapture: capture(-1),
    best: sorted.at(-1),
    worst: sorted[0],
    positive: a.filter((x) => x > 0).length / a.length,
    var95: tail(20),
    var99: tail(100),
  };
}
export type Mark = {
  synchronized?: boolean;
  date: string;
  value: number;
  flow: number;
  index: number;
};
export function link(rows: Mark[]) {
  let wealth = 1,
    peak = 1,
    capital = rows[0]?.value,
    equivalent = capital,
    high = 1;
  const base = rows[0]?.index;
  return rows.map((x, i) => {
    const prev = rows[i - 1],
      flow = i ? x.flow : 0;
    const gain = i ? x.value - prev.value - flow : 0;
    const ret = i ? divide(gain, prev.value) : 0;
    const relative = x.index / base;
    const br = i ? x.index / prev.index - 1 : 0;
    equivalent = equivalent * (1 + br) + flow;
    capital += flow;
    wealth *= 1 + ret;
    peak = Math.max(peak, wealth);
    high = Math.max(high, relative);
    return {
      ...x,
      flow,
      wealth,
      relative,
      ret,
      br,
      capital,
      equivalent,
      draw: wealth / peak - 1,
      benchmarkDraw: relative / high - 1,
    };
  });
}
export type Point = ReturnType<typeof link>[number];
export function irr(a: Point[], benchmark = false) {
  const last = a.at(-1)!;
  return xirr([
    ...a.map((x, i) => ({
      date: x.date,
      amount: i ? -x.flow : -x.value,
      label: 'Capital',
      included: true,
    })),
    {
      date: last.date,
      amount: benchmark ? last.equivalent : last.value,
      label: 'Close',
      included: true,
    },
  ]);
}
export function episodes(a: Point[]) {
  const out: { peak: string; trough: string; depth: number; recovery: string; duration: number }[] =
    [];
  let peak = a[0]?.date,
    open = false;
  for (const x of a) {
    if (x.draw < 0 && !open) {
      out.push({ peak, trough: x.date, depth: x.draw, recovery: 'Open', duration: 0 });
      open = true;
    }
    if (open) {
      const e = out.at(-1)!;
      if (x.draw < e.depth) {
        e.depth = x.draw;
        e.trough = x.date;
      }
      e.duration = (Date.parse(x.date) - Date.parse(peak)) / day;
      if (x.draw >= 0) {
        e.recovery = x.date;
        open = false;
      }
    }
    if (x.draw >= 0) peak = x.date;
  }
  return out.sort((a, b) => a.depth - b.depth);
}
export function shift(date: string, months: number) {
  const d = new Date(date),
    n = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - months + 1);
  d.setUTCDate(0);
  d.setUTCDate(Math.min(d.getUTCDate(), n));
  return iso(+d);
}
export function rolling(a: Point[], months: number, days: number) {
  const byDate = new Map(a.map((x, i) => [x.date, i]));
  return a.map((x, i) => {
    const start = months ? shift(x.date, months) : iso(Date.parse(x.date) - days * day);
    const j = byDate.get(start);
    if (j == null || j >= i) return [NaN, NaN, NaN];
    const power = months > 12 || days > 365 ? 365 / (i - j) : 1;
    return [
      (x.wealth / a[j].wealth) ** power - 1,
      x.synchronized === false || a[j].synchronized === false
        ? NaN
        : (x.relative / a[j].relative) ** power - 1,
      sd(a.slice(j + 1, i + 1).map((v) => v.ret)) * Math.sqrt(365),
    ];
  });
}
