import type { MutualFundNavPoint, MutualFundProfile } from '../types/valuation';

function buildNavSeries(latestNav: number, cagrPct: number, points = 30): MutualFundNavPoint[] {
  const yearlyFactor = 1 + cagrPct / 100;
  const totalYears = 3;
  const startNav = latestNav / Math.pow(yearlyFactor, totalYears);
  const now = Date.now();
  const out: MutualFundNavPoint[] = [];

  for (let i = 0; i < points; i++) {
    const t = i / Math.max(1, points - 1);
    const wave = Math.sin(i * 0.7) * 0.025 + Math.cos(i * 0.35) * 0.015;
    const base = startNav * Math.pow(yearlyFactor, totalYears * t) * (1 + wave);
    const d = new Date(now - (points - 1 - i) * 36 * 86_400_000);
    out.push({
      date: d.toISOString().slice(0, 10),
      nav: Number((i === points - 1 ? latestNav : Math.max(1, base)).toFixed(4)),
    });
  }
  return out;
}

export const SEED_MUTUAL_FUNDS: MutualFundProfile[] = [
  {
    id: 'AMFI:122639',
    source: 'amfi',
    schemeCode: '122639',
    symbol: 'AMFI:122639',
    name: 'Parag Parikh Flexi Cap Fund - Direct Plan - Growth',
    amc: 'PPFAS Mutual Fund',
    category: 'Equity Scheme - Flexi Cap Fund',
    plan: 'Direct',
    currency: 'INR',
    currencySymbol: '₹',
    latestNav: 95.9,
    navDate: '2026-12-16',
    dayChangePct: -0.67,
    cagr1Y: 16.4,
    cagr3Y: 21.8,
    cagr5Y: 22.9,
    history: buildNavSeries(95.9, 21.8),
    isSeed: true,
  },
  {
    id: 'AMFI:119827',
    source: 'amfi',
    schemeCode: '119827',
    symbol: 'AMFI:119827',
    name: 'SBI Nifty Index Fund - Direct Plan - Growth',
    amc: 'SBI Mutual Fund',
    category: 'Index Fund - Large Cap',
    plan: 'Direct',
    currency: 'INR',
    currencySymbol: '₹',
    latestNav: 240.2,
    navDate: '2026-12-16',
    dayChangePct: -0.9,
    cagr1Y: 12.1,
    cagr3Y: 14.8,
    cagr5Y: 15.6,
    history: buildNavSeries(240.2, 14.8),
    isSeed: true,
  },
  {
    id: 'AMFI:118989',
    source: 'amfi',
    schemeCode: '118989',
    symbol: 'AMFI:118989',
    name: 'HDFC Mid Cap Fund - Direct Plan - Growth',
    amc: 'HDFC Mutual Fund',
    category: 'Equity Scheme - Mid Cap Fund',
    plan: 'Direct',
    currency: 'INR',
    currencySymbol: '₹',
    latestNav: 198.45,
    navDate: '2026-12-16',
    dayChangePct: 0.42,
    cagr1Y: 19.2,
    cagr3Y: 25.4,
    cagr5Y: 26.8,
    history: buildNavSeries(198.45, 25.4),
    isSeed: true,
  },
  {
    id: 'NIFTYBEES.NS',
    source: 'yahoo',
    symbol: 'NIFTYBEES.NS',
    name: 'Nippon India ETF Nifty 50 BeES',
    amc: 'Nippon India Mutual Fund',
    category: 'NSE Index ETF',
    plan: 'ETF',
    currency: 'INR',
    currencySymbol: '₹',
    latestNav: 292.65,
    navDate: '2026-12-16',
    dayChangePct: 0.34,
    cagr1Y: 12.4,
    cagr3Y: 15.1,
    cagr5Y: 15.9,
    history: buildNavSeries(292.65, 15.1),
    isSeed: true,
  },
  {
    id: 'SPY',
    source: 'yahoo',
    symbol: 'SPY',
    name: 'SPDR S&P 500 ETF Trust',
    amc: 'State Street Global Advisors',
    category: 'US Large-Cap Blend ETF',
    plan: 'ETF',
    currency: 'USD',
    currencySymbol: '$',
    latestNav: 696.15,
    navDate: '2026-12-16',
    dayChangePct: 0.58,
    cagr1Y: 17.5,
    cagr3Y: 16.2,
    cagr5Y: 14.8,
    history: buildNavSeries(696.15, 16.2),
    isSeed: true,
  },
  {
    id: 'VFIAX',
    source: 'yahoo',
    symbol: 'VFIAX',
    name: 'Vanguard 500 Index Fund Admiral Shares',
    amc: 'Vanguard',
    category: 'US Large-Cap Index Fund',
    plan: 'Global Fund',
    currency: 'USD',
    currencySymbol: '$',
    latestNav: 645.16,
    navDate: '2026-12-16',
    dayChangePct: 0.56,
    cagr1Y: 17.4,
    cagr3Y: 16.1,
    cagr5Y: 14.9,
    history: buildNavSeries(645.16, 16.1),
    isSeed: true,
  },
];

export function getSeedMutualFund(idOrSymbol: string): MutualFundProfile | undefined {
  const upper = idOrSymbol.toUpperCase();
  return SEED_MUTUAL_FUNDS.find(
    (f) => f.id.toUpperCase() === upper || f.symbol.toUpperCase() === upper,
  );
}
