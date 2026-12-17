import type {
  CopilotActionResult,
  DcfAssumptions,
  ScheduleOverrides,
  TickerProfile,
  ValuationResult,
  WaccInputs,
} from '../types/valuation';
import { runCorporateDcf } from './dcf';
import { isFinancialInstitution, runResidualIncomeModel } from './residualIncome';
import { clampNumber } from './wacc';

export function isEtfOrFund(ticker: TickerProfile): boolean {
  const qt = (ticker.quoteType || '').toUpperCase();
  const sec = ticker.sector.toLowerCase();
  const ind = ticker.industry.toLowerCase();
  return (
    qt === 'ETF' ||
    qt === 'MUTUALFUND' ||
    sec.includes('etf') ||
    ind.includes('exchange traded fund') ||
    ind.includes('mutual fund')
  );
}

export function evaluateTicker(
  ticker: TickerProfile,
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  overrides: ScheduleOverrides = {},
): ValuationResult {
  if (isFinancialInstitution(ticker)) {
    return runResidualIncomeModel(ticker, assumptions, waccInputs, overrides);
  }
  return runCorporateDcf(ticker, assumptions, waccInputs, overrides);
}

export function formatMoney(
  value: number,
  currencySymbol: string,
  decimals = 2,
): string {
  if (!Number.isFinite(value)) return `${currencySymbol}0.00`;
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  return `${sign}${currencySymbol}${abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatCompactScale(
  value: number,
  currencySymbol: string,
  unitLabel: 'Cr' | 'M',
): string {
  if (!Number.isFinite(value)) return `${currencySymbol}0 ${unitLabel}`;
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);

  if (unitLabel === 'Cr') {
    if (abs >= 100_000) {
      return `${sign}${currencySymbol}${(abs / 100_000).toFixed(2)} L Cr`;
    }
    if (abs >= 1_000) {
      return `${sign}${currencySymbol}${Math.round(abs).toLocaleString('en-US')} Cr`;
    }
    return `${sign}${currencySymbol}${abs.toFixed(1)} Cr`;
  }

  if (abs >= 1_000_000) {
    return `${sign}${currencySymbol}${(abs / 1_000_000).toFixed(2)}T`;
  }
  if (abs >= 1_000) {
    return `${sign}${currencySymbol}${(abs / 1_000).toFixed(2)}B`;
  }
  return `${sign}${currencySymbol}${abs.toFixed(1)}M`;
}

export function runCopilotScenario(
  actionId: 'stress_margin' | 'bear_base_bull' | 'audit_tv' | 'stress_wacc',
  ticker: TickerProfile,
  assumptions: DcfAssumptions,
  waccInputs: WaccInputs,
  overrides: ScheduleOverrides,
  currentResult: ValuationResult,
): CopilotActionResult {
  const sym = ticker.currencySymbol;
  const isBank = currentResult.methodology === 'residual_income';

  if (actionId === 'stress_margin') {
    const patch: Partial<DcfAssumptions> = isBank
      ? { roe: clampNumber(assumptions.roe - 2.0, 2, 40) }
      : { ebitMargin: clampNumber(assumptions.ebitMargin - 2.0, 2, 65) };

    const stressed = evaluateTicker(
      ticker,
      { ...assumptions, ...patch },
      waccInputs,
      overrides,
    );
    const delta = stressed.bridge.intrinsicPerShare - currentResult.bridge.intrinsicPerShare;
    const deltaPct =
      currentResult.bridge.intrinsicPerShare > 0
        ? (delta / currentResult.bridge.intrinsicPerShare) * 100
        : 0;

    return {
      id: actionId,
      title: isBank ? 'ROE -200 bps Stress Test' : 'EBIT Margin -200 bps Stress Test',
      subtitle: 'Deterministic Shock Simulation',
      summary: isBank
        ? `Compressing ROE by 200 bps to ${(assumptions.roe - 2.0).toFixed(1)}% reduces implied fair value by ${Math.abs(deltaPct).toFixed(1)}%.`
        : `Compressing EBIT margin by 200 bps to ${(assumptions.ebitMargin - 2.0).toFixed(1)}% reduces implied fair value by ${Math.abs(deltaPct).toFixed(1)}%.`,
      metrics: [
        { label: 'Stressed Fair Value', value: formatMoney(stressed.bridge.intrinsicPerShare, sym) },
        { label: 'Value Impact', value: `${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(1)}%` },
        { label: 'Stressed Upside', value: `${stressed.upsidePct >= 0 ? '+' : ''}${stressed.upsidePct.toFixed(1)}%` },
      ],
      suggestedPatch: patch,
    };
  }

  if (actionId === 'stress_wacc') {
    const newWacc = clampNumber(currentResult.effectiveDiscountRate + 1.0, 2, 30);
    const patch: Partial<DcfAssumptions> = {
      useCustomWacc: true,
      waccOverride: Number(newWacc.toFixed(2)),
    };
    const stressed = evaluateTicker(
      ticker,
      { ...assumptions, ...patch },
      waccInputs,
      overrides,
    );
    const deltaPct =
      currentResult.bridge.intrinsicPerShare > 0
        ? ((stressed.bridge.intrinsicPerShare - currentResult.bridge.intrinsicPerShare) /
            currentResult.bridge.intrinsicPerShare) *
          100
        : 0;

    return {
      id: actionId,
      title: 'Discount Rate +100 bps Shock',
      subtitle: isBank ? 'Ke Tightening Simulation' : 'WACC Tightening Simulation',
      summary: `Raising discount rate by +100 bps to ${newWacc.toFixed(2)}% compresses terminal & explicit present values.`,
      metrics: [
        { label: 'Shocked Fair Value', value: formatMoney(stressed.bridge.intrinsicPerShare, sym) },
        { label: 'Sensitivity', value: `${deltaPct.toFixed(1)}%` },
        { label: 'New Upside', value: `${stressed.upsidePct >= 0 ? '+' : ''}${stressed.upsidePct.toFixed(1)}%` },
      ],
      suggestedPatch: patch,
    };
  }

  if (actionId === 'bear_base_bull') {
    const bearAssump: DcfAssumptions = {
      ...assumptions,
      revenueGrowth: clampNumber(assumptions.revenueGrowth - 2.5, -10, 40),
      ebitMargin: clampNumber(assumptions.ebitMargin - 1.5, 2, 65),
      roe: clampNumber(assumptions.roe - 1.5, 2, 40),
      terminalGrowth: clampNumber(assumptions.terminalGrowth - 0.5, 0, 10),
    };
    const bullAssump: DcfAssumptions = {
      ...assumptions,
      revenueGrowth: clampNumber(assumptions.revenueGrowth + 2.5, -10, 40),
      ebitMargin: clampNumber(assumptions.ebitMargin + 1.5, 2, 65),
      roe: clampNumber(assumptions.roe + 1.5, 2, 40),
      terminalGrowth: clampNumber(assumptions.terminalGrowth + 0.5, 0, 10),
    };

    const bear = evaluateTicker(ticker, bearAssump, waccInputs, overrides);
    const bull = evaluateTicker(ticker, bullAssump, waccInputs, overrides);

    return {
      id: actionId,
      title: 'Bear / Base / Bull Triangulation',
      subtitle: '±250 bps Growth · ±150 bps Margin · ±50 bps g',
      summary: `Fair value spans ${formatMoney(bear.bridge.intrinsicPerShare, sym)} (Bear) to ${formatMoney(bull.bridge.intrinsicPerShare, sym)} (Bull) vs spot ${formatMoney(ticker.spotPrice, sym)}.`,
      metrics: [
        { label: 'Bear Case', value: `${formatMoney(bear.bridge.intrinsicPerShare, sym)} (${bear.upsidePct >= 0 ? '+' : ''}${bear.upsidePct.toFixed(1)}%)` },
        { label: 'Base Case', value: `${formatMoney(currentResult.bridge.intrinsicPerShare, sym)} (${currentResult.upsidePct >= 0 ? '+' : ''}${currentResult.upsidePct.toFixed(1)}%)` },
        { label: 'Bull Case', value: `${formatMoney(bull.bridge.intrinsicPerShare, sym)} (${bull.upsidePct >= 0 ? '+' : ''}${bull.upsidePct.toFixed(1)}%)` },
      ],
      suggestedPatch: bullAssump,
    };
  }

  // audit_tv
  const tvShare = currentResult.diagnostics.tvShareOfEvPct;
  const spread = currentResult.effectiveDiscountRate - assumptions.terminalGrowth;
  const statusText =
    tvShare > 85
      ? 'Elevated terminal dependency (>85% of value). Consider extending explicit horizon to 10Y or lowering terminal growth.'
      : spread < 2.0
        ? 'Narrow discount-to-terminal spread (<200 bps) amplifies perpetuity duration.'
        : 'Terminal value contribution and WACC-to-g spread lie within institutional bounds.';

  return {
    id: actionId,
    title: 'Terminal Value & Duration Audit',
    subtitle: 'Gordon Growth & Horizon Diagnostics',
    summary: statusText,
    metrics: [
      { label: 'TV Share of Value', value: `${tvShare.toFixed(1)}%` },
      { label: 'Discount - g Spread', value: `${spread.toFixed(2)}%` },
      { label: 'Implied Exit Multiple', value: isBank ? `${currentResult.impliedPb.toFixed(2)}x P/B` : `${currentResult.impliedExitEvEbitda.toFixed(1)}x EV/EBITDA` },
    ],
    suggestedPatch:
      tvShare > 85 && assumptions.horizonYears === 5
        ? { horizonYears: 10 }
        : undefined,
  };
}
