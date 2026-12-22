import { D, action, transfer, ticker, today, key, type Book, type Tx } from './model';
import { replay, sum, zero, type Event, type Scope } from './engine';
import { xirr, type Flow } from './xirr';
import type { Markets, Series } from './markets';
const day = 86400000;
function quote(s: Series | undefined, date: string) {
  if (!s) return;
  let lo = 0,
    hi = s.points.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (s.points[mid][0] <= date) lo = mid + 1;
    else hi = mid;
  }
  return s.points[lo - 1];
}
const external = (e: Event) => ['DEPOSIT', 'WITHDRAWAL'].includes(e.t.type);
function returns(
  events: Event[],
  value: number | null,
  cash: boolean,
  date: string,
  account: Scope,
  open: boolean,
) {
  const flows: Flow[] = events.map((e) => {
    const included = cash
      ? external(e)
      : (!external(e) || e.charges.gt(0)) &&
        !transfer(e.t) &&
        !action(e.t) &&
        e.t.type !== 'OPENING_BALANCE';
    return {
      date: e.t.date,
      label: e.t.type + ' ' + e.t.symbol,
      included,
      amount:
        cash && external(e)
          ? -Number(e.gross.times(e.fx)) * (e.t.type === 'DEPOSIT' ? 1 : -1)
          : !cash && external(e)
            ? -Number(e.charges.times(e.fx))
            : +e.cash,
    };
  });
  if (value != null && open)
    flows.push({ date, label: 'Terminal value', amount: value, included: true });
  const reason =
    value == null
      ? 'Incomplete market valuation'
      : events.some((e) => e.t.type === 'OPENING_BALANCE')
        ? 'Incomplete acquisition history'
        : account && events.some((e) => transfer(e.t) && (!e.delta.isZero() || !e.cash.isZero()))
          ? 'Select all accounts to net transfers'
          : '';
  return { flows, ...(reason ? { rate: null, reason } : xirr(flows)) };
}
export function report(b: Book, account: Scope, data: Markets, date = today()) {
  const r = replay({ ...b, rows: b.rows.filter((t) => t.date <= date) }, account),
    events = r.events,
    issues = r.issues;
  function series(t: Tx) {
    const s = data[ticker(t)];
    return s?.currency === t.currency ? s : undefined;
  }
  function fxSeries(t: Tx) {
    const s = data[t.currency + b.base + '=X'];
    return s?.currency === b.base ? s : undefined;
  }
  function price(t: Tx, d: string) {
    const q = quote(series(t), d),
      fx = t.currency === b.base ? ([d, 1] as const) : quote(fxSeries(t), d);
    if (!q || !fx || (d !== date && [q, fx].some(([v]) => Date.parse(d) - Date.parse(v) > 7 * day)))
      return null;
    return new D(q[1]).times(fx[1]);
  }
  const cashBad = b.cash && issues.some((i) => i.msg.startsWith('Cash'));
  const pending =
    b.pending?.filter(
      (t) =>
        t.date <= date &&
        (!account ||
          (typeof account === 'string' ? account === t.account : account.includes(t.account))),
    ) || [];
  for (const t of pending)
    issues.push({ t, msg: 'Acquisition cost unknown. Complete the opening position.' });
  const missingBasis = new Map<string, Tx>();
  const positions = new Map(r.holdings.map((h) => [key(h.t), h]));
  for (const t of pending) {
    const id = key(t);
    if (!missingBasis.has(id) || missingBasis.get(id)!.date < t.date) missingBasis.set(id, t);
    const prior = positions.get(id) ?? {
      t,
      lots: [],
      events: [],
      qty: zero(),
      cost: zero(),
      cursor: new Map<string, number>(),
    };
    positions.set(id, { ...prior, qty: prior.qty.plus(t.qty) });
  }
  const rows = [...positions.values()].map((h) => {
    const unknown = missingBasis.has(key(h.t));
    const snapshot = missingBasis.get(key(h.t));
    const ref = snapshot?.reference;
    const refFx = h.t.currency === b.base ? 1 : quote(fxSeries(h.t), snapshot?.date || date)?.[1];
    const useReference = !!(
      snapshot &&
      ref &&
      refFx &&
      /^[0-9]+(?:\.[0-9]+)?$/.test(ref) &&
      +ref > 0 &&
      (quote(series(h.t), date)?.[0] || '') < snapshot.date
    );
    if (useReference)
      issues.push({ t: h.t, msg: 'Using statement reference price from ' + snapshot!.date });

    const t = h.t,
      s = series(t),
      p = useReference ? new D(ref!).times(refFx!) : price(t, date),
      last = quote(s, date),
      fx = fxSeries(t);
    const active = h.qty.gt(0);
    const stale =
      active &&
      [s, fx].some(
        (x) => x && (x.failed || Date.parse(date) - Date.parse(x.points.at(-1)![0]) > 4 * day),
      );
    if (active && !p)
      issues.push({ t, msg: !s ? 'Missing price or mismatched currency' : 'Missing FX quote' });
    if (stale) issues.push({ t, msg: 'Stale price or FX. Last known value used.' });
    const splits =
      s?.splits?.filter((x) => {
        const prior = sum(h.events.filter((e) => e.t.date < x.date).map((e) => e.delta));
        if (!prior.gt(0)) return false;
        const added = sum(
          h.events.filter((e) => action(e.t) && e.t.date === x.date).map((e) => e.delta),
        );
        return prior.plus(added).div(prior).minus(x.factor).abs().gt('0.000001');
      }) || [];
    if (splits.length) issues.push({ t, msg: 'Check corporate action on ' + splits[0].date });
    const value = splits.length ? null : !active ? 0 : p ? +p.times(h.qty) : null;
    const prev =
        last && quote(s, new Date(Date.parse(last[0]) - day).toISOString().slice(0, 10))?.[0],
      before = prev && price(t, prev);
    const gain = unknown || value === null ? null : +new D(value).minus(h.cost);
    return {
      ...h,
      unknown,
      unresolved: splits[0]?.date,
      id: key(t),
      active,
      stale: stale || useReference,
      asOf: useReference ? snapshot!.date : last?.[0],
      checked: s?.fetched,
      price: p && !splits.length ? +p : null,
      value,
      gain,
      avg: active && !unknown ? +h.cost.div(h.qty) : null,
      change:
        before && p && !splits.length && !h.events.some((e) => action(e.t) && e.t.date > prev!)
          ? +p.div(before).minus(1)
          : null,
      roi: gain != null && +h.cost ? gain / +h.cost : null,
      real: +sum(h.events.map((e) => e.real)),
      div: +sum(h.events.filter((e) => e.t.type === 'DIVIDEND').map((e) => e.cost)),
      irr: returns(h.events, unknown ? null : value, false, date, account, active),
    };
  });
  const open = rows.filter((h) => h.active);
  const cost = +sum(open.map((h) => h.cost));
  const securities = rows.some((h) => !!h.unresolved || h.value === null)
    ? null
    : +sum(open.map((h) => new D(h.value!)));
  const value = securities == null || cashBad ? null : +new D(securities).plus(b.cash ? r.cash : 0);
  const unreal = pending.length || securities == null ? null : +new D(securities).minus(cost);
  const real = +sum(events.map((e) => e.real));
  const deposits = +sum(
    events.filter((e) => e.t.type === 'DEPOSIT').map((e) => e.gross.times(e.fx)),
  );
  const withdrawals = +sum(
    events.filter((e) => e.t.type === 'WITHDRAWAL').map((e) => e.gross.times(e.fx)),
  );
  const charges = +sum(
    events.map((e) =>
      e.charges.times(e.fx).plus(['FEES', 'TAXES'].includes(e.t.type) ? e.gross.times(e.fx) : 0),
    ),
  );
  const expenses = sum(
    events
      .filter((e) => ['FEES', 'TAXES'].includes(e.t.type) || external(e))
      .map((e) => (external(e) ? e.charges.mul(e.fx).neg() : e.cost)),
  );
  const gain = unreal === null ? null : +expenses.plus(unreal).plus(real).plus(r.income);
  const irr = returns(
    events,
    pending.length ? null : value,
    b.cash,
    date,
    account,
    b.cash || !!open.length,
  );
  if (pending.length) irr.reason = 'Unknown acquisition cost';
  const partialTransfers =
    !!account && events.some((e) => transfer(e.t) && (!e.delta.isZero() || !e.cash.isZero()));
  const history: { date: string; value: number | null; net: number; invested: number }[] = [];
  // Walk events once. Each observation uses only positions and prices known by that day.
  const balances = new Map<string, ReturnType<typeof zero>>();
  const cutoff = new Map(
    rows.map((h) => [
      h.id,
      h.events
        .filter((e) => action(e.t) && !series(h.t)?.splits?.some((s) => s.date === e.t.date))
        .at(-1)?.t.date || '',
    ]),
  );
  let cash = zero(),
    net = zero(),
    invested = zero(),
    i = 0;
  const first = events[0]?.t.date;
  const start = Math.max(Date.parse(first), Date.parse(date) - 1826 * day);
  for (let ms = start; !pending.length && ms <= Date.parse(date); ms += day) {
    const d = new Date(ms).toISOString().slice(0, 10);
    while (i < events.length && events[i].t.date <= d) {
      const e = events[i++],
        k = key(e.t);
      if (e.t.symbol) balances.set(k, (balances.get(k) || zero()).plus(e.delta));
      cash = cash.plus(e.cash);
      if (!external(e) && !transfer(e.t)) invested = invested.minus(e.cost);
      if (external(e)) invested = invested.plus(e.charges.times(e.fx));
      if (external(e)) net = net.plus(e.gross.times(e.fx).times(e.t.type === 'DEPOSIT' ? 1 : -1));
    }
    let v = b.cash ? cash : zero(),
      missing = cashBad;
    for (const h of rows) {
      const q = balances.get(h.id);
      if (!q?.gt(0)) continue;
      const p = price(h.t, d);
      if (!p || (h.unresolved && d >= h.unresolved) || d < cutoff.get(h.id)!) {
        missing = true;
        break;
      }
      v = v.plus(q.mul(p));
    }
    history.push({
      date: d,
      value: d === date ? value : missing ? null : +v,
      net: +net,
      invested: +invested,
    });
  }
  if (
    !pending.length &&
    (history.some((x) => x.value == null) || (first && history[0]?.date !== first))
  )
    issues.push({ t: events[0].t, msg: 'Incomplete price history or FX coverage' });
  return {
    incompleteBasis: !!pending.length,
    partialTransfers,
    rows,
    events,
    open,
    cost,
    value,
    securities,
    unreal,
    real,
    gain,
    deposits,
    withdrawals,
    charges,
    issues,
    irr,
    history,
    cash: b.cash ? +r.cash : null,
    income: +r.income,
    date,
    base: b.base,
  };
}
export type Report = ReturnType<typeof report>;
// An inception period starts before the first trade. Subsequent periods
// start at the prior close and exclude cash flows already reflected there.
export function periodGain(
  r: Report,
  start: Report['history'][number],
  end: Report['history'][number],
) {
  if (r.incompleteBasis || r.partialTransfers || end.value == null) return null;
  const basis = r.cash == null ? 'invested' : 'net';
  if (start.date === r.events[0]?.t.date && !r.events.some((e) => e.t.type === 'OPENING_BALANCE'))
    return +new D(end.value).minus(end[basis]);
  if (start.value == null) return null;
  return +new D(end.value).minus(start.value).minus(end[basis]).plus(start[basis]);
}
export type Holding = Report['rows'][number];
export function allocation(r: Report, by: string) {
  const groups = new Map<string, { value: number; ids: Set<string> }>();
  for (const h of r.open) {
    for (const l of h.lots.filter((l) => l.qty.gt(0))) {
      const name =
        by === 'Broker'
          ? l.account
          : by === 'Sector'
            ? h.t.sector || 'Unclassified'
            : by === 'Currency'
              ? h.t.currency
              : by === 'Holding'
                ? h.t.symbol + ' · ' + h.t.exchange
                : h.t.asset;
      const g = groups.get(name) || { value: 0, ids: new Set<string>() };
      g.ids.add(h.id);
      g.value += h.price! * Number(l.qty);
      groups.set(name, g);
    }
  }
  return [...groups].sort((a, b) => b[1].value - a[1].value);
}
