import { report } from './report';
import type { Markets } from './markets';
import { useState } from 'react';
import { D, uid, type Book } from './model';
import { replay, sum, validate } from './engine';
import { mask } from './statements';
import type { Save } from './ui';
import { Editor } from './Import';
type Props = {
  markets?: Markets;
  b: Book;
  account: string;
  save: Save;
  done: () => void;
};
type Item = { id: string; file: File; status?: string; staged?: Book };
function impact(b: Book, markets: Markets = {}) {
  const r = report(b, '', markets),
    open = r.open;
  return [
    open.length,
    sum(open.map((h) => h.cost)).toFixed(2),
    r.cash?.toFixed(2) ?? 'Unavailable',
    b.pending?.length || 0,
    r.value?.toFixed(2) ?? 'Missing prices or FX',
  ];
}
export function Import(props: Props) {
  const [queue, set] = useState<Item[]>([]),
    [active, select] = useState(''),
    [error, fail] = useState(''),
    [saving, wait] = useState(false);
  const b = props.b;
  function add(files: FileList) {
    const items = Array.from(files, (file) => ({ file, id: uid() }));
    if (items.length) {
      set((q) => q.concat(items));
      select(items[0].id);
    }
  }
  if (!queue.length) return <Editor {...props} add={add} />;
  const staged = queue.filter((x) => x.staged);
  const current = staged.at(-1)?.staged || b;
  const ready = staged.length === queue.length;
  function remove(i: number, retry = false) {
    const next = queue.flatMap((x, j) =>
      j < i || (!queue[i].staged && i !== j)
        ? [x]
        : j === i && !retry
          ? []
          : [{ id: uid(), file: x.file }],
    );
    set(next);
    select(next.find((x) => !x.staged)?.id || '');
    fail('');
  }
  async function finish() {
    wait(true);
    try {
      replay(current);
      for (const t of current.pending || []) validate(t, current, true);
      await props.save(current);
      props.done();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const before = ready ? impact(b, props.markets) : [],
    after = ready ? impact(current, props.markets) : [];
  return (
    <section style={{ overflowWrap: 'anywhere' }}>
      <h2>
        Statement imports · {staged.length} / {queue.length} staged
      </h2>
      <p>
        Stage files in order. Editing a staged file resets later reviews. Nothing is saved until
        final confirmation.
      </p>
      {queue.map((x, i) => (
        <footer key={x.id}>
          <button
            disabled={!!x.staged || saving}
            className={active === x.id ? 'primary' : ''}
            onClick={() => select(x.id)}
          >
            {mask(x.file.name)}
          </button>
          <span>
            {x.staged ? 'Staged · ' : ''}
            {x.status || 'Detecting…'}
          </span>
          <button disabled={saving} onClick={() => remove(i, true)}>
            {x.staged ? 'Edit' : 'Retry'}
          </button>
          <button disabled={saving} onClick={() => remove(i)}>
            Remove
          </button>
        </footer>
      ))}
      <label>
        Add files{' '}
        <input
          style={{ maxWidth: '100%' }}
          type="file"
          multiple
          accept=".pdf,.csv,.tsv,.xls,.xlsx"
          onChange={(e) => {
            if (e.target.files) add(e.target.files);
            e.target.value = '';
          }}
        />
      </label>
      {queue.map(
        (x, i) =>
          !x.staged && (
            <div key={x.id} hidden={active !== x.id}>
              <Editor
                {...props}
                b={current}
                initial={x.file}
                visible={x.id === active}
                enabled={i === staged.length}
                add={add}
                remove={() => remove(i)}
                report={(status) =>
                  set((q) => q.map((v) => (v.id === x.id ? { ...v, status } : v)))
                }
                save={async (next) => {
                  if (i !== staged.length) throw Error('Stage preceding files first.');
                  set((q) => q.map((v) => (v.id === x.id ? { ...v, staged: next } : v)));
                  select(queue[i + 1]?.id || '');
                }}
                done={() => {}}
              />
            </div>
          ),
      )}
      {ready && (
        <>
          <h3>Before → After · {b.base}</h3>
          {['Holdings', 'Invested capital (known)', 'Cash', 'Unknown basis', 'Portfolio value'].map(
            (k, i) => (
              <p key={k}>
                {k} · {before[i]} → {after[i]}
              </p>
            ),
          )}
          <p>Change in known basis · {new D(after[1]).minus(before[1]).toFixed(2)}</p>
          <button className="primary" disabled={saving} onClick={() => void finish()}>
            Confirm import · {queue.length} {queue.length === 1 ? 'file' : 'files'}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
