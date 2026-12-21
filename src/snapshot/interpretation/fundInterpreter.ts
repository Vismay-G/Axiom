import type {
  MutualFundProfile,
  SipAssumptions,
  SipProjectionResult,
} from '../../types/valuation';
import type {
  FundGrowthIllustration,
  FundSnapshotModel,
  SnapshotClaim,
  SnapshotPoint,
} from '../types/snapshot';
import {
  formatFundCurrency,
  formatMoney,
  formatSignedPct,
  formatSnapshotDate,
} from '../utils/formatters';
import { buildFundTrustInfo } from './provenance';

function buildGrowthIllustration(fund: MutualFundProfile): FundGrowthIllustration {
  const isInr = fund.currency === 'INR';
  const baseAmount = isInr ? 10000 : 1000;
  const baseAmountFormatted = isInr ? '₹10,000' : `${fund.currencySymbol}1,000`;

  const parsed = [...fund.history]
    .map((pt) => ({ ...pt, ms: Date.parse(pt.date) }))
    .filter((pt) => Number.isFinite(pt.ms) && Number.isFinite(pt.nav) && pt.nav > 0)
    .sort((a, b) => a.ms - b.ms);

  if (parsed.length < 2 || fund.latestNav <= 0) {
    return {
      available: false,
      baseAmount,
      baseAmountFormatted,
      periodLabel: 'Historical growth',
      startDate: '',
      endDate: '',
      startNav: 0,
      endNav: fund.latestNav,
      endingValue: null,
      endingValueFormatted: null,
      returnPct: null,
      explanation:
        'Not enough historical NAV points are available to compute a verified historical growth example.',
      dataKind: 'UNAVAILABLE',
    };
  }

  const latest = parsed[parsed.length - 1];
  const threeYearsMs = 3 * 365.25 * 86_400_000;
  const oneYearMs = 365.25 * 86_400_000;
  const spanMs = latest.ms - parsed[0].ms;

  const targetYears = spanMs >= threeYearsMs * 0.85 ? 3 : spanMs >= oneYearMs * 0.8 ? 1 : null;
  if (!targetYears) {
    return {
      available: false,
      baseAmount,
      baseAmountFormatted,
      periodLabel: 'Incomplete history',
      startDate: parsed[0].date,
      endDate: latest.date,
      startNav: parsed[0].nav,
      endNav: latest.nav,
      endingValue: null,
      endingValueFormatted: null,
      returnPct: null,
      explanation:
        'Available NAV history covers less than one full year, so a 1-year or 3-year growth illustration is not shown.',
      dataKind: 'UNAVAILABLE',
    };
  }

  const targetMs = latest.ms - targetYears * 365.25 * 86_400_000;
  let closest = parsed[0];
  let bestDiff = Math.abs(parsed[0].ms - targetMs);
  for (const pt of parsed) {
    const diff = Math.abs(pt.ms - targetMs);
    if (diff < bestDiff) {
      closest = pt;
      bestDiff = diff;
    }
  }

  const endingValue = (baseAmount * latest.nav) / closest.nav;
  const returnPct = ((latest.nav - closest.nav) / closest.nav) * 100;
  const periodLabel = targetYears === 3 ? 'three years ago' : 'one year ago';
  const endingValueFormatted = formatFundCurrency(endingValue, fund.currency, fund.currencySymbol);

  return {
    available: true,
    baseAmount,
    baseAmountFormatted,
    periodLabel,
    startDate: closest.date,
    endDate: latest.date,
    startNav: closest.nav,
    endNav: latest.nav,
    endingValue,
    endingValueFormatted,
    returnPct,
    explanation: `An investment of ${baseAmountFormatted} made ${periodLabel} (on ${formatSnapshotDate(closest.date)}) would have grown to approximately ${endingValueFormatted} as of ${formatSnapshotDate(latest.date)}. Past performance does not indicate future returns.`,
    dataKind: fund.isSeed && !fund.provenance ? 'ESTIMATED' : 'CALCULATED',
  };
}

export function buildFundSnapshot(params: {
  fund: MutualFundProfile;
  sip: SipAssumptions;
  projection: SipProjectionResult;
  calculationTimestamp?: string;
}): FundSnapshotModel {
  const {
    fund,
    sip,
    projection,
    calculationTimestamp = new Date().toISOString(),
  } = params;

  const isEtf = fund.plan === 'ETF';
  const sym = fund.currencySymbol;
  const growthIllustration = buildGrowthIllustration(fund);

  const summaryClaims: SnapshotClaim[] = [
    {
      id: 'fund-identity',
      text: isEtf
        ? `${fund.name} (${fund.symbol}) is an exchange-traded fund managed by ${fund.amc} in the ${fund.category} category.`
        : `${fund.name} is a ${fund.plan} plan mutual fund from ${fund.amc} in the ${fund.category} category.`,
      dataKind: 'REPORTED',
      evidenceRefs: ['name', 'amc', 'category', 'plan'],
    },
  ];

  if (fund.cagr3Y !== null || fund.cagr1Y !== null) {
    const perfText =
      fund.cagr5Y !== null
        ? `It delivered ${fund.cagr5Y.toFixed(1)}% annualized returns over 5 years and ${fund.cagr1Y !== null ? `${fund.cagr1Y.toFixed(1)}% over 1 year` : 'steady recent NAV growth'}.`
        : fund.cagr3Y !== null
          ? `It delivered ${fund.cagr3Y.toFixed(1)}% annualized returns over 3 years.`
          : `Over the past 1 year, its return was ${fund.cagr1Y!.toFixed(1)}%.`;
    summaryClaims.push({
      id: 'fund-perf',
      text: perfText,
      dataKind: 'CALCULATED',
      evidenceRefs: ['cagr1Y', 'cagr3Y', 'cagr5Y'],
    });
  } else {
    summaryClaims.push({
      id: 'fund-perf-missing',
      text: `Its latest recorded ${isEtf ? 'price' : 'NAV'} is ${formatMoney(fund.latestNav, sym)}, though multi-year historical return data is incomplete.`,
      dataKind: 'UNAVAILABLE',
      evidenceRefs: ['latestNav'],
    });
  }

  summaryClaims.push({
    id: 'fund-cost-note',
    text:
      fund.plan === 'Direct'
        ? 'As a Direct plan, it avoids distributor trail commissions; expense ratio and portfolio holdings are not provided by the current feed.'
        : fund.plan === 'Regular'
          ? 'As a Regular plan, ongoing distributor commissions reduce net returns compared with a Direct plan.'
          : 'Market returns fluctuate with underlying holdings, and expense ratio or portfolio holdings are not provided by the current feed.',
    dataKind: 'INTERPRETED',
    evidenceRefs: ['plan'],
  });

  const performance: FundSnapshotModel['performance'] = [
    {
      period: '1Y',
      cagrPct: fund.cagr1Y,
      formatted: fund.cagr1Y !== null ? formatSignedPct(fund.cagr1Y, 1) : 'Insufficient history',
      dataKind: fund.cagr1Y !== null ? 'CALCULATED' : 'UNAVAILABLE',
    },
    {
      period: '3Y',
      cagrPct: fund.cagr3Y,
      formatted: fund.cagr3Y !== null ? formatSignedPct(fund.cagr3Y, 1) : 'Insufficient history',
      dataKind: fund.cagr3Y !== null ? 'CALCULATED' : 'UNAVAILABLE',
    },
    {
      period: '5Y',
      cagrPct: fund.cagr5Y,
      formatted: fund.cagr5Y !== null ? formatSignedPct(fund.cagr5Y, 1) : 'Insufficient history',
      dataKind: fund.cagr5Y !== null ? 'CALCULATED' : 'UNAVAILABLE',
    },
  ];

  const strengths: SnapshotPoint[] = [];
  const risks: SnapshotPoint[] = [];

  if (fund.plan === 'Direct') {
    strengths.push({
      id: 'direct-plan',
      title: 'Direct plan structure',
      summary: 'Direct plans are purchased without distributor trail commissions, leaving more of each rupee invested.',
      dataKind: 'REPORTED',
      reportingPeriod: fund.navDate,
      evidenceRefs: ['plan = Direct'],
      underlyingNumbers: [{ label: 'Plan Type', value: 'Direct' }],
    });
  } else if (fund.plan === 'Regular') {
    risks.push({
      id: 'regular-plan',
      title: 'Regular plan includes distributor commission drag',
      summary: 'Regular plans carry higher ongoing expenses than Direct plans of the same scheme.',
      dataKind: 'REPORTED',
      reportingPeriod: fund.navDate,
      evidenceRefs: ['plan = Regular'],
      underlyingNumbers: [{ label: 'Plan Type', value: 'Regular' }],
    });
  } else if (fund.plan === 'ETF') {
    strengths.push({
      id: 'etf-structure',
      title: 'Exchange-traded liquidity',
      summary: 'Trades on public exchanges with transparent market pricing.',
      dataKind: 'REPORTED',
      reportingPeriod: fund.navDate,
      evidenceRefs: ['plan = ETF'],
      underlyingNumbers: [{ label: 'Structure', value: 'ETF' }],
    });
  }

  if (fund.cagr5Y !== null && fund.cagr5Y >= 12) {
    strengths.push({
      id: 'five-yr-cagr',
      title: `5-year annualized return of ${fund.cagr5Y.toFixed(1)}%`,
      summary: 'Multi-year NAV history shows consistent positive compounding over a 5-year window.',
      dataKind: 'CALCULATED',
      reportingPeriod: `5Y ending ${fund.navDate}`,
      evidenceRefs: ['cagr5Y'],
      underlyingNumbers: [{ label: '5Y CAGR', value: `${fund.cagr5Y.toFixed(1)}%` }],
    });
  } else if (fund.cagr3Y !== null && fund.cagr3Y >= 10) {
    strengths.push({
      id: 'three-yr-cagr',
      title: `3-year annualized return of ${fund.cagr3Y.toFixed(1)}%`,
      summary: 'Three-year NAV history reflects positive multi-year compounding.',
      dataKind: 'CALCULATED',
      reportingPeriod: `3Y ending ${fund.navDate}`,
      evidenceRefs: ['cagr3Y'],
      underlyingNumbers: [{ label: '3Y CAGR', value: `${fund.cagr3Y.toFixed(1)}%` }],
    });
  }

  if (fund.cagr1Y !== null && fund.cagr1Y < 5) {
    risks.push({
      id: 'muted-1y',
      title: `Muted 1-year return (${fund.cagr1Y.toFixed(1)}%)`,
      summary: 'Recent 12-month performance has been modest compared with long-term equity averages.',
      dataKind: 'CALCULATED',
      reportingPeriod: `1Y ending ${fund.navDate}`,
      evidenceRefs: ['cagr1Y'],
      underlyingNumbers: [{ label: '1Y Return', value: `${fund.cagr1Y.toFixed(1)}%` }],
    });
  }

  if (fund.cagr3Y === null || fund.cagr5Y === null) {
    risks.push({
      id: 'short-history',
      title: 'Incomplete multi-year track record',
      summary: 'Full 3-year or 5-year return history is not available from the current feed.',
      dataKind: 'UNAVAILABLE',
      reportingPeriod: fund.navDate,
      evidenceRefs: ['cagr3Y', 'cagr5Y'],
      underlyingNumbers: [
        { label: '3Y CAGR', value: fund.cagr3Y !== null ? `${fund.cagr3Y.toFixed(1)}%` : 'Unavailable' },
        { label: '5Y CAGR', value: fund.cagr5Y !== null ? `${fund.cagr5Y.toFixed(1)}%` : 'Unavailable' },
      ],
    });
  }

  risks.push({
    id: 'market-drawdown',
    title: 'Returns vary with market cycles',
    summary: 'Fund NAVs move with the underlying market and can experience temporary declines; historical CAGR is not guaranteed to repeat.',
    dataKind: 'INTERPRETED',
    reportingPeriod: fund.navDate,
    evidenceRefs: ['category'],
    underlyingNumbers: [
      { label: 'Latest NAV / Price', value: formatMoney(fund.latestNav, sym) },
      { label: '1D Change', value: formatSignedPct(fund.dayChangePct, 2) },
    ],
  });

  const termsExplained = [
    {
      term: isEtf ? 'ETF Market Price vs NAV' : 'NAV (Net Asset Value)',
      explanation: isEtf
        ? 'The live exchange price for one unit of the fund, which tracks the value of its underlying basket of securities.'
        : 'The per-unit price of a mutual fund after deducting daily fund expenses, updated once each business day.',
    },
    {
      term: 'CAGR (Compound Annual Growth Rate)',
      explanation: 'The smoothed yearly percentage growth rate over a period, accounting for compounding.',
    },
    {
      term: 'SIP (Systematic Investment Plan)',
      explanation: 'Investing a fixed amount regularly (such as monthly) so you buy more units when prices dip and fewer when prices rise.',
    },
  ];

  const futureDataRequirements = [
    'Expense Ratio (TER) — not provided by MFapi.in / current quote summary',
    'Fund Manager name & tenure — not provided by current feed',
    'Official Benchmark index returns — not provided by current feed',
    'Third-party Fund Ratings & Riskometer label — not provided by current feed',
    'Top Portfolio Holdings & sector allocation — not provided by current feed',
  ];

  const assumptionsSummary = [
    {
      label: 'Monthly SIP',
      value: formatFundCurrency(sip.monthlySip, fund.currency, sym),
    },
    {
      label: 'Initial Lump Sum',
      value: formatFundCurrency(sip.initialLumpSum, fund.currency, sym),
    },
    { label: 'Annual Step-Up', value: `${sip.annualStepUpPct.toFixed(0)}%` },
    { label: 'Horizon', value: `${sip.horizonYears} years` },
    { label: 'Hypothetical Annual Return', value: `${sip.expectedCagrPct.toFixed(1)}%` },
  ];

  return {
    kind: 'fund',
    workspace: 'mutual_funds',
    category: isEtf ? 'etf' : 'mutual_fund',
    id: fund.id,
    symbol: fund.symbol,
    name: fund.name,
    amc: fund.amc,
    fundCategory: fund.category,
    plan: fund.plan,
    currency: fund.currency,
    currencySymbol: sym,
    latestNav: fund.latestNav,
    latestNavFormatted: formatMoney(fund.latestNav, sym),
    navDate: fund.navDate,
    dayChangePct: fund.dayChangePct,
    summaryClaims,
    performance,
    growthIllustration,
    termsExplained,
    strengths: strengths.slice(0, 3),
    risks: risks.slice(0, 3),
    futureDataRequirements,
    trust: buildFundTrustInfo(fund, assumptionsSummary, calculationTimestamp),
    rawFund: fund,
    rawSip: sip,
    rawProjection: projection,
  };
}
