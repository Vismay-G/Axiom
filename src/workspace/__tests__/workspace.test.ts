import { describe, expect, it } from 'vitest';
import { SEED_INDIAN_TICKERS } from '../../data/seedTickers';
import { evaluateTicker } from '../../engine/valuation';
import { buildWorkspaceBackup, parseWorkspaceBackup } from '../backup';
import {
  formatCompactSupply,
  formatNavValue,
  formatRawInrMarketCap,
  formatScaledMarketCap,
  formatSignedPriceChange,
  humanizeFieldKey,
} from '../financialFormat';
import {
  clampInspectorWidth,
  clampSecondaryWidth,
  createDefaultWorkspacePrefs,
  LAYOUT_PRESETS,
} from '../layout';
import { formatShortcut } from '../platform';
import { runResidualIncomeModel } from '../../engine/residualIncome';
import { computePeerTableStats } from '../../engine/peers';
import {
  BUILT_IN_NOTE_TEMPLATES,
  createNoteFolder,
  createResearchNote,
  duplicateResearchNote,
  extractMentionedSymbols,
  noteToMarkdown,
  restoreNoteRevision,
  sanitizeNoteHtml,
  searchNotes,
  updateNoteWithRevision,
} from '../notes';
import {
  appendActivityDeduped,
  appendModelVersion,
  compareTwoModels,
  createActivityEvent,
  createEmptyResearchProfile,
  createSavedValuationModel,
  researchProfilesToCalendarEvents,
} from '../research';
import {
  createSmartWatchlistFromTemplate,
  evaluateSmartWatchlist,
  SMART_WATCHLIST_TEMPLATES,
} from '../smartWatchlists';
import {
  computeSelectionStats,
  computeTwoDateReturn,
  formatSelectionAsCsv,
  formatSelectionAsTsv,
  isCellInSelection,
} from '../tableUtils';
import type { SmartEvaluatedCandidate } from '../types';
import {
  addInstrumentToWatchlist,
  createWatchlist,
  deleteWatchlist,
  duplicateWatchlist,
  exportWatchlistJson,
  getWatchlistNavigationContext,
  migrateLegacyWatchlists,
  moveInstrumentBetweenWatchlists,
  parseWatchlistImport,
  removeInstrumentFromWatchlist,
  renameWatchlist,
  reorderInstrumentInWatchlist,
} from '../watchlists';

const sampleCandidates: SmartEvaluatedCandidate[] = [
  {
    id: 'HDFCBANK.NS',
    symbol: 'HDFCBANK.NS',
    name: 'HDFC Bank',
    assetClass: 'indian_stocks',
    exchange: 'NSE',
    sector: 'Financial Services',
    industry: 'Banks',
    country: 'IN',
    spotPrice: 1700,
    currencySymbol: '₹',
    dayChangePct: 1.24,
    weeklyReturnPct: 2.1,
    monthlyReturnPct: 4.5,
    marketCap: 1300000,
    peRatio: 18.2,
    pbRatio: 2.7,
    roePct: 16.8,
    rocePct: null,
    debtToEquity: null,
    dividendYieldPct: 1.2,
    savedFairValue: 1950,
    priceVsFairValuePct: -12.82,
    distFrom52wHighPct: -4.2,
    distFrom52wLowPct: 18.4,
    relativeVolume: 1.8,
    activityScore: 72,
    sentimentScore: 35,
    upcomingEarningsDays: 7,
    upcomingDividendDays: 20,
    conviction: 4,
    researchStatus: 'Researching',
    inPortfolio: true,
    isFavorite: true,
    watchlistIds: ['wl1'],
    isRecentlyViewed: true,
    dataSourceLabel: 'Test Fixture',
  },
  {
    id: 'MISSING.NS',
    symbol: 'MISSING.NS',
    name: 'Missing Metrics Co',
    assetClass: 'indian_stocks',
    exchange: 'NSE',
    sector: 'Industrials',
    country: 'IN',
    spotPrice: 100,
    currencySymbol: '₹',
    dayChangePct: -1.5,
    weeklyReturnPct: null,
    monthlyReturnPct: null,
    marketCap: null,
    peRatio: null,
    pbRatio: null,
    roePct: null,
    rocePct: null,
    debtToEquity: null,
    dividendYieldPct: null,
    savedFairValue: null,
    priceVsFairValuePct: null,
    distFrom52wHighPct: null,
    distFrom52wLowPct: null,
    relativeVolume: null,
    activityScore: null,
    sentimentScore: null,
    upcomingEarningsDays: null,
    upcomingDividendDays: null,
    conviction: null,
    researchStatus: 'Unreviewed',
    inPortfolio: false,
    isFavorite: false,
    watchlistIds: [],
    isRecentlyViewed: false,
    dataSourceLabel: 'Test Fixture',
  },
];

describe('Custom Watchlists & Migration', () => {
  it('migrates legacy asset lists and deduplicates instruments', () => {
    const state = migrateLegacyWatchlists({
      inItems: [
        { id: 'RELIANCE.NS', symbol: 'RELIANCE.NS', name: 'Reliance', assetClass: 'indian_stocks', addedAt: '2026-01-01' },
        { id: 'reliance.ns', symbol: 'RELIANCE.NS', name: 'Reliance Dup', assetClass: 'indian_stocks', addedAt: '2026-01-01' },
      ],
      globalItems: [
        { id: 'AAPL', symbol: 'AAPL', name: 'Apple', assetClass: 'global_stocks', addedAt: '2026-01-01' },
      ],
      mfItems: [],
      cryptoItems: [
        { id: 'BTC-USD', symbol: 'BTC-USD', name: 'Bitcoin', assetClass: 'crypto', addedAt: '2026-01-01' },
      ],
    });
    expect(state.watchlists).toHaveLength(3);
    expect(state.watchlists[0].items).toHaveLength(1);
    expect(state.favorites.length).toBeGreaterThan(0);
  });

  it('supports create, rename, duplicate, multi-list add, move, reorder, export/import, and delete', () => {
    let list = [createWatchlist('Banking', { order: 0 }), createWatchlist('Tech', { order: 1 })];
    const bankId = list[0].id;
    const techId = list[1].id;

    list = renameWatchlist(list, bankId, 'Indian Banking', 'Core private and PSU banks');
    expect(list[0].name).toBe('Indian Banking');

    const hdfc = { id: 'HDFCBANK.NS', symbol: 'HDFCBANK.NS', name: 'HDFC Bank', assetClass: 'indian_stocks' as const, addedAt: '2026-01-01' };
    const sbi = { id: 'SBIN.NS', symbol: 'SBIN.NS', name: 'SBI', assetClass: 'indian_stocks' as const, addedAt: '2026-01-01' };
    list = addInstrumentToWatchlist(list, bankId, hdfc);
    list = addInstrumentToWatchlist(list, bankId, hdfc); // duplicate guard
    list = addInstrumentToWatchlist(list, bankId, sbi);
    expect(list[0].items).toHaveLength(2);

    list = reorderInstrumentInWatchlist(list, bankId, 0, 1);
    expect(list[0].items[0].symbol).toBe('SBIN.NS');

    const nav = getWatchlistNavigationContext(list, bankId, 'HDFCBANK.NS');
    expect(nav.index).toBe(1);
    expect(nav.total).toBe(2);
    expect(nav.prev?.symbol).toBe('SBIN.NS');

    list = moveInstrumentBetweenWatchlists(list, bankId, techId, 'SBIN.NS');
    expect(list[0].items).toHaveLength(1);
    expect(list[1].items).toHaveLength(1);

    const json = exportWatchlistJson(list[0]);
    const imported = parseWatchlistImport(json);
    expect(imported.name).toBe('Indian Banking');
    expect(imported.items[0].symbol).toBe('HDFCBANK.NS');

    list = duplicateWatchlist(list, bankId);
    expect(list).toHaveLength(3);

    list = removeInstrumentFromWatchlist(list, bankId, 'HDFCBANK.NS');
    expect(list[0].items).toHaveLength(0);

    list = deleteWatchlist(list, list[2].id);
    expect(list).toHaveLength(2);
  });
});

describe('Smart Watchlists Engine', () => {
  it('never coerces missing metrics to zero for numeric comparisons', () => {
    const swl = {
      id: 'swl_test',
      name: 'Low PE',
      logic: 'AND' as const,
      groups: [
        {
          id: 'g1',
          logic: 'AND' as const,
          conditions: [
            { id: 'c1', field: 'peRatio' as const, operator: 'lt' as const, value: 20 },
            { id: 'c2', field: 'roePct' as const, operator: 'gt' as const, value: 15 },
          ],
        },
      ],
      universe: { kind: 'all_supported' as const },
      order: 0,
      createdAt: '',
      updatedAt: '',
    };
    const summary = evaluateSmartWatchlist(swl, sampleCandidates, []);
    expect(summary.matchedCount).toBe(1);
    expect(summary.missingDataCount).toBe(1);
    const matched = summary.results.find((r) => r.candidate.id === 'HDFCBANK.NS');
    expect(matched?.matched).toBe(true);
    expect(matched?.reasons.length).toBe(2);
    const missing = summary.results.find((r) => r.candidate.id === 'MISSING.NS');
    expect(missing?.matched).toBe(false);
    expect(missing?.missingFields).toContain('peRatio');
  });

  it('supports OR logic and template evaluation', () => {
    const reporting = createSmartWatchlistFromTemplate(
      SMART_WATCHLIST_TEMPLATES.find((t) => t.templateId === 'reporting_soon')!,
    );
    const summary = evaluateSmartWatchlist(reporting, sampleCandidates, []);
    expect(summary.matchedCount).toBe(1);
    expect(summary.results[0].matched).toBe(true);
  });
});

describe('Research Notes & Sanitization', () => {
  it('strips dangerous XSS payloads and preserves safe formatting', () => {
    const dirty = '<h2>Thesis</h2><script>alert(1)</script><p onclick="evil()">Keep <strong>this</strong></p><a href="javascript:alert(2)">Bad</a>';
    const clean = sanitizeNoteHtml(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('<strong>this</strong>');
  });

  it('creates notes from templates, extracts $mentions, tracks revisions, restores, searches, and exports markdown', () => {
    const folder = createNoteFolder('Banking');
    let note = createResearchNote({
      title: 'HDFC Bank Thesis',
      template: BUILT_IN_NOTE_TEMPLATES[0],
      folderId: folder.id,
      links: [{ kind: 'instrument', id: 'HDFCBANK.NS', label: 'HDFCBANK.NS' }],
    });
    note = updateNoteWithRevision(
      note,
      { html: '<p>Comparing $HDFCBANK and $ICICIBANK valuations.</p>', tags: ['banking', 'thesis'] },
      true,
    );
    expect(note.mentionedSymbols).toContain('HDFCBANK');
    expect(note.mentionedSymbols).toContain('ICICIBANK');
    expect(note.revisions.length).toBe(2);

    const searchHits = searchNotes([note], 'icicibank', { folderId: folder.id, tag: 'banking' });
    expect(searchHits).toHaveLength(1);

    const restored = restoreNoteRevision(note, note.revisions[1].id);
    expect(restored.revisions.length).toBe(3);

    const dup = duplicateResearchNote(restored);
    expect(dup.id).not.toBe(restored.id);

    const md = noteToMarkdown(note);
    expect(md).toContain('# HDFC Bank Thesis');
    expect(md).toContain('#banking');

    expect(extractMentionedSymbols('Check $BTC-USD and $AAPL')).toEqual(['BTC-USD', 'AAPL']);
  });
});

describe('Saved Valuation Models, Research Profile & Activity', () => {
  it('saves multiple immutable model snapshots and compares differences', () => {
    const ticker = SEED_INDIAN_TICKERS[0];
    const baseVal = evaluateTicker(ticker, ticker.defaultAssumptions, ticker.defaultWacc, {});
    const baseModel = createSavedValuationModel({
      ticker,
      name: 'Base Case',
      assumptions: ticker.defaultAssumptions,
      waccInputs: ticker.defaultWacc,
      overrides: {},
      valuation: baseVal,
      isPreferred: true,
    });

    const bullAssump = { ...ticker.defaultAssumptions, revenueGrowth: ticker.defaultAssumptions.revenueGrowth + 4 };
    const bullVal = evaluateTicker(ticker, bullAssump, ticker.defaultWacc, {});
    const bullModel = createSavedValuationModel({
      ticker,
      name: 'Bull Case',
      assumptions: bullAssump,
      waccInputs: ticker.defaultWacc,
      overrides: {},
      valuation: bullVal,
    });

    const diff = compareTwoModels(baseModel, bullModel);
    expect(diff.some((d) => d.changed)).toBe(true);

    const updated = appendModelVersion(baseModel, {
      assumptions: bullAssump,
      waccInputs: ticker.defaultWacc,
      overrides: {},
      valuation: bullVal,
      spotPrice: ticker.spotPrice,
      note: 'Post earnings bump',
    });
    expect(updated.versions).toHaveLength(2);
    expect(updated.versions[0].calculatedFairValue).toBeCloseTo(baseVal.bridge.intrinsicPerShare, 4);
  });

  it('converts research profile review dates into Calendar reminders and deduplicates activity events', () => {
    const profile = {
      ...createEmptyResearchProfile('HDFCBANK.NS', 'HDFCBANK.NS', 'HDFC Bank', 'indian_stocks'),
      nextReviewDate: '2027-01-15',
      thesis: 'Strong retail franchise',
      syncReviewToCalendar: true,
    };
    const reminders = researchProfilesToCalendarEvents([profile]);
    expect(reminders).toHaveLength(1);
    expect(reminders[0].startDate).toBe('2027-01-15');

    const ev1 = createActivityEvent({ instrumentId: 'HDFCBANK.NS', category: 'watchlist', title: 'Added', dedupKey: 'k1' });
    const ev2 = createActivityEvent({ instrumentId: 'HDFCBANK.NS', category: 'watchlist', title: 'Added again', dedupKey: 'k1' });
    const log = appendActivityDeduped(appendActivityDeduped([], ev1), ev2);
    expect(log).toHaveLength(1);
  });
});

describe('Spreadsheet Table Utils & Layout/Backup', () => {
  it('computes selection stats, mixed-unit disclosure, TSV/CSV output, and two-date returns', () => {
    expect(isCellInSelection(1, 1, { start: { row: 0, col: 0 }, end: { row: 2, col: 2 } })).toBe(true);
    const stats = computeSelectionStats([
      { raw: 10, unit: '₹' },
      { raw: 20, unit: '₹' },
      { raw: 30, unit: '%' },
    ]);
    expect(stats.sum).toBe(60);
    expect(stats.average).toBe(20);
    expect(stats.median).toBe(20);
    expect(stats.mixedUnits).toBe(true);

    expect(formatSelectionAsTsv([['10', '20']], ['A', 'B'])).toBe('A\tB\n10\t20');
    expect(formatSelectionAsCsv([['a,b', '2']], ['Col1', 'Col2'])).toBe('Col1,Col2\n"a,b",2');

    const ret = computeTwoDateReturn(
      { date: '2025-01-01', price: 100 },
      { date: '2026-01-01', price: 120 },
    );
    expect(ret?.absChange).toBe(20);
    expect(ret?.pctReturn).toBeCloseTo(20, 4);
    expect(ret?.annualizedReturnPct).not.toBeNull();
  });

  it('clamps panel widths and round-trips full workspace backups', () => {
    expect(clampSecondaryWidth(50)).toBe(180);
    expect(clampSecondaryWidth(900)).toBe(320);
    expect(clampInspectorWidth(100)).toBe(240);
    expect(clampInspectorWidth(900)).toBe(360);
    expect(LAYOUT_PRESETS.minimal.desktop.inspectorVisible).toBe(false);

    const backup = buildWorkspaceBackup({
      favorites: [],
      watchlists: [createWatchlist('Test')],
      smartWatchlists: [],
      researchProfiles: [],
      savedModels: [],
      notes: [createResearchNote({ title: 'Saved' })],
      folders: [],
      customTemplates: [],
      activityEvents: [],
      preferences: createDefaultWorkspacePrefs(),
    });
    const parsed = parseWorkspaceBackup(JSON.stringify(backup));
    expect(parsed.watchlists[0].name).toBe('Test');
    expect(parsed.notes[0].title).toBe('Saved');
  });
});

describe('Financial Formatting, Residual Income & Platform Shortcuts', () => {
  it('formats raw INR and pre-scaled Cr/M market caps without double division', () => {
    expect(formatRawInrMarketCap(9_000_000_000_000)).toBe('₹9,00,000 Cr');
    expect(formatRawInrMarketCap(9_000_000_000_000, true)).toBe('₹9.00 Lakh Cr');
    expect(formatScaledMarketCap(886_974.16, 'Cr', '₹')).toBe('₹8,86,974 Cr');
    expect(formatScaledMarketCap(886_974.16, 'Cr', '₹', true)).toBe('₹8.87 Lakh Cr');
    expect(formatScaledMarketCap(4_995_582.88, 'M', '$')).toBe('$5.00T');
    expect(formatScaledMarketCap(250_500, 'M', '$')).toBe('$250.5B');
  });

  it('formats price changes cleanly without arrows, handles 0/trillion crypto supply, 4-dec AMFI NAV, and humanizes field keys', () => {
    const neg = formatSignedPriceChange(-40.89, -1.64, '₹');
    expect(neg.absText).toBe('−₹40.89');
    expect(neg.pctText).toBe('−1.64%');
    expect(neg.isPositive).toBe(false);

    expect(formatCompactSupply(0)).toBe('—');
    expect(formatCompactSupply(589_255_471_000_000)).toBe('589.26T');
    expect(formatNavValue(95.9, '₹', true)).toBe('₹95.9000');
    expect(formatNavValue(95.9, '₹', false)).toBe('₹95.90');
    expect(humanizeFieldKey('fxConversionFailed')).toBe('FX rate conversion');
    expect(humanizeFieldKey('nwcChange')).toBe('Working Capital Change');
  });

  it('values Exit P/B residual income at (M - 1) * B_N so M = 1 and ROE = Ke yields Book Value', () => {
    const hdfc = SEED_INDIAN_TICKERS.find((t) => t.symbol === 'HDFCBANK.NS')!;
    const ke =
      hdfc.defaultWacc.riskFreeRate +
      hdfc.defaultWacc.beta * hdfc.defaultWacc.equityRiskPremium;
    const res = runResidualIncomeModel(
      hdfc,
      {
        ...hdfc.defaultAssumptions,
        terminalMethod: 'multiple',
        exitMultiple: 1.0,
        roe: ke,
      },
      hdfc.defaultWacc,
      {},
    );
    const bvps = hdfc.currentBookValue / hdfc.dilutedShares;
    expect(res.bridge.intrinsicPerShare).toBeCloseTo(bvps, 1);
  });

  it('excludes cross-currency peers from marketCap median even when only symbol currency is set', () => {
    const stats = computePeerTableStats(
      [
        { ticker: 'A', name: 'A', pe: 10, evEbitda: 6, evSales: 1, marketCap: 1000, marketCapCurrency: 'JPY' },
        { ticker: 'B', name: 'B', pe: 12, evEbitda: 7, evSales: 1.2, marketCap: 2000, marketCapCurrency: 'JPY' },
        { ticker: 'C', name: 'C', pe: 14, evEbitda: 8, evSales: 1.5, marketCap: 500000, marketCapCurrency: 'USD' },
      ],
      'JPY',
    );
    expect(stats.marketCap.count).toBe(2);
    expect(stats.marketCap.value).toBe(1500);

    const seedStats = computePeerTableStats(
      [
        { ticker: '7203.T', name: 'Toyota', pe: 9, evEbitda: 7, evSales: 1, marketCap: 37_400_000, currency: '¥' },
        { ticker: '7201.T', name: 'Nissan', pe: 8, evEbitda: 6, evSales: 0.8, marketCap: 1_580_000, currency: '¥' },
        { ticker: 'GM', name: 'GM', pe: 6, evEbitda: 5, evSales: 0.5, marketCap: 58_000, currency: '$' },
        { ticker: 'F', name: 'Ford', pe: 7, evEbitda: 5, evSales: 0.4, marketCap: 42_000, currency: '$' },
      ],
      'JPY',
    );
    expect(seedStats.marketCap.count).toBe(2);
    expect(seedStats.marketCap.value).toBe(19_490_000);
  });

  it('produces platform-aware shortcut strings', () => {
    const label = formatShortcut('K');
    expect(label === 'Ctrl+K' || label === 'Cmd+K').toBe(true);
  });
});
