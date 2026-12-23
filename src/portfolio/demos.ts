import { defaults, simulate, append, trade, type Config } from './simulation';
import { shift } from './analytics';
import { replay } from './engine';
import type { Markets } from './markets';
const funds = 'AMFI:119827,AMFI:122639,AMFI:118989';
export const demos = [
  [
    'Indian Salaried Investor',
    5000,
    36,
    funds,
    'Index, flexi and mid cap · Two planned monthly skips across all three funds and a partial redemption',
  ],
  [
    'Indian Equity Investor',
    150000,
    36,
    'HDFCBANK.NS,RELIANCE.NS,INFY.NS,TCS.BO,ITC.NS,SBIN.NS,LT.NS,AXISBANK.NS',
    'NSE and BSE · staggered equity exposure and sale',
  ],
  [
    'Mutual Fund SIP Investor',
    15000,
    60,
    funds,
    'Index, flexi and mid cap · compounding and redemption',
  ],
  [
    'Diversified Indian Household',
    1000000,
    36,
    'ITC.NS,AMFI:119827,LIQUIDBEES.NS,GOLDBEES.NS',
    'Equity, index fund, liquid ETF as debt proxy, gold and cash',
  ],
  [
    'Aggressive Growth Investor',
    250000,
    24,
    'AMFI:118989,SMALLCAP.NS',
    'Mid-cap fund and small-cap ETF · concentration',
  ],
  [
    'Conservative Investor',
    500000,
    36,
    'LIQUIDBEES.NS,GOLDBEES.NS,ITC.NS',
    'Liquid ETF, gold, equity and cash · defensive allocation',
  ],
  [
    'Cryptocurrency Investor',
    1000,
    36,
    'BTC-USD,ETH-USD,SOL-USD,USDT-USD',
    'USD · recurring purchases and partial exit',
  ],
  [
    'Global Investor',
    500000,
    36,
    'HDFCBANK.NS,AAPL,SPY',
    'Indian equity, US equity and ETF · same-day FX',
  ],
] as const;
export function profile(i: number): Config {
  const [name, capital, months, symbol] = demos[i],
    sip = [0, 2, 6].includes(i),
    start = shift('2026-11-30', months);
  return {
    ...defaults(),
    name,
    capital,
    symbol,
    start,
    end: '2026-11-29',
    mode: 'Demo',
    base: i === 6 ? 'USD' : 'INR',
    external: sip,
    frequency: sip ? 'Monthly' : i === 1 || i === 4 ? 'Annual' : 'Once',
    amount: sip
      ? capital
      : i === 1 || i === 4
        ? Math.floor(capital / (months / 12))
        : capital * 0.8,
    skip: i === 0 ? [shift(start, -5), shift(start, -20)].join(',') : '',
    step: i === 0 || i === 2 ? 10 : 0,
  };
}
export function demo(c: Config, data: Markets) {
  const symbols = c.symbol.split(','),
    first = symbols[0];
  let b = simulate(c, data, symbols);
  if ([0, 1, 2, 6].some((i) => demos[i][0] === c.name)) {
    const date = data[first].points.filter(([d]) => d <= c.end).at(-1)?.[0];
    const h = replay(b).holdings.find((x) => x.t.symbol === first);
    if (!date || !h) throw Error('No sale coverage');
    const qty = h.qty.div(3).toDecimalPlaces(h.t.asset === 'Indian' ? 0 : 8, 1);
    b = append(b, trade(b, data, first, date, 'Sell', +qty));
  }
  return { ...b, original: b.rows };
}
