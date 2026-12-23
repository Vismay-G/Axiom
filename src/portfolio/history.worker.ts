import { complete } from './alignment';
import { ticker } from './model';
import { report, quote } from './report';
import { key, transfer, action, type Book } from './model';
import type { Scope } from './engine';
import type { Markets } from './markets';
import { day, sum } from './analytics';
type Values = Record<string, number>;
export function reconstruct({
  b,
  data,
  account,
  currency,
  weights,
}: {
  b: Book;
  data: Markets;
  account: Scope;
  currency: string;
  weights: [string, number][];
}) {
  const snapshots = new Map<
    string,
    { marks: Values; prices: Values; accounts: Values; transfers: Values }
  >();
  const r = report(b, account, data, b.asOf, (date, marks, prices, accounts, transfers) =>
    snapshots.set(date, { marks, prices, accounts, transfers }),
  );
  function rate(from: string, d: string) {
    if (from === currency) return 1;
    const s = data[from + currency + '=X'];
    const q = quote(s, d);
    return q && s.currency === currency && Date.parse(d) - Date.parse(q[0]) <= 7 * day ? q[1] : NaN;
  }
  let basis = 0;
  const events = r.events.map((e) => {
    const t = e.t,
      external = ['DEPOSIT', 'WITHDRAWAL'].includes(t.type);
    const charge = +e.charges * +e.fx;
    const funding = external ? +e.gross * +e.fx * (t.type === 'DEPOSIT' ? 1 : -1) : 0;
    const cost = external
      ? -charge
      : transfer(t) || action(t) || t.type === 'OPENING_BALANCE'
        ? 0
        : +e.cost;
    return {
      date: t.date,
      id: t.symbol ? key(t) : 'Cash',
      type: t.type,
      account: t.account,
      flow: b.cash ? funding : -cost,
      cost,
      basis: ['BUY', 'SIP', 'OPENING_BALANCE', 'SELL', 'REDEMPTION'].includes(t.type)
        ? +e.real - +e.cost
        : 0,
      real: +e.real,
      grossIncome: ['DIVIDEND', 'INTEREST'].includes(t.type) ? +e.gross * +e.fx : 0,
      income: ['DIVIDEND', 'INTEREST'].includes(t.type) ? +e.cost : 0,
      fees: charge + (['FEES', 'TAXES'].includes(t.type) ? +e.gross * +e.fx : 0),
    };
  });
  let i = 0,
    index = 1,
    prior: number[] = [];
  const pendingDates = new Set(
    (b.pending || [])
      .filter(
        (t) =>
          !account ||
          (typeof account === 'string' ? t.account === account : account.includes(t.account)),
      )
      .map((t) => t.date),
  );
  const currencies = Object.fromEntries(r.rows.map((h) => [h.id, h.t.currency]));
  const native = new Set(Object.values(currencies));
  const history = r.history.map((x) => {
    const fx = rate(b.base, x.date);
    let flow = 0,
      opening = false;
    const trades: typeof events = [];
    while (i < events.length && events[i].date <= x.date) {
      const e = events[i++];
      basis += e.basis;
      if (e.date !== x.date) continue;
      opening ||= e.type === 'OPENING_BALANCE';
      flow += e.flow;
      trades.push({
        ...e,
        flow: e.flow * fx,
        cost: e.cost * fx,
        real: e.real * fx,
        grossIncome: e.grossIncome * fx,
        income: e.income * fx,
        fees: e.fees * fx,
      });
    }
    const { marks, prices, accounts, transfers } = snapshots.get(x.date)!;
    for (const a of [marks, prices, accounts, transfers]) for (const k in a) a[k] *= fx;
    const levels = weights.map(([k]) => {
      const s = data[k],
        q = quote(s, x.date);
      if (!q || !s.currency || Date.parse(x.date) - Date.parse(q[0]) > 7 * day) return NaN;
      return (
        (q[1] * rate(s.currency, x.date)) /
        (s.splits || []).reduce((n, p) => (p.date > x.date ? n * p.factor : n), 1)
      );
    });
    const valid = weights.length > 0 && levels.every((v) => v > 0);
    index =
      valid && prior.length
        ? index * weights.reduce((v, [, w], j) => v + (w * levels[j]) / prior[j], 0)
        : valid
          ? 1
          : NaN;
    prior = valid ? levels : [];
    return {
      date: x.date,
      conversion: Object.fromEntries(
        [...native].map((c) => [
          c,
          c === b.base ? fx : (quote(data[c + b.base + '=X'], x.date)?.[1] ?? NaN) * fx,
        ]),
      ),
      fx,
      unreal:
        r.incompleteBasis || r.partialTransfers
          ? NaN
          : sum(Object.values(marks)) - (marks.Cash || 0) - basis * fx,
      value: x.value == null ? NaN : x.value * fx,
      flow: flow * fx + (r.partialTransfers ? sum(Object.values(transfers)) : 0),
      accounts,
      transfers,
      marks,
      prices,
      trades,
      synchronized:
        valid &&
        weights.every(([k]) => complete(data, k, x.date, currency)) &&
        r.rows.every((h) => complete(data, ticker(h.t), x.date, b.base)) &&
        (currency === b.base || complete(data, b.base + currency + '=X', x.date, currency)),
      observed:
        weights.length > 0 && weights.every(([k]) => quote(data[k], x.date)?.[0] === x.date),
      index,
      opening: opening || pendingDates.has(x.date),
    };
  });
  return {
    history,
    historical: !!b.asOf,
    unknown: r.incompleteBasis,
    blocked: '',
    updated: Math.max(0, ...Object.values(data).map((s) => s.fetched)),
    unknownIds: r.rows.filter((h) => h.unknown).map((h) => h.id),
    stale: r.open.filter((h) => h.stale).map((h) => h.t.symbol),
    partialTransfers: r.partialTransfers,
    metadata: Object.fromEntries(r.rows.map((h) => [h.id, h.t])),
    issues: [...new Set(r.issues.map((x) => x.msg))],
  };
}
export type Result = ReturnType<typeof reconstruct>;
if (typeof self !== 'undefined')
  self.onmessage = (e) => {
    try {
      self.postMessage(reconstruct(e.data));
    } catch {
      self.postMessage({ error: true });
    }
  };
