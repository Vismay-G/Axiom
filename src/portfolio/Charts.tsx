import { useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { Dialog, Select } from './ui';
import { allocation, periodGain, type Report } from './report';
export type Format = (v: number | null | undefined, pct?: boolean) => string;
export function Charts({
  r,
  m,
  filter,
  hidden,
}: {
  r: Report;
  m: Format;
  filter: (ids: Set<string>, broker: string) => void;
  hidden: boolean;
}) {
  const [by, set] = useState('Asset'),
    [period, range] = useState('ALL'),
    [pos, move] = useState(-1),
    [big, expand] = useState(false);
  const options: Record<string, number> = {
    '1M': 30,
    '3M': 91,
    '6M': 182,
    YTD: (Date.parse(r.date) - Date.parse(r.date.slice(0, 4) + '-01-01')) / 86400000,
    '1Y': 365,
    '3Y': 1095,
    '5Y': 1825,
    ALL: Infinity,
  };
  const points = r.history.slice(-options[period] - 1);
  const i = points[pos] ? pos : points.length - 1,
    p = points[i];
  const gain = p ? periodGain(r, points[0], p) : null;
  const values = points.flatMap((x) => [
    ...(x.value == null ? [] : [x.value]),
    ...(r.cash == null ? [] : [x.net]),
  ]);
  const lo = Math.min(...values),
    hi = Math.max(...values);
  const x = (j: number) => (j * 800) / Math.max(points.length - 1, 1);
  const y = (v: number) => (hi === lo ? 115 : 220 - (210 * (v - lo)) / (hi - lo));
  function line(field: 'net' | 'value') {
    return points
      .map((a, j) =>
        a[field] == null
          ? ''
          : (points[j - 1]?.[field] == null ? 'M' : 'L') + x(j) + ',' + y(a[field]),
      )
      .join('');
  }
  const groups = allocation(r, by);
  const color = (i: number) =>
    ['#71717a', '#059669', '#a1a1aa', '#525252', '#10b981', '#d4d4d8'][i % 6];
  let offset = 0;
  const chart = (
    <>
      <header>
        <h2>Portfolio value</h2>
        {!big && (
          <button aria-label="Expand chart" onClick={() => expand(true)}>
            <Maximize2 size={16} />
          </button>
        )}
      </header>
      <footer>
        {Object.keys(options)
          .filter((k) => k === 'ALL' || options[k] < r.history.length)
          .map((k) => (
            <button
              key={k}
              className={period === k ? 'primary' : ''}
              onClick={() => {
                range(k);
                move(-1);
              }}
            >
              {k}
            </button>
          ))}
      </footer>
      {p && (
        <>
          <p>
            {p.date} · <b>{m(p.value)}</b> {r.cash != null && ' · Net deposits ' + m(p.net)}
          </p>
          {!hidden && values.length > 0 ? (
            <svg
              className="series"
              viewBox="0 0 800 230"
              preserveAspectRatio="none"
              onPointerMove={(e) => {
                const a = e.currentTarget.getBoundingClientRect();
                move(Math.round(((e.clientX - a.left) / a.width) * (points.length - 1)));
              }}
            >
              {[10, 80, 150, 220].map((v) => (
                <path key={v} d={'M0 ' + v + 'h800'} stroke="var(--grid-line)" />
              ))}
              {r.cash != null && (
                <path
                  d={line('net')}
                  stroke="var(--ink-muted)"
                  strokeDasharray="6 5"
                  fill="none"
                  strokeWidth="2"
                />
              )}
              <path
                d={line('value')}
                stroke="var(--pos-color)"
                strokeWidth="3"
                vectorEffect="non-scaling-stroke"
                fill="none"
              />
              <path d={'M' + x(i) + ' 0v230'} stroke="currentColor" />
              {p.value != null && (
                <circle cx={x(i)} cy={y(p.value)} r={5} fill="var(--pos-color)" />
              )}
            </svg>
          ) : (
            <p>{hidden ? 'Values hidden' : 'Awaiting price coverage'}</p>
          )}
          <input
            aria-label="Valuation date"
            type="range"
            min={0}
            max={points.length - 1}
            value={i}
            onChange={(e) => move(+e.target.value)}
          />
          <header>
            <small>{points[0].date}</small>
            <small>{r.date}</small>
          </header>
          <p>
            {points.some((x) => x.value == null) && 'Gaps indicate incomplete coverage. '}
            {gain != null
              ? 'Period gain after flows ' + m(gain)
              : 'Value history · up to five years'}
          </p>
        </>
      )}
    </>
  );
  return (
    <div className="charts">
      <section>
        {big ? (
          <Dialog title="History" close={() => expand(false)}>
            {chart}
          </Dialog>
        ) : (
          chart
        )}
      </section>
      <section>
        <header>
          <h2>Allocation</h2>
          <Select
            label="Allocation"
            value={by}
            list={['Asset', 'Sector', 'Holding', 'Broker', 'Currency']}
            set={set}
          />
        </header>
        {r.securities && !hidden ? (
          <>
            <svg className="ringchart" viewBox="0 0 120 120">
              {groups.map(([k, v], j) => {
                const share = (v.value / r.securities!) * 100,
                  start = offset;
                offset += share;
                return (
                  <circle
                    key={k}
                    cx="60"
                    cy="60"
                    r="47"
                    pathLength="100"
                    strokeWidth="15"
                    fill="none"
                    stroke={color(j)}
                    strokeDasharray={share + ' ' + (100 - share)}
                    strokeDashoffset={-start}
                    transform="rotate(-90 60 60)"
                    onClick={() => filter(v.ids, by === 'Broker' ? k : '')}
                  />
                );
              })}
              <text x="60" y="64" fill="currentColor" textAnchor="middle">
                {r.open.length}
              </text>
            </svg>
            <div className="legend">
              {groups.map(([k, v], j) => (
                <button key={k} onClick={() => filter(v.ids, by === 'Broker' ? k : '')}>
                  <i style={{ background: color(j) }} />
                  {k} ({v.ids.size}){' '}
                  <b>
                    {m(v.value)} · {m(v.value / r.securities!, true)}
                  </b>
                </button>
              ))}
            </div>
          </>
        ) : (
          <p>{hidden ? 'Values hidden' : 'Requires complete prices for open holdings.'}</p>
        )}
      </section>
    </div>
  );
}
