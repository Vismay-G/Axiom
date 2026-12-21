import { describe, expect, it } from 'vitest';
import { getSeedCrypto } from '../../data/seedCrypto';
import { getSeedMutualFund } from '../../data/seedMutualFunds';
import { getSeedTicker } from '../../data/seedTickers';
import { defaultCryptoAssumptions, evaluateCryptoScenario } from '../../engine/crypto';
import { defaultSipAssumptions, evaluateSipProjection } from '../../engine/mutualFund';
import { evaluateTicker } from '../../engine/valuation';
import { buildCryptoShareUrl, buildShareUrl, parseShareUrl } from '../../services/shareUrl';
import { loadGlobalPrefs } from '../../services/storage';
import type { MutualFundProfile, TickerProfile } from '../../types/valuation';
import { adaptCryptoToSnapshot } from '../adapters/cryptoAdapter';
import { adaptEquityToSnapshot } from '../adapters/equityAdapter';
import { adaptFundToSnapshot } from '../adapters/fundAdapter';
import {
  analyzeGrowthChange,
  resolveFreshnessState,
  selectComparableAnnualPair,
} from '../interpretation';

const BANNED_PHRASES = [
  'guaranteed returns',
  'safe investment',
  'strong buy',
  'risk-free',
  'guaranteed upside',
  'definitely undervalued',
  'certain profit',
];

function assertNoBannedLanguage(model: unknown): void {
  const serialized = JSON.stringify(model).toLowerCase();
  for (const phrase of BANNED_PHRASES) {
    expect(serialized).not.toContain(phrase);
  }
}

describe('AXIOM Snapshot // Interpretation Engine & Provenance', () => {
  it('evaluates a healthy profitable Indian equity and reconciles exactly with Terminal', () => {
    const reliance = getSeedTicker('RELIANCE.NS')!;
    const valuation = evaluateTicker(
      reliance,
      reliance.defaultAssumptions,
      reliance.defaultWacc,
      {},
    );
    const snap = adaptEquityToSnapshot(
      reliance,
      valuation,
      reliance.defaultAssumptions,
      reliance.defaultWacc,
      {},
    );

    expect(snap.kind).toBe('equity');
    expect(snap.valuation.status).toBe('valid');
    expect(snap.valuation.estimatedValue).toBeCloseTo(valuation.bridge.intrinsicPerShare, 6);
    expect(snap.valuation.differencePct).toBeCloseTo(valuation.upsidePct, 6);
    expect(snap.assessmentCards).toHaveLength(4);
    expect(snap.moneyBreakdown).not.toBeNull();
    expect(snap.moneyBreakdown?.headline).toContain('For every ₹100 in sales');
    expect(snap.trust.freshnessState).toBe('illustrative');
    expect(snap.summaryWordCount).toBeGreaterThanOrEqual(25);
    assertNoBannedLanguage(snap);
  });

  it('handles loss-making companies accurately without distorting profit per 100', () => {
    const base = getSeedTicker('RELIANCE.NS')!;
    const lossMaker: TickerProfile = {
      ...base,
      symbol: 'LOSSCO',
      name: 'LossCo Industries',
      ltmNetIncome: -12000,
      ltmEbit: -8000,
      ltmEbitda: -5000,
      historical: [
        { year: 'FY23', revenue: 50000, ebit: 1000, da: 1500, capex: 2000, nwcChange: 200, netIncome: 400, bookValue: 30000 },
        { year: 'FY24', revenue: 45000, ebit: -8000, da: 3000, capex: 4000, nwcChange: 500, netIncome: -12000, bookValue: 18000 },
      ],
    };
    const val = evaluateTicker(lossMaker, lossMaker.defaultAssumptions, lossMaker.defaultWacc, {});
    const snap = adaptEquityToSnapshot(
      lossMaker,
      val,
      lossMaker.defaultAssumptions,
      lossMaker.defaultWacc,
      {},
    );

    expect(snap.moneyBreakdown?.isLoss).toBe(true);
    expect(snap.moneyBreakdown?.headline).toContain('recorded a net loss');
    const profCard = snap.assessmentCards.find((c) => c.id === 'profitability');
    expect(profCard?.assessment).toBe('Operating at a loss');
    expect(snap.risks.some((r) => r.id === 'net-loss')).toBe(true);
    assertNoBannedLanguage(snap);
  });

  it('flags negative free cash flow in risks', () => {
    const base = getSeedTicker('AAPL')!;
    const negFcfTicker: TickerProfile = {
      ...base,
      isSeed: false,
      provenance: {
        quoteProvider: 'Yahoo Finance (yahoo-finance2)',
        isDelayed: true,
        retrievedAt: new Date().toISOString(),
        marketTimestamp: new Date().toISOString(),
      },
      historical: [
        { year: 'FY23', revenue: 100000, ebit: 12000, da: 2000, capex: 8000, nwcChange: 1000, netIncome: 8000, bookValue: 40000 },
        { year: 'FY24', revenue: 110000, ebit: 10000, da: 2000, capex: 22000, nwcChange: 3000, netIncome: 6500, bookValue: 45000 },
      ],
    };
    const val = evaluateTicker(negFcfTicker, negFcfTicker.defaultAssumptions, negFcfTicker.defaultWacc, {});
    const snap = adaptEquityToSnapshot(
      negFcfTicker,
      val,
      negFcfTicker.defaultAssumptions,
      negFcfTicker.defaultWacc,
      {},
    );
    expect(snap.risks.some((r) => r.id === 'neg-fcf')).toBe(true);
    expect(snap.trust.freshnessState).toBe('delayed');
  });

  it('handles zero revenue and missing financial data safely without division by zero', () => {
    const base = getSeedTicker('AAPL')!;
    const zeroRev: TickerProfile = {
      ...base,
      ltmRevenue: 0,
      ltmEbit: 0,
      ltmEbitda: 0,
      ltmNetIncome: 0,
      historical: [{ year: 'FY24', revenue: 0, ebit: 0, da: 0, capex: 0, nwcChange: 0, netIncome: 0, bookValue: 1000 }],
      provenance: {
        quoteProvider: 'Yahoo Finance (yahoo-finance2)',
        missingFields: ['annualStatements', 'businessSummary'],
        retrievedAt: new Date().toISOString(),
      },
    };
    const val = evaluateTicker(zeroRev, zeroRev.defaultAssumptions, zeroRev.defaultWacc, {});
    const snap = adaptEquityToSnapshot(
      zeroRev,
      val,
      zeroRev.defaultAssumptions,
      zeroRev.defaultWacc,
      {},
    );

    expect(snap.moneyBreakdown).toBeNull();
    expect(snap.valuation.status).toBe('suppressed');
    const growthCard = snap.assessmentCards.find((c) => c.id === 'growth');
    const profCard = snap.assessmentCards.find((c) => c.id === 'profitability');
    expect(growthCard?.assessment).toBe('Insufficient data');
    expect(profCard?.assessment).toBe('Insufficient data');
    expect(snap.trust.freshnessState).toBe('partial');
  });

  it('handles negative-to-positive earnings turnaround without misleading percentage math', () => {
    const growth = analyzeGrowthChange(300, -500);
    expect(growth.pct).toBeNull();
    expect(growth.transition).toBe('loss_to_profit');

    const base = getSeedTicker('AAPL')!;
    const turnaround: TickerProfile = {
      ...base,
      historical: [
        { year: 'FY23', revenue: 50000, ebit: -400, da: 500, capex: 600, nwcChange: 100, netIncome: -500, bookValue: 10000 },
        { year: 'FY24', revenue: 58000, ebit: 900, da: 500, capex: 600, nwcChange: 100, netIncome: 300, bookValue: 10300 },
      ],
    };
    const val = evaluateTicker(turnaround, turnaround.defaultAssumptions, turnaround.defaultWacc, {});
    const snap = adaptEquityToSnapshot(
      turnaround,
      val,
      turnaround.defaultAssumptions,
      turnaround.defaultWacc,
      {},
    );
    expect(snap.strengths.some((s) => s.id === 'earnings-turnaround')).toBe(true);
    expect(JSON.stringify(snap)).not.toContain('-160');
  });

  it('never compares quarterly rows directly against annual rows', () => {
    const pair = selectComparableAnnualPair([
      { year: 'FY23', revenue: 100, ebit: 10, da: 1, capex: 1, nwcChange: 0, netIncome: 8, bookValue: 50 },
      { year: 'FY24', revenue: 120, ebit: 12, da: 1, capex: 1, nwcChange: 0, netIncome: 10, bookValue: 60 },
      { year: 'Q1 2025', revenue: 32, ebit: 3, da: 0.3, capex: 0.3, nwcChange: 0, netIncome: 2.5, bookValue: 62 },
    ]);
    expect(pair).not.toBeNull();
    expect(pair?.current.year).toBe('FY24');
    expect(pair?.previous.year).toBe('FY23');
  });

  it('suppresses valuation when Gordon Growth >= WACC and flags custom assumptions', () => {
    const aapl = getSeedTicker('AAPL')!;
    const invalidAssumptions = {
      ...aapl.defaultAssumptions,
      useCustomWacc: true,
      waccOverride: 5.0,
      terminalGrowth: 5.5,
    };
    const val = evaluateTicker(aapl, invalidAssumptions, aapl.defaultWacc, {});
    const snap = adaptEquityToSnapshot(aapl, val, invalidAssumptions, aapl.defaultWacc, {});

    expect(snap.valuation.status).toBe('suppressed');
    expect(snap.valuation.hasCustomAssumptions).toBe(true);
    expect(snap.valuation.estimatedValue).toBeNull();
  });

  it('routes Banks/NBFCs to Residual Income and omits corporate sales breakdown', () => {
    const hdfc = getSeedTicker('HDFCBANK.NS')!;
    const val = evaluateTicker(hdfc, hdfc.defaultAssumptions, hdfc.defaultWacc, {});
    const snap = adaptEquityToSnapshot(hdfc, val, hdfc.defaultAssumptions, hdfc.defaultWacc, {});

    expect(snap.category).toBe('bank_nbfc');
    expect(snap.moneyBreakdown).toBeNull();
    expect(snap.bankNotice).toContain('deposits as raw material');
    expect(snap.valuation.methodologyLabel).toContain('Residual Income');
    expect(snap.risks.some((r) => r.id === 'bank-credit-data-gap')).toBe(true);
    assertNoBannedLanguage(snap);
  });

  it('formats global currencies properly (JPY and USD) in money breakdown', () => {
    const honda = getSeedTicker('7267.T')!;
    const val = evaluateTicker(honda, honda.defaultAssumptions, honda.defaultWacc, {});
    const snap = adaptEquityToSnapshot(honda, val, honda.defaultAssumptions, honda.defaultWacc, {});

    expect(snap.currencySymbol).toBe('¥');
    expect(snap.moneyBreakdown?.headline).toContain('¥100');
  });

  it('marks ETFs in equity workspace as non-applicable for corporate DCF', () => {
    const base = getSeedTicker('AAPL')!;
    const etfTicker: TickerProfile = { ...base, symbol: 'QQQ', quoteType: 'ETF', sector: 'ETF' };
    const val = evaluateTicker(etfTicker, etfTicker.defaultAssumptions, etfTicker.defaultWacc, {});
    const snap = adaptEquityToSnapshot(etfTicker, val, etfTicker.defaultAssumptions, etfTicker.defaultWacc, {});

    expect(snap.category).toBe('etf');
    expect(snap.valuation.status).toBe('not_applicable');
    expect(snap.assessmentCards).toHaveLength(0);
    expect(snap.moneyBreakdown).toBeNull();
  });

  it('handles Mutual Funds with complete and incomplete histories and documents missing fields', () => {
    const ppfas = getSeedMutualFund('AMFI:122639')!;
    const sip = defaultSipAssumptions(ppfas);
    const proj = evaluateSipProjection(ppfas, sip);
    const snap = adaptFundToSnapshot(ppfas, sip, proj);

    expect(snap.growthIllustration.available).toBe(true);
    expect(snap.futureDataRequirements.length).toBeGreaterThanOrEqual(4);
    expect(snap.rawProjection.finalCorpus).toBe(proj.finalCorpus);

    const incompleteFund: MutualFundProfile = {
      ...ppfas,
      cagr1Y: null,
      cagr3Y: null,
      cagr5Y: null,
      history: [
        { date: '2026-10-01', nav: 10.0 },
        { date: '2026-12-01', nav: 10.4 },
      ],
    };
    const incompleteSnap = adaptFundToSnapshot(
      incompleteFund,
      sip,
      evaluateSipProjection(incompleteFund, sip),
    );
    expect(incompleteSnap.growthIllustration.available).toBe(false);
    expect(incompleteSnap.performance.every((p) => p.formatted === 'Insufficient history')).toBe(true);
    assertNoBannedLanguage(incompleteSnap);
  });

  it('handles Crypto without max supply as uncapped (never 0) and labels hypothetical scenarios', () => {
    const eth = getSeedCrypto('ETH-USD')!;
    const assump = defaultCryptoAssumptions(eth);
    const val = evaluateCryptoScenario(eth, assump);
    const snap = adaptCryptoToSnapshot(eth, assump, val);

    const maxMetric = snap.keyMetrics.find((m) => m.id === 'max-supply');
    expect(maxMetric?.value).toBe('Uncapped / Not set');
    expect(maxMetric?.value).not.toBe('0');
    expect(snap.scenarios).toHaveLength(3);
    expect(snap.trust.methodology.toLowerCase()).toContain('hypothetical');
    assertNoBannedLanguage(snap);
  });

  it('classifies stale, fallback, delayed, and live freshness states accurately', () => {
    const staleDate = new Date(Date.now() - 10 * 86_400_000).toISOString();
    expect(
      resolveFreshnessState({
        isSeed: false,
        provenance: { quoteProvider: 'Yahoo', retrievedAt: staleDate },
      }).state,
    ).toBe('stale');

    expect(
      resolveFreshnessState({
        isSeed: false,
        provenance: { quoteProvider: 'Fallback', isFallback: true },
      }).state,
    ).toBe('illustrative');

    expect(
      resolveFreshnessState({
        isSeed: false,
        provenance: {
          quoteProvider: 'Yahoo',
          isDelayed: true,
          retrievedAt: new Date().toISOString(),
        },
      }).state,
    ).toBe('delayed');
  });

  it('preserves share URL experience mode for Snapshot vs legacy Terminal deep links', () => {
    // Legacy URL without view param stays Terminal
    const legacy = parseShareUrl('?t=RELIANCE.NS&g=11.5&m=16.0&tg=4.5&wacc=10.8');
    expect(legacy?.experience).toBe('terminal');
    expect(legacy?.symbol).toBe('RELIANCE.NS');
    expect(legacy?.assumptionsPatch?.revenueGrowth).toBe(11.5);

    // Snapshot share URL opens directly in Snapshot with preserved settings
    const aapl = getSeedTicker('AAPL')!;
    const snapshotUrl = buildShareUrl('AAPL', aapl.defaultAssumptions, 8.9, aapl.defaultWacc, false, 'snapshot');
    const parsedSnap = parseShareUrl(new URL(snapshotUrl).search);
    expect(parsedSnap?.experience).toBe('snapshot');
    expect(parsedSnap?.symbol).toBe('AAPL');

    const btc = getSeedCrypto('BTC-USD')!;
    const cryptoSnapUrl = buildCryptoShareUrl('BTC-USD', defaultCryptoAssumptions(btc), 'snapshot');
    const parsedCrypto = parseShareUrl(new URL(cryptoSnapUrl).search);
    expect(parsedCrypto?.experience).toBe('snapshot');
    expect(parsedCrypto?.workspace).toBe('crypto');
  });

  it('defaults first-time visitors to Snapshot and preserves existing Terminal users', () => {
    const store = new Map<string, string>();
    const prevStorage = (globalThis as Record<string, unknown>).localStorage;
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    };

    try {
      // 1. Empty storage => first-time visitor lands in Snapshot empty state
      const fresh = loadGlobalPrefs();
      expect(fresh.experienceMode).toBe('snapshot');
      expect(fresh.snapshotHasSelection).toBe(false);

      // 2. Prior watchlist key without experienceMode => existing Terminal user
      store.set('axiom_watchlist_in', JSON.stringify({ activeSymbol: 'TCS.NS' }));
      const existing = loadGlobalPrefs();
      expect(existing.experienceMode).toBe('terminal');
      expect(existing.snapshotHasSelection).toBe(true);

      // 3. Explicit saved experienceMode => respected
      store.set(
        'axiom_dcf_terminal_v1',
        JSON.stringify({ theme: 'dark', experienceMode: 'snapshot' }),
      );
      const explicit = loadGlobalPrefs();
      expect(explicit.experienceMode).toBe('snapshot');
      expect(explicit.theme).toBe('dark');
    } finally {
      (globalThis as Record<string, unknown>).localStorage = prevStorage;
    }
  });
});
