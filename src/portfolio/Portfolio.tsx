import { lazy, Suspense } from 'react';
const Sandbox = lazy(() => import('./Sandbox'));
const Intelligence = lazy(() => import('./Intelligence'));
const PortfolioLookThroughPanel = lazy(() =>
  import('../components/mutualFunds/PortfolioLookThroughPanel').then((m) => ({
    default: m.PortfolioLookThroughPanel,
  })),
);
import { Analysis } from './HoldingsReview';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BriefcaseBusiness,
  Eye,
  EyeOff,
  RefreshCw,
  Plus,
  Ellipsis,
  HardDrive,
  Upload,
} from 'lucide-react';
import { read, write } from './storage';
import { blank, key, now, revise, uid, type Tx, type State, type Book } from './model';
import { report, type Holding } from './report';
import { replay, type Event } from './engine';
import { useMarkets } from './markets';
import { Dialog, Paged, Select, download } from './ui';
import { Entry } from './Entry';
import { Import } from './Queue';
import { Manage } from './Manage';
import { Charts, type Format } from './Charts';
import { Audit, Detail, Holdings, Performance, Stats, Transactions } from './Tables';
import { csv, ledgerCsv } from './csv';
import './portfolio.css';
import './financial.css';
import {
  remember,
  useInstrumentNames,
  label,
  when,
  units,
  signal,
  resolvePublicNames,
} from './presentation';
type Props = { active: boolean; open: (t: Tx, mode: string) => Promise<void>; onReplayChange?: (active: boolean) => void };
export default function Portfolio(props: Props) {
  const [s, set] = useState<State>(),
    [error, fail] = useState('');
  const channel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (!props.active) return;
    let alive = true;
    function load() {
      void read()
        .then((v) => {
          if (alive) set((x) => (x && x.rev >= v.rev ? x : v));
        })
        .catch(() => fail('Device storage unavailable. Enable IndexedDB and reload.'));
    }
    load();
    if ('BroadcastChannel' in window) {
      channel.current = new BroadcastChannel('axiom-portfolio');
      channel.current.onmessage = load;
    }
    window.addEventListener('focus', load);
    return () => {
      alive = false;
      channel.current?.close();
      channel.current = null;
      window.removeEventListener('focus', load);
    };
  }, [props.active]);
  async function save(next: State) {
    try {
      const result = await write(next);
      set(result);
      channel.current?.postMessage(result.rev);
      fail('');
    } catch {
      throw Error('Could not save. Check free space or reload to resolve changes in another tab.');
    }
  }
  useEffect(() => {
    void resolvePublicNames([]).catch(() => undefined);
  }, []);
  const [view, switchView] = useState('');
  useEffect(() => {
    if (props.active && sessionStorage.getItem('virtualEntry')) {
      switchView(sessionStorage.getItem('virtualEntry')!);
      sessionStorage.removeItem('virtualEntry');
    }
  }, [props.active]);
  const b = s?.books.find((x) => x.id === s.active);
  return (
    <div hidden={!props.active} className="pf axiom-container">
      <footer>
        <button className={!view ? 'primary' : ''} onClick={() => switchView('')}>
          Real Portfolio
        </button>
        <button className={view ? 'primary' : ''} onClick={() => switchView('new')}>
          Virtual Portfolio · Simulator
        </button>
      </footer>
      {view ? (
        <Suspense fallback="Opening simulator…">
          <Sandbox key={view} entry={view} open={props.open} active={props.active} onReplayChange={props.onReplayChange} />
        </Suspense>
      ) : (
        <>
          {error && <p role="alert">{error}</p>}
          {s && b ? (
            <Workspace {...props} key={b.id} s={s} b={b} save={save} />
          ) : (
            !error && 'Opening portfolio…'
          )}
        </>
      )}
    </div>
  );
}
function Workspace({
  s,
  b,
  save,
  active,
  open,
}: Props & { s: State; b: Book; save: (v: State) => Promise<void> }) {
  const [tab, go] = useState('Overview'),
    [account, select] = useState(''),
    [modal, set] = useState(''),
    [draft, edit] = useState<Tx>(),
    [hold, pick] = useState(''),
    [event, choose] = useState(''),
    [notice, say] = useState(''),
    [ids, filter] = useState<Set<string>>(),
    [exposureMode, setExposureMode] = useState<'direct' | 'lookthrough'>('direct'),
    [batch, source] = useState('');
  const { data, busy, refresh } = useMarkets(b, active);
  useInstrumentNames();
  useEffect(() => remember(data), [data]);
  const [accounts, group] = useState<string[]>([]);
  const r = useMemo(
    () => report(b, accounts.length ? accounts : account, data),
    [b, account, accounts, data],
  );
  const hidden = s.hidden;
  const money = new Intl.NumberFormat(b.base === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency: b.base,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const m: Format = (v, pct) =>
    hidden ? '••••' : v == null ? 'N/A' : pct ? (v * 100).toFixed(2) + '%' : money.format(v);
  const q = (v: unknown) => (hidden ? '••••' : String(v));
  function close() {
    set('');
  }
  function run(p: Promise<unknown>) {
    void p.catch((e) => say((e as Error).message));
  }
  async function update(next: Book) {
    replay(next);
    const changes = b.changes + Math.max(1, next.rows.length - b.rows.length);
    await save({
      ...s,
      books: s.books.map((x) => (x === b ? { ...next, updated: now(), changes } : x)),
    });
    if (!b.rows.length && navigator.storage?.persist)
      void navigator.storage.persist().catch(() => {});
  }
  function add(t = blank(account || accounts[0] || b.accounts[0])) {
    if (hidden) {
      say('Show values to enter or inspect transactions.');
      return;
    }
    edit(t);
    set('Entry');
  }
  function holding(h: Holding) {
    pick(h.id);
    set('Holding');
  }
  function inspect(e: Event) {
    if (hidden) {
      say('Show values to inspect transactions.');
      return;
    }
    choose(e.t.id);
    set('Record');
  }
  const view = { r, b, m, q, holding, inspect };
  const h = r.rows.find((x) => x.id === hold),
    e = r.events.find((x) => x.t.id === event);
  function navigate(v: string) {
    filter(undefined);
    source('');
    go(v);
    say('');
    close();
  }
  const empty = !b.pending?.length && !b.rows.some((t) => !t.void);
  const sorted = r.open.filter((h) => h.value != null).sort((a, b) => b.value! - a.value!);
  const ranked = [...sorted].sort((a, b) => b.gain! - a.gain!);
  const more = [
    'Export Excel',
    'Transactions CSV',
    'Holdings CSV',
    'Backup portfolio',
    'Restore backup',
    'Manage portfolios',
    'Portfolio settings',
  ];
  async function action(k: string) {
    close();
    if (k === 'Export Excel') {
      say('Preparing workbook…');
      const w = await (await import('./excel')).workbook(r);
      download('AXIOM-Portfolio.xlsx', await w.xlsx.writeBuffer());
      say('');
    } else if (k === 'Transactions CSV')
      download('Transactions.csv', ledgerCsv(r.events.map((e) => e.t)));
    else if (k === 'Holdings CSV')
      download(
        'Holdings.csv',
        csv([
          ['Symbol', 'Exchange', 'Quantity', 'Basis ' + b.base, 'Value ' + b.base],
          ...r.rows.map((h) => [
            h.t.symbol,
            h.t.exchange,
            String(h.qty),
            h.unknown ? 'Unknown' : String(h.cost),
            h.value ?? 'N/A',
          ]),
        ]),
      );
    else set(k);
  }
  const toolbar = (
    <header className="tools">
      <div>
        <select
          aria-label="Portfolio name"
          className="name"
          value={s.active}
          onChange={(e) => run(save({ ...s, active: e.target.value }))}
        >
          {s.books
            .filter((x) => !x.archived)
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
        </select>
        <small>
          <HardDrive size={13} /> Stored on this device
        </small>
      </div>
      <div className="buttons">
        <button
          aria-label={hidden ? 'Show values' : 'Hide values'}
          onClick={() => {
            say('');
            close();
            run(save({ ...s, hidden: !hidden }));
          }}
        >
          {hidden ? <EyeOff /> : <Eye />}
        </button>
        <button aria-label="Refresh prices" disabled={busy} onClick={refresh}>
          <RefreshCw className={busy ? 'motion-safe:animate-spin' : ''} />
        </button>
        <button className="primary" aria-label="Add Transaction" onClick={() => add()}>
          <Plus />
          <span>Add Transaction</span>
        </button>
        <button aria-label="Import CSV" onClick={() => navigate('Import')}>
          <Upload />
          <span>Import</span>
        </button>
        <button aria-label="Portfolio options" onClick={() => set('More')}>
          <Ellipsis />
        </button>
      </div>
    </header>
  );
  return (
    <>
      {toolbar}
      <nav>
        {[
          'Overview',
          'Holdings',
          'Transactions',
          'Performance',
          'Risk',
          'Allocation',
          'Attribution',
          'Import',
        ].map((k) => (
          <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => navigate(k)}>
            {k}
          </button>
        ))}
      </nav>
      <header className="scope">
        <Select
          label="All accounts"
          list={['', ...b.accounts]}
          value={account}
          set={(v) => {
            select(v);
            group([]);
            filter(undefined);
          }}
        />
        {b.accounts.length > 1 && (
          <button onClick={() => set('Accounts')}>
            {accounts.length ? accounts.length + ' selected' : 'Combine'}
          </button>
        )}
        <small>
          {b.cash ? 'Cash ledger' : 'Holdings only'} · {b.base}
        </small>
      </header>
      {notice && (
        <button role="alert" onClick={() => say('')}>
          {notice} ×
        </button>
      )}
      {!b.dismissed && b.changes >= 10 && (
        <footer>
          Back up your latest changes.
          <button onClick={() => set('Backup portfolio')}>Backup</button>
          <button onClick={() => run(update({ ...b, dismissed: true }))}>Dismiss</button>
        </footer>
      )}
      {!!b.pending?.length && (
        <section>
          <details>
            <summary>
              {b.pending.length} opening positions included in balances · cost and returns
              incomplete
            </summary>
            {!hidden &&
              b.pending.map((t) => (
                <form
                  key={t.id}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const price = String(new FormData(e.currentTarget).get('basis'));
                    run(
                      update({
                        ...b,
                        pending: b.pending?.filter((x) => x.id !== t.id),
                        rows: [...b.rows, { ...t, price }],
                      }),
                    );
                  }}
                >
                  {when(t.date)} · {t.account} · {label(t)} × {units(+t.qty, t)} · {t.notes}
                  <input name="basis" required placeholder="Acquisition price" />
                  <button>Record opening cost</button>
                </form>
              ))}
          </details>
        </section>
      )}
      {!hidden && !!b.disclosures?.length && (
        <section>
          <h3>Fund snapshots & simulated portfolios</h3>
          <p>Separate from your ledger and personal performance.</p>
          {b.disclosures.map((d, i) => (
            <details key={i}>
              <summary>
                {d.date} · {d.name} · {d.target ? 'Simulated' : 'Fund'}
              </summary>
              <Analysis data={d} />
            </details>
          ))}
        </section>
      )}
      <div
        key={['Performance', 'Risk', 'Allocation', 'Attribution'].includes(tab) ? 'analytics' : tab}
        className="view"
      >
        {['Performance', 'Risk', 'Allocation', 'Attribution'].includes(tab) && !hidden && (
          <Suspense fallback={<section>Loading analytics…</section>}>
            <Intelligence {...{ b, data, tab, account: accounts.length ? accounts : account }} />
          </Suspense>
        )}
        {tab === 'Import' ? (
          hidden ? (
            <section>Show values to review a file.</section>
          ) : (
            <Import
              markets={data}
              key={account + b.updated}
              b={b}
              account={account}
              save={update}
              done={() => navigate('Transactions')}
            />
          )
        ) : tab === 'Holdings' ? (
          <div className="space-y-4">
            <div className="inline-flex rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setExposureMode('direct')}
                className={`rounded-lg px-3.5 py-1.5 font-semibold ${
                  exposureMode === 'direct'
                    ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                Direct Holdings
              </button>
              <button
                type="button"
                onClick={() => setExposureMode('lookthrough')}
                className={`rounded-lg px-3.5 py-1.5 font-semibold ${
                  exposureMode === 'lookthrough'
                    ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                Look-Through Holdings
              </button>
            </div>
            {exposureMode === 'lookthrough' ? (
              <Suspense fallback={<section>Loading look-through analysis…</section>}>
                <PortfolioLookThroughPanel
                  holdings={r.open}
                  baseCurrency={b.base}
                  hidden={hidden}
                  onOpenEquity={(sym) => {
                    const dummy = {
                      ...blank(b.accounts[0], sym.endsWith('.NS') || sym.endsWith('.BO') ? 'INR' : 'USD'),
                      asset: (sym.endsWith('.NS') || sym.endsWith('.BO') ? 'Indian' : 'Foreign') as Tx['asset'],
                      symbol: sym,
                    };
                    void open(dummy, 'Terminal');
                  }}
                  onOpenFund={(sym) => {
                    const dummy = {
                      ...blank(b.accounts[0], 'INR'),
                      asset: 'Fund' as Tx['asset'],
                      exchange: 'AMFI',
                      symbol: sym,
                    };
                    void open(dummy, 'Terminal');
                  }}
                />
              </Suspense>
            ) : (
              <Holdings {...view} ids={ids} clear={() => filter(undefined)} />
            )}
          </div>
        ) : tab === 'Transactions' ? (
          <Transactions {...view} initial={batch} />
        ) : tab === 'Performance' ? (
          <details>
            <summary>
              Ledger performance · all dates · {b.base} ·{' '}
              {b.cash ? 'including cash' : 'holdings only'}
            </summary>
            <Performance {...view} />
          </details>
        ) : ['Risk', 'Allocation', 'Attribution'].includes(tab) ? (
          hidden ? (
            <section>Show balances to view analytics.</section>
          ) : null
        ) : empty ? (
          <section className="welcome">
            <div className="emblem">
              <BriefcaseBusiness size={34} />
            </div>
            <h1>Your investments, in one place.</h1>
            <p>
              Import your transactions or add your first investment to track holdings, returns and
              portfolio performance.
            </p>
            <footer>
              <button className="primary" onClick={() => navigate('Import')}>
                Import transactions
              </button>
              <button onClick={() => add()}>Add first transaction</button>
            </footer>
            <footer>
              <button onClick={() => set('Restore backup')}>Restore backup</button>
              <button onClick={() => download('AXIOM-template.csv', ledgerCsv([]))}>
                Download CSV template
              </button>
            </footer>
            <small>Your portfolio is stored locally on this device. No account required.</small>
          </section>
        ) : (
          <>
            <section>
              <div className="kpi">
                {Object.entries({
                  'Invested cost': m(r.incompleteBasis ? null : r.cost),
                  'Current value': m(r.value),
                  'Total P&L': m(r.gain),
                  XIRR: m(r.irr.rate, true),
                }).map(([k, v]) => (
                  <div key={k}>
                    {k}
                    <b>
                      {hidden
                        ? v
                        : k === 'Total P&L'
                          ? signal(r.gain, b.base)
                          : k === 'XIRR'
                            ? signal(r.irr.rate)
                            : v}
                    </b>
                  </div>
                ))}
              </div>
              <p>
                {busy
                  ? 'Refreshing prices…'
                  : r.open.filter((h) => h.value != null).length +
                    ' / ' +
                    r.open.length +
                    ' priced · Yahoo Finance & MFapi · delayed'}{' '}
                {r.value == null ? ' · Incomplete valuation. See data health.' : ''} {r.irr.reason}{' '}
                {r.rows.some((x) => x.stale) ? 'Stale quotes included.' : ''}
              </p>
            </section>
            <Charts
              r={r}
              m={m}
              hidden={hidden}
              filter={(v, a) => {
                navigate('Holdings');
                filter(v);
                if (a) {
                  group([]);
                  select(a);
                }
              }}
            />
            <section>
              <h2>Investment activity</h2>
              <Stats
                values={{
                  Securities: m(r.securities),
                  Cash: m(r.cash),
                  Realised: m(r.real),
                  Unrealised: m(r.unreal),
                  Dividends: m(r.rows.reduce((a, h) => a + h.div, 0)),
                  Interest: m(
                    r.events
                      .filter((e) => e.t.type === 'INTEREST')
                      .reduce((a, e) => a + Number(e.cost), 0),
                  ),
                  Charges: m(r.charges),
                  Deposits: m(r.deposits),
                  Withdrawals: m(r.withdrawals),
                  Active: r.open.length,
                  Exited: r.rows.length - r.open.length,
                  'Largest weight': m(
                    r.securities && sorted[0]?.value != null
                      ? sorted[0].value / r.securities
                      : null,
                    true,
                  ),
                }}
              />
            </section>
            <div className="pair">
              {[
                sorted,
                ranked.filter((h) => h.gain! > 0),
                ranked.filter((h) => h.gain! < 0).reverse(),
              ].map((list, i) => (
                <section key={i}>
                  <h2>{['Largest holdings', 'Top gainers', 'Top losers'][i]}</h2>
                  {!list.length && <p>No priced positions in this group.</p>}
                  {list.slice(0, 4).map((x) => (
                    <button className="line" key={x.id} onClick={() => holding(x)}>
                      {label(x.t)}
                      <b>{!hidden && i ? signal(x.gain, b.base) : m(i ? x.gain : x.value)}</b>
                    </button>
                  ))}
                </section>
              ))}
              <section>
                <h2>Recent transactions</h2>
                {r.events
                  .slice(-4)
                  .reverse()
                  .map((x) => (
                    <button className="line" key={x.t.id} onClick={() => inspect(x)}>
                      {x.t.type} {label(x.t)} · {when(x.t.date)}
                      <b>{m(+x.cash)}</b>
                    </button>
                  ))}
              </section>
            </div>
            <section>
              <h2>
                Portfolio data health ·{' '}
                {r.value == null ? 'Incomplete' : r.issues.length ? 'Needs review' : 'Complete'} (
                {r.issues.length})
              </h2>
              <p>
                Internal checks only. Confirm tradebook coverage, charges and corporate actions
                against broker statements.
              </p>
              {!!r.issues.length && (
                <Paged
                  items={r.issues}
                  render={(a) =>
                    a.map((i, j) => (
                      <button
                        className="line"
                        key={j}
                        onClick={() => {
                          const x = r.events.find((e) => e.t.id === i.t.id);
                          if (x) inspect(x);
                        }}
                      >
                        {label(i.t)} · {i.msg}
                      </button>
                    ))
                  }
                />
              )}
            </section>
          </>
        )}
      </div>
      <p>
        Last backup {b.backup?.slice(0, 10) || 'never'} · {b.changes} changes · Clearing browser
        storage can erase your data. No automatic sync.
      </p>
      {active && modal && (
        <Dialog
          title={
            modal === 'Entry'
              ? b.rows.some((t) => t.id === draft?.id)
                ? 'Correct transaction'
                : 'Add transaction'
              : modal === 'Holding'
                ? h
                  ? label(h.t)
                  : modal
                : modal
          }
          close={close}
          drawer={modal === 'Holding'}
        >
          {modal === 'Accounts' ? (
            <>
              {b.accounts.map((a) => (
                <label key={a}>
                  <input
                    type="checkbox"
                    checked={accounts.includes(a)}
                    onChange={() => {
                      select('');
                      filter(undefined);
                      group(
                        accounts.includes(a) ? accounts.filter((v) => v !== a) : accounts.concat(a),
                      );
                    }}
                  />{' '}
                  {a}
                </label>
              ))}
              <button onClick={close}>Done</button>
            </>
          ) : modal === 'More' ? (
            more.map((k) => (
              <button
                key={k}
                className="line"
                disabled={(hidden && k.includes('CSV')) || (hidden && k === 'Export Excel')}
                onClick={() => run(action(k))}
              >
                {k}
              </button>
            ))
          ) : modal === 'Entry' && draft && !hidden ? (
            <Entry key={draft.id} initial={draft} b={b} onNext={edit} close={close} save={update} />
          ) : modal === 'Holding' && h ? (
            <>
              <footer>
                <button
                  onClick={() => {
                    const { asset, exchange, symbol, currency, name, isin, sector } = h.t;
                    add({
                      ...blank(account || h.t.account, currency),
                      asset,
                      exchange,
                      symbol,
                      name,
                      isin,
                      sector,
                    });
                  }}
                >
                  Add transaction
                </button>
                {['Snapshot', 'Terminal', 'Add to Watchlist', 'Related news'].map((mode) => (
                  <button
                    key={mode}
                    onClick={() => {
                      close();
                      run(open(h.t, mode));
                    }}
                  >
                    {mode}
                  </button>
                ))}
              </footer>
              <Detail {...view} h={h} />
            </>
          ) : modal === 'Record' && e && !hidden ? (
            <>
              <p>
                {when(e.t.date)} · {e.t.account} · {e.t.type} {label(e.t)} ·{' '}
                {b.batches.find((x) => x.id === e.t.batch)?.source || 'Manual'}
              </p>
              <Stats
                values={{
                  Gross: q(e.gross),
                  Charges: q(e.charges),
                  Cash: m(+e.cash),
                  Realised: m(+e.real),
                }}
              />
              {e.matches.map((l, i) => (
                <p key={i}>
                  Matched {q(l.qty)} · {l.date} · {m(+l.cost)}
                </p>
              ))}
              <Audit t={e.t} />
              <footer>
                <button onClick={() => add(e.t)}>Correct</button>
                <button
                  onClick={() =>
                    add({
                      ...e.t,
                      id: uid(),
                      created: now(),
                      ref: '',
                      history: undefined,
                      batch: undefined,
                      modified: undefined,
                    })
                  }
                >
                  Duplicate
                </button>
                <button
                  onClick={() => {
                    if (confirm('Reverse this entry and replay subsequent transactions?')) {
                      close();
                      run(
                        update({
                          ...b,
                          rows: b.rows.map((t) =>
                            t.id === e.t.id ? revise(t, { void: true }) : t,
                          ),
                        }),
                      );
                    }
                  }}
                >
                  Reverse
                </button>
                {e.t.symbol && (
                  <button onClick={() => holding(r.rows.find((x) => x.id === key(e.t))!)}>
                    View holding
                  </button>
                )}
                {e.t.batch && (
                  <button
                    onClick={() => {
                      navigate('Transactions');
                      source(e.t.batch!);
                    }}
                  >
                    View batch
                  </button>
                )}
              </footer>
            </>
          ) : more.includes(modal) ? (
            <Manage mode={modal} s={s} b={b} save={save} close={close} />
          ) : null}
        </Dialog>
      )}
    </>
  );
}
