import { D, fy, type Book, type Tx } from '../portfolio/model';
import type { IncomePeriodRange, IncomeRecord } from './types';

function classifyIncomeType(t: Tx): IncomeRecord['incomeType'] | null {
  if (t.type === 'INTEREST') {
    if (/coupon|bond|ncd|g-sec/i.test(`${t.notes} ${t.name}`)) return 'bond_coupon';
    return 'interest';
  }
  if (t.type === 'DIVIDEND') {
    if (t.asset === 'Fund') return 'mf_idcw';
    if (/reit/i.test(`${t.notes} ${t.name}`)) return 'reit_distribution';
    if (/invit/i.test(`${t.notes} ${t.name}`)) return 'invit_distribution';
    if (/etf|bees/i.test(`${t.symbol} ${t.name}`)) return 'etf_distribution';
    if (t.asset === 'Crypto' || /staking/i.test(`${t.notes}`)) return 'staking_reward';
    return 'equity_dividend';
  }
  // Explicitly EXCLUDE DEPOSIT, WITHDRAWAL, REDEMPTION, principal repayment, BUY, SELL
  return null;
}

/**
 * Extracts strictly classified investment income records from one or more books.
 * NEVER counts external deposits, withdrawals, redemptions, or principal
 * repayments as investment income.
 */
export function extractIncomeRecords(
  books: Array<{ book: Book; isVirtual: boolean }>,
  options?: {
    targetBase?: string;
    fxMap?: Record<string, number>; // e.g., { USDINR: 84.5, INRUSD: 0.0118 }
    accountFilter?: string;
    asOfDate?: string;
  },
): IncomeRecord[] {
  const accountFilter = options?.accountFilter || 'all';
  const asOfDate = options?.asOfDate;
  const out: IncomeRecord[] = [];

  for (const { book, isVirtual } of books) {
    const base = options?.targetBase || book.base;
    for (const t of book.rows) {
      if (t.void) continue;
      if (asOfDate && t.date > asOfDate) continue;
      if (accountFilter !== 'all' && t.account !== accountFilter) continue;

      const incomeType = classifyIncomeType(t);
      if (!incomeType) continue;

      const grossNative = new D(t.price || 0);
      if (grossNative.lte(0)) continue;

      // Withholding / taxes recorded on the income row
      const withholdingNative = new D(t.taxes || 0).plus(t.other || 0);
      const netNative = grossNative.minus(withholdingNative);

      let fxRate: number | null = 1;
      let fxMissing = false;
      if (t.currency !== base) {
        if (t.fx && Number(t.fx) > 0 && base === book.base) {
          fxRate = Number(t.fx);
        } else {
          const direct = options?.fxMap?.[`${t.currency}${base}`];
          const inverse = options?.fxMap?.[`${base}${t.currency}`];
          if (direct && direct > 0) fxRate = direct;
          else if (inverse && inverse > 0) fxRate = 1 / inverse;
          else {
            fxRate = null;
            fxMissing = true;
          }
        }
      }

      const mult = fxRate ?? 0;
      const isSpecial = /special/i.test(`${t.notes} ${t.ref}`);
      const reinvested = /reinvest|drip/i.test(`${t.notes}`);

      out.push({
        id: `${isVirtual ? 'v' : 'r'}:${book.id}:${t.id}`,
        date: t.date,
        account: t.account,
        portfolioId: book.id,
        portfolioName: book.name,
        isVirtual,
        symbol: t.symbol || (incomeType === 'interest' ? 'CASH' : 'MANUAL'),
        name: t.name || t.symbol || (incomeType === 'interest' ? 'Interest Income' : 'Distribution'),
        sector: t.sector || (t.asset === 'Fund' ? 'Mutual Funds' : t.asset === 'Crypto' ? 'Crypto' : 'Unclassified'),
        assetClass: t.asset,
        currency: t.currency,
        baseCurrency: base,
        incomeType,
        grossNative: Number(grossNative.toFixed(2)),
        withholdingNative: Number(withholdingNative.toFixed(2)),
        netNative: Number(netNative.toFixed(2)),
        grossBase: Number(grossNative.times(mult).toFixed(2)),
        withholdingBase: Number(withholdingNative.times(mult).toFixed(2)),
        netBase: Number(netNative.times(mult).toFixed(2)),
        fxRate,
        fxMissing,
        reinvested,
        isSpecial,
        source: isVirtual ? 'virtual_ledger' : 'ledger',
      });
    }
  }

  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function getPeriodStartDate(range: IncomePeriodRange, anchorIso: string): string {
  const y = Number(anchorIso.slice(0, 4));
  const m = Number(anchorIso.slice(5, 7));
  const d = Number(anchorIso.slice(8, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  switch (range) {
    case '1M':
      dt.setUTCMonth(dt.getUTCMonth() - 1);
      return dt.toISOString().slice(0, 10);
    case '3M':
      dt.setUTCMonth(dt.getUTCMonth() - 3);
      return dt.toISOString().slice(0, 10);
    case '6M':
      dt.setUTCMonth(dt.getUTCMonth() - 6);
      return dt.toISOString().slice(0, 10);
    case 'YTD':
      return `${y}-01-01`;
    case 'FYTD': {
      const fyStart = fy(anchorIso);
      return `${fyStart}-04-01`;
    }
    case '1Y':
      dt.setUTCFullYear(dt.getUTCFullYear() - 1);
      return dt.toISOString().slice(0, 10);
    case '3Y':
      dt.setUTCFullYear(dt.getUTCFullYear() - 3);
      return dt.toISOString().slice(0, 10);
    case '5Y':
      dt.setUTCFullYear(dt.getUTCFullYear() - 5);
      return dt.toISOString().slice(0, 10);
    case 'MAX':
    default:
      return '1900-01-01';
  }
}

export interface IncomeSummaryMetrics {
  totalGross: number;
  totalWithholding: number;
  totalNet: number;
  thisMonthGross: number;
  thisFyGross: number;
  ttmGross: number;
  avgMonthlyTtm: number;
  dividendGross: number;
  interestGross: number;
  reinvestedGross: number;
  missingFxCount: number;
  yoyGrowthPct: number | null;
  momGrowthPct: number | null;
  hhiConcentration: number;
  topContributors: Array<{ key: string; label: string; gross: number; sharePct: number }>;
  byMonth: Array<{ month: string; gross: number; withholding: number; net: number; records: IncomeRecord[] }>;
  byQuarter: Array<{ key: string; gross: number; net: number }>;
  byCalendarYear: Array<{ key: string; gross: number; net: number }>;
  byIndianFy: Array<{ key: string; gross: number; net: number }>;
  bySector: Array<{ key: string; gross: number; net: number; sharePct: number }>;
  byAssetClass: Array<{ key: string; gross: number; net: number; sharePct: number }>;
  byAccount: Array<{ key: string; gross: number; net: number; sharePct: number }>;
  byCurrency: Array<{ key: string; gross: number; net: number; sharePct: number }>;
  byType: Array<{ key: string; gross: number; net: number; sharePct: number }>;
}

function groupSum(
  records: IncomeRecord[],
  keyFn: (r: IncomeRecord) => string,
  totalGross: number,
): Array<{ key: string; gross: number; net: number; sharePct: number }> {
  const map = new Map<string, { gross: InstanceType<typeof D>; net: InstanceType<typeof D> }>();
  for (const r of records) {
    if (r.fxMissing) continue;
    const k = keyFn(r) || 'Other';
    const cur = map.get(k) || { gross: new D(0), net: new D(0) };
    cur.gross = cur.gross.plus(r.grossBase);
    cur.net = cur.net.plus(r.netBase);
    map.set(k, cur);
  }
  return Array.from(map.entries())
    .map(([key, v]) => {
      const g = Number(v.gross.toFixed(2));
      return {
        key,
        gross: g,
        net: Number(v.net.toFixed(2)),
        sharePct: totalGross > 0 ? Number(((g / totalGross) * 100).toFixed(1)) : 0,
      };
    })
    .sort((a, b) => b.gross - a.gross);
}

export function summarizeIncome(records: IncomeRecord[], anchorIso: string): IncomeSummaryMetrics {
  const valid = records.filter((r) => !r.fxMissing);
  const missingFxCount = records.length - valid.length;

  const totalGrossD = valid.reduce((a, r) => a.plus(r.grossBase), new D(0));
  const totalWithholdingD = valid.reduce((a, r) => a.plus(r.withholdingBase), new D(0));
  const totalNetD = valid.reduce((a, r) => a.plus(r.netBase), new D(0));
  const totalGross = Number(totalGrossD.toFixed(2));
  const totalWithholding = Number(totalWithholdingD.toFixed(2));
  const totalNet = Number(totalNetD.toFixed(2));

  const thisMonthKey = anchorIso.slice(0, 7);
  const prevMonthDate = new Date(Date.UTC(Number(anchorIso.slice(0, 4)), Number(anchorIso.slice(5, 7)) - 2, 1));
  const prevMonthKey = prevMonthDate.toISOString().slice(0, 7);
  const thisFyStart = fy(anchorIso);
  const ttmStart = getPeriodStartDate('1Y', anchorIso);
  const prevTtmStart = new Date(Date.parse(`${ttmStart}T00:00:00Z`) - 365 * 86400000).toISOString().slice(0, 10);

  let thisMonth = new D(0);
  let prevMonth = new D(0);
  let thisFy = new D(0);
  let ttm = new D(0);
  let prevTtm = new D(0);
  let dividend = new D(0);
  let interest = new D(0);
  let reinvested = new D(0);

  const monthMap = new Map<string, { gross: InstanceType<typeof D>; withholding: InstanceType<typeof D>; net: InstanceType<typeof D>; records: IncomeRecord[] }>();

  for (const r of valid) {
    const mk = r.date.slice(0, 7);
    if (mk === thisMonthKey) thisMonth = thisMonth.plus(r.grossBase);
    if (mk === prevMonthKey) prevMonth = prevMonth.plus(r.grossBase);
    if (fy(r.date) === thisFyStart) thisFy = thisFy.plus(r.grossBase);
    if (r.date > ttmStart && r.date <= anchorIso) ttm = ttm.plus(r.grossBase);
    else if (r.date > prevTtmStart && r.date <= ttmStart) prevTtm = prevTtm.plus(r.grossBase);

    if (r.incomeType === 'interest' || r.incomeType === 'bond_coupon') {
      interest = interest.plus(r.grossBase);
    } else {
      dividend = dividend.plus(r.grossBase);
    }
    if (r.reinvested) reinvested = reinvested.plus(r.netBase);

    const mEntry = monthMap.get(mk) || { gross: new D(0), withholding: new D(0), net: new D(0), records: [] };
    mEntry.gross = mEntry.gross.plus(r.grossBase);
    mEntry.withholding = mEntry.withholding.plus(r.withholdingBase);
    mEntry.net = mEntry.net.plus(r.netBase);
    mEntry.records.push(r);
    monthMap.set(mk, mEntry);
  }

  const byMonth = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({
      month,
      gross: Number(v.gross.toFixed(2)),
      withholding: Number(v.withholding.toFixed(2)),
      net: Number(v.net.toFixed(2)),
      records: v.records,
    }));

  const byQuarter = groupSum(
    valid,
    (r) => `${r.date.slice(0, 4)}-Q${Math.ceil(Number(r.date.slice(5, 7)) / 3)}`,
    totalGross,
  ).sort((a, b) => a.key.localeCompare(b.key));

  const byCalendarYear = groupSum(valid, (r) => r.date.slice(0, 4), totalGross).sort((a, b) =>
    a.key.localeCompare(b.key),
  );
  const byIndianFy = groupSum(
    valid,
    (r) => {
      const s = fy(r.date);
      return `FY${s}-${String((s + 1) % 100).padStart(2, '0')}`;
    },
    totalGross,
  ).sort((a, b) => a.key.localeCompare(b.key));

  const bySymbol = groupSum(valid, (r) => r.symbol, totalGross);
  const hhiConcentration = bySymbol.reduce((acc, s) => acc + (s.sharePct / 100) ** 2, 0);

  const topContributors = bySymbol.slice(0, 8).map((s) => ({
    key: s.key,
    label: valid.find((r) => r.symbol === s.key)?.name || s.key,
    gross: s.gross,
    sharePct: s.sharePct,
  }));

  const ttmGross = Number(ttm.toFixed(2));
  const prevTtmGross = Number(prevTtm.toFixed(2));
  const thisMonthGross = Number(thisMonth.toFixed(2));
  const prevMonthGross = Number(prevMonth.toFixed(2));

  return {
    totalGross,
    totalWithholding,
    totalNet,
    thisMonthGross,
    thisFyGross: Number(thisFy.toFixed(2)),
    ttmGross,
    avgMonthlyTtm: Number((ttmGross / 12).toFixed(2)),
    dividendGross: Number(dividend.toFixed(2)),
    interestGross: Number(interest.toFixed(2)),
    reinvestedGross: Number(reinvested.toFixed(2)),
    missingFxCount,
    yoyGrowthPct: prevTtmGross > 0 ? Number((((ttmGross - prevTtmGross) / prevTtmGross) * 100).toFixed(1)) : null,
    momGrowthPct: prevMonthGross > 0 ? Number((((thisMonthGross - prevMonthGross) / prevMonthGross) * 100).toFixed(1)) : null,
    hhiConcentration: Number(hhiConcentration.toFixed(4)),
    topContributors,
    byMonth,
    byQuarter,
    byCalendarYear,
    byIndianFy,
    bySector: groupSum(valid, (r) => r.sector, totalGross),
    byAssetClass: groupSum(valid, (r) => r.assetClass, totalGross),
    byAccount: groupSum(valid, (r) => `${r.portfolioName} · ${r.account}`, totalGross),
    byCurrency: groupSum(valid, (r) => r.currency, totalGross),
    byType: groupSum(valid, (r) => r.incomeType, totalGross),
  };
}
