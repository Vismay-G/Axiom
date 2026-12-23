import Papa from 'papaparse';
import YahooFinance from 'yahoo-finance2';
const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
// Historical tickers can predate the currently listed equity. Cache the public
// exchange directory, without disclosing the requested instrument to NSE.
let directory: Promise<Map<string, string>> | undefined;
let expires = 0;
async function listingDate(symbol: string) {
  if (!directory || Date.now() > expires) {
    expires = Date.now() + 86400000;
    directory = fetch('https://archives.nseindia.com/content/equities/EQUITY_L.csv', {
      signal: AbortSignal.timeout(5000),
    })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const rows = Papa.parse<string[]>(await res.text()).data;
        const result = new Map<string, string>();
        if (rows[0]?.[3]?.trim() !== 'DATE OF LISTING') throw Error();
        for (const [ticker, , series, date] of rows) {
          if (series?.trim() !== 'EQ' || !date) continue;
          const [dd, mon, yyyy] = date.trim().split('-');
          const month =
            'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ').indexOf(mon) + 1;
          if (month && /^\d{4}$/.test(yyyy))
            result.set(
              ticker.trim() + '.NS',
              yyyy + '-' + String(month).padStart(2, '0') + '-' + dd.padStart(2, '0'),
            );
        }
        return result;
      })
      .catch(() => {
        expires = Date.now() + 60000;
        return new Map<string, string>();
      });
  }
  return (await directory).get(symbol);
}
export async function GET(req: Request) {
  const symbol = new URL(req.url).searchParams.get('symbol') || '';
  if (!/^(?:GC=F|[A-Z]{6}=X|\^?[A-Z0-9&.-]{1,24})$/.test(symbol))
    return new Response(null, { status: 400 });
  try {
    if (new URL(req.url).searchParams.get('profile') === '1') {
      const info = await yf.quoteSummary(symbol, { modules: ['assetProfile', 'price'] });
      const profile = info.assetProfile,
        price = info.price;
      return Response.json(
        {
          country: profile?.country,
          industry: profile?.industry,
          sector: profile?.sector,
          cap: price?.marketCap,
          currency: price?.currency,
          kind: price?.quoteType,
        },
        { headers: { 'Cache-Control': 's-maxage=86400' } },
      );
    }
    const fullHistory = new URL(req.url).searchParams.get('full') === '1';
    const listed = fullHistory && symbol.endsWith('.NS') ? await listingDate(symbol) : undefined;
    const r = await yf.chart(symbol, {
      period1: fullHistory ? new Date('1900-01-01') : new Date(Date.now() - 12 * 366 * 86400000),
      interval: '1d',
    });
    const formatter = new Intl.DateTimeFormat('sv-SE', {
      timeZone: r.meta.exchangeTimezoneName || 'UTC',
    });
    const iso = (date: Date) => formatter.format(date);
    const splits = Object.values(r.events?.splits || {}).map((x) => ({
      date: iso(x.date),
      factor: x.numerator / x.denominator,
    }));
    const points = r.quotes
      .filter((x) => x.close != null && x.close > 0 && (!listed || iso(x.date) >= listed))
      .map((x) => {
        const date = iso(x.date);
        // Yahoo Close is split-normalised. Restore contemporaneous units for ledger replay.
        const factor = splits.reduce((v, s) => (date < s.date ? v * s.factor : v), 1);
        return [date, (x.close! * factor) / (r.meta.currency === 'GBp' ? 100 : 1)];
      });
    // Yahoo occasionally returns a dated row without a close. Accept only a matching official daily record.
    const archiveDates: string[] = [];
    if (symbol === '^NSEI') {
      const missing = r.quotes
        .slice(-6)
        .filter((x) => x.close == null && iso(x.date) < iso(new Date()));
      await Promise.all(
        missing.map(async (row) => {
          const date = iso(row.date),
            local = date.split('-').reverse().join('-');
          try {
            const res = await fetch(
              'https://archives.nseindia.com/content/indices/ind_close_all_' +
                local.replaceAll('-', '') +
                '.csv',
              { signal: AbortSignal.timeout(5000) },
            );
            if (!res.ok) return;
            const [header, ...lines] = (await res.text()).split(/\r?\n/);
            const column = header.split(',').indexOf('Closing Index Value');
            const fields = lines
              .map((line) => line.split(','))
              .find((v) => v[0] === 'Nifty 50' && v[1] === local);
            const close = Number(fields?.[column]);
            if (close > 0 && Number.isFinite(close) && !points.some((p) => p[0] === date)) {
              points.push([date, close]);
              archiveDates.push(date);
            }
          } catch {
            /* Never substitute an undated quote for a missing close. */
          }
        }),
      );
      if (archiveDates.length) points.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    }
    if (!points.length) throw Error();
    return Response.json(
      {
        name:
          ('longName' in r.meta ? r.meta.longName : undefined) ||
          ('shortName' in r.meta ? r.meta.shortName : undefined),
        provisional: (() => {
          const session = r.meta.currentTradingPeriod?.regular;
          const now = new Date();
          return session &&
            iso(session.end) === iso(now) &&
            now.getTime() >= session.end.getTime() + 900000
            ? undefined
            : iso(now);
        })(),
        fullHistory,
        archiveDates,
        points,
        splits,
        dividends: Object.values(r.events?.dividends || {}).map((x) => ({
          date: iso(x.date),
          amount:
            (x.amount * splits.reduce((v, s) => (iso(x.date) < s.date ? v * s.factor : v), 1)) /
            (r.meta.currency === 'GBp' ? 100 : 1),
        })),
        currency: r.meta.currency === 'GBp' ? 'GBP' : r.meta.currency,
      },
      { headers: { 'Cache-Control': 's-maxage=600' } },
    );
  } catch {
    return new Response(null, { status: 502 });
  }
}
