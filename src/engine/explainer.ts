import type {
  AssetScenarioState,
  DcfAssumptions,
  EntryScorecard,
  PlainEnglishBlock,
  ScheduleOverrides,
  TickerProfile,
  TornadoShockMap,
  ValuationResult,
  WaccInputs,
} from '../types/valuation';
import { solveReverseDcf } from './reverseDcf';
import { createInitialScenarioState, evaluateScenarios } from './scenarios';
import { computeTornadoAnalysis } from './tornado';
import { formatCompactScale, formatMoney } from './valuation';

/**
 * 100% deterministic, zero-API-cost beginner scorecard & plain-English explainer
 * reading the active ticker's live DCF or Residual Income state.
 */
export function buildEntryScorecard(
  ticker: TickerProfile,
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  valuation: ValuationResult,
): EntryScorecard {
  const sym = ticker.currencySymbol;
  const unit = ticker.unitLabel;
  const isBank = valuation.methodology === 'residual_income';
  const fair = valuation.bridge.intrinsicPerShare;
  const spot = ticker.spotPrice;
  const upside = valuation.upsidePct;
  const tvShare = valuation.diagnostics.tvShareOfEvPct;

  // Check if any projected FCFF / Excess Return is negative
  const hasNegativeCashFlow = valuation.rows.some((r) => r.fcff < 0);
  const netDebt =
    valuation.bridge.totalDebt +
    valuation.bridge.minorityInterest +
    valuation.bridge.preferredStock -
    valuation.bridge.cashAndInvestments;
  const heavyNetDebt =
    !isBank &&
    valuation.bridge.enterpriseValue > 0 &&
    netDebt / valuation.bridge.enterpriseValue > 0.4;

  // 1. Entry Signal Verdict
  let signal: EntryScorecard['signal'] = 'Fairly Priced — Watchlist Hold';
  let signalTone: EntryScorecard['signalTone'] = 'neutral';

  if (
    tvShare > 85 ||
    !valuation.diagnostics.isConvergent ||
    (!isBank && hasNegativeCashFlow)
  ) {
    signal = 'High Caution / Speculative';
    signalTone = 'negative';
  } else if (upside > 15 && !heavyNetDebt) {
    signal = 'Attractive Entry Zone';
    signalTone = 'positive';
  } else if (upside < -15) {
    signal = 'Expensive — Wait for a Pullback';
    signalTone = 'negative';
  } else {
    signal = 'Fairly Priced — Watchlist Hold';
    signalTone = 'neutral';
  }

  // 2. What's Good (Green) & What's Bad / Watch Out (Red)
  const whatsGood: string[] = [];
  const whatsBad: string[] = [];

  if (upside >= 10) {
    whatsGood.push(
      `Margin of safety: trading ${upside.toFixed(1)}% below modeled fair value (${formatMoney(fair, sym)}).`,
    );
  } else if (upside <= -10) {
    whatsBad.push(
      `Priced ${Math.abs(upside).toFixed(1)}% above modeled fair value (${formatMoney(fair, sym)}).`,
    );
  }

  if (isBank) {
    if (assumptions.roe > valuation.effectiveDiscountRate) {
      whatsGood.push(
        `Value-creating ROE (${assumptions.roe.toFixed(1)}%) exceeds Cost of Equity (${valuation.effectiveDiscountRate.toFixed(1)}%).`,
      );
    } else {
      whatsBad.push(
        `ROE (${assumptions.roe.toFixed(1)}%) trails Cost of Equity (${valuation.effectiveDiscountRate.toFixed(1)}%).`,
      );
    }
  } else {
    if (assumptions.ebitMargin >= 15) {
      whatsGood.push(
        `Healthy operating profit margin (${assumptions.ebitMargin.toFixed(1)}% EBIT margin).`,
      );
    } else if (assumptions.ebitMargin < 10) {
      whatsBad.push(
        `Thin operating margin (${assumptions.ebitMargin.toFixed(1)}%) leaves smaller error cushion.`,
      );
    }

    if (!hasNegativeCashFlow) {
      whatsGood.push('Positive projected Free Cash Flow across all forecast years.');
    } else {
      whatsBad.push('Negative Free Cash Flow in one or more forecast years.');
    }

    if (netDebt <= 0) {
      whatsGood.push(
        `Net cash balance sheet adds ${formatMoney(Math.abs(netDebt) / Math.max(0.001, valuation.bridge.dilutedShares), sym)}/sh.`,
      );
    } else if (heavyNetDebt) {
      whatsBad.push(
        `Heavy net debt reduces shareholder value by ${formatMoney(netDebt / Math.max(0.001, valuation.bridge.dilutedShares), sym)}/sh.`,
      );
    }
  }

  if (waccInputs.beta <= 1.0) {
    whatsGood.push(`Lower market volatility (Beta ${waccInputs.beta.toFixed(2)}x ≤ 1.0).`);
  } else if (waccInputs.beta > 1.3) {
    whatsBad.push(`High market volatility (Beta ${waccInputs.beta.toFixed(2)}x > 1.3).`);
  }

  if (tvShare > 75) {
    whatsBad.push(
      `${tvShare.toFixed(0)}% of value sits in distant Terminal Value (>75% watch level).`,
    );
  } else {
    whatsGood.push(
      `Balanced horizon: ${(100 - tvShare).toFixed(0)}% of value comes from explicit forecast years.`,
    );
  }

  if (!valuation.diagnostics.isConvergent) {
    whatsBad.push('Perpetuity growth g ≥ Cost of Capital Ko (model diverges).');
  }

  if ((ticker.estimatedFields || []).length > 0) {
    whatsBad.push(
      `Patchy feed: ${(ticker.estimatedFields || []).join(', ')} marked "Est." — verify inline.`,
    );
  }

  if (whatsGood.length === 0) {
    whatsGood.push(
      `Established ${ticker.sector} franchise with ${formatCompactScale(ticker.ltmRevenue, sym, unit)} LTM revenue.`,
    );
  }
  if (whatsBad.length === 0) {
    whatsBad.push(
      `Valuation remains sensitive to a ±0.50% shift in ${isBank ? 'Ke' : 'WACC'}.`,
    );
  }

  // 3. Classic 4 structured narrative blocks
  const explicitShare = Math.max(0, 100 - tvShare);
  const verdictTone: 'positive' | 'negative' | 'neutral' =
    upside >= 10 ? 'positive' : upside <= -10 ? 'negative' : 'neutral';

  const cashDebtBlock = isBank
    ? {
        label: '3. Book Equity Anchor',
        headline: `Opening Book: ${formatMoney(valuation.bridge.currentBookValue / Math.max(0.0001, valuation.bridge.dilutedShares), sym)}/sh`,
        detail:
          'For banks, deposits are raw material rather than financing debt, so valuation builds directly on Book Equity plus excess ROE.',
        tone: 'neutral' as const,
      }
    : netDebt <= 0
      ? {
          label: '3. Cash vs. Debt Effect',
          headline: `Net Cash Adds +${formatMoney(Math.abs(netDebt) / Math.max(0.0001, valuation.bridge.dilutedShares), sym)}/sh`,
          detail: `Cash (${formatCompactScale(valuation.bridge.cashAndInvestments, sym, unit)}) exceeds Debt, lifting shareholder value per share.`,
          tone: 'positive' as const,
        }
      : {
          label: '3. Cash vs. Debt Effect',
          headline: `Net Debt Subtracts ${formatMoney(netDebt / Math.max(0.0001, valuation.bridge.dilutedShares), sym)}/sh`,
          detail: `Debt (${formatCompactScale(valuation.bridge.totalDebt, sym, unit)}) and minority claims outweigh cash, lowering equity value.`,
          tone: 'negative' as const,
        };

  const centerRow = valuation.sensitivity.cells[2];
  const lowRateCell = centerRow?.[1];
  const highRateCell = centerRow?.[3];
  let riskHeadline = 'Rate Sensitivity Watch';
  let riskDetail = `A ±50 bps move in ${isBank ? 'Ke' : 'WACC'} shifts valuation materially.`;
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
    riskDetail = `Moving ${isBank ? 'Ke' : 'WACC'} by ±0.50% swings Fair Value across a ${swingPct.toFixed(1)}% band.`;
  }

  return {
    signal,
    signalTone,
    headline: `${ticker.name}: ${formatMoney(fair, sym)} Fair vs ${formatMoney(spot, sym)} Spot`,
    whatsGood: whatsGood.slice(0, 4),
    whatsBad: whatsBad.slice(0, 4),
    blocks: [
      {
        label: '1. The Verdict',
        headline:
          upside >= 0
            ? `Undervalued by ${upside.toFixed(1)}%`
            : `Overvalued by ${Math.abs(upside).toFixed(1)}%`,
        detail: `Models at ${formatMoney(fair, sym)}/sh vs current spot ${formatMoney(spot, sym)} over ${assumptions.horizonYears} years.`,
        tone: verdictTone,
      },
      {
        label: '2. Where Value Comes From',
        headline: `${explicitShare.toFixed(0)}% Near-Term · ${tvShare.toFixed(0)}% Terminal`,
        detail: `${formatCompactScale(valuation.bridge.pvExplicit, sym, unit)} from Years 1–${assumptions.horizonYears} and ${formatCompactScale(valuation.bridge.pvTerminal, sym, unit)} from Terminal Value.`,
        tone: tvShare > 75 ? 'negative' : 'neutral',
      },
      cashDebtBlock,
      {
        label: '4. Main Risk to Watch',
        headline: riskHeadline,
        detail: riskDetail,
        tone: 'neutral',
      },
    ],
    disclaimer:
      'Generated from your live model assumptions — for educational analysis, not registered investment advice.',
  };
}

/**
 * Deterministic risk & expectations summary for Axiom Copilot synthesizing
 * Reverse DCF, Scenario dispersion, and Tornado driver exposure.
 */
export function buildAdvancedRiskObservations(params: {
  ticker: TickerProfile;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  overrides: ScheduleOverrides;
  valuation: ValuationResult;
  scenarioState?: AssetScenarioState;
  tornadoShocks?: TornadoShockMap;
}): PlainEnglishBlock[] {
  const {
    ticker,
    assumptions,
    waccInputs,
    overrides,
    valuation,
    scenarioState,
    tornadoShocks,
  } = params;
  const sym = ticker.currencySymbol;
  const isBank = valuation.methodology === 'residual_income';

  const revDcf = solveReverseDcf(ticker, assumptions, waccInputs, overrides);
  const effectiveScenarioState =
    scenarioState ??
    createInitialScenarioState(assumptions, waccInputs, valuation.methodology);
  const scenarios = evaluateScenarios(
    ticker,
    assumptions,
    waccInputs,
    overrides,
    effectiveScenarioState,
  );
  const tornado = computeTornadoAnalysis(
    ticker,
    assumptions,
    waccInputs,
    overrides,
    tornadoShocks,
  );

  const blocks: PlainEnglishBlock[] = [];

  // 1. Market Expectations vs Historical Performance
  if (revDcf.status === 'solved' && revDcf.solvedRatePct !== null) {
    const gapHist = revDcf.diffVsHistoricalPp;
    const tone: PlainEnglishBlock['tone'] =
      gapHist !== null && gapHist > 4
        ? 'negative'
        : gapHist !== null && gapHist < -2
          ? 'positive'
          : 'neutral';
    const histCmp =
      revDcf.historicalCagrPct !== null
        ? ` vs ${revDcf.historicalCagrPct.toFixed(1)}% historical (${gapHist! >= 0 ? '+' : ''}${gapHist!.toFixed(1)} pp)`
        : '';
    blocks.push({
      label: 'Market Expectations (Reverse DCF)',
      headline: `${revDcf.solvedRatePct.toFixed(1)}% ${isBank ? 'Implied ROE' : 'Implied Growth'}${histCmp}`,
      detail: revDcf.narrative,
      tone,
    });
  } else {
    blocks.push({
      label: 'Market Expectations (Reverse DCF)',
      headline:
        revDcf.status === 'ambiguous_multiple'
          ? 'Multiple Implied Solutions'
          : 'Outside Bounded Range',
      detail: revDcf.statusMessage,
      tone: 'neutral',
    });
  }

  // 2. Scenario Uncertainty
  const bearFv = scenarios.outcomes.bear.fairValuePerShare;
  const bullFv = scenarios.outcomes.bull.fairValuePerShare;
  const spreadPct =
    valuation.bridge.intrinsicPerShare > 0
      ? ((bullFv - bearFv) / valuation.bridge.intrinsicPerShare) * 100
      : 0;
  const pwFv = scenarios.weightedFairValue;
  blocks.push({
    label: 'Scenario Valuation Uncertainty',
    headline: `${formatMoney(bearFv, sym, 0)} – ${formatMoney(bullFv, sym, 0)} Bear-to-Bull`,
    detail:
      pwFv !== null
        ? `Probability-weighted estimate is ${formatMoney(pwFv, sym)} (${scenarios.expectedUpsidePct! >= 0 ? '+' : ''}${scenarios.expectedUpsidePct!.toFixed(1)}% vs spot), with a ${spreadPct.toFixed(0)}% Bear–Bull dispersion band.`
        : `Bear–Bull spread spans ${spreadPct.toFixed(0)}% of Base Case fair value. Set scenario weights to 100% to compute a weighted estimate.`,
    tone:
      pwFv !== null && ticker.spotPrice > 0
        ? pwFv > ticker.spotPrice * 1.1
          ? 'positive'
          : pwFv < ticker.spotPrice * 0.9
            ? 'negative'
            : 'neutral'
        : 'neutral',
  });

  // 3. Primary Assumption Exposure (Tornado)
  if (tornado.topDriver) {
    const top = tornado.topDriver;
    const second = tornado.items[1];
    blocks.push({
      label: 'Primary Valuation Risk Driver',
      headline: `${top.label} (±${top.shockMagnitude.toFixed(1)}${top.unit} → ${formatMoney(top.rangeAbs, sym, 0)} swing)`,
      detail: second
        ? `${tornado.insightText} Second-largest exposure is ${second.label} (${formatMoney(second.rangeAbs, sym, 0)}/sh swing).`
        : tornado.insightText,
      tone: 'neutral',
    });
  }

  return blocks;
}
