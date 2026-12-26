import { D, blank, buy, sell, action, transfer, ticker, type Book, type Tx } from '../portfolio/model';
import type { FinancialEvent } from './types';

export interface CorporateActionImpactPreview {
  eventId: string;
  symbol: string;
  actionType: FinancialEvent['category'];
  ratioLabel: string;
  beforeQty: number;
  beforeAvgCost: number | null;
  beforeTotalCost: number | null;
  afterQty: number;
  afterAvgCost: number | null;
  afterTotalCost: number | null;
  additionalShares: number;
  estimatedSubscriptionCost: number | null;
  estimatedTenderValue: number | null;
  alreadyRecordedInLedger: boolean;
  requiresConfirmation: boolean;
  warning: string;
  proposedTx: Tx | null;
}

function parseRatio(ratio?: string, fallbackNumerator?: number, fallbackDenominator?: number): { num: number; den: number } {
  if (fallbackNumerator && fallbackDenominator && fallbackDenominator > 0) {
    return { num: fallbackNumerator, den: fallbackDenominator };
  }
  if (!ratio) return { num: 1, den: 1 };
  const parts = ratio.split(/[:/]/).map((s) => Number(s.trim()));
  if (parts.length === 2 && parts[0] > 0 && parts[1] > 0 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return { num: parts[0], den: parts[1] };
  }
  return { num: 1, den: 1 };
}

function getHoldingBefore(book: Book | null, symbol: string, cutoffDate: string, account = 'all') {
  if (!book || !symbol) return { qty: 0, totalCost: 0, avgCost: null as number | null };
  const norm = symbol.toUpperCase().replace(/\.(NS|BO)$/, '');
  let qty = new D(0);
  let totalCost = new D(0);
  const rows = book.rows
    .filter((t) => !t.void && t.date < cutoffDate && (account === 'all' || t.account === account))
    .filter((t) => t.symbol && ticker(t).toUpperCase().replace(/\.(NS|BO)$/, '') === norm)
    .sort((a, b) => a.date.localeCompare(b.date) || a.created.localeCompare(b.created));

  for (const t of rows) {
    const q = new D(t.qty || 0);
    const p = new D(t.price || 0);
    if (buy(t) || t.type === 'OPENING_BALANCE') {
      qty = qty.plus(q);
      totalCost = totalCost.plus(q.times(p));
    } else if (sell(t)) {
      if (qty.gt(0)) {
        const avg = totalCost.div(qty);
        const sold = D.min(qty, q);
        qty = qty.minus(sold);
        totalCost = totalCost.minus(sold.times(avg));
      }
    } else if (action(t)) {
      if (t.type === 'STOCK_SPLIT' && q.gt(0)) {
        qty = qty.times(q);
      } else if (t.type === 'BONUS' && q.gt(0)) {
        qty = qty.plus(q);
      }
    } else if (transfer(t) && t.type === 'TRANSFER_OUT') {
      if (qty.gt(0)) {
        const avg = totalCost.div(qty);
        const out = D.min(qty, q);
        qty = qty.minus(out);
        totalCost = totalCost.minus(out.times(avg));
      }
    } else if (transfer(t) && t.type === 'TRANSFER_IN') {
      qty = qty.plus(q);
      totalCost = totalCost.plus(q.times(p));
    }
  }
  const nQty = Number(qty.toFixed(6));
  const nCost = Number(totalCost.toFixed(2));
  return {
    qty: nQty,
    totalCost: nCost,
    avgCost: nQty > 0 ? Number(totalCost.div(qty).toFixed(4)) : null,
  };
}

/**
 * Generates an auditable, non-destructive impact preview for corporate actions.
 * Prevents duplicate accounting by checking existing ledger rows and NEVER
 * auto-subscribes rights issues or assumes full buyback acceptance.
 */
export function previewCorporateActionImpact(params: {
  event: FinancialEvent;
  book: Book | null;
  account?: string;
}): CorporateActionImpactPreview {
  const { event, book, account = 'all' } = params;
  const symbol = event.symbol || '';
  const effDate = event.exDate || event.effectiveDate || event.eventDate;
  const holding = getHoldingBefore(book, symbol, effDate, account);
  const { num, den } = parseRatio(
    event.ratio,
    Number(event.metadata?.numerator) || undefined,
    Number(event.metadata?.denominator) || undefined,
  );
  const ratioFactor = num / den;

  const normSym = symbol.toUpperCase().replace(/\.(NS|BO)$/, '');
  const alreadyRecordedInLedger = Boolean(
    book?.rows.some(
      (t) =>
        !t.void &&
        t.symbol &&
        ticker(t).toUpperCase().replace(/\.(NS|BO)$/, '') === normSym &&
        ((event.category === 'stock_split' || event.category === 'reverse_split') && t.type === 'STOCK_SPLIT' ||
          (event.category === 'bonus_issue' && t.type === 'BONUS')) &&
        Math.abs(Date.parse(t.date) - Date.parse(effDate)) <= 10 * 86400000,
    ),
  );

  let afterQty = holding.qty;
  let afterAvgCost = holding.avgCost;
  let afterTotalCost: number | null = holding.qty > 0 ? holding.totalCost : null;
  let additionalShares = 0;
  let estimatedSubscriptionCost: number | null = null;
  let estimatedTenderValue: number | null = null;
  let warning = 'Review official exchange/issuer circular before confirming any portfolio record change.';
  let proposedTx: Tx | null = null;

  if (event.category === 'stock_split' || event.category === 'reverse_split') {
    afterQty = Number(new D(holding.qty).times(ratioFactor).toFixed(6));
    afterAvgCost = holding.avgCost !== null ? Number(new D(holding.avgCost).div(ratioFactor).toFixed(4)) : null;
    afterTotalCost = holding.qty > 0 ? holding.totalCost : null; // Total acquisition cost unchanged!
    additionalShares = Number((afterQty - holding.qty).toFixed(6));
    warning = alreadyRecordedInLedger
      ? 'Matching STOCK_SPLIT transaction already exists in this ledger — do not apply twice.'
      : 'Total acquisition cost remains unchanged; per-share cost adjusts by the split ratio.';
    if (holding.qty > 0 && !alreadyRecordedInLedger) {
      proposedTx = {
        ...blank(account === 'all' ? book?.accounts[0] || 'Main' : account, event.currency),
        date: effDate,
        type: 'STOCK_SPLIT',
        asset: event.market === 'india' ? 'Indian' : 'Foreign',
        exchange: event.exchange || (event.market === 'india' ? 'NSE' : 'US'),
        symbol: symbol.replace(/\.(NS|BO)$/, ''),
        qty: String(Number(ratioFactor.toFixed(8))),
        price: '',
        notes: `Corporate action preview: ${event.ratio || `${num}:${den}`} (${event.source})`,
      };
    }
  } else if (event.category === 'bonus_issue') {
    additionalShares = Math.floor(holding.qty * ratioFactor);
    afterQty = holding.qty + additionalShares;
    afterAvgCost = afterQty > 0 && holding.totalCost > 0 ? Number(new D(holding.totalCost).div(afterQty).toFixed(4)) : null;
    afterTotalCost = holding.qty > 0 ? holding.totalCost : null;
    warning = alreadyRecordedInLedger
      ? 'Matching BONUS transaction already exists in this ledger — do not apply twice.'
      : 'Economic average cost drops while total acquisition cost stays unchanged. Statutory tax-lot treatment may assign zero cost basis to bonus shares separately.';
    if (additionalShares > 0 && !alreadyRecordedInLedger) {
      proposedTx = {
        ...blank(account === 'all' ? book?.accounts[0] || 'Main' : account, event.currency),
        date: effDate,
        type: 'BONUS',
        asset: event.market === 'india' ? 'Indian' : 'Foreign',
        exchange: event.exchange || (event.market === 'india' ? 'NSE' : 'US'),
        symbol: symbol.replace(/\.(NS|BO)$/, ''),
        qty: String(additionalShares),
        price: '',
        notes: `Bonus issue ${event.ratio || `${num}:${den}`} (${event.source})`,
      };
    }
  } else if (event.category === 'rights_issue') {
    const issuePrice = Number(event.metadata?.issuePrice ?? event.amountPerUnit ?? 0);
    const entitled = Math.floor(holding.qty * ratioFactor);
    additionalShares = entitled;
    estimatedSubscriptionCost = issuePrice > 0 ? Number(new D(entitled).times(issuePrice).toFixed(2)) : null;
    warning = 'Rights issues are NEVER auto-subscribed. Check renunciation deadline and issue price vs market price before applying.';
  } else if (event.category === 'buyback') {
    const buybackPrice = Number(event.metadata?.buybackPrice ?? event.amountPerUnit ?? 0);
    estimatedTenderValue = buybackPrice > 0 && holding.qty > 0 ? Number(new D(holding.qty).times(buybackPrice).toFixed(2)) : null;
    warning = 'Estimated value assumes 100% tendering; actual buyback acceptance ratios vary and are NEVER assumed complete.';
  }

  return {
    eventId: event.eventId,
    symbol,
    actionType: event.category,
    ratioLabel: event.ratio || `${num}:${den}`,
    beforeQty: holding.qty,
    beforeAvgCost: holding.avgCost,
    beforeTotalCost: holding.qty > 0 ? holding.totalCost : null,
    afterQty,
    afterAvgCost,
    afterTotalCost,
    additionalShares,
    estimatedSubscriptionCost,
    estimatedTenderValue,
    alreadyRecordedInLedger,
    requiresConfirmation: true,
    warning,
    proposedTx,
  };
}
