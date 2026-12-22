import { D } from './model';
import type { FileData, Mapping, Options } from './csv';
import { numeric } from './csv';

export const documents = [
  'Unsupported or unrecognized',
  'Broker transaction history',
  'Broker holdings snapshot',
  'Mutual fund portfolio disclosure',
  'Consolidated portfolio statement',
  'Generic investment holdings',
  'Detailed CAS',
];
export function classify(text: string, map: Mapping, snapshot: boolean) {
  if (map.type && (map.date || /tradebook|transaction history/i.test(text))) return documents[1];
  if (/consolidated/i.test(text)) return documents[4];
  if (
    snapshot &&
    ((map.weight && map.value && map.isin) ||
      /monthly[ _-]portfolio|fund[ _-]portfolio|scheme portfolio|\bAUM\b|%.*net assets/i.test(text))
  )
    return documents[3];
  if (snapshot)
    return map.avg || map.account || /broker|demat/i.test(text) ? documents[2] : documents[5];
  return documents[0];
}
export const cleanId = (v: string) => v.toUpperCase().replace(/[\s.\-\u200b-\u200f\ufeff]/g, '');
export function validISIN(v: string) {
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(v)) return false;
  return (
    v
      .replace(/[A-Z]/g, (c) => String(parseInt(c, 36)))
      .split('')
      .reverse()
      .reduce((s, c, i) => {
        const d = +c * (1 + (i % 2));
        return s + d - (d > 9 ? 9 : 0);
      }, 0) %
      10 ===
    0
  );
}
const norm = (v: string) =>
  v
    .toUpperCase()
    .replace(/\b(LIMITED|LTD|INCORPORATED|INC)\b/g, '')
    .replace(/[^A-Z0-9]/g, '');
export function indexListings(rows: string[][]) {
  const index = new Map<string, string[][]>();
  for (const r of rows) {
    if (/^CUSIP:[A-Z0-9]{8}\d$/.test(r[0])) {
      const key = 'us' + r[0].slice(6);
      index.set(key, [...(index.get(key) || []), r]);
      continue;
    }
    if (!validISIN(r[0])) continue;
    for (const k of ['i' + r[0], 's' + r[1], 'n' + norm(r[2]), 'p' + norm(r[2]).slice(0, 5)]) {
      if (!index.has(k)) index.set(k, []);
      index.get(k)!.push(r);
    }
  }
  return index;
}
export type Index = ReturnType<typeof indexListings>;
const classes: [RegExp, string][] = [
  [/net receiv|net payable/i, 'Net receivables'],
  [/treps?|reverse repo/i, 'TREPS / Reverse repo'],
  [/cash|bank balances/i, 'Cash'],
  [/treasury bill|tbill/i, 'Treasury bill'],
  [/certificates? of deposit/i, 'Certificate of deposit'],
  [/commercial paper/i, 'Commercial paper'],
  [/government|g-sec|sovereign/i, 'Government securities'],
  [/debenture|bond|corporate debt/i, 'Corporate debt'],
  [/mutual fund|fund units/i, 'Mutual fund units'],
  [/\betfs?\b|exchange traded fund/i, 'ETF'],
  [/\breits?\b/i, 'REIT'],
  [/\binvits?\b/i, 'InvIT'],
  [/unlisted/i, 'Unlisted'],
  [/\bfutures?\b/i, 'Futures'],
  [/\boptions?\b/i, 'Options'],
  [/money market/i, 'Money market'],
  [/foreign|international|overseas/i, 'International equity'],
  [/equity|arbitrage/i, 'Domestic equity'],
  [/other investments/i, 'Other investments'],
];
const kind = (s: string) => classes.find(([re]) => re.test(s))?.[1];
const supported = [
  'Domestic equity',
  'International equity',
  'ETF',
  'REIT',
  'InvIT',
  'Fund',
  'Crypto',
];
function number(v: string) {
  try {
    const n = new D(numeric(v));
    return n.isFinite() ? n : null;
  } catch {
    return null;
  }
}
export function prepare(file: FileData, o: Options, index: Index) {
  let section = 'Holdings',
    group = '',
    end = '',
    published = '',
    publishedWeight = '',
    exposure = new D(0),
    derivative = -1,
    precision = 0;
  // A manual value multiplier cannot change a separately denominated control.
  const controlScale = file.scale === 1 ? (o.scale ?? 1) : file.scale;
  let percentPoints = false;
  for (const row of file.rows) {
    const cell = row.cells[+file.map.weight] || '';
    if (!cell.includes('%') && +cell > 1 && +cell <= 100) percentPoints = true;
    if (row.cells.some((x) => /^grand\s*total$/i.test(x.trim()))) break;
  }
  const map = file.map,
    scale = o.scale ?? file.scale,
    seen = new Set<string>();
  const lines = file.rows.map((row) => {
    const { cells, edits, n } = row;
    const raw = (k: string) => cells[+map[k]]?.trim() || '';
    const get = (k: string) => edits[k] ?? raw(k);
    const first = cells.find((x) => x.trim())?.trim() || '';
    const name = raw('name') || raw('symbol') || first,
      label = raw('symbol') || raw('name') || first;
    const isin = cleanId(get('isin')),
      valid = validISIN(isin);
    const sourceValue = get('value'),
      v = number(sourceValue),
      q = number(get('qty'));
    const weight = get('weight'),
      w = number(weight.replace('%', ''));
    const fraction = w
      ? (weight.includes('%') || percentPoints || w.abs().gt(1) ? w.div(100) : w).toFixed()
      : '';
    const control =
      /^(grand\s*total|total net assets|portfolio value|net asset value of portfolio|total holdings value)\b/i.test(
        label,
      );
    let reason = row.reason,
      asset =
        kind([get('category'), get('segment'), get('asset')].join(' ')) || kind(label) || group;
    const repeated =
      cells.every((c, i) => !c || norm(c) === norm(file.header[i] || '')) &&
      cells.filter(Boolean).length >= 2;
    // Supplementary values belong to their own headers, never the primary mapping.
    if (end) {
      if (
        /^(derivatives|hedging|performance|nav history|sip performance|notes[: ]|quantitative indicators|footnotes|disclaimer)/i.test(
          label,
        )
      )
        section = label.slice(0, 70);
      reason = end + ' · ' + section;
      if (/long.*short/i.test(cells.join(' ')))
        derivative = cells.findIndex((c) => /market\s*value/i.test(c));
      else if (derivative >= 0 && /^total\b/i.test(label)) derivative = -1;
      else if (
        derivative >= 0 &&
        !/sub\s*total/i.test(label) &&
        number(cells[derivative - 1] || '')
      )
        exposure = exposure.plus((number(cells[derivative] || '') ?? new D(0)).mul(scale));
    } else if (control) {
      if (v) {
        published = v.mul(controlScale).toFixed();
        publishedWeight = fraction;
        precision = sourceValue.split('.')[1]?.length || 0;
      }
      reason = 'Published control total';
      end = 'Supplementary disclosure after control total';
      section = 'Supplementary';
    } else if (repeated) reason = 'Repeated header';
    else if (
      (/^(derivatives|hedging disclosures?|performance|nav history|sip performance|quantitative indicators|supplementary disclosures?|lumpsum performance|notes and symbols)\b/i.test(
        label,
      ) &&
        !v) ||
      /long.*short|return.*benchmark/i.test(cells.join(' ')) ||
      (!q &&
        cells.some((c) => /^quantity$/i.test(c)) &&
        cells.some((c) => /market value|price/i.test(c)))
    )
      reason = end = 'Separate schedule · select its header to inspect independently';
    else if (/^(sub[ -]?total|total)(?:$|\s*[:(]|\s+portfolio)/i.test(label)) reason = 'Subtotal';
    else if (!v && !q && !isin && label && (kind(label) || /^\([a-z]\)|^others$/i.test(label))) {
      section = label;
      group = kind(label) || (/^others$/i.test(label) ? 'Other investments' : group);
      reason = 'Section heading';
    } else if (
      (v && ['Cash', 'Net receivables', 'TREPS / Reverse repo'].includes(asset)) ||
      (reason === 'Unsupported instrument' && !!asset)
    )
      reason = '';
    if (!asset && isin.startsWith('INF') && o.asset !== 'Fund' && !/ETF/i.test(name))
      asset = 'Mutual fund units';
    if (!asset)
      asset =
        o.asset === 'Fund' || o.asset === 'Crypto'
          ? o.asset
          : o.asset === 'Foreign' ||
              (valid && !isin.startsWith('IN')) ||
              /^(NYSE|NASDAQ)$/i.test(get('exchange'))
            ? 'International equity'
            : 'Domestic equity';
    if (asset === 'Domestic equity' && valid && !isin.startsWith('IN'))
      asset = 'International equity';
    const foreign = asset === 'International equity';
    const eligible = !reason && supported.includes(asset);
    let symbol = get('symbol').trim().toUpperCase(),
      exchange = get('exchange').toUpperCase(),
      source = '',
      confidence = '',
      suggestion = '',
      problem = '';
    const key = valid ? isin : asset + '|' + (norm(name) || String(n));
    const explicit = edits.symbol !== undefined;
    const remembered = o.mapping?.[key];
    const us =
      foreign && valid && isin.startsWith('US') && !o.resetSuggestions
        ? index.get('us' + isin.slice(2, -1))
        : undefined;
    const verifiedUS = us?.length === 1 ? us[0] : undefined;
    const qualified = /\.(NS|BO)$/.test(symbol);
    const named = /company|name/i.test(file.header[+map.symbol] || '') || /\s/.test(symbol);
    if (!reason) {
      if (isin && !valid) problem = 'Invalid ISIN checksum · correct or clear the identifier';
      if (!supported.includes(asset)) {
        reason = 'Unsupported Asset Class · ' + asset + ' has no ledger model';
      } else if (explicit) {
        source = edits.resolved
          ? 'Public name search'
          : edits.bulk
            ? 'Bulk confirmation'
            : 'Manual override';
        confidence = edits.resolved ? 'High' : 'Confirmed';
      } else if (verifiedUS) {
        const [, ticker, , venue] = verifiedUS;
        if ((exchange && exchange !== venue) || (!named && symbol && symbol !== ticker))
          problem = 'Listing conflicts with US ISIN · verify symbol and exchange';
        else {
          symbol = ticker;
          exchange = venue;
          source = 'ISIN resolved · US CUSIP';
          confidence = 'High';
        }
      } else if (!foreign && asset !== 'Fund' && asset !== 'Crypto') {
        const byId = valid ? index.get('i' + isin) : undefined;
        const exact = index.get('s' + symbol.replace(/\.(NS|BO)$/, ''));

        const byName = index.get('n' + norm(name));
        const candidates =
          byId ||
          (!qualified && !named ? exact : undefined) ||
          (!qualified && !remembered ? byName : undefined);
        const preference =
          exchange ||
          (qualified
            ? symbol.endsWith('.BO')
              ? 'BSE'
              : 'NSE'
            : remembered?.exchange || o.exchange);
        const pool = candidates?.filter((x) => !exchange || x[3] === exchange) || [];
        const preferred = pool.filter((x) => x[3] === preference);
        const hit = preferred.length === 1 ? preferred[0] : pool.length === 1 ? pool[0] : undefined;
        if (pool.length > 1 && !hit && !qualified)
          problem = 'Multiple listings · select a preferred exchange';
        if (hit && valid && hit[0] !== isin)
          problem = 'ISIN conflicts with the listing · verify the security';
        else if (hit && !o.resetSuggestions && (!qualified || hit[3] === preference)) {
          if (
            !named &&
            symbol &&
            byId &&
            ![hit[1], hit[1].replace(/-RR$/, '')].includes(symbol.replace(/\.(NS|BO)$/, ''))
          )
            problem = 'Ticker conflicts with ISIN · confirm the correct listing';
          symbol = hit[1];
          exchange = hit[3];
          source = byId ? 'ISIN resolved' : exact ? 'Exact symbol' : 'Exact name';
          if (preferred.length && candidates!.length > 1) source += ' · preferred exchange';
          confidence = 'High';
        } else if (qualified) {
          exchange = exchange || (symbol.endsWith('.NS') ? 'NSE' : 'BSE');
          source = 'Qualified symbol';
          confidence = 'High';
        } else if (remembered && !o.resetSuggestions) {
          symbol = remembered.symbol;
          exchange = remembered.exchange;
          source = 'Saved mapping';
          confidence = 'Confirmed';
        } else if ((named && (!exchange || /\s/.test(symbol))) || !symbol || pool.length > 1) {
          symbol = '';
          const a = norm(name),
            near = index.get('p' + a.slice(0, 5))?.filter((x) => {
              const b = norm(x[2]);
              return (
                Math.min(a.length, b.length) >= 8 &&
                (a.startsWith(b) || b.startsWith(a)) &&
                Math.min(a.length, b.length) / Math.max(a.length, b.length) > 0.85
              );
            });
          if (near?.length === 1) {
            suggestion = near[0][1] + ' · ' + near[0][3];
            confidence = 'Confirm';
            source = 'Similar name';
          }
        }
      } else if (foreign && remembered && !o.resetSuggestions && !qualified && named) {
        symbol = remembered.symbol;
        exchange = remembered.exchange;
        source = 'Saved mapping';
        confidence = 'Confirmed';
      } else if (named && foreign && !qualified) symbol = '';
      if (foreign && /^(NSE|BSE)$/.test(exchange))
        problem = 'Verify the international listing and reporting currency';
    }
    const value =
      v?.mul(scale) ??
      (q && number(get('current') || get('price'))
        ? q.mul(number(get('current') || get('price'))!)
        : null);
    const duplicate =
      eligible &&
      !!(isin || symbol) &&
      seen.has(
        JSON.stringify([
          get('account') || o.account,
          isin || symbol,
          q?.toFixed(),
          value?.toFixed(),
        ]),
      );
    if (eligible && (isin || symbol))
      seen.add(
        JSON.stringify([
          get('account') || o.account,
          isin || symbol,
          q?.toFixed(),
          value?.toFixed(),
        ]),
      );
    if (eligible && fraction && new D(fraction).lt(0))
      problem = 'Negative allocation · verify the source weight';
    if (duplicate) problem = 'Repeated position · verify or exclude the duplicate';
    if (sourceValue && !v && eligible) problem = 'Check the reported market value';
    if (reason && !reason.startsWith('Unsupported'))
      return {
        n,
        key,
        section,
        asset: '',
        name,
        tradingCurrency: '',
        originalISIN: '',
        isin: '',
        symbol: '',
        exchange: '',
        source: '',
        confidence: '',
        suggestion: '',
        problem: '',
        reason,
        duplicate: false,
        reporting: '',
        sourceValue: '',
        value: '',
        weight: '',
        rawWeight: '',
        sector: '',
        qty: '',
        edited: false,
        reference: '',
        cost: '',
        current: '',
        scale,
      };
    const reporting = (
      get('currency') ||
      file.reporting ||
      (/₹/.test(sourceValue) ? 'INR' : o.currency)
    ).toUpperCase();
    return {
      n,
      key,
      section,
      asset,
      name,
      tradingCurrency:
        verifiedUS && verifiedUS[1] === symbol && verifiedUS[3] === exchange ? 'USD' : '',
      originalISIN: raw('isin'),
      isin,
      symbol,
      exchange,
      source,
      confidence,
      suggestion,
      problem,
      reason,
      duplicate,
      reporting,
      sourceValue,
      value: value?.toFixed() || '',
      weight: fraction,
      rawWeight: weight,
      sector: get('sector') || 'Unclassified',
      qty: q?.toFixed() || '',
      edited: Object.keys(edits).length > 0,
      reference: eligible && q?.gt(0) && value ? value.div(q).toFixed() : '',
      cost: get('avg'),
      current: get('current'),
      scale,
    };
  });
  return {
    lines,
    published,
    publishedWeight,
    exposure: exposure.toFixed(),
    tolerance: new D(controlScale).mul(0.5).mul(new D(10).pow(-precision)).toFixed(),
  };
}
export type Line = ReturnType<typeof prepare>['lines'][number];
export type HoldingLine = Line & { status: string; issues: string[] };
export function reconcile(rows: HoldingLine[], published: string, currency: string) {
  const totals = {
    detected: new D(0),
    supported: new D(0),
    unsupported: new D(0),
    unresolved: new D(0),
    cash: new D(0),
    excluded: new D(0),
    weight: new D(0),
  };
  let missing = 0;
  for (const r of rows) {
    if ((r.reason && !r.reason.startsWith('Unsupported')) || r.duplicate) continue;
    if (!r.value || r.reporting !== currency) {
      missing++;
      continue;
    }
    const v = new D(r.value);
    totals.detected = totals.detected.plus(v);
    totals.weight = totals.weight.plus(r.weight || 0);
    const k =
      r.status === 'Excluded'
        ? 'excluded'
        : /^(Cash|Net receivables)$/.test(r.asset)
          ? 'cash'
          : r.status === 'Unsupported'
            ? 'unsupported'
            : r.status === 'Ready'
              ? 'supported'
              : 'unresolved';
    totals[k] = totals[k].plus(v);
  }
  const diff = published ? totals.detected.minus(published).abs() : null;
  return {
    ...totals,
    missing,
    diff,
    percent: diff && +published ? diff.div(published).abs().mul(100) : null,
  };
}
export function allocate(rows: HoldingLine[], target: string, base: string, whole: boolean) {
  let used = new D(0),
    unallocated = new D(0);
  const positions = rows.map((r) => {
    const weight = r.weight
      ? new D(r.weight)
      : r.value && +base
        ? new D(r.value).div(base)
        : new D(0);
    const amount = weight.mul(target);
    if (r.status !== 'Ready' || !r.reference || +r.reference <= 0 || amount.lt(0)) {
      unallocated = unallocated.plus(amount);
      return { ...r, allocation: '', units: '' };
    }
    const raw = amount.div(r.reference),
      units = whole ? raw.floor() : raw;
    const allocation = units.mul(r.reference);
    used = used.plus(allocation);
    return { ...r, allocation: allocation.toFixed(), units: units.toFixed() };
  });
  return {
    positions,
    residual: new D(target).minus(used).toFixed(),
    unallocated: unallocated.toFixed(),
    rounding: new D(target).minus(used).minus(unallocated).toFixed(),
  };
}
export type Disclosure = {
  name: string;
  date: string;
  currency: string;
  published: string;
  detected?: string;
  target: string;
  whole: boolean;
  rows: HoldingLine[];
};
