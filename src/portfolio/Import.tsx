import { HoldingsReview, type Command } from './HoldingsReview';
import { documents } from './holdings';
import { useEffect, useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { assets, today, types, undo, uid, D, type Book, type Tx } from './model';
import {
  fields,
  normalize,
  extra,
  csv,
  ledgerCsv,
  commitBatch,
  type FileData,
  type Review,
} from './csv';
import { Dialog, Paged, Select, download, type Save } from './ui';
function Affected({ b, id }: { b: Book; id: string }) {
  const [open, toggle] = useState(false);
  const first = new Map<string, string>();
  if (open)
    for (const t of b.rows)
      if (t.batch === id && !t.void && (!first.has(t.symbol) || t.date < first.get(t.symbol)!))
        first.set(t.symbol, t.date);
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Review affected transactions</summary>
      {open && (
        <Paged
          items={b.rows.filter(
            (t) => !t.void && first.has(t.symbol) && first.get(t.symbol)! <= t.date,
          )}
          render={(items) =>
            items.map((t) => (
              <p key={t.id}>
                {t.batch === id ? 'Reverse' : 'Recheck'} · {t.date} · {t.type} {t.symbol} ·{' '}
                {t.account}
              </p>
            ))
          }
        />
      )}
    </details>
  );
}
export function Import({
  b,
  account,
  save,
  done,
}: {
  b: Book;
  account: string;
  save: Save;
  done: () => void;
}) {
  const [file, set] = useState<FileData>(),
    [review, result] = useState<Review>(),
    [format, date] = useState('Auto'),
    [currency, cc] = useState(b.base),
    [asset, kind] = useState<Tx['asset']>('Indian'),
    [error, fail] = useState(''),
    [busy, wait] = useState(''),
    [filter, choose] = useState(''),
    [skip, exclude] = useState<number[]>([]),
    [keep, allow] = useState<number[]>([]),
    [edit, fix] = useState<number>(),
    [control, total] = useState(''),
    [remember, saveMap] = useState(false);

  const [settings, configure] = useState({
    document: '',
    fund: false,
    resetSuggestions: false,
    snapshot: false,
    statement: '',
    exchange: '',
    defaultAction: '',
    account: account || b.accounts[0],
    scale: 1,
  });
  const [dismiss, hide] = useState(false),
    [detail, show] = useState<number>();
  const search = useRef<AbortController | null>(null);
  const cache = useRef(new Map<string, { symbol: string; exchange: string }[]>());
  const previous = useRef<{
    rows: FileData['rows'];
    skip: number[];
    settings: typeof settings;
  } | null>(null);
  const saved = useRef<Record<string, { symbol: string; exchange: string }>>(
    JSON.parse(localStorage.getItem('axiom_security_mappings') || '{}'),
  );
  function bulk(cmd: Command) {
    if (!file || !review?.analysis) return;
    let next = { ...settings },
      rows = file.rows,
      excluded = skip;
    if (cmd.kind === 'undo' && previous.current) {
      rows = previous.current.rows;
      excluded = previous.current.skip;
      next = previous.current.settings;
      previous.current = null;
    } else {
      previous.current = { rows, skip, settings };
      const ids = new Set(cmd.ids);
      if (cmd.kind === 'exclude') excluded = [...new Set([...skip, ...ids])];
      else if (cmd.kind === 'include') excluded = skip.filter((n) => !ids.has(n));
      else {
        next.resetSuggestions = cmd.kind === 'Reset suggested mappings';
        const lines = review.analysis.lines,
          one = lines.find((r) => ids.has(r.n));
        rows = rows.map((row, i) => {
          const l = lines[i],
            edits = { ...row.edits };
          if (l.reason) return row;
          if (next.resetSuggestions) {
            if (edits.resolved || edits.bulk) {
              delete edits.symbol;
              delete edits.exchange;
              delete edits.resolved;
              delete edits.bulk;
            }
          } else if (
            cmd.kind === 'same' &&
            l.key === cmd.key &&
            one &&
            (!edits.symbol || edits.bulk)
          ) {
            Object.assign(edits, { symbol: one.symbol, exchange: one.exchange, bulk: 'yes' });
          } else if (
            cmd.kind === 'Accept high-confidence matches' &&
            l.confidence === 'High' &&
            !l.problem &&
            l.symbol &&
            !edits.symbol
          )
            Object.assign(edits, { symbol: l.symbol, exchange: l.exchange, bulk: 'yes' });
          else if (
            cmd.kind === 'Apply preferred exchange' &&
            settings.exchange &&
            l.asset === 'Domestic equity' &&
            !row.cells[+file.map.exchange] &&
            !edits.exchange &&
            l.symbol &&
            (!l.exchange || l.exchange === settings.exchange)
          )
            Object.assign(edits, { exchange: settings.exchange, bulk: 'yes' });
          return { ...row, edits };
        });
      }
    }
    const f = { ...file, rows };
    set(f);
    configure(next);
    exclude(excluded);
    process(f, next, excluded);
  }
  function rememberListings() {
    if (!review?.analysis || !file) return;
    for (const [i, l] of review.analysis.lines.entries())
      if (
        file.rows[i].edits.symbol &&
        !file.rows[i].edits.resolved &&
        l.symbol &&
        l.exchange &&
        review.preview[i].status === 'Ready'
      )
        saved.current[l.key] = { symbol: l.symbol, exchange: l.exchange };
    localStorage.setItem('axiom_security_mappings', JSON.stringify(saved.current));
  }
  function select(f: FileData) {
    previous.current = null;

    configure({
      ...settings,
      document: f.document,
      fund: f.document === documents[3],
      resetSuggestions: false,
      snapshot: f.snapshot,
      statement: f.snapshot ? f.detectedStatementDate || today() : '',
      scale: f.scale,

      exchange: f.snapshot ? localStorage.getItem('axiom_listing_preference') || '' : '',
      defaultAction: '',
    });
    hide(false);
    fix(undefined);
    total('');
    set(f);
    result(undefined);
    exclude([]);
    allow([]);
    choose('');
  }
  function change(p: Partial<typeof settings>) {
    const next = { ...settings, ...p };
    if (p.exchange !== undefined) localStorage.setItem('axiom_listing_preference', p.exchange);
    configure(next);
    if (review && file) {
      if (next.document === documents[0]) result(undefined);
      else process(file, next);
    }
  }
  async function resolve(f: FileData, ids?: Set<number>) {
    const names = new Map<string, FileData['rows']>();
    for (const [i, row] of f.rows.entries()) {
      if (
        (ids && !ids.has(row.n)) ||
        (review?.analysis && review.preview[i].status !== 'Needs Review')
      )
        continue;
      const name = row.cells[+f.map.symbol]?.trim();
      if (
        !row.reason &&
        !row.edits.symbol &&
        name &&
        /^[\p{L} &().'-]{3,64}$/u.test(name) &&
        /\s/.test(name) &&
        !/\b(account|client|folio|statement|total|balance|broker|portfolio)\b/i.test(name)
      ) {
        if (!names.has(name)) names.set(name, []);
        names.get(name)!.push(row);
      }
    }
    if (!names.size) {
      fail('No eligible company names. Edit symbols manually.');
      return;
    }
    if (
      !confirm(
        'Search these public company names only? Verify no private data is included.\n' +
          [...names.keys()].join('\n'),
      )
    )
      return;
    const controller = new AbortController();
    search.current = controller;
    if (names.size > 40) {
      fail('Narrow the search to 40 names or fewer using the section and row filters.');
      return;
    }
    const queue = [...names.keys()],
      norm = (x: string) =>
        x
          .toLowerCase()
          .replace(/\blimited\b/g, 'ltd')
          .replace(/\W/g, '');
    let count = 0;
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        while (queue.length && !controller.signal.aborted) {
          const name = queue.pop()!;
          wait('Resolving symbols · ' + count + ' / ' + names.size);
          try {
            const scope =
              review?.analysis?.lines[names.get(name)![0].n - f.start - 2]?.asset ===
                'International equity' || asset === 'Foreign'
                ? 'global'
                : 'in';
            const id = scope + ':' + name;
            if (!cache.current.has(id)) {
              const response = await fetch(
                '/api/search?scope=' + scope + '&q=' + encodeURIComponent(name),
                { signal: controller.signal },
              );
              if (!response.ok) continue;
              cache.current.set(
                id,
                (await response.json()).quotes.filter(
                  (q: { name: string; quoteType: string }) =>
                    q.quoteType === 'EQUITY' && norm(q.name) === norm(name),
                ),
              );
            }
            for (const row of names.get(name)!) {
              const exchange =
                row.edits.exchange ||
                row.cells[+f.map.exchange] ||
                (scope === 'in' ? settings.exchange : '');
              const matches = cache.current
                .get(id)!
                .filter((q) => !exchange || q.exchange === exchange.toUpperCase());
              if (matches.length === 1)
                Object.assign(row.edits, {
                  symbol: matches[0].symbol,
                  exchange: matches[0].exchange,
                  name,
                  resolved: name,
                });
            }
          } catch {
            /* Leave unresolved names for review. */
          } finally {
            count++;
          }
        }
      }),
    );
    if (!controller.signal.aborted) process({ ...f });
  }
  const worker = useRef<Worker | null>(null);

  useEffect(
    () => () => {
      search.current?.abort();
      worker.current?.terminate();
    },
    [],
  );
  function cancel() {
    search.current?.abort();
    worker.current?.terminate();
    worker.current = null;
    wait('');
  }
  function process(input: File | FileData, opts = settings, excludedRows = skip) {
    cancel();
    if (input instanceof File || !opts.snapshot) result(undefined);
    fail('');
    wait(
      input instanceof File ? 'Reading spreadsheet…' : 'Checking transactions and replaying lots…',
    );
    const w = new Worker(new URL('./import.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.current = w;
    w.onmessage = ({ data }) => {
      if (w !== worker.current) return;
      if (data.progress != null) {
        wait('Checking transactions · ' + data.progress + '%');
        return;
      }
      cancel();
      if (data.error) {
        result(undefined);
        fail(data.error);
      }
      if (data.file) {
        select(data.file);
      }
      if (data.review) result(data.review);
    };
    w.onerror = () => {
      cancel();
      result(undefined);
      fail('Import failed. Check file size and browser memory.');
    };
    w.postMessage({
      file: input instanceof File ? input : { ...input, sheets: [] },
      options: {
        ...opts,
        b: { ...b, disclosures: undefined },
        asset,
        currency,
        format,
        skip: excludedRows,
        mapping: saved.current,
        keep,
        batch: uid(),
      },
    });
  }
  const source = file?.zerodha ? 'Zerodha EQ' : file?.sheets[file.index].name || 'Spreadsheet';
  const row = file?.rows.find((x) => x.n === edit);
  const active = review?.preview.find((r) => r.n === detail);
  const matches = (r: Review['preview'][number], k: string) =>
    !k ||
    (k === 'Auto-fixed'
      ? !!r.autoFixes.length
      : k === 'Error'
        ? ['Error', 'Conflict'].includes(r.status)
        : r.status === k);
  const count = (review?.approved.length || 0) + (review?.pending.length || 0);
  const filtered = settings.snapshot ? [] : review?.preview.filter((r) => matches(r, filter)) || [];
  const excluded = new Set(skip),
    accepted = new Set(keep);
  const blocked = review?.preview.some(
    (x) =>
      !['Excluded', 'Ready'].includes(x.status) && !(x.status === 'Warning' && accepted.has(x.n)),
  );
  const mismatch =
    !!control &&
    !!review &&
    !new D(control).toDecimalPlaces(2).eq(new D(review.summary.net).toDecimalPlaces(2));
  async function commit(next: Book) {
    wait('Saving…');
    try {
      await save(next);
      try {
        rememberListings();
      } catch {
        /* Local preferences may be unavailable. */
      }
      done();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait('');
    }
  }
  return (
    <section>
      <h2>Import transactions</h2>
      <p>
        {b.name} · Default account {settings.account} (mapped aliases take priority) · Your file is
        processed locally on this device.
      </p>
      {busy && (
        <p role="status">
          {busy}{' '}
          {busy !== 'Saving…' && (
            <button
              onClick={() => {
                cancel();
                result(undefined);
              }}
            >
              Cancel
            </button>
          )}
        </p>
      )}
      <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }} disabled={!!busy}>
        {!file ? (
          <>
            <div
              className="drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files[0]) process(e.dataTransfer.files[0]);
              }}
            >
              <UploadCloud size={32} />
              <h3>Excel & CSV supported — processed 100% locally</h3>or
              <label className="primary">
                Choose file
                <input
                  aria-label="Choose file"
                  type="file"
                  className="sr-only"
                  accept=".xlsx,.xls,.csv,.tsv,text/csv"
                  onChange={(e) => {
                    if (e.target.files?.[0]) process(e.target.files[0]);
                  }}
                />
              </label>
            </div>
            <button onClick={() => download('AXIOM-template.csv', ledgerCsv([]))}>
              Download CSV template
            </button>
            <details>
              <summary>Supported formats</summary>Excel, TSV, AXIOM CSV and Zerodha equity tradebook
              CSV. Map other CSVs manually. Use Indian, Foreign, Fund or Crypto for Asset Type. Use
              AMFI scheme codes for funds and Yahoo symbols for foreign assets. Enter standalone
              cash amounts under Price. Use original currency and dated FX. Tradebooks may omit
              charges.
            </details>
            <details open>
              <summary>Import history</summary>
              {b.batches.map((x) => (
                <div key={x.id}>
                  {x.date.slice(0, 10)} · {x.source} · {x.count}{' '}
                  {x.undone ? (
                    'Reversed'
                  ) : (
                    <>
                      <Affected b={b} id={x.id} />
                      <button
                        onClick={() => {
                          if (
                            confirm(
                              'Reverse ' +
                                x.count +
                                ' records including corrections? Subsequent sales or transfers with insufficient units will block this undo.',
                            )
                          )
                            void commit(undo(b, x.id));
                        }}
                      >
                        Undo batch
                      </button>
                    </>
                  )}
                </div>
              ))}
            </details>
          </>
        ) : (
          <>
            <footer>
              <button
                onClick={() => {
                  set(undefined);
                  result(undefined);
                }}
              >
                Change file
              </button>
              {review && <button onClick={() => result(undefined)}>Back to mapping</button>}
              {source} · {file.rows.length} rows
            </footer>

            <footer>
              {file.sheets.length > 1 && (
                <label>
                  Worksheet
                  <Select
                    label="Worksheet"
                    value={file.sheets[file.index].name}
                    list={file.sheets.map((x) => x.name)}
                    set={(v) =>
                      select(
                        normalize(
                          file.sheets,
                          file.sheets.findIndex((x) => x.name === v),
                        ),
                      )
                    }
                  />
                </label>
              )}
              {!review && (
                <label>
                  {file.uncertain ? 'Confirm header row' : 'Header row'}
                  <input
                    type="number"
                    min={1}
                    max={file.sheets[file.index].grid.length}
                    key={file.index}
                    defaultValue={file.start + 1}
                    onBlur={(e) => {
                      const n = +e.target.value - 1;
                      if (file.sheets[file.index].grid[n] && (file.uncertain || n !== file.start))
                        select(normalize(file.sheets, file.index, n));
                    }}
                  />
                </label>
              )}
              <label>
                Document type
                <Select
                  label="Document type"
                  list={documents}
                  value={settings.document}
                  set={(document) => {
                    const snapshot = document !== documents[1];
                    change({
                      document,
                      snapshot,
                      fund: document === documents[3],
                      statement: snapshot
                        ? settings.statement || file.detectedStatementDate || today()
                        : '',
                    });
                  }}
                />
              </label>
              {settings.document === documents[0] && (
                <strong>Confirm the document type before continuing</strong>
              )}
              <label>
                Import mode
                <Select
                  label="Import mode"
                  list={['Transactions', 'Holdings snapshot', 'Fund Portfolio']}
                  value={
                    settings.fund
                      ? 'Fund Portfolio'
                      : settings.snapshot
                        ? 'Holdings snapshot'
                        : 'Transactions'
                  }
                  set={(v) =>
                    change({
                      fund: v === 'Fund Portfolio',
                      snapshot: v !== 'Transactions',
                      statement: v === 'Transactions' ? '' : file.detectedStatementDate || today(),
                    })
                  }
                />
              </label>
              <label>
                Broker account
                <Select
                  label="Broker account"
                  list={b.accounts}
                  value={settings.account}
                  set={(account) => change({ account })}
                />
              </label>
              {!settings.snapshot && (
                <label>
                  Default date
                  <input
                    type="date"
                    value={settings.statement}
                    onChange={(e) => change({ statement: e.target.value })}
                  />
                </label>
              )}
              {asset === 'Indian' && (
                <label>
                  Preferred exchange
                  <Select
                    label="Use verified listing"
                    list={['', 'NSE', 'BSE']}
                    value={settings.exchange}
                    set={(exchange) => change({ exchange })}
                  />
                </label>
              )}
              <span>Personal account · {b.name}</span>
              {settings.snapshot ? (
                <>
                  <label>
                    Statement date
                    <input
                      type="date"
                      value={settings.statement}
                      onChange={(e) => change({ statement: e.target.value })}
                    />
                  </label>
                  {!file.detectedStatementDate && settings.statement === today() && (
                    <small>No statement date found · today suggested</small>
                  )}
                  <label>
                    Market value ×
                    <Select
                      label="Multiplier"
                      list={['1', '1000', '100000', '1000000', '10000000', '1000000000']}
                      value={String(settings.scale)}
                      set={(v) => change({ scale: +v })}
                    />
                  </label>
                </>
              ) : (
                <label>
                  Default action
                  <Select
                    label="No default"
                    list={['', ...types]}
                    value={settings.defaultAction}
                    set={(defaultAction) => change({ defaultAction })}
                  />
                </label>
              )}
            </footer>
            {review && !dismiss && review.preview.some((r) => r.autoFixes.length > 0) && (
              <footer>
                {review.preview.filter((r) => r.autoFixes.length).length} rows auto-repaired ·
                Header row {file.start + 1}{' '}
                {file.detectedStatementDate && ' · Statement date extracted'} ·
                {!settings.snapshot && 'Missing charges assumed zero'}
                {settings.snapshot ? (
                  <details>
                    <summary>Review fixes</summary>
                    {review.preview
                      .filter((r) => r.autoFixes.length)
                      .map((r) => (
                        <p key={r.n}>
                          Row {r.n} · {r.autoFixes.join(' · ')}
                        </p>
                      ))}
                  </details>
                ) : (
                  <button onClick={() => choose('Auto-fixed')}>Review fixes</button>
                )}
                <button onClick={() => hide(true)}>Dismiss</button>
              </footer>
            )}
            {!settings.snapshot &&
              review &&
              file.map.symbol &&
              (asset === 'Indian' || asset === 'Foreign') && (
                <button onClick={() => void resolve(file)}>Resolve symbols</button>
              )}
            {active && (
              <Dialog title={'Row ' + active.n} close={() => show(undefined)} drawer>
                {[...active.issues, ...active.autoFixes].map((v, i) => (
                  <p key={i}>{v}</p>
                ))}
              </Dialog>
            )}
            {row && (
              <Dialog
                title={'Correct row ' + row.n}
                drawer
                close={() => {
                  fix(undefined);
                  process(file);
                }}
              >
                <div className="pair">
                  {Object.entries({ ...fields, ...extra })
                    .filter(
                      ([k]) =>
                        file.map[k] !== undefined ||
                        [
                          'date',
                          'symbol',
                          'exchange',
                          'qty',
                          'currency',
                          'account',
                          'fx',
                          ...(settings.snapshot ? ['avg'] : ['type', 'price']),
                        ].includes(k),
                    )
                    .map(([k, label]) => (
                      <label key={k}>
                        {label}
                        <input
                          value={row.edits[k] ?? row.cells[+file.map[k]] ?? ''}
                          onChange={(e) => {
                            previous.current = null;
                            row.edits[k] = e.target.value;
                            if (k === 'symbol' || k === 'exchange') {
                              delete row.edits.resolved;
                              delete row.edits.bulk;
                            }
                            set({ ...file });
                          }}
                        />
                      </label>
                    ))}
                </div>
                <button
                  onClick={() => {
                    previous.current = null;
                    row.edits = {};
                    set({ ...file });
                  }}
                >
                  Reset row
                </button>
                <button
                  className="primary"
                  onClick={() => {
                    fix(undefined);
                    process(file);
                  }}
                >
                  Recheck correction
                </button>
              </Dialog>
            )}
            {!review ? (
              <>
                <h3>Map columns</h3>
                <p>
                  {settings.snapshot
                    ? 'Map acquisition cost separately from market price and market value. Unknown costs remain outside performance.'
                    : 'Use the price per unit for trades. For cash movements, map the full amount to Price.'}
                </p>
                <footer>
                  <Select label="Dates" value={format} set={date} list={['Auto', 'DMY', 'MDY']} />
                  <Select
                    label="Asset"
                    list={assets}
                    value={asset}
                    set={(v) => kind(v as Tx['asset'])}
                  />
                  <label>
                    Currency
                    <input value={currency} onChange={(e) => cc(e.target.value.toUpperCase())} />
                  </label>
                  {b.mapping && (
                    <button onClick={() => set({ ...file, map: b.mapping! })}>
                      Use saved mapping
                    </button>
                  )}
                </footer>
                <div className="pair">
                  {Object.entries({ ...fields, ...extra }).map(([k, label]) => (
                    <label key={k}>
                      {label}
                      <select
                        value={file.map[k] ?? ''}
                        onChange={(e) => {
                          const map = { ...file.map };
                          if (e.target.value) map[k] = e.target.value;
                          else delete map[k];
                          set({ ...file, map });
                        }}
                      >
                        <option value="">Ignore / default</option>
                        {file.header.map((h, i) => (
                          <option key={i} value={i}>
                            {h} · {file.rows[0]?.cells[i]}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                <footer>
                  <label>
                    <input type="checkbox" checked={remember} onChange={() => saveMap(!remember)} />{' '}
                    Save mapping
                  </label>
                  <button
                    className="primary"
                    disabled={settings.document === documents[0]}
                    onClick={() => process(file)}
                  >
                    Validate & preview
                  </button>
                </footer>
              </>
            ) : (
              <>
                {settings.snapshot && review.analysis ? (
                  <HoldingsReview
                    key={String(settings.fund)}
                    review={review}
                    name={file.title}
                    currency={file.reporting || currency}
                    date={settings.statement}
                    fund={settings.fund}
                    act={bulk}
                    canUndo={!!previous.current}
                    edit={fix}
                    search={(ids) => void resolve(file, new Set(ids))}
                    ready={
                      !!count &&
                      !review.error &&
                      settings.document !== documents[0] &&
                      review.preview.filter((x) => x.status === 'Ready').length === count
                    }
                    personal={() => {
                      if (
                        confirm(
                          'Add ' +
                            count +
                            ' opening positions to ' +
                            b.name +
                            '? ' +
                            review.pending.length +
                            ' have unknown costs.',
                        )
                      ) {
                        void commit({
                          ...commitBatch(b, review, source),
                          mapping: remember ? file.map : b.mapping,
                        });
                      }
                    }}
                    save={(d) => {
                      void commit({ ...b, disclosures: [...(b.disclosures || []), d] });
                    }}
                  />
                ) : (
                  <>
                    <footer>
                      {['', 'Ready', 'Warning', 'Error', 'Excluded', 'Duplicate', 'Auto-fixed'].map(
                        (k) => (
                          <button
                            key={k}
                            className={filter === k ? 'primary' : ''}
                            onClick={() => choose(k)}
                          >
                            {k === 'Warning' ? 'Needs Review' : k || 'All'}{' '}
                            {review.preview.filter((x) => matches(x, k)).length}
                          </button>
                        ),
                      )}
                    </footer>
                    <button
                      onClick={() =>
                        download(
                          'exceptions.csv',
                          csv([
                            ['Row', 'Status', 'Issue'],
                            ...review.preview
                              .filter((x) => x.status !== 'Ready')
                              .map((x) => [x.n, x.status, x.issue]),
                          ]),
                        )
                      }
                    >
                      Export exceptions
                    </button>
                    {filter && filter !== 'Excluded' && (
                      <button
                        onClick={() =>
                          exclude([...new Set([...skip, ...filtered.map((r) => r.n)])])
                        }
                      >
                        Exclude filtered rows
                      </button>
                    )}
                    <Paged
                      key={filter}
                      items={filtered}
                      render={(items) => (
                        <div className="scroll import-preview">
                          <table>
                            <thead>
                              <tr>
                                {[
                                  'Row',
                                  'Status',
                                  'Date',
                                  'Symbol',
                                  'Action',
                                  'Qty',
                                  'Currency',
                                  'Price',
                                  'Charges',
                                  'Net',
                                  'Review',
                                ].map((k) => (
                                  <th key={k}>{k}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {items.map((r) => (
                                <tr key={r.n}>
                                  <td>
                                    <button onClick={() => fix(r.n)}>{r.n} · Edit</button>
                                  </td>
                                  <td>
                                    <span className={'import-pill ' + r.status}>
                                      {r.status === 'Warning'
                                        ? 'Needs Review'
                                        : r.status === 'Conflict'
                                          ? 'Error'
                                          : r.status}
                                    </span>
                                    {r.autoFixes.length > 0 && (
                                      <button className="import-pill" onClick={() => show(r.n)}>
                                        ⚒ Auto-fixed
                                      </button>
                                    )}
                                    {r.issue && (
                                      <button title={r.issues.join('\n')} onClick={() => show(r.n)}>
                                        {r.issue}
                                        {r.issues.length > 1
                                          ? ' (+' + (r.issues.length - 1) + ')'
                                          : ''}
                                      </button>
                                    )}
                                  </td>
                                  {[
                                    r.date,
                                    r.symbol,
                                    r.type,
                                    r.qty,
                                    r.currency,
                                    r.price,
                                    r.fee,
                                    r.amount,
                                  ].map((x, i) => (
                                    <td
                                      data-label={
                                        [
                                          'Date',
                                          'Symbol',
                                          'Action',
                                          'Qty',
                                          'Currency',
                                          'Price',
                                          'Charges',
                                          'Net',
                                        ][i]
                                      }
                                      key={i}
                                    >
                                      {x
                                        ? [3, 5, 6, 7].includes(i) && Number.isFinite(+x)
                                          ? Number(x).toLocaleString('en-IN', {
                                              minimumFractionDigits: i === 3 ? 0 : 2,
                                              maximumFractionDigits: 12,
                                            })
                                          : x
                                        : '—'}
                                      {i === 5 && r.reference && (
                                        <small>
                                          {' '}
                                          · Ref{' '}
                                          {Number(r.reference).toLocaleString('en-IN', {
                                            maximumFractionDigits: 8,
                                          })}
                                        </small>
                                      )}
                                    </td>
                                  ))}
                                  <td>
                                    <button
                                      disabled={!!r.reason}
                                      onClick={() =>
                                        exclude(
                                          skip.includes(r.n)
                                            ? skip.filter((n) => n !== r.n)
                                            : skip.concat(r.n),
                                        )
                                      }
                                    >
                                      {r.reason
                                        ? 'Source exclusion'
                                        : skip.includes(r.n)
                                          ? 'Include'
                                          : 'Exclude'}
                                    </button>
                                    {r.status === 'Warning' && (
                                      <button
                                        onClick={() =>
                                          allow(
                                            accepted.has(r.n)
                                              ? keep.filter((n) => n !== r.n)
                                              : keep.concat(r.n),
                                          )
                                        }
                                      >
                                        {accepted.has(r.n) ? 'Separate fill ✓' : 'Keep both'}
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
                    <button onClick={() => process(file)}>Recheck selections</button>
                    <h3>Internal validation · {b.base}</h3>
                    <p>Recheck after changing selections. No independent statement supplied.</p>
                    <div className="stats">
                      {Object.entries(review.summary).map(([k, v]) => (
                        <div key={k}>
                          {k}
                          <b>{v}</b>
                        </div>
                      ))}
                    </div>
                    <label>
                      Optional signed net control total
                      <input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        value={control}
                        onChange={(e) => total(e.target.value)}
                      />
                    </label>
                    {control && (
                      <p>
                        {mismatch ? 'Control total differs' : 'Net total agrees within rounding'}
                      </p>
                    )}
                    <details>
                      <summary>Projected balances</summary>
                      <Paged
                        items={review.projected}
                        render={(items) => items.map((v, i) => <p key={i}>{v.join(' · ')}</p>)}
                      />
                    </details>
                    <p role="alert">
                      {review.error || (blocked ? 'Resolve or exclude outstanding issues.' : '')}
                    </p>
                    <button
                      className="primary"
                      disabled={
                        !!edit ||
                        !!review.error ||
                        blocked ||
                        mismatch ||
                        !count ||
                        review.preview.some(
                          (r) => !r.reason && (r.status === 'Excluded') !== excluded.has(r.n),
                        ) ||
                        count !==
                          review.preview.filter(
                            (r) =>
                              r.status === 'Ready' || (r.status === 'Warning' && accepted.has(r.n)),
                          ).length
                      }
                      onClick={() => {
                        if (
                          confirm(
                            'Import ' +
                              count +
                              ' transactions with ' +
                              review.preview.filter((r) => r.status === 'Warning').length +
                              ' warnings?',
                          )
                        )
                          void commit({
                            ...commitBatch(b, review, source),
                            mapping: remember ? file.map : b.mapping,
                          });
                      }}
                    >
                      Confirm import · {count}
                    </button>
                  </>
                )}
              </>
            )}
          </>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
