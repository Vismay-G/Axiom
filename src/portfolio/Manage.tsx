import { useState } from 'react';
import { book, now, today, type Book, type State } from './model';
import { currency } from './engine';
import { restore, seal, unseal } from './backup';
import { download, Select } from './ui';
export function Manage({
  s,
  b,
  save,
  mode,
  close,
}: {
  s: State;
  b: Book;
  save: (s: State) => Promise<void>;
  mode: string;
  close: () => void;
}) {
  const [name, set] = useState(''),
    [base, cc] = useState('INR'),
    [pass, pw] = useState(''),
    [preview, show] = useState<Book[]>([]),
    [idx, select] = useState(0),
    [how, method] = useState('New'),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [picked, pick] = useState([b.id]),
    [file, choose] = useState<File>();
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail('');
    try {
      await fn();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function update(books: Book[], active = s.active) {
    if (!books.some((x) => !x.archived && x.id === active)) {
      if (!books.some((x) => !x.archived)) books = books.concat(book());
      active = books.find((x) => !x.archived)!.id;
    }
    await save({ ...s, books, active });
    close();
  }
  function patch(x: Book, p: Partial<Book>) {
    void run(() =>
      update(
        s.books.map((y) => (y === x ? { ...x, ...p, updated: now(), changes: x.changes + 1 } : y)),
      ),
    );
  }
  const password = (
    <label>
      Backup password
      <input
        type="password"
        autoComplete="new-password"
        value={pass}
        onChange={(e) => pw(e.target.value)}
      />
    </label>
  );
  const alias = name.trim();
  return (
    <fieldset disabled={busy}>
      <p>
        Stored only in this browser. Clearing storage can erase your history. No automatic sync.
        Save backups regularly and transfer the file to restore on a different device.
      </p>
      {mode === 'Backup portfolio' ? (
        <>
          {s.books.map((x) => (
            <label key={x.id}>
              <input
                type="checkbox"
                checked={picked.includes(x.id)}
                onChange={(e) =>
                  pick(e.target.checked ? picked.concat(x.id) : picked.filter((id) => id !== x.id))
                }
              />{' '}
              {x.name}
            </label>
          ))}
          <button onClick={() => pick(s.books.map((x) => x.id))}>Select all</button>
          {password}
          <p>Use 10+ characters. Lost passwords cannot be recovered.</p>
          <button
            className="primary"
            disabled={!picked.length}
            onClick={() =>
              run(async () => {
                const stamp = now();
                const books = s.books.map((x) =>
                  picked.includes(x.id) ? { ...x, backup: stamp, changes: 0, dismissed: false } : x,
                );
                const blob = await seal(
                  books.filter((x) => picked.includes(x.id)),
                  pass,
                );
                download('AXIOM-Portfolio-' + today() + '.axiom', blob);
                if (confirm('Confirm the encrypted file was saved to record this backup.'))
                  await update(books);
              })
            }
          >
            Download encrypted backup
          </button>
        </>
      ) : mode === 'Restore backup' ? (
        <>
          <input
            type="file"
            accept=".axiom"
            onChange={(e) => {
              choose(e.target.files?.[0]);
              show([]);
            }}
          />
          {password}
          <button
            disabled={!file}
            onClick={() =>
              run(async () => {
                try {
                  show(await unseal(file!, pass));
                  select(0);
                } catch {
                  throw Error(
                    'Invalid password, damaged file or unsupported backup. No records changed.',
                  );
                }
              })
            }
          >
            Verify & preview
          </button>
          {preview.length > 0 && (
            <>
              <select aria-label="Portfolio to restore" onChange={(e) => select(+e.target.value)}>
                {preview.map((x, i) => (
                  <option key={i} value={i}>
                    {x.name} · {x.rows.length} entries
                  </option>
                ))}
              </select>
              <Select
                label="Restore as"
                value={how}
                list={['New', 'Merge', 'Replace']}
                set={method}
              />
              <button
                className="primary"
                onClick={() =>
                  run(async () => {
                    if (
                      how === 'Replace' &&
                      !confirm('Replace the matching portfolio and discard all local changes?')
                    )
                      return;
                    const list = restore(s.books, preview[idx], how);
                    await update(list, how === 'New' ? list.at(-1)!.id : preview[idx].id);
                  })
                }
              >
                Restore portfolio
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <h3>
            {b.name} · {b.base}
          </h3>
          <p>Accounts · {b.accounts.join(', ')}</p>
          <label>
            <input type="checkbox" checked={b.cash} onChange={() => patch(b, { cash: !b.cash })} />{' '}
            Complete cash ledger
          </label>
          <p>
            Only enable with complete deposits, withdrawals and income. Cash uses trade dates and is
            held in the reporting currency.
          </p>
          <label>
            New name or broker alias
            <input value={name} onChange={(e) => set(e.target.value)} />
          </label>
          <footer>
            <button
              disabled={!alias || b.accounts.includes(alias)}
              onClick={() => patch(b, { accounts: b.accounts.concat(alias) })}
            >
              Add account
            </button>
            <button disabled={!alias} onClick={() => patch(b, { name: alias })}>
              Rename portfolio
            </button>
          </footer>
          <label>
            New portfolio currency
            <input value={base} onChange={(e) => cc(e.target.value.toUpperCase())} />
          </label>
          <button
            className="primary"
            disabled={!alias || !currency(base)}
            onClick={() => {
              const x = book(alias, base);
              void run(() => update(s.books.concat(x), x.id));
            }}
          >
            Create portfolio
          </button>
          {s.books.map((x) => (
            <footer key={x.id}>
              {x.name}
              <button onClick={() => patch(x, { archived: !x.archived })}>
                {x.archived ? 'Unarchive' : 'Archive'}
              </button>
              <button
                onClick={() => {
                  if (confirm('Permanently delete ' + x.name + ' and its entire history?'))
                    void run(() => update(s.books.filter((z) => z !== x)));
                }}
              >
                Delete
              </button>
            </footer>
          ))}
        </>
      )}
      {busy && <p>Working…</p>}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
