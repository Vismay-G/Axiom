import { useState, useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { Result } from './history.worker';
import type { Markets } from './markets';
import { today, ticker, type Book } from './model';
import {
  link,
  day,
  iso,
  shift,
  episodes,
  irr,
  mean,
  sum,
  compound,
  risk,
  rolling,
  concentration,
  contribution,
  type Point,
} from './analytics';
const names: Record<string, string> = {
  'NIFTY 50': '^NSEI',
  'NIFTY NEXT 50': '^NSMIDCP',
  'NIFTY 100': '^CNX100',
  'NIFTY 500': '^CRSLDX',
  'NIFTY MIDCAP 150': 'NIFTYMIDCAP150.NS',
  'NIFTY SMALLCAP 250': 'NIFTYSMLCAP250.NS',
  'NIFTY 50 TRI': '',
  'SENSEX TRI': '',
  'MSCI World': '',
  'Gold futures': 'GC=F',
  'NIFTY BANK': '^NSEBANK',
  SENSEX: '^BSESN',
  'S&P 500': '^GSPC',
  'NASDAQ 100': '^NDX',
  Dow: '^DJI',
  Bitcoin: 'BTC-USD',
  Custom: '',
};
const finite = Number.isFinite;
const pct = (n: number) => (finite(n) ? (100 * n).toFixed(2) + '%' : 'N/A');
const num = (n: number) => (finite(n) ? n.toFixed(3) : 'N/A');
const definitions: Record<string, string> = {
  'Ending value': 'Closing quantity × historical price × FX, plus selected cash.',
  'Opening + net flows': 'First close plus signed flows after that close.',
  Gain: 'Ending value less opening value and net flows.',
  'Absolute return': 'Gain divided by positive opening value plus net flows. Ignores timing.',
  'Realized P&L':
    'Net proceeds less FIFO cost on sales during this range, converted on each sale date.',
  'Ending unrealized':
    'Closing securities less remaining FIFO basis, converted at closing FX. Requires known costs.',
  Income: 'Net dividends and interest after the opening close.',
  Expenses: 'Recorded charges and standalone fees and taxes. Already included in gain.',
  TWR: 'Product of daily wealth factors minus one, with end-of-day flows.',
  XIRR: 'Annual rate setting discounted investor flows and terminal value to zero, ACT/365.',
  Annualized:
    'Linked wealth raised to 365 divided by elapsed days, less one. Short ranges amplify returns.',
  CAGR: 'Annualized growth only for ranges without intervening flows.',
  'Benchmark TWR': 'Compounded price return in reporting currency. Excludes distributions.',
  'Benchmark XIRR': 'ACT/365 investor return using the benchmark terminal value.',
  'Same flows': 'Benchmark value after applying identical end-of-day flows.',
  Difference: 'Portfolio less equivalent benchmark ending value.',
  'Relative wealth': 'Portfolio divided by equivalent benchmark ending value less one.',
  Beta: 'Sample covariance divided by benchmark variance.',
  Sharpe: 'Mean daily excess return divided by sample volatility × √365.',
  Sortino: 'Mean excess return divided by downside RMS × √365.',
  'Information ratio': 'Annual arithmetic active return divided by tracking error.',
  'Tracking error': 'Sample deviation of daily active returns × √365.',
  HHI: 'Sum of squared closing weights including selected cash.',
  Effective: 'Reciprocal of HHI.',
};
const cache: Markets = Object.create(null);
async function load(k: string, data: Markets) {
  if (Object.hasOwn(data, k)) return data[k];
  if (Object.hasOwn(cache, k) && Date.now() - cache[k].fetched < 900000) return cache[k];
  try {
    const res = await fetch('/api/prices?symbol=' + encodeURIComponent(k), {
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) {
      const s = await res.json();
      if (s.points?.length) return (cache[k] = { ...s, fetched: Date.now() });
    }
  } catch {
    /* coverage shown below */
  }
}
function grid(items: Record<string, ReactNode>) {
  return (
    <div className="metrics">
      {Object.entries(items).map(([k, v]) => (
        <div key={k}>
          <small tabIndex={definitions[k] ? 0 : undefined} title={definitions[k]}>
            {k}
          </small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );
}
type Props = { b: Book; data: Markets; account: string | string[]; tab: string };
export default function Intelligence({ b, data, account, tab }: Props) {
  const storage = 'axiom.analysis.' + b.id;
  const [p, set] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem(storage) || '{}') || {};
    } catch {
      return {};
    }
  });
  function update(v: Record<string, string>) {
    const next = { ...p, ...v };
    set(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
    } catch {
      /* session only */
    }
  }
  const [result, put] = useState<Result>(),
    [error, fail] = useState(false),
    [source, describe] = useState('');
  const currency = p.currency || b.base,
    cash = (p.cash || String(b.cash)) === 'true',
    benchmark = p.benchmark || 'NIFTY 50';
  const spec = benchmark === 'Custom' ? p.custom || '' : names[benchmark] || '';
  const weights = useMemo(() => {
    const w = spec
      .toUpperCase()
      .split(',')
      .map((v): [string, number] => {
        const [k, n = '100', extra] = v.trim().split(':');
        if (extra !== undefined) return ['', 0];
        return [k, +n / 100];
      });
    return w.length <= 12 &&
      w.every(([k, n]) => /^(?:GC=F|\^?[A-Z0-9&.-]{1,24})$/.test(k) && n > 0) &&
      Math.abs(sum(w.map((x) => x[1])) - 1) < 1e-9
      ? w
      : [];
  }, [spec]);
  useEffect(() => {
    let stop = false;
    const worker = new Worker(new URL('./history.worker.ts', import.meta.url), { type: 'module' });
    put(undefined);
    fail(false);
    describe('');
    worker.onerror = () => fail(true);
    worker.onmessage = (e) => (e.data.error ? fail(true) : put(e.data));
    async function run() {
      const all = { ...data };
      await Promise.all(
        weights.map(async ([k]) => {
          const s = await load(k, data);
          if (s) all[k] = s;
        }),
      );
      const currencies = new Set([b.base, ...weights.map(([k]) => all[k]?.currency)]);
      await Promise.all(
        [...currencies].map(async (c) => {
          if (c && c !== currency) {
            const k = c + currency + '=X',
              s = await load(k, data);
            if (s) all[k] = s;
          }
        }),
      );
      if (stop) return;
      describe(
        weights
          .map(
            ([k, w]) =>
              k +
              ' ' +
              pct(w) +
              ' · ' +
              (all[k]?.currency || 'Unavailable') +
              ' · ' +
              (all[k]?.points.at(-1)?.[0] || '—'),
          )
          .join(' / '),
      );
      worker.postMessage({ b: { ...b, cash }, data: all, account, currency, weights });
    }
    void run().catch(() => !stop && fail(true));
    return () => {
      stop = true;
      worker.terminate();
    };
  }, [b, data, account, cash, currency, weights]);
  const period = p.period || 'MAX';
  const full = result?.history || [],
    end = period === 'Custom' ? p.end || full.at(-1)?.date : full.at(-1)?.date;
  const start = end
    ? period === 'Custom'
      ? p.start || ''
      : period === 'MAX'
        ? ''
        : period === 'YTD'
          ? iso(Date.parse(end.slice(0, 4) + '-01-01') - day)
          : period === '1W'
            ? iso(Date.parse(end) - 7 * day)
            : shift(end, parseInt(period) * (period.endsWith('Y') ? 12 : 1))
    : '';
  const rows = useMemo(
    () => full.filter((x) => x.date >= start && x.date <= (end || '')),
    [full, start, end],
  );
  const a = useMemo(() => link(rows), [rows]);
  const valid = rows.filter((x) => finite(x.value)),
    bench = rows.filter((x) => finite(x.index));
  const ready =
    a.length > 1 &&
    valid.length === a.length &&
    rows.slice(1).every((x) => !x.opening) &&
    a.slice(0, -1).every((x) => x.value > 0) &&
    a.every((x) => finite(x.wealth) && x.wealth > 0) &&
    !result?.blocked;
  const money = (n: number) =>
    finite(n)
      ? n.toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US', {
          style: 'currency',
          currency,
          maximumFractionDigits: 2,
        })
      : 'N/A';
  const select = (key: string, label: string, values: string[], fallback = values[0]) => (
    <label>
      {label}
      <select value={p[key] || fallback} onChange={(e) => update({ [key]: e.target.value })}>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
  const input = (key: string, label: string, type = 'number', fallback = '') => (
    <label>
      {label}
      <input
        type={type}
        value={p[key] ?? fallback}
        onChange={(e) => update({ [key]: e.target.value })}
      />
    </label>
  );
  const last = a.at(-1);
  const observations = rows.filter((x) => Object.keys(x.prices).length).length;
  let earliest = rows.length - 1;
  while (
    earliest > 0 &&
    !rows[earliest].opening &&
    rows[earliest - 1].value > 0 &&
    finite(rows[earliest - 1].value) &&
    finite(rows[earliest].flow)
  )
    earliest--;

  return (
    <section className="intel" aria-label={tab + ' analytics'}>
      <div className="filters">
        {select(
          'period',
          'Period',
          ['1W', '1M', '3M', '6M', 'YTD', '1Y', '3Y', '5Y', 'MAX', 'Custom'],
          'MAX',
        )}
        {period === 'Custom' && (
          <>
            {input('start', 'Opening close', 'date')}
            {input('end', 'Ending close', 'date')}
          </>
        )}
        {select('currency', 'Report in', [
          ...new Set([b.base, 'INR', 'USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD']),
        ])}
        {select('cash', 'Include cash', ['true', 'false'], String(b.cash))}
        {select('benchmark', 'Benchmark', Object.keys(names))}
        {benchmark === 'Custom' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              update({ custom: String(new FormData(e.currentTarget).get('ticker')) });
            }}
          >
            <input
              aria-label="Public ticker or weighted mix"
              name="ticker"
              defaultValue={spec}
              placeholder="^NSEI:60,^GSPC:40"
            />
            <button>Apply</button>
          </form>
        )}
      </div>
      <small>
        Yahoo Finance ·{' '}
        {benchmark.endsWith('TRI')
          ? 'Total return requested'
          : benchmark === 'Custom'
            ? 'Provider close'
            : 'Price return'}{' '}
        ·{' '}
        {source ||
          (!weights.length
            ? benchmark !== 'Custom'
              ? 'Verified series unavailable. Select another benchmark.'
              : 'Use public tickers with weights totaling 100%.'
            : 'Checking coverage…')}
      </small>
      {error ? (
        <p>Replay failed. Check the ledger and refresh prices.</p>
      ) : !result ? (
        <p role="status">Replaying ledger…</p>
      ) : (
        <>
          <details>
            <summary>
              Calculation details · {valid.length}/{rows.length} valued days · {bench.length}{' '}
              benchmark days · {observations} fresh price days · {ready ? a.length - 1 : 0} valid
              intervals
            </summary>
            <p>
              {a[0]?.date} – {last?.date} · First valued close {valid[0]?.date || 'N/A'} · MAX
              covers up to five years. Yahoo closes restored to historical units and MFapi NAVs use
              prior quotes for up to seven days. FX uses the same limit. Recorded dividends enter
              once. Price benchmarks exclude dividends and weighted mixes reset daily.
            </p>
            <p>
              First close starts at 100. Daily return = (closing value − net flow) / prior close −
              1. Flows settle at day end, including at carried prices on market holidays.{' '}
              {cash
                ? 'Only deposits and withdrawals cross the portfolio boundary. Verify the cash ledger.'
                : 'Securities only. Net trade settlement, distributions and expenses cross this boundary.'}{' '}
              Opening-day activity is in the starting value. TWR compounds daily returns. XIRR
              discounts dated investor flows on ACT/365. N/A indicates missing coverage,
              insufficient history or undefined ratios.
            </p>
            <p>
              Known basis {Object.keys(result.metadata).length - result.unknownIds.length}/
              {Object.keys(result.metadata).length} securities · Missing sectors{' '}
              {Object.values(result.metadata).filter((t) => !t.sector).length} · Stale{' '}
              {result.stale.join(', ') || 'none'} · Latest fetch{' '}
              {result.updated ? new Date(result.updated).toLocaleString() : 'N/A'}
            </p>
            <p>{result.issues.join(' · ')}</p>
          </details>
          {!ready && earliest > 0 && earliest < rows.length - 1 && last && last.value > 0 && (
            <button
              onClick={() =>
                update({ period: 'Custom', start: rows[earliest].date, end: last.date })
              }
            >
              Use covered period from {rows[earliest].date}
            </button>
          )}
          {ready && last && (
            <details open>
              <summary>
                Insights · {a[0].date} – {last.date}
              </summary>
              <p>
                Linked return {pct(last.wealth - 1)} · Lowest point below a prior peak{' '}
                {pct(Math.min(...a.map((x) => x.draw)))}
                {Object.keys(rows.at(-1)!.marks).length > 0 &&
                  ' · Top five including selected cash ' +
                    pct(
                      sum(
                        Object.values(rows.at(-1)!.marks)
                          .sort((a, b) => b - a)
                          .slice(0, 5),
                      ) / last.value,
                    )}
              </p>
            </details>
          )}
          {result.unknown && (
            <p>
              Unknown costs for {result.unknownIds.map((k) => result.metadata[k].symbol).join(', ')}
              . Tracking begins at the dated snapshot. Cost-dependent totals are unavailable.
            </p>
          )}
          {result.blocked && <p>{result.blocked}</p>}
          {!rows.length && (
            <p>No valuations in this range. Check the dates or add ledger entries.</p>
          )}
          {!ready && tab !== 'Allocation' && (
            <p>
              Returns unavailable. Select at least two consecutive valued closes with positive
              capital, starting after any opening balances. Check prices, FX and account transfers.
            </p>
          )}
          {tab === 'Attribution' && result.partialTransfers && (
            <p>
              Account transfers are valued at the transfer close. Select Account for contributions
              net of these flows.
            </p>
          )}
          {tab === 'Allocation' && (!last || !finite(last.value)) && (
            <p>Closing valuation unavailable. Check price and FX coverage.</p>
          )}
          {tab === 'Allocation' && last && finite(last.value) && (
            <Exposure {...{ rows, result, money, p, update }} />
          )}
          {ready && last && tab === 'Attribution' && (
            <Exposure {...{ rows, result, money, p, update, a }} />
          )}
          {ready && last && ['Risk', 'Performance'].includes(tab) && (
            <>
              <div className="filters">
                {select('window', 'Rolling window', [
                  '30 days',
                  '3M',
                  '6M',
                  '1Y',
                  '3Y',
                  '5Y',
                  'Days',
                ])}
                {p.window === 'Days' && input('days', 'Days', 'number', '90')}
                {tab === 'Risk' &&
                  input('rf' + currency, 'Manual annual risk-free % · ' + currency)}
              </div>
              <Returns {...{ a, rows, money, p, update, tab, currency, result }} key={tab} />
            </>
          )}
        </>
      )}
    </section>
  );
}
type Rows = Result['history'];
type Shared = {
  rows: Rows;
  money: (n: number) => string;
  p: Record<string, string>;
  update: (v: Record<string, string>) => void;
};
function Returns({
  a,
  rows,
  money,
  p,
  update,
  tab,
  currency,
  result,
}: Shared & { a: Point[]; tab: string; currency: string; result: Result }) {
  const riskView = tab === 'Risk',
    last = a.at(-1)!,
    n = a.length - 1,
    gain = last.value - last.capital,
    annual = last.wealth ** (365 / n) - 1;
  const benchmark = a.every((x) => finite(x.index));
  const comparable = benchmark && a.every((x) => finite(x.equivalent) && x.equivalent >= 0);
  const dates = a.slice(1),
    trades = rows.slice(1).flatMap((x) => x.trades);
  const rf = p['rf' + currency],
    stats = risk(
      dates.map((x) => x.ret),
      benchmark ? dates.map((x) => x.br) : [],
      rf && +rf > -100 ? +rf / 100 : NaN,
    );
  const window = p.window || '30 days',
    months = window.endsWith('M')
      ? parseInt(window)
      : window.endsWith('Y')
        ? parseInt(window) * 12
        : 0;
  const days = window === 'Days' ? Math.min(10000, Math.max(1, Math.floor(+(p.days || 90)))) : 30;
  const roll = useMemo(() => rolling(a, months, days), [a, months, days]);
  const sorted = roll
      .map((x) => x[0])
      .filter(finite)
      .sort((x, y) => x - y),
    m = sorted.length;
  const ep = episodes(a),
    depth = ep[0]?.depth || 0;
  const rate = useMemo(() => irr(a), [a]),
    comparison = useMemo(() => (comparable ? irr(a, true).rate : null), [a, comparable]);
  const modes = riskView
    ? ['Drawdown', 'Rolling volatility', 'Daily returns']
    : [
        'Growth of 100',
        'Market value',
        'Capital vs value',
        'Cumulative return',
        'Rolling returns',
        'Drawdown',
        'Daily returns',
      ];
  const [mode, choose] = useState(modes[0]);
  const series = a.map(
    (x, i) =>
      ({
        'Growth of 100': [x.wealth * 100, x.relative * 100],
        'Market value': [x.value, x.equivalent],
        'Capital vs value': [x.value, x.capital],
        'Cumulative return': [x.wealth - 1, x.relative - 1],
        'Rolling returns': roll[i].slice(0, 2),
        'Rolling volatility': [roll[i][2], NaN],
        Drawdown: [x.draw, x.benchmarkDraw],
        'Daily returns': [x.ret, x.br],
      })[mode]!,
  );
  if ((!benchmark || (mode === 'Market value' && !comparable)) && mode !== 'Capital vs value')
    for (const x of series) x[1] = NaN;
  return (
    <>
      {riskView
        ? grid({
            'Daily σ': pct(stats.vol),
            'Annual σ': pct(stats.annual),
            'Downside σ': pct(stats.down),
            Beta: num(stats.beta),
            'Pearson r': num(stats.correlation),
            'R²': num(stats.correlation ** 2),
            'Daily α': pct(stats.alpha),
            'Annual α': pct(stats.annualAlpha),
            Sharpe: num(stats.sharpe),
            Sortino: num(stats.sortino),
            Treynor: num(stats.treynor),
            Calmar: num(depth ? annual / -depth : NaN),
            'Tracking error': pct(stats.tracking),
            'Information ratio': num(stats.information),
            'VaR 95 / ES': stats.var95.map(pct).join(' / '),
            'VaR 99 / ES': stats.var99.map(pct).join(' / '),
            'Up capture': pct(stats.up),
            'Down capture': pct(stats.downCapture),
            Best: pct(stats.best ?? NaN),
            Worst: pct(stats.worst),
            Positive: pct(stats.positive),
            'Max drawdown': pct(depth),
            'Recovery from low': pct(1 / (1 + depth) - 1),
            'Current drawdown': pct(last.draw),
            'To recover': pct(1 / (1 + last.draw) - 1),
            'Longest underwater': Math.max(0, ...ep.map((x) => x.duration)) + ' days',
          })
        : grid({
            'Ending value': money(last.value),
            'Opening + net flows': money(last.capital),
            Gain: money(gain),
            'Absolute return': pct(last.capital > 0 ? gain / last.capital : NaN),
            Income: money(sum(trades.map((x) => x.income))),
            Expenses: money(sum(trades.map((x) => x.fees))),
            'Realized P&L': money(sum(trades.map((x) => x.real))),
            'Ending unrealized': money(rows.at(-1)!.unreal),
            TWR: pct(last.wealth - 1),
            XIRR: <span title={rate.reason}>{pct(rate.rate ?? NaN)}</span>,
            Annualized: pct(annual),
            CAGR: pct(dates.some((x) => x.flow) ? NaN : annual),
            'Benchmark TWR': pct(benchmark ? last.relative - 1 : NaN),
            'Benchmark XIRR': pct(comparison ?? NaN),
            'Same flows': money(comparable ? last.equivalent : NaN),
            Difference: money(comparable ? last.value - last.equivalent : NaN),
            'Relative wealth': pct(
              comparable && last.equivalent ? last.value / last.equivalent - 1 : NaN,
            ),
          })}
      {!riskView && rate.reason && <p>XIRR · {rate.reason}</p>}
      {!benchmark && (
        <p>Benchmark comparison unavailable for this range. Check index and FX coverage.</p>
      )}
      {benchmark && !comparable && (
        <p>Withdrawals exceeded benchmark wealth. Equivalent investment results are unavailable.</p>
      )}
      {benchmark && (
        <p>
          Portfolio minus benchmark · {((last.wealth - last.relative) * 100).toFixed(2)} percentage
          points
        </p>
      )}
      {riskView && (
        <p>
          365 calendar observations per year, including carried closes. Manual rate only. No
          verified automatic yield feed is configured. The rate applies across the range as both
          risk-free return and downside target. Alpha and active returns use arithmetic
          annualization. Capture compares conditional means. One-day historical losses use the worst
          5% or 1% of {n} days, rounded up (minimum 20 or 100 days). Historical estimates offer no
          guarantee.
        </p>
      )}
      <div className="filters">
        {modes.map((k) => (
          <button key={k} aria-pressed={mode === k} onClick={() => choose(k)}>
            {k}
          </button>
        ))}
      </div>
      <Plot
        {...{ series, a, rows }}
        format={mode.includes('value') ? money : mode.includes('100') ? num : pct}
        secondary={mode === 'Capital vs value' ? 'Capital' : 'Benchmark'}
        key={mode + a[0].date + last.date}
      />
      {riskView ? (
        <>
          <h3>Largest drawdowns</h3>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {['Rank', 'Peak', 'Trough', 'Depth', 'Recovery', 'Days'].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ep.slice(0, 5).map((e, i) => (
                  <tr key={e.peak}>
                    {[i + 1, e.peak, e.trough, pct(e.depth), e.recovery, e.duration].map((v, j) => (
                      <td key={j}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Matrix result={result} rows={rows} a={a} valid={benchmark} />
        </>
      ) : (
        <>
          <h3>Rolling returns · {window}</h3>
          {m ? (
            grid({
              Average: pct(mean(sorted)),
              Median: pct((sorted[Math.floor(m / 2)] + sorted[Math.floor((m - 1) / 2)]) / 2),
              High: pct(sorted.at(-1)!),
              Low: pct(sorted[0]),
              Positive: pct(sorted.filter((x) => x > 0).length / m),
              Outperformed: pct(benchmark ? roll.filter((x) => x[0] > x[1]).length / m : NaN),
            })
          ) : (
            <p>Extend the range for a full window.</p>
          )}
          <small>
            Multi-year windows annualized on ACT/365. Other windows show compounded growth.
          </small>
          <Breakdown a={a} rows={rows} />
          <Calendar {...{ a, p, update, benchmark }} />
        </>
      )}
    </>
  );
}
function Plot({
  series,
  a,
  rows,
  format,
  secondary,
}: {
  series: number[][];
  a: Point[];
  rows: Rows;
  format: (v: number) => string;
  secondary: string;
}) {
  const ref = useRef<HTMLDivElement>(null),
    n = a.length - 1;
  const [start, move] = useState(0),
    [size, resize] = useState(n),
    [cursor, hover] = useState(n),
    [show, toggle] = useState(true),
    [events, mark] = useState(false);
  const i = Math.max(start, Math.min(cursor, start + size)),
    x = (j: number) => (1000 * (j - start)) / size;
  const visible = series
    .slice(start, start + size + 1)
    .flatMap((v) => (show ? v : [v[0]]))
    .filter(finite);
  const min = Math.min(...visible),
    max = Math.max(...visible);
  const y = (v: number) => 215 - (200 * (v - min)) / (max - min || 1);
  function zoom(s: number) {
    resize(s);
    move(Math.max(0, Math.min(start, n - s)));
  }
  return (
    <div ref={ref} className="plot">
      <div className="filters">
        <strong>
          {a[i].date} · {format(series[i][0])}
        </strong>
        {show && finite(series[i][1]) && (
          <span>
            ┄ {secondary} {format(series[i][1])}
          </span>
        )}
        <button onClick={() => toggle(!show)} aria-pressed={show}>
          {secondary}
        </button>
        <button onClick={() => mark(!events)} aria-pressed={events}>
          Events
        </button>
        <button onClick={() => zoom(Math.max(1, Math.floor(size / 2)))}>Zoom +</button>
        <button onClick={() => zoom(n)}>Reset</button>
        <button
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : ref.current?.requestFullscreen()
          }
        >
          Fullscreen
        </button>
      </div>
      {visible.length ? (
        <>
          <small>{format(max)}</small>
          <svg
            viewBox="0 0 1000 230"
            preserveAspectRatio="none"
            tabIndex={0}
            aria-label="Use arrow keys to inspect daily values"
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
                hover(
                  Math.max(start, Math.min(start + size, i + (e.key === 'ArrowLeft' ? -1 : 1))),
                );
            }}
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              hover(start + Math.round((size * (e.clientX - r.left)) / r.width));
            }}
          >
            {[0, 1].map((k) =>
              k && !show ? null : (
                <path
                  key={k}
                  d={series
                    .slice(start, start + size + 1)
                    .map((v, j) =>
                      size > 1000 &&
                      j % 2 &&
                      j < size - 1 &&
                      finite(series[start + j - 1][k]) &&
                      finite(series[start + j + 1][k]) &&
                      (v[k] - series[start + j - 1][k]) * (series[start + j + 1][k] - v[k]) >= 0
                        ? ''
                        : finite(v[k])
                          ? (j && finite(series[start + j - 1][k]) ? 'L' : 'M') +
                            x(j + start) +
                            ' ' +
                            y(v[k])
                          : '',
                    )
                    .join(' ')}
                  stroke="currentColor"
                  strokeWidth="2"
                  fill="none"
                  strokeDasharray={k ? '6 5' : undefined}
                  opacity={k ? 0.55 : 1}
                />
              ),
            )}
            {a
              .slice(start, start + size + 1)
              .map((v, j) =>
                v.flow || (events && rows[j + start].trades.length) ? (
                  <circle key={j} cx={x(j + start)} cy={224} r="4" fill="currentColor" />
                ) : null,
              )}
            <path
              stroke="currentColor"
              opacity=".4"
              d={
                'M' +
                x(i) +
                ' 0v230' +
                (finite(series[i][0]) ? ' M0 ' + y(series[i][0]) + 'h1000' : '')
              }
            />
          </svg>
          <small>
            {format(min)} · {a[start].date} — {a[start + size].date} · Flow {a[i].flow.toFixed(2)}{' '}
            {rows[i].trades.map((t) => t.type).join(' ')}
          </small>
          {size < n && (
            <input
              aria-label="Pan"
              type="range"
              min={0}
              max={n - size}
              value={start}
              onChange={(e) => move(+e.target.value)}
            />
          )}
        </>
      ) : (
        <p>Insufficient observations.</p>
      )}
    </div>
  );
}
function Calendar({
  a,
  p,
  update,
  benchmark,
}: Pick<Shared, 'p' | 'update'> & { a: Point[]; benchmark: boolean }) {
  const fiscal = p.year === 'April',
    offset = fiscal ? 3 : 0;
  const groups = new Map<number, Point[][]>();
  for (const x of a.slice(1)) {
    const d = new Date(x.date),
      month = d.getUTCMonth(),
      year = d.getUTCFullYear() - Number(month < offset);
    if (!groups.has(year))
      groups.set(
        year,
        Array.from({ length: 12 }, () => []),
      );
    groups.get(year)![(month - offset + 12) % 12].push(x);
  }
  function value(g: Point[]) {
    if (!g.length) return NaN;
    const r = compound(g.map((x) => x.ret)),
      b = benchmark ? compound(g.map((x) => x.br)) : NaN;
    return p.metric === 'Benchmark' ? b : p.metric === 'Excess' ? r - b : r;
  }
  const values = [...groups.values()].flat().map(value).filter(finite);
  return (
    <>
      <h3>Monthly performance</h3>
      <div className="filters">
        {['January', 'April'].map((v) => (
          <button
            key={v}
            aria-pressed={(p.year || 'January') === v}
            onClick={() => update({ year: v })}
          >
            {v} start
          </button>
        ))}
        {['Portfolio', 'Benchmark', 'Excess'].map((v) => (
          <button
            key={v}
            aria-pressed={(p.metric || 'Portfolio') === v}
            onClick={() => update({ metric: v })}
          >
            {v}
          </button>
        ))}
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Year</th>
              {Array.from({ length: 12 }, (_, i) => (
                <th key={i}>
                  {new Date(2020, i + offset, 1).toLocaleString('en', { month: 'short' })}
                </th>
              ))}
              <th>Annual</th>
            </tr>
          </thead>
          <tbody>
            {[...groups].map(([y, g]) => (
              <tr key={y}>
                <td>{y}</td>
                {[...g, g.flat()].map((z, i) => {
                  const r = value(z);
                  if (!finite(r)) return <td key={i}>—</td>;
                  const start = iso(Date.parse(z[0].date) - day),
                    end = z.at(-1)!.date;
                  const partial =
                    i === 12
                      ? z.length < 365 ||
                        z[0].date.slice(5) !== (fiscal ? '04-01' : '01-01') ||
                        end.slice(5) !== (fiscal ? '03-31' : '12-31')
                      : !z[0].date.endsWith('-01') ||
                        new Date(Date.parse(end) + day).getUTCDate() !== 1;
                  return (
                    <td key={i} style={tone(r * 8)}>
                      <button
                        title={start + ' → ' + end}
                        onClick={() => update({ period: 'Custom', start, end })}
                      >
                        {pct(r)}
                        {partial ? '*' : ''}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small>
        * Partial period · Positive {values.filter((x) => x > 0).length} · Negative{' '}
        {values.filter((x) => x < 0).length} · Average {pct(mean(values))} · Best{' '}
        {pct(Math.max(...values))} · Worst {pct(Math.min(...values))}
      </small>
    </>
  );
}
function Breakdown({ a, rows }: { a: Point[]; rows: Rows }) {
  const end = a.at(-1)!,
    d = new Date(end.date),
    y = d.getUTCFullYear(),
    m = d.getUTCMonth();
  const since = (ms: number) => {
    const prior = a.find((x) => x.date === iso(ms - day));
    return pct(prior ? end.wealth / prior.wealth - 1 : NaN);
  };
  const trading = rows.flatMap((x, i) => (i && Object.keys(x.prices).length ? [i] : []));
  const i = trading.at(-1) === a.length - 1 ? trading.at(-2) : trading.at(-1);
  return (
    <>
      <h3>Within selected history</h3>
      {grid({
        Today: end.date === today() ? pct(end.ret) : 'N/A',
        'Previous quoted day': i ? pct(a[i].ret) : 'N/A',
        WTD: since(+d - ((d.getUTCDay() + 6) % 7) * day),
        MTD: since(Date.UTC(y, m, 1)),
        QTD: since(Date.UTC(y, m - (m % 3), 1)),
        FYTD: since(Date.UTC(y - Number(m < 3), 3, 1)),
        YTD: since(Date.UTC(y, 0, 1)),
      })}
    </>
  );
}
const tone = (v: number) => ({
  background: finite(v)
    ? 'rgba(' + (v > 0 ? '16,160,112,' : '201,47,76,') + Math.min(0.32, Math.abs(v) * 0.32) + ')'
    : '',
});
function Matrix({
  rows,
  a,
  valid,
  result,
}: {
  result: Result;
  rows: Rows;
  a: Point[];
  valid: boolean;
}) {
  const [order, sort] = useState('Weight');
  const [filter, query] = useState('');
  const [freq, set] = useState('Daily'),
    [limit, expand] = useState(10);
  const ids = useMemo(() => {
    const ids = Object.keys(rows.at(-1)!.marks)
      .filter(
        (k) =>
          k !== 'Cash' &&
          (k + result.metadata[k]?.sector + result.metadata[k]?.symbol)
            .toLowerCase()
            .includes(filter.toLowerCase()),
      )
      .sort((x, y) =>
        order === 'Weight'
          ? rows.at(-1)!.marks[y] - rows.at(-1)!.marks[x]
          : order === 'Sector'
            ? result.metadata[x].sector.localeCompare(result.metadata[y].sector)
            : result.metadata[x].asset.localeCompare(result.metadata[y].asset),
      )
      .slice(0, limit);
    if (valid) ids.push('Benchmark');
    return ids;
  }, [rows, filter, order, limit, valid]);
  const label = (k: string) => result.metadata[k]?.symbol || k;
  const [page, paginate] = useState(0);
  const [matrix, store] = useState<ReturnType<typeof import('./correlations.worker').matrix>>([]);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const worker = new Worker(new URL('./correlations.worker.ts', import.meta.url), {
      type: 'module',
    });
    store([]);
    paginate(0);
    fail(false);
    worker.onerror = () => fail(true);
    worker.onmessage = (e) => store(e.data);
    const levels = ids.map((k) => {
      const points = new Map<string, number>();
      rows.forEach((x, i) => {
        const v = k === 'Benchmark' ? (x.observed ? a[i].relative : NaN) : x.prices[k];
        if (!finite(v)) return;
        const key =
          freq === 'Daily'
            ? x.date
            : freq === 'Monthly'
              ? x.date.slice(0, 7)
              : iso(Math.floor((Date.parse(x.date) / day + 3) / 7) * 7 * day - 3 * day);
        points.set(key, v);
      });
      return points;
    });

    worker.postMessage(levels);
    return () => worker.terminate();
  }, [ids, rows, a, freq]);
  const pairs = useMemo(
    () =>
      matrix
        .flatMap((row, i) =>
          row.flatMap(({ v }, j) =>
            j && finite(v) ? [{ v, name: label(ids[i]) + ' / ' + label(ids[i + j]) }] : [],
          ),
        )
        .sort((x, y) => x.v - y.v),
    [matrix, ids, result],
  );
  const cells = ids.slice(page, page + 25).map((_, offset) =>
    ids.map((_, j) => {
      const i = page + offset;
      const point = matrix[Math.min(i, j)]?.[Math.abs(i - j)];
      return (
        <td key={j} style={tone(point?.v)} title={point?.start + ' → ' + point?.end}>
          {point ? num(point.v) + ' · ' + point.n : '—'}
        </td>
      );
    }),
  );

  return (
    <>
      <h3>Price correlation · r and observations</h3>
      {failed ? (
        <p>Correlation analysis failed. Reduce the selection.</p>
      ) : !matrix.length && ids.length > 0 ? (
        <p>Aligning observations…</p>
      ) : null}
      {ids.length > 25 && (
        <div>
          <button disabled={!page} onClick={() => paginate(page - 25)}>
            Previous rows
          </button>
          {page + 1}–{Math.min(page + 25, ids.length)}
          <button disabled={page + 25 >= ids.length} onClick={() => paginate(page + 25)}>
            Next rows
          </button>
        </div>
      )}
      <select aria-label="Order securities" value={order} onChange={(e) => sort(e.target.value)}>
        {['Weight', 'Sector', 'Asset'].map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      <input
        aria-label="Filter asset class, sector or security"
        placeholder="Sector, asset or security"
        value={filter}
        onChange={(e) => query(e.target.value)}
      />
      <select aria-label="Frequency" value={freq} onChange={(e) => set(e.target.value)}>
        {['Daily', 'Weekly', 'Monthly'].map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
      <button onClick={() => expand(limit === 10 ? 1000 : 10)}>
        {limit === 10 ? 'Expand' : 'Top 10'}
      </button>
      <p>
        Pairwise common periods, last observed prices. Excludes distributions. Average{' '}
        {num(mean(pairs.map((x) => x.v)))} · Negative {pairs.filter((x) => x.v < 0).length} · Lowest{' '}
        {pairs[0]?.name} {num(pairs[0]?.v ?? NaN)} · Highest {pairs.at(-1)?.name}{' '}
        {num(pairs.at(-1)?.v ?? NaN)}
      </p>
      <details>
        <summary>Negative correlation pairs</summary>
        {pairs
          .filter((x) => x.v < 0)
          .map((x, i) => (
            <p key={i}>
              {x.name} · {num(x.v)}
            </p>
          ))}
      </details>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Security</th>
              {ids.map((k) => (
                <th key={k}>{label(k)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cells.map((row, i) => (
              <tr key={i}>
                <th>{label(ids[page + i])}</th>
                {row}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
type Profile = {
  sector?: string;
  country?: string;
  industry?: string;
  cap?: number;
  currency?: string;
  kind?: string;
};
const profiles = new Map<string, Profile>();
function useProfiles(result: Result, by: string) {
  const [loading, set] = useState(false);
  useEffect(() => {
    if (!['Market cap', 'Industry', 'Country', 'Investment type', 'Sector'].includes(by)) {
      set(false);
      return;
    }
    const controller = new AbortController();
    const queue = [
      ...new Set(
        Object.values(result.metadata)
          .filter(
            (t) => t.asset !== 'Fund' && t.asset !== 'Crypto' && (by !== 'Sector' || !t.sector),
          )
          .map(ticker),
      ),
    ].filter((k) => !profiles.has(k));
    async function run() {
      while (queue.length && !controller.signal.aborted) {
        const k = queue.shift()!;
        try {
          const response = await fetch('/api/prices?profile=1&symbol=' + encodeURIComponent(k), {
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
          });
          if (response.ok) profiles.set(k, await response.json());
        } catch {
          /* Leave absent data unclassified. */
        }
      }
    }
    if (queue.length) set(true);
    void Promise.all([run(), run(), run()]).then(() => {
      if (!controller.signal.aborted) set(false);
    });
    return () => controller.abort();
  }, [result, by]);
  return loading;
}
function Exposure({ rows, result, money, p, update, a }: Shared & { result: Result; a?: Point[] }) {
  const last = rows.at(-1)!,
    meta = result.metadata;
  const [by, group] = useState(result.partialTransfers ? 'Account' : 'Security'),
    [reverse, sort] = useState(false);
  const loading = useProfiles(result, by);
  const broker = by === 'Account';
  const keys = broker
    ? new Set(rows.flatMap((x) => Object.keys(x.accounts)))
    : new Set([
        ...Object.keys(last.marks),
        ...rows.flatMap((x) => x.trades.map((t) => t.id)),
        ...Object.keys(rows[0].marks),
      ]);
  const indexed = useMemo(
    () =>
      rows.map((row) => {
        const map = new Map<string, Rows[number]['trades']>();
        for (const trade of row.trades) {
          const id = broker ? trade.account : trade.id;
          const list = map.get(id) || [];
          list.push(trade);
          map.set(id, list);
        }
        return map;
      }),
    [rows, broker],
  );
  const positions = [...keys]
    .map((k) => {
      let weight = 0,
        linked = 0,
        gain = 0,
        income = 0,
        fees = 0;
      const trades = [];
      if (a)
        for (let i = 1; i < a.length; i++) {
          const prev = (broker ? rows[i - 1].accounts : rows[i - 1].marks)[k] || 0,
            dayTrades = indexed[i].get(k) || [];
          for (const trade of dayTrades) trades.push(trade);
          const change =
            (rows[i].marks[k] || 0) - prev + (k === 'Cash' ? 0 : sum(dayTrades.map((t) => t.cost)));
          const pnl = broker
            ? (rows[i].accounts[k] || 0) -
              prev -
              (rows[i].transfers[k] ?? 0) -
              sum(dayTrades.map((t) => t.flow))
            : k === 'Cash'
              ? sum(dayTrades.map((t) => t.cost)) + prev * (rows[i].fx / rows[i - 1].fx - 1)
              : change;
          gain += pnl;
          income += sum(dayTrades.map((t) => t.income));
          fees += sum(dayTrades.map((t) => t.fees));
          weight += prev / a[i - 1].value / (a.length - 1);
          linked += contribution(pnl, a[i - 1].value, a[i - 1].wealth);
        }
      const t = meta[k],
        name = broker ? k : t?.symbol || 'Cash';
      const info = t ? profiles.get(ticker(t)) : undefined;
      const cap = info?.cap;
      const category = broker
        ? k
        : !t
          ? 'Cash'
          : by === 'Security'
            ? name
            : by === 'Sector'
              ? t.sector || info?.sector
              : by === 'Industry'
                ? info?.industry
                : by === 'Country'
                  ? info?.country
                  : by === 'Investment type'
                    ? t.asset === 'Fund'
                      ? 'Mutual fund'
                      : t.asset === 'Crypto'
                        ? 'Crypto'
                        : info?.kind
                    : by === 'Market cap'
                      ? cap && info?.currency
                        ? info.currency +
                          (cap >= 1e12
                            ? ' ≥1T'
                            : cap >= 1e11
                              ? ' 100B–1T'
                              : cap >= 1e10
                                ? ' 10B–100B'
                                : cap >= 1e9
                                  ? ' 1B–10B'
                                  : ' <1B')
                        : ''
                      : by === 'Currency'
                        ? t.currency
                        : by === 'Exchange'
                          ? t.exchange
                          : t.asset;
      return {
        k,
        name,
        category: category || 'Unclassified',
        priceReturn:
          rows[0].prices[k] && last.prices[k] ? last.prices[k] / rows[0].prices[k] - 1 : NaN,
        value: (broker ? last.accounts : last.marks)[k] || 0,
        linked,
        weight,
        gain,
        income,
        fees,
        trades,
      };
    })
    .filter((v) => (a && (p.closed !== 'no' || v.name === 'Cash')) || v.value);
  const eligible =
    last.value > 0 &&
    Object.values(last.marks).every((v) => v >= 0) &&
    positions.every((v) => v.value >= 0);
  const w = Object.values(last.marks)
    .filter((x) => x > 0)
    .map((value) => value / last.value)
    .sort((x, y) => y - x);
  const top = (n: number) => pct(sum(w.slice(0, n)));
  const groups = [...new Set(positions.map((x) => x.category))]
    .map((name) => {
      const members = positions.filter((x) => x.category === name);
      const total = (k: 'value' | 'linked' | 'gain' | 'weight' | 'income' | 'fees') =>
        sum(members.map((x) => x[k]));
      return {
        name,
        members,
        value: total('value'),
        score: a ? total('linked') : total('value') / last.value,
        weight: total('weight'),
        gain: total('gain'),
        income: total('income'),
        fees: total('fees'),
      };
    })
    .sort((x, y) => (reverse ? 1 : -1) * (x.score - y.score));
  const largest = [...groups].sort((x, y) => y.score - x.score)[0];
  const residual = a ? a.at(-1)!.wealth - 1 - sum(groups.map((x) => x.score)) : 0;
  return (
    <>
      {a && <AttributionSources result={result} rows={rows} money={money} />}
      <h3>
        {a ? 'Linked attribution' : 'Closing allocation'} · {last.date}
      </h3>
      {a ? (
        <p>
          {p.closed === 'no' && 'Open positions only. The residual includes excluded positions. '}
          Daily gain including net settlements divided by prior value, scaled by prior wealth.
          Income and fees are included in gains. Residual {pct(residual)} ·{' '}
          {Math.abs(residual) < 1e-8 ? 'Reconciled' : 'Review differences'}
        </p>
      ) : eligible ? (
        grid({
          Positions: w.length,
          Largest: top(1),
          'Top 3': top(3),
          'Top 5': top(5),
          'Top 10': top(10),
          HHI: num(concentration(w).hhi),
          Effective: num(concentration(w).effective),
        })
      ) : (
        <p>Long-only weights unavailable.</p>
      )}
      <div className="filters">
        {a && (
          <label>
            <input
              type="checkbox"
              checked={p.closed !== 'no'}
              onChange={(e) => update({ closed: e.target.checked ? 'yes' : 'no' })}
            />{' '}
            Include closed positions
          </label>
        )}
        <select aria-label="Group by" value={by} onChange={(e) => group(e.target.value)}>
          {(a && result.partialTransfers
            ? ['Account']
            : [
                'Security',
                'Sector',
                'Asset class',
                'Currency',
                'Exchange',
                'Account',
                'Country',
                'Industry',
                'Investment type',
                'Market cap',
              ]
          ).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        {!a && (
          <label>
            Group alert %
            <input
              type="number"
              value={p['limit' + by] ?? '15'}
              onChange={(e) => update({ ['limit' + by]: e.target.value })}
            />
          </label>
        )}
      </div>
      {loading && <p role="status">Loading public classifications…</p>}
      {['Market cap', 'Industry', 'Country', 'Investment type', 'Sector'].includes(by) && (
        <p>
          Current classifications from ledger and Yahoo Finance. Market cap bands use native
          currencies. Missing metadata remains unclassified.
        </p>
      )}
      {!a && eligible && (
        <>
          <p>
            Largest group · {largest?.name} {pct(largest?.score)} · HHI and top weights use
            individual positions and selected cash.
          </p>
          <label>
            Top five alert %
            <input
              type="number"
              value={p.topLimit ?? '60'}
              onChange={(e) => update({ topLimit: e.target.value })}
            />
          </label>
          {sum(w.slice(0, 5)) * 100 > +(p.topLimit ?? 60) && (
            <details>
              <summary>Top five above threshold · {top(5)}</summary>
              {Object.entries(last.marks)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)
                .map(([id, v]) => (
                  <p key={id}>
                    {meta[id]?.symbol || 'Cash'} · {pct(v / last.value)}
                  </p>
                ))}
            </details>
          )}
        </>
      )}
      <Distribution
        accountMode={broker}
        groups={groups}
        rows={rows}
        money={money}
        linked={!!a}
        eligible={eligible}
        key={by + String(!!a)}
      />
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>{by}</th>
              <th>
                <button onClick={() => sort(!reverse)}>{a ? 'Contribution' : 'Weight'} ↕</button>
              </th>
              <th>{a ? 'Gain' : 'Value'}</th>
              {a && (
                <>
                  <th>Avg weight</th>
                  <th>Price return</th>
                  <th>Income</th>
                  <th>Fees</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.name}>
                <td>
                  <details>
                    <summary>
                      {g.name}{' '}
                      {!a && eligible && g.score * 100 > +(p['limit' + by] ?? 15)
                        ? ' • Above threshold'
                        : ''}
                    </summary>
                    {g.members.map((x) => (
                      <div key={x.k}>
                        {x.name} · {money(a ? x.gain : x.value)}
                        {x.trades.map((t, i) => (
                          <p key={i}>
                            {t.date} {t.account} {t.type} {money(t.cost)}
                          </p>
                        ))}
                      </div>
                    ))}
                  </details>
                </td>
                <td>
                  {a || eligible ? (
                    <>
                      {pct(g.score)}
                      <div
                        style={{
                          height: 4,
                          width: Math.min(100, Math.abs(g.score) * 100) + '%',
                          background: g.score < 0 ? '#c84255' : 'currentColor',
                        }}
                      />
                    </>
                  ) : (
                    'N/A'
                  )}
                </td>
                <td>{money(a ? g.gain : g.value)}</td>
                {a && (
                  <>
                    <td>{pct(g.weight)}</td>
                    <td>{g.members.length === 1 ? pct(g.members[0].priceReturn) : '—'}</td>
                    <td>{money(g.income)}</td>
                    <td>{money(g.fees)}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
type Slice = { name: string; score: number; value: number; members: { k: string; name: string }[] };
function Distribution({
  groups,
  rows,
  linked,
  money,
  eligible,
  accountMode,
}: {
  accountMode: boolean;
  groups: Slice[];
  rows: Rows;
  linked: boolean;
  money: Shared['money'];
  eligible: boolean;
}) {
  const [mode, set] = useState(linked ? 'Waterfall' : 'Donut'),
    [selected, pick] = useState(''),
    [units, toggle] = useState(false);
  const current = groups.find((x) => x.name === selected) || groups[0];
  if (!current || (!eligible && !linked)) return null;
  const label = (g: Slice) => g.name + ' · ' + (units ? money(g.value) : pct(g.score));
  const sorted = [...groups].sort((x, y) => y.score - x.score);
  const color = (g: Slice) => (g === current ? 'var(--ink-primary)' : 'var(--ink-muted)');
  function props(g: Slice) {
    return {
      role: 'button',
      tabIndex: 0,
      'aria-label': label(g),
      onFocus: () => pick(g.name),
      onPointerEnter: () => pick(g.name),
      onClick: () => pick(g.name),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') pick(g.name);
      },
    };
  }
  function tiles(items: Slice[], x = 0, y = 0, w = 420, h = 196): ReactNode {
    if (!items.length) return null;
    const total = sum(items.map((g) => g.score));
    if (items.length === 1) {
      const g = items[0];
      return (
        <g {...props(g)}>
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            stroke="var(--bg-panel)"
            strokeWidth={2}
            fill={color(g)}
          />
          {w > 42 && h > 20 && (
            <text x={x + 6} y={y + h / 2 + 4} fontSize={11} fill="var(--bg-panel)">
              {g.name.slice(0, Math.floor((w - 12) / 7))}
            </text>
          )}
          <title>{label(g)}</title>
        </g>
      );
    }
    let i = 0,
      left = 0;
    while (i < items.length - 1 && left < total / 2) left += items[i++].score;
    const r = left / total;
    return (
      <>
        {tiles(items.slice(0, i), x, y, w > h ? w * r : w, w > h ? h : h * r)}
        {tiles(
          items.slice(i),
          x + (w > h ? w * r : 0),
          y + (w > h ? 0 : h * r),
          w > h ? w * (1 - r) : w,
          w > h ? h : h * (1 - r),
        )}
      </>
    );
  }
  let cumulative = 0;
  const steps = sorted.map((g) => {
    const start = cumulative;
    cumulative += g.score;
    return { g, start, end: cumulative };
  });
  const scale = Math.max(0.000001, ...steps.map((s) => Math.abs(s.end)));
  const trend = rows.map((x) =>
    x.value > 0
      ? sum(current.members.map((v) => (accountMode ? x.accounts : x.marks)[v.k] || 0)) / x.value
      : NaN,
  );
  return (
    <>
      <div className="filters">
        {!linked &&
          ['Donut', 'Treemap', 'Trend'].map((v) => (
            <button key={v} aria-pressed={v === mode} onClick={() => set(v)}>
              {v}
            </button>
          ))}
        <select
          aria-label="Inspect group"
          value={current.name}
          onChange={(e) => pick(e.target.value)}
        >
          {groups.map((g) => (
            <option key={g.name}>{g.name}</option>
          ))}
        </select>
        {!linked && mode !== 'Trend' && (
          <button onClick={() => toggle(!units)}>{units ? 'Show %' : 'Show value'}</button>
        )}
      </div>
      <strong>
        {mode === 'Trend'
          ? current.name + ' · closing weight ' + pct(current.score)
          : label(current)}
      </strong>
      <svg
        style={{ display: 'block', width: '100%', maxWidth: 540, margin: 'auto' }}
        viewBox="0 0 420 196"
      >
        {mode === 'Donut' ? (
          steps.map(({ g, start }) => (
            <circle
              key={g.name}
              {...props(g)}
              cx="210"
              cy="98"
              r="72"
              fill="none"
              pathLength="100"
              stroke={color(g)}
              strokeWidth={g === current ? 36 : 28}
              strokeDasharray={Math.max(0, g.score * 100 - 0.18) + ' 100'}
              strokeDashoffset={-100 * start}
              transform="rotate(-90 210 98)"
            >
              <title>{label(g)}</title>
            </circle>
          ))
        ) : mode === 'Treemap' ? (
          tiles(sorted.filter((x) => x.score > 0))
        ) : mode === 'Trend' ? (
          <path
            stroke="currentColor"
            fill="none"
            strokeWidth={2}
            d={trend
              .map((v, i) =>
                finite(v)
                  ? (finite(trend[i - 1]) ? 'L' : 'M') +
                    (i * 420) / Math.max(1, trend.length - 1) +
                    ' ' +
                    (190 - v * 182)
                  : '',
              )
              .join(' ')}
          />
        ) : (
          steps.map(({ g, start, end }, i) => (
            <rect
              key={g.name}
              {...props(g)}
              x={(i * 420) / steps.length}
              width={410 / steps.length}
              y={98 - (Math.max(start, end) * 90) / scale}
              height={(Math.abs(g.score) * 90) / scale}
              fill={g.score < 0 ? '#c84255' : color(g)}
            >
              <title>{label(g)}</title>
            </rect>
          ))
        )}
      </svg>
      <small>
        {linked
          ? 'Contribution waterfall · ' + pct(cumulative) + ' total'
          : mode === 'Trend'
            ? rows[0].date + ' → ' + rows.at(-1)!.date + ' · 0–100% · closing members only'
            : 'Closing weights'}{' '}
        · {current.members.map((x) => x.name).join(', ')}
      </small>
    </>
  );
}
function AttributionSources({
  rows,
  money,
  result,
}: {
  rows: Rows;
  money: Shared['money'];
  result?: Result;
}) {
  let gain = 0,
    dividends = 0,
    interest = 0,
    expenses = 0,
    fx = 0,
    real = 0;
  for (let i = 1; i < rows.length; i++) {
    const x = rows[i],
      prev = rows[i - 1];
    gain += x.value - prev.value - x.flow;
    for (const [id, value] of Object.entries(prev.marks)) {
      const c = result?.metadata[id]?.currency;
      if (c) fx += value * (x.conversion[c] / prev.conversion[c] - 1);
      else if (id === 'Cash') fx += value * (x.fx / prev.fx - 1);
    }
    for (const t of x.trades) {
      if (t.type === 'DIVIDEND') dividends += t.grossIncome;
      if (t.type === 'INTEREST') interest += t.grossIncome;
      expenses += t.fees;
      real += t.real;
    }
  }
  return (
    <>
      <h3>Sources of gain</h3>
      {grid({
        'Capital appreciation': money(gain - dividends - interest + expenses - fx),
        Dividends: money(dividends),
        Interest: money(interest),
        Expenses: money(-expenses),
        'FX on opening exposure': money(fx),
      })}
      <p>
        Gross income less charges. Capital includes trading and price effects after translating
        opening exposures. FIFO figures below are a separate breakdown and include trade charges.
      </p>
      {grid({
        'Realized P&L': money(real),
        'Change in unrealized': money(rows.at(-1)!.unreal - rows[0].unreal),
      })}
    </>
  );
}
