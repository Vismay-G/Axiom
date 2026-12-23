import { useState } from 'react';
import type { Report } from './report';
import { schedule, type Virtual } from './simulation';
import type { Markets } from './markets';
import {
  Instrument,
  label,
  money,
  percent,
  price,
  signal,
  units,
  when,
  describe,
} from './presentation';

export function Positions({ r }: { r: Report }) {
  const [sort, order] = useState(5),
    [asc, direction] = useState(false);
  const rows = r.open.map((h) => ({
    h,
    values: [
      label(h.t),
      +h.qty,
      h.avg,
      h.price,
      +h.cost,
      h.value,
      h.gain,
      h.roi,
      (h.value ?? NaN) / (r.value || NaN),
      h.asOf,
    ],
  }));
  rows.sort((a, b) => {
    const v = a.values[sort],
      w = b.values[sort];
    return (
      (asc ? 1 : -1) * (typeof v === 'string' ? v.localeCompare(String(w)) : Number(v) - Number(w))
    );
  });
  if (!rows.length) return <p>No open positions on this date.</p>;
  return (
    <div className="positionList">
      <header>
        <h2>Holdings</h2>
        <small>
          {rows.length} positions · {r.base}
        </small>
      </header>
      <div className="ledgerScroll">
        <table>
          <thead>
            <tr>
              {[
                'Instrument',
                'Units',
                'Average cost',
                'Latest NAV / price',
                'Invested value',
                'Current value',
                'Gain / loss',
                'Return',
                'Weight',
                'Price as of',
              ].map((title, i) => (
                <th
                  key={title}
                  aria-sort={sort === i ? (asc ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    onClick={() => {
                      order(i);
                      direction(sort === i ? !asc : i === 0);
                    }}
                  >
                    {title} {i === sort ? (asc ? '↑' : '↓') : '↕'}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ h }) => (
              <tr key={h.id}>
                <td>
                  <details>
                    <summary>
                      <Instrument value={h.t} />
                    </summary>
                    <small>{describe(h.t).details}</small>
                  </details>
                </td>
                <td>{units(+h.qty, h.t)}</td>
                <td>{price(h.avg, h.t, r.base)}</td>
                <td>{price(h.price, h.t, r.base)}</td>
                <td>{money(+h.cost, r.base)}</td>
                <td>{money(h.value, r.base)}</td>
                <td>{signal(h.gain, r.base)}</td>
                <td>{signal(h.roi)}</td>
                <td>{percent((h.value ?? NaN) / (r.value || NaN))}</td>
                <td>
                  {when(h.asOf)} {h.stale && <b className="caution">Stale</b>}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={4}>Total securities</td>
              <td>{money(r.cost, r.base)}</td>
              <td>{money(r.securities, r.base)}</td>
              <td>{signal(r.unreal, r.base)}</td>
              <td>{signal((r.unreal ?? NaN) / (r.cost || NaN))}</td>
              <td>{percent((r.securities ?? NaN) / (r.value || NaN))}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
export function Coverage({ data }: { data: Markets }) {
  return (
    <details className="disclosure">
      <summary>Data Sources &amp; Coverage</summary>
      <div className="ledgerScroll">
        <table>
          <thead>
            <tr>
              {['Instrument', 'Source', 'Data type', 'Coverage', 'Last updated'].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(data).map(([key, s]) => (
              <tr key={key}>
                <td>
                  <details>
                    <summary>
                      <Instrument compact value={key} />
                    </summary>
                    {key}
                  </details>
                </td>
                <td>{s.source || 'Market history'}</td>
                <td>
                  {key.startsWith('AMFI:') ? 'NAV' : key.endsWith('=X') ? 'FX rate' : 'Daily close'}
                </td>
                <td>
                  {when(s.points[0]?.[0])} – {when(s.points.at(-1)?.[0])}
                </td>
                <td>
                  {new Date(s.fetched).toLocaleString('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
export function Exceptions({ b }: { b: Virtual }) {
  if (!b.missed.length) return null;
  const plan = schedule(b.config),
    count = new Set(b.config.symbol.split(',').map((s) => s.trim().toUpperCase())).size;
  const rows = b.missed.map((s) => {
    const parts = s.split(' '),
      date = parts.at(-1)!,
      reinvest = parts.includes('reinvestment'),
      entry = plan.find((x) => x.date === date);
    return {
      key: parts[0],
      date,
      skip: !reinvest && entry?.skip,
      amount: !reinvest && entry ? entry.amount / count : null,
      reinvest,
    };
  });
  const skipped = rows.filter((x) => x.skip).length;
  return (
    <details className="disclosure">
      <summary>
        {skipped > 0 && skipped + ' SIP installments skipped'}
        {rows.length > skipped && (
          <span className="caution"> {rows.length - skipped} unexecuted investments</span>
        )}{' '}
        · View details
      </summary>
      <div className="ledgerScroll">
        <table>
          <thead>
            <tr>
              {['Instrument', 'Scheduled date', 'Amount', 'Reason', 'Status'].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((x, i) => (
              <tr key={i}>
                <td>
                  <Instrument value={x.key} compact />
                </td>
                <td>{when(x.date)}</td>
                <td>{money(x.amount, b.base)}</td>
                <td>
                  {x.skip
                    ? b.config.mode === 'Demo'
                      ? 'Planned demo skip'
                      : 'Skipped by schedule'
                    : x.reinvest
                      ? 'Reinvestment could not execute'
                      : 'No eligible price within seven days or before valuation'}
                </td>
                <td>{x.skip ? 'Skipped' : x.reinvest ? 'Failed' : 'Unavailable'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
