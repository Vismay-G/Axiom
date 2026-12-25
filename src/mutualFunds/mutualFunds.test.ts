import { describe, expect, it } from 'vitest';
import {
  compareDirectVsRegularHistorical,
  computeExpenseDrag,
  computeHistoricalSipAnalysis,
  computeLookThroughExposure,
  computeMfPerformanceAndRisk,
  computeOverlapMatrix,
  computePairwiseOverlap,
  computeRollingReturns,
  diffPortfolioSnapshots,
  filterSnapshotsPointInTime,
  findSchemeVariants,
  formatAumFromCrores,
  formatDdMmmYyyy,
  formatInrCompact,
  formatNav,
  formatPp,
  isNavDateSynchronized,
  normalizeSchemeFamilyKey,
  sanitizeDisplayName,
  buildCanonicalSecurityId,
  classifyOptionType,
  classifyPlanType,
  type MfHoldingItem,
  type MfPortfolioSnapshot,
  type MfSchemeMaster,
} from './index';

function makeHolding(
  name: string,
  isin: string | null,
  weightPct: number,
  opts?: Partial<MfHoldingItem>,
): MfHoldingItem {
  const { canonicalId, valid, cleanIsin } = buildCanonicalSecurityId({
    isin,
    resolvedSymbol: opts?.resolvedSymbol ?? null,
    instrumentName: name,
    assetClass: opts?.assetClass || 'Domestic equity',
  });
  return {
    id: `${canonicalId}-${weightPct}`,
    instrumentName: name,
    issuer: opts?.issuer || name,
    isin: cleanIsin,
    validIsin: valid,
    canonicalId,
    resolvedSymbol: opts?.resolvedSymbol ?? null,
    exchange: opts?.exchange ?? 'NSE',
    assetClass: opts?.assetClass || 'Domestic equity',
    industry: opts?.industry ?? null,
    sector: opts?.sector || 'Financial Services',
    country: opts?.country || 'India',
    currency: opts?.currency || 'INR',
    quantity: opts?.quantity ?? 1000,
    marketValue: opts?.marketValue ?? weightPct * 1000,
    weightPct,
    rating: opts?.rating ?? null,
    maturity: opts?.maturity ?? null,
    marketCapBucket: opts?.marketCapBucket || 'Large Cap',
    isDerivative: opts?.isDerivative ?? false,
    isCashEquivalent: opts?.isCashEquivalent ?? false,
    isNestedFund: opts?.isNestedFund ?? false,
    nestedSchemeFamilyKey: opts?.nestedSchemeFamilyKey ?? null,
    resolutionConfidence: valid ? 'verified_isin' : 'unresolved',
  };
}

function makeSnapshot(
  familyKey: string,
  name: string,
  date: string,
  holdings: MfHoldingItem[],
  opts?: Partial<MfPortfolioSnapshot>,
): MfPortfolioSnapshot {
  const detectedWeight = holdings.reduce((s, h) => s + h.weightPct, 0);
  const detectedVal = holdings.reduce((s, h) => s + h.marketValue, 0);
  return {
    id: `${familyKey}::${date}`,
    schemeFamilyKey: familyKey,
    schemeName: name,
    snapshotDate: date,
    publicationDate: opts?.publicationDate ?? null,
    retrievedAt: '2026-12-25T00:00:00Z',
    currency: 'INR',
    sourceName: 'Synthetic Regression Fixture',
    sourceFormat: 'fixture',
    sourceReference: 'unit-test',
    publishedTotalValue: opts?.publishedTotalValue ?? detectedVal,
    detectedTotalValue: detectedVal,
    reconciliationDiff: 0,
    reconciliationTolerance: 0.01,
    isReconciled: true,
    publishedWeightTotalPct: opts?.publishedWeightTotalPct ?? detectedWeight,
    detectedWeightTotalPct: opts?.detectedWeightTotalPct ?? detectedWeight,
    resolvedWeightPct: detectedWeight,
    unresolvedWeightPct: Math.max(0, 100 - detectedWeight),
    cashWeightPct: holdings.filter((h) => h.isCashEquivalent).reduce((s, h) => s + h.weightPct, 0),
    derivativeNotionalTotal: 0,
    holdings,
    warnings: [],
  };
}

// Verified valid Indian ISINs
const ISIN_HDFC = 'INE040A01034';
const ISIN_RELIANCE = 'INE002A01018';
const ISIN_ITC = 'INE154A01025';
const ISIN_INFY = 'INE009A01021';
const ISIN_TCS = 'INE467B01029';
const ISIN_ICICI = 'INE090A01021';

describe('AXIOM v3.8.0 Mandatory Financial Regression Tests', () => {
  it('Test 1 — Identical fund overlap equals 100%', () => {
    const a = makeSnapshot('fam::a', 'Fund A', '2026-10-31', [
      makeHolding('HDFC Bank', ISIN_HDFC, 50),
      makeHolding('Reliance Industries', ISIN_RELIANCE, 30, { sector: 'Energy' }),
      makeHolding('ITC', ISIN_ITC, 20, { sector: 'Consumer Staples' }),
    ]);
    const b = makeSnapshot('fam::b', 'Fund B', '2026-10-31', [
      makeHolding('HDFC Bank', ISIN_HDFC, 50),
      makeHolding('Reliance Industries', ISIN_RELIANCE, 30, { sector: 'Energy' }),
      makeHolding('ITC', ISIN_ITC, 20, { sector: 'Consumer Staples' }),
    ]);
    const res = computePairwiseOverlap(a, b);
    expect(res.weightedOverlapPct).toBeCloseTo(100, 6);
    expect(res.sharedCount).toBe(3);
    expect(res.jaccardSimilarityPct).toBeCloseTo(100, 6);
  });

  it('Test 2 — Partial overlap yields 50% weighted overlap, 2 shared, 50% Jaccard', () => {
    const a = makeSnapshot('fam::a', 'Fund A', '2026-10-31', [
      makeHolding('HDFC Bank', ISIN_HDFC, 40),
      makeHolding('Reliance Industries', ISIN_RELIANCE, 35, { sector: 'Energy' }),
      makeHolding('ITC', ISIN_ITC, 25, { sector: 'Consumer Staples' }),
    ]);
    const b = makeSnapshot('fam::b', 'Fund B', '2026-10-31', [
      makeHolding('HDFC Bank', ISIN_HDFC, 20),
      makeHolding('Reliance Industries', ISIN_RELIANCE, 30, { sector: 'Energy' }),
      makeHolding('Infosys', ISIN_INFY, 50, { sector: 'Technology' }),
    ]);
    const res = computePairwiseOverlap(a, b);
    expect(res.weightedOverlapPct).toBeCloseTo(50, 6);
    expect(res.sharedCount).toBe(2);
    expect(res.uniqueACount).toBe(1);
    expect(res.uniqueBCount).toBe(1);
    expect(res.jaccardSimilarityPct).toBeCloseTo(50, 6);
  });

  it('Test 3 — Disjoint fully disclosed portfolios yield 0% overlap', () => {
    const a = makeSnapshot('fam::a', 'Fund A', '2026-10-31', [
      makeHolding('HDFC Bank', ISIN_HDFC, 60),
      makeHolding('Reliance Industries', ISIN_RELIANCE, 40, { sector: 'Energy' }),
    ]);
    const b = makeSnapshot('fam::b', 'Fund B', '2026-10-31', [
      makeHolding('Infosys', ISIN_INFY, 55, { sector: 'Technology' }),
      makeHolding('TCS', ISIN_TCS, 45, { sector: 'Technology' }),
    ]);
    const res = computePairwiseOverlap(a, b);
    expect(res.weightedOverlapPct).toBe(0);
    expect(res.sharedCount).toBe(0);
    expect(res.jaccardSimilarityPct).toBe(0);
    expect(res.possibleAdditionalOverlapPct).toBe(0);
  });

  it('Test 4 — Look-through exposure matches exact ₹73,000 / 24.3333% HDFC Bank example', () => {
    const snaps: MfPortfolioSnapshot[] = [
      makeSnapshot('fam::a', 'Fund A', '2026-10-31', [
        makeHolding('HDFC Bank', ISIN_HDFC, 7),
        makeHolding('Other A', ISIN_INFY, 93, { sector: 'Technology' }),
      ]),
      makeSnapshot('fam::b', 'Fund B', '2026-10-31', [
        makeHolding('HDFC Bank', ISIN_HDFC, 12),
        makeHolding('Other B', ISIN_TCS, 88, { sector: 'Technology' }),
      ]),
      makeSnapshot('fam::c', 'Fund C', '2026-10-31', [
        makeHolding('HDFC Bank', ISIN_HDFC, 8),
        makeHolding('Other C', ISIN_RELIANCE, 92, { sector: 'Energy' }),
      ]),
    ];

    const res = computeLookThroughExposure(
      [
        {
          id: 'dir-hdfc',
          name: 'HDFC Bank',
          asset: 'Indian',
          symbol: 'HDFCBANK.NS',
          isin: ISIN_HDFC,
          sector: 'Financial Services',
          currency: 'INR',
          marketValue: 50000,
          isFundOrEtf: false,
        },
        {
          id: 'mf-a',
          name: 'Fund A',
          asset: 'Fund',
          symbol: 'AMFI:100001',
          currency: 'INR',
          marketValue: 100000,
          isFundOrEtf: true,
          schemeFamilyKey: 'fam::a',
        },
        {
          id: 'mf-b',
          name: 'Fund B',
          asset: 'Fund',
          symbol: 'AMFI:100002',
          currency: 'INR',
          marketValue: 100000,
          isFundOrEtf: true,
          schemeFamilyKey: 'fam::b',
        },
        {
          id: 'mf-c',
          name: 'Fund C',
          asset: 'Fund',
          symbol: 'AMFI:100003',
          currency: 'INR',
          marketValue: 50000,
          isFundOrEtf: true,
          schemeFamilyKey: 'fam::c',
        },
      ],
      snaps,
      { valuationDate: '2026-11-15' },
    );

    const hdfc = res.rows.find((r) => r.isin === ISIN_HDFC)!;
    expect(hdfc).toBeDefined();
    expect(hdfc.directValue).toBeCloseTo(50000, 4);
    expect(hdfc.indirectValue).toBeCloseTo(23000, 4);
    expect(hdfc.totalValue).toBeCloseTo(73000, 4);
    expect(hdfc.directWeightPct).toBeCloseTo(16.6667, 3);
    expect(hdfc.effectiveWeightPct).toBeCloseTo(24.3333, 3);
    expect(res.totalPortfolioValue).toBeCloseTo(300000, 4);
    expect(res.reconciledTotalValue).toBeCloseTo(300000, 4);
    expect(res.reconciliationDiff).toBeLessThan(0.01);
  });

  it('Test 5 — Nested fund-of-funds recursive exposure yields ₹3,000 for Company C', () => {
    const snaps: MfPortfolioSnapshot[] = [
      makeSnapshot('fam::fof', 'Fund A', '2026-10-31', [
        makeHolding('ETF B', null, 30, {
          assetClass: 'ETF',
          isNestedFund: true,
          nestedSchemeFamilyKey: 'fam::etfb',
        }),
        makeHolding('Cash Reserve', null, 70, { assetClass: 'Cash', isCashEquivalent: true }),
      ]),
      makeSnapshot('fam::etfb', 'ETF B', '2026-10-31', [
        makeHolding('Company C', ISIN_ICICI, 10),
        makeHolding('Other Stocks', ISIN_INFY, 90),
      ]),
    ];

    const res = computeLookThroughExposure(
      [
        {
          id: 'p1',
          name: 'Fund A',
          asset: 'Fund',
          symbol: 'AMFI:200001',
          currency: 'INR',
          marketValue: 100000,
          isFundOrEtf: true,
          schemeFamilyKey: 'fam::fof',
        },
      ],
      snaps,
    );

    const companyC = res.rows.find((r) => r.isin === ISIN_ICICI)!;
    expect(companyC.indirectValue).toBeCloseTo(3000, 4);
    expect(companyC.effectiveWeightPct).toBeCloseTo(3, 4);
    expect(companyC.sources[0].path).toEqual(['Fund A', 'ETF B']);
    expect(res.reconciledTotalValue).toBeCloseTo(100000, 4);
  });

  it('Test 6 — Missing disclosure coverage retains ₹20,000 unresolved without normalizing to 100%', () => {
    const partialSnap = makeSnapshot('fam::partial', 'Partial Fund', '2026-10-31', [
      makeHolding('HDFC Bank', ISIN_HDFC, 80),
    ]);
    const res = computeLookThroughExposure(
      [
        {
          id: 'pf',
          name: 'Partial Fund',
          asset: 'Fund',
          symbol: 'AMFI:300001',
          currency: 'INR',
          marketValue: 100000,
          isFundOrEtf: true,
          schemeFamilyKey: 'fam::partial',
        },
      ],
      [partialSnap],
    );
    expect(res.coveredValue).toBeCloseTo(80000, 4);
    expect(res.uncoveredValue).toBeCloseTo(20000, 4);
    expect(res.reconciledTotalValue).toBeCloseTo(100000, 4);
    const hdfc = res.rows.find((r) => r.isin === ISIN_HDFC)!;
    expect(hdfc.totalValue).toBeCloseTo(80000, 4);
    expect(hdfc.effectiveWeightPct).toBeCloseTo(80, 4);
  });

  it('Test 7 — SIP calculation produces exactly 190 units, ₹5,700 value, ₹2,700 profit', () => {
    const res = computeHistoricalSipAnalysis({
      navPoints: [
        { date: '2026-01-01', nav: 10 },
        { date: '2026-02-01', nav: 20 },
        { date: '2026-03-01', nav: 25 },
        { date: '2026-04-01', nav: 30 },
      ],
      startDate: '2026-01-01',
      endDate: '2026-03-01',
      frequency: 'Monthly',
      sipAmount: 1000,
      stampDutyPct: 0,
    });
    // Using final NAV ₹30 as valuation date
    const resWithFinal = computeHistoricalSipAnalysis({
      navPoints: [
        { date: '2026-01-01', nav: 10 },
        { date: '2026-02-01', nav: 20 },
        { date: '2026-03-01', nav: 25 },
        { date: '2026-03-15', nav: 30 },
      ],
      startDate: '2026-01-01',
      endDate: '2026-03-15',
      frequency: 'Monthly',
      sipAmount: 1000,
      stampDutyPct: 0,
    });
    expect(res.totalInstallments).toBe(3);
    expect(resWithFinal.totalInstallments).toBe(3);
    expect(resWithFinal.unitsAccumulated).toBeCloseTo(190, 6);
    expect(resWithFinal.totalInvested).toBeCloseTo(3000, 6);
    expect(resWithFinal.latestNav).toBe(30);
    expect(resWithFinal.currentValue).toBeCloseTo(5700, 6);
    expect(resWithFinal.absoluteProfit).toBeCloseTo(2700, 6);
  });

  it('Test 8 — Direct vs Regular uses independent NAV histories without double-counting TER', () => {
    const directNavs = [
      { date: '2024-01-01', nav: 100 },
      { date: '2025-01-01', nav: 112 },
      { date: '2026-01-01', nav: 125.44 },
    ];
    const regularNavs = [
      { date: '2024-01-01', nav: 100 },
      { date: '2025-01-01', nav: 111 },
      { date: '2026-01-01', nav: 123.21 },
    ];
    const res = compareDirectVsRegularHistorical({
      directScheme: { id: 'D', name: 'Direct', latestNav: 125.44, navDate: '2026-01-01', terPct: 0.6 },
      regularScheme: { id: 'R', name: 'Regular', latestNav: 123.21, navDate: '2026-01-01', terPct: 1.5 },
      directNavPoints: directNavs,
      regularNavPoints: regularNavs,
      initialInvestment: 100000,
      monthlySip: 0,
    });
    // Exact net NAV return with zero double deduction of TER
    expect(res.directFinalValue).toBeCloseTo(125440, 2);
    expect(res.regularFinalValue).toBeCloseTo(123210, 2);
    expect(res.wealthDifference).toBeCloseTo(2230, 2);
    expect(res.cagrDiffPp).toBeCloseTo(1, 1);
  });

  it('Test 9 — Expense impact: ₹1,00,000 @ 10% gross, 0% TER for 1Y = ₹1,10,000; higher TER lowers wealth', () => {
    const zeroTer = computeExpenseDrag({
      initialInvestment: 100000,
      monthlySip: 0,
      annualStepUpPct: 0,
      grossAnnualReturnPct: 10,
      directTerPct: 0,
      regularTerPct: 1,
      horizonYears: 1,
      contributionTiming: 'end',
    });
    expect(zeroTer.grossFinalValue).toBeCloseTo(110000, 4);
    expect(zeroTer.directFinalValue).toBeCloseTo(110000, 4);
    expect(zeroTer.regularFinalValue).toBeLessThan(zeroTer.directFinalValue);
    expect(zeroTer.wealthDifference).toBeGreaterThan(0);
  });

  it('Test 10 — Monthly holdings change reports +2 pp and does NOT treat unchanged qty as purchase', () => {
    const prev = makeSnapshot('fam::m', 'Monthly Fund', '2026-09-30', [
      makeHolding('HDFC Bank', ISIN_HDFC, 8, { quantity: 1000 }),
    ]);
    const curr = makeSnapshot('fam::m', 'Monthly Fund', '2026-10-31', [
      makeHolding('HDFC Bank', ISIN_HDFC, 10, { quantity: 1000 }),
    ]);
    const diff = diffPortfolioSnapshots(prev, curr);
    const chg = diff.allChanges[0];
    expect(chg.weightChangePp).toBeCloseTo(2, 6);
    expect(chg.qtyChange).toBe(0);
    expect(chg.status).toBe('Weight Changed Only');
    expect(diff.qtyIncreases).toHaveLength(0);
    expect(chg.attributionNote).toMatch(/NOT confirmed buying/i);
  });
});

describe('Additional Edge-Case & Guardrail Tests', () => {
  it('separates Direct/Regular and Growth/IDCW identities safely', () => {
    expect(classifyPlanType('Direct Plan', 'Parag Parikh Flexi Cap Fund')).toBe('Direct');
    expect(classifyPlanType('Regular Plan', 'Parag Parikh Flexi Cap Fund')).toBe('Regular');
    expect(classifyOptionType('Growth', 'Fund')).toBe('Growth');
    expect(classifyOptionType('IDCW Payout', 'Fund')).toBe('IDCW Payout');
    expect(classifyOptionType('IDCW Reinvestment', 'Fund')).toBe('IDCW Reinvestment');

    const famMid = normalizeSchemeFamilyKey('HDFC Mutual Fund', 'HDFC Mid Cap Fund', 'Mid Cap');
    const famLargeMid = normalizeSchemeFamilyKey('HDFC Mutual Fund', 'HDFC Large & Mid Cap Fund', 'Large & Mid Cap');
    expect(famMid).not.toBe(famLargeMid);

    const mockDirect: MfSchemeMaster = {
      id: 'AMFI:1', schemeCode: '1', schemeName: 'Test Fund - Direct - Growth', displayName: 'Test Fund',
      amc: 'Test AMC', isinGrowth: ISIN_HDFC, isinReinvest: null, schemeFamilyKey: 'test::fund',
      plan: 'Direct', option: 'Growth', broadCategory: 'Equity', category: 'Equity', subcategory: 'Flexi Cap',
      structure: 'Open-Ended', inceptionDate: null, status: 'Active', benchmark: null, fundManager: null,
      aumCrores: null, expenseRatioPct: null, exitLoad: null, minLumpSum: null, minSip: null,
      riskometer: null, lockInPeriod: null, latestNav: 100, navDate: '2026-12-24', currency: 'INR',
      currencySymbol: '₹', source: 'amfi', lastUpdated: '2026-12-25',
    };
    const mockRegular: MfSchemeMaster = { ...mockDirect, id: 'AMFI:2', schemeCode: '2', plan: 'Regular', latestNav: 92 };
    const variants = findSchemeVariants([mockDirect, mockRegular], mockDirect);
    expect(variants.pairedRegular?.id).toBe('AMFI:2');
  });

  it('prevents infinite recursion on nested fund cycles', () => {
    const snaps: MfPortfolioSnapshot[] = [
      makeSnapshot('fam::x', 'Fund X', '2026-10-31', [
        makeHolding('Fund Y', null, 100, { assetClass: 'Mutual fund units', isNestedFund: true, nestedSchemeFamilyKey: 'fam::y' }),
      ]),
      makeSnapshot('fam::y', 'Fund Y', '2026-10-31', [
        makeHolding('Fund X', null, 100, { assetClass: 'Mutual fund units', isNestedFund: true, nestedSchemeFamilyKey: 'fam::x' }),
      ]),
    ];
    const res = computeLookThroughExposure(
      [{ id: 'p', name: 'Fund X', asset: 'Fund', symbol: 'AMFI:1', currency: 'INR', marketValue: 50000, isFundOrEtf: true, schemeFamilyKey: 'fam::x' }],
      snaps,
    );
    expect(res.cyclesDetected.length).toBeGreaterThan(0);
    expect(res.reconciledTotalValue).toBeCloseTo(50000, 4);
  });

  it('isolates future AMC disclosures during Time Travel historical replay', () => {
    const oldSnap = makeSnapshot('fam::t', 'Fund T', '2026-06-30', [makeHolding('HDFC Bank', ISIN_HDFC, 100)], {
      publicationDate: '2026-07-10',
    });
    const futureSnap = makeSnapshot('fam::t', 'Fund T', '2026-10-31', [makeHolding('Infosys', ISIN_INFY, 100)], {
      publicationDate: '2026-11-10',
    });
    const visible = filterSnapshotsPointInTime([oldSnap, futureSnap], '2026-09-01');
    expect(visible.map((s) => s.snapshotDate)).toEqual(['2026-06-30']);

    // Unknown publicationDate applies conservative +15 day lag rule
    const unknownPub = makeSnapshot('fam::u', 'Fund U', '2026-08-31', [], { publicationDate: null });
    expect(filterSnapshotsPointInTime([unknownPub], '2026-09-10')).toHaveLength(0);
    expect(filterSnapshotsPointInTime([unknownPub], '2026-09-20')).toHaveLength(1);
  });

  it('detects snapshot date mismatches and invalid ISIN checksums cleanly', () => {
    const a = makeSnapshot('fam::1', 'Fund 1', '2026-08-31', [makeHolding('HDFC Bank', ISIN_HDFC, 50)]);
    const b = makeSnapshot('fam::2', 'Fund 2', '2026-10-31', [makeHolding('HDFC Bank', ISIN_HDFC, 50)]);
    const ov = computePairwiseOverlap(a, b);
    expect(ov.dateMismatchDays).toBeGreaterThan(30);
    expect(ov.warnings.some((w) => /mismatch/i.test(w))).toBe(true);
    expect(ov.possibleAdditionalOverlapPct).toBeGreaterThan(0);

    const invalid = buildCanonicalSecurityId({
      isin: 'INE040A01033', // bad checksum
      instrumentName: 'Mystery Security',
      assetClass: 'Domestic equity',
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.canonicalId.startsWith('NAME:')).toBe(true);
  });

  it('computes matrix overlap, rolling returns, performance, and formatting correctly', () => {
    const a = makeSnapshot('fam::a', 'A', '2026-10-31', [makeHolding('HDFC', ISIN_HDFC, 100)]);
    const b = makeSnapshot('fam::b', 'B', '2026-10-31', [makeHolding('HDFC', ISIN_HDFC, 40), makeHolding('ITC', ISIN_ITC, 60)]);
    const mat = computeOverlapMatrix([a, b]);
    expect(mat.matrix[0][0]).toBeNull();
    expect(mat.matrix[0][1]?.weightedOverlapPct).toBeCloseTo(40, 4);

    // Build 3Y monthly NAV series with realistic alternating monthly returns
    let cur = 100;
    const navs = Array.from({ length: 37 }, (_, i) => {
      const y = 2023 + Math.floor(i / 12);
      const m = String((i % 12) + 1).padStart(2, '0');
      if (i > 0) cur *= 1 + (i % 2 === 0 ? 0.02 : 0.005);
      return { date: `${y}-${m}-01`, nav: cur };
    });
    const perf = computeMfPerformanceAndRisk(navs, navs.map((p) => ({ date: p.date, value: p.nav * 10 })));
    expect(perf.absoluteReturnPct).toBeGreaterThan(40);
    expect(perf.riskMetrics?.beta).toBeCloseTo(1, 6);

    const rolling = computeRollingReturns(navs, 12, 0);
    expect(rolling.observationCount).toBeGreaterThan(10);
    expect(rolling.positivePct).toBe(100);

    expect(isNavDateSynchronized('2026-12-24', '2026-12-24').synced).toBe(true);
    expect(isNavDateSynchronized('2026-12-24', '2026-12-25').synced).toBe(false);
    expect(sanitizeDisplayName('122639', '122639')).toContain('Ref #122639');
    expect(formatNav(95.6431)).toBe('₹95.6431');
    expect(formatInrCompact(1467845325000)).toContain('Cr');
    expect(formatAumFromCrores(null)).toBe('Unavailable');
    expect(formatPp(2)).toBe('+2.00 pp');
    expect(formatDdMmmYyyy('2026-10-31')).toBe('31 Oct 2026');
  });
});
