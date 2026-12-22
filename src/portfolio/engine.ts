import {
  D,
  types,
  assets,
  fees,
  buy,
  sell,
  action,
  transfer,
  income,
  security,
  key,
  source,
  target,
  today,
  type Book,
  type Tx,
} from './model';
import { validDate } from './xirr';
export type Lot = {
  id: string;
  date: string;
  account: string;
  original: Decimal;
  qty: Decimal;
  cost: Decimal;
  initial: Decimal;
  price: string;
};
import type Decimal from 'decimal.js';
export const zero = () => new D(0);
export const sum = (a: Decimal[]) => a.reduce((v, n) => v.plus(n), zero());
const codes = new Set(Intl.supportedValuesOf('currency'));
export const currency = (s: string) => codes.has(s);
export function amounts(t: Tx, base: string) {
  const fx = new D(t.currency === base ? 1 : t.fx || 0);
  const charges = sum(fees.map((k) => new D(t[k] || 0)));
  const gross =
    action(t) || (transfer(t) && t.symbol)
      ? zero()
      : new D(t.price || 0).times(security(t) ? t.qty || 0 : 1);
  const net = gross
    .times(
      buy(t) || ['FEES', 'TAXES', 'WITHDRAWAL', 'OPENING_BALANCE'].includes(t.type) || transfer(t)
        ? -1
        : 1,
    )
    .minus(charges);
  return { fx, charges, gross, net, cost: net.times(fx) };
}
export function validate(t: Tx, b: Book, pending = false) {
  if (!types.includes(t.type) || !assets.includes(t.asset) || !b.accounts.includes(t.account))
    throw Error('Check transaction type, asset and account');
  if (
    !validDate(t.date) ||
    t.date > today() ||
    (t.time && !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(t.time)) ||
    (t.settlement && (!validDate(t.settlement) || t.settlement < t.date))
  )
    throw Error('Invalid transaction or settlement date');
  if (
    t.symbol &&
    t.asset === 'Indian' &&
    ((t.symbol.endsWith('.NS') && t.exchange !== 'NSE') ||
      (t.symbol.endsWith('.BO') && t.exchange !== 'BSE'))
  )
    throw Error('Ticker and exchange differ');
  if (!currency(t.currency)) throw Error('Invalid currency');
  if (['DEPOSIT', 'WITHDRAWAL'].includes(t.type) && t.symbol)
    throw Error('Cash deposits and withdrawals must have a blank symbol');
  if ((action(t) || (transfer(t) && t.symbol)) && Number(t.price))
    throw Error('Leave price blank for corporate actions and security transfers');
  if (transfer(t) && !t.symbol && Number(t.qty))
    throw Error('Security transfers require an instrument');
  for (const k of [...fees, 'qty', 'price', 'fx'] as const)
    if (t[k] && !/^\d{1,18}(\.\d{1,18})?$/.test(t[k])) throw Error('Invalid ' + k);
  if (security(t) || t.symbol || t.type === 'DIVIDEND') {
    if (
      /^[A-Z]{5}\d{4}[A-Z]$/.test(t.symbol) ||
      !/^[A-Z0-9&.:_-]{1,32}$/.test(t.symbol) ||
      !t.exchange ||
      (t.isin && !/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(t.isin))
    )
      throw Error('Check instrument, exchange or ISIN');
    if (
      (t.asset === 'Fund' && (!/^(AMFI:)?\d+$/.test(t.symbol) || t.exchange !== 'AMFI')) ||
      (t.asset === 'Indian' && !['NSE', 'BSE'].includes(t.exchange)) ||
      (['Fund', 'Indian'].includes(t.asset) && t.currency !== 'INR')
    )
      throw Error('Check exchange, scheme code and currency');
  }
  if (t.type === 'STOCK_SPLIT' && +t.qty === 1) throw Error('Split ratio must change units');
  if (security(t) && !(+t.qty > 0)) throw Error('Positive quantity required');
  if (
    !(pending && t.type === 'OPENING_BALANCE' && !t.price) &&
    !action(t) &&
    !(transfer(t) && t.symbol) &&
    !(+t.price > 0)
  )
    throw Error('Positive price or amount required');
  if (transfer(t) && (!b.accounts.includes(t.peer) || t.peer === t.account))
    throw Error('Choose another account for the transfer');
  const a = amounts(t, b.base);
  if ((action(t) || transfer(t)) && !a.charges.isZero())
    throw Error('Enter transfer or action fees separately');
  if (!a.fx.gt(0) && !action(t) && !(transfer(t) && t.symbol))
    throw Error('Missing historical FX rate');
  return a;
}
export function fingerprints(t: Tx) {
  const ref = t.ref
    ? JSON.stringify([t.account, t.broker || '', t.folio || '', t.exchange, t.date, t.ref])
    : '';
  const trade = JSON.stringify([
    t.account,
    key(t),
    t.date,
    t.time.length === 5 ? t.time + ':00' : t.time,
    t.type,
    ...[t.qty, t.price, t.fx, ...fees.map((k) => t[k])].map((v) => new D(v || 0).toString()),
    t.peer,
  ]);
  return { ref, trade };
}
export type Event = ReturnType<typeof amounts> & {
  t: Tx;
  real: Decimal;
  cash: Decimal;
  matches: Lot[];
  delta: Decimal;
};
export type Scope = string | readonly string[];
export function replay(b: Book, account: Scope = '') {
  const positions = new Map<
    string,
    { t: Tx; lots: Lot[]; events: Event[]; cursor: Map<string, number> }
  >();
  const refs = new Set<string>(),
    actions = new Set<string>(),
    ids = new Set<string>();
  const cash = new Map<string, Decimal>(),
    events: Event[] = [],
    issues: { t: Tx; msg: string; account?: string }[] = [];
  const seen = new Map<string, string>();
  const include = (a: string) =>
    !account || (typeof account === 'string' ? account === a : account.includes(a));
  const balance = (account: string, x: Decimal, t: Tx) => {
    const next = (cash.get(account) || zero()).plus(x);
    cash.set(account, next);
    if (
      b.cash &&
      next.lt(0) &&
      !issues.some((i) => i.account === account && i.msg.startsWith('Cash'))
    )
      issues.push({
        t,
        account,
        msg: 'Cash below zero in ' + account + '. Check funding history.',
      });
  };
  for (const t of b.rows
    .filter((t) => !t.void)
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))) {
    try {
      const a = validate(t, b),
        k = key(t),
        { ref, trade } = fingerprints(t);
      if (ids.has(t.id) || (ref && refs.has(ref)))
        throw Error('Duplicate ID or execution reference');
      ids.add(t.id);
      refs.add(ref);
      if (seen.has(trade) && (!t.ref || !seen.get(trade)))
        issues.push({ t, msg: 'Possible duplicate execution' });
      seen.set(trade, t.ref);
      const e: Event = {
        ...a,
        t,
        real: zero(),
        matches: [],
        cash: t.type === 'OPENING_BALANCE' ? zero() : a.cost,
        delta: zero(),
      };
      const from = transfer(t) ? source(t) : t.account,
        to = transfer(t) ? target(t) : '';
      const relevant = include(from) || (!!to && include(to));
      if (t.symbol) {
        const p = positions.get(k) ?? {
          t,
          lots: [] as Lot[],
          events: [] as Event[],
          cursor: new Map<string, number>(),
        };
        positions.set(k, p);
        if (relevant) {
          p.t = t;
          p.events.push(e);
        }
        const q = new D(t.qty || 0);
        const lot = (qty: Decimal, cost: Decimal) =>
          p.lots.push({
            account: from,
            id: t.id,
            date: t.date,
            original: qty,
            qty,
            cost,
            initial: cost,
            price: t.price,
          });
        if (buy(t) || t.type === 'OPENING_BALANCE') {
          lot(q, a.cost.neg());
          e.delta = q;
          if (t.type === 'OPENING_BALANCE')
            issues.push({
              t,
              msg: 'Opening basis only. Earlier flows unknown.',
            });
        } else if (action(t)) {
          const id = JSON.stringify([k, from, t.date, t.type]);
          if (actions.has(id)) throw Error('Corporate action already recorded');
          actions.add(id);
          const open = p.lots.filter((l) => l.account === from && l.qty.gt(0));
          if (!open.length) throw Error('No units for corporate action');
          if (t.type === 'BONUS') {
            lot(q, zero());
            e.delta = q;
          } else
            for (const l of open) {
              const next = l.qty.times(q).toDecimalPlaces(18);
              if (next.isZero()) throw Error('Split exceeds supported precision');
              e.delta = e.delta.plus(next.minus(l.qty));
              l.qty = next;
            }
        } else if (sell(t) || transfer(t)) {
          let left = q;
          for (let j = p.cursor.get(from) || 0; j < p.lots.length && !left.isZero(); j++) {
            const l = p.lots[j];
            p.cursor.set(from, j);
            if (l.account !== from || !l.qty.gt(0)) continue;
            const take = D.min(left, l.qty),
              cost = take.eq(l.qty) ? l.cost : l.cost.mul(take).div(l.qty);
            const part = { ...l, qty: take, cost };
            e.matches.push(part);
            l.qty = l.qty.minus(take);
            l.cost = l.cost.minus(cost);
            left = left.minus(take);
            if (to)
              p.lots.push({
                ...part,
                account: to,
                original: take,
                initial: cost,
              });
          }
          if (left.gt(0)) throw Error('Insufficient units in ' + from);
          if (to) {
            p.lots.sort((a, b) => a.date.localeCompare(b.date));
            p.cursor.clear();
          } else e.real = a.cost.minus(sum(e.matches.map((m) => m.cost)));
          e.delta = to && include(from) === include(to) ? zero() : to && include(to) ? q : q.neg();
        }
      }
      balance(from, e.cash, t);
      if (to) {
        balance(to, e.cash.neg(), t);
        e.cash = include(from) === include(to) ? zero() : include(from) ? e.cash : e.cash.neg();
      }
      if (relevant) events.push(e);
    } catch (err) {
      throw Error(t.date + ' ' + t.symbol + ' · ' + (err as Error).message);
    }
  }
  const holdings = [...positions.values()]
    .filter((p) => p.events.length)
    .map((p) => {
      const lots = p.lots.filter((l) => include(l.account));
      return {
        ...p,
        lots,
        qty: sum(lots.map((l) => l.qty)),
        cost: sum(lots.map((l) => l.cost)),
      };
    });
  return {
    holdings,
    events,
    issues: issues.filter((i) => include(i.account ?? i.t.account)),
    cash: sum([...cash].filter(([a]) => include(a)).map(([, v]) => v)),
    income: sum(events.filter((e) => income(e.t)).map((e) => e.cost)),
  };
}
