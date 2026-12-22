import { useMemo, useState } from 'react';
import { D } from './model';
import { allocate, reconcile, type HoldingLine, type Disclosure } from './holdings';
import { Paged, Select, download } from './ui';
import { csv, type Review } from './csv';
import { validDate } from './xirr';
import { currency as validCurrency } from './engine';
const choices = ['Analyze Fund Holdings', 'Create Model Portfolio', 'Import as Opening Holdings'];
const statuses = ['Ready', 'Needs Review', 'Error', 'Unsupported', 'Excluded', 'Duplicate'];
export function money(v: string, c = 'INR', compact = false, digits = 2) {
  if (!v || !/^[-+]?\d*\.?\d+(?:e[+-]?\d+)?$/i.test(v)) return '—';
  const n = new D(v),
    cr = compact && c === 'INR' && n.abs().gte(1e7),
    lakh = compact && !cr && c === 'INR' && n.abs().gte(1e5);
  const x = n.div(cr ? 1e7 : lakh ? 1e5 : 1);
  return (
    (c === 'INR' ? '₹' : c === 'USD' ? '$' : c + ' ') +
    Number(x.toFixed(digits)).toLocaleString(c === 'INR' ? 'en-IN' : 'en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }) +
    (cr ? ' Cr' : lakh ? ' L' : '')
  );
}
const pct = (s: string) => (s ? new D(s).times(100).toFixed(2) + '%' : '—');
const quantity = (s: string) =>
  s ? Number(s).toLocaleString('en-IN', { maximumFractionDigits: 8 }) : '—';
function breakdown(rows: HoldingLine[], key: 'asset' | 'sector' | 'name', base: string) {
  const groups = new Map<string, InstanceType<typeof D>>();
  for (const row of rows) {
    const k = row[key],
      w = row.weight || (+base ? new D(row.value || 0).div(base).toFixed() : '0');
    groups.set(k, (groups.get(k) ?? new D(0)).plus(w));
  }
  return Array.from(groups)
    .sort((a, b) => b[1].comparedTo(a[1]))
    .slice(0, key === 'name' ? 10 : undefined)
    .map(([k, w]) => (
      <span key={k}>
        {k} <b>{pct(w.toFixed())}</b>
      </span>
    ));
}
export function Analysis({ data }: { data: Disclosure }) {
  const { rows, currency: c, target, whole, published } = data;
  const base =
    published || data.detected || rows.reduce((a, r) => a.plus(r.value || 0), new D(0)).toFixed();
  const model = target ? allocate(rows, target, base, whole) : null;
  return (
    <>
      <p>
        {data.name} · {data.date} · {target ? 'Simulated portfolio' : 'Fund holdings'} ·{' '}
        {money(target || base, c, true)}
      </p>
      {(['asset', 'sector', 'name'] as const).map((k) => (
        <details key={k}>
          <summary>
            {k === 'name'
              ? 'Top 10 positions'
              : k === 'asset'
                ? 'Asset allocation'
                : 'Sector allocation'}
          </summary>
          <div className="pair">{breakdown(rows, k, base)}</div>
        </details>
      ))}
      {model && (
        <p>
          Residual cash {money(model.residual, c)} · Unallocated exposure{' '}
          {money(model.unallocated, c)} · Rounding and weight difference {money(model.rounding, c)}.
          Unsupported or unresolved weights stay unallocated.
        </p>
      )}
      <details open={!!target}>
        <summary>Positions · {rows.length}</summary>
        <Paged
          items={model?.positions ?? rows.map((x) => ({ ...x, allocation: x.value, units: x.qty }))}
          render={(page) => (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {['Instrument', 'Weight', 'Units', 'Allocation', 'Status'].map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {page.map((r) => (
                    <tr key={r.n}>
                      <td>{r.name}</td>
                      <td>{pct(r.weight)}</td>
                      <td title={r.units}>{quantity(r.units)}</td>
                      <td title={r.allocation}>{money(r.allocation, c)}</td>
                      <td>{r.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        />
      </details>
    </>
  );
}
export type Command = { kind: string; ids?: number[]; key?: string };
export function HoldingsReview({
  review,
  currency: c,
  name,
  date,
  fund,
  edit,
  act,
  save,
  personal,
  ready,
  canUndo,
  search,
}: {
  review: Review;
  currency: string;
  name: string;
  date: string;
  fund: boolean;
  edit: (n: number) => void;
  act: (command: Command) => void;
  save: (d: Disclosure) => void;
  personal: () => void;
  ready: boolean;
  canUndo: boolean;
  search: (ids: number[]) => void;
}) {
  const a = review.analysis!;
  const [action, choose] = useState(fund ? choices[0] : choices[2]);
  const opening = action === choices[2];
  const rows = useMemo(
    () =>
      a.lines.map((line, i) => {
        const r = review.preview[i];
        return {
          ...line,
          status: opening && r.analysisOnly && r.status === 'Ready' ? 'Needs Review' : r.status,
          issues: r.analysisOnly
            ? [
                ...r.issues,
                'Reported in ' +
                  line.reporting +
                  ' · trades in ' +
                  line.tradingCurrency +
                  '. Verify trading currency and FX before adding to a personal ledger.',
              ]
            : r.issues,
          fixes: r.autoFixes,
          info: r.info,
          reference: line.reference || r.reference,
          symbol: line.reason ? '' : r.symbol || line.symbol,
          exchange: line.exchange || (line.reason ? '' : r.exchange),
          cost: r.price || line.cost,
        };
      }),
    [a, review, opening],
  );
  const [q, query] = useState(''),
    [filter, set] = useState(''),
    [section, select] = useState(''),
    [target, amount] = useState(''),
    [factor, multiply] = useState(''),
    [whole, round] = useState(false),
    [tol, tolerance] = useState(a.tolerance),
    [ack, accept] = useState<Review>(),
    [consent, confirm] = useState<Review>(),
    [resolve, toggle] = useState(false);
  const totals = useMemo(() => reconcile(rows, a.published, c), [rows, a, c]);
  const discrepancy =
    !!totals.diff &&
    (totals.diff.gt(/^\d+(\.\d+)?$/.test(tol) ? tol : 0) ||
      totals.missing > 0 ||
      (!!a.publishedWeight && totals.weight.minus(a.publishedWeight).abs().gt('0.0001')));
  const source = rows.filter(
    (x) => (!x.reason || x.reason.startsWith('Unsupported')) && !x.duplicate,
  );
  const base = a.published || totals.detected.toFixed();
  const valid = (v: string) => /^\d{1,18}(\.\d{1,18})?$/.test(v) && +v > 0;
  const scaled = valid(target) ? target : valid(factor) ? new D(base).times(factor).toFixed() : '';
  const model = action === choices[1];
  const chosen = source.filter((x) => x.status !== 'Excluded' && x.value && x.reporting === c);
  const data: Disclosure = {
    name,
    date,
    currency: c,
    rows: chosen,
    whole,
    published: a.published,
    detected: totals.detected.toFixed(),
    target: model ? scaled : '',
  };
  const grouped = new Set<string>();
  const visible = rows.filter((r) => {
    if (
      (section && r.section !== section) ||
      (filter && r.status !== filter) ||
      (q &&
        ![r.name, r.isin, r.symbol, r.asset, r.section, r.reason]
          .join(' ')
          .toLowerCase()
          .includes(q.toLowerCase()))
    )
      return false;
    if (resolve) {
      if (r.reason || grouped.has(r.key)) return false;
      grouped.add(r.key);
    }
    return true;
  });
  const unsupported = source.filter((x) => x.status === 'Unsupported');
  const unavailableWeight = source
    .filter((r) => r.status !== 'Ready')
    .reduce((a, r) => a.plus(r.weight || (+base ? new D(r.value || 0).div(base) : 0)), new D(0));
  const bad = rows.some((x) => ['Error', 'Needs Review', 'Duplicate'].includes(x.status));
  const facts = [
    ['Published', a.published],
    ['Detected', totals.detected.toFixed()],
    ['Supported', totals.supported.toFixed()],
    ['Unsupported', totals.unsupported.toFixed()],
    ['Unresolved', totals.unresolved.toFixed()],
    ['Cash & net receivables', totals.cash.toFixed()],
    ['Excluded by user', totals.excluded.toFixed()],
    ['Separate derivative exposure', a.exposure],
    ['Absolute difference', totals.diff?.toFixed() || ''],
  ];
  return (
    <div className="hold-review">
      <p>
        Header row {rows[0]?.n ? rows[0].n - 1 : '—'} · {date} · {c} · Market values ×{' '}
        {quantity(String(rows[0]?.scale || 1))} · {rows.filter((r) => r.status === 'Ready').length}{' '}
        ready of {rows.length}
      </p>
      <footer>
        <strong>
          {!a.published
            ? 'Reconciliation unavailable'
            : discrepancy
              ? 'Reconciliation discrepancy'
              : 'Reconciled'}
        </strong>
        <span>
          Weight {pct(totals.weight.toFixed())} / {pct(a.publishedWeight)}
        </span>
        <span>Difference {totals.percent?.toFixed(4) ?? '—'}%</span>
        <label>
          Tolerance ({c})
          <input
            value={tol}
            onChange={(e) => {
              tolerance(e.target.value);
              accept(undefined);
            }}
          />
        </label>
      </footer>
      <div className="stats">
        {facts.map(([k, v]) => (
          <div key={k}>
            {k}
            <b title={v}>{money(v, c, true)}</b>
          </div>
        ))}
      </div>
      {review.preview.some((r) => r.analysisOnly && r.status === 'Ready') && (
        <p>
          Foreign positions retain their reported {c} values. USD listings require currency review
          before personal import.
        </p>
      )}
      {totals.missing > 0 && (
        <p role="alert">
          {totals.missing} rows lack comparable values in {c}. Review currency, quantity and
          valuation. No FX applied.
        </p>
      )}
      {discrepancy && (
        <label role="alert">
          <input
            type="checkbox"
            checked={ack === review}
            onChange={(e) => accept(e.target.checked ? review : undefined)}
          />{' '}
          I acknowledge the difference. Check missing valuations, duplicate rows, units and section
          boundaries before continuing.
        </label>
      )}
      <details>
        <summary>Accounting audit · {source.length} positions</summary>
        <button
          onClick={() =>
            download(
              'holding-exceptions.csv',
              csv([
                ['Row', 'Instrument', 'ISIN', 'Section', 'Status', 'Reason'],
                ...rows
                  .filter((x) => x.status !== 'Ready')
                  .map((x) => [
                    x.n,
                    x.name,
                    x.originalISIN,
                    x.section,
                    x.status,
                    x.issues.join(' · '),
                  ]),
              ]),
            )
          }
        >
          Export exceptions
        </button>
        <p>
          Published values include excluded accounting positions. Separate exposures, duplicate
          candidates and subtotals do not enter this sum.
        </p>
        <Paged
          items={source}
          render={(page) =>
            page.map((r) => (
              <p key={r.n}>
                {r.n} · {r.name} · {r.status} · {money(r.value, r.reporting)} ·{' '}
                {r.issues.join(' · ')}
              </p>
            ))
          }
        />
      </details>
      <details>
        <summary>
          Excluded rows & schedules · {rows.filter((r) => r.status === 'Excluded').length}
        </summary>
        <Paged
          items={rows.filter((r) => r.status === 'Excluded')}
          render={(page) =>
            page.map((r) => (
              <p key={r.n}>
                {r.n} · {r.name || 'Empty row'} · {r.reason || 'Excluded in review'}
              </p>
            ))
          }
        />
      </details>
      <footer>
        <label>
          Destination
          <Select label="Destination" list={choices} value={action} set={choose} />
        </label>
        {model && (
          <>
            <label>
              Target ({c})
              <input
                value={target}
                onChange={(e) => {
                  amount(e.target.value);
                  multiply('');
                }}
              />
            </label>
            <label>
              Scaling factor
              <input
                value={factor}
                onChange={(e) => {
                  multiply(e.target.value);
                  amount('');
                }}
              />
            </label>
            <button
              onClick={() => {
                amount(base);
                multiply('');
              }}
            >
              Reset to original
            </button>
            <label>
              <input type="checkbox" checked={whole} onChange={(e) => round(e.target.checked)} />{' '}
              Whole units
            </label>
          </>
        )}
      </footer>
      {model && (
        <p>
          Unallocated weight {pct(unavailableWeight.toFixed())} · Published weights take priority.
          Missing weights use source value divided by the original total.
        </p>
      )}
      {!opening && (
        <details open={model}>
          <summary>Allocation & concentration · {chosen.length} positions</summary>
          <Analysis data={data} />
        </details>
      )}
      <footer>
        <input
          type="search"
          aria-label="Search positions"
          placeholder="Instrument, ISIN or section"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        <Select
          label="All sections"
          value={section}
          set={select}
          list={['', ...new Set(source.map((r) => r.section))]}
        />
        <button className={resolve ? 'primary' : ''} onClick={() => toggle(!resolve)}>
          {resolve ? 'Show all rows' : 'Resolve securities'}
        </button>
        <button onClick={() => act({ kind: 'undo' })} disabled={!canUndo}>
          Undo bulk action
        </button>
      </footer>
      {resolve && (
        <footer>
          {[
            'Resolve using ISIN',
            'Accept high-confidence matches',
            'Apply preferred exchange',
            'Reset suggested mappings',
          ].map((kind) => (
            <button key={kind} onClick={() => act({ kind })}>
              {kind}
            </button>
          ))}
          <button onClick={() => search(visible.map((r) => r.n))}>
            Retry unresolved securities
          </button>
          <small>Grouped by identifier. Only reviewed public names go to market search.</small>
        </footer>
      )}
      <footer>
        {['', ...statuses].map((k) => (
          <button key={k} className={k === filter ? 'primary' : ''} onClick={() => set(k)}>
            {k || 'All'} {k ? rows.filter((x) => x.status === k).length : rows.length}
          </button>
        ))}
      </footer>
      <footer>
        <button onClick={() => act({ kind: 'exclude', ids: unsupported.map((x) => x.n) })}>
          Exclude unsupported instruments
        </button>
        {(filter || section || q) && (
          <button
            onClick={() =>
              act({
                kind: filter === 'Excluded' ? 'include' : 'exclude',
                ids: visible
                  .filter((r) => !r.reason || r.reason.startsWith('Unsupported'))
                  .map((r) => r.n),
              })
            }
          >
            {filter === 'Excluded' ? 'Include' : 'Exclude'} selection
          </button>
        )}
      </footer>
      <Paged
        key={q + section + filter + resolve}
        items={visible}
        render={(page) => (
          <div className="scroll holdings-grid">
            <table>
              <thead>
                <tr>
                  {[
                    'Row',
                    'Instrument',
                    'ISIN',
                    'Symbol',
                    'Asset class',
                    'Exchange',
                    ...(resolve
                      ? ['Confidence', 'Source']
                      : ['Quantity', 'Reference price', 'Market value', 'Weight']),
                    'Status',
                    'Review',
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {page.map((r) => (
                  <tr key={r.n}>
                    <td>
                      <button onClick={() => edit(r.n)} disabled={!!r.reason}>
                        {r.n} · {r.reason ? 'Audit' : 'Edit'}
                      </button>
                    </td>
                    <td>{r.name || '—'}</td>
                    <td title={r.originalISIN}>{r.isin || '—'}</td>
                    <td>{r.symbol || r.suggestion || '—'}</td>
                    <td>{r.asset}</td>
                    <td>{r.exchange || '—'}</td>
                    {resolve ? (
                      <>
                        <td>{r.confidence || '—'}</td>
                        <td>{r.source || '—'}</td>
                      </>
                    ) : (
                      <>
                        <td title={r.qty}>{quantity(r.qty)}</td>
                        <td title={r.reference}>
                          {money(r.reference, r.reporting, false, r.asset === 'Fund' ? 4 : 2)}
                        </td>
                        <td title={r.value}>{money(r.value, r.reporting, true)}</td>
                        <td>{pct(r.weight)}</td>
                      </>
                    )}
                    <td>
                      <details>
                        <summary>
                          <span className={'import-pill ' + r.status}>{r.status}</span>
                          {r.edited
                            ? ' · Edited'
                            : r.source.startsWith('ISIN')
                              ? ' · ISIN resolved'
                              : ''}{' '}
                          {r.fixes.length ? ' · Auto-repaired' : ''}
                        </summary>
                        {r.issues.map((x, i) => (
                          <p key={i}>{x}</p>
                        ))}
                        <p>
                          {r.section} · {r.source} {r.confidence}{' '}
                          {r.edited ? ' · Manually edited' : ''}
                        </p>
                        {!r.reason && (
                          <>
                            <p>
                              {r.cost
                                ? 'Acquisition cost ' + money(r.cost, r.reporting)
                                : 'Cost basis unknown · returns unavailable'}{' '}
                              · Current {money(r.current, r.reporting)}
                            </p>
                            <p>
                              {r.sourceValue} × {r.scale} · {r.value} {r.reporting}
                            </p>
                          </>
                        )}
                        {[...r.info, ...r.fixes].map((v, i) => (
                          <p key={i}>{v}</p>
                        ))}
                      </details>
                    </td>
                    <td>
                      {(!r.reason || r.reason.startsWith('Unsupported')) && (
                        <button
                          onClick={() =>
                            act({
                              kind: r.status === 'Excluded' ? 'include' : 'exclude',
                              ids: [r.n],
                            })
                          }
                        >
                          {r.status === 'Excluded' ? 'Include' : 'Exclude'}
                        </button>
                      )}
                      {resolve && r.symbol && (
                        <button onClick={() => act({ kind: 'same', key: r.key, ids: [r.n] })}>
                          Apply to identical
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      />
      {opening && (
        <label>
          <input
            type="checkbox"
            checked={consent === review}
            onChange={(e) => confirm(e.target.checked ? review : undefined)}
          />{' '}
          Import actual quantities into my personal account. Institutional positions can be very
          large. Unknown costs remain separate until supplied.
        </label>
      )}
      <p>
        {opening ? review.approved.length + review.pending.length : chosen.length} positions ·{' '}
        {action} · {money(model ? scaled : opening ? totals.supported.toFixed() : base, c, true)}{' '}
        {opening && bad ? ' · Resolve or exclude outstanding issues.' : ''}
      </p>
      {opening && review.error && <p role="alert">{review.error}</p>}
      <button
        className="primary"
        disabled={
          !validDate(date) ||
          !validCurrency(c) ||
          (!opening && !chosen.length) ||
          (discrepancy && ack !== review) ||
          (model && (!valid(scaled) || +base <= 0)) ||
          (opening && (!ready || bad || consent !== review))
        }
        onClick={() => (opening ? personal() : save(data))}
      >
        {opening
          ? 'Confirm opening holdings'
          : model
            ? 'Save simulated portfolio'
            : 'Save separate fund snapshot'}
      </button>
    </div>
  );
}
