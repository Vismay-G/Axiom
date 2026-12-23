import { it, expect } from 'vitest';
import {
  localMarketMatches,
  describe,
  remember,
  when,
  money,
  percent,
  units,
  price,
  toneClass,
} from './presentation';
import { instrument, schedule } from './simulation';
import { profile } from './demos';
it('separates scheme and plan from the unchanged key', () => {
  const key = 'AMFI:999999';
  remember({
    [key]: {
      name: 'Fixture Equity Fund - Direct Plan - Growth',
      points: [],
      currency: 'INR',
      fetched: 0,
    },
  });
  expect(describe(key)).toEqual({
    name: 'Fixture Equity Fund',
    subtitle: 'Direct Plan · Growth',
    details: key,
  });
  expect(describe('^NSEI').name).toBe('NIFTY 50');
  expect(describe('BTC-USD').name).toBe('Bitcoin');
});
it('formats money, returns, NAVs, quantities and dates for display only', () => {
  expect(money(214819.0136, 'INR')).toBe('₹2,14,819.01');
  expect(money(21719.0136, 'INR', true)).toBe('+₹21,719.01');
  expect(money(-12456, 'USD')).toBe('−$12,456.00');
  expect(money(0, 'INR')).toBe('₹0.00');
  expect(percent(-0.124478, true)).toBe('−12.45%');
  expect(percent(0.112475, true)).toBe('+11.25%');
  expect(toneClass(0)).toBe('');
  expect(when('2025-03-02')).toBe('02 Mar 2025');
  const fund = instrument('AMFI:999999', 'INR');
  expect(units(190.0632440627, fund)).toBe('190.0632');
  expect(price(32.01235, fund)).toBe('₹32.0124');
  expect(units(0.123456789, instrument('BTC-USD', 'USD'))).toBe('0.12345679');
});
it('identifies the six deliberate installments in the salaried profile', () => {
  const c = profile(0),
    skips = schedule(c).filter((x) => x.skip);
  expect(skips.map((x) => x.date)).toEqual(['2024-04-30', '2025-07-30']);
  expect(skips.length * c.symbol.split(',').length).toBe(6);
});
it('finds investments by name without a provider response', () => {
  expect(localMarketMatches('hdfc bank')[0].symbol).toBe('HDFCBANK.NS');
  expect(localMarketMatches('Parag Parikh Flexi Cap')[0].symbol).toBe('AMFI:122639');
  expect(localMarketMatches('bitcoin')[0].symbol).toBe('BTC-USD');
  expect(localMarketMatches(' ')).toEqual([]);
});
