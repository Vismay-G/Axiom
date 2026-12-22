import { useEffect, useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { assets, undo, uid, D, type Book, type Tx } from './model';
import { fields, keys, csv, ledgerCsv, commitBatch, type FileData, type Review } from './csv';
import { Paged, Select, download, type Save } from './ui';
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
  const worker = useRef<Worker | null>(null);
  const editor = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (edit) editor.current?.focus();
  }, [edit]);
  useEffect(() => () => worker.current?.terminate(), []);
  function cancel() {
    worker.current?.terminate();
    wait('');
  }
  function process(input: File | FileData) {
    cancel();
    fail('');
    wait(input instanceof File ? 'Reading CSV…' : 'Checking transactions and replaying lots…');
    const w = new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    w.onmessage = ({ data }) => {
      if (data.progress != null) {
        wait('Checking transactions · ' + data.progress + '%');
        return;
      }
      cancel();
      if (data.error) fail(data.error);
      if (data.file) {
        fix(undefined);
        total('');
        set(data.file);
        result(undefined);
        exclude([]);
        allow([]);
        choose('');
      }
      if (data.review) result(data.review);
    };
    w.onerror = () => {
      cancel();
      fail('Import failed. Check file size and browser memory.');
    };
    w.postMessage({
      file: input,
      options: {
        account: account || b.accounts[0],
        b,
        asset,
        currency,
        format,
        skip,
        keep,
        batch: uid(),
      },
    });
  }
  const source = file?.zerodha ? 'Zerodha EQ' : 'Mapped CSV';
  const row = file?.rows.find((x) => x.n === edit);
  const filtered = review?.preview.filter((r) => !filter || r.status === filter) || [];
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
        {b.name} · Default account {account || b.accounts[0]} (mapped aliases take priority) · Your
        file is processed locally on this device.
      </p>
      {busy ? (
        <p role="status">
          {busy} {busy !== 'Saving…' && <button onClick={cancel}>Cancel</button>}
        </p>
      ) : !file ? (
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
            <h3>Drop your transaction file here</h3>or
            <label className="primary">
              Choose CSV file
              <input
                aria-label="Choose CSV file"
                type="file"
                className="sr-only"
                accept=".csv,.tsv,text/csv"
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
            <summary>Supported formats</summary>AXIOM CSV and Zerodha equity tradebook CSV. Map
            other CSVs manually. Use Indian, Foreign, Fund or Crypto for Asset Type. Use AMFI scheme
            codes for funds and Yahoo symbols for foreign assets. Enter standalone cash amounts
            under Price. Use original currency and dated FX. Tradebooks may omit charges.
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
          {!review ? (
            <>
              <h3>Map columns</h3>
              <p>
                Use the price per unit for trades. For cash movements, map the full amount to Price.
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
                {keys.map((k) => (
                  <label key={k}>
                    {fields[k]}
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
                <button className="primary" onClick={() => process(file)}>
                  Validate & preview
                </button>
              </footer>
            </>
          ) : (
            <>
              <footer>
                {['', 'Ready', 'Duplicate', 'Warning', 'Error', 'Conflict', 'Excluded'].map((k) => (
                  <button
                    key={k}
                    className={filter === k ? 'primary' : ''}
                    onClick={() => choose(k)}
                  >
                    {k || 'All'} {review.preview.filter((x) => !k || x.status === k).length}
                  </button>
                ))}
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
                  onClick={() => exclude([...new Set([...skip, ...filtered.map((r) => r.n)])])}
                >
                  Exclude filtered rows
                </button>
              )}
              {row && (
                <>
                  <h3 ref={editor} tabIndex={-1} style={{ scrollMarginTop: 120 }}>
                    Correct row {row.n}
                  </h3>
                  <div className="pair">
                    {file.header.map((h, i) => (
                      <label key={i}>
                        {h}
                        <input
                          value={row.cells[i] || ''}
                          onChange={(e) => {
                            row.cells[i] = e.target.value;
                            set({ ...file });
                          }}
                        />
                      </label>
                    ))}
                  </div>
                  <button
                    onClick={() => {
                      fix(undefined);
                      process(file);
                    }}
                  >
                    Recheck correction
                  </button>
                </>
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
                              {r.status} {r.issue}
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
                                {x}
                              </td>
                            ))}
                            <td>
                              <button
                                onClick={() =>
                                  exclude(
                                    skip.includes(r.n)
                                      ? skip.filter((n) => n !== r.n)
                                      : skip.concat(r.n),
                                  )
                                }
                              >
                                {skip.includes(r.n) ? 'Include' : 'Exclude'}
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
                <p>{mismatch ? 'Control total differs' : 'Net total agrees within rounding'}</p>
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
                  !review.approved.length ||
                  review.preview.some((r) => (r.status === 'Excluded') !== excluded.has(r.n)) ||
                  review.approved.length !==
                    review.preview.filter(
                      (r) => r.status === 'Ready' || (r.status === 'Warning' && accepted.has(r.n)),
                    ).length
                }
                onClick={() => {
                  if (
                    confirm(
                      'Import ' +
                        review.approved.length +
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
                Confirm import · {review.approved.length}
              </button>
            </>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
