import { isFinancialInstitution } from '../../engine/residualIncome';
import { solveReverseDcf } from '../../engine/reverseDcf';
import { createInitialScenarioState, evaluateScenarios } from '../../engine/scenarios';
import { computeTornadoAnalysis } from '../../engine/tornado';
import { isEtfOrFund } from '../../engine/valuation';
import type {
  AssetScenarioState,
  DcfAssumptions,
  HistoricalYear,
  ScheduleOverrides,
  TickerProfile,
  TornadoShockMap,
  ValuationResult,
  WaccInputs,
} from '../../types/valuation';
import type {
  AssessmentTone,
  EquitySnapshotModel,
  MoneyBreakdown,
  SnapshotAssessmentCard,
  SnapshotClaim,
  SnapshotPoint,
  SnapshotValuationBlock,
  SnapshotValuationInsightsBlock,
} from '../types/snapshot';
import {
  countWords,
  formatCompactScale,
  formatMoney,
  formatPer100Amount,
  formatSignedPct,
  formatSnapshotDate,
} from '../utils/formatters';
import { buildEquityTrustInfo, resolveFreshnessState } from './provenance';

interface ComparablePair {
  current: HistoricalYear;
  previous: HistoricalYear;
  comparisonLabel: string;
}

type SignTransition = 'normal' | 'loss_to_profit' | 'profit_to_loss' | 'both_negative' | 'invalid_base';

function isQuarterlyLabel(label: string): boolean {
  return /\bQ[1-4]\b/i.test(label) || /^\d{4}Q[1-4]$/i.test(label.trim());
}

/**
 * Selects the two most recent 12-month reporting periods without ever mixing
 * quarterly rows with annual/LTM rows.
 */
export function selectComparableAnnualPair(
  historical: HistoricalYear[],
): ComparablePair | null {
  const annualRows = historical.filter(
    (row) => row && row.year && !isQuarterlyLabel(row.year),
  );
  if (annualRows.length < 2) return null;

  const current = annualRows[annualRows.length - 1];
  for (let i = annualRows.length - 2; i >= 0; i--) {
    const prev = annualRows[i];
    if (prev.year !== current.year) {
      return {
        current,
        previous: prev,
        comparisonLabel: `${prev.year} vs ${current.year}`,
      };
    }
  }
  return null;
}

export function analyzeGrowthChange(
  current: number,
  previous: number,
): { pct: number | null; transition: SignTransition } {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) {
    return { pct: null, transition: 'invalid_base' };
  }
  if (previous <= 0 && current > 0) {
    return { pct: null, transition: previous === 0 ? 'invalid_base' : 'loss_to_profit' };
  }
  if (previous > 0 && current < 0) {
    return { pct: null, transition: 'profit_to_loss' };
  }
  if (previous < 0 && current <= 0) {
    return { pct: null, transition: 'both_negative' };
  }
  if (previous === 0) {
    return { pct: null, transition: 'invalid_base' };
  }
  return {
    pct: ((current - previous) / previous) * 100,
    transition: 'normal',
  };
}

function extractFirstSentence(text?: string): string | null {
  if (!text) return null;
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length < 15) return null;
  const match = clean.match(/^(.{25,175}?[.!?])(?:\s|$)/);
  if (match) return match[1].trim();
  return clean.length <= 165 ? clean : `${clean.slice(0, 160).trim()}…`;
}

function detectCustomAssumptions(
  ticker: TickerProfile,
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  overrides: ScheduleOverrides,
  isBank: boolean,
): string[] {
  const notes: string[] = [];
  const def = ticker.defaultAssumptions;
  const defWacc = ticker.defaultWacc;

  if (isBank) {
    if (Math.abs(assumptions.roe - def.roe) > 0.05) {
      notes.push(`Return on Equity set to ${assumptions.roe.toFixed(1)}% (default ${def.roe.toFixed(1)}%)`);
    }
    if (Math.abs(assumptions.retentionRatio - def.retentionRatio) > 0.05) {
      notes.push(`Earnings retention set to ${assumptions.retentionRatio.toFixed(0)}% (default ${def.retentionRatio.toFixed(0)}%)`);
    }
  } else {
    if (Math.abs(assumptions.revenueGrowth - def.revenueGrowth) > 0.05) {
      notes.push(`Sales growth set to ${assumptions.revenueGrowth.toFixed(1)}% (default ${def.revenueGrowth.toFixed(1)}%)`);
    }
    if (Math.abs(assumptions.ebitMargin - def.ebitMargin) > 0.05) {
      notes.push(`Operating margin set to ${assumptions.ebitMargin.toFixed(1)}% (default ${def.ebitMargin.toFixed(1)}%)`);
    }
    if (Math.abs(assumptions.capexPctRev - def.capexPctRev) > 0.05) {
      notes.push(`CapEx % of sales set to ${assumptions.capexPctRev.toFixed(1)}% (default ${def.capexPctRev.toFixed(1)}%)`);
    }
  }

  if (Math.abs(assumptions.terminalGrowth - def.terminalGrowth) > 0.05) {
    notes.push(`Long-term growth set to ${assumptions.terminalGrowth.toFixed(1)}% (default ${def.terminalGrowth.toFixed(1)}%)`);
  }
  if (assumptions.horizonYears !== def.horizonYears) {
    notes.push(`Forecast horizon set to ${assumptions.horizonYears} years (default ${def.horizonYears} years)`);
  }
  if (assumptions.terminalMethod !== def.terminalMethod) {
    notes.push(`Terminal method switched to ${assumptions.terminalMethod === 'multiple' ? 'Exit Multiple' : 'Gordon Growth'}`);
  }
  if (assumptions.useCustomWacc) {
    notes.push(`Custom discount rate override active (${assumptions.waccOverride.toFixed(2)}%)`);
  } else if (
    Math.abs(waccInputs.riskFreeRate - defWacc.riskFreeRate) > 0.02 ||
    Math.abs(waccInputs.beta - defWacc.beta) > 0.02
  ) {
    notes.push('Discount rate inputs modified from defaults');
  }

  const overrideCount = Object.keys(overrides).length;
  if (overrideCount > 0) {
    notes.push(`${overrideCount} custom forecast schedule cell override${overrideCount === 1 ? '' : 's'} active`);
  }

  return notes;
}

export function buildEquitySnapshot(params: {
  ticker: TickerProfile;
  valuation: ValuationResult;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  overrides: ScheduleOverrides;
  scenarioState?: AssetScenarioState;
  tornadoShocks?: TornadoShockMap;
  calculationTimestamp?: string;
}): EquitySnapshotModel {
  const {
    ticker,
    valuation,
    assumptions,
    waccInputs,
    overrides,
    scenarioState,
    tornadoShocks,
    calculationTimestamp = new Date().toISOString(),
  } = params;

  const isIndian =
    ticker.symbol.toUpperCase().endsWith('.NS') ||
    ticker.symbol.toUpperCase().endsWith('.BO');
  const isEtf = isEtfOrFund(ticker);
  const isBank = !isEtf && (isFinancialInstitution(ticker) || valuation.methodology === 'residual_income');
  const category = isEtf
    ? 'etf'
    : isBank
      ? 'bank_nbfc'
      : isIndian
        ? 'indian_equity'
        : 'global_equity';

  const sym = ticker.currencySymbol;
  const unit = ticker.unitLabel;
  const prov = ticker.provenance;
  const providerName =
    ticker.isSeed && !prov
      ? 'AXIOM Bundled Seed Reference'
      : prov?.quoteProvider || 'Yahoo Finance (yahoo-finance2)';
  const latestPeriod =
    ticker.historical.length > 0
      ? ticker.historical[ticker.historical.length - 1].year
      : 'Unavailable';
  const observationTs =
    prov?.marketTimestamp || ticker.lastUpdated || (ticker.isSeed ? 'Bundled reference' : 'Unavailable');

  const estimatedSet = new Set([
    ...(ticker.estimatedFields || []),
    ...(prov?.estimatedFields || []),
  ]);
  const missingSet = new Set(prov?.missingFields || []);
  const hasSyntheticAnnual = missingSet.has('annualStatements');

  const freshness = resolveFreshnessState({
    isSeed: ticker.isSeed,
    provenance: prov,
    hasMissingCritical: ticker.spotPrice <= 0 || ticker.ltmRevenue <= 0 || hasSyntheticAnnual,
    lastUpdated: ticker.lastUpdated,
  });

  const comparablePair = hasSyntheticAnnual
    ? null
    : selectComparableAnnualPair(ticker.historical);

  const customAssumptionNotes = detectCustomAssumptions(
    ticker,
    assumptions,
    waccInputs,
    overrides,
    isBank,
  );
  const hasCustomAssumptions = customAssumptionNotes.length > 0;

  // ── Valuation Validity Check ────────────────────────────────────────────
  let valuationBlock: SnapshotValuationBlock;
  if (isEtf) {
    valuationBlock = {
      status: 'not_applicable',
      suppressionReason:
        'This security is an ETF or Fund rather than an operating business, so corporate cash flow models do not apply.',
      methodologyLabel: 'ETF / Fund (DCF Not Applicable)',
      currentPrice: ticker.spotPrice,
      currentPriceFormatted: formatMoney(ticker.spotPrice, sym),
      estimatedValue: null,
      estimatedValueFormatted: null,
      differencePct: null,
      differencePerShareFormatted: null,
      positionVerdict: 'Not applicable for ETFs/Funds',
      hasCustomAssumptions: false,
      customAssumptionNotes: [],
      keyAssumptions: [],
      calculationTimestamp: formatSnapshotDate(calculationTimestamp),
      howCalculated:
        'ETFs hold baskets of underlying securities; their market price generally tracks Net Asset Value (NAV) rather than company-level free cash flows.',
      whatCouldChange: [
        'Underlying index or portfolio performance',
        'Fund expense ratio and tracking error',
      ],
      disclaimer:
        'Estimated values depend on the assumptions used. They are not guaranteed future prices.',
      dataKind: 'INTERPRETED',
    };
  } else {
    const missingValuationInputs =
      ticker.spotPrice <= 0 ||
      ticker.dilutedShares <= 0 ||
      !Number.isFinite(valuation.bridge.intrinsicPerShare) ||
      (!isBank && ticker.ltmRevenue <= 0) ||
      (isBank && ticker.currentBookValue <= 0);

    const nonConvergent =
      assumptions.terminalMethod === 'gordon' && !valuation.diagnostics.isConvergent;

    if (missingValuationInputs || nonConvergent) {
      const reason = nonConvergent
        ? `The model cannot calculate a stable long-term value because the assumed perpetual growth rate (${assumptions.terminalGrowth.toFixed(1)}%) is equal to or higher than the discount rate (${valuation.effectiveDiscountRate.toFixed(2)}%).`
        : 'Required financial inputs (such as current share price, share count, revenue, or book value) are missing or zero.';

      valuationBlock = {
        status: 'suppressed',
        suppressionReason: reason,
        methodologyLabel: isBank
          ? 'Bank Equity Model (Residual Income)'
          : 'Corporate Cash Flow (FCFF)',
        methodology: valuation.methodology,
        currentPrice: ticker.spotPrice,
        currentPriceFormatted:
          ticker.spotPrice > 0 ? formatMoney(ticker.spotPrice, sym) : 'Unavailable',
        estimatedValue: null,
        estimatedValueFormatted: null,
        differencePct: null,
        differencePerShareFormatted: null,
        positionVerdict: 'Model estimate unavailable under current inputs',
        hasCustomAssumptions,
        customAssumptionNotes,
        keyAssumptions: [
          {
            label: isBank ? 'Cost of Equity (Ke)' : 'Discount Rate (WACC)',
            value: `${valuation.effectiveDiscountRate.toFixed(2)}%`,
          },
          {
            label: 'Long-Term Growth (g)',
            value: `${assumptions.terminalGrowth.toFixed(1)}%`,
          },
        ],
        calculationTimestamp: formatSnapshotDate(calculationTimestamp),
        howCalculated: isBank
          ? 'Banks are valued using opening Book Value plus future profits earned above shareholders’ required return (Cost of Equity).'
          : 'Operating companies are valued by estimating future Free Cash Flow to the Firm and discounting it back to today using WACC.',
        whatCouldChange: [
          'Adjusting long-term growth below the discount rate',
          'Updating missing or incomplete financial inputs',
        ],
        disclaimer:
          'Estimated values depend on the assumptions used. They are not guaranteed future prices.',
        dataKind: 'UNAVAILABLE',
      };
    } else {
      const est = valuation.bridge.intrinsicPerShare;
      const spot = ticker.spotPrice;
      const diffPct = valuation.upsidePct;
      const diffPerShare = est - spot;

      let positionVerdict = 'Near the model estimate';
      if (diffPct > 15) {
        positionVerdict = `${diffPct.toFixed(1)}% below the model estimate`;
      } else if (diffPct < -15) {
        positionVerdict = `${Math.abs(diffPct).toFixed(1)}% above the model estimate`;
      } else if (diffPct >= 5) {
        positionVerdict = `Slightly below (${diffPct.toFixed(1)}%) the model estimate`;
      } else if (diffPct <= -5) {
        positionVerdict = `Slightly above (${Math.abs(diffPct).toFixed(1)}%) the model estimate`;
      }

      const keyAssumptions: Array<{ label: string; value: string; note?: string }> = isBank
        ? [
            { label: 'Return on Equity (ROE)', value: `${assumptions.roe.toFixed(1)}%` },
            { label: 'Cost of Equity (Ke)', value: `${valuation.effectiveDiscountRate.toFixed(2)}%` },
            { label: 'Earnings Retention', value: `${assumptions.retentionRatio.toFixed(0)}%` },
            { label: 'Forecast Horizon', value: `${assumptions.horizonYears} years` },
            { label: 'Long-Term Growth (g)', value: `${assumptions.terminalGrowth.toFixed(1)}%` },
          ]
        : [
            { label: 'Annual Sales Growth', value: `${assumptions.revenueGrowth.toFixed(1)}%` },
            { label: 'Operating Margin', value: `${assumptions.ebitMargin.toFixed(1)}%` },
            { label: 'Discount Rate (WACC)', value: `${valuation.effectiveDiscountRate.toFixed(2)}%` },
            { label: 'Forecast Horizon', value: `${assumptions.horizonYears} years` },
            {
              label:
                assumptions.terminalMethod === 'multiple'
                  ? 'Exit EV/EBITDA Multiple'
                  : 'Long-Term Growth (g)',
              value:
                assumptions.terminalMethod === 'multiple'
                  ? `${assumptions.exitMultiple.toFixed(1)}x`
                  : `${assumptions.terminalGrowth.toFixed(1)}%`,
            },
          ];

      const whatCouldChange: string[] = isBank
        ? [
            'Changes in future Return on Equity (ROE) if credit losses rise or net interest margins shift.',
            `A change in the required Cost of Equity (${valuation.effectiveDiscountRate.toFixed(2)}%) driven by interest rates or risk appetite.`,
            `${valuation.diagnostics.tvShareOfEvPct.toFixed(0)}% of the model estimate comes from long-term terminal value beyond Year ${assumptions.horizonYears}.`,
          ]
        : [
            `If actual sales growth differs from ${assumptions.revenueGrowth.toFixed(1)}% per year or operating margins move away from ${assumptions.ebitMargin.toFixed(1)}%.`,
            `A 0.50% shift in the discount rate (${valuation.effectiveDiscountRate.toFixed(2)}%) meaningfully changes today’s value of future cash flows.`,
            `${valuation.diagnostics.tvShareOfEvPct.toFixed(0)}% of the model’s firm value sits in the long-term terminal value beyond Year ${assumptions.horizonYears}.`,
          ];

      valuationBlock = {
        status: 'valid',
        methodologyLabel: isBank
          ? 'Bank Equity Model (Residual Income)'
          : 'Corporate Cash Flow (FCFF)',
        methodology: valuation.methodology,
        currentPrice: spot,
        currentPriceFormatted: formatMoney(spot, sym),
        estimatedValue: est,
        estimatedValueFormatted: formatMoney(est, sym),
        differencePct: diffPct,
        differencePerShareFormatted: `${diffPerShare >= 0 ? '+' : '-'}${formatMoney(Math.abs(diffPerShare), sym)}`,
        positionVerdict,
        hasCustomAssumptions,
        customAssumptionNotes,
        keyAssumptions,
        calculationTimestamp: formatSnapshotDate(calculationTimestamp),
        howCalculated: isBank
          ? `Starts with current Book Equity (${formatCompactScale(ticker.currentBookValue, sym, unit)}), then adds the present value of future profits earned above shareholders’ ${valuation.effectiveDiscountRate.toFixed(2)}% Cost of Equity over ${assumptions.horizonYears} years, divided by ${ticker.dilutedShares.toFixed(1)} ${unit} shares.`
          : `Estimates ${assumptions.horizonYears} years of future Free Cash Flow (cash profit after taxes and business reinvestment) plus a long-term continuing value, discounts them at ${valuation.effectiveDiscountRate.toFixed(2)}% WACC, adjusts for cash and debt, and divides by ${ticker.dilutedShares.toFixed(1)} ${unit} shares.`,
        whatCouldChange,
        disclaimer:
          'Estimated values depend on the assumptions used. They are not guaranteed future prices.',
        dataKind: 'ESTIMATED',
      };
    }
  }

  // ── 4 Assessment Cards (Equities / Banks) ──────────────────────────────
  const assessmentCards: SnapshotAssessmentCard[] = [];

  if (!isEtf) {
    // 1. Financial Health
    if (isBank) {
      const bookPerShare =
        ticker.dilutedShares > 0 && ticker.currentBookValue > 0
          ? ticker.currentBookValue / ticker.dilutedShares
          : null;
      const pbValid = bookPerShare !== null && bookPerShare > 0 && ticker.spotPrice > 0;
      const roeSpread = assumptions.roe - valuation.effectiveDiscountRate;
      assessmentCards.push({
        id: 'health',
        title: 'Financial Health',
        assessment:
          ticker.currentBookValue <= 0
            ? 'Insufficient data'
            : roeSpread >= 0
              ? 'Capital base earning above cost'
              : 'Returns trail capital cost',
        tone:
          ticker.currentBookValue <= 0
            ? 'unavailable'
            : roeSpread >= 2
              ? 'positive'
              : roeSpread >= 0
                ? 'neutral'
                : 'caution',
        supportingMetric:
          bookPerShare !== null
            ? `${formatMoney(bookPerShare, sym)}/sh book`
            : 'Insufficient data',
        comparisonValue: pbValid ? `${(ticker.spotPrice / bookPerShare!).toFixed(2)}x P/B` : undefined,
        shortExplanation:
          ticker.currentBookValue <= 0
            ? 'Book equity data is unavailable for this financial institution.'
            : 'For banks, deposits are operating raw material; capital strength is anchored to Book Equity. Asset quality (GNPA) and Capital Adequacy (CAR) are not provided by the current data feed.',
        whyDetail:
          ticker.currentBookValue <= 0
            ? 'Book value per share is required to assess bank capital anchor.'
            : `Opening Book Equity is ${formatCompactScale(ticker.currentBookValue, sym, unit)} (${formatMoney(bookPerShare!, sym)} per share). Standard corporate debt ratios are excluded because customer deposits sit on bank balance sheets as funding for loans.`,
        reportingPeriod: latestPeriod,
        provider: providerName,
        observationTimestamp: observationTs,
        dataKind: ticker.currentBookValue > 0 && !missingSet.has('bookValue') ? 'REPORTED' : 'ESTIMATED',
        dataQuality: freshness.state,
        evidenceRefs: [`currentBookValue = ${ticker.currentBookValue} ${unit}`, `dilutedShares = ${ticker.dilutedShares} ${unit}`],
      });
    } else {
      const hasBalanceSheet =
        Number.isFinite(ticker.cashAndInvestments) &&
        Number.isFinite(ticker.totalDebt) &&
        ticker.ltmRevenue > 0;
      const netCash = ticker.cashAndInvestments - ticker.totalDebt;
      const ebitdaPositive = ticker.ltmEbitda > 0;
      const netDebtToEbitda = ebitdaPositive && netCash < 0 ? Math.abs(netCash) / ticker.ltmEbitda : null;

      let assessment = 'Insufficient data';
      let tone: AssessmentTone = 'unavailable';
      let shortExplanation = 'Balance sheet cash and debt figures are not complete enough to assess.';

      if (hasBalanceSheet) {
        if (netCash >= 0) {
          assessment = 'Net cash position';
          tone = 'positive';
          shortExplanation = 'Cash and investments exceed total debt, providing a financial buffer.';
        } else if (netDebtToEbitda !== null && netDebtToEbitda <= 2.0) {
          assessment = 'Manageable debt';
          tone = 'neutral';
          shortExplanation = `Net debt is ${netDebtToEbitda.toFixed(1)}x annual operating cash profit (EBITDA).`;
        } else if (netDebtToEbitda !== null && netDebtToEbitda > 3.5) {
          assessment = 'Elevated debt load';
          tone = 'negative';
          shortExplanation = `Net debt is ${netDebtToEbitda.toFixed(1)}x EBITDA, which adds fixed repayment commitments.`;
        } else if (!ebitdaPositive && netCash < 0) {
          assessment = 'Debt with operating loss';
          tone = 'negative';
          shortExplanation = 'The company carries net debt while operating earnings (EBITDA) are negative or zero.';
        } else {
          assessment = 'Moderate debt';
          tone = 'caution';
          shortExplanation = `Net debt stands at ${formatCompactScale(Math.abs(netCash), sym, unit)} relative to ${formatCompactScale(ticker.ltmEbitda, sym, unit)} EBITDA.`;
        }
      }

      assessmentCards.push({
        id: 'health',
        title: 'Financial Health',
        assessment,
        tone,
        supportingMetric: hasBalanceSheet
          ? netCash >= 0
            ? `+${formatCompactScale(netCash, sym, unit)} net cash`
            : `${formatCompactScale(Math.abs(netCash), sym, unit)} net debt`
          : 'Insufficient data',
        comparisonValue: hasBalanceSheet
          ? `Cash ${formatCompactScale(ticker.cashAndInvestments, sym, unit)} vs Debt ${formatCompactScale(ticker.totalDebt, sym, unit)}`
          : undefined,
        shortExplanation,
        whyDetail: hasBalanceSheet
          ? `Total cash & investments are ${formatCompactScale(ticker.cashAndInvestments, sym, unit)} compared with ${formatCompactScale(ticker.totalDebt, sym, unit)} in total debt${netDebtToEbitda !== null ? ` (${netDebtToEbitda.toFixed(1)}x LTM EBITDA of ${formatCompactScale(ticker.ltmEbitda, sym, unit)})` : ''}.`
          : 'Cash, debt, or revenue inputs are missing.',
        reportingPeriod: latestPeriod,
        provider: providerName,
        observationTimestamp: observationTs,
        dataKind: hasBalanceSheet ? 'CALCULATED' : 'UNAVAILABLE',
        dataQuality: freshness.state,
        evidenceRefs: [
          `cashAndInvestments = ${ticker.cashAndInvestments}`,
          `totalDebt = ${ticker.totalDebt}`,
          `ltmEbitda = ${ticker.ltmEbitda}`,
        ],
      });
    }

    // 2. Business Growth
    if (comparablePair && comparablePair.current.revenue > 0 && comparablePair.previous.revenue > 0) {
      const revGrowth = analyzeGrowthChange(
        comparablePair.current.revenue,
        comparablePair.previous.revenue,
      );
      const niGrowth = analyzeGrowthChange(
        comparablePair.current.netIncome,
        comparablePair.previous.netIncome,
      );

      if (revGrowth.pct !== null) {
        const g = revGrowth.pct;
        const assessment =
          g >= 8
            ? `Sales grew ${g.toFixed(1)}%`
            : g > 0
              ? `Sales edged up ${g.toFixed(1)}%`
              : g > -5
                ? `Sales dipped ${Math.abs(g).toFixed(1)}%`
                : `Sales declined ${Math.abs(g).toFixed(1)}%`;
        const tone: AssessmentTone = g >= 5 ? 'positive' : g >= 0 ? 'neutral' : 'negative';

        let niNote = '';
        if (niGrowth.transition === 'loss_to_profit') {
          niNote = ' Net profit swung from a loss to positive earnings.';
        } else if (niGrowth.transition === 'profit_to_loss') {
          niNote = ' Net earnings moved from a profit into a loss.';
        } else if (niGrowth.pct !== null) {
          niNote = ` Net profit changed ${formatSignedPct(niGrowth.pct)} over the same period.`;
        }

        assessmentCards.push({
          id: 'growth',
          title: 'Business Growth',
          assessment,
          tone,
          supportingMetric: formatSignedPct(g),
          comparisonValue: comparablePair.comparisonLabel,
          shortExplanation: `Compared ${comparablePair.current.year} revenue with ${comparablePair.previous.year}.${niNote}`,
          whyDetail: `Revenue moved from ${formatCompactScale(comparablePair.previous.revenue, sym, unit)} (${comparablePair.previous.year}) to ${formatCompactScale(comparablePair.current.revenue, sym, unit)} (${comparablePair.current.year}). Net income moved from ${formatCompactScale(comparablePair.previous.netIncome, sym, unit)} to ${formatCompactScale(comparablePair.current.netIncome, sym, unit)}.`,
          reportingPeriod: comparablePair.comparisonLabel,
          provider: providerName,
          observationTimestamp: observationTs,
          dataKind: 'CALCULATED',
          dataQuality: freshness.state,
          evidenceRefs: [
            `${comparablePair.previous.year}.revenue = ${comparablePair.previous.revenue}`,
            `${comparablePair.current.year}.revenue = ${comparablePair.current.revenue}`,
          ],
        });
      } else {
        assessmentCards.push({
          id: 'growth',
          title: 'Business Growth',
          assessment: 'Insufficient data',
          tone: 'unavailable',
          supportingMetric: 'Unavailable',
          shortExplanation: 'Previous reporting revenue is zero or invalid, so percentage growth cannot be calculated reliably.',
          whyDetail: 'Computing percentage growth from a zero or negative sales base produces distorted results.',
          reportingPeriod: comparablePair.comparisonLabel,
          provider: providerName,
          observationTimestamp: observationTs,
          dataKind: 'UNAVAILABLE',
          dataQuality: freshness.state,
          evidenceRefs: [`${comparablePair.previous.year}.revenue = ${comparablePair.previous.revenue}`],
        });
      }
    } else {
      assessmentCards.push({
        id: 'growth',
        title: 'Business Growth',
        assessment: 'Insufficient data',
        tone: 'unavailable',
        supportingMetric:
          ticker.ltmRevenue > 0
            ? `${formatCompactScale(ticker.ltmRevenue, sym, unit)} sales`
            : 'Unavailable',
        shortExplanation:
          'At least two comparable annual reporting periods are needed to measure year-over-year business growth.',
        whyDetail: hasSyntheticAnnual
          ? 'Multi-year annual statement history was not returned by the market feed; only a single summary period is present.'
          : 'Fewer than two non-quarterly annual/LTM periods are available for comparison.',
        reportingPeriod: latestPeriod,
        provider: providerName,
        observationTimestamp: observationTs,
        dataKind: 'UNAVAILABLE',
        dataQuality: freshness.state,
        evidenceRefs: [`historical.length = ${ticker.historical.length}`],
      });
    }

    // 3. Profitability
    if (isBank) {
      const hasRoe = Number.isFinite(assumptions.roe) && ticker.currentBookValue > 0 && ticker.ltmNetIncome !== 0;
      const computedRoe =
        ticker.currentBookValue > 0 ? (ticker.ltmNetIncome / ticker.currentBookValue) * 100 : null;
      const effectiveRoe = computedRoe ?? assumptions.roe;

      if (hasRoe && computedRoe !== null) {
        const isProfitable = ticker.ltmNetIncome > 0;
        const beatsCost = effectiveRoe > valuation.effectiveDiscountRate;
        assessmentCards.push({
          id: 'profitability',
          title: 'Profitability',
          assessment: !isProfitable
            ? 'Loss-making period'
            : beatsCost
              ? 'Earns above cost of equity'
              : 'Modest return on equity',
          tone: !isProfitable ? 'negative' : beatsCost ? 'positive' : 'neutral',
          supportingMetric: `${effectiveRoe.toFixed(1)}% ROE`,
          comparisonValue: `vs ${valuation.effectiveDiscountRate.toFixed(1)}% Ke`,
          shortExplanation: !isProfitable
            ? `Recorded a net loss of ${formatCompactScale(Math.abs(ticker.ltmNetIncome), sym, unit)} in ${latestPeriod}.`
            : `Earned ${effectiveRoe.toFixed(1)}% on shareholders’ book equity compared with a ${valuation.effectiveDiscountRate.toFixed(1)}% required return.`,
          whyDetail: `LTM net income is ${formatCompactScale(ticker.ltmNetIncome, sym, unit)} on book equity of ${formatCompactScale(ticker.currentBookValue, sym, unit)}.`,
          reportingPeriod: latestPeriod,
          provider: providerName,
          observationTimestamp: observationTs,
          dataKind: 'CALCULATED',
          dataQuality: freshness.state,
          evidenceRefs: [
            `ltmNetIncome = ${ticker.ltmNetIncome}`,
            `currentBookValue = ${ticker.currentBookValue}`,
          ],
        });
      } else {
        assessmentCards.push({
          id: 'profitability',
          title: 'Profitability',
          assessment: 'Insufficient data',
          tone: 'unavailable',
          supportingMetric: 'Unavailable',
          shortExplanation: 'Net income or book equity is unavailable to measure bank profitability.',
          whyDetail: 'Return on Equity requires valid net income and positive book value.',
          reportingPeriod: latestPeriod,
          provider: providerName,
          observationTimestamp: observationTs,
          dataKind: 'UNAVAILABLE',
          dataQuality: freshness.state,
          evidenceRefs: [],
        });
      }
    } else if (ticker.ltmRevenue > 0) {
      const netMargin = (ticker.ltmNetIncome / ticker.ltmRevenue) * 100;
      const opMargin = (ticker.ltmEbit / ticker.ltmRevenue) * 100;
      const isLoss = ticker.ltmNetIncome < 0;

      let marginTrendNote = '';
      if (comparablePair && comparablePair.previous.revenue > 0) {
        const prevNetMargin =
          (comparablePair.previous.netIncome / comparablePair.previous.revenue) * 100;
        const delta = netMargin - prevNetMargin;
        if (Math.abs(delta) >= 0.5) {
          marginTrendNote =
            delta > 0
              ? ` Net margin expanded ${delta.toFixed(1)} pts vs ${comparablePair.previous.year}.`
              : ` Net margin narrowed ${Math.abs(delta).toFixed(1)} pts vs ${comparablePair.previous.year}.`;
        }
      }

      assessmentCards.push({
        id: 'profitability',
        title: 'Profitability',
        assessment: isLoss
          ? 'Operating at a loss'
          : netMargin >= 15
            ? 'Strong profit margins'
            : netMargin >= 6
              ? 'Profitable business'
              : 'Thin profit margin',
        tone: isLoss ? 'negative' : netMargin >= 15 ? 'positive' : netMargin >= 6 ? 'neutral' : 'caution',
        supportingMetric: `${netMargin.toFixed(1)}% net margin`,
        comparisonValue: `${opMargin.toFixed(1)}% operating margin`,
        shortExplanation: isLoss
          ? `Recorded a net loss (${formatCompactScale(ticker.ltmNetIncome, sym, unit)}) on ${formatCompactScale(ticker.ltmRevenue, sym, unit)} revenue.${marginTrendNote}`
          : `Kept ${netMargin.toFixed(1)}% of sales as net profit after operating costs and taxes.${marginTrendNote}`,
        whyDetail: `Operating profit (EBIT) was ${formatCompactScale(ticker.ltmEbit, sym, unit)} (${opMargin.toFixed(1)}% of sales) and net profit was ${formatCompactScale(ticker.ltmNetIncome, sym, unit)} (${netMargin.toFixed(1)}% of sales).`,
        reportingPeriod: latestPeriod,
        provider: providerName,
        observationTimestamp: observationTs,
        dataKind: 'CALCULATED',
        dataQuality: freshness.state,
        evidenceRefs: [
          `ltmRevenue = ${ticker.ltmRevenue}`,
          `ltmEbit = ${ticker.ltmEbit}`,
          `ltmNetIncome = ${ticker.ltmNetIncome}`,
        ],
      });
    } else {
      assessmentCards.push({
        id: 'profitability',
        title: 'Profitability',
        assessment: 'Insufficient data',
        tone: 'unavailable',
        supportingMetric: 'Unavailable',
        shortExplanation: 'Sales revenue is zero or unavailable, so profit margins cannot be computed.',
        whyDetail: 'Profit margin divides net income and operating profit by reported revenue.',
        reportingPeriod: latestPeriod,
        provider: providerName,
        observationTimestamp: observationTs,
        dataKind: 'UNAVAILABLE',
        dataQuality: freshness.state,
        evidenceRefs: [`ltmRevenue = ${ticker.ltmRevenue}`],
      });
    }

    // 4. Valuation Card
    if (valuationBlock.status === 'valid' && valuationBlock.estimatedValue !== null && valuationBlock.differencePct !== null) {
      const d = valuationBlock.differencePct;
      const valTone: AssessmentTone = d > 15 ? 'positive' : d < -15 ? 'caution' : 'neutral';
      const assessment =
        d > 15
          ? 'Below model estimate'
          : d < -15
            ? 'Above model estimate'
            : 'Near model estimate';
      assessmentCards.push({
        id: 'valuation',
        title: 'Valuation',
        assessment,
        tone: valTone,
        supportingMetric: valuationBlock.estimatedValueFormatted || 'Unavailable',
        comparisonValue: `vs ${valuationBlock.currentPriceFormatted} price`,
        shortExplanation: `${valuationBlock.positionVerdict} under the active ${isBank ? 'Residual Income' : 'DCF'} assumptions.`,
        whyDetail: `At ${valuationBlock.currentPriceFormatted}, the difference versus the ${valuationBlock.estimatedValueFormatted} model estimate is ${formatSignedPct(d)}. Model estimates depend directly on growth, margin, and discount rate assumptions.`,
        reportingPeriod: latestPeriod,
        provider: 'AXIOM Valuation Engine',
        observationTimestamp: calculationTimestamp,
        dataKind: 'ESTIMATED',
        dataQuality: freshness.state,
        evidenceRefs: [
          `spotPrice = ${ticker.spotPrice}`,
          `intrinsicPerShare = ${valuationBlock.estimatedValue.toFixed(2)}`,
          `discountRate = ${valuation.effectiveDiscountRate.toFixed(2)}%`,
        ],
      });
    } else {
      assessmentCards.push({
        id: 'valuation',
        title: 'Valuation',
        assessment: 'Insufficient data',
        tone: 'unavailable',
        supportingMetric: 'Unavailable',
        shortExplanation:
          valuationBlock.suppressionReason || 'Model estimate is suppressed because required inputs are invalid or missing.',
        whyDetail: valuationBlock.suppressionReason || 'Cannot compute reliable model value.',
        reportingPeriod: latestPeriod,
        provider: 'AXIOM Valuation Engine',
        observationTimestamp: calculationTimestamp,
        dataKind: 'UNAVAILABLE',
        dataQuality: freshness.state,
        evidenceRefs: [],
      });
    }
  }

  // ── "Where does the money go?" (Non-bank operating companies only) ──────
  let moneyBreakdown: MoneyBreakdown | null = null;
  if (!isEtf && !isBank && ticker.ltmRevenue > 0) {
    const rev = ticker.ltmRevenue;
    const netPer100 = (ticker.ltmNetIncome / rev) * 100;
    const opPer100 = (ticker.ltmEbit / rev) * 100;
    const latestHist = ticker.historical[ticker.historical.length - 1];
    const capexEstimated = estimatedSet.has('capex');
    const reinvestmentPer100 =
      latestHist && Number.isFinite(latestHist.capex) && latestHist.capex >= 0
        ? (latestHist.capex / rev) * 100
        : null;
    const isLoss = netPer100 < 0;

    moneyBreakdown = {
      currencySymbol: sym,
      baseUnit: 100,
      revenueFormatted: formatCompactScale(rev, sym, unit),
      netProfitPer100: netPer100,
      operatingProfitPer100: opPer100,
      reinvestmentPer100,
      reinvestmentEstimated: capexEstimated,
      isLoss,
      headline: isLoss
        ? `For every ${sym}100 in sales, the company recorded a net loss of ${formatPer100Amount(netPer100, sym)}.`
        : `For every ${sym}100 in sales, the company kept ${formatPer100Amount(netPer100, sym)} as net profit.`,
      explanation: isLoss
        ? `Operating and non-operating expenses exceeded ${formatCompactScale(rev, sym, unit)} in revenue during ${latestPeriod}.`
        : `Before taxes and financing items, core operations generated ${formatPer100Amount(opPer100, sym)} per ${sym}100 of sales${reinvestmentPer100 !== null ? `, while ${formatPer100Amount(reinvestmentPer100, sym)} was reinvested into long-term equipment and capacity${capexEstimated ? ' (estimated)' : ''}` : ''}.`,
      reportingPeriod: latestPeriod,
      dataKind: capexEstimated ? 'ESTIMATED' : 'CALCULATED',
    };
  }

  const bankNotice = isBank
    ? 'Banks and financial institutions take deposits as raw material rather than corporate debt, so standard sales-to-cash-flow and debt-to-EBITDA breakdowns do not apply. Capital adequacy (CAR) and non-performing asset ratios (GNPA/NNPA) are not supplied by the current public data feed.'
    : null;

  // ── Evidence-Backed Strengths ("What's going well") & Risks ("What to watch") ──
  const strengths: SnapshotPoint[] = [];
  const risks: SnapshotPoint[] = [];

  if (!isEtf) {
    if (comparablePair && comparablePair.previous.revenue > 0) {
      const revG = analyzeGrowthChange(
        comparablePair.current.revenue,
        comparablePair.previous.revenue,
      );
      if (revG.pct !== null && revG.pct >= 5) {
        strengths.push({
          id: 'rev-growth',
          title: `Revenue expanded ${revG.pct.toFixed(1)}%`,
          summary: `Sales grew from ${formatCompactScale(comparablePair.previous.revenue, sym, unit)} to ${formatCompactScale(comparablePair.current.revenue, sym, unit)}.`,
          dataKind: 'CALCULATED',
          reportingPeriod: comparablePair.comparisonLabel,
          evidenceRefs: [`${comparablePair.previous.year}.revenue`, `${comparablePair.current.year}.revenue`],
          underlyingNumbers: [
            { label: comparablePair.previous.year, value: formatCompactScale(comparablePair.previous.revenue, sym, unit) },
            { label: comparablePair.current.year, value: formatCompactScale(comparablePair.current.revenue, sym, unit) },
            { label: 'Change', value: formatSignedPct(revG.pct) },
          ],
        });
      } else if (revG.pct !== null && revG.pct <= -3) {
        risks.push({
          id: 'rev-decline',
          title: `Revenue declined ${Math.abs(revG.pct).toFixed(1)}%`,
          summary: `Sales fell from ${formatCompactScale(comparablePair.previous.revenue, sym, unit)} to ${formatCompactScale(comparablePair.current.revenue, sym, unit)}.`,
          dataKind: 'CALCULATED',
          reportingPeriod: comparablePair.comparisonLabel,
          evidenceRefs: [`${comparablePair.previous.year}.revenue`, `${comparablePair.current.year}.revenue`],
          underlyingNumbers: [
            { label: comparablePair.previous.year, value: formatCompactScale(comparablePair.previous.revenue, sym, unit) },
            { label: comparablePair.current.year, value: formatCompactScale(comparablePair.current.revenue, sym, unit) },
            { label: 'Change', value: formatSignedPct(revG.pct) },
          ],
        });
      }

      // Operating margin comparison (non-banks)
      if (!isBank && comparablePair.current.revenue > 0) {
        const curM = (comparablePair.current.ebit / comparablePair.current.revenue) * 100;
        const prevM = (comparablePair.previous.ebit / comparablePair.previous.revenue) * 100;
        const mDiff = curM - prevM;
        if (mDiff >= 1.5 && curM > 0) {
          strengths.push({
            id: 'margin-expansion',
            title: `Operating margin improved by ${mDiff.toFixed(1)} points`,
            summary: `Operating profit per dollar/rupee of sales rose from ${prevM.toFixed(1)}% to ${curM.toFixed(1)}%.`,
            dataKind: 'CALCULATED',
            reportingPeriod: comparablePair.comparisonLabel,
            evidenceRefs: ['ebit / revenue'],
            underlyingNumbers: [
              { label: `${comparablePair.previous.year} Margin`, value: `${prevM.toFixed(1)}%` },
              { label: `${comparablePair.current.year} Margin`, value: `${curM.toFixed(1)}%` },
            ],
          });
        } else if (mDiff <= -1.5) {
          risks.push({
            id: 'margin-compression',
            title: `Operating margin narrowed by ${Math.abs(mDiff).toFixed(1)} points`,
            summary: `The business kept less operating profit per sale (${curM.toFixed(1)}% vs ${prevM.toFixed(1)}% in ${comparablePair.previous.year}).`,
            dataKind: 'CALCULATED',
            reportingPeriod: comparablePair.comparisonLabel,
            evidenceRefs: ['ebit / revenue'],
            underlyingNumbers: [
              { label: `${comparablePair.previous.year} Margin`, value: `${prevM.toFixed(1)}%` },
              { label: `${comparablePair.current.year} Margin`, value: `${curM.toFixed(1)}%` },
            ],
          });
        }
      }

      // Earnings transition check
      const niG = analyzeGrowthChange(
        comparablePair.current.netIncome,
        comparablePair.previous.netIncome,
      );
      if (niG.transition === 'loss_to_profit') {
        strengths.push({
          id: 'earnings-turnaround',
          title: 'Swung from net loss to profit',
          summary: `Net earnings turned positive at ${formatCompactScale(comparablePair.current.netIncome, sym, unit)} after a loss of ${formatCompactScale(Math.abs(comparablePair.previous.netIncome), sym, unit)}.`,
          dataKind: 'REPORTED',
          reportingPeriod: comparablePair.comparisonLabel,
          evidenceRefs: ['netIncome'],
          underlyingNumbers: [
            { label: comparablePair.previous.year, value: formatCompactScale(comparablePair.previous.netIncome, sym, unit) },
            { label: comparablePair.current.year, value: formatCompactScale(comparablePair.current.netIncome, sym, unit) },
          ],
        });
      } else if (niG.transition === 'profit_to_loss' || ticker.ltmNetIncome < 0) {
        risks.push({
          id: 'net-loss',
          title: 'Business is currently reporting a net loss',
          summary: `Net income was ${formatCompactScale(ticker.ltmNetIncome, sym, unit)} in ${latestPeriod}, leaving no net earnings cushion.`,
          dataKind: 'REPORTED',
          reportingPeriod: latestPeriod,
          evidenceRefs: ['ltmNetIncome'],
          underlyingNumbers: [
            { label: 'Net Income', value: formatCompactScale(ticker.ltmNetIncome, sym, unit) },
            { label: 'Revenue', value: formatCompactScale(ticker.ltmRevenue, sym, unit) },
          ],
        });
      }
    } else if (ticker.ltmNetIncome < 0) {
      risks.push({
        id: 'net-loss-single',
        title: 'Negative net earnings reported',
        summary: `Latest period shows a net loss of ${formatCompactScale(Math.abs(ticker.ltmNetIncome), sym, unit)}.`,
        dataKind: 'REPORTED',
        reportingPeriod: latestPeriod,
        evidenceRefs: ['ltmNetIncome'],
        underlyingNumbers: [
          { label: 'Net Income', value: formatCompactScale(ticker.ltmNetIncome, sym, unit) },
        ],
      });
    }

    if (!isBank) {
      // Cash generation vs negative FCF
      const latestRow = ticker.historical[ticker.historical.length - 1];
      const latestTaxRate = clampSafe(assumptions.taxRate, 0, 60) / 100;
      const latestImpliedFcf = latestRow
        ? latestRow.ebit * (1 - latestTaxRate) +
          latestRow.da -
          latestRow.capex -
          latestRow.nwcChange
        : null;
      const fcfEstimated =
        estimatedSet.has('da') ||
        estimatedSet.has('capex') ||
        estimatedSet.has('nwcChange');

      if (latestImpliedFcf !== null && latestImpliedFcf < 0) {
        risks.push({
          id: 'neg-fcf',
          title: 'Negative recent free cash flow',
          summary: `After subtracting capital spending and working capital needs, implied free cash flow was ${formatCompactScale(latestImpliedFcf, sym, unit)}.`,
          dataKind: fcfEstimated ? 'ESTIMATED' : 'CALCULATED',
          reportingPeriod: latestPeriod,
          evidenceRefs: ['ebit', 'da', 'capex', 'nwcChange'],
          underlyingNumbers: [
            { label: 'Implied Free Cash Flow', value: formatCompactScale(latestImpliedFcf, sym, unit) },
            { label: 'Capital Spending', value: formatCompactScale(latestRow.capex, sym, unit) },
          ],
        });
      } else if (
        latestImpliedFcf !== null &&
        ticker.ltmRevenue > 0 &&
        latestImpliedFcf / ticker.ltmRevenue >= 0.08 &&
        !fcfEstimated
      ) {
        strengths.push({
          id: 'strong-fcf',
          title: 'Healthy free cash generation',
          summary: `Generated ${formatCompactScale(latestImpliedFcf, sym, unit)} in free cash flow (${((latestImpliedFcf / ticker.ltmRevenue) * 100).toFixed(1)}% of sales).`,
          dataKind: 'CALCULATED',
          reportingPeriod: latestPeriod,
          evidenceRefs: ['ebit', 'da', 'capex', 'nwcChange'],
          underlyingNumbers: [
            { label: 'Implied Free Cash Flow', value: formatCompactScale(latestImpliedFcf, sym, unit) },
            { label: 'FCF Margin', value: `${((latestImpliedFcf / ticker.ltmRevenue) * 100).toFixed(1)}%` },
          ],
        });
      }

      // Balance sheet cash / debt
      const netCash = ticker.cashAndInvestments - ticker.totalDebt;
      if (netCash > 0 && ticker.ltmRevenue > 0) {
        strengths.push({
          id: 'net-cash',
          title: 'More cash than debt on balance sheet',
          summary: `Net cash of ${formatCompactScale(netCash, sym, unit)} gives the company flexibility during slower cycles.`,
          dataKind: 'CALCULATED',
          reportingPeriod: latestPeriod,
          evidenceRefs: ['cashAndInvestments', 'totalDebt'],
          underlyingNumbers: [
            { label: 'Cash & Investments', value: formatCompactScale(ticker.cashAndInvestments, sym, unit) },
            { label: 'Total Debt', value: formatCompactScale(ticker.totalDebt, sym, unit) },
            { label: 'Net Cash', value: formatCompactScale(netCash, sym, unit) },
          ],
        });
      } else if (
        netCash < 0 &&
        ticker.ltmEbitda > 0 &&
        Math.abs(netCash) / ticker.ltmEbitda > 3.0
      ) {
        risks.push({
          id: 'high-debt',
          title: 'High debt relative to operating cash profit',
          summary: `Net debt is ${(Math.abs(netCash) / ticker.ltmEbitda).toFixed(1)}x EBITDA, which can amplify pressure if earnings dip.`,
          dataKind: 'CALCULATED',
          reportingPeriod: latestPeriod,
          evidenceRefs: ['totalDebt', 'cashAndInvestments', 'ltmEbitda'],
          underlyingNumbers: [
            { label: 'Net Debt', value: formatCompactScale(Math.abs(netCash), sym, unit) },
            { label: 'LTM EBITDA', value: formatCompactScale(ticker.ltmEbitda, sym, unit) },
          ],
        });
      }
    } else {
      // Bank-specific strengths & risks using verified metrics only
      const computedRoe =
        ticker.currentBookValue > 0 ? (ticker.ltmNetIncome / ticker.currentBookValue) * 100 : null;
      if (computedRoe !== null && computedRoe > valuation.effectiveDiscountRate && ticker.ltmNetIncome > 0) {
        strengths.push({
          id: 'bank-roe-spread',
          title: 'Return on Equity exceeds Cost of Equity',
          summary: `LTM ROE of ${computedRoe.toFixed(1)}% stands above the ${valuation.effectiveDiscountRate.toFixed(1)}% required return on equity.`,
          dataKind: 'CALCULATED',
          reportingPeriod: latestPeriod,
          evidenceRefs: ['ltmNetIncome', 'currentBookValue', 'costOfEquity'],
          underlyingNumbers: [
            { label: 'LTM ROE', value: `${computedRoe.toFixed(1)}%` },
            { label: 'Cost of Equity (Ke)', value: `${valuation.effectiveDiscountRate.toFixed(2)}%` },
          ],
        });
      } else if (computedRoe !== null && computedRoe < valuation.effectiveDiscountRate) {
        risks.push({
          id: 'bank-roe-lag',
          title: 'Return on Equity trails Cost of Equity',
          summary: `LTM ROE of ${computedRoe.toFixed(1)}% is below the ${valuation.effectiveDiscountRate.toFixed(1)}% Cost of Equity.`,
          dataKind: 'CALCULATED',
          reportingPeriod: latestPeriod,
          evidenceRefs: ['ltmNetIncome', 'currentBookValue', 'costOfEquity'],
          underlyingNumbers: [
            { label: 'LTM ROE', value: `${computedRoe.toFixed(1)}%` },
            { label: 'Cost of Equity (Ke)', value: `${valuation.effectiveDiscountRate.toFixed(2)}%` },
          ],
        });
      }

      risks.push({
        id: 'bank-credit-data-gap',
        title: 'Loan asset quality metrics not included in feed',
        summary: 'Non-performing loan ratios (GNPA/NNPA) and Capital Adequacy (CAR) require separate regulatory filings.',
        dataKind: 'UNAVAILABLE',
        reportingPeriod: latestPeriod,
        evidenceRefs: ['Feed scope: Yahoo Finance summary & annual statements'],
        underlyingNumbers: [
          { label: 'Opening Book Equity', value: formatCompactScale(ticker.currentBookValue, sym, unit) },
          { label: 'GNPA / CAR', value: 'Unavailable from feed' },
        ],
      });
    }

    // Valuation sensitivity / terminal value risk if valid
    if (valuationBlock.status === 'valid' && valuation.diagnostics.tvShareOfEvPct > 75) {
      risks.push({
        id: 'tv-sensitivity',
        title: 'Estimate relies heavily on distant future years',
        summary: `${valuation.diagnostics.tvShareOfEvPct.toFixed(0)}% of the model value comes from years beyond Year ${assumptions.horizonYears}, making it sensitive to small assumption changes.`,
        dataKind: 'CALCULATED',
        reportingPeriod: `Y1–Y${assumptions.horizonYears} + Terminal`,
        evidenceRefs: ['valuation.diagnostics.tvShareOfEvPct', 'valuation.effectiveDiscountRate'],
        underlyingNumbers: [
          { label: 'Terminal Value Share', value: `${valuation.diagnostics.tvShareOfEvPct.toFixed(1)}%` },
          { label: isBank ? 'Cost of Equity' : 'WACC', value: `${valuation.effectiveDiscountRate.toFixed(2)}%` },
        ],
      });
    }

    if (estimatedSet.size > 0) {
      risks.push({
        id: 'estimated-lines',
        title: 'Some cash-flow inputs are estimated due to feed gaps',
        summary: `The market feed omitted ${Array.from(estimatedSet).join(', ')}; AXIOM filled standard ratio estimates.`,
        dataKind: 'ESTIMATED',
        reportingPeriod: latestPeriod,
        evidenceRefs: Array.from(estimatedSet),
        underlyingNumbers: Array.from(estimatedSet).map((f) => ({
          label: f,
          value: 'Estimated fallback',
        })),
      });
    }
  }

  // ── 30-Second Plain-English Summary (~40–70 words) ─────────────────────
  const summaryClaims: SnapshotClaim[] = [];

  if (isEtf) {
    summaryClaims.push({
      id: 'etf-desc',
      text: `${ticker.name} (${ticker.symbol}) is an exchange-traded fund or mutual fund rather than an individual operating business.`,
      dataKind: 'REPORTED',
      evidenceRefs: ['quoteType', 'sector'],
    });
    summaryClaims.push({
      id: 'etf-price',
      text: `It trades near ${formatMoney(ticker.spotPrice, sym)}, and corporate cash flow models do not apply because its value tracks its underlying holdings.`,
      dataKind: 'INTERPRETED',
      evidenceRefs: ['spotPrice'],
    });
  } else {
    const bioSentence = extractFirstSentence(ticker.businessSummary);
    const hasSector =
      ticker.sector &&
      ticker.sector.toLowerCase() !== 'equities' &&
      ticker.industry &&
      ticker.industry.toLowerCase() !== 'general corporate';

    summaryClaims.push({
      id: 'what-it-does',
      text: bioSentence
        ? bioSentence
        : hasSector
          ? `${ticker.name} operates in ${ticker.industry} (${ticker.sector}).`
          : `${ticker.name} (${ticker.symbol}) is a publicly listed company; a detailed business description is unavailable from the current feed.`,
      dataKind: bioSentence || hasSector ? 'REPORTED' : 'UNAVAILABLE',
      evidenceRefs: bioSentence ? ['assetProfile.longBusinessSummary'] : ['sector', 'industry'],
    });

    // Performance sentence
    if (comparablePair && comparablePair.previous.revenue > 0) {
      const revG = analyzeGrowthChange(
        comparablePair.current.revenue,
        comparablePair.previous.revenue,
      );
      const niG = analyzeGrowthChange(
        comparablePair.current.netIncome,
        comparablePair.previous.netIncome,
      );

      let perfSentence = '';
      if (revG.pct !== null) {
        perfSentence =
          revG.pct >= 1
            ? `Sales rose ${revG.pct.toFixed(1)}% in ${comparablePair.current.year} compared with ${comparablePair.previous.year}`
            : revG.pct <= -1
              ? `Sales declined ${Math.abs(revG.pct).toFixed(1)}% in ${comparablePair.current.year} compared with ${comparablePair.previous.year}`
              : `Sales were flat in ${comparablePair.current.year} compared with ${comparablePair.previous.year}`;

        if (niG.transition === 'loss_to_profit') {
          perfSentence += ', and net earnings turned positive.';
        } else if (niG.transition === 'profit_to_loss' || comparablePair.current.netIncome < 0) {
          perfSentence += ', while the business reported a net loss.';
        } else if (niG.pct !== null && niG.pct >= 1) {
          perfSentence += ', with higher net profit.';
        } else if (niG.pct !== null && niG.pct <= -1) {
          perfSentence += ', while net profit fell.';
        } else {
          perfSentence += '.';
        }
      } else {
        perfSentence = `Recent revenue was ${formatCompactScale(ticker.ltmRevenue, sym, unit)}, though year-over-year growth could not be calculated.`;
      }

      summaryClaims.push({
        id: 'recent-perf',
        text: perfSentence,
        dataKind: 'CALCULATED',
        evidenceRefs: [`${comparablePair.previous.year}.revenue`, `${comparablePair.current.year}.revenue`],
      });
    } else if (ticker.ltmRevenue > 0) {
      summaryClaims.push({
        id: 'recent-perf',
        text: `It reported ${formatCompactScale(ticker.ltmRevenue, sym, unit)} in recent sales${ticker.ltmNetIncome < 0 ? ' with a net loss' : ''}, though multi-year comparison data is limited.`,
        dataKind: hasSyntheticAnnual ? 'ESTIMATED' : 'REPORTED',
        evidenceRefs: ['ltmRevenue', 'ltmNetIncome'],
      });
    }

    // Financial position + Valuation context
    if (valuationBlock.status === 'valid' && valuationBlock.differencePct !== null) {
      const diff = valuationBlock.differencePct;
      const posPhrase =
        Math.abs(diff) <= 10
          ? 'close to'
          : diff > 10
            ? `${diff.toFixed(0)}% below`
            : `${Math.abs(diff).toFixed(0)}% above`;
      const customNote = hasCustomAssumptions ? ' your custom' : ' the selected';
      const healthSnippet = isBank
        ? ''
        : ticker.cashAndInvestments >= ticker.totalDebt
          ? 'It holds more cash than debt, and its '
          : 'It carries net debt, and its ';
      summaryClaims.push({
        id: 'valuation-ctx',
        text: `${healthSnippet}${healthSnippet ? 'current' : 'Its current'} share price (${valuationBlock.currentPriceFormatted}) is ${posPhrase} the ${valuationBlock.estimatedValueFormatted} estimate from${customNote} assumptions.`,
        dataKind: 'ESTIMATED',
        evidenceRefs: ['spotPrice', 'valuation.bridge.intrinsicPerShare'],
      });
    } else {
      summaryClaims.push({
        id: 'valuation-ctx',
        text: 'A valuation estimate is currently suppressed because required inputs or model convergence conditions are not met.',
        dataKind: 'UNAVAILABLE',
        evidenceRefs: ['valuation.diagnostics'],
      });
    }

    // One material risk if supported
    if (risks.length > 0) {
      summaryClaims.push({
        id: 'material-risk',
        text: `Key watchpoint: ${risks[0].title.charAt(0).toLowerCase()}${risks[0].title.slice(1)}.`,
        dataKind: risks[0].dataKind,
        evidenceRefs: risks[0].evidenceRefs,
      });
    }
  }

  const summaryText = summaryClaims.map((c) => c.text).join(' ');
  const trust = buildEquityTrustInfo(
    ticker,
    valuationBlock.methodologyLabel,
    valuationBlock.keyAssumptions.map((a) => ({ label: a.label, value: a.value })),
    calculationTimestamp,
  );

  let valuationInsights: SnapshotValuationInsightsBlock = {
    available: false,
    items: [],
  };
  if (!isEtf && valuationBlock.status === 'valid') {
    const revDcf = solveReverseDcf(ticker, assumptions, waccInputs, overrides);
    const activeScenState =
      scenarioState ??
      createInitialScenarioState(assumptions, waccInputs, valuation.methodology);
    const scenarios = evaluateScenarios(
      ticker,
      assumptions,
      waccInputs,
      overrides,
      activeScenState,
    );
    const tornado = computeTornadoAnalysis(
      ticker,
      assumptions,
      waccInputs,
      overrides,
      tornadoShocks,
    );

    valuationInsights = {
      available: true,
      items: [
        {
          id: 'implied_growth',
          label: isBank ? 'Market-Implied ROE' : 'Market-Implied Growth',
          value:
            revDcf.status === 'solved' && revDcf.solvedRatePct !== null
              ? `${revDcf.solvedRatePct.toFixed(1)}% / yr`
              : 'Outside Bounds',
          sublabel:
            revDcf.status === 'solved' && revDcf.historicalCagrPct !== null
              ? `vs ${revDcf.historicalCagrPct.toFixed(1)}% historical`
              : 'Inspect in Reverse DCF',
          targetTab: 'reverse_dcf',
        },
        {
          id: 'scenario_range',
          label: 'Bear–Bull Range',
          value: `${formatMoney(scenarios.minFairValue, sym, 0)} – ${formatMoney(scenarios.maxFairValue, sym, 0)}`,
          sublabel: `Base ${formatMoney(scenarios.outcomes.base.fairValuePerShare, sym, 0)}/sh`,
          targetTab: 'scenarios',
        },
        {
          id: 'prob_weighted',
          label: 'Prob.-Weighted Fair Value',
          value:
            scenarios.weightedFairValue !== null
              ? formatMoney(scenarios.weightedFairValue, sym)
              : 'Weights ≠ 100%',
          sublabel:
            scenarios.expectedUpsidePct !== null
              ? `${scenarios.expectedUpsidePct >= 0 ? '+' : ''}${scenarios.expectedUpsidePct.toFixed(1)}% vs spot`
              : 'Configure probabilities',
          targetTab: 'scenarios',
        },
        {
          id: 'top_driver',
          label: 'Top Valuation Driver',
          value: tornado.topDriver ? tornado.topDriver.label : 'WACC',
          sublabel: tornado.topDriver
            ? `±${tornado.topDriver.shockMagnitude.toFixed(1)}${tornado.topDriver.unit} → ${formatMoney(tornado.topDriver.rangeAbs, sym, 0)} swing`
            : 'Inspect Tornado Chart',
          targetTab: 'tornado',
        },
      ],
    };
  }

  return {
    kind: 'equity',
    workspace: isIndian ? 'indian_stocks' : 'global_stocks',
    category,
    symbol: ticker.symbol,
    name: ticker.name,
    exchange: ticker.exchange,
    sector: ticker.sector,
    industry: ticker.industry,
    currency: ticker.currency,
    currencySymbol: sym,
    spotPrice: ticker.spotPrice,
    spotPriceFormatted:
      ticker.spotPrice > 0 ? formatMoney(ticker.spotPrice, sym) : 'Unavailable',
    dayChangePct: ticker.dayChangePct,
    lastTimestampLabel:
      ticker.isSeed && !prov
        ? 'Bundled reference snapshot'
        : formatSnapshotDate(observationTs),
    isDelayedQuote: Boolean(prov?.isDelayed ?? true),
    summaryClaims,
    summaryWordCount: countWords(summaryText),
    assessmentCards: assessmentCards.slice(0, 4),
    moneyBreakdown,
    bankNotice,
    valuation: valuationBlock,
    valuationInsights,
    strengths: strengths.slice(0, 3),
    risks: risks.slice(0, 3),
    trust,
    rawTicker: ticker,
    rawValuation: valuation,
    rawAssumptions: assumptions,
    rawWacc: waccInputs,
    rawOverrides: overrides,
    rawScenarioState: scenarioState,
    rawTornadoShocks: tornadoShocks,
  };
}

function clampSafe(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}
