import { formatCompactScale, formatMoney } from '../engine/valuation';
import { computeBottomUpWacc } from '../engine/wacc';
import type {
  DcfAssumptions,
  GlossaryTermKey,
  TickerProfile,
  ValuationResult,
  WaccInputs,
} from '../types/valuation';

export interface GlossaryContextData {
  ticker: TickerProfile;
  assumptions: DcfAssumptions;
  waccInputs: WaccInputs;
  valuation: ValuationResult;
}

export interface GlossaryEntry {
  title: string;
  definition: string;
  impact: 'raises' | 'lowers' | 'neutral';
  impactText: string;
  getLiveContext: (ctx: GlossaryContextData) => string;
}

export const GLOSSARY: Record<GlossaryTermKey, GlossaryEntry> = {
  WACC: {
    title: 'Cost of Capital (WACC / Ko)',
    definition:
      'Overall Cost of Capital (Ko): the weighted average return demanded by equity shareholders (Ke) and debt lenders (Kd after tax) to fund the business.',
    impact: 'lowers',
    impactText: 'Higher Ko ↑ lowers Fair Value',
    getLiveContext: ({ waccInputs, assumptions, valuation }) => {
      const b = computeBottomUpWacc(waccInputs, assumptions.taxRate);
      return assumptions.useCustomWacc
        ? `Pinned Ko: ${valuation.effectiveDiscountRate.toFixed(2)}% (CAPM WACC: ${b.wacc.toFixed(2)}%)`
        : `Live Ko: ${b.wacc.toFixed(2)}% (${b.equityWeight.toFixed(0)}% Equity @ ${b.costOfEquity.toFixed(1)}% + ${b.debtWeight.toFixed(0)}% Debt @ ${b.afterTaxCostOfDebt.toFixed(1)}%)`;
    },
  },
  NOPAT: {
    title: 'EBIT (1 − t) [NOPAT]',
    definition:
      'Operating Profit after corporate tax—the core business earnings before subtracting debt interest, just like unlevered profit in Capital Budgeting.',
    impact: 'raises',
    impactText: 'Higher ↑ raises Fair Value',
    getLiveContext: ({ ticker, valuation }) => {
      const y1 = valuation.rows[0];
      return y1
        ? `Year 1 EBIT(1 − t): ${formatCompactScale(y1.nopat, ticker.currencySymbol, ticker.unitLabel)}`
        : 'EBIT × (1 − Tax Rate)';
    },
  },
  FCFF: {
    title: 'Free Cash Flow to Firm (FCFF)',
    definition:
      'Net annual Capital Budgeting cash inflow after taxes, Working Capital changes, and CapEx—available to repay both lenders and shareholders.',
    impact: 'raises',
    impactText: 'Higher ↑ raises Fair Value',
    getLiveContext: ({ ticker, valuation }) => {
      const y1 = valuation.rows[0];
      const yn = valuation.rows[valuation.rows.length - 1];
      return y1 && yn
        ? `Y1: ${formatCompactScale(y1.fcff, ticker.currencySymbol, ticker.unitLabel)} → ${yn.label}: ${formatCompactScale(yn.fcff, ticker.currencySymbol, ticker.unitLabel)}`
        : 'NOPAT + Depreciation − CapEx − ΔWorking Capital';
    },
  },
  'D&A': {
    title: 'Depreciation & Amortization (D&A)',
    definition:
      'Non-cash expense added back to after-tax profit (just like adding back Depreciation in Capital Budgeting CFAT) because no cash went out.',
    impact: 'raises',
    impactText: 'Higher ↑ raises Fair Value',
    getLiveContext: ({ ticker, assumptions, valuation }) => {
      const y1 = valuation.rows[0];
      return y1
        ? `Y1 Depreciation: ${formatCompactScale(y1.da, ticker.currencySymbol, ticker.unitLabel)} (${assumptions.daPctRev.toFixed(1)}% of Rev)`
        : `${assumptions.daPctRev.toFixed(1)}% of Revenue`;
    },
  },
  CapEx: {
    title: 'Capital Expenditure (CapEx)',
    definition:
      'Cash outflow spent on new fixed assets (machinery, plants, servers) needed to keep the business operating and growing.',
    impact: 'lowers',
    impactText: 'Higher ↑ lowers Fair Value',
    getLiveContext: ({ ticker, assumptions, valuation }) => {
      const y1 = valuation.rows[0];
      return y1
        ? `Y1 CapEx: ${formatCompactScale(y1.capex, ticker.currencySymbol, ticker.unitLabel)} (${assumptions.capexPctRev.toFixed(1)}% of Rev)`
        : `${assumptions.capexPctRev.toFixed(1)}% of Revenue`;
    },
  },
  'ΔNWC': {
    title: 'Change in Net Working Capital (ΔNWC)',
    definition:
      'Extra cash locked up in Working Capital (Inventory + Debtors minus Creditors) as sales expand—subtracted like incremental working capital in Capital Budgeting.',
    impact: 'lowers',
    impactText: 'Higher ↑ lowers Fair Value',
    getLiveContext: ({ ticker, assumptions, valuation }) => {
      const y1 = valuation.rows[0];
      return y1
        ? `Y1 ΔWC: ${formatCompactScale(y1.nwcChange, ticker.currencySymbol, ticker.unitLabel)} (${assumptions.nwcPctDeltaRev.toFixed(1)}% of ΔSales)`
        : `${assumptions.nwcPctDeltaRev.toFixed(1)}% of Sales Growth`;
    },
  },
  'Discount Factor': {
    title: 'Present Value Factor (PVF @ Ko)',
    definition:
      'Standard Time Value of Money PV Factor 1 / (1 + Ko)^n that converts future rupees or dollars into today’s Present Value.',
    impact: 'raises',
    impactText: 'Higher PVF ↑ raises Fair Value',
    getLiveContext: ({ valuation }) => {
      const y1 = valuation.rows[0];
      const yn = valuation.rows[valuation.rows.length - 1];
      return y1 && yn
        ? `Y1 PVF: ${y1.discountFactor.toFixed(3)} → ${yn.label} PVF: ${yn.discountFactor.toFixed(3)} @ ${valuation.effectiveDiscountRate.toFixed(2)}%`
        : 'PVF = 1 / (1 + Ko)^n';
    },
  },
  'Terminal Value': {
    title: 'Terminal Value (Perpetuity Value)',
    definition:
      'Lump-sum value of all future cash flows beyond the forecast horizon; in perpetuity CF1 / (Ko − g), growth g must stay strictly below Ko so the math stays finite.',
    impact: 'raises',
    impactText: 'Higher ↑ raises Fair Value',
    getLiveContext: ({ ticker, valuation }) =>
      `PV of Terminal Value: ${formatCompactScale(valuation.bridge.pvTerminal, ticker.currencySymbol, ticker.unitLabel)} (${valuation.diagnostics.tvShareOfEvPct.toFixed(1)}% of Firm Value)`,
  },
  'Gordon Growth': {
    title: 'Gordon Growth Perpetuity Formula',
    definition:
      'Values all post-horizon cash flows using CF_n × (1 + g) / (Ko − g); g must stay below Cost of Capital (Ko) or the formula breaks down.',
    impact: 'raises',
    impactText: 'Higher g ↑ raises Fair Value',
    getLiveContext: ({ assumptions, valuation }) =>
      `g = ${assumptions.terminalGrowth.toFixed(1)}% vs Ko = ${valuation.effectiveDiscountRate.toFixed(2)}% (Spread: ${(valuation.effectiveDiscountRate - assumptions.terminalGrowth).toFixed(2)}%)`,
  },
  'Exit EV/EBITDA': {
    title: 'Terminal Multiple (EV / EBITDA)',
    definition:
      'Estimates the firm’s resale value in the final forecast year by multiplying its EBITDA by a peer market valuation multiple.',
    impact: 'raises',
    impactText: 'Higher ↑ raises Fair Value',
    getLiveContext: ({ assumptions, valuation }) =>
      `Implied Exit Multiple: ${valuation.impliedExitEvEbitda.toFixed(1)}x (Slider: ${assumptions.exitMultiple.toFixed(1)}x)`,
  },
  'Enterprise Value': {
    title: 'Firm Value / Enterprise Value (EV)',
    definition:
      'Total Present Value of the entire operating firm (Debt + Equity combined), before adjusting for Cash and Debt.',
    impact: 'raises',
    impactText: 'Higher ↑ raises Fair Value',
    getLiveContext: ({ ticker, valuation }) =>
      `Firm Value (EV): ${formatCompactScale(valuation.bridge.enterpriseValue, ticker.currencySymbol, ticker.unitLabel)}`,
  },
  'Equity Value': {
    title: 'Equity Shareholders’ Value',
    definition:
      'Net value belonging solely to equity shareholders: Firm Value (EV) + Cash & Investments − Total Debt − Minority Claims.',
    impact: 'raises',
    impactText: 'Higher ↑ raises Fair Value',
    getLiveContext: ({ ticker, valuation }) =>
      `Equity Value: ${formatCompactScale(valuation.bridge.equityValue, ticker.currencySymbol, ticker.unitLabel)} (${formatMoney(valuation.bridge.intrinsicPerShare, ticker.currencySymbol)}/sh)`,
  },
  Beta: {
    title: 'CAPM Equity Beta (β)',
    definition:
      'Systematic market risk multiplier in CAPM (Ke = Rf + β × ERP); a Beta above 1.0 means the stock swings more than the Nifty/S&P 500.',
    impact: 'lowers',
    impactText: 'Higher β ↑ lowers Fair Value',
    getLiveContext: ({ waccInputs, valuation }) =>
      `β = ${waccInputs.beta.toFixed(2)}x → Cost of Equity (Ke): ${valuation.costOfEquity.toFixed(2)}%`,
  },
  'Risk-Free Rate': {
    title: 'Risk-Free Rate (Rf)',
    definition:
      'Baseline return on 10-year Government Securities (G-Sec / US Treasury) with zero default risk—the starting floor for CAPM Cost of Equity (Ke).',
    impact: 'lowers',
    impactText: 'Higher Rf ↑ lowers Fair Value',
    getLiveContext: ({ ticker, waccInputs }) =>
      `Rf: ${waccInputs.riskFreeRate.toFixed(2)}% (${ticker.sovereignBenchmarkLabel}: ${ticker.sovereignBenchmarkYield.toFixed(2)}%)`,
  },
  ERP: {
    title: 'Equity Risk Premium (ERP = Rm − Rf)',
    definition:
      'Extra return (Rm − Rf) investors demand in CAPM for holding risky equities instead of safe government bonds.',
    impact: 'lowers',
    impactText: 'Higher ERP ↑ lowers Fair Value',
    getLiveContext: ({ waccInputs }) =>
      `ERP: ${waccInputs.equityRiskPremium.toFixed(2)}% × β ${waccInputs.beta.toFixed(2)} = ${(waccInputs.equityRiskPremium * waccInputs.beta).toFixed(2)}% risk spread`,
  },
  'Cost of Debt': {
    title: 'Cost of Debt (Kd)',
    definition:
      'Interest rate paid on borrowings; because interest reduces taxable profit, the real after-tax Cost of Debt is Kd × (1 − t).',
    impact: 'lowers',
    impactText: 'Higher Kd ↑ lowers Fair Value',
    getLiveContext: ({ waccInputs, assumptions }) => {
      const kdAfter =
        waccInputs.preTaxCostOfDebt * (1 - assumptions.taxRate / 100);
      return `Pre-tax Kd: ${waccInputs.preTaxCostOfDebt.toFixed(2)}% → Kd(1 − t): ${kdAfter.toFixed(2)}%`;
    },
  },
  'Residual Income': {
    title: 'Residual Income (Excess Return)',
    definition:
      'Profit earned above shareholders’ required Cost of Equity (Ke); used for Banks/NBFCs because deposits and debt are their raw material.',
    impact: 'raises',
    impactText: 'Higher ↑ raises Fair Value',
    getLiveContext: ({ ticker, valuation }) => {
      const y1 = valuation.rows[0];
      return y1
        ? `Y1 Excess Return: ${formatCompactScale(y1.excessReturn, ticker.currencySymbol, ticker.unitLabel)}`
        : '(ROE − Ke) × Opening Book Value';
    },
  },
  ROE: {
    title: 'Return on Equity (ROE)',
    definition:
      'Net Profit divided by Shareholders’ Book Equity; a bank creates value only when its ROE beats its Cost of Equity (Ke).',
    impact: 'raises',
    impactText: 'Higher ROE ↑ raises Fair Value',
    getLiveContext: ({ assumptions, valuation }) =>
      `Target ROE: ${assumptions.roe.toFixed(1)}% vs Ke ${valuation.costOfEquity.toFixed(2)}% (Spread: ${(assumptions.roe - valuation.costOfEquity).toFixed(1)}%)`,
  },
  'Industry Model': {
    title: 'Industry Valuation Model Check',
    definition:
      'Standard operating companies use Corporate Cash Flow valuation (FCFF), banks and NBFCs use a Bank Equity Return model (Residual Income), and ETFs/Funds skip DCF.',
    impact: 'neutral',
    impactText: 'Auto-selected by sector',
    getLiveContext: ({ ticker, valuation }) => {
      const qt = (ticker.quoteType || '').toUpperCase();
      if (qt === 'ETF' || qt === 'MUTUALFUND') {
        return `Detected ${qt} (${ticker.symbol}) → ETF / Fund Guardrail active`;
      }
      return valuation.methodology === 'residual_income'
        ? `Detected ${ticker.sector} → Bank Equity Model (Ke: ${valuation.costOfEquity.toFixed(2)}%)`
        : `Detected ${ticker.sector} → Corporate Cash Flow (WACC: ${valuation.wacc.toFixed(2)}%)`;
    },
  },
  'Valuation Football Field': {
    title: 'Valuation Football Field',
    definition:
      'Visual range comparison showing 52-week trading prices, peer ratio valuations, and DCF intrinsic value side by side against the current price.',
    impact: 'neutral',
    impactText: 'Cross-check range',
    getLiveContext: ({ ticker, valuation }) =>
      `Spot ${formatMoney(ticker.spotPrice, ticker.currencySymbol, 0)} vs DCF Range ${formatMoney(valuation.sensitivity.minPrice, ticker.currencySymbol, 0)}–${formatMoney(valuation.sensitivity.maxPrice, ticker.currencySymbol, 0)}`,
  },
  'Reverse DCF': {
    title: 'Reverse Discounted Cash Flow (Reverse DCF)',
    definition:
      'Works backward from today’s share price (or a custom target price) to solve for the constant annual growth rate—or ROE for banks—that investors are currently pricing in.',
    impact: 'neutral',
    impactText: 'Checks priced-in expectations',
    getLiveContext: ({ ticker, assumptions, valuation }) =>
      `Spot ${formatMoney(ticker.spotPrice, ticker.currencySymbol)} vs Base ${valuation.methodology === 'residual_income' ? `ROE ${assumptions.roe.toFixed(1)}%` : `Growth ${assumptions.revenueGrowth.toFixed(1)}%`}`,
  },
  'Market-Implied Growth': {
    title: 'Market-Implied Growth Rate',
    definition:
      'The annual revenue growth rate (or sustained ROE for banks) required over your forecast horizon so the valuation model exactly reproduces the current market price.',
    impact: 'neutral',
    impactText: 'Compare vs historical track record',
    getLiveContext: ({ assumptions, valuation }) =>
      valuation.methodology === 'residual_income'
        ? `Your Base ROE: ${assumptions.roe.toFixed(1)}% over ${assumptions.horizonYears}Y`
        : `Your Base Sales Growth: ${assumptions.revenueGrowth.toFixed(1)}% over ${assumptions.horizonYears}Y`,
  },
  'Scenario Analysis': {
    title: 'Bear / Base / Bull Scenario Analysis',
    definition:
      'Models three distinct operating environments—downside (Bear), central expectation (Base), and upside (Bull)—re-running the complete valuation engine for each case.',
    impact: 'neutral',
    impactText: 'Frames range of outcomes',
    getLiveContext: ({ ticker, valuation }) =>
      `Base Case Fair Value: ${formatMoney(valuation.bridge.intrinsicPerShare, ticker.currencySymbol)} vs Spot ${formatMoney(ticker.spotPrice, ticker.currencySymbol)}`,
  },
  'Probability-Weighted Fair Value': {
    title: 'Probability-Weighted Fair Value',
    definition:
      'Expected value across Bear, Base, and Bull scenarios computed as (Bear FV × Bear %) + (Base FV × Base %) + (Bull FV × Bull %), requiring weights to sum to exactly 100%.',
    impact: 'neutral',
    impactText: 'Expected value across cases',
    getLiveContext: ({ ticker, valuation }) =>
      `Default weights: 25% Bear · 50% Base · 25% Bull (Base FV ${formatMoney(valuation.bridge.intrinsicPerShare, ticker.currencySymbol)})`,
  },
  'Sensitivity Analysis': {
    title: 'Two-Variable Sensitivity Matrix',
    definition:
      'Tests how estimated fair value shifts across a grid (3×3, 5×5, or 7×7) when two independent drivers move together while all other inputs stay at Base Case.',
    impact: 'neutral',
    impactText: 'Maps joint assumption risk',
    getLiveContext: ({ assumptions, valuation }) =>
      `Center anchored at ${valuation.effectiveDiscountRate.toFixed(2)}% discount rate & ${assumptions.terminalMethod === 'multiple' ? `${assumptions.exitMultiple.toFixed(1)}x exit` : `${assumptions.terminalGrowth.toFixed(1)}% g`}`,
  },
  'Tornado Chart': {
    title: 'Tornado Chart (One-at-a-Time Impact)',
    definition:
      'Ranks valuation inputs from highest to lowest impact by shocking each assumption individually above and below its Base Case value.',
    impact: 'neutral',
    impactText: 'Highlights primary risk drivers',
    getLiveContext: ({ ticker, valuation }) =>
      `Base Fair Value anchor: ${formatMoney(valuation.bridge.intrinsicPerShare, ticker.currencySymbol)} (${valuation.rows.length}Y ${valuation.methodology === 'residual_income' ? 'Residual Income' : 'FCFF'})`,
  },
  'Percentage Points': {
    title: 'Percentage Points (pp) vs. Percentage (%)',
    definition:
      'Percentage points measure the arithmetic difference between two percentages (e.g., 10% to 12% is +2.0 pp), whereas a percentage change is relative (+20% higher).',
    impact: 'neutral',
    impactText: 'Arithmetic spread in % rates',
    getLiveContext: ({ assumptions, valuation }) =>
      `Example: WACC ${valuation.effectiveDiscountRate.toFixed(2)}% minus g ${assumptions.terminalGrowth.toFixed(1)}% = ${(valuation.effectiveDiscountRate - assumptions.terminalGrowth).toFixed(2)} pp spread`,
  },
};
