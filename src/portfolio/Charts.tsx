import { useState } from 'react';
import { label } from './presentation';
import { MarketPlot } from './MarketPlot';
import { Select } from './ui';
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
  const [by, set] = useState('Asset');
  const groups = allocation(r, by);
  const color = (i: number) =>
    ['#71717a', '#059669', '#a1a1aa', '#525252', '#10b981', '#d4d4d8'][i % 6];
  let offset = 0;
  return (
    <div className="charts">
      <section>
        <h2>Portfolio value</h2>
        {hidden ? (
          <p>Values hidden</p>
        ) : (
          <MarketPlot
            dates={r.history.map((x) => x.date)}
            format={(v) => m(v)}
            lines={[
              { name: 'Portfolio value', values: r.history.map((x) => x.value ?? NaN) },
              ...(r.cash != null
                ? [
                    {
                      kind: 'capital' as const,
                      name: 'Net contributions',
                      values: r.history.map((x) => x.net),
                    },
                  ]
                : []),
            ]}
            baseline={r.history.map((x) => (r.cash == null ? x.invested : x.net))}
            metrics={(i, j) => {
              const gain = periodGain(r, r.history[i], r.history[j]);
              return (
                <p>
                  {gain != null ? 'Period gain after flows ' + m(gain) : 'Value history'}{' '}
                  {r.history.slice(i, j + 1).some((x) => x.value == null) &&
                    ' · Gaps indicate incomplete coverage'}
                </p>
              );
            }}
          />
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
                  {by === 'Holding' ? label(k.split(' · ')[0]) : k} ({v.ids.size}){' '}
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
