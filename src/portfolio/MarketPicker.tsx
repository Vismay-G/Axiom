import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
import { searchMarkets, type GlobalLiveMatch } from '../components/GlobalSearchModal';
import { describe, localMarketMatches, rememberMatch, useInstrumentNames } from './presentation';

export function MarketPicker({
  selected,
  onChange,
  limit,
  single = false,
}: {
  selected: string[];
  onChange: (symbols: string[]) => void;
  limit?: number;
  single?: boolean;
}) {
  const [query, update] = useState(''),
    [remote, set] = useState<GlobalLiveMatch[]>([]),
    [loading, wait] = useState(false),
    [active, highlight] = useState(0),
    [open, show] = useState(false);
  const ref = useRef<HTMLInputElement>(null),
    id = useId(),
    q = query.trim(),
    full = !single && !!limit && selected.length >= limit;
  const revision = useInstrumentNames();
  const matches = useMemo(() => {
    const merged = new Map<string, { symbol: string; name: string; sublabel: string }>();
    for (const m of [...localMarketMatches(q), ...remote])
      if (!merged.has(m.symbol)) merged.set(m.symbol, m);
    return [...merged.values()];
  }, [q, remote, revision]);
  function change(text: string) {
    update(text);
    highlight(0);
    set([]);
    wait(text.trim().length >= 2);
    show(true);
  }
  useEffect(() => {
    if (q.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const items = await searchMarkets(q);
        if (cancelled) return;
        const unique = new Map<string, GlobalLiveMatch>();
        for (const item of items) {
          const key = item.symbol.toUpperCase();
          if (!/^(AMFI:\d+|[A-Z0-9&.-]{1,24})$/.test(key) || unique.has(key)) continue;
          unique.set(key, { ...item, symbol: key });
        }
        set([...unique.values()]);
      } finally {
        if (!cancelled) wait(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, query]);
  function add(key: string, name: string) {
    if (full || selected.includes(key)) return;
    rememberMatch(key, name);
    onChange(single ? [key] : [...selected, key]);
    change('');
    ref.current?.focus();
  }
  const expanded = open && q.length >= 2 && !full;
  return (
    <div
      className="marketPicker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
    >
      <div className="pickerTitle">
        <label htmlFor={id}>{single ? 'Investment' : 'Investments'}</label>
        <small>
          {limit
            ? selected.length + ' / ' + limit + ' selected'
            : single && selected.length
              ? 'Select a result to replace'
              : 'Search by name'}
        </small>
      </div>
      <div className="pickerInput">
        <Search size={17} />
        <input
          ref={ref}
          id={id}
          type="text"
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={id + '-list'}
          aria-activedescendant={expanded && matches[active] ? id + active : undefined}
          disabled={full}
          placeholder={
            full ? 'Remove an investment to add another' : 'Search stocks, funds, ETFs or crypto'
          }
          value={query}
          onFocus={() => show(true)}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              show(false);
              return;
            }
            if (!expanded || !matches.length) return;
            if (e.key === 'Enter') {
              e.preventDefault();
              const m = matches[active];
              if (m) add(m.symbol, m.name);
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              const i =
                (active + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
              highlight(i);
              document.getElementById(id + i)?.scrollIntoView({ block: 'nearest' });
            }
          }}
        />
        {query && (
          <button
            aria-label="Clear investment search"
            onClick={() => {
              change('');
              ref.current?.focus();
            }}
          >
            <X size={16} />
          </button>
        )}
      </div>
      {expanded && (
        <div className="marketResults" id={id + '-list'} role="listbox" aria-label="Market results">
          {matches.length ? (
            matches.map((m, i) => {
              const chosen = selected.includes(m.symbol);
              return (
                <button
                  type="button"
                  key={m.symbol}
                  id={id + i}
                  role="option"
                  aria-selected={chosen}
                  aria-disabled={chosen}
                  className={active === i ? 'highlight' : ''}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => add(m.symbol, m.name)}
                >
                  <span>
                    {m.name}
                    <small>
                      {m.symbol.startsWith('AMFI:')
                        ? 'Mutual fund · ' + m.sublabel
                        : m.symbol + ' · ' + m.sublabel}
                    </small>
                  </span>
                  {chosen ? <Check size={17} /> : <Plus size={17} />}
                </button>
              );
            })
          ) : loading ? null : (
            <p role="status">No matches found. Try a shorter name or a ticker.</p>
          )}
          {loading && <p role="status">Searching markets…</p>}
        </div>
      )}
      <div className="picked" aria-live="polite">
        {selected.map((key) => {
          const item = describe(key);
          return (
            <button
              key={key}
              title={key}
              aria-label={'Remove ' + item.name}
              onClick={() => {
                onChange(selected.filter((x) => x !== key));
                change('');
              }}
            >
              <span>
                {item.name}
                <small>{item.subtitle}</small>
              </span>
              <X size={15} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
