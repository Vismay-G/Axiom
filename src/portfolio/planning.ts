import { D, uid, today, type Tx } from './model';
import { day, iso, shift } from './analytics';
import type { Config } from './simulation';
import { validDate } from './xirr';
export const frequencies: Record<string, number> = {
  Daily: -1,
  Weekly: -7,
  Fortnightly: -14,
  Monthly: 1,
  Quarterly: 3,
  'Half-yearly': 6,
  Annual: 12,
  Interval: 0,
};
export const makePlan = (symbol: string, c: { start: string }, amount = 0) => ({
  id: uid() as string,
  symbol,
  amount,
  kind: 'Lump sum',
  start: c.start,
  first: c.start,
  end: '',
  recurring: 0,
  frequency: 'Monthly',
  interval: 1,
  monthDay: 0,
  weekday: -1,
  step: 0,
  fixed: 0,
  effective: '',
  cap: 0,
  skip: '',
  pauses: '',
  extras: '',
  exits: '',
  funding: 'Portfolio cash',
  short: 'Skip',
  reinvest: false,
});
export type Plan = ReturnType<typeof makePlan>;
export const cents = (n: number) => +new D(n).toDecimalPlaces(2);
export function distribute(rows: Plan[], capital: number, remaining = false) {
  const available = new D(capital)
    .minus(remaining ? rows.reduce((v, r) => v.plus(r.amount), new D(0)) : 0)
    .times(100)
    .round();
  if (!rows.length || available.lt(0)) return rows;
  const base = available.div(rows.length).floor(),
    rest = available.mod(rows.length);
  return rows.map((p, i) => ({
    ...p,
    amount: +base
      .plus(rest.gt(i) ? 1 : 0)
      .div(100)
      .plus(remaining ? p.amount : 0),
  }));
}
export type Scheduled = {
  date: string;
  id: string;
  symbol: string;
  amount: number;
  kind: string;
  skip: boolean;
  external: boolean;
  policy: string;
};
export type Entry = Scheduled & {
  execution?: string;
  status: string;
  charges: number;
  spent?: number;
};
export const costs = () => ({
  mode: 'No transaction costs',
  from: '',
  buy: 0,
  sell: 0,
  fixedBuy: 0,
  fixedSell: 0,
  cap: 0,
  stamp: 0,
  exit: 0,
  buyStt: 0,
  stt: 0,
  exchange: 0,
  sebi: 0,
  gst: 0,
  dp: 0,
  crypto: 0,
  maker: 0,
  useMaker: false,
  spread: 0,
  withdrawal: 0,
  fx: 0,
  fxSpread: 0,
  slip: 0,
});
export type Settings = {
  fixedStart?: boolean;
  plans?: Plan[];
  allocation?: string;
  deposit?: Plan;
  overrides?: Record<string, number>;
  costs?: ReturnType<typeof costs>;
  customIndex?: string;
};
// Only active date fields participate. Hidden lump-sum dates on SIP-only rows
// must not keep an old starting date alive after an edit.
export function earliestDate(c: Config) {
  const dates: string[] = [];
  for (const p of [...(c.plans || []), ...(c.deposit ? [c.deposit] : [])]) {
    if (p.symbol && p.kind.startsWith('Lump')) dates.push(p.start);
    if (!p.symbol || p.kind.includes('SIP')) dates.push(p.first);
    for (const item of p.extras.split(',')) dates.push(item.trim().split('/')[0]);
  }
  return dates.filter((d) => validDate(d) && d >= '1900-01-01').sort()[0];
}
export function syncWindow(c: Config): Config {
  if (!c.plans || c.fixedStart || !['Historical', 'Replay'].includes(c.mode)) return c;
  const start = earliestDate(c);
  return start && start !== c.start ? { ...c, start } : c;
}
export function validateWindow(c: Config) {
  if (!validDate(c.start) || c.start < '1900-01-01')
    throw Error('Choose a valid simulation start date from 1900 onward.');
  if (!validDate(c.end)) throw Error('Choose a valid valuation date.');
  if (c.mode !== 'Paper' && c.end > today())
    throw Error('Historical valuation dates cannot be in the future.');
  if (c.start > c.end)
    throw Error(
      'The simulation starts after the valuation date. Choose an earlier investment or a later valuation date.',
    );
}
export function generate(c: Config) {
  validateWindow(c);
  const events: Scheduled[] = [];
  const check = (d: string) => {
    if (!validDate(d)) throw Error('Enter a valid calendar date for the investment or deposit.');
    if (d < c.start) throw Error('Your investment starts before the selected simulation period.');
    if (d > c.end)
      throw Error('The investment or deposit falls after the valuation date ' + c.end + '.');
  };
  const plans = c.plans || [];
  if (!(c.capital > 0)) throw Error('Enter positive starting capital.');
  if (plans.some((p) => p.funding === 'Recurring deposits' && !c.deposit))
    throw Error('Configure recurring cash deposits below.');

  if (plans.some((p) => plans.some((q) => p.symbol === q.symbol && p.reinvest !== q.reinvest)))
    throw Error(
      'Choose one reinvestment policy per instrument. Duplicate plans share the same holding.',
    );
  for (const p of [...plans, ...(c.deposit ? [c.deposit] : [])]) {
    const deposit = !p.symbol;
    const add = (date: string, amount: number, kind: string, skip = false) => {
      check(date);
      const id = p.id + '-' + kind + '-' + date;
      const value = c.overrides?.[id] ?? cents(amount);
      if (!Number.isFinite(value) || value < 0) throw Error('Check scheduled amount.');
      events.push({
        date,
        id,
        symbol: p.symbol,
        amount: value,
        kind,
        skip: skip || value === 0,
        external: deposit || (kind !== 'Initial' && p.funding === 'External contribution'),
        policy: p.short,
      });
    };
    if (!deposit && ['Lump sum', 'Lump sum + SIP'].includes(p.kind)) {
      if (!(p.amount > 0)) throw Error('Enter an initial amount for each lump sum.');
      add(p.start, p.amount, 'Initial');
    }
    if (deposit || p.kind.includes('SIP')) {
      const end = p.end || c.end;
      check(p.first);
      if (!validDate(end) || end < p.first || (p.kind === 'Lump sum + SIP' && end < p.start))
        throw Error(
          'Last installment must be on or after the investment start and first installment.',
        );
      if (end > c.end)
        throw Error('Last installment falls after the valuation date ' + c.end + '.');
      if (
        !(p.recurring > 0) ||
        p.step < 0 ||
        p.fixed < 0 ||
        p.cap < 0 ||
        (p.effective && !validDate(p.effective))
      )
        throw Error('Check installment amounts and dates.');
      const n = frequencies[p.frequency];
      if (n === undefined) throw Error('Choose a supported frequency.');
      if (
        !Number.isInteger(p.interval) ||
        p.interval < 1 ||
        !Number.isInteger(p.monthDay) ||
        p.monthDay < 0 ||
        p.monthDay > 31
      )
        throw Error('Invalid day or interval.');
      const pauses = p.pauses ? p.pauses.split(',').map((x) => x.trim().split('/')) : [];
      if (pauses.some(([a, b]) => !validDate(a) || !validDate(b) || a > b))
        throw Error('Pause dates use YYYY-MM-DD/YYYY-MM-DD.');
      const skips = p.skip ? p.skip.split(',').map((x) => x.trim()) : [];
      if (skips.some((d) => !validDate(d))) throw Error('Check skipped dates.');
      const base = p.effective || shift(p.first, -12);
      for (let i = 0; ; i++) {
        let date =
          n > 0
            ? shift(p.first, -n * i)
            : iso(
                Date.parse(p.first) +
                  day *
                    (i * (n === 0 ? p.interval : -n) +
                      (n <= -7 && p.weekday >= 0
                        ? (7 + p.weekday - new Date(p.first).getUTCDay()) % 7
                        : 0)),
              );
        if (n > 0 && p.monthDay)
          date =
            date.slice(0, 8) +
            String(
              Math.min(
                p.monthDay,
                new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7), 0)).getUTCDate(),
              ),
            ).padStart(2, '0');
        if (date > end) break;
        if (date < p.first) continue;
        const years = Math.max(
          0,
          +date.slice(0, 4) - +base.slice(0, 4) + Number(date.slice(5) >= base.slice(5)),
        );
        const amount = D.min(
          p.cap || Infinity,
          new D(p.recurring).times(new D(p.step).div(100).plus(1).pow(years)).plus(p.fixed * years),
        );
        add(
          date,
          +amount,
          deposit ? 'Deposit' : 'SIP',
          skips.includes(date) || pauses.some(([a, b]) => date >= a && date <= b),
        );
      }
    }
    if (p.kind === 'Custom' && !p.extras.trim())
      throw Error('Enter dated amounts for the custom schedule.');
    if (p.extras.trim())
      for (const item of p.extras.split(',')) {
        const [date, value] = item.trim().split('/');
        if (!(+value > 0)) throw Error('Use YYYY-MM-DD/amount for extra purchases.');
        add(date, +value, 'Extra');
      }
  }
  if (
    events
      .filter((e) => e.kind === 'Initial' && !e.skip)
      .reduce((v, e) => v.plus(e.amount), new D(0))
      .gt(c.capital)
  )
    throw Error('Initial purchases exceed starting cash.');
  if (new Set(events.map((e) => e.id)).size !== events.length)
    throw Error('Duplicate dated amounts. Combine them first.');
  return events.sort(
    (a, b) => a.date.localeCompare(b.date) || Number(!a.symbol) * -1 + Number(!b.symbol),
  );
}
// Percentages are entered as percentage points. Fixed fees are in the reporting currency.
export function pricing(c: Config, t: Tx, date: string, buy: boolean) {
  const x = c.costs,
    custom = x?.mode === 'Custom',
    fund = t.asset === 'Fund',
    indian = t.asset === 'Indian',
    crypto = t.asset === 'Crypto',
    foreign = t.asset === 'Foreign';
  const zero = new D(0);
  if (!x)
    return {
      slip: 0,
      stamp: zero,
      fee: (gross: InstanceType<typeof D>) => gross.times(c.rate).div(100).plus(c.fee),
    };
  if (Object.values(x).some((v) => typeof v === 'number' && (!Number.isFinite(v) || v < 0)))
    throw Error('Costs must be nonnegative.');
  if (x.mode === 'No transaction costs' || (x.from && date < x.from))
    return { slip: 0, stamp: zero, fee: () => zero };
  const stamp = new D(buy && fund ? (custom ? x.stamp : date >= '2020-07-01' ? 0.005 : 0) : 0).div(
    100,
  );
  const slip = custom && !fund ? x.slip + (crypto ? x.spread : foreign ? x.fxSpread : 0) : 0;
  return {
    stamp,
    slip,
    fee: (gross: InstanceType<typeof D>) => {
      if (!custom) return zero;
      const brokerage = D.min(
        x.cap || Infinity,
        gross
          .times(buy ? x.buy : x.sell)
          .div(100)
          .plus(buy ? x.fixedBuy : x.fixedSell),
      );
      if (indian)
        return brokerage
          .plus(gross.times(new D(x.exchange).plus(x.sebi)).div(100))
          .times(new D(x.gst).div(100).plus(1))
          .plus(gross.times(buy ? x.stamp + (x.buyStt || 0) : x.stt).div(100))
          .plus(buy ? 0 : x.dp);
      if (crypto)
        return brokerage
          .plus(gross.times(x.useMaker ? x.maker : x.crypto).div(100))
          .plus(buy ? 0 : x.withdrawal);
      return brokerage.plus(gross.times(foreign ? x.fx : buy ? 0 : x.exit).div(100));
    },
  };
}
