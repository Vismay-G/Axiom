import { Instrument, label, units, when, toneClass, metricClass } from './presentation';
import { useState, type ReactNode } from 'react';
import { assets, types, fy, type Book, type Tx } from './model';
import { Paged, Select } from './ui';
import { periodGain, type Holding, type Report } from './report';
import type { Format } from './Charts';
import type { Event } from './engine';
export type View = {
  r: Report;
  b: Book;
  m: Format;
  q: (v: unknown) => string;
  holding: (h: Holding) => void;
  inspect: (e: Event) => void;
};
const match = (s: string, v: string) => s.toLowerCase().includes(v.trim().toLowerCase());
const columns = [
  'Units',
  'Avg cost',
  'Latest',
  'Basis',
  'Value',
  'Day',
  'Unrealised',
  'Return',
  'Weight',
  'Realised',
  'Dividends',
  'XIRR',
  'Broker',
  'Currency',
  'Days',
];
function cells(h: Holding, r: Report) {
  const date = h.lots.find((l) => l.qty.gt(0))?.date;
  return [
    +h.qty,
    h.avg,
    h.price,
    h.unknown ? null : +h.cost,
    h.value,
    h.change,
    h.gain,
    h.roi,
    r.securities && h.value != null ? h.value / r.securities : null,
    h.real,
    h.div,
    h.irr.rate,
    [...new Set(h.lots.map((l) => l.account).concat(h.unknown ? [h.t.account] : []))].join(', '),
    h.t.currency,
    date ? (Date.parse(r.date) - Date.parse(date)) / 86400000 : null,
  ];
}
export function Holdings({
  r,
  m,
  q,
  holding,
  ids,
  clear,
}: View & { ids?: Set<string>; clear: () => void }) {
  const [query, search] = useState(''),
    [state, status] = useState('Active'),
    [asset, set] = useState(''),
    [sector, industry] = useState(''),
    [cols, show] = useState(columns.slice(0, 9)),
    [order, sort] = useState(4),
    [dir, direction] = useState(-1);
  const list = r.rows
    .filter(
      (h) =>
        (!ids || ids.has(h.id)) &&
        match(label(h.t) + ' ' + h.t.symbol + ' ' + h.t.name + ' ' + h.t.isin, query) &&
        (!asset || h.t.asset === asset) &&
        (!sector || h.t.sector === sector) &&
        (state === 'All' || h.active === (state === 'Active')),
    )
    .map((h) => ({ h, values: cells(h, r) }))
    .sort((a, b) => {
      const av = order < 0 ? label(a.h.t) : a.values[order],
        bv = order < 0 ? label(b.h.t) : b.values[order];
      if (av == null || bv == null) return Number(av == null) - Number(bv == null);
      return (
        dir *
        (typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv)))
      );
    });
  const visible = columns.map((_, i) => i).filter((i) => cols.includes(columns[i]));
  function heading(j: number) {
    return (
      <th key={j}>
        <button
          onClick={() => {
            sort(j);
            direction(order === j ? -dir : 1);
          }}
        >
          {columns[j] || 'Instrument'} {order === j ? (dir > 0 ? '↑' : '↓') : ''}
        </button>
      </th>
    );
  }
  return (
    <section>
      <footer>
        <input
          aria-label="Search holdings"
          placeholder="Find instrument"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <Select label="Status" list={['Active', 'Exited', 'All']} value={state} set={status} />
        <Select label="All assets" list={['', ...assets]} value={asset} set={set} />
        <Select
          label="All sectors"
          list={[...new Set(['', ...r.rows.map((h) => h.t.sector)])]}
          value={sector}
          set={industry}
        />
        {ids && <button onClick={clear}>Clear allocation filter ×</button>}
      </footer>
      <details>
        <summary>Columns · {r.base}</summary>
        <footer>
          {columns.map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={cols.includes(k)}
                onChange={() =>
                  show(cols.includes(k) ? cols.filter((x) => x !== k) : cols.concat(k))
                }
              />
              {k}
            </label>
          ))}
        </footer>
      </details>
      <Paged
        items={list}
        render={(items) => (
          <>
            <div className="scroll desktopTable">
              <table>
                <thead>
                  <tr>
                    {heading(-1)}
                    {visible.map(heading)}
                  </tr>
                </thead>
                <tbody>
                  {items.map(({ h, values }) => (
                    <tr key={h.id} onClick={() => holding(h)}>
                      <td>
                        <button>
                          <Instrument value={h.t} compact />
                        </button>
                        <small>
                          {h.t.exchange} · {h.stale ? 'Stale' : when(h.asOf)}
                        </small>
                      </td>
                      {visible.map((i) => (
                        <td
                          key={i}
                          className={
                            m(0) === '••••'
                              ? ''
                              : [5, 6, 7, 9, 11].includes(i)
                                ? toneClass(Number(values[i]))
                                : ''
                          }
                        >
                          {i === 0
                            ? q(units(+h.qty, h.t))
                            : i >= 12
                              ? (values[i] ?? '—')
                              : m(values[i] as number | null, [5, 7, 8, 11].includes(i))}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mobileRows">
              {items.map(({ h }) => (
                <button key={h.id} onClick={() => holding(h)}>
                  <span>
                    <Instrument value={h.t} compact />
                    <small>
                      {q(units(+h.qty, h.t))} · {h.t.exchange}
                    </small>
                  </span>
                  <b>
                    {m(h.value)}
                    <small>{m(h.roi, true)}</small>
                  </b>
                </button>
              ))}
            </div>
          </>
        )}
      />
    </section>
  );
}
export function Transactions({ r, b, m, inspect, initial = '' }: View & { initial?: string }) {
  const [query, search] = useState(''),
    [a, start] = useState(''),
    [z, end] = useState(''),
    [asset, set] = useState(''),
    [type, kind] = useState(''),
    [year, period] = useState(''),
    [batch, source] = useState(initial),
    [desc, sort] = useState(true);
  const list = r.events.filter(
    ({ t }) =>
      match(t.symbol + ' ' + t.ref + ' ' + t.name, query) &&
      (!a || t.date >= a) &&
      (!z || t.date <= z) &&
      (!asset || t.asset === asset) &&
      (!type || t.type === type) &&
      (!year || String(fy(t.date)) === year) &&
      (!batch || t.batch === batch),
  );
  if (desc) list.reverse();
  return (
    <section>
      <footer>
        <input
          aria-label="Search transactions"
          placeholder="Symbol or reference"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <Select label="All actions" list={['', ...types]} value={type} set={kind} />
        <Select label="All assets" list={['', ...assets]} value={asset} set={set} />
        <button onClick={() => sort(!desc)}>{desc ? 'Newest first' : 'Oldest first'}</button>
      </footer>
      <details>
        <summary>Dates, financial year & batch</summary>
        <footer>
          <label>
            From
            <input type="date" value={a} onChange={(e) => start(e.target.value)} />
          </label>
          <label>
            Through
            <input type="date" value={z} onChange={(e) => end(e.target.value)} />
          </label>
          <Select
            label="FY starting April"
            value={year}
            list={[...new Set(['', ...r.events.map((e) => String(fy(e.t.date)))])]}
            set={period}
          />
          <select aria-label="Import batch" value={batch} onChange={(e) => source(e.target.value)}>
            <option value="">All batches</option>
            {b.batches.map((x) => (
              <option key={x.id} value={x.id}>
                {x.source} · {x.date}
              </option>
            ))}
          </select>
        </footer>
      </details>
      <Paged
        items={list}
        render={(items) =>
          items.map((e) => (
            <button className="line" key={e.t.id} onClick={() => inspect(e)}>
              <span>
                {e.t.type} {e.t.symbol && label(e.t)}
                <small>
                  {when(e.t.date)} · {e.t.account} · {e.t.ref}
                </small>
              </span>
              <b>
                {m(+e.cash)}
                <small>Cash · {r.base}</small>
              </b>
            </button>
          ))
        }
      />
      {m(0) !== '••••' && (
        <details>
          <summary>Reversals</summary>
          <Paged
            items={b.rows.filter((t) => t.void)}
            render={(items) => items.map((t) => <Audit key={t.id} t={t} />)}
          />
        </details>
      )}
    </section>
  );
}
export function Audit({ t }: { t: Tx }) {
  return (
    <details>
      <summary>
        {when(t.date)} · {t.type} {t.symbol && label(t)} · Record & corrections
      </summary>
      {[t, ...(t.history || [])].map((x, i) => (
        <article key={i}>
          <h3>{i ? 'Earlier version ' + i : 'Current'}</h3>
          {Object.entries(x)
            .filter(([k, v]) => k !== 'history' && v)
            .map(([k, v]) => (
              <p key={k}>
                {k} · {String(v)}
              </p>
            ))}
        </article>
      ))}
    </details>
  );
}
export function Stats({ values }: { values: Record<string, ReactNode> }) {
  return (
    <div className="stats">
      {Object.entries(values).map(([k, v]) => (
        <div key={k}>
          {k}
          <b className={metricClass(k, v)}>{v}</b>
        </div>
      ))}
    </div>
  );
}
export function Detail({ h, m, q, r, inspect }: View & { h: Holding }) {
  return (
    <>
      <p>
        {h.t.name} · {h.t.exchange} · {h.t.isin} · {h.asOf || 'Price unavailable'}{' '}
        {h.stale ? '· stale' : ''}
      </p>
      {h.checked && (
        <p>
          Checked {new Date(h.checked).toLocaleString()} · delayed · prices in {r.base}
        </p>
      )}
      <Stats
        values={{
          Units: q(units(+h.qty, h.t)),
          'Avg cost': m(h.avg),
          Price: m(h.price),
          Value: m(h.value),
          Unrealised: m(h.gain),
          Realised: m(h.real),
          Dividends: m(h.div),
          XIRR: m(h.irr.rate, true),
          Weight: m(r.securities && h.value != null ? h.value / r.securities : null, true),
        }}
      />
      <p>{h.irr.reason}</p>
      <details>
        <summary>Purchase lots · including closed lots</summary>
        <Paged
          items={h.lots}
          render={(lots) =>
            lots.map((l, i) => (
              <article key={i}>
                <h3>
                  {l.date} · {l.account}
                </h3>
                <Stats
                  values={{
                    Original: q(l.original),
                    Remaining: q(l.qty),
                    Basis: m(+l.cost),
                    Value: m(h.price != null ? h.price * +l.qty : null),
                    Gain: m(h.price != null ? h.price * +l.qty - Number(l.cost) : null),
                    Days: l.qty.gt(0)
                      ? (Date.parse(r.date) - Date.parse(l.date)) / 86400000
                      : 'Closed',
                  }}
                />
              </article>
            ))
          }
        />
      </details>
      <h3>Activity</h3>
      <Paged
        items={h.events}
        render={(items) =>
          items.map((e) => (
            <button key={e.t.id} className="line" onClick={() => inspect(e)}>
              {when(e.t.date)} · {e.t.type}
              <b>{q(e.t.qty)}</b>
            </button>
          ))
        }
      />
    </>
  );
}
export function Performance({ r, m, holding }: View) {
  const groups = new Map<string, number[]>();
  for (const e of r.events) {
    for (const k of [
      e.t.date.slice(0, 7),
      'FY ' + fy(e.t.date),
      'Income · ' + (label(e.t) || 'Cash'),
    ]) {
      const a = groups.get(k) || [0, 0, 0, 0];
      if (e.t.type === 'DEPOSIT') a[0] += +e.gross * +e.fx;
      if (e.t.type === 'WITHDRAWAL') a[1] += +e.gross * +e.fx;
      if (['DIVIDEND', 'INTEREST'].includes(e.t.type)) a[2] += +e.cost;
      a[3] += +e.real;
      groups.set(k, a);
    }
  }
  return (
    <section>
      <h2>Performance · {r.base}</h2>
      <Stats
        values={{
          XIRR: m(r.irr.rate, true),
          'Absolute gain': m(r.gain),
          Realised: m(r.real),
          Unrealised: m(r.unreal),
          Income: m(r.income),
          Charges: m(r.charges),
        }}
      />
      <details>
        <summary>How your XIRR is calculated</summary>
        <p>
          {r.cash == null
            ? 'Holdings only. Purchases, sales, income, expenses and terminal securities value.'
            : 'External deposits and withdrawals plus terminal securities and cash.'}{' '}
          Actual days / 365. {r.irr.reason}
        </p>
        <Paged
          items={r.irr.flows}
          render={(a) =>
            a.map((f, i) => (
              <header key={i}>
                {f.date} · {f.label} · {f.included ? 'Included' : 'Excluded'}
                <b>{m(f.amount)}</b>
              </header>
            ))
          }
        />
        <b>{m(r.irr.rate, true)}</b>
      </details>
      <h3>Asset returns · annualised</h3>
      <Paged
        items={r.rows}
        render={(items) =>
          items.map((h) => (
            <button className="line" key={h.id} onClick={() => holding(h)}>
              <Instrument value={h.t} compact />
              <b>{m(h.irr.rate, true)}</b>
            </button>
          ))
        }
      />
      <h3>Annual gain after flows</h3>
      <p>Calendar years within available price history. Partial years show the covered dates.</p>
      {[...new Set(r.history.map((x) => x.date.slice(0, 4)))].map((y) => {
        const year = r.history.filter((x) => x.date.startsWith(y));
        const start = r.history[r.history.indexOf(year[0]) - 1] || year[0],
          end = year.at(-1)!;

        return (
          <header key={y}>
            {start.date} – {end.date}
            <b>{m(periodGain(r, start, end))}</b>
          </header>
        );
      })}
      <h3>Activity · FY begins in April</h3>
      <Paged
        items={[...groups].sort()}
        render={(items) => (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {['Period / asset', 'Deposits', 'Withdrawals', 'Net income', 'Realised'].map(
                    (k) => (
                      <th key={k}>{k}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {items.map(([k, v]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    {v.map((n, i) => (
                      <td key={i}>{m(n)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      />
    </section>
  );
}
