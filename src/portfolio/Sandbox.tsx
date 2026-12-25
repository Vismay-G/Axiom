import { Advanced, Planner, CostEditor, sync, EntryList } from './Planner';
import { earliestDate, syncWindow, generate, makePlan, distribute } from './planning';
import { aligned, weightsFor } from './alignment';
const benchmarkHistory = (c: Config) =>
  history(
    weightsFor(c.benchmark, c.customIndex).map((x) => x[0]),
    c.base,
  ).catch(() => ({}));
import { Positions, Coverage, Exceptions } from './Positions';
import { MarketPlot } from './MarketPlot';
import { episodes } from './analytics';
import {
  Instrument,
  label,
  money,
  signal,
  percent,
  when,
  units,
  price,
  useInstrumentNames,
  resolvePublicNames,
  readable,
} from './presentation';
import { useState, useMemo, useEffect, useRef, type ReactNode } from 'react';
import { now, today, uid, blank, type Tx } from './model';
import {
  append,
  create,
  extend,
  defaults,
  instrument,
  periods,
  snapshot,
  scenario,
  trade,
  pending,
  reserve,
  type Config,
  type Virtual,
} from './simulation';
import { books, persist, history, csvPrices, clearLocal } from './virtualStorage';
import { demo, demos, profile } from './demos';
import { applyFuture, ticket, settle } from './paper';
import { day, iso, shift, concentration, risk } from './analytics';
import { report, quote, type Report } from './report';
import type { Markets } from './markets';
import { catchUp, failures } from './catchup';
import { estimate, indexes, months } from './virtualRisk';
import Intelligence from './Intelligence';
import { MarketPicker } from './MarketPicker';
import './sandbox.css';
const fmt = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n)
    ? '—'
    : n
        .toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        .replace('-', '−');
const pct = (v: number | null) => percent(v);
const symbols = (c: Config) => [
  ...new Set(
    c.symbol
      .toUpperCase()
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  ),
];
const used = (b: Virtual) => [
  ...new Set([...b.rows.map((t) => t.symbol), ...pending(b).map((o) => o.symbol)].filter(Boolean)),
];
function field<T extends object>(v: T, set: (x: T) => void) {
  return (k: keyof T, label: string, options?: string[] | string) => {
    const a = v[k],
      type =
        typeof a === 'number'
          ? 'number'
          : typeof a === 'boolean'
            ? 'checkbox'
            : typeof options === 'string'
              ? options
              : 'text';
    const update = (val: unknown) => set({ ...v, [k]: val });
    return (
      <label key={String(k)}>
        {label}
        {Array.isArray(options) ? (
          <select value={String(a)} onChange={(e) => update(e.target.value)}>
            {options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ) : (
          <input
            type={type}
            step={type === 'number' ? 'any' : undefined}
            checked={type === 'checkbox' ? !!a : undefined}
            value={String(a)}
            onChange={(e) =>
              update(
                type === 'checkbox'
                  ? e.target.checked
                  : type === 'number'
                    ? +e.target.value
                    : e.target.value,
              )
            }
          />
        )}
      </label>
    );
  };
}
function table(headers: string, rows: ReactNode[][]) {
  return (
    <div className="overflow-auto">
      <table>
        <thead>
          <tr>
            {headers.split('|').map((s) => (
              <th key={s}>{s}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function stats(values: Record<string, ReactNode>) {
  return (
    <div className="simgrid">
      {Object.entries(values).map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <strong className="block font-mono">{v}</strong>
        </div>
      ))}
    </div>
  );
}
function Scenarios({
  amount,
  initial,
  model,
  base,
}: {
  base: string;
  amount: number;
  initial: number;
  model: number;
}) {
  const [s, set] = useState({
    capital: amount,
    entry: initial,
    years: 5,
    bear: 0,
    base: model,
    bull: 0,
    fee: 0,
    div: 0,
    hurdle: 8,
    target: 12,
  });
  const f = field(s, set),
    valid = s.entry > 0 && s.capital >= s.entry + s.fee && s.years > 0 && s.fee >= 0;
  const r = valid ? scenario(s.capital, s.entry, 0, s.fee, s.div) : null;
  return (
    <section>
      <h2>Analyze potential returns</h2>
      <p>
        {model > 0 ? 'Base target from the selected equity valuation. ' : ''}
        Hypothetical whole-unit targets. Enter your own assumptions. Dividends are cumulative per
        unit.
      </p>
      <div className="simgrid">
        {f('capital', 'Investment')}
        {f('entry', 'Entry price')}
        {f('years', 'Years')}
        {f('fee', 'Entry costs')}
        {f('div', 'Dividends')}
        {f('hurdle', 'Benchmark % p.a.')}
        {f('target', 'Required % p.a.')}
        {f('bear', 'Bear target')}
        {f('base', 'Base target')}
        {f('bull', 'Bull target')}
      </div>
      {r && (
        <>
          {stats({
            Units: r.qty,
            Cash: money(r.cash, base),
            'Break-even': money((s.capital - r.value) / r.qty, base),
            'Required price': money(
              (s.capital * (1 + s.target / 100) ** s.years - r.value) / r.qty,
              base,
            ),
            'Base margin of safety': s.base > 0 ? pct(1 - s.entry / s.base) : '—',
          })}
          {table(
            'Scenario|Target|Ending value|Gain|Return|Annualized|vs benchmark|Relative value',
            (['bear', 'base', 'bull'] as const)
              .filter((k) => s[k] > 0)
              .map((k) => {
                const a = scenario(s.capital, s.entry, s[k], s.fee, s.div);
                return [
                  k,
                  money(s[k], base),
                  money(a.value, base),
                  signal(a.gain, base),
                  signal(a.ret),
                  signal((1 + a.ret) ** (1 / s.years) - 1),
                  signal(a.value - s.capital * (1 + s.hurdle / 100) ** s.years, base),
                  <div
                    style={{
                      background:
                        a.gain > 0
                          ? 'var(--positive)'
                          : a.gain < 0
                            ? 'var(--negative)'
                            : 'var(--capital)',
                      height: 6,
                      width: (100 * s[k]) / Math.max(s.bear, s.base, s.bull) + '%',
                    }}
                  />,
                ];
              }),
          )}
        </>
      )}
    </section>
  );
}
function Timeline({ r, data, b }: { r: Report; data: Markets; b: Virtual }) {
  const benchmark = b.benchmark || 'None';
  const [view, mode] = useState('Value');
  const { history: period, points, available, eligible } = aligned(r, data, b);
  const last = points.at(-1);
  if (
    !last ||
    points.length < 2 ||
    points.some((x) => !Number.isFinite(x.wealth) || !Number.isFinite(x.value))
  )
    return <p>Performance requires continuous marks and positive opening capital.</p>;
  const draw = view === 'Drawdown',
    value = view === 'Value',
    ep = episodes(points);
  const net = period.map((x) => x.net);
  return (
    <div className="performanceBlock">
      <header>
        <h2>Performance</h2>
        <footer>
          {['Value', 'Returns', 'Drawdown'].map((v) => (
            <button key={v} className={v === view ? 'primary' : ''} onClick={() => mode(v)}>
              {v}
            </button>
          ))}
        </footer>
      </header>
      <small
        title={
          'Requested ' +
          b.config.start +
          ' – ' +
          b.asOf +
          ' · Portfolio and benchmark ' +
          points[0].date +
          ' – ' +
          last.date +
          ' · Latest portfolio valuation ' +
          r.date +
          ' · ' +
          (benchmark === 'Custom'
            ? 'Daily weighted price composite'
            : 'Price return, no dividends') +
          ' · Latest fetch ' +
          new Date(Math.max(0, ...Object.values(data).map((x) => x.fetched))).toLocaleString()
        }
      >
        {available
          ? 'Common closing dates · ' +
            when(points[0].date) +
            ' – ' +
            when(last.date) +
            ' · ' +
            (benchmark === 'Custom' ? 'Weighted price composite' : 'Price return')
          : benchmark === 'None'
            ? 'No benchmark selected'
            : 'No synchronized benchmark coverage'}
      </small>
      <MarketPlot
        key={view + benchmark}
        eligible={available ? eligible : undefined}
        dates={points.map((p) => p.date)}
        lines={[
          {
            name: value ? 'Portfolio value' : view,
            values: points.map((p) => (value ? p.value : draw ? p.draw : p.wealth - 1)),
          },
          ...(value ? [{ name: 'Net contributions', kind: 'capital' as const, values: net }] : []),
          {
            name: benchmark,
            kind: 'benchmark',
            values: points.map((p) =>
              value ? p.equivalent : draw ? p.benchmarkDraw : p.relative - 1,
            ),
          },
        ]}
        draw={draw}
        zero={!value}
        baseline={value ? net : undefined}
        format={(n) => (value ? money(n, r.base) : percent(n))}
        metrics={(i, j) => {
          const a = points[i],
            z = points[j],
            years = (Date.parse(z.date) - Date.parse(a.date)) / day / 365;
          const twr = z.wealth / a.wealth - 1,
            bench = z.relative / a.relative - 1;
          let peak = a.wealth,
            depth = 0;
          for (const x of points.slice(i, j + 1)) {
            peak = Math.max(peak, x.wealth);
            depth = Math.min(depth, x.wealth / peak - 1);
          }
          return (
            <div className="plotStats">
              {stats({
                'Portfolio TWR': signal(twr),
                'Benchmark TWR': signal(bench),
                'Excess return': Number.isFinite(bench) ? (
                  <span className={twr > bench ? 'positive' : twr < bench ? 'negative' : ''}>
                    {percent(twr - bench, true).replace('%', ' pp')}
                  </span>
                ) : (
                  '—'
                ),
                'Max drawdown': signal(depth),
                ...(years >= 1 ? { 'Annualized TWR': signal((1 + twr) ** (1 / years) - 1) } : {}),
              })}
            </div>
          );
        }}
        detail={(i) => {
          const d = points[i],
            e = ep.find((x) => x.peak <= d.date && (x.recovery === 'Open' || x.recovery >= d.date));
          return (
            <>
              {!draw && <div>Drawdown {signal(d.draw)}</div>}
              {draw && e && (
                <small>
                  Peak {when(e.peak)} · Trough {when(e.trough)} · Recovery{' '}
                  {e.recovery === 'Open' ? 'Open' : when(e.recovery)}
                </small>
              )}
              {r.events
                .filter((x) => x.t.date === d.date)
                .map(({ t }) => (
                  <small key={t.id}>
                    {t.type} {t.symbol && label(t)}
                  </small>
                ))}
            </>
          );
        }}
      />
    </div>
  );
}
function Compare({ items, data }: { items: Virtual[]; data: Markets }) {
  const [metric, set] = useState('Growth');
  const rows = items.map((b) => {
    const raw = report(b, '', data, b.asOf);
    const { points: a, history: period } = aligned(raw, data, b);
    const r = period.at(-1)?.date === raw.date ? raw : report(b, '', data, period.at(-1)?.date);
    const returns = a.slice(1).map((x) => x.ret);
    const z = risk(returns, [], 0);
    return {
      b,
      r,
      z,
      period,
      monthly: months(a),
      benchmark: a.at(-1)?.equivalent,
      draw: Math.min(...a.map((x) => x.draw)),
      values: a.map((x) =>
        metric === 'Growth' ? 100 * x.wealth : metric === 'Drawdown' ? 100 * x.draw : x.value,
      ),
    };
  });
  return (
    <section>
      <h2>Compare investments</h2>
      <p>
        Daily volatility and Sharpe use 365 days and zero risk-free rate. Check each coverage
        period.
      </p>
      {table(
        'Portfolio|Period|Invested|Ending|Gain|XIRR|Volatility|Sharpe|Drawdown|Benchmark value|Excess',
        rows.map(({ b, r, z, draw, benchmark, period }) => [
          label(b.name),
          when(period[0]?.date || b.config.start) + ' – ' + when(r.date),
          money(r.deposits, b.base),
          money(r.value, b.base),
          signal(r.gain, b.base),
          signal(r.irr.rate),
          pct(z.annual),
          fmt(z.sharpe),
          signal(draw),
          money(benchmark, b.base),
          signal((r.value ?? NaN) - (benchmark ?? NaN), b.base),
        ]),
      )}
      <details>
        <summary>Monthly returns and extremes · includes partial months</summary>
        {table(
          ['Month', ...rows.map((x) => label(x.b.name))].join('|'),
          [...new Set(rows.flatMap((x) => [...x.monthly.keys()]))]
            .sort()
            .map((k) => [k, ...rows.map((x) => signal(x.monthly.get(k) ?? null))]),
        )}
        {table(
          'Portfolio|Best month|Worst month',
          rows.map((x) => {
            const sorted = [...x.monthly]
              .filter((y) => Number.isFinite(y[1]))
              .sort((a, b) => a[1] - b[1]);
            return [
              label(x.b.name),
              ...[sorted.at(-1), sorted[0]].map((y) => (y ? y[0] + ' ' + pct(y[1]) : '—')),
            ];
          }),
        )}
      </details>
      <details>
        <summary>Risk and return · annual volatility vs XIRR</summary>
        <svg viewBox="0 0 500 180" className="w-full">
          <path d="M10 5V165H490" stroke="currentColor" fill="none" />
          {rows.map(({ b, z, r }) =>
            r.irr.rate != null && Number.isFinite(z.annual) ? (
              <g
                key={b.id}
                transform={
                  'translate(' +
                  (15 + (340 * z.annual) / Math.max(0.01, ...rows.map((x) => x.z.annual || 0))) +
                  ',' +
                  (85 -
                    (70 * r.irr.rate) /
                      Math.max(0.01, ...rows.map((x) => Math.abs(x.r.irr.rate || 0)))) +
                  ')'
                }
              >
                <circle r="4" fill="currentColor" />
                <text x="7" fontSize="10" fill="currentColor">
                  {label(b.name).slice(0, 20)}
                </text>
              </g>
            ) : null,
          )}
        </svg>
      </details>
      <footer>
        {['Growth', 'Drawdown', 'Value'].map((m) => (
          <button className={metric === m ? 'primary' : ''} key={m} onClick={() => set(m)}>
            {m}
          </button>
        ))}
      </footer>
      {rows.map(({ b, period, values }) => (
        <MarketPlot
          key={b.id + metric}
          dates={period.map((x) => x.date)}
          lines={[{ name: label(b.name), values }]}
          format={(v) =>
            metric === 'Value'
              ? money(v, b.base)
              : metric === 'Drawdown'
                ? percent(v / 100)
                : fmt(v)
          }
          draw={metric === 'Drawdown'}
          baseline={period.map((x) => (metric === 'Value' ? x.net : metric === 'Growth' ? 100 : 0))}
        />
      ))}
    </section>
  );
}
function impact(r: Report, symbol: string, data: Markets, index: string) {
  const e = estimate(r, data, index, symbol);
  const exposure = (classes: string[]) =>
    pct(
      r.open.reduce((a, h) => (classes.includes(h.t.asset) ? a + (h.value ?? NaN) : a), 0) /
        (r.value || NaN),
    );
  const w = r.open.map((x) => (x.value ?? NaN) / (r.value || NaN)),
    z = concentration([...w, (r.cash ?? NaN) / (r.value || NaN)]);
  return [
    money(r.cash, r.base),
    pct(w[r.open.findIndex((x) => x.t.symbol === symbol)] ?? 0),
    pct(
      w
        .sort((a, b) => b - a)
        .slice(0, 5)
        .reduce((a, b) => a + b, 0),
    ),
    fmt(z.hhi),
    fmt(z.effective),
    exposure(['Indian', 'Foreign']),
    exposure(['Indian']),
    pct(
      r.open.reduce((v, h) => v + (h.t.currency !== r.base ? (h.value ?? NaN) : 0), 0) /
        (r.value || NaN),
    ),
    pct(e?.annual ?? null),
    fmt(e?.beta),
    fmt(e?.assetCorrelation),
  ];
}
function FuturePlans({
  b,
  save,
  run,
  busy,
  refresh,
}: {
  b: Virtual;
  save: (v: Virtual) => Promise<void>;
  run: (fn: () => Promise<unknown>) => Promise<void>;
  busy: boolean;
  refresh: (d: Markets) => void;
}) {
  const tomorrow = iso(Date.parse(today()) + day);
  const [cfg, set] = useState<Config>(
    () =>
      b.future?.config || {
        ...b.config,
        start: tomorrow,
        end: shift(tomorrow, -12),
        symbol: '',
        plans: [],
        exits: '',
      },
  );
  const plans = cfg.plans || [];
  const due = iso(Date.now() - 2 * day);
  const cutoff = b.future && b.future.config.end < due ? b.future.config.end : due;
  return (
    <details>
      <summary>Future paper investments · {b.future?.config.plans?.length || 0} scheduled</summary>
      <p>
        Saving replaces unprocessed instructions from tomorrow. Apply due installments here through{' '}
        {when(cutoff)} before placing other trades. Completed ledger entries stay fixed. Review
        execution statuses after applying.
      </p>
      <MarketPicker
        selected={symbols(cfg)}
        onChange={(keys) =>
          set({
            ...cfg,
            symbol: keys.join(','),
            plans: keys.map(
              (k) =>
                plans.find((p) => p.symbol === k) || {
                  ...makePlan(k, { start: tomorrow }),
                  kind: 'SIP',
                },
            ),
          })
        }
      />
      {field(cfg, set)('end', 'Schedule through', 'date')}
      {plans.map((p) => {
        const change = (v: typeof p) => set({ ...cfg, plans: plans.map((x) => (x === p ? v : x)) });
        const f = field(p, change);
        return (
          <details key={p.id} open>
            <summary>{label(p.symbol)}</summary>
            <div className="simgrid">
              {f('recurring', 'Installment')}
              {f(
                'frequency',
                'Frequency',
                Object.keys(periods)
                  .filter((k) => k !== 'Once' && k !== 'Custom')
                  .concat('Interval'),
              )}
              {f('end', 'Last installment', 'date')}
            </div>
            <Advanced p={p} change={change} paper />
          </details>
        );
      })}
      <CostEditor c={cfg} set={set} />
      <footer>
        <button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              if (plans.length) {
                if (cfg.end < tomorrow) throw Error('Choose a future end date.');
                generate(cfg);
              }
              if (b.future && !confirm('Replace unprocessed paper instructions?')) return;
              await save({
                ...b,
                future: plans.length ? { config: cfg, through: today() } : undefined,
              });
            })
          }
        >
          {plans.length ? 'Save future schedule' : 'Clear schedule'}
        </button>
        {b.future && (
          <button
            disabled={busy || cutoff <= b.future.through}
            onClick={() =>
              void run(async () => {
                const data = await history(
                  [...used(b), ...symbols(b.future!.config)],
                  b.base,
                  true,
                );
                const v = applyFuture(b, data, cutoff);
                if (
                  !confirm(
                    'Apply saved schedule through ' +
                      cutoff +
                      ' including ' +
                      (v.rows.length - b.rows.length) +
                      ' new ledger entries?',
                  )
                )
                  return;
                await save(v);
                refresh(data);
              })
            }
          >
            Apply saved installments
          </button>
        )}
      </footer>
    </details>
  );
}
export default function Sandbox({
  entry,
  open,
  active,
  onReplayChange,
}: {
  entry: string;
  open: (t: Tx, m: string) => Promise<void>;
  active: boolean;
  onReplayChange?: (active: boolean) => void;
}) {
  useInstrumentNames();
  const [intent, asset, spot, target] = entry.split('|');
  const [c, updateConfig] = useState<Config>({
    ...defaults(),
    plans: asset && intent !== '0' ? [makePlan(asset, defaults(), defaults().capital)] : [],
    benchmark: 'None',
    symbol: asset || '',
    mode: intent === '0' ? 'Paper' : 'Historical',
    base: asset && !/^(AMFI:)|\.(NS|BO)$/.test(asset) ? 'USD' : 'INR',
  });
  const [preview, previewed] = useState<Virtual>(),
    [original, editing] = useState<Virtual>();
  function set(v: Config) {
    if (busy && page === 'What if I invested?') token.current++;
    previewed(undefined);
    say('');
    if (v.plans && v.capital !== c.capital && v.plans === c.plans) {
      const initial = v.plans.filter((p) => p.kind.startsWith('Lump'));
      const equal = distribute(initial, v.capital);
      if (v.allocation === 'Equal allocation')
        v = { ...v, plans: v.plans.map((p) => equal.find((i) => i.id === p.id) || p) };
      else if (c.capital > 0 && v.allocation === 'Percentage allocation')
        v = {
          ...v,
          plans: v.plans.map((p) => ({
            ...p,
            amount: Math.floor((p.amount * 100 * v.capital) / c.capital + 1e-8) / 100,
          })),
        };
    }
    if (v.symbol !== c.symbol && v.plans === c.plans && page !== 'Workspace')
      v = sync(v, symbols(v));
    updateConfig(page === 'Compare' ? v : syncWindow(v));
  }
  const [journalTarget, setTarget] = useState(0),
    [until, endPlan] = useState(''),
    [comparisonData, setComparisonData] = useState<Markets>({});
  const [list, update] = useState<Virtual[]>([]),
    [current, pick] = useState<Virtual>(),
    [data, prices] = useState<Markets>({}),
    [page, go] = useState(
      intent === '3' ? 'Scenarios' : intent === '2' ? 'Compare' : 'What if I invested?',
    ),
    [message, say] = useState(''),
    [busy, wait] = useState(false),
    [tab, show] = useState('Overview'),
    [date, jump] = useState(''),
    [playing, play] = useState(false),
    [speed, pace] = useState(1),
    [items, compare] = useState<Virtual[]>([]),
    [o, order] = useState(ticket()),
    [note, write] = useState(''),
    [filter, find] = useState(''),
    [cash, amount] = useState(0);
  const job = useRef<Worker | null>(null),
    token = useRef(0);
  const f = field(c, set),
    g = field(o, order),
    symbol = symbols(c)[0] || '';
  useEffect(() => {
    if (page === 'Demos')
      void resolvePublicNames(demos.flatMap((d) => d[3].split(','))).catch(() => undefined);
  }, [page]);
  const run = async (fn: () => Promise<unknown>) => {
    say('');
    wait(true);
    try {
      await fn();
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
    }
  };
  useEffect(() => {
    void catchUp()
      .then(books)
      .then(update)
      .catch(() => say('Local storage unavailable'));
    return () => {
      job.current?.terminate();
    };
  }, []);
  const select = (b: Virtual) => {
    pick(b);
    endPlan(b.until || '');
    setTarget(0);
    order(ticket());
    jump(b.config.mode === 'Replay' && !b.changes ? b.config.start : b.asOf!);
    show('Overview');
    play(false);
    go('Workspace');
    write('');
    updateConfig(b.config);
    previewed(undefined);
  };
  const save = async (b: Virtual, remove = false) => {
    await persist(b, remove);
    const all = await books();
    update(all);
    if (remove) {
      pick(undefined);
      go('Saved');
    } else {
      const v = all.find((x) => x.id === b.id)!;
      pick(v);
      jump(v.asOf!);
      sessionStorage.setItem('lastVirtual', b.id);
      say('Saved locally');
    }
  };
  const load = async (b: Virtual) => {
    editing(undefined);
    prices({});
    select(b.config.mode === 'Paper' ? { ...b, asOf: today() } : b);
    const d = await history([...used(b), ...symbols(b.config)], b.base);
    prices({
      ...d,
      ...(await benchmarkHistory(b.config)),
    });
  };
  const launch = async (config = c, action = 'simulate') => {
    if (config.mode === 'Demo' && action === 'simulate')
      throw Error('Choose Historical to customize a demo.');
    if (
      action === 'compare' ||
      action === 'cash' ||
      config.mode === 'Paper' ||
      config.mode === 'Demo'
    )
      config = { ...config, plans: undefined, deposit: undefined };
    if (config.benchmark === 'Custom' && !weightsFor('Custom', config.customIndex).length)
      throw Error('Enter valid benchmark weights totaling 100%.');
    if (config.mode === 'Paper' && action !== 'compare')
      config = { ...config, start: today(), end: today(), frequency: 'Once', exits: '' };
    if (config.plans) {
      config = syncWindow(config);
      generate(config);
    }
    const seed = create(config),
      ks = symbols(config),
      id = ++token.current;
    if (!ks.length && action !== 'cash')
      throw Error('Search for an investment and select a result first.');
    if (action === 'cash') {
      editing(undefined);
      prices({});
      select(seed);
      if (config.mode === 'Replay') prices(await history(ks, config.base));
      if (config.mode === 'Paper') {
        show('Trade');
        prices(await history(ks, config.base));
      }
      return;
    }
    if (action === 'compare' && ks.length > 5) throw Error('Choose up to five alternatives');
    const d = await history(ks, config.base);
    Object.assign(d, await benchmarkHistory(config));
    if (id !== token.current) return;
    if (action === 'compare') setComparisonData(d);
    else prices(d);
    if (config.mode === 'Demo' && action !== 'compare') {
      editing(undefined);
      const v = demo(config, d);
      select(v);
      if (action === 'save') await save(v);
      return;
    }
    const groups = action === 'compare' ? ks.map((k) => [k]) : [ks];
    const results = await new Promise<Virtual[]>((resolve, reject) => {
      const w = new Worker(new URL('./simulation.worker.ts', import.meta.url), {
        type: 'module',
      });
      job.current = w;
      w.onmessage = (e) => {
        w.terminate();
        job.current = null;
        if (e.data.error) reject(Error(e.data.error));
        else resolve(e.data.books);
      };
      w.onerror = () => {
        w.terminate();
        reject(Error('Simulation failed'));
      };
      w.postMessage({ config, data: d, groups });
    });
    if (id !== token.current) return;
    if (action === 'compare') {
      compare(
        results.map((b, i) => ({
          ...b,
          name: ks[i],
          config: { ...config, symbol: ks[i] },
        })),
      );
      return;
    }
    if (action === 'preview') {
      previewed(results[0]);
      return;
    }
    const missing = results[0].entries?.find(
      (e) =>
        e.status === 'Missing coverage' ||
        e.status === 'Missing completed same-day FX' ||
        e.status === 'Missing same-day FX',
    );
    if (missing) {
      if (missing.status.includes('FX'))
        throw Error(
          'No completed FX rate for ' +
            label(missing.symbol) +
            ' on ' +
            when(missing.execution) +
            '. Choose another date or supply local FX history.',
        );
      const first = d[missing.symbol]?.points[0]?.[0];
      if (first && missing.date < first)
        throw Error(
          'Historical prices for ' +
            label(missing.symbol) +
            ' are available from ' +
            when(first) +
            '. Choose a later investment date.',
        );
      throw Error(
        'No completed price for ' +
          label(missing.symbol) +
          ' within seven days of ' +
          when(missing.date) +
          ' and by the valuation date. Preview the schedule to edit or exclude this order.',
      );
    }
    select(results[0]);
  };
  const b = useMemo(() => current && snapshot(current, date), [current, date]);
  const visible = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(data).flatMap(([k, s]) => {
          const points = s.points.filter(([d]) => d <= date);
          return points.length
            ? [
                [
                  k,
                  {
                    ...s,
                    points,
                    splits: s.splits?.filter((x) => x.date <= date),
                    dividends: s.dividends?.filter((x) => x.date <= date),
                  },
                ],
              ]
            : [];
        }),
      ) as Markets,
    [data, date],
  );
  const r = useMemo(() => b && report(b, '', visible, date), [b, visible, date]);
  const sessions = useMemo(
    () =>
      data[symbol]?.points
        .map((x) => x[0])
        .filter((d) => current && d >= current.config.start && d <= current.asOf!) || [],
    [data, symbol, current],
  );
  const next = sessions.find((d) => d > date);
  useEffect(() => {
    if (!playing || !active || page !== 'Workspace') return;
    if (!next) {
      play(false);
      return;
    }
    const t = setTimeout(() => jump(next), 1000 / speed);
    return () => clearTimeout(t);
  }, [playing, speed, next, active, page]);
  const move = (d: string) => {
    if (current && d >= current.config.start && d <= current.asOf!) jump(d);
  };
  const isHistoricalReplayView = Boolean(
    active &&
      page === 'Workspace' &&
      current &&
      date &&
      date < current.asOf! &&
      current.config.mode !== 'Paper',
  );
  useEffect(() => {
    onReplayChange?.(isHistoricalReplayView);
    return () => onReplayChange?.(false);
  }, [isHistoricalReplayView, onReplayChange]);
  const paper = b?.config.mode === 'Paper';
  const q = quote(visible[symbol], date);
  async function advanceTo(end: string, mode: string) {
    if (!current || date !== current.asOf)
      throw Error('Go to the end or save a branch before extending');
    const d = await history([...used(current), ...symbols(current.config)], current.base, true);
    const v = extend(current, d, end);
    prices(d);
    await save({ ...v, ongoing: false, config: { ...v.config, mode } });
  }
  const lastId = sessionStorage.getItem('lastVirtual');
  const paperChoices = list
    .filter((x) => !x.archived && x.config.mode === 'Paper')
    .sort((a, b) => Number(b.id === lastId) - Number(a.id === lastId));
  const reserved = b ? pending(b).reduce((a, x) => a + x.reserve, 0) : 0;
  let proposal: Virtual | undefined,
    problem = '',
    cost = 0;
  if (b && r && q && tab === 'Trade')
    try {
      if (!paper && q[0] !== date) throw Error('Choose a session with a close');
      const tx = trade(
        paper ? { ...b, config: { ...b.config, start: q[0] } } : b,
        visible,
        symbol,
        q[0],
        o.side,
        o.qty,
        0,
        uid(),
        o.slip,
      );
      cost = +tx.brokerage;
      proposal = append(b, { ...tx, date });
    } catch (e) {
      problem = (e as Error).message;
    }
  const after = proposal && tab === 'Trade' && report(proposal, '', visible, date);
  async function change(v: Virtual) {
    if (!current) return;
    if (date < current.asOf!) {
      if (!confirm('Save this earlier decision as a separate branch?')) return;
      v = {
        ...v,
        ongoing: false,
        id: uid(),
        changes: 0,
        name: v.name + ' · ' + date,
        config: { ...v.config, end: date },
        orders: [],
        journal: v.journal.filter((x) => x.date <= date),
        original: undefined,
      };
    }
    await save(v);
  }
  const custom = page !== 'Compare' && c.mode !== 'Paper' && c.mode !== 'Demo';
  const earliest = earliestDate(c);
  const controls = (
    <>
      <div className="simgrid">
        {f('name', 'Portfolio name')}
        {f('mode', 'Mode', ['Historical', 'Paper', 'Replay'])}
        {f('base', 'Currency', ['INR', 'USD', 'EUR', 'GBP', 'CAD', 'JPY'])}
        {f('capital', 'Starting capital')}
        {(c.mode !== 'Paper' || page === 'Compare') && (
          <>
            {custom ? (
              <label>
                Simulation start · {c.fixedStart ? 'fixed' : 'automatic'}
                <input
                  type="date"
                  value={c.start}
                  onChange={(e) => set({ ...c, start: e.target.value, fixedStart: true })}
                />
              </label>
            ) : (
              f('start', 'Investment date', 'date')
            )}
            {f('end', 'Valuation date', 'date')}
          </>
        )}
        {f('benchmark', 'Benchmark', [
          'None',
          'NIFTY 50',
          'NIFTY 50 TRI',
          'NIFTY 500 TRI',
          'SENSEX',
          'S&P 500',
          'NASDAQ 100',
          'Bitcoin',
          'Custom',
        ])}
      </div>
      {custom && (
        <footer>
          <label>
            <input
              type="checkbox"
              checked={!!c.fixedStart}
              onChange={(e) => set({ ...c, fixedStart: e.target.checked })}
            />{' '}
            Fixed start date
          </label>
          {c.fixedStart && earliest && earliest < c.start ? (
            <button onClick={() => set({ ...c, start: earliest })}>
              Extend simulation start date to match this investment
            </button>
          ) : (
            <small>
              {c.fixedStart
                ? 'Investment and funding dates must be within this period.'
                : 'Start follows the earliest investment or deposit. Edit the start to fix it.'}
            </small>
          )}
        </footer>
      )}
      {c.benchmark === 'Custom' && (
        <label>
          Benchmark symbols and weights
          <input
            placeholder="^NSEI:60,^GSPC:40"
            value={c.customIndex || ''}
            onChange={(e) => set({ ...c, customIndex: e.target.value })}
          />
        </label>
      )}
      <small>
        {c.benchmark.endsWith('TRI')
          ? 'Verified TRI unavailable. No price index will be substituted.'
          : c.benchmark === 'Custom'
            ? 'Daily rebalanced price composite'
            : c.benchmark === 'None'
              ? 'No benchmark selected. Declared fund benchmarks are unavailable from this feed.'
              : 'User-selected price benchmark · excludes distributions'}
      </small>
      <MarketPicker
        key={page + c.mode}
        selected={symbols(c)}
        single={c.mode === 'Paper' && page !== 'Compare'}
        limit={page === 'Compare' ? 5 : undefined}
        onChange={(keys) => {
          say('');
          compare([]);
          set(sync(c, keys));
        }}
      />
      <footer>
        {(c.base === 'INR'
          ? [10000, 50000, 100000, 500000, 1000000, 2500000]
          : [100, 500, 1000, 5000, 10000, 25000]
        ).map((n) => (
          <button key={n} onClick={() => set({ ...c, capital: n, amount: n })}>
            {money(n, c.base)}
          </button>
        ))}
      </footer>
      <CostEditor c={c} set={set} />
      {f('fraction', 'Fractional NAV / crypto')}
      {c.mode === 'Paper' && page !== 'Compare' ? (
        <p>
          Start with cash today. Use Future paper investments in the account to schedule recurring
          purchases.
        </p>
      ) : custom ? (
        <Planner
          c={c}
          set={set}
          preview={preview}
          run={() => void run(() => launch(c, 'preview'))}
          busy={busy}
        />
      ) : (
        <>
          <div className="simgrid">
            {f('amount', 'Total per purchase')}
            {f('frequency', 'Schedule', Object.keys(periods))}

            {f('reinvest', 'Reinvest dividends')}
            {f('external', 'Add fresh funds each time')}
          </div>
          {c.frequency !== 'Once' && (
            <div className="simgrid">
              {f('step', 'Annual increase %')}
              {f('fixed', 'Annual fixed increase')}
              {f('cap', 'Maximum · 0 unlimited')}
              {f('skip', 'Skip dates · YYYY-MM-DD')}
              {c.frequency === 'Custom' && f('custom', 'Dates · comma separated')}
            </div>
          )}
          <details>
            <summary>Partial redemptions and full exits</summary>
            {f('exits', 'Apply to each asset · comma-separated YYYY-MM-DD/percent')}
            <p>
              Use 2025-06-02/50 for half, or 2025-06-02/100/withdraw to sell all units and withdraw
              net proceeds.
            </p>
          </details>
          <p>
            {page === 'Compare'
              ? 'Each investment uses the same budget.'
              : 'The budget is split equally across selected investments.'}{' '}
            Purchases use the next observed close or NAV within seven days. New funds supplement
            starting cash. Distributions use ex-date cash, subject to feed coverage.
          </p>
        </>
      )}
    </>
  );
  return (
    <div className="sandbox view">
      <footer>
        {[
          'What if I invested?',
          'Compare',
          'Scenarios',
          'Demos',
          'Saved',
          ...(current ? ['Workspace'] : []),
        ].map((x) => (
          <button
            key={x}
            className={page === x ? 'primary' : ''}
            onClick={() => {
              if (x === 'What if I invested?') updateConfig(syncWindow(c));
              go(x);
            }}
          >
            {x}
          </button>
        ))}
      </footer>
      {busy && (
        <p>
          Checking local records and market coverage…{' '}
          {job.current && (
            <button
              onClick={() => {
                token.current++;
                job.current?.terminate();
                job.current = null;
                wait(false);
              }}
            >
              Cancel
            </button>
          )}
        </p>
      )}
      {message && page !== 'Workspace' && <article role="status">{readable(message)}</article>}
      {['What if I invested?', 'Compare'].includes(page) && (
        <section>
          <h2>{page}</h2>
          {original && (
            <button
              onClick={() => {
                select(original);
                editing(undefined);
              }}
            >
              Cancel editing
            </button>
          )}
          {controls}
          {c.mode === 'Paper' && symbol && paperChoices.length > 0 && (
            <footer>
              Use existing account{' '}
              {paperChoices.map((x) => (
                <button
                  key={x.id}
                  onClick={() =>
                    void run(async () => {
                      await load({ ...x, asOf: today() });
                      set({ ...x.config, symbol });
                      show('Trade');
                      prices(await history([...used(x), symbol], x.base, true));
                    })
                  }
                >
                  {x.name}
                </button>
              ))}
            </footer>
          )}
          <footer>
            <button
              className="primary"
              disabled={busy || (!symbol && (page === 'Compare' || c.mode !== 'Paper'))}
              onClick={() =>
                void run(() =>
                  launch(
                    c,
                    page === 'Compare' ? 'compare' : c.mode === 'Paper' ? 'cash' : 'simulate',
                  ),
                )
              }
            >
              {page === 'Compare'
                ? 'Compare investments'
                : c.mode === 'Paper'
                  ? 'Create paper account'
                  : original
                    ? 'Recalculate'
                    : 'Run simulation'}
            </button>
            {c.mode !== 'Paper' && (
              <button onClick={() => void run(() => launch(c, 'cash'))}>Start with cash</button>
            )}
            <button
              onClick={() => {
                editing(undefined);
                set({ ...defaults(), plans: [], benchmark: 'None', symbol: '' });
                compare([]);
              }}
            >
              Reset simulation
            </button>
          </footer>
          <details>
            <summary>Local price CSV</summary>
            {f('symbol', 'Local CSV symbols · comma separated')}
            <p>
              Date,Symbol,Close,Currency,Adjustment Type · ISO dates, Raw only. Overrides provider
              history locally. No corporate actions included.
            </p>
            <input
              type="file"
              accept=".csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file)
                  void run(async () =>
                    say('Loaded ' + (await csvPrices(await file.text())).join(', ')),
                  );
              }}
            />
            <button
              onClick={() =>
                void run(async () => {
                  await clearLocal();
                  say('Provider restored for next run');
                })
              }
            >
              Clear CSV overrides
            </button>
          </details>
        </section>
      )}
      {page === 'Compare' && items.length > 0 && (
        <>
          <Compare items={items} data={comparisonData} />
          <footer>
            <button
              onClick={() =>
                void run(async () => {
                  for (const item of items) await persist(item);
                  update(await books());
                  say('Alternatives saved');
                })
              }
            >
              Save alternatives
            </button>
          </footer>
        </>
      )}
      {page === 'Scenarios' && (
        <Scenarios
          base={c.base}
          amount={c.amount}
          initial={q?.[1] || (!current && +spot) || 0}
          model={(!current && +target) || 0}
        />
      )}
      {page === 'Demos' && (
        <div className="pair">
          {demos.map(([name, capital, months, ks, description], i) => (
            <section key={name}>
              <h2>{name}</h2>
              <p>{description}</p>
              <strong>
                {money(capital, profile(i).base)} · {months} months · {ks.split(',').length}{' '}
                instruments
              </strong>
              <p>{ks.split(',').map(label).join(' · ')} · Coverage checked on preview</p>
              <footer>
                {['Preview portfolio', 'Load demo', 'Customize'].map((x, j) => (
                  <button
                    key={x}
                    disabled={busy}
                    onClick={() => {
                      if (j === 2) {
                        const cfg = profile(i);
                        set({
                          ...cfg,
                          mode: 'Historical',
                          plans: symbols(cfg).map((symbol) => ({
                            ...makePlan(
                              symbol,
                              cfg,
                              cfg.frequency === 'Once'
                                ? Math.floor((cfg.amount / symbols(cfg).length) * 100) / 100
                                : 0,
                            ),
                            kind: cfg.frequency === 'Once' ? 'Lump sum' : 'SIP',
                            frequency: cfg.frequency,
                            recurring: Math.floor((cfg.amount / symbols(cfg).length) * 100) / 100,
                            skip: cfg.skip,
                            step: cfg.step,
                            funding: cfg.external ? 'External contribution' : 'Portfolio cash',
                          })),
                          frequency: 'Once',
                          skip: '',
                          step: 0,
                        });
                        go('What if I invested?');
                      } else void run(() => launch(profile(i), j ? 'save' : 'preview'));
                    }}
                  >
                    {x}
                  </button>
                ))}
              </footer>
            </section>
          ))}
        </div>
      )}
      {page === 'Saved' && (
        <section>
          <h2>Saved virtual portfolios</h2>
          {!list.length && <p>Run a simulation or load a demo to get started.</p>}
          {list.map((x) => (
            <footer key={x.id}>
              {failures.get(x.id)}
              <strong>
                {label(x.name)} · {x.base} · {when(x.asOf)} {x.archived ? 'Archived' : ''}
              </strong>
              <button onClick={() => void run(() => load(x))}>Open</button>
              <button
                onClick={() => {
                  const name = prompt('New name', x.name)?.trim();
                  if (name) void run(() => save({ ...x, name, config: { ...x.config, name } }));
                }}
              >
                Rename
              </button>
              <button
                onClick={() =>
                  void run(() =>
                    save({
                      ...x,
                      id: uid(),
                      changes: 0,
                      name: x.name + ' copy',
                    }),
                  )
                }
              >
                Duplicate
              </button>
              <button onClick={() => void run(() => save({ ...x, archived: !x.archived }))}>
                {x.archived ? 'Restore' : 'Archive'}
              </button>
              <button
                onClick={() => {
                  if (confirm('Delete virtual portfolio ' + x.name + '?'))
                    void run(() => save(x, true));
                }}
              >
                Delete
              </button>
            </footer>
          ))}
          <button
            onClick={() =>
              void run(async () => {
                const a = list.filter((x) => !x.archived).slice(0, 5);
                if (!a.length || a.some((b) => b.base !== a[0].base))
                  throw Error('Select a common currency by archiving other portfolios');
                setComparisonData(
                  Object.assign(
                    await history(a.flatMap(used), a[0].base),
                    ...(await Promise.all(a.map((x) => benchmarkHistory(x.config)))),
                  ),
                );
                compare(a);
                go('Compare');
              })
            }
          >
            Compare first five active portfolios
          </button>
        </section>
      )}
      {page === 'Workspace' && b && r && current && (
        <>
          <section className="workspacePanel">
            <header className="virtualbar">
              <div>
                <small>
                  <b>{b.config.mode === 'Demo' ? 'DEMO' : 'VIRTUAL'}</b> {when(date)} · {b.base}
                </small>
                <h2>{label(b.name)}</h2>
              </div>
              <footer>
                <button className="primary" onClick={() => show('Trade')}>
                  Trade
                </button>
                {original && original.id !== current.id && !current.changes && !paper && (
                  <>
                    <button
                      onClick={() =>
                        void run(async () => {
                          if (
                            !confirm(
                              'Replace the saved simulation with the recalculated schedule? Manual transactions outside this schedule will not carry over.',
                            )
                          )
                            return;
                          await save({
                            ...current,
                            id: original.id,
                            changes: original.changes,
                            journal: original.journal,
                          });
                          editing(undefined);
                        })
                      }
                    >
                      Save Changes
                    </button>
                    <button
                      onClick={() => {
                        select(original);
                        editing(undefined);
                      }}
                    >
                      Cancel
                    </button>
                  </>
                )}
                {!current.changes && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await save(current);
                        editing(undefined);
                      })
                    }
                  >
                    {original ? 'Save as New Simulation' : 'Save as Portfolio'}
                  </button>
                )}
              </footer>
            </header>
            {message && message !== 'Saved locally' && (
              <article role="status">{readable(message)}</article>
            )}
            <details className="disclosure">
              <summary>Portfolio settings &amp; actions</summary>
              <footer>
                <button
                  onClick={() => {
                    if (current.changes && !paper) editing(current);
                    const cfg = {
                      ...current.config,
                      mode: paper
                        ? 'Paper'
                        : current.config.mode === 'Replay'
                          ? 'Replay'
                          : 'Historical',
                    };
                    const keys = symbols(cfg);
                    if (!cfg.plans && keys.length && !paper) {
                      const old = keys.map((k) => ({
                        ...makePlan(
                          k,
                          cfg,
                          cfg.frequency === 'Once' ? cfg.amount / keys.length : 0,
                        ),
                        kind: cfg.frequency === 'Once' ? 'Lump sum' : 'SIP',
                        frequency: cfg.frequency,
                        recurring: cfg.amount / keys.length,
                        reinvest: cfg.reinvest,
                        step: cfg.step,
                        fixed: cfg.fixed,
                        cap: cfg.cap,
                        skip: cfg.skip,
                        funding: cfg.external ? 'External contribution' : 'Portfolio cash',
                      }));
                      cfg.plans = old;
                    }
                    set(cfg);
                    go('What if I invested?');
                  }}
                >
                  {paper ? 'Create new paper account' : 'Edit simulation'}
                </button>
                <button
                  onClick={() => {
                    if (confirm('Reset trades, orders and notes?'))
                      void run(() =>
                        save({
                          ...create(current.config),
                          id: b.id,
                          changes: b.changes,
                          original: b.original,
                          rows: b.original || create(current.config).rows,
                        }),
                      );
                  }}
                >
                  Reset
                </button>
                {!paper && (
                  <button onClick={() => void run(() => advanceTo(today(), 'Paper'))}>
                    Continue in paper mode
                  </button>
                )}
              </footer>
            </details>
            {!paper && (
              <details open={b.config.mode === 'Replay'}>
                <summary>Time Travel · price-only replay</summary>
                <p>
                  Research, news and live estimates are excluded. Earlier edits create a new branch.
                </p>
                {isHistoricalReplayView ? (
                  <p role="status" className="caution">
                    Market intelligence is unavailable for this historical period.{' '}
                    <button onClick={() => move(current.asOf!)}>Return to current market</button>
                  </p>
                ) : null}
                <footer>
                  <input
                    type="date"
                    value={date}
                    min={b.config.start}
                    max={current.asOf}
                    onChange={(e) => move(e.target.value)}
                  />
                  <button onClick={() => move(b.config.start)}>Restart</button>
                  <button onClick={() => move(sessions.filter((x) => x < date).at(-1) || date)}>
                    Previous session
                  </button>
                  <button onClick={() => move(next || date)}>Next session</button>
                  {[1, 7].map((n) => (
                    <button key={n} onClick={() => move(iso(Date.parse(date) + day * n))}>
                      +{n}d
                    </button>
                  ))}
                  {[1, 3, 12].map((n) => (
                    <button key={n} onClick={() => move(shift(date, -n))}>
                      +{n}m
                    </button>
                  ))}
                  <button onClick={() => play(!playing)}>{playing ? 'Pause' : 'Play'}</button>
                  <select value={speed} onChange={(e) => pace(+e.target.value)}>
                    {[1, 2, 5, 10].map((v) => (
                      <option value={v} key={v}>
                        {v}×
                      </option>
                    ))}
                  </select>
                  <button onClick={() => move(current.asOf!)}>End of simulation</button>
                  {date === current.asOf && date < today() && (
                    <button onClick={() => void run(() => advanceTo(today(), 'Replay'))}>
                      Extend to present
                    </button>
                  )}
                </footer>
              </details>
            )}
            {!paper &&
              b.config.mode !== 'Demo' &&
              (b.config.frequency !== 'Once' ||
                b.config.plans?.some((p) => p.kind.includes('SIP')) ||
                b.config.deposit) &&
              date === current.asOf && (
                <details>
                  <summary>
                    Recurring plan ·{' '}
                    {b.ongoing ? (b.paused ? 'Paused' : 'Active') : 'Historical only'}
                  </summary>
                  <p>
                    Catch up on app launch through completed days only. Nothing runs while closed.
                    Pausing skips intervening dates. Changes apply to future installments.
                  </p>
                  <div className="simgrid">
                    {!b.config.plans && f('amount', 'Future budget')}
                    <label>
                      Stop after · blank ongoing
                      <input
                        type="date"
                        min={date}
                        value={until}
                        onChange={(e) => endPlan(e.target.value)}
                      />
                    </label>
                    {!b.config.plans && f('skip', 'Skip dates')}
                    {!b.config.plans && f('step', 'Annual increase %')}
                    {!b.config.plans && f('cap', 'Maximum')}
                  </div>
                  <button
                    onClick={() =>
                      void run(() =>
                        save({
                          ...b,
                          ongoing: true,
                          paused: false,
                          until,
                          processed: b.paused ? today() : b.asOf,
                          config: {
                            ...b.config,
                            amount: c.amount,
                            skip: c.skip,
                            step: c.step,
                            cap: c.cap,
                          },
                        }),
                      )
                    }
                  >
                    Save and resume
                  </button>
                  <button onClick={() => void run(() => save({ ...b, paused: true }))}>
                    Pause
                  </button>
                </details>
              )}
            {paper && date === current.asOf && (
              <FuturePlans
                key={b.id + '-' + b.changes}
                b={b}
                save={save}
                run={run}
                busy={busy}
                refresh={(d) => prices({ ...data, ...d })}
              />
            )}
            <div className="portfolioSummary">
              {stats({
                'Portfolio value': money(r.value, b.base),
                'Net contributions': money(r.deposits - r.withdrawals, b.base),
                'Total gain / loss': signal(r.gain, b.base),
                'Total return': signal(r.gain != null ? r.gain / r.deposits : null),
                XIRR: signal(r.irr.rate),
              })}
            </div>
            <details className="disclosure">
              <summary>Cash &amp; position details</summary>
              {stats({
                'Available cash': money((r.cash || 0) - reserved, b.base),
                'Reserved cash': money(reserved, b.base),
                'Open position cost': money(r.cost, b.base),
                'Realized P&L': signal(r.real, b.base),
                'Unrealized P&L': signal(r.unreal, b.base),
                Dividends: money(r.income, b.base),
                Charges: money(r.charges, b.base),
                'Completed purchases': b.rows.filter((t) => t.type === 'BUY').length,
                'Starting cash': money(b.config.capital, b.base),
              })}
            </details>
            {date === current.asOf && b.entries ? (
              <details>
                <summary>Execution schedule · {b.missed.length} skipped or unresolved</summary>
                <EntryList v={b} />
              </details>
            ) : (
              date === current.asOf && <Exceptions b={b} />
            )}
            {date === current.asOf && (
              <details>
                <summary>
                  Cost impact ·{' '}
                  {b.config.costs?.mode ||
                    (b.config.fee || b.config.rate ? 'Legacy fees' : 'No transaction costs')}
                </summary>
                {stats({
                  'Gross contributions': money(r.deposits, b.base),
                  'Net purchases': money(
                    r.events
                      .filter((e) => e.t.type === 'BUY')
                      .reduce((a, e) => a + Number(e.gross.times(e.fx)), 0),
                    b.base,
                  ),
                  Charges: money(r.charges, b.base),
                  'Market value': money(r.value, b.base),
                  'Net return': signal((r.gain ?? NaN) / r.deposits),
                })}
                {b.gross && b.gross.count === b.rows.length && r.value != null && r.gain != null ? (
                  stats({
                    'Fee-free value': money(b.gross.value, b.base),
                    'Gross return': signal(b.gross.gain / b.gross.deposits),
                    'Fee impact': money(b.gross.gain - r.gain, b.base),
                    'Return impact': percent(
                      b.gross.gain / b.gross.deposits - r.gain / r.deposits,
                    ).replace('%', ' pp'),
                  })
                ) : (
                  <small>
                    Fee-free comparison requires recalculation with charges and equivalent
                    executions.
                  </small>
                )}
              </details>
            )}
            {r.issues.map((issue, i) => (
              <p key={i} className="caution">
                {issue.msg}
              </p>
            ))}
            <footer>
              {[
                'Overview',
                'Transactions',
                'Performance',
                'Risk',
                'Allocation',
                'Attribution',
                'Trade',
                'Journal',
              ].map((t) => (
                <button key={t} className={tab === t ? 'primary' : ''} onClick={() => show(t)}>
                  {t}
                </button>
              ))}
            </footer>
            {tab === 'Overview' && (
              <>
                <Timeline r={r} data={visible} b={b} />
                <Positions r={r} />
                <Coverage data={visible} />
                <details className="disclosure">
                  <summary>ⓘ Pricing assumptions</summary>
                  <p>
                    Indicative values include splits and ex-date dividends where available. Other
                    actions, delistings and distribution timing may be incomplete. CSV supplies
                    prices only.
                  </p>
                </details>
              </>
            )}
            {tab === 'Transactions' &&
              table(
                'Execution date|Type|Instrument|Units|Price / amount|FX|Charges|Details',
                [...b.rows].reverse().map((t) => [
                  when(t.date),
                  <b
                    className={t.type === 'BUY' ? 'positive' : t.type === 'SELL' ? 'negative' : ''}
                  >
                    {t.type}
                  </b>,
                  t.symbol ? <Instrument value={t} /> : 'Cash',
                  t.qty ? units(+t.qty, t) : '—',
                  t.price ? price(+t.price, t) : '—',
                  t.fx ? fmt(+t.fx) : '—',
                  money(+t.brokerage, t.currency),
                  t.notes ? (
                    <details>
                      <summary>Details</summary>
                      {t.notes}
                    </details>
                  ) : null,
                ]),
              )}
            {tab === 'Trade' && (
              <>
                <MarketPicker
                  single
                  selected={symbol ? [symbol] : []}
                  onChange={(keys) => {
                    const key = keys[0] || '';
                    set({ ...c, symbol: key });
                    if (key)
                      void run(async () => {
                        const d = await history([key], b.base);
                        prices((prev) => ({ ...prev, ...d }));
                      });
                  }}
                />
                {used(b).length > 0 && (
                  <footer>
                    In this portfolio{' '}
                    {used(b).map((key) => (
                      <button key={key} onClick={() => set({ ...c, symbol: key })}>
                        {label(key)}
                      </button>
                    ))}
                  </footer>
                )}
                <div className="simgrid">
                  {g('side', 'Side', ['Buy', 'Sell'])}
                  {g('qty', 'Units')}
                  {g('slip', 'Slippage · bps')}
                  {paper && (
                    <>
                      {g('type', 'Order', ['Market', 'Limit', 'Stop-loss', 'Stop-limit'])}
                      {g('limit', 'Limit')}
                      {g('stop', 'Stop')}
                      {g('expiry', 'Expiry', 'date')}
                    </>
                  )}
                </div>
                <footer>
                  <button
                    disabled={!symbol || busy}
                    onClick={() =>
                      void run(async () => {
                        const d = await history([...used(b), symbol], b.base, true);
                        prices({
                          ...d,
                          ...(await history([indexes[b.config.benchmark]], b.base).catch(
                            () => ({}),
                          )),
                        });
                      })
                    }
                  >
                    Refresh reference
                  </button>
                  {symbol &&
                    date === today() &&
                    ['Terminal', 'Add to Watchlist'].map((m) => (
                      <button
                        key={m}
                        onClick={() =>
                          void run(() =>
                            open(instrument(symbol, data[symbol]?.currency || b.base), m),
                          )
                        }
                      >
                        {m}
                      </button>
                    ))}
                </footer>
                <p>
                  {label(symbol)} ·{' '}
                  {q
                    ? price(q[1], instrument(symbol, visible[symbol].currency)) + ' · ' + when(q[0])
                    : 'No eligible close'}{' '}
                  · Delayed daily observations. Market status unavailable. Estimated fees{' '}
                  {money(cost, visible[symbol]?.currency || b.base)}. Order value{' '}
                  {money(q ? q[1] * o.qty : undefined, visible[symbol]?.currency || b.base)}.{' '}
                  {visible[symbol] && instrument(symbol, visible[symbol].currency).exchange}.{' '}
                  {problem}
                </p>
                {paper && (
                  <p>
                    Check orders manually. Only completed provider sessions starting after placement
                    qualify, with a time-zone buffer. Stops activate for a subsequent close. No
                    intraday fills. Missing quotes remain pending.
                  </p>
                )}
                {after &&
                  table(
                    'Impact|Cash|Weight|Top five|HHI incl. cash|Effective incl. cash|Listed securities|India listings|Foreign currency|Volatility|Beta|Asset correlation',
                    [
                      ['Before', ...impact(r, symbol, visible, indexes[b.config.benchmark])],
                      ['After', ...impact(after, symbol, visible, indexes[b.config.benchmark])],
                    ],
                  )}
                <p>
                  Hypothetical close estimate. Fixed weights, trailing year of price returns on
                  benchmark sessions, 252-day annualization. Requires 30 returns and 95% coverage.
                  Sector and domicile unavailable without dated profiles.
                </p>
                <footer>
                  <button
                    className="primary"
                    disabled={!proposal || busy}
                    onClick={() =>
                      void run(async () => {
                        if (!proposal || !after || !q) return;
                        if (!paper) return change(proposal);
                        if (
                          visible[symbol].currency !== b.base &&
                          !quote(visible[visible[symbol].currency + b.base + '=X'], date)
                        )
                          throw Error('No FX coverage');
                        if (
                          visible[symbol].source === 'Local CSV' ||
                          Date.parse(date) - Date.parse(q[0]) > 7 * day
                        )
                          throw Error('Refresh a recent provider quote before placement');
                        if (
                          (o.type.startsWith('Stop') && o.stop <= 0) ||
                          (o.type.toLowerCase().includes('limit') && o.limit <= 0) ||
                          (o.expiry && o.expiry <= today()) ||
                          o.slip < 0 ||
                          o.slip >= 10000
                        )
                          throw Error('Check order terms');
                        if (o.qty <= 0) throw Error('Enter positive quantity');
                        const reserveAmount =
                          o.side === 'Buy'
                            ? Math.max(0, r.cash! - after.cash!) *
                              Math.max(
                                1,
                                o.type.toLowerCase().includes('limit') ? o.limit / q[1] : 1,
                              )
                            : 0;
                        await change(
                          reserve(b, {
                            ...o,
                            symbol,
                            id: uid(),
                            placed: now(),
                            reserve: reserveAmount,
                          }),
                        );
                      })
                    }
                  >
                    {paper ? 'Place virtual order' : 'Execute at close'}
                  </button>
                  {paper && (
                    <button
                      onClick={() =>
                        void run(async () => {
                          const d = await history(used(b), b.base, true);
                          prices(d);
                          await save(settle(b, d));
                        })
                      }
                    >
                      Check orders
                    </button>
                  )}
                </footer>
                <footer>
                  <label>
                    Cash amount
                    <input type="number" value={cash} onChange={(e) => amount(+e.target.value)} />
                  </label>
                  {(['DEPOSIT', 'WITHDRAWAL'] as const).map((type) => (
                    <button
                      key={type}
                      disabled={cash <= 0 || (type === 'WITHDRAWAL' && cash > r.cash! - reserved)}
                      onClick={() =>
                        void run(() =>
                          change(
                            append(b, {
                              ...blank('Main', b.base),
                              date,
                              type,
                              price: String(cash),
                            }),
                          ),
                        )
                      }
                    >
                      {type}
                    </button>
                  ))}
                </footer>
                {paper && (
                  <>
                    <input
                      placeholder="Date, asset or status"
                      value={filter}
                      onChange={(e) => find(e.target.value)}
                    />
                    {table(
                      'Placed|Asset|Side|Type|Units|Limit / stop|Execution + fee|Status|Action',
                      b.orders
                        .filter((x) =>
                          (x.placed + x.symbol + x.status)
                            .toLowerCase()
                            .includes(filter.toLowerCase()),
                        )
                        .map((x) => [
                          when(x.placed) + ' · ' + new Date(x.placed).toLocaleTimeString(),
                          <Instrument value={x.symbol} />,
                          <b className={x.side === 'Buy' ? 'positive' : 'negative'}>{x.side}</b>,
                          x.type,
                          units(x.qty, instrument(x.symbol, data[x.symbol]?.currency || b.base)),
                          [x.limit, x.stop]
                            .map((n) => (n ? money(n, data[x.symbol]?.currency || b.base) : '—'))
                            .join(' / '),
                          x.fill?.replace(
                            /^(\d{4}-\d\d-\d\d) · ([\d.]+) \+ ([\d.]+)$/,
                            (_, d, p, f) =>
                              when(d) +
                              ' · ' +
                              price(+p, instrument(x.symbol, data[x.symbol]?.currency || b.base)) +
                              ' + ' +
                              money(+f, data[x.symbol]?.currency || b.base),
                          ),
                          x.status,
                          x.status === 'Pending' && (
                            <button
                              onClick={() =>
                                void run(() =>
                                  save({
                                    ...b,
                                    orders: b.orders.map((y) =>
                                      y.id === x.id ? { ...y, status: 'Cancelled' } : y,
                                    ),
                                  }),
                                )
                              }
                            >
                              Cancel
                            </button>
                          ),
                        ]),
                    )}
                  </>
                )}
              </>
            )}
            {tab === 'Journal' && (
              <>
                <label>
                  {label(symbol)} · target in quote currency
                  <input
                    type="number"
                    value={journalTarget}
                    onChange={(e) => setTarget(+e.target.value)}
                  />
                </label>
                <textarea
                  className="w-full border p-3"
                  rows={4}
                  value={note}
                  placeholder="Thesis, purchase reason, horizon, target, downside, metrics, model link or exit reason"
                  onChange={(e) => write(e.target.value)}
                />
                <button
                  disabled={!note.trim()}
                  onClick={() =>
                    void run(async () => {
                      await change({
                        ...b,
                        journal: [
                          ...b.journal,
                          {
                            id: uid(),
                            date,
                            created: now(),
                            modified: now(),
                            symbol,
                            target: journalTarget,
                            entry: q?.[1],
                            text: note,
                            snapshot: JSON.stringify({
                              symbol,
                              price: q?.[1],
                              value: r.value,
                              settings: {
                                ...b.config,
                                exits: date === current.asOf ? b.config.exits : '',
                                custom: '',
                                skip: '',
                              },
                            }),
                          },
                        ],
                      });
                      write('');
                    })
                  }
                >
                  Record decision
                </button>
                {b.journal
                  .filter((x) => x.date <= date)
                  .map((x) => (
                    <article key={x.id}>
                      {when(x.date)} · {x.text}
                      <p>
                        Updated {x.modified} ·{' '}
                        {Math.floor((Date.parse(date) - Date.parse(x.date)) / day)} days held as a
                        reference
                      </p>
                      {x.symbol && x.entry && (
                        <p>
                          {label(x.symbol)} · Entry {fmt(x.entry)} · Latest{' '}
                          {fmt(quote(visible[x.symbol], date)?.[1])} · Position gain{' '}
                          {fmt(r.rows.find((h) => h.t.symbol === x.symbol)?.gain)} ·{' '}
                          {x.target && x.target > 0
                            ? 'Target ' +
                              fmt(x.target) +
                              ' · ' +
                              (visible[x.symbol]?.splits?.some((a) => a.date > x.date)
                                ? 'Split since entry'
                                : visible[x.symbol]?.points.some(
                                      ([d, p]) => d >= x.date && p >= x.target!,
                                    )
                                  ? 'Reached at close'
                                  : 'No qualifying close observed')
                            : 'No target'}
                        </p>
                      )}
                      <details>
                        <summary>Original assumptions</summary>
                        {x.snapshot}
                      </details>
                      <button
                        onClick={() => {
                          const text = prompt('Edit notes', x.text);
                          if (text)
                            void run(() =>
                              change({
                                ...b,
                                journal: b.journal.map((y) =>
                                  y.id === x.id ? { ...y, text, modified: now() } : y,
                                ),
                              }),
                            );
                        }}
                      >
                        Edit
                      </button>
                    </article>
                  ))}
              </>
            )}
          </section>
          {['Performance', 'Risk', 'Attribution', 'Allocation'].includes(tab) && (
            <Intelligence key={b.id + date} b={b} data={visible} account="" tab={tab} />
          )}
        </>
      )}
    </div>
  );
}
