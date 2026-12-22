import YahooFinance from 'yahoo-finance2';
const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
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
    const r = await yf.chart(symbol, {
      period1: new Date(Date.now() - 5 * 366 * 86400000),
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
      .filter((x) => x.close != null && x.close > 0)
      .map((x) => {
        const date = iso(x.date);
        // Yahoo Close is split-normalised. Restore contemporaneous units for ledger replay.
        const factor = splits.reduce((v, s) => (date < s.date ? v * s.factor : v), 1);
        return [date, (x.close! * factor) / (r.meta.currency === 'GBp' ? 100 : 1)];
      });
    if (!points.length) throw Error();
    return Response.json(
      { points, splits, currency: r.meta.currency === 'GBp' ? 'GBP' : r.meta.currency },
      { headers: { 'Cache-Control': 's-maxage=600' } },
    );
  } catch {
    return new Response(null, { status: 502 });
  }
}
