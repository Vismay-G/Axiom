import type {
  DcfAssumptions,
  PlainEnglishExplanation,
  TickerProfile,
  ValuationResult,
  WaccInputs,
} from '../types/valuation';
import { formatCompactScale, formatMoney } from './valuation';

/**
 * 100% deterministic, zero-API-cost plain-English narrative generator
 * summarizing the active stock's live DCF or Residual Income valuation.
 */
export function explainValuation(
  ticker: TickerProfile,
  assumptions: DcfAssumptions,
  _waccInputs: WaccInputs,
  valuation: ValuationResult,
): PlainEnglishExplanation {
  const sym = ticker.currencySymbol;
  const unit = ticker.unitLabel;
  const isBank = valuation.methodology === 'residual_income';
  const fair = valuation.bridge.intrinsicPerShare;
  const spot = ticker.spotPrice;
  const upside = valuation.upsidePct;

  // 1. The Verdict
  let verdictTone: 'positive' | 'negative' | 'neutral' = 'neutral';
  let verdictHeadline = 'Roughly Fairly Valued';
  if (upside >= 10) {
    verdictTone = 'positive';
    verdictHeadline = `Undervalued by ${upside.toFixed(1)}%`;
  } else if (upside <= -10) {
    verdictTone = 'negative';
    verdictHeadline = `Overvalued by ${Math.abs(upside).toFixed(1)}%`;
  } else if (upside >= 0) {
    verdictTone = 'positive';
    verdictHeadline = `Near Fair Value (+${upside.toFixed(1)}%)`;
  } else {
    verdictTone = 'negative';
    verdictHeadline = `Near Fair Value (${upside.toFixed(1)}%)`;
  }

  const verdictDetail = `${ticker.name} models at ${formatMoney(fair, sym)} per share versus today’s market price of ${formatMoney(spot, sym)} under ${assumptions.horizonYears}-year ${isBank ? 'Residual Income' : 'FCFF'} assumptions.`;

  // 2. Where the Value Comes From
  const tvShare = valuation.diagnostics.tvShareOfEvPct;
  const explicitShare = Math.max(0, 100 - tvShare);
  const tvFlag =
    tvShare > 75
      ? ' Long-term assumptions carry over 75% of the weight, so small changes to terminal growth or discount rate matter greatly.'
      : ' Explicit near-term cash flows anchor a healthy share of total value.';

  const valueSourceHeadline = isBank
    ? `${tvShare.toFixed(0)}% from Long-Term Excess Returns`
    : `${explicitShare.toFixed(0)}% Near-Term · ${tvShare.toFixed(0)}% Terminal`;

  const valueSourceDetail = isBank
    ? `Starting Book Value (${formatCompactScale(valuation.bridge.currentBookValue, sym, unit)}) plus ${assumptions.horizonYears} years of excess returns above ${valuation.effectiveDiscountRate.toFixed(2)}% Ke.${tvFlag}`
    : `${formatCompactScale(valuation.bridge.pvExplicit, sym, unit)} comes from Years 1–${assumptions.horizonYears} cash flows and ${formatCompactScale(valuation.bridge.pvTerminal, sym, unit)} comes from Terminal Value.${tvFlag}`;

  // 3. Cash vs. Debt Effect
  let cashDebtHeadline = 'Balance Sheet Neutral';
  let cashDebtDetail = '';
  let cashDebtTone: 'positive' | 'negative' | 'neutral' = 'neutral';

  if (isBank) {
    const bvPerShare =
      valuation.bridge.currentBookValue /
      Math.max(0.0001, valuation.bridge.dilutedShares);
    cashDebtHeadline = `Book Anchor: ${formatMoney(bvPerShare, sym)}/sh`;
    cashDebtDetail = `For banks, deposits and debt are operating raw materials rather than financing, so valuation starts from ${formatMoney(bvPerShare, sym)}/sh of Book Equity instead of an EV-to-Debt bridge.`;
  } else {
    const netAdjustment =
      valuation.bridge.cashAndInvestments -
      valuation.bridge.totalDebt -
      valuation.bridge.minorityInterest -
      valuation.bridge.preferredStock;
    const perShareAdj =
      netAdjustment / Math.max(0.0001, valuation.bridge.dilutedShares);

    if (netAdjustment >= 0) {
      cashDebtTone = 'positive';
      cashDebtHeadline = `Net Cash Adds +${formatMoney(perShareAdj, sym)}/sh`;
      cashDebtDetail = `Cash (${formatCompactScale(valuation.bridge.cashAndInvestments, sym, unit)}) exceeds Debt and minority claims, lifting shareholder value by ${formatMoney(perShareAdj, sym)} per share.`;
    } else {
      cashDebtTone = 'negative';
      cashDebtHeadline = `Net Debt Subtracts ${formatMoney(Math.abs(perShareAdj), sym)}/sh`;
      cashDebtDetail = `Total Debt (${formatCompactScale(valuation.bridge.totalDebt, sym, unit)}) and minority claims outweigh cash, reducing shareholder value by ${formatMoney(Math.abs(perShareAdj), sym)} per share.`;
    }
  }

  // 4. Main Risk to Watch (±50 bps WACC/Ke swing from 5x5 sensitivity grid)
  const centerRow = valuation.sensitivity.cells[2];
  const lowRateCell = centerRow?.[1]; // -50 bps WACC/Ke
  const highRateCell = centerRow?.[3]; // +50 bps WACC/Ke

  let riskHeadline = 'Rate Sensitivity Watch';
  let riskDetail = `A ±50 bps move in ${isBank ? 'Cost of Equity' : 'WACC'} shifts valuation materially.`;

  if (
    lowRateCell &&
    highRateCell &&
    !lowRateCell.isInvalid &&
    !highRateCell.isInvalid
  ) {
    const lo = Math.min(lowRateCell.intrinsicPerShare, highRateCell.intrinsicPerShare);
    const hi = Math.max(lowRateCell.intrinsicPerShare, highRateCell.intrinsicPerShare);
    const swingPct = fair > 0 ? ((hi - lo) / fair) * 100 : 0;
    riskHeadline = `±50 bps Rate Swing: ${formatMoney(lo, sym, 0)}–${formatMoney(hi, sym, 0)}`;
    riskDetail = `Moving ${isBank ? 'Ke' : 'WACC'} by just ±0.50% around ${valuation.effectiveDiscountRate.toFixed(2)}% swings Fair Value across a ${swingPct.toFixed(1)}% range (${formatMoney(lo, sym)} to ${formatMoney(hi, sym)}).`;
  }

  return {
    title: 'Plain-English Breakdown',
    blocks: [
      {
        label: '1. The Verdict',
        headline: verdictHeadline,
        detail: verdictDetail,
        tone: verdictTone,
      },
      {
        label: '2. Where Value Comes From',
        headline: valueSourceHeadline,
        detail: valueSourceDetail,
        tone: tvShare > 75 ? 'negative' : 'neutral',
      },
      {
        label: '3. Cash vs. Debt Effect',
        headline: cashDebtHeadline,
        detail: cashDebtDetail,
        tone: cashDebtTone,
      },
      {
        label: '4. Main Risk to Watch',
        headline: riskHeadline,
        detail: riskDetail,
        tone: 'neutral',
      },
    ],
  };
}
