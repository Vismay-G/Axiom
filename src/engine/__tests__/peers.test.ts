import { describe, expect, it } from 'vitest';
import { getSeedTicker } from '../../data/seedTickers';
import {
  computeMultiplePremiumPct,
  computePeerTableStats,
  computeSpreadPp,
  computeValidMedian,
  computeValidPeerFootballFieldRange,
  sanitizeAndDeduplicatePeers,
} from '../peers';

describe('Real Peer Comparison Engine', () => {
  it('filters synthetic PEER_ entries, self, and duplicate listings', () => {
    const tcs = getSeedTicker('TCS.NS')!;
    const cleaned = sanitizeAndDeduplicatePeers(
      [
        { ticker: 'PEER_1', name: 'Synthetic Comp', pe: 30, evEbitda: 20, evSales: 5 },
        { ticker: 'TCS.NS', name: 'Tata Consultancy Services', pe: 31.5, evEbitda: 21.8, evSales: 5.8 },
        { ticker: 'TCS.BO', name: 'Tata Consultancy Services Ltd', pe: 31.5, evEbitda: 21.8, evSales: 5.8 },
        { ticker: 'INFY.NS', name: 'Infosys Ltd.', pe: 28.4, evEbitda: 18.6, evSales: 4.9 },
        { ticker: 'INFY', name: 'Infosys Limited ADR', pe: 28.4, evEbitda: 18.6, evSales: 4.9 },
      ],
      tcs,
      false,
    );

    expect(cleaned.map((p) => p.ticker)).toEqual(['INFY.NS']);
  });

  it('omits enterprise-value multiples for banks and handles negative earnings safely', () => {
    const hdfc = getSeedTicker('HDFCBANK.NS')!;
    const cleaned = sanitizeAndDeduplicatePeers(
      [
        { ticker: 'ICICIBANK.NS', name: 'ICICI Bank Ltd.', pe: 19.8, evEbitda: 12.0, evSales: 4.9, pb: 3.3, roe: 18.2 },
        { ticker: 'YESBANK.NS', name: 'Yes Bank Ltd.', pe: -15.0, evEbitda: 9.0, evSales: 2.1, pb: 1.1, roe: 4.1 },
      ],
      hdfc,
      true,
    );

    expect(cleaned[0].evEbitda).toBeNull();
    expect(cleaned[0].evSales).toBeNull();
    expect(cleaned[1].pe).toBeNull();

    const stats = computePeerTableStats(cleaned);
    expect(stats.pe.count).toBe(1);
    expect(stats.pe.value).toBe(19.8);
    expect(stats.pb.count).toBe(2);
    expect(stats.pb.value).toBeCloseTo(2.2, 5);
  });

  it('calculates valuation premium/discount (%) and profitability spread (pp)', () => {
    const medPe = computeValidMedian([20, 30, 40, null, -5], true);
    expect(medPe).toEqual({ value: 30, count: 3 });

    const prem = computeMultiplePremiumPct(36, medPe);
    expect(prem).toBeCloseTo(20.0, 5);

    const medRoe = computeValidMedian([12, 16, 20], false);
    const spread = computeSpreadPp(22, medRoe);
    expect(spread).toBeCloseTo(6.0, 5);

    // Requires at least 2 valid observations
    expect(computeMultiplePremiumPct(36, { value: 30, count: 1 })).toBeNull();
  });

  it('omits Copilot Football Field peer range when synthetic or insufficient peers exist', () => {
    const aapl = getSeedTicker('AAPL')!;
    const validRange = computeValidPeerFootballFieldRange(aapl, 'fcff');
    expect(validRange).not.toBeNull();

    const syntheticTicker = {
      ...aapl,
      provenance: {
        quoteProvider: 'Yahoo',
        hasSyntheticPeers: true,
      },
    };
    expect(computeValidPeerFootballFieldRange(syntheticTicker, 'fcff')).toBeNull();

    const emptyPeersTicker = { ...aapl, peers: [] };
    expect(computeValidPeerFootballFieldRange(emptyPeersTicker, 'fcff')).toBeNull();
  });
});
