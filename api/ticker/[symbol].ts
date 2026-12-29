import YahooFinance from 'yahoo-finance2';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
const TICKER_REGEX = /^[A-Z0-9.\-]{1,18}$/;

const SPOT_TTL_MS = 15 * 60 * 1000;
const FUNDAMENTALS_TTL_MS = 24 * 60 * 60 * 1000;

interface CacheItem<T> {
  expiresAt: number;
  value: T;
}

const spotCache = new Map<string, CacheItem<Record<string, unknown>>>();
const fundamentalsCache = new Map<string, CacheItem<Record<string, unknown>>>();
const fxCache = new Map<string, CacheItem<number>>();

function safeNum(val: unknown, fallback = 0): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : fallback;
  }
  if (val && typeof val === 'object' && 'raw' in val) {
    const raw = (val as { raw?: unknown }).raw;
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
  }
  return fallback;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function currencyMeta(currencyRaw: string, symbol: string): {
  currency: string;
  currencySymbol: string;
  unitLabel: 'Cr' | 'M';
  rfDefault: number;
  benchmarkLabel: string;
} {
  const upper = symbol.toUpperCase();
  const cur = (
    currencyRaw ||
    (upper.endsWith('.NS') || upper.endsWith('.BO') ? 'INR' : 'USD')
  ).toUpperCase();

  if (cur === 'INR') {
    return {
      currency: 'INR',
      currencySymbol: '₹',
      unitLabel: 'Cr',
      rfDefault: 6.85,
      benchmarkLabel: 'IN 10Y',
    };
  }
  if (cur === 'GBP' || currencyRaw === 'GBp') {
    return {
      currency: 'GBP',
      currencySymbol: '£',
      unitLabel: 'M',
      rfDefault: 4.46,
      benchmarkLabel: 'UK 10Y',
    };
  }
  if (cur === 'EUR') {
    return {
      currency: 'EUR',
      currencySymbol: '€',
      unitLabel: 'M',
      rfDefault: 2.38,
      benchmarkLabel: 'DE 10Y',
    };
  }
  if (cur === 'JPY' || upper.endsWith('.T')) {
    return {
      currency: 'JPY',
      currencySymbol: '¥',
      unitLabel: 'M',
      rfDefault: 1.08,
      benchmarkLabel: 'JP 10Y',
    };
  }
  if (cur === 'CAD') {
    return {
      currency: 'CAD',
      currencySymbol: 'C$',
      unitLabel: 'M',
      rfDefault: 3.35,
      benchmarkLabel: 'CA 10Y',
    };
  }
  return {
    currency: cur,
    currencySymbol: '$',
    unitLabel: 'M',
    rfDefault: 4.35,
    benchmarkLabel: 'US 10Y',
  };
}

function mapExchange(raw: string, symbol: string): string {
  const upper = symbol.toUpperCase();
  if (upper.endsWith('.NS')) return 'NSE';
  if (upper.endsWith('.BO')) return 'BSE';
  if (upper.endsWith('.T')) return 'TSE';
  if (upper.endsWith('.TO')) return 'TSX';
  if (upper.endsWith('.L')) return 'LSE';
  const map: Record<string, string> = {
    NSI: 'NSE',
    BSE: 'BSE',
    NMS: 'NASDAQ',
    NGM: 'NASDAQ',
    NCM: 'NASDAQ',
    NYQ: 'NYSE',
    LSE: 'LSE',
    JPX: 'TSE',
    TOR: 'TSX',
  };
  return map[raw.toUpperCase()] || (raw ? raw.toUpperCase().slice(0, 8) : 'GLOBAL');
}

async function getFxRate(fromCur: string, toCur: string): Promise<{ rate: number; failed: boolean }> {
  const src = fromCur.toUpperCase();
  const dst = toCur.toUpperCase();
  if (!src || !dst || src === dst) return { rate: 1.0, failed: false };

  const key = `${src}${dst}`;
  const cached = fxCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return { rate: cached.value, failed: false };
  }

  try {
    const q = await yf.quote(`${src}${dst}=X`);
    const px = safeNum(q?.regularMarketPrice, 0);
    if (px > 0) {
      fxCache.set(key, { expiresAt: Date.now() + SPOT_TTL_MS, value: px });
      return { rate: px, failed: false };
    }
  } catch {
    // Try inverse pair below
  }

  try {
    const inv = await yf.quote(`${dst}${src}=X`);
    const invPx = safeNum(inv?.regularMarketPrice, 0);
    if (invPx > 0) {
      const rate = 1 / invPx;
      fxCache.set(key, { expiresAt: Date.now() + SPOT_TTL_MS, value: rate });
      return { rate, failed: false };
    }
  } catch {
    // Do NOT cache failed 1.0 fallback
  }

  return { rate: 1.0, failed: true };
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const segments = url.pathname.split('/').filter(Boolean);
  const rawSymbol = decodeURIComponent(segments[segments.length - 1] || '')
    .trim()
    .toUpperCase();

  if (!TICKER_REGEX.test(rawSymbol)) {
    return new Response(
      JSON.stringify({
        detail: 'Invalid ticker symbol. Allowed: A-Z, 0-9, ., - (1-12 chars).',
      }),
      { status: 422, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const now = Date.now();
  const cachedSpot = spotCache.get(rawSymbol);
  const cachedFund = fundamentalsCache.get(rawSymbol);
  if (
    cachedSpot &&
    cachedSpot.expiresAt > now &&
    cachedFund &&
    cachedFund.expiresAt > now
  ) {
    return new Response(
      JSON.stringify({ ...cachedFund.value, ...cachedSpot.value }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 's-maxage=300, stale-while-revalidate=900',
        },
      },
    );
  }

  try {
    let [quote, summary, timeSeries] = await Promise.all([
      yf.quote(rawSymbol),
      yf
        .quoteSummary(rawSymbol, {
          modules: [
            'assetProfile',
            'defaultKeyStatistics',
            'financialData',
            'summaryDetail',
            'price',
          ],
        })
        .catch(() => null),
      yf
        .fundamentalsTimeSeries(rawSymbol, {
          period1: '2020-01-01',
          type: 'annual',
          module: 'all',
        })
        .catch(() => []),
    ]);

    const rawSpotPrice = safeNum(
      quote?.regularMarketPrice ?? quote?.regularMarketPreviousClose,
      0,
    );
    if (rawSpotPrice <= 0) {
      return new Response(
        JSON.stringify({ detail: `Ticker '${rawSymbol}' returned no valid market price.` }),
        { status: 404, headers: { 'Content-Type': 'application/json' } },
      );
    }

    const rawQuoteCur = String(quote?.currency || '');
    // London stocks often quote in GBp (pence = 0.01 GBP); normalize to GBP to match financial statements
    const spotScale = rawQuoteCur === 'GBp' ? 0.01 : 1.0;
    const spotPrice = rawSpotPrice * spotScale;

    const prevClose = safeNum(quote?.regularMarketPreviousClose, rawSpotPrice) * spotScale;
    const dayChangePct =
      safeNum(quote?.regularMarketChangePercent, Number.NaN) ||
      (prevClose > 0 ? ((spotPrice - prevClose) / prevClose) * 100 : 0);

    const week52Low = Math.min(
      spotPrice,
      safeNum(quote?.fiftyTwoWeekLow, rawSpotPrice * 0.8) * spotScale,
    );
    const week52High = Math.max(
      spotPrice,
      safeNum(quote?.fiftyTwoWeekHigh, rawSpotPrice * 1.2) * spotScale,
    );

    const rawRegTime = (quote as Record<string, unknown> | undefined)?.regularMarketTime;
    const marketTimestamp =
      rawRegTime instanceof Date
        ? rawRegTime.toISOString()
        : typeof rawRegTime === 'number' && Number.isFinite(rawRegTime)
          ? new Date(rawRegTime > 1e12 ? rawRegTime : rawRegTime * 1000).toISOString()
          : typeof rawRegTime === 'string' && rawRegTime
            ? rawRegTime
            : undefined;
    const marketState = String(
      (quote as Record<string, unknown> | undefined)?.marketState || '',
    ).trim() || undefined;

    const spotPayload = {
      spotPrice: Number(spotPrice.toFixed(2)),
      dayChangePct: Number(dayChangePct.toFixed(2)),
      week52Low: Number(week52Low.toFixed(2)),
      week52High: Number(week52High.toFixed(2)),
      lastUpdated: new Date().toISOString(),
      marketState,
    };
    spotCache.set(rawSymbol, {
      expiresAt: now + SPOT_TTL_MS,
      value: spotPayload,
    });

    if (cachedFund && cachedFund.expiresAt > now) {
      return new Response(
        JSON.stringify({ ...cachedFund.value, ...spotPayload }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 's-maxage=300, stale-while-revalidate=900',
          },
        },
      );
    }

    const { currency, currencySymbol, unitLabel, rfDefault, benchmarkLabel } =
      currencyMeta(rawQuoteCur, rawSymbol);

    const quoteType = String(quote?.quoteType || 'EQUITY').toUpperCase();
    const finData = summary?.financialData;
    const keyStats = summary?.defaultKeyStatistics;
    const assetProfile = summary?.assetProfile;
    const summaryDetail = summary?.summaryDetail;
    const priceModule = (summary as { price?: Record<string, unknown> } | null)?.price;

    const finCurrencyRaw = String(finData?.financialCurrency || currency);
    const finCurrency = finCurrencyRaw === 'GBp' ? 'GBP' : finCurrencyRaw.toUpperCase();
    const { rate: fxRate, failed: fxFailed } = await getFxRate(finCurrency, currency);
    const divisor = unitLabel === 'Cr' ? 1e7 : 1e6;

    // Filter fundamentalsTimeSeries rows early so we can also read annual share counts
    const rawTsRows = (
      Array.isArray(timeSeries) ? timeSeries : []
    ) as unknown as Array<Record<string, unknown>>;

    const tsShareCount = (() => {
      const sorted = [...rawTsRows].sort((a, b) => {
        const ta = a.date instanceof Date ? a.date.getTime() : Date.parse(String(a.date || ''));
        const tb = b.date instanceof Date ? b.date.getTime() : Date.parse(String(b.date || ''));
        return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
      });
      for (const r of sorted) {
        if (!r || typeof r !== 'object') continue;
        const candidate = safeNum(
          r.ordinarySharesNumber ??
            r.shareIssued ??
            r.dilutedAverageShares ??
            r.basicAverageShares,
          0,
        );
        if (candidate > 0) return candidate;
      }
      return 0;
    })();

    const resolveShareCount = (
      qObj: typeof quote,
      ksObj: typeof keyStats,
      sdObj: typeof summaryDetail,
      pmObj: Record<string, unknown> | undefined,
      tsShares: number,
    ): { shares: number; source: 'direct' | 'timeseries' | 'marketCap' | 'impliedEps' | 'missing' } => {
      const direct = safeNum(
        qObj?.sharesOutstanding ??
          ksObj?.sharesOutstanding ??
          ksObj?.impliedSharesOutstanding ??
          pmObj?.sharesOutstanding,
        0,
      );
      if (direct > 0) return { shares: direct, source: 'direct' };

      if (tsShares > 0) return { shares: tsShares, source: 'timeseries' };

      const verifiedMktCap = safeNum(
        qObj?.marketCap ?? sdObj?.marketCap ?? pmObj?.marketCap,
        0,
      );
      if (verifiedMktCap > 0 && spotPrice > 0) {
        return { shares: verifiedMktCap / spotPrice, source: 'marketCap' };
      }

      const netIncCommon = safeNum(ksObj?.netIncomeToCommon, 0) * fxRate;
      const ttmEps = safeNum(qObj?.epsTrailingTwelveMonths ?? ksObj?.trailingEps, 0) * spotScale;
      if (netIncCommon > 0 && ttmEps > 0) {
        return { shares: netIncCommon / ttmEps, source: 'impliedEps' };
      }

      return { shares: 0, source: 'missing' };
    };

    let shareResult = resolveShareCount(quote, keyStats, summaryDetail, priceModule, tsShareCount);

    // Transient Yahoo Finance edge glitches occasionally omit share/market-cap fields on one response.
    // Perform a single targeted retry before declaring shares unavailable — never fabricate spotPrice * 1e8.
    if (shareResult.source === 'missing') {
      const [retryQuote, retrySummary] = await Promise.all([
        yf.quote(rawSymbol).catch(() => null),
        yf
          .quoteSummary(rawSymbol, {
            modules: ['defaultKeyStatistics', 'summaryDetail', 'price'],
          })
          .catch(() => null),
      ]);
      const retryPriceMod = (retrySummary as { price?: Record<string, unknown> } | null)?.price;
      const retryResult = resolveShareCount(
        retryQuote || quote,
        retrySummary?.defaultKeyStatistics || keyStats,
        retrySummary?.summaryDetail || summaryDetail,
        retryPriceMod || priceModule,
        tsShareCount,
      );
      if (retryResult.source !== 'missing') {
        shareResult = retryResult;
        if (retryQuote) quote = retryQuote;
      }
    }

    const sharesResolved = shareResult.shares > 0;
    if (!sharesResolved && quoteType !== 'ETF' && quoteType !== 'MUTUALFUND') {
      return new Response(
        JSON.stringify({
          detail: `Upstream provider returned incomplete share count data for '${rawSymbol}'. Please retry.`,
          code: 'MISSING_SHARES',
        }),
        {
          status: 502,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
          },
        },
      );
    }

    const sharesRaw = sharesResolved ? shareResult.shares : 0;
    const dilutedShares = sharesResolved ? Math.max(0.01, sharesRaw / divisor) : 0;

    const cashRaw = safeNum(finData?.totalCash, 0) * fxRate;
    const debtRaw = safeNum(finData?.totalDebt, 0) * fxRate;

    let bookValPerShare = safeNum(keyStats?.bookValue, 0);
    if (bookValPerShare > 0 && finCurrency !== currency) {
      bookValPerShare *= fxRate;
    }
    if (bookValPerShare <= 0) {
      bookValPerShare = spotPrice * 0.35;
    }
    let currentBookValue = Math.max(1.0, bookValPerShare * dilutedShares);

    const validTsRows = rawTsRows
      .filter((r) => {
        if (!r || typeof r !== 'object') return false;
        return Boolean(
          r.totalRevenue ??
            r.operatingRevenue ??
            r.operatingIncome ??
            r.EBIT ??
            r.netIncome,
        );
      })
      .slice(-5);

    const estimatedFieldsSet = new Set<'da' | 'capex' | 'nwcChange'>();
    const provenanceEstimatedSet = new Set<string>();
    const missingFieldsSet = new Set<string>();
    let latestMinorityRaw = 0;

    if (fxFailed) missingFieldsSet.add('fxConversionFailed');
    if (!assetProfile?.longBusinessSummary) missingFieldsSet.add('businessSummary');
    if (safeNum(keyStats?.bookValue, 0) <= 0) missingFieldsSet.add('bookValue');
    if (validTsRows.length === 0) missingFieldsSet.add('annualStatements');
    if (shareResult.source === 'impliedEps' || shareResult.source === 'missing') {
      provenanceEstimatedSet.add('shares');
    }

    const historical = validTsRows.map((r) => {
      const dateVal = r.date instanceof Date ? r.date : new Date(String(r.date || ''));
      const yearLabel = Number.isNaN(dateVal.getTime())
        ? 'HIST'
        : String(dateVal.getUTCFullYear());

      const rawRevField = r.totalRevenue ?? r.operatingRevenue;
      if (rawRevField == null) provenanceEstimatedSet.add('revenue');
      const rev = safeNum(
        rawRevField,
        safeNum(finData?.totalRevenue, spotPrice * sharesRaw * 0.4),
      );
      const rawEbitField = r.operatingIncome ?? r.EBIT ?? r.totalOperatingIncomeAsReported;
      if (rawEbitField == null) provenanceEstimatedSet.add('ebit');
      const ebit = safeNum(
        rawEbitField,
        rev * safeNum(finData?.operatingMargins, 0.16),
      );
      const rawNiField =
        r.netIncome ?? r.netIncomeCommonStockholders ?? r.netIncomeContinuousOperations;
      if (rawNiField == null) provenanceEstimatedSet.add('netIncome');
      const ni = safeNum(rawNiField, ebit * 0.72);

      let da = safeNum(
        r.depreciationAndAmortization ?? r.reconciledDepreciation,
        Number.NaN,
      );
      if (!Number.isFinite(da)) {
        estimatedFieldsSet.add('da');
        da = Math.abs(rev) * 0.035;
      }

      let capex = safeNum(r.capitalExpenditure, Number.NaN);
      if (!Number.isFinite(capex)) {
        estimatedFieldsSet.add('capex');
        capex = Math.abs(rev) * 0.045;
      } else {
        capex = Math.abs(capex);
      }

      let nwc = safeNum(r.changeInWorkingCapital, Number.NaN);
      if (!Number.isFinite(nwc)) {
        estimatedFieldsSet.add('nwcChange');
        nwc = Math.abs(rev) * 0.01;
      }

      const eq = safeNum(
        r.stockholdersEquity ?? r.commonStockEquity,
        (currentBookValue * divisor) / Math.max(fxRate, 0.001),
      );

      const mInt = safeNum(r.minorityInterest, 0);
      latestMinorityRaw = mInt > 0 ? mInt * fxRate : 0;

      return {
        year: yearLabel,
        revenue: Number(((rev * fxRate) / divisor).toFixed(2)),
        ebit: Number(((ebit * fxRate) / divisor).toFixed(2)),
        da: Number(((Math.abs(da) * fxRate) / divisor).toFixed(2)),
        capex: Number(((capex * fxRate) / divisor).toFixed(2)),
        nwcChange: Number(((nwc * fxRate) / divisor).toFixed(2)),
        netIncome: Number(((ni * fxRate) / divisor).toFixed(2)),
        bookValue: Number(((Math.max(1, eq) * fxRate) / divisor).toFixed(2)),
      };
    });

    if (historical.length === 0) {
      estimatedFieldsSet.add('da');
      estimatedFieldsSet.add('capex');
      estimatedFieldsSet.add('nwcChange');
      const ltmRevRaw =
        safeNum(finData?.totalRevenue, (spotPrice * sharesRaw * 0.45) / Math.max(fxRate, 0.01)) *
        fxRate;
      const opMargin = safeNum(finData?.operatingMargins, 0.18);
      const ltmEbitRaw = ltmRevRaw * opMargin;
      const ltmNiRaw = safeNum(keyStats?.netIncomeToCommon, ltmEbitRaw * 0.72 / Math.max(fxRate, 0.01)) * fxRate;

      historical.push({
        year: 'LTM',
        revenue: Number((ltmRevRaw / divisor).toFixed(2)),
        ebit: Number((ltmEbitRaw / divisor).toFixed(2)),
        da: Number(((ltmRevRaw * 0.035) / divisor).toFixed(2)),
        capex: Number(((ltmRevRaw * 0.045) / divisor).toFixed(2)),
        nwcChange: Number(((ltmRevRaw * 0.01) / divisor).toFixed(2)),
        netIncome: Number((ltmNiRaw / divisor).toFixed(2)),
        bookValue: Number(currentBookValue.toFixed(2)),
      });
    }

    const latest = historical[historical.length - 1];
    if (latest.bookValue > 0) {
      currentBookValue = latest.bookValue;
    }

    const ltmRevenue = Math.max(1.0, latest.revenue);
    const ltmEbit = latest.ebit;
    const ltmEbitda = Math.max(ltmEbit, ltmEbit + latest.da);
    const ltmNetIncome = latest.netIncome;

    const cashScaled = cashRaw / divisor;
    const debtScaled = debtRaw / divisor;
    const minorityScaled = latestMinorityRaw / divisor;

    const mktCapScaled = spotPrice * dilutedShares;
    const evScaled = Math.max(1.0, mktCapScaled + debtScaled + minorityScaled - cashScaled);

    const rawPe = safeNum(summaryDetail?.trailingPE ?? quote?.trailingPE, 0);
    const peRatio =
      rawPe > 0
        ? rawPe
        : ltmNetIncome > 0
          ? mktCapScaled / ltmNetIncome
          : 0;
    const rawTrailingEps = safeNum(
      quote?.epsTrailingTwelveMonths ?? keyStats?.trailingEps,
      Number.NaN,
    );
    const trailingEps =
      Number.isFinite(rawTrailingEps) && rawTrailingEps !== 0
        ? Number((rawTrailingEps * spotScale).toFixed(2))
        : null;
    const rawForwardPe = safeNum(summaryDetail?.forwardPE ?? quote?.forwardPE, Number.NaN);
    const forwardPe =
      Number.isFinite(rawForwardPe) && rawForwardPe > 0 && rawForwardPe < 250
        ? Number(rawForwardPe.toFixed(1))
        : null;
    const rawDivYield = safeNum(
      summaryDetail?.dividendYield ?? summaryDetail?.trailingAnnualDividendYield,
      Number.NaN,
    );
    const dividendYieldPct =
      Number.isFinite(rawDivYield) && rawDivYield >= 0 && rawDivYield < 0.35
        ? Number((rawDivYield * 100).toFixed(2))
        : null;
    const capitalEmployed = currentBookValue + debtScaled;
    const isFinancial =
      /bank|financial|insurance|credit|lending|nbfc|capital markets|asset management/i.test(
        `${assetProfile?.sector || ''} ${assetProfile?.industry || ''}`,
      );
    const rocePct =
      !isFinancial && capitalEmployed > 0 && Number.isFinite(ltmEbit)
        ? Number(((ltmEbit / capitalEmployed) * 100).toFixed(1))
        : null;

    const sameCurrency = finCurrency === currency;
    const evEbitdaRatio = sameCurrency
      ? safeNum(keyStats?.enterpriseToEbitda, evScaled / Math.max(1.0, ltmEbitda))
      : evScaled / Math.max(1.0, ltmEbitda);
    const evSalesRatio = sameCurrency
      ? safeNum(keyStats?.enterpriseToRevenue, evScaled / Math.max(1.0, ltmRevenue))
      : evScaled / Math.max(1.0, ltmRevenue);
    const pbRatio = sameCurrency
      ? safeNum(keyStats?.priceToBook, mktCapScaled / Math.max(1.0, currentBookValue))
      : mktCapScaled / Math.max(1.0, currentBookValue);

    const revGrowthEst = clamp(safeNum(finData?.revenueGrowth, 0.1) * 100, -2, 25);
    const ebitMarginEst = clamp((ltmEbit / ltmRevenue) * 100, 4, 55);
    const daPct = clamp((latest.da / ltmRevenue) * 100, 0.5, 25);
    const capexPct = clamp((latest.capex / ltmRevenue) * 100, 0.5, 25);
    const roeEst = clamp(safeNum(finData?.returnOnEquity, 0.15) * 100, 6, 40);

    const rawBeta = safeNum(keyStats?.beta, 1.02);
    const betaEst = clamp(rawBeta >= 0.4 ? rawBeta : 0.95, 0.45, 2.2);
    const debtWeight = clamp(
      (debtScaled / Math.max(1.0, debtScaled + mktCapScaled)) * 100,
      0,
      65,
    );
    const erp = currency === 'INR' ? 5.25 : 4.5;
    const kd = currency === 'INR' ? 7.8 : currency === 'JPY' ? 2.2 : 5.0;
    const taxRate = currency === 'INR' ? 25.0 : currency === 'JPY' ? 30.0 : 20.0;

    const kePreview = rfDefault + betaEst * erp;
    const kdAfterPreview = kd * (1 - taxRate / 100);
    const waccEst = (1 - debtWeight / 100) * kePreview + (debtWeight / 100) * kdAfterPreview;

    const baseTgByCurrency =
      currency === 'INR'
        ? 4.5
        : currency === 'JPY'
          ? 1.2
          : currency === 'EUR'
            ? 2.0
            : currency === 'GBP'
              ? 2.5
              : 3.5;
    // Guarantee terminalGrowth never crowds WACC (prevents 0.1% spread explosions on low-rate JPY/EUR stocks)
    const safeTerminalGrowth = Number(
      clamp(Math.min(baseTgByCurrency, waccEst - 2.0), 0.5, 6.0).toFixed(1),
    );

    const rawRoe = finData?.returnOnEquity;
    const roePct =
      typeof rawRoe === 'number' && Number.isFinite(rawRoe)
        ? Number((rawRoe * 100).toFixed(1))
        : null;
    const rawRoa = finData?.returnOnAssets;
    const roaPct =
      typeof rawRoa === 'number' && Number.isFinite(rawRoa)
        ? Number((rawRoa * 100).toFixed(2))
        : null;
    const rawOpMargin = finData?.operatingMargins;
    const operatingMarginPct =
      typeof rawOpMargin === 'number' && Number.isFinite(rawOpMargin)
        ? Number((rawOpMargin * 100).toFixed(1))
        : Number(((ltmEbit / Math.max(1.0, ltmRevenue)) * 100).toFixed(1));
    const rawRevGrowth = finData?.revenueGrowth;
    const revenueGrowthPct =
      typeof rawRevGrowth === 'number' && Number.isFinite(rawRevGrowth)
        ? Number((rawRevGrowth * 100).toFixed(1))
        : null;

    const sector = String(
      assetProfile?.sector || (quoteType === 'ETF' || quoteType === 'MUTUALFUND' ? 'ETF / Fund' : 'Equities'),
    );
    const industry = String(
      assetProfile?.industry || (quoteType === 'ETF' || quoteType === 'MUTUALFUND' ? 'Exchange Traded Fund' : 'General Corporate'),
    );

    const safePe = clamp(peRatio, 0, 200);
    const safeEvEbitda = clamp(evEbitdaRatio, 0, 150);
    const safeEvSales = clamp(evSalesRatio, 0, 100);
    const safePb = clamp(pbRatio, 0, 100);

    // Peers are hydrated cleanly from genuine competitors via /api/peers (never synthetic PEER_1/2/3).
    const peers: unknown[] = [];

    const businessSummaryRaw = String(assetProfile?.longBusinessSummary || '').trim();
    const websiteRaw = String(assetProfile?.website || '').trim();
    const retrievedAt = new Date().toISOString();
    for (const f of estimatedFieldsSet) {
      provenanceEstimatedSet.add(f);
      missingFieldsSet.add(f);
    }
    for (const f of provenanceEstimatedSet) missingFieldsSet.add(f);

    const fundamentalsPayload = {
      symbol: rawSymbol,
      name: String(quote?.longName || quote?.shortName || rawSymbol),
      quoteType,
      exchange: mapExchange(String(quote?.exchange || ''), rawSymbol),
      currency,
      currencySymbol,
      unitLabel,
      sector,
      industry,
      businessSummary: businessSummaryRaw || undefined,
      website: websiteRaw || undefined,
      dilutedShares: Number(dilutedShares.toFixed(2)),
      cashAndInvestments: Number(cashScaled.toFixed(2)),
      totalDebt: Number(debtScaled.toFixed(2)),
      minorityInterest: Number(minorityScaled.toFixed(2)),
      preferredStock: 0,
      currentBookValue: Number(currentBookValue.toFixed(2)),
      ltmRevenue: Number(ltmRevenue.toFixed(2)),
      ltmEbit: Number(ltmEbit.toFixed(2)),
      ltmEbitda: Number(ltmEbitda.toFixed(2)),
      ltmNetIncome: Number(ltmNetIncome.toFixed(2)),
      marketCap: Number(mktCapScaled.toFixed(2)),
      roePct,
      roaPct,
      rocePct,
      operatingMarginPct,
      revenueGrowthPct,
      peRatio: Number(safePe.toFixed(1)),
      trailingEps,
      forwardPe,
      dividendYieldPct,
      evEbitdaRatio: Number(safeEvEbitda.toFixed(1)),
      evSalesRatio: Number(safeEvSales.toFixed(1)),
      pbRatio: Number(safePb.toFixed(2)),
      sovereignBenchmarkLabel: benchmarkLabel,
      sovereignBenchmarkYield: rfDefault,
      historical,
      peers,
      estimatedFields: Array.from(estimatedFieldsSet),
      provenance: {
        quoteProvider: 'Yahoo Finance (yahoo-finance2)',
        fundamentalsProvider: 'Yahoo Finance (yahoo-finance2)',
        quoteDelayNote:
          'Quotes and statements come from Yahoo Finance and may be delayed (~15m) per exchange rules.',
        marketTimestamp: marketTimestamp || retrievedAt,
        retrievedAt,
        reportingPeriod: latest.year,
        isFallback: false,
        isDelayed: true,
        hasSyntheticPeers: false,
        missingFields: Array.from(missingFieldsSet),
        estimatedFields: Array.from(provenanceEstimatedSet),
        sourceLinks: [
          {
            label: 'Yahoo Finance Quote',
            url: `https://finance.yahoo.com/quote/${encodeURIComponent(rawSymbol)}`,
          },
          ...(websiteRaw ? [{ label: 'Company Website', url: websiteRaw }] : []),
        ],
      },
      defaultAssumptions: {
        revenueGrowth: Number(revGrowthEst.toFixed(1)),
        ebitMargin: Number(ebitMarginEst.toFixed(1)),
        taxRate,
        capexPctRev: Number(capexPct.toFixed(1)),
        daPctRev: Number(daPct.toFixed(1)),
        nwcPctDeltaRev: 2.0,
        terminalGrowth: safeTerminalGrowth,
        exitMultiple: Number(clamp(safeEvEbitda, 6, 35).toFixed(1)),
        terminalMethod: 'gordon' as const,
        horizonYears: 10 as const,
        roe: Number(roeEst.toFixed(1)),
        retentionRatio: 75.0,
        useCustomWacc: false,
        waccOverride: Number(waccEst.toFixed(2)),
      },
      defaultWacc: {
        riskFreeRate: rfDefault,
        beta: Number(betaEst.toFixed(2)),
        equityRiskPremium: erp,
        preTaxCostOfDebt: kd,
        debtToCapitalWeight: Number(debtWeight.toFixed(1)),
      },
    };

    const canCacheFundamentals =
      sharesResolved && validTsRows.length > 0 && !fxFailed;
    if (canCacheFundamentals) {
      fundamentalsCache.set(rawSymbol, {
        expiresAt: now + FUNDAMENTALS_TTL_MS,
        value: fundamentalsPayload,
      });
    }

    return new Response(
      JSON.stringify({ ...fundamentalsPayload, ...spotPayload }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': canCacheFundamentals
            ? 's-maxage=300, stale-while-revalidate=900'
            : 'no-store',
        },
      },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        detail: err instanceof Error ? err.message : 'Upstream market data error.',
      }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      },
    );
  }
}
