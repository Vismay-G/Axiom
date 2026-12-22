import { D } from './model';
export type Flow = { date: string; amount: number; label: string; included: boolean };
export const validDate = (d: string) =>
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
export function xirr(flows: Flow[]): { rate: number | null; reason: string } {
  const fail = (reason: string) => ({ rate: null, reason });
  const days = new Map<string, InstanceType<typeof D>>();
  for (const f of flows)
    if (f.included) {
      if (!validDate(f.date) || !Number.isFinite(f.amount)) return fail('Invalid date or amount');
      days.set(f.date, (days.get(f.date) ?? new D(0)).plus(f.amount));
    }
  const points = [...days]
    .map(([date, value]): [string, number] => [date, +value])
    .filter((x) => x[1])
    .sort(([a], [b]) => a.localeCompare(b));
  if (points.length < 2 || !points.some((x) => x[1] < 0) || !points.some((x) => x[1] > 0))
    return fail('Need inflows and outflows on different dates');
  const times = points.map(([d, v]) => [
    (Date.parse(d) - Date.parse(points[0][0])) / 31536000000,
    v,
  ]);
  const end = times[times.length - 1][0];
  // Log discount rate keeps the search above -100%. Rescale to avoid overflow.
  function npv(x: number) {
    let sum = 0,
      scale = 0;
    for (const [t, v] of times) {
      const y = v * Math.exp(((x < 0 ? end : 0) - t) * x);
      sum += y;
      scale += Math.abs(y);
    }
    return sum / scale;
  }
  const changes = times.filter(([, v], i) => i && v * times[i - 1][1] < 0).length;
  const roots: number[] = [];
  const steps = changes > 1 ? 2048 : 1;
  let a = -32,
    fa = npv(a);
  for (let i = 1; i <= steps; i++) {
    const b = -32 + (64 * i) / steps,
      fb = npv(b);
    if (fb === 0 || fa * fb < 0) {
      let lo = a,
        hi = b;
      for (let n = 0; n < 100 && fb !== 0; n++) {
        const mid = (lo + hi) / 2,
          y = npv(mid);
        if (y * fa > 0) lo = mid;
        else hi = mid;
      }
      const x = fb === 0 ? b : (lo + hi) / 2;
      if (Math.abs(npv(x)) < 1e-9) roots.push(Math.expm1(x));
    }
    a = b;
    fa = fb;
  }
  if (roots.length !== 1)
    return fail(
      roots.length ? 'Multiple XIRR solutions' : 'No stable solution within search range',
    );
  return {
    rate: roots[0],
    reason: [
      end < 1 ? 'Short period. Annualising may exaggerate returns.' : '',
      changes > 1 ? 'Several sign changes. Additional roots may exist.' : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
}
