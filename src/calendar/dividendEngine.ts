import { D, action, buy, sell, ticker, transfer, type Book, type Tx } from '../portfolio/model';
import type {
  DividendEntitlementAccountRow,
  DividendEntitlementResult,
  FinancialEvent,
  YieldMetrics,
} from './types';

function normalizeSymbolForMatch(sym: string): string {
  return sym.trim().toUpperCase().replace(/\.(NS|BO)$/, '');
}

export function getSettlementRuleLabel(market: FinancialEvent['market'], exDate: string): string {
  if (market === 'india') {
    return exDate >= '2023-01-27'
      ? 'India T+1 settlement (eligible if bought strictly before ex-date)'
      : 'India T+2 settlement (eligible if bought strictly before ex-date)';
  }
  if (market === 'us') {
    return exDate >= '2024-05-28'
      ? 'US T+1 settlement (eligible if bought strictly before ex-date)'
      : 'US T+2 settlement (eligible if bought strictly before ex-date)';
  }
  return 'Standard ex-date eligibility (holdings settled prior to ex-date)';
}

function txMatchesSymbol(t: Tx, targetSymbol: string, exactExchangeCheck = false): boolean {
  if (!t.symbol) return false;
  const txTicker = ticker(t).toUpperCase();
  const targetUpper = targetSymbol.toUpperCase();
  if (txTicker === targetUpper) return true;
  if (exactExchangeCheck) return false;
  return normalizeSymbolForMatch(txTicker) === normalizeSymbolForMatch(targetUpper);
}

interface AccountLot {
  qty: InstanceType<typeof D>;
  costPerShare: InstanceType<typeof D>;
  date: string;
}

/**
 * Replays ledger transactions chronologically per account up to (strictly before)
 * `exDate` so historical entitlement reflects shares actually owned on the
 * entitlement cutoff — even if sold later — and excludes shares bought on/after exDate.
 */
function replayHoldingsBeforeDate(
  book: Book,
  symbol: string,
  cutoffExDate: string,
  allowFractional: boolean,
  accountFilter?: string,
): {
  byAccount: Map<string, { qty: number; avgCost: number | null; unknownCost: boolean }>;
  totalQty: number;
} {
  const byAccount = new Map<string, { lots: AccountLot[]; unknownCost: boolean }>();
  const eligibleRows = book.rows
    .filter((t) => !t.void && t.date < cutoffExDate && txMatchesSymbol(t, symbol))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || a.created.localeCompare(b.created));

  const ensure = (acc: string) => {
    let entry = byAccount.get(acc);
    if (!entry) {
      entry = { lots: [], unknownCost: false };
      byAccount.set(acc, entry);
    }
    return entry;
  };

  for (const t of eligibleRows) {
    const qty = new D(t.qty || 0);
    const price = new D(t.price || 0);
    if (buy(t) || t.type === 'OPENING_BALANCE') {
      if (qty.lte(0)) continue;
      const entry = ensure(t.account);
      if (t.type === 'OPENING_BALANCE' && price.lte(0)) {
        entry.unknownCost = true;
      }
      entry.lots.push({ qty, costPerShare: price, date: t.date });
    } else if (sell(t)) {
      const entry = ensure(t.account);
      let remaining = qty;
      while (remaining.gt(0) && entry.lots.length > 0) {
        const lot = entry.lots[0];
        if (lot.qty.lte(remaining)) {
          remaining = remaining.minus(lot.qty);
          entry.lots.shift();
        } else {
          lot.qty = lot.qty.minus(remaining);
          remaining = new D(0);
        }
      }
    } else if (action(t)) {
      const entry = ensure(t.account);
      if (t.type === 'STOCK_SPLIT' && qty.gt(0)) {
        for (const lot of entry.lots) {
          lot.qty = lot.qty.times(qty);
          lot.costPerShare = lot.costPerShare.div(qty);
        }
      } else if (t.type === 'BONUS' && qty.gt(0)) {
        // Bonus adds additional shares at zero cost; total cost basis stays unchanged
        entry.lots.push({ qty, costPerShare: new D(0), date: t.date });
      }
    } else if (transfer(t)) {
      if (t.type === 'TRANSFER_OUT') {
        const entry = ensure(t.account);
        let remaining = qty;
        while (remaining.gt(0) && entry.lots.length > 0) {
          const lot = entry.lots[0];
          if (lot.qty.lte(remaining)) {
            remaining = remaining.minus(lot.qty);
            entry.lots.shift();
          } else {
            lot.qty = lot.qty.minus(remaining);
            remaining = new D(0);
          }
        }
      } else if (t.type === 'TRANSFER_IN') {
        const entry = ensure(t.account);
        entry.lots.push({ qty, costPerShare: price, date: t.date });
        if (price.lte(0)) entry.unknownCost = true;
      }
    }
  }

  const out = new Map<string, { qty: number; avgCost: number | null; unknownCost: boolean }>();
  let totalQty = new D(0);
  for (const [acc, entry] of byAccount.entries()) {
    if (accountFilter && accountFilter !== 'all' && acc !== accountFilter) continue;
    let sumQty = entry.lots.reduce((a, l) => a.plus(l.qty), new D(0));
    if (!allowFractional) {
      sumQty = sumQty.floor();
    }
    const sumCost = entry.lots.reduce((a, l) => a.plus(l.qty.times(l.costPerShare)), new D(0));
    const rawQty = entry.lots.reduce((a, l) => a.plus(l.qty), new D(0));
    if (sumQty.gt(0)) {
      totalQty = totalQty.plus(sumQty);
      out.set(acc, {
        qty: Number(sumQty.toFixed(allowFractional ? 8 : 0)),
        avgCost: entry.unknownCost || rawQty.lte(0) ? null : Number(sumCost.div(rawQty).toFixed(4)),
        unknownCost: entry.unknownCost,
      });
    }
  }

  return { byAccount: out, totalQty: Number(totalQty.toFixed(allowFractional ? 8 : 0)) };
}

function getCurrentHoldingsQty(book: Book, symbol: string, asOfDate: string, accountFilter?: string): number {
  const res = replayHoldingsBeforeDate(book, symbol, '9999-12-31', true, accountFilter);
  if (asOfDate && asOfDate < '9999-12-31') {
    const nextDay = new Date(Date.parse(`${asOfDate}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
    return replayHoldingsBeforeDate(book, symbol, nextDay, true, accountFilter).totalQty;
  }
  return res.totalQty;
}

/**
 * Calculates historical dividend entitlement using the transaction ledger,
 * preserving entitlement even after subsequent post-ex-date sales, and
 * NEVER marking a dividend as received simply because paymentDate passed.
 */
export function calculateDividendEntitlement(params: {
  event: FinancialEvent;
  book: Book | null;
  todayIso?: string;
  accountFilter?: string;
  allowFractional?: boolean;
}): DividendEntitlementResult {
  const { event, book, accountFilter = 'all' } = params;
  const todayIso = params.todayIso || new Date().toISOString().slice(0, 10);
  const symbol = event.symbol || '';
  const exDate = event.exDate || event.eventDate;
  const dividendPerShare = Number(event.amountPerUnit ?? 0);
  const isSpecial =
    String(event.metadata?.dividendType || '').toLowerCase() === 'special' ||
    /special/i.test(event.title);
  const allowFractional =
    params.allowFractional ?? (event.market === 'us' || event.assetClass === 'Fund' || event.assetClass === 'Crypto');
  const settlementRule = getSettlementRuleLabel(event.market, exDate);

  if (!book || !symbol) {
    return {
      eventId: event.eventId,
      symbol,
      exDate,
      recordDate: event.recordDate,
      paymentDate: event.paymentDate,
      currency: event.currency,
      dividendPerShare,
      settlementRule,
      eligibleQty: 0,
      currentQty: 0,
      expectedGrossDividend: 0,
      actualReceived: 0,
      status: event.amountPerUnit ? 'estimated' : 'unknown',
      isSpecial,
      accountBreakdown: [],
      auditNote: 'No portfolio ledger selected; showing announced per-share dividend.',
    };
  }

  const eligible = replayHoldingsBeforeDate(book, symbol, exDate, allowFractional, accountFilter);
  const currentQty = getCurrentHoldingsQty(book, symbol, todayIso, accountFilter);

  // Match actual recorded DIVIDEND transactions within [exDate, exDate + 90 days]
  const receiptRows = book.rows.filter(
    (t) =>
      !t.void &&
      t.type === 'DIVIDEND' &&
      txMatchesSymbol(t, symbol) &&
      (accountFilter === 'all' || t.account === accountFilter) &&
      t.date >= exDate &&
      t.date <= new Date(Date.parse(`${exDate}T00:00:00Z`) + 90 * 86400000).toISOString().slice(0, 10),
  );
  const actualReceived = Number(
    receiptRows
      .reduce((acc, t) => acc.plus(new D(t.price || 0)), new D(0))
      .toFixed(2),
  );

  const expectedGrossDividend = Number(
    new D(eligible.totalQty).times(dividendPerShare).toFixed(2),
  );

  const accountBreakdown: DividendEntitlementAccountRow[] = Array.from(eligible.byAccount.entries()).map(
    ([account, info]) => ({
      account,
      eligibleQty: info.qty,
      costBasisPerShare: info.avgCost,
      expectedGross: Number(new D(info.qty).times(dividendPerShare).toFixed(2)),
      status: info.unknownCost ? 'estimated' : dividendPerShare > 0 ? 'confirmed' : 'unknown',
      reason: info.unknownCost
        ? 'Opening position lacks full acquisition history'
        : `Eligible settled quantity held before ${exDate}`,
    }),
  );

  let status: DividendEntitlementResult['status'] = 'unknown';
  if (actualReceived > 0) {
    status = 'received';
  } else if (eligible.totalQty === 0) {
    status = event.amountPerUnit ? 'confirmed' : 'unknown';
  } else if (event.paymentDate && event.paymentDate < todayIso) {
    // CRITICAL: Never recognize receipt solely because paymentDate passed!
    status = 'overdue';
  } else if (dividendPerShare > 0) {
    status = exDate > todayIso ? 'estimated' : 'confirmed';
  }

  const auditNote =
    actualReceived > 0
      ? `Matched ${receiptRows.length} recorded dividend transaction(s) in ledger.`
      : eligible.totalQty > 0 && currentQty !== eligible.totalQty
        ? `Historical eligibility preserved: ${eligible.totalQty} shares held prior to ${exDate} (current holdings: ${currentQty}).`
        : eligible.totalQty === 0
          ? `0 eligible shares held prior to ex-date ${exDate}.`
          : status === 'overdue'
            ? `Expected payment date (${event.paymentDate}) has passed without a recorded receipt in the ledger.`
            : `${eligible.totalQty} eligible share(s) × ${event.currency} ${dividendPerShare.toFixed(2)} = ${event.currency} ${expectedGrossDividend.toFixed(2)}.`;

  return {
    eventId: event.eventId,
    symbol,
    exDate,
    recordDate: event.recordDate,
    paymentDate: event.paymentDate,
    currency: event.currency,
    dividendPerShare,
    settlementRule,
    eligibleQty: eligible.totalQty,
    currentQty,
    expectedGrossDividend,
    actualReceived,
    status,
    isSpecial,
    accountBreakdown,
    auditNote,
  };
}

/**
 * Calculates Trailing Dividend Yield, Forward Dividend Yield, and Yield on Cost.
 * Never auto-annualizes one-time special dividends and returns null YoC if cost is unknown.
 */
export function calculateYieldMetrics(params: {
  symbol: string;
  currency: string;
  spotPrice: number | null;
  avgCostPerShare: number | null;
  trailingRegularAnnualDps: number;
  trailingSpecialAnnualDps?: number;
  forwardAnnualDps?: number | null;
}): YieldMetrics {
  const {
    symbol,
    currency,
    spotPrice,
    avgCostPerShare,
    trailingRegularAnnualDps,
    trailingSpecialAnnualDps = 0,
    forwardAnnualDps = null,
  } = params;

  const hasSpot = spotPrice !== null && Number.isFinite(spotPrice) && spotPrice > 0;
  const hasCost = avgCostPerShare !== null && Number.isFinite(avgCostPerShare) && avgCostPerShare > 0;
  const regDps = Math.max(0, trailingRegularAnnualDps);
  const specDps = Math.max(0, trailingSpecialAnnualDps);

  const trailingYieldPct = hasSpot ? Number(((regDps / spotPrice!) * 100).toFixed(2)) : null;
  const forwardYieldPct =
    hasSpot && forwardAnnualDps !== null && forwardAnnualDps >= 0
      ? Number(((forwardAnnualDps / spotPrice!) * 100).toFixed(2))
      : null;
  const yieldOnCostPct = hasCost ? Number(((regDps / avgCostPerShare!) * 100).toFixed(2)) : null;

  return {
    symbol,
    currency,
    spotPrice,
    trailingRegularAnnualDps: regDps,
    trailingSpecialAnnualDps: specDps,
    forwardAnnualDps,
    avgCostPerShare: hasCost ? avgCostPerShare : null,
    trailingYieldPct,
    forwardYieldPct,
    yieldOnCostPct,
    includesSpecialNote:
      specDps > 0
        ? `Excludes one-time special dividend of ${currency} ${specDps.toFixed(2)}/sh from annualized yield.`
        : null,
  };
}
