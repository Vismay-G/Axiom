import { useState } from 'react';
import { D, uid } from './model';
import { validDate } from './xirr';
import { shift } from './analytics';
import { replay } from './engine';
import { makePlan, costs, generate, cents, distribute, frequencies, type Plan } from './planning';
import { type Config, type Virtual } from './simulation';
import { label, money, percent, when } from './presentation';
type Props = { c: Config; set: (c: Config) => void };
const recurring = ['Lump sum', 'SIP', 'Lump sum + SIP', 'Custom'];
const choices = Object.keys(frequencies);
export function sync(c: Config, keys: string[]) {
  const plans = (c.plans || []).filter((p) => keys.includes(p.symbol));
  for (const k of keys)
    if (!plans.some((p) => p.symbol === k))
      plans.push(makePlan(k, c, !c.plans?.length && keys.length === 1 ? c.capital : 0));
  const equal = distribute(
    plans.filter((p) => p.kind.startsWith('Lump')),
    c.capital,
  );
  return {
    ...c,
    symbol: keys.join(','),
    plans:
      c.allocation === 'Equal allocation'
        ? plans.map((p) => equal.find((x) => x.id === p.id) || p)
        : plans,
  };
}
function fields<T extends object>(v: T, set: (x: T) => void) {
  return (key: keyof T, text: string, list?: string[] | string) => {
    const value = v[key],
      type =
        typeof value === 'number'
          ? 'number'
          : typeof value === 'boolean'
            ? 'checkbox'
            : typeof list === 'string'
              ? list
              : 'text';
    return (
      <label key={String(key)}>
        {text}
        {Array.isArray(list) ? (
          <select value={String(value)} onChange={(e) => set({ ...v, [key]: e.target.value })}>
            {list.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        ) : (
          <input
            type={type}
            step={type === 'number' ? 'any' : undefined}
            value={String(value)}
            checked={type === 'checkbox' ? !!value : undefined}
            onChange={(e) =>
              set({
                ...v,
                [key]:
                  type === 'checkbox'
                    ? e.target.checked
                    : type === 'number'
                      ? +e.target.value
                      : e.target.value,
              })
            }
          />
        )}
      </label>
    );
  };
}
export function CostEditor({ c, set }: Props) {
  const x = c.costs || {
    ...costs(),
    mode: c.fee || c.rate ? 'Custom' : 'No transaction costs',
    fixedBuy: c.fee,
    fixedSell: c.fee,
    buy: c.rate,
    sell: c.rate,
  };
  const f = fields(x, (v) => set({ ...c, costs: v, fee: 0, rate: 0 }));
  return (
    <details>
      <summary>Costs · {x.mode}</summary>
      {f('mode', 'Transaction costs', ['No transaction costs', 'Estimated', 'Custom'])}
      {x.mode === 'Estimated' && (
        <p>
          Indian mutual fund purchases only · 0.005% of gross from 1 July 2020. No other fees
          assumed. Published NAVs already include expenses.
        </p>
      )}
      {x.mode === 'Custom' && (
        <>
          <p>
            Applies from the selected date or across all history if blank. Fixed amounts in {c.base}
            . Enter your own rates. No income taxes. Exit charges apply only on sales.
          </p>
          <div className="simgrid">
            {f('from', 'Effective from', 'date')}
            {f('buy', 'Buy brokerage %')}
            {f('sell', 'Sell brokerage %')}
            {f('fixedBuy', 'Fixed purchase')}
            {f('fixedSell', 'Fixed sale')}
            {f('cap', 'Brokerage cap · 0 unlimited')}
            {f('stamp', 'India purchase stamp %')}
            {f('exit', 'Fund exit load %')}
            {f('buyStt', 'India purchase STT %')}
            {f('stt', 'India sale STT %')}
            {f('sebi', 'SEBI %')}
            {f('exchange', 'Exchange %')}
            {f('gst', 'GST on services %')}
            {f('dp', 'DP per sale')}
            {f('useMaker', 'Use maker fee')}
            {f('maker', 'Crypto maker %')}
            {f('crypto', 'Crypto taker %')}
            {f('spread', 'Crypto spread bps')}
            {f('withdrawal', 'Withdrawal per crypto sale')}
            {f('fx', 'Foreign conversion %')}
            {f('fxSpread', 'FX spread bps')}
            {f('slip', 'Extra slippage bps · non-funds')}
          </div>
        </>
      )}
    </details>
  );
}
export function Advanced({
  p,
  change,
  paper = false,
}: {
  paper?: boolean;
  p: Plan;
  change: (p: Plan) => void;
}) {
  const f = fields(p, change);
  return (
    <div className="simgrid">
      {p.kind.includes('SIP') && (
        <>
          {f('first', 'First eligible date', 'date')}
          {p.frequency === 'Interval' ? (
            f('interval', 'Every N days')
          ) : ['Weekly', 'Fortnightly'].includes(p.frequency) ? (
            <label>
              Weekday
              <select
                value={p.weekday}
                onChange={(e) => change({ ...p, weekday: +e.target.value })}
              >
                {[
                  'As scheduled',
                  'Sunday',
                  'Monday',
                  'Tuesday',
                  'Wednesday',
                  'Thursday',
                  'Friday',
                  'Saturday',
                ].map((d, i) => (
                  <option key={d} value={i - 1}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            p.frequency !== 'Daily' && f('monthDay', 'Day 1–31 · 0 as scheduled')
          )}
          {f('step', 'Annual increase %')}
          {f('fixed', 'Annual increase amount')}
          {f('effective', 'First increase', 'date')}
          {f('cap', 'Max · 0 unlimited')}
          {f('pauses', 'Pause ranges · date/date')}
          {f('skip', 'Skip dates · comma separated')}
        </>
      )}
      {p.symbol && (
        <>
          {f('funding', 'SIP & extra funding', [
            'Portfolio cash',
            'External contribution',
            ...(paper ? [] : ['Recurring deposits']),
          ])}
          {f('short', 'Shortfall', ['Skip', 'Invest available', 'Pending', 'Request deposit'])}
          {f('extras', 'Extra buys · date/amount')}
          {f('exits', 'Sell · date/percent[/withdraw]')}
          {f('reinvest', 'Reinvest dividends')}
        </>
      )}
    </div>
  );
}
export function EntryList({ v, edit }: { v: Virtual; edit?: (id: string, n: number) => void }) {
  const [limit, more] = useState(100);
  const rows = v.entries || [];
  return (
    <>
      <div className="ledgerScroll">
        <table>
          <thead>
            <tr>
              {[
                'Scheduled',
                'Execution',
                'Investment',
                'Type',
                'Amount',
                'Funding',
                'Charges',
                'Status',
                'Spent',
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((e) => (
              <tr key={e.id}>
                <td>{when(e.date)}</td>
                <td>{when(e.spent || e.status === 'Deposit' ? e.execution : undefined)}</td>
                <td>{e.symbol ? label(e.symbol) : 'Cash'}</td>
                <td>{e.kind}</td>
                <td>
                  {edit ? (
                    <input
                      aria-label={'Amount ' + e.date}
                      style={{ width: 115 }}
                      type="number"
                      min={0}
                      defaultValue={e.amount}
                      onBlur={(x) => {
                        if (+x.target.value !== e.amount) edit(e.id, +x.target.value);
                      }}
                    />
                  ) : e.kind.endsWith('%') ? (
                    e.amount + '%'
                  ) : (
                    money(e.amount, v.base)
                  )}
                </td>
                <td>{e.kind.endsWith('%') ? 'Holdings' : e.external ? 'External' : 'Cash'}</td>
                <td>{money(e.charges, v.base)}</td>
                <td>{e.status}</td>
                <td>{money(e.spent, v.base)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit && <button onClick={() => more(limit + 100)}>More transactions</button>}
    </>
  );
}
export function Planner({
  c,
  set,
  preview,
  run,
  busy,
}: Props & { preview?: Virtual; run: () => void; busy: boolean }) {
  const plans = c.plans || [],
    mode = c.allocation || 'Custom amount',
    m = (v: number) => money(v, c.base);
  const total = +plans.reduce(
    (v, p) => v.plus(c.overrides?.[p.id + '-Initial-' + p.start] ?? p.amount),
    new D(0),
  );
  const update = (rows: Plan[], allocation = 'Custom amount') => {
    const overrides = { ...c.overrides };
    for (const p of rows)
      if (plans.find((x) => x.id === p.id)?.amount !== p.amount)
        delete overrides[p.id + '-Initial-' + p.start];
    set({
      ...c,
      plans: rows,
      overrides,
      allocation,
      symbol: [...new Set(rows.map((p) => p.symbol))].join(','),
    });
  };
  let error = '',
    events: ReturnType<typeof generate> = [];
  try {
    events = generate(c);
  } catch (e) {
    error = (e as Error).message;
  }
  const external = events.filter((e) => e.external && !e.skip);
  const sum = (end: string, start = c.start) =>
    external.reduce((v, x) => (x.date >= start && x.date <= end ? v + x.amount : v), 0);
  const next = validDate(c.start) ? shift(c.start.slice(0, 8) + '01', -1) : '';
  const [templates, store] = useState<Config[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('axiom.virtual.templates') || '[]');
    } catch {
      return [];
    }
  });
  const save = () => {
    const name = prompt('Template name', c.name)?.trim();
    if (!name) return;
    const items = [...templates, { ...c, name }];
    localStorage.setItem('axiom.virtual.templates', JSON.stringify(items));
    store(items);
  };
  const entries = preview?.entries || [];
  const funding = preview?.rows
    .filter((x) => x.type === 'DEPOSIT')
    .reduce((n, t) => n + Number(t.price), 0);

  const initial = plans.filter((x) => x.kind === 'Lump sum' || x.kind === 'Lump sum + SIP');
  const split = (remaining: boolean) => {
    const rows = distribute(initial, c.capital, remaining);
    update(
      plans.map((p) => rows.find((x) => x.id === p.id) || p),
      remaining ? 'Custom amount' : 'Equal allocation',
    );
  };
  return (
    <div className="planner">
      <footer>
        <label>
          Allocation
          <select
            value={mode}
            onChange={(e) =>
              e.target.value === 'Equal allocation' ? split(false) : update(plans, e.target.value)
            }
          >
            {['Custom amount', 'Percentage allocation', 'Equal allocation'].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <button onClick={() => split(true)}>Distribute remaining cash</button>
        <button
          onClick={() =>
            set({
              ...c,
              allocation: 'Custom amount',
              overrides: {},
              plans: plans.map((p) => ({ ...p, amount: 0 })),
            })
          }
        >
          Reset allocation
        </button>
        <button onClick={save}>Save template</button>
        <select
          aria-label="Load template"
          value=""
          onChange={(e) => {
            if (e.target.value) set(templates[+e.target.value]);
          }}
        >
          <option value="">Load template</option>
          {templates.map((x, i) => (
            <option key={i} value={i}>
              {x.name}
            </option>
          ))}
        </select>
      </footer>
      <div className="funding">
        <strong>
          {m(total)} of {m(c.capital)} allocated · {percent(total / c.capital)}
        </strong>
        <span>Unallocated {m(cents(c.capital - total))}</span>
        <div
          style={{
            display: 'flex',
            height: 6,
            background: 'var(--border-hairline)',
            overflow: 'hidden',
          }}
        >
          {plans.map((p, i) => (
            <i
              key={p.id}
              title={label(p.symbol) + ' ' + m(p.amount)}
              style={{
                width: (100 * p.amount) / c.capital + '%',
                background: ['#525252', '#059669', '#a16207', '#737373'][i % 4],
              }}
            />
          ))}
        </div>
        <small>
          Purchasing power after initial budgets {m(cents(c.capital - total))} · Charges included ·{' '}
          {preview ? m(entries.reduce((a, e) => a + e.charges, 0)) : 'Preview for charges'} ·
          Scheduled new funds {m(sum(c.end))}
        </small>
      </div>
      {plans.map((p, i) => {
        const change = (x: Plan) =>
          update(
            plans.map((y) => (y === p ? x : y)),
            mode === 'Equal allocation' ? 'Custom amount' : mode,
          );
        const f = fields(p, (x) =>
          change({
            ...x,
            first: x.start !== p.start && p.first === p.start ? x.start : x.first,
            amount: ['Custom', 'SIP'].includes(x.kind) ? 0 : cents(x.amount),
          }),
        );
        const move = (delta: number) => {
          const rows = [...plans];
          rows.splice(i, 1);
          rows.splice(i + delta, 0, p);
          update(rows, mode);
        };
        return (
          <details className="planLine" key={p.id} open={innerWidth >= 800 || plans.length === 1}>
            <summary>
              {label(p.symbol)} · {p.kind} · {m(p.amount)}
            </summary>
            <div className="planInputs" data-mode={mode}>
              {['Lump sum', 'Lump sum + SIP'].includes(p.kind) && (
                <>
                  {f('amount', 'Initial amount')}
                  <label className="percentField">
                    Allocation %
                    <input
                      type="number"
                      step="any"
                      value={c.capital ? +((p.amount * 100) / c.capital).toFixed(6) : 0}
                      onChange={(e) =>
                        update(
                          plans.map((row) =>
                            row === p
                              ? { ...p, amount: cents((+e.target.value * c.capital) / 100) }
                              : row,
                          ),
                          'Percentage allocation',
                        )
                      }
                    />
                  </label>
                </>
              )}
              {f('kind', 'Investment type', recurring)}
              {p.kind.includes('SIP') && (
                <>
                  {f('recurring', 'Recurring amount')}
                  {f('frequency', 'Frequency', choices)}
                </>
              )}
              {p.kind !== 'Custom' && f(p.kind === 'SIP' ? 'first' : 'start', 'Start date', 'date')}
              {p.kind.includes('SIP') && f('end', 'Last installment', 'date')}
            </div>
            <details open={p.kind === 'Custom'}>
              <summary>Schedule, funding &amp; withdrawals</summary>
              <Advanced p={p} change={change} />
            </details>
            <footer>
              <button onClick={() => update([...plans, { ...p, id: uid() }])}>Duplicate</button>
              <button disabled={!i} onClick={() => move(-1)}>
                ↑ Move up
              </button>
              <button disabled={i === plans.length - 1} onClick={() => move(1)}>
                ↓ Move down
              </button>
              <button onClick={() => update(plans.filter((x) => x !== p))}>Remove</button>
            </footer>
          </details>
        );
      })}
      <p>
        Missing month days use month-end. Orders use the next observed close or NAV within seven
        days. Enter ISO dates and separate multiple entries with commas. Initial budgets always use
        starting cash. Recurring deposits join that cash before purchases.
      </p>
      <label>
        <input
          type="checkbox"
          checked={!!c.deposit}
          onChange={(e) =>
            set({
              ...c,
              deposit: e.target.checked ? { ...makePlan('', c), kind: 'SIP' } : undefined,
            })
          }
        />{' '}
        Recurring cash deposit
      </label>
      {c.deposit && (
        <>
          <div className="simgrid">
            {(['recurring', 'frequency', 'end'] as const).map((k) =>
              fields(c.deposit!, (v) => set({ ...c, deposit: v }))(
                k,
                k === 'recurring' ? 'Deposit amount' : k,
                k === 'frequency' ? choices : k === 'end' ? 'date' : undefined,
              ),
            )}
          </div>
          <Advanced p={c.deposit} change={(v) => set({ ...c, deposit: v })} />
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {events.length > 0 && (
        <p>
          {events.length} scheduled · New funds next month {m(sum(next.slice(0, 7) + '-31', next))}{' '}
          · First 12 months {m(sum(isoBefore(shift(c.start, -12))))} · Total including starting cash{' '}
          {m(c.capital + sum(c.end))}
        </p>
      )}
      <button disabled={busy || !!error || !plans.length} onClick={run}>
        Preview schedule
      </button>
      {preview && (
        <details open>
          <summary>
            {entries.length} scheduled · {entries.filter((x) => (x.spent ?? 0) > 0).length}{' '}
            purchases · Cash left {m(+replay(preview).cash)}
          </summary>
          <p>
            Actual funding {m(funding || 0)} · Skipped{' '}
            {entries.filter((e) => e.status === 'Skipped').length} · Enter sales as percentages. Set
            an amount to zero to exclude it. Refresh the preview after editing.
          </p>
          {entries.filter((e) => !e.spent && e.status !== 'Deposit').length > 0 && (
            <p className="caution">
              {entries.filter((e) => !e.spent && e.status !== 'Deposit').length} skipped, pending or
              unavailable. Review statuses below. Pending orders require manual recalculation.
            </p>
          )}
          <EntryList
            v={preview}
            edit={(id, n) => set({ ...c, overrides: { ...c.overrides, [id]: n } })}
          />
          {entries
            .filter((e) => e.status === 'Deposit required')
            .map((e) => (
              <button
                key={e.id}
                onClick={() => set({ ...c, capital: cents(c.capital + e.amount) })}
              >
                Add {m(e.amount)} to opening cash for {label(e.symbol)}
              </button>
            ))}
        </details>
      )}
    </div>
  );
}
function isoBefore(d: string) {
  return new Date(Date.parse(d) - 86400000).toISOString().slice(0, 10);
}
