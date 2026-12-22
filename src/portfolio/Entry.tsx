import { useState, useMemo } from 'react';
import {
  fees,
  key,
  types,
  assets,
  revise,
  blank,
  action,
  transfer,
  security,
  uid,
  now,
  type Tx,
  type Book,
} from './model';
import { amounts, fingerprints } from './engine';
import { Select, type Save } from './ui';
import { fields } from './csv';
type Hit = { symbol: string; name: string; exchange: string; schemeCode?: string };
export function Entry({
  b,
  initial,
  onNext,
  save,
  close,
}: {
  b: Book;
  initial: Tx;
  onNext: (t: Tx) => void;
  save: Save;
  close: () => void;
}) {
  const [t, set] = useState(initial),
    [error, fail] = useState(''),
    [hits, show] = useState<Hit[]>([]),
    [busy, wait] = useState(false);
  const existing = b.rows.find((x) => x.id === t.id);
  const editing = !!existing;
  const instruments = useMemo(
    () => new Map(b.rows.filter((x) => x.symbol && !x.void).map((x) => [key(x), x])),
    [b.rows],
  );
  function instrument(x: Tx) {
    const { asset, symbol, exchange, isin, name, sector, currency } = x;
    patch({ asset, symbol, exchange, isin, name, sector, currency, fx: '' });
  }
  const patch = (p: Partial<Tx>) => set({ ...t, ...p });
  const sec = security(t),
    symbol = sec || transfer(t) || ['DIVIDEND', 'INTEREST', 'FEES', 'TAXES'].includes(t.type);
  const a = (() => {
    try {
      return amounts(t, b.base);
    } catch {
      return null;
    }
  })();
  function input(k: keyof typeof fields, label: string = fields[k], kind = 'text') {
    return (
      <label>
        {label}
        <input
          type={kind === 'decimal' ? 'text' : kind}
          inputMode={kind === 'decimal' ? 'decimal' : undefined}
          value={t[k]}
          onChange={(e) =>
            patch({
              [k]: ['symbol', 'exchange', 'isin', 'currency'].includes(k)
                ? e.target.value.toUpperCase()
                : e.target.value,
              ...(k === 'symbol' ? { isin: '', name: '', sector: '' } : {}),
              ...(k === 'currency' || k === 'date' ? { fx: '' } : {}),
            })
          }
        />
      </label>
    );
  }
  async function search() {
    if (!t.symbol.trim() || /^[A-Z]{5}\d{4}[A-Z]$/.test(t.symbol.trim())) return;
    try {
      const fund = t.asset === 'Fund';
      const res = await fetch(
        (fund
          ? '/api/mf?q='
          : '/api/search?scope=' +
            { Indian: 'in', Foreign: 'global', Crypto: 'crypto', Fund: 'mf' }[t.asset] +
            '&q=') + encodeURIComponent(t.symbol),
      );
      const json = await res.json();
      const found: Hit[] = fund ? json.items.filter((x: Hit) => x.schemeCode) : json.quotes;
      show(found);
      fail(found.length ? '' : 'No matches. Enter the identifier manually.');
    } catch {
      fail('Search unavailable. Enter the identifier manually.');
    }
  }
  async function submit(again: boolean) {
    wait(true);
    try {
      if (existing && (existing.modified !== initial.modified || existing.void))
        throw Error('This entry changed in another tab. Reopen it before editing.');
      const clean = { ...t, symbol: t.symbol.trim(), ref: t.ref.trim() };
      const match = [...instruments.values()].find(
        (x) =>
          x.symbol === clean.symbol &&
          x.exchange === clean.exchange &&
          x.asset === clean.asset &&
          x.currency === clean.currency,
      );
      if (match && !clean.isin && match.isin)
        throw Error('Select the existing instrument to use its ISIN, or enter a distinct ISIN.');
      if (match && key(match) === key(clean)) {
        clean.name ||= match.name;
        clean.sector ||= match.sector;
      }
      const next = editing ? revise(existing, clean) : clean;
      const fingerprint = fingerprints(next).trade;
      if (
        !next.ref &&
        b.rows.some((r) => !r.void && r.id !== next.id && fingerprints(r).trade === fingerprint) &&
        !confirm('Similar execution exists. Record a separate fill?')
      )
        return;
      await save({
        ...b,
        rows: editing ? b.rows.map((x) => (x.id === next.id ? next : x)) : b.rows.concat(next),
      });
      if (again) {
        onNext({
          ...clean,
          id: uid(),
          created: now(),
          ref: '',
          notes: '',
          time: '',
          ...Object.fromEntries(fees.map((k) => [k, ''])),
        });
      } else close();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit(false);
      }}
    >
      <p>
        {b.name} · {b.base}
      </p>
      <div className="pair">
        <label>
          Transaction type
          <Select
            label="Type"
            value={t.type}
            list={types}
            set={(v) => {
              show([]);
              set({
                ...blank(t.account, b.base),
                ...(!['DEPOSIT', 'WITHDRAWAL', 'FEES', 'TAXES', 'INTEREST'].includes(v)
                  ? {
                      asset: t.asset,
                      symbol: t.symbol,
                      exchange: t.exchange,
                      isin: t.isin,
                      currency: t.currency,
                      name: t.name,
                      sector: t.sector,
                    }
                  : {}),
                id: t.id,
                created: t.created,
                date: t.date,
                type: v as Tx['type'],
              });
            }}
          />
        </label>
        <label>
          Broker account
          <Select
            label="Account"
            value={t.account}
            list={b.accounts}
            set={(account) => patch({ account })}
          />
        </label>
        {transfer(t) && (
          <label>
            Other account
            <Select
              label="Select account"
              list={['', ...b.accounts.filter((x) => x !== t.account)]}
              value={t.peer}
              set={(peer) => patch({ peer })}
            />
          </label>
        )}
        {symbol && (
          <>
            {!!instruments.size && (
              <label className="wide">
                Existing instrument
                <select
                  value={instruments.has(key(t)) ? key(t) : ''}
                  onChange={(e) => {
                    const x = instruments.get(e.target.value);
                    if (x) instrument(x);
                  }}
                >
                  <option value="">Enter below</option>
                  {[...instruments].map(([id, x]) => (
                    <option key={id} value={id}>
                      {x.symbol} · {x.exchange} · {x.name || x.isin}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Asset class
              <Select
                label="Asset class"
                list={assets}
                value={t.asset}
                set={(v) => {
                  const asset = v as Tx['asset'];
                  show([]);
                  patch({
                    asset,
                    exchange: { Indian: 'NSE', Foreign: 'NASDAQ', Crypto: 'CRYPTO', Fund: 'AMFI' }[
                      asset
                    ],
                    currency: ['Indian', 'Fund'].includes(v) ? 'INR' : 'USD',
                    symbol: '',
                    isin: '',
                    name: '',
                    fx: '',
                  });
                }}
              />
            </label>
            {input('symbol', t.asset === 'Fund' ? 'AMFI scheme code' : 'Symbol')}
            <button type="button" onClick={search}>
              Search markets
            </button>
            {input('exchange')}
            {hits.map((x) => (
              <button
                className="wide"
                type="button"
                key={x.symbol}
                onClick={() => {
                  patch({
                    symbol: x.schemeCode || x.symbol,
                    name: x.name,
                    isin: '',
                    sector: '',
                    exchange: x.schemeCode ? 'AMFI' : x.exchange,
                  });
                  show([]);
                }}
              >
                {x.name} · {x.symbol}
              </button>
            ))}
          </>
        )}
        {input('date', 'Transaction date', 'date')}
        {sec &&
          input(
            'qty',
            t.type === 'STOCK_SPLIT'
              ? 'New units per old unit'
              : t.type === 'BONUS'
                ? 'Additional units'
                : 'Quantity',
            'decimal',
          )}
        {!action(t) &&
          !(transfer(t) && t.symbol) &&
          input('price', sec ? 'Price per unit' : 'Amount', 'decimal')}
        {input('currency')}
        {t.currency !== b.base &&
          !action(t) &&
          !(transfer(t) && t.symbol) &&
          input('fx', b.base + ' per ' + t.currency + ' on date', 'decimal')}
      </div>
      {transfer(t) && <p>Leave symbol blank to move cash. Both sides are recorded together.</p>}
      {t.type === 'OPENING_BALANCE' && (
        <p>Enter security units and known basis. XIRR is unavailable for incomplete histories.</p>
      )}
      {!action(t) && !transfer(t) && (
        <details>
          <summary>Detailed charges</summary>
          <div className="pair">
            {fees.map((k) => (
              <div key={k}>
                {input(k, k === 'taxes' ? 'Taxes / withholding' : fields[k], 'decimal')}
              </div>
            ))}
          </div>
        </details>
      )}
      <details>
        <summary>Execution & instrument details</summary>
        <div className="pair">
          {input('time', 'Time', 'time')}
          {input('settlement', 'Settlement', 'date')}
          {input('ref', 'Execution ID')}
          {symbol && (
            <>
              {input('isin')}
              {input('sector')}
              {input('name', 'Name / plan')}
            </>
          )}
        </div>
      </details>
      {input('notes')}
      <div className="summary">
        {t.type} {t.qty} {t.symbol} · {t.currency}
        <br />
        Gross {a?.gross.toString()} · Charges {a?.charges.toString()} ·{' '}
        {t.type === 'OPENING_BALANCE' ? 'Basis' : transfer(t) ? 'Moved' : 'Net'}{' '}
        <b>{a && (transfer(t) || t.type === 'OPENING_BALANCE' ? a.net.abs() : a.net).toString()}</b>
      </div>
      {error && <p role="alert">{error}</p>}
      <footer>
        {!editing && (
          <button type="button" disabled={busy} onClick={() => submit(true)}>
            Save & add another
          </button>
        )}
        <button className="primary" disabled={busy}>
          {editing ? 'Save correction' : 'Save transaction'}
        </button>
      </footer>
    </form>
  );
}
