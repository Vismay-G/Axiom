import { concentration, sum } from '../portfolio/analytics';
import { cleanId, validISIN, type HoldingLine } from '../portfolio/holdings';
import { filterSnapshotsPointInTime } from './storage';
import type {
  HoldingChangeStatus,
  LookThroughDiversificationMetrics,
  LookThroughExposureRow,
  LookThroughResult,
  LookThroughSourcePath,
  MfHoldingAssetClass,
  MfHoldingItem,
  MfInsight,
  MfOverlapResult,
  MfOverlapScope,
  MfPortfolioSnapshot,
  MfSharedSecurity,
  MonthlyHoldingChange,
  MonthlySnapshotDiff,
} from './types';

const EQUITY_CLASSES = new Set<string>(['Domestic equity', 'International equity', 'REIT', 'InvIT']);
const DEBT_CLASSES = new Set<string>([
  'Corporate debt',
  'Government securities',
  'Treasury bill',
  'Commercial paper',
  'Certificate of deposit',
  'Money market',
]);
const CASH_CLASSES = new Set<string>(['Cash', 'TREPS / Reverse repo', 'Net receivables']);
const FUND_CLASSES = new Set<string>(['ETF', 'Mutual fund units']);

function normalizeIssuer(name: string): string {
  return (name || '')
    .toUpperCase()
    .replace(/\b(LIMITED|LTD|INCORPORATED|INC|CORP|CORPORATION|PLC|THE|INDIA|NCD|BOND|DEBENTURE|SERIES|SR|TRANCHE)\b/g, '')
    .replace(/\d+(\.\d+)?%/g, '')
    .replace(/\b(20\d{2}|19\d{2})\b/g, '')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 3)
    .join(' ');
}

function classifyHoldingAsset(raw: string): MfHoldingAssetClass {
  const lc = (raw || '').toLowerCase();
  if (/net receiv|net payable/.test(lc)) return 'Net receivables';
  if (/treps|reverse repo/.test(lc)) return 'TREPS / Reverse repo';
  if (/cash/.test(lc)) return 'Cash';
  if (/treasury bill|t-bill|tbill/.test(lc)) return 'Treasury bill';
  if (/certificate of deposit|\bcd\b/.test(lc)) return 'Certificate of deposit';
  if (/commercial paper|\bcp\b/.test(lc)) return 'Commercial paper';
  if (/government|g-sec|sovereign|sdl/.test(lc)) return 'Government securities';
  if (/corporate debt|debenture|bond|ncd/.test(lc)) return 'Corporate debt';
  if (/reit/.test(lc)) return 'REIT';
  if (/invit/.test(lc)) return 'InvIT';
  if (/\betf\b/.test(lc)) return 'ETF';
  if (/mutual fund/.test(lc)) return 'Mutual fund units';
  if (/gold/.test(lc)) return 'Gold';
  if (/derivative|future|option/.test(lc)) return 'Derivatives';
  if (/money market/.test(lc)) return 'Money market';
  if (/international|foreign|overseas/.test(lc)) return 'International equity';
  if (/equity/.test(lc)) return 'Domestic equity';
  return 'Other investments';
}

function daysBetween(isoA: string | null | undefined, isoB: string | null | undefined): number | null {
  if (!isoA || !isoB) return null;
  const a = Date.parse(isoA.slice(0, 10));
  const b = Date.parse(isoB.slice(0, 10));
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round(Math.abs(b - a) / 86_400_000);
}

/**
 * Generates a strict canonical security identifier.
 * Verified ISIN is always primary; otherwise falls back to exact symbol or asset-scoped name.
 * Never merges distinct securities via fuzzy similarity alone.
 */
export function buildCanonicalSecurityId(input: {
  isin?: string | null;
  resolvedSymbol?: string | null;
  instrumentName: string;
  assetClass: string;
}): { canonicalId: string; valid: boolean; cleanIsin: string | null } {
  const cleaned = cleanId(input.isin || '');
  if (cleaned && validISIN(cleaned)) {
    return { canonicalId: `ISIN:${cleaned}`, valid: true, cleanIsin: cleaned };
  }
  const sym = (input.resolvedSymbol || '').trim().toUpperCase();
  if (sym) {
    return { canonicalId: `SYM:${sym}`, valid: false, cleanIsin: cleaned || null };
  }
  const normName = input.instrumentName
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .trim();
  return {
    canonicalId: `NAME:${input.assetClass.toUpperCase().replace(/[^A-Z]/g, '')}:${normName || 'UNKNOWN'}`,
    valid: false,
    cleanIsin: cleaned || null,
  };
}

/**
 * Converts parsed rows from AXIOM's existing AMC disclosure importer (`src/portfolio/holdings.ts`)
 * into a normalized `MfPortfolioSnapshot` stored independently from personal transactions.
 */
export function normalizeSnapshotFromHoldingLines(params: {
  id?: string;
  schemeFamilyKey: string;
  schemeCode?: string;
  schemeName: string;
  amc?: string;
  snapshotDate: string;
  publicationDate?: string | null;
  currency: string;
  sourceName: string;
  sourceFormat: MfPortfolioSnapshot['sourceFormat'];
  sourceReference: string;
  publishedTotalValue: number | null;
  publishedWeightTotalPct: number | null;
  reconciliationTolerance: number | null;
  derivativeNotionalTotal: number;
  lines: HoldingLine[];
  notes?: string;
}): MfPortfolioSnapshot {
  const warnings: string[] = [];
  const holdings: MfHoldingItem[] = [];

  const validLines = params.lines.filter(
    (l) => (!l.reason || l.reason.startsWith('Unsupported')) && !l.duplicate,
  );

  const detectedTotalValue = validLines.reduce((acc, l) => {
    const v = Number(l.value || 0);
    return Number.isFinite(v) ? acc + v : acc;
  }, 0);

  const denominator =
    params.publishedTotalValue && params.publishedTotalValue > 0
      ? params.publishedTotalValue
      : detectedTotalValue > 0
        ? detectedTotalValue
        : 0;

  let resolvedWeightPct = 0;
  let unresolvedWeightPct = 0;
  let cashWeightPct = 0;
  let detectedWeightTotalPct = 0;

  validLines.forEach((line, idx) => {
    const marketValue = Number(line.value || 0);
    const rawWeightNum = line.weight ? Number(line.weight) * 100 : null;
    const weightPct =
      rawWeightNum != null && Number.isFinite(rawWeightNum)
        ? rawWeightNum
        : denominator > 0
          ? (marketValue / denominator) * 100
          : 0;
    const assetClass = classifyHoldingAsset(line.asset || '');
    const isDerivative = assetClass === 'Derivatives';
    const isCashEquivalent = CASH_CLASSES.has(assetClass);
    const isNestedFund = FUND_CLASSES.has(assetClass);

    let resolvedSymbol: string | null = null;
    if (line.symbol) {
      const sym = line.symbol.trim().toUpperCase();
      if (assetClass === 'Domestic equity' || assetClass === 'REIT' || assetClass === 'InvIT') {
        resolvedSymbol =
          sym.endsWith('.NS') || sym.endsWith('.BO')
            ? sym
            : line.exchange === 'BSE'
              ? `${sym}.BO`
              : `${sym}.NS`;
      } else {
        resolvedSymbol = sym;
      }
    }

    const { canonicalId, valid, cleanIsin } = buildCanonicalSecurityId({
      isin: line.isin || line.originalISIN,
      resolvedSymbol,
      instrumentName: line.name,
      assetClass,
    });

    if (line.originalISIN && !valid) {
      warnings.push(`Invalid ISIN checksum skipped for "${line.name}" (${line.originalISIN}).`);
    }

    const isResolved = valid || Boolean(resolvedSymbol) || isCashEquivalent;
    if (isCashEquivalent) cashWeightPct += weightPct;
    if (isResolved) resolvedWeightPct += weightPct;
    else unresolvedWeightPct += weightPct;
    detectedWeightTotalPct += weightPct;

    holdings.push({
      id: `${params.schemeFamilyKey}:${params.snapshotDate}:${idx}`,
      instrumentName: line.name,
      issuer: normalizeIssuer(line.name) || line.name,
      isin: cleanIsin,
      validIsin: valid,
      canonicalId,
      resolvedSymbol,
      exchange: line.exchange || null,
      assetClass,
      industry: null,
      sector: line.sector && line.sector !== 'Unclassified' ? line.sector : isCashEquivalent ? 'Cash & Equivalents' : 'Unclassified',
      country:
        assetClass === 'International equity'
          ? 'International'
          : valid && cleanIsin?.startsWith('US')
            ? 'United States'
            : 'India',
      currency: line.reporting || params.currency,
      quantity: line.qty ? Number(line.qty) : null,
      marketValue,
      weightPct,
      rating: null,
      maturity: null,
      marketCapBucket: 'Unknown',
      isDerivative,
      derivativeNotional: isDerivative ? marketValue : null,
      isCashEquivalent,
      isNestedFund,
      nestedSchemeFamilyKey: null,
      resolutionConfidence: valid
        ? 'verified_isin'
        : line.edited
          ? 'manual'
          : resolvedSymbol
            ? 'exact_symbol'
            : 'unresolved',
      sourceLine: line.n,
    });
  });

  const reconciliationDiff =
    params.publishedTotalValue != null
      ? Math.abs(detectedTotalValue - params.publishedTotalValue)
      : null;
  const tol = params.reconciliationTolerance ?? (params.publishedTotalValue ? params.publishedTotalValue * 0.001 : 0);
  const isReconciled =
    reconciliationDiff == null ? false : reconciliationDiff <= Math.max(tol, 0.01);

  if (params.publishedTotalValue != null && !isReconciled) {
    warnings.push(
      `Detected total differs from published total by ${reconciliationDiff?.toLocaleString('en-IN', { maximumFractionDigits: 2 })}. Values are NOT redistributed.`,
    );
  }
  if (unresolvedWeightPct > 0.01) {
    warnings.push(
      `${unresolvedWeightPct.toFixed(2)}% of disclosed weight could not be verified to an ISIN or listed symbol.`,
    );
  }
  if (params.derivativeNotionalTotal !== 0) {
    warnings.push(
      'Derivative schedule notional exposure is tracked separately and excluded from accounting market value totals.',
    );
  }

  return {
    id:
      params.id ||
      `${params.schemeFamilyKey}::${params.snapshotDate}::${params.sourceFormat}`,
    schemeFamilyKey: params.schemeFamilyKey,
    schemeCode: params.schemeCode,
    schemeName: params.schemeName,
    amc: params.amc,
    snapshotDate: params.snapshotDate.slice(0, 10),
    publicationDate: params.publicationDate ? params.publicationDate.slice(0, 10) : null,
    retrievedAt: new Date().toISOString(),
    currency: params.currency,
    sourceName: params.sourceName,
    sourceFormat: params.sourceFormat,
    sourceReference: params.sourceReference,
    publishedTotalValue: params.publishedTotalValue,
    detectedTotalValue,
    reconciliationDiff,
    reconciliationTolerance: params.reconciliationTolerance,
    isReconciled,
    publishedWeightTotalPct: params.publishedWeightTotalPct,
    detectedWeightTotalPct,
    resolvedWeightPct,
    unresolvedWeightPct,
    cashWeightPct,
    derivativeNotionalTotal: params.derivativeNotionalTotal,
    holdings,
    warnings,
    notes: params.notes,
  };
}

function getHoldingScopeKey(h: MfHoldingItem, scope: MfOverlapScope): string {
  if (scope === 'sector') return `SEC:${(h.sector || 'Unclassified').toUpperCase()}`;
  if (scope === 'issuer') return `ISS:${(h.issuer || normalizeIssuer(h.instrumentName)).toUpperCase()}`;
  return h.canonicalId;
}

function isHoldingInScope(
  h: MfHoldingItem,
  scope: MfOverlapScope,
  includeCash: boolean,
): boolean {
  if (h.isDerivative) return false;
  if (h.isCashEquivalent && !includeCash) return false;
  if (scope === 'equity') return EQUITY_CLASSES.has(h.assetClass);
  if (scope === 'debt') return DEBT_CLASSES.has(h.assetClass);
  return true;
}

function aggregateForOverlap(
  snapshot: MfPortfolioSnapshot,
  scope: MfOverlapScope,
  includeCash: boolean,
  normalizeSleeve: boolean,
): {
  entries: Map<string, { weight: number; rawWeight: number; item: MfHoldingItem }>;
  totalScopeWeight: number;
  coveragePct: number;
} {
  const entries = new Map<string, { weight: number; rawWeight: number; item: MfHoldingItem }>();
  let totalScopeWeight = 0;

  for (const h of snapshot.holdings) {
    if (!isHoldingInScope(h, scope, includeCash)) continue;
    if (!Number.isFinite(h.weightPct) || h.weightPct <= 0) continue;
    const key = getHoldingScopeKey(h, scope);
    totalScopeWeight += h.weightPct;
    const prev = entries.get(key);
    if (prev) {
      prev.weight += h.weightPct;
      prev.rawWeight += h.weightPct;
    } else {
      entries.set(key, { weight: h.weightPct, rawWeight: h.weightPct, item: h });
    }
  }

  // Only normalize within selected sleeve when explicitly requested for equity/debt sleeves.
  // NEVER normalize incomplete total-fund portfolios to 100%!
  if (normalizeSleeve && (scope === 'equity' || scope === 'debt') && totalScopeWeight > 0) {
    for (const v of entries.values()) {
      v.weight = (v.weight / totalScopeWeight) * 100;
    }
  }

  const coveragePct = Math.min(100, Math.max(0, snapshot.detectedWeightTotalPct));
  return { entries, totalScopeWeight, coveragePct };
}

/**
 * Deterministic Weighted Overlap calculator:
 * Weighted Overlap(A, B) = Sum over common securities of min(weightA, weightB)
 */
export function computePairwiseOverlap(
  snapshotA: MfPortfolioSnapshot,
  snapshotB: MfPortfolioSnapshot,
  options?: {
    scope?: MfOverlapScope;
    includeCash?: boolean;
    normalizeSleeve?: boolean;
  },
): MfOverlapResult {
  const scope = options?.scope ?? 'total';
  const includeCash = options?.includeCash ?? false;
  const normalizeSleeve = options?.normalizeSleeve ?? false;

  const aggA = aggregateForOverlap(snapshotA, scope, includeCash, normalizeSleeve);
  const aggB = aggregateForOverlap(snapshotB, scope, includeCash, normalizeSleeve);

  const warnings: string[] = [];
  const mismatchDays = daysBetween(snapshotA.snapshotDate, snapshotB.snapshotDate);
  if (mismatchDays != null && mismatchDays > 25) {
    warnings.push(
      `Snapshot date mismatch (${mismatchDays} days apart): ${snapshotA.snapshotDate} vs ${snapshotB.snapshotDate}.`,
    );
  }

  const uncoveredA = Math.max(0, 100 - aggA.coveragePct);
  const uncoveredB = Math.max(0, 100 - aggB.coveragePct);
  if (uncoveredA > 2 || uncoveredB > 2) {
    warnings.push(
      `Incomplete disclosure coverage (${aggA.coveragePct.toFixed(1)}% vs ${aggB.coveragePct.toFixed(1)}%). Missing weights are NOT treated as zero overlap.`,
    );
  }

  const sharedSecurities: MfSharedSecurity[] = [];
  const uniqueA: MfHoldingItem[] = [];
  const uniqueB: MfHoldingItem[] = [];
  let weightedOverlapPct = 0;

  for (const [key, valA] of aggA.entries.entries()) {
    const valB = aggB.entries.get(key);
    if (valB) {
      const ov = Math.min(valA.weight, valB.weight);
      weightedOverlapPct += ov;
      sharedSecurities.push({
        key,
        instrumentName: valA.item.instrumentName,
        isin: valA.item.isin,
        resolvedSymbol: valA.item.resolvedSymbol || valB.item.resolvedSymbol,
        sector: valA.item.sector,
        assetClass: valA.item.assetClass,
        weightA: valA.weight,
        weightB: valB.weight,
        overlapWeight: ov,
        rawWeightA: valA.rawWeight,
        rawWeightB: valB.rawWeight,
      });
    } else {
      uniqueA.push(valA.item);
    }
  }

  for (const [key, valB] of aggB.entries.entries()) {
    if (!aggA.entries.has(key)) {
      uniqueB.push(valB.item);
    }
  }

  sharedSecurities.sort((a, b) => b.overlapWeight - a.overlapWeight);
  uniqueA.sort((a, b) => b.weightPct - a.weightPct);
  uniqueB.sort((a, b) => b.weightPct - a.weightPct);

  const unionCount = sharedSecurities.length + uniqueA.length + uniqueB.length;
  const jaccardSimilarityPct =
    unionCount > 0 ? (sharedSecurities.length / unionCount) * 100 : 0;

  // Shared sector and issuer summaries
  const sectorMapA = new Map<string, number>();
  const sectorMapB = new Map<string, number>();
  const issuerMapA = new Map<string, number>();
  const issuerMapB = new Map<string, number>();

  for (const v of aggA.entries.values()) {
    sectorMapA.set(v.item.sector, (sectorMapA.get(v.item.sector) || 0) + v.weight);
    issuerMapA.set(v.item.issuer, (issuerMapA.get(v.item.issuer) || 0) + v.weight);
  }
  for (const v of aggB.entries.values()) {
    sectorMapB.set(v.item.sector, (sectorMapB.get(v.item.sector) || 0) + v.weight);
    issuerMapB.set(v.item.issuer, (issuerMapB.get(v.item.issuer) || 0) + v.weight);
  }

  const sharedSectors = Array.from(sectorMapA.entries())
    .filter(([sec]) => sectorMapB.has(sec))
    .map(([sector, wA]) => {
      const wB = sectorMapB.get(sector)!;
      return { sector, weightA: wA, weightB: wB, overlapWeight: Math.min(wA, wB) };
    })
    .sort((a, b) => b.overlapWeight - a.overlapWeight);

  const sharedIssuers = Array.from(issuerMapA.entries())
    .filter(([iss]) => issuerMapB.has(iss))
    .map(([issuer, wA]) => {
      const wB = issuerMapB.get(issuer)!;
      return { issuer, weightA: wA, weightB: wB, overlapWeight: Math.min(wA, wB) };
    })
    .sort((a, b) => b.overlapWeight - a.overlapWeight);

  const possibleAdditionalOverlapPct =
    normalizeSleeve && (scope === 'equity' || scope === 'debt')
      ? 0
      : Math.min(uncoveredA, uncoveredB);

  const dataCoverageStatus =
    aggA.coveragePct >= 98 && aggB.coveragePct >= 98
      ? 'complete'
      : aggA.coveragePct > 0 && aggB.coveragePct > 0
        ? 'partial'
        : 'unavailable';

  return {
    fundA: {
      id: snapshotA.schemeFamilyKey,
      name: snapshotA.schemeName,
      snapshotDate: snapshotA.snapshotDate,
      coveragePct: aggA.coveragePct,
    },
    fundB: {
      id: snapshotB.schemeFamilyKey,
      name: snapshotB.schemeName,
      snapshotDate: snapshotB.snapshotDate,
      coveragePct: aggB.coveragePct,
    },
    scope,
    includeCash,
    basisLabel:
      normalizeSleeve && (scope === 'equity' || scope === 'debt')
        ? `% of ${scope} sleeve (normalized)`
        : `% of total fund assets`,
    weightedOverlapPct,
    possibleAdditionalOverlapPct,
    jaccardSimilarityPct,
    sharedCount: sharedSecurities.length,
    uniqueACount: uniqueA.length,
    uniqueBCount: uniqueB.length,
    totalComparableCount: unionCount,
    sharedSecurities,
    uniqueA,
    uniqueB,
    sharedSectors,
    sharedIssuers,
    dateMismatchDays: mismatchDays,
    warnings,
    dataCoverageStatus,
  };
}

export function computeOverlapMatrix(
  snapshots: MfPortfolioSnapshot[],
  options?: { scope?: MfOverlapScope; includeCash?: boolean; normalizeSleeve?: boolean },
): {
  funds: MfPortfolioSnapshot[];
  matrix: Array<Array<MfOverlapResult | null>>;
} {
  const limited = snapshots.slice(0, 10);
  const matrix: Array<Array<MfOverlapResult | null>> = limited.map((a, i) =>
    limited.map((b, j) => (i === j ? null : computePairwiseOverlap(a, b, options))),
  );
  return { funds: limited, matrix };
}

/* ── Look-Through Portfolio Exposure Engine (with recursive FoF/ETF support) ─ */

export interface LookThroughPositionInput {
  id: string;
  name: string;
  asset: 'Indian' | 'Foreign' | 'Fund' | 'Crypto' | string;
  symbol: string;
  resolvedSymbol?: string | null;
  isin?: string | null;
  sector?: string;
  country?: string;
  currency: string;
  marketValue: number; // Current market value in portfolio base currency
  isFundOrEtf: boolean;
  schemeFamilyKey?: string | null;
}

function computeDiversificationStats(
  items: Array<{
    name: string;
    value: number;
    sector: string;
    country: string;
    assetClass: string;
    currency: string;
    marketCapBucket: string;
  }>,
  totalValue: number,
): LookThroughDiversificationMetrics {
  const positive = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  const denom = totalValue > 0 ? totalValue : sum(positive.map((i) => i.value));
  const weights = denom > 0 ? positive.map((i) => i.value / denom) : [];
  const { hhi, effective } = concentration(weights);

  const top5 = sum(weights.slice(0, 5)) * 100;
  const top10 = sum(weights.slice(0, 10)) * 100;

  const groupBy = (picker: (i: (typeof positive)[number]) => string) => {
    const map = new Map<string, number>();
    for (const it of positive) {
      const k = picker(it) || 'Unclassified';
      map.set(k, (map.get(k) || 0) + it.value);
    }
    return Array.from(map.entries())
      .map(([k, value]) => ({ key: k, value, weightPct: denom > 0 ? (value / denom) * 100 : 0 }))
      .sort((a, b) => b.value - a.value);
  };

  return {
    holdingCount: positive.length,
    largestPositionPct: weights[0] != null ? weights[0] * 100 : 0,
    largestPositionName: positive[0]?.name || '—',
    top5ConcentrationPct: top5,
    top10ConcentrationPct: top10,
    hhi: Number.isFinite(hhi) ? hhi : 0,
    effectiveHoldings: Number.isFinite(effective) ? effective : 0,
    sectorConcentration: groupBy((i) => i.sector).map((x) => ({
      sector: x.key,
      value: x.value,
      weightPct: x.weightPct,
    })),
    countryConcentration: groupBy((i) => i.country).map((x) => ({
      country: x.key,
      value: x.value,
      weightPct: x.weightPct,
    })),
    assetClassConcentration: groupBy((i) => i.assetClass).map((x) => ({
      assetClass: x.key,
      value: x.value,
      weightPct: x.weightPct,
    })),
    currencyConcentration: groupBy((i) => i.currency).map((x) => ({
      currency: x.key,
      value: x.value,
      weightPct: x.weightPct,
    })),
    marketCapConcentration: groupBy((i) => i.marketCapBucket).map((x) => ({
      bucket: x.key,
      value: x.value,
      weightPct: x.weightPct,
    })),
  };
}

export function computeLookThroughExposure(
  positions: LookThroughPositionInput[],
  snapshots: MfPortfolioSnapshot[],
  options?: {
    valuationDate?: string;
    asOfDate?: string; // Enables strict point-in-time historical replay filtering
    maxDepth?: number;
    concentrationThresholdPct?: number;
    sectorThresholdPct?: number;
  },
): LookThroughResult {
  const valuationDate = options?.valuationDate || new Date().toISOString().slice(0, 10);
  const maxDepth = Math.max(1, Math.min(8, options?.maxDepth ?? 4));
  const concThreshold = options?.concentrationThresholdPct ?? 10;
  const sectorThreshold = options?.sectorThresholdPct ?? 25;

  // Enforce point-in-time filtering when replaying historical dates
  const eligibleSnapshots = filterSnapshotsPointInTime(snapshots, options?.asOfDate);
  const latestByFamily = new Map<string, MfPortfolioSnapshot>();
  for (const s of eligibleSnapshots) {
    const prev = latestByFamily.get(s.schemeFamilyKey);
    if (!prev || s.snapshotDate > prev.snapshotDate) {
      latestByFamily.set(s.schemeFamilyKey, s);
    }
  }

  const totalPortfolioValue = sum(positions.map((p) => Math.max(0, p.marketValue)));
  const rowMap = new Map<string, LookThroughExposureRow>();
  const cyclesDetected: string[] = [];
  const warnings: string[] = [];
  const usedDates = new Set<string>();
  let coveredValue = 0;
  let uncoveredValue = 0;
  let hasEstimatedExposure = false;

  const upsert = (params: {
    canonicalId: string;
    instrumentName: string;
    issuer: string;
    isin: string | null;
    resolvedSymbol: string | null;
    assetClass: string;
    sector: string;
    industry: string | null;
    country: string;
    currency: string;
    marketCapBucket: string;
    amount: number;
    isDirect: boolean;
    isUnresolved: boolean;
    source: LookThroughSourcePath;
  }) => {
    if (params.amount === 0) return;
    const existing = rowMap.get(params.canonicalId);
    if (existing) {
      if (params.isDirect) existing.directValue += params.amount;
      else existing.indirectValue += params.amount;
      existing.totalValue = existing.directValue + existing.indirectValue;
      existing.sources.push(params.source);
      if (existing.directValue > 0 && existing.indirectValue > 0) {
        existing.coverageStatus = 'mixed';
      } else if (params.isUnresolved) {
        existing.coverageStatus = 'unresolved';
      }
      if (!params.isDirect && !params.isUnresolved) existing.isEstimated = true;
    } else {
      rowMap.set(params.canonicalId, {
        canonicalId: params.canonicalId,
        instrumentName: params.instrumentName,
        issuer: params.issuer,
        isin: params.isin,
        resolvedSymbol: params.resolvedSymbol,
        assetClass: params.assetClass,
        sector: params.sector || 'Unclassified',
        industry: params.industry,
        country: params.country || 'India',
        currency: params.currency || 'INR',
        marketCapBucket: params.marketCapBucket || 'Unknown',
        directValue: params.isDirect ? params.amount : 0,
        indirectValue: params.isDirect ? 0 : params.amount,
        totalValue: params.amount,
        effectiveWeightPct: 0,
        directWeightPct: 0,
        contributingFundsCount: 0,
        largestSource: params.source.sourceLabel,
        coverageStatus: params.isDirect
          ? 'direct'
          : params.isUnresolved
            ? 'unresolved'
            : 'disclosed',
        isEstimated: !params.isDirect && !params.isUnresolved,
        sources: [params.source],
      });
    }
  };

  function expandFund(
    familyKey: string,
    fundName: string,
    fundValue: number,
    path: string[],
    visited: Set<string>,
    depth: number,
    fallbackCurrency: string,
  ): boolean {
    if (visited.has(familyKey)) {
      cyclesDetected.push([...path, fundName].join(' → '));
      warnings.push(`Cycle detected in nested fund structure: ${[...path, fundName].join(' → ')}. Retained as unresolved.`);
      upsert({
        canonicalId: `UNRESOLVED:${familyKey}`,
        instrumentName: `${fundName} (cycle guard)`,
        issuer: fundName,
        isin: null,
        resolvedSymbol: null,
        assetClass: 'Mutual fund units',
        sector: 'Unclassified (Cycle)',
        industry: null,
        country: 'India',
        currency: fallbackCurrency,
        marketCapBucket: 'Unknown',
        amount: fundValue,
        isDirect: false,
        isUnresolved: true,
        source: {
          path: [...path, fundName],
          sourceLabel: `${fundName} (Cycle Guard)`,
          sourceType: 'unresolved_fund',
          marketValue: fundValue,
          effectiveWeightPct: totalPortfolioValue > 0 ? (fundValue / totalPortfolioValue) * 100 : 0,
          depth,
        },
      });
      uncoveredValue += fundValue;
      return false;
    }

    const snap = latestByFamily.get(familyKey);
    if (!snap || snap.holdings.length === 0 || depth > maxDepth) {
      upsert({
        canonicalId: `UNRESOLVED:${familyKey}`,
        instrumentName: `${fundName} (undisclosed)`,
        issuer: fundName,
        isin: null,
        resolvedSymbol: null,
        assetClass: 'Mutual fund units',
        sector: 'Unclassified (No Disclosure)',
        industry: null,
        country: 'India',
        currency: fallbackCurrency,
        marketCapBucket: 'Unknown',
        amount: fundValue,
        isDirect: false,
        isUnresolved: true,
        source: {
          path: [...path, fundName],
          sourceLabel: `${fundName} (Undisclosed)`,
          sourceType: 'unresolved_fund',
          marketValue: fundValue,
          effectiveWeightPct: totalPortfolioValue > 0 ? (fundValue / totalPortfolioValue) * 100 : 0,
          depth,
        },
      });
      uncoveredValue += fundValue;
      return false;
    }

    usedDates.add(snap.snapshotDate);
    hasEstimatedExposure = true;
    const nextVisited = new Set(visited);
    nextVisited.add(familyKey);

    let allocatedWeightPct = 0;
    for (const h of snap.holdings) {
      if (h.isDerivative) continue;
      if (!Number.isFinite(h.weightPct) || h.weightPct <= 0) continue;
      const portion = fundValue * (h.weightPct / 100);
      allocatedWeightPct += h.weightPct;

      const nestedKey = h.nestedSchemeFamilyKey || (h.isNestedFund && latestByFamily.has(h.canonicalId) ? h.canonicalId : null);
      if (nestedKey && latestByFamily.has(nestedKey) && depth < maxDepth) {
        expandFund(
          nestedKey,
          h.instrumentName,
          portion,
          [...path, snap.schemeName],
          nextVisited,
          depth + 1,
          h.currency || snap.currency,
        );
      } else {
        upsert({
          canonicalId: h.canonicalId,
          instrumentName: h.instrumentName,
          issuer: h.issuer,
          isin: h.isin,
          resolvedSymbol: h.resolvedSymbol,
          assetClass: h.assetClass,
          sector: h.sector,
          industry: h.industry,
          country: h.country,
          currency: h.currency,
          marketCapBucket: h.marketCapBucket || 'Unknown',
          amount: portion,
          isDirect: false,
          isUnresolved: false,
          source: {
            path: [...path, snap.schemeName],
            sourceLabel: depth > 1 ? [...path, snap.schemeName].join(' → ') : snap.schemeName,
            sourceType: depth > 1 ? 'nested_fund' : 'fund',
            marketValue: portion,
            effectiveWeightPct: totalPortfolioValue > 0 ? (portion / totalPortfolioValue) * 100 : 0,
            fundWeightPct: h.weightPct,
            snapshotDate: snap.snapshotDate,
            depth,
          },
        });
        coveredValue += portion;
      }
    }

    // Preserve missing disclosure gap explicitly — NEVER normalize partial holdings to 100%!
    const residualWeightPct = Math.max(0, 100 - allocatedWeightPct);
    if (residualWeightPct > 0.0001) {
      const unresolvedAmount = fundValue * (residualWeightPct / 100);
      upsert({
        canonicalId: `UNRESOLVED:${familyKey}:GAP`,
        instrumentName: `${snap.schemeName} — Unresolved Disclosure`,
        issuer: snap.schemeName,
        isin: null,
        resolvedSymbol: null,
        assetClass: 'Other investments',
        sector: 'Unclassified (Missing Disclosure)',
        industry: null,
        country: 'Unknown',
        currency: snap.currency,
        marketCapBucket: 'Unknown',
        amount: unresolvedAmount,
        isDirect: false,
        isUnresolved: true,
        source: {
          path: [...path, snap.schemeName],
          sourceLabel: `${snap.schemeName} (Missing ${residualWeightPct.toFixed(1)}%)`,
          sourceType: 'unresolved_fund',
          marketValue: unresolvedAmount,
          effectiveWeightPct:
            totalPortfolioValue > 0 ? (unresolvedAmount / totalPortfolioValue) * 100 : 0,
          fundWeightPct: residualWeightPct,
          snapshotDate: snap.snapshotDate,
          depth,
        },
      });
      uncoveredValue += unresolvedAmount;
    }

    return true;
  }

  for (const pos of positions) {
    const val = Math.max(0, pos.marketValue);
    if (val === 0) continue;

    if (pos.isFundOrEtf && pos.schemeFamilyKey && latestByFamily.has(pos.schemeFamilyKey)) {
      expandFund(pos.schemeFamilyKey, pos.name, val, [], new Set(), 1, pos.currency);
    } else if (pos.isFundOrEtf) {
      upsert({
        canonicalId: `UNRESOLVED:${pos.schemeFamilyKey || pos.symbol || pos.id}`,
        instrumentName: pos.name,
        issuer: pos.name,
        isin: pos.isin || null,
        resolvedSymbol: pos.resolvedSymbol || pos.symbol,
        assetClass: 'Mutual fund units',
        sector: 'Unclassified (No Disclosure)',
        industry: null,
        country: pos.country || 'India',
        currency: pos.currency,
        marketCapBucket: 'Unknown',
        amount: val,
        isDirect: true,
        isUnresolved: true,
        source: {
          path: ['Direct (Fund Wrapper)'],
          sourceLabel: 'Direct (Undisclosed Fund)',
          sourceType: 'unresolved_fund',
          marketValue: val,
          effectiveWeightPct: totalPortfolioValue > 0 ? (val / totalPortfolioValue) * 100 : 0,
          depth: 0,
        },
      });
      uncoveredValue += val;
    } else {
      const { canonicalId, cleanIsin } = buildCanonicalSecurityId({
        isin: pos.isin,
        resolvedSymbol: pos.resolvedSymbol || pos.symbol,
        instrumentName: pos.name,
        assetClass: pos.asset === 'Foreign' ? 'International equity' : pos.asset === 'Crypto' ? 'Other investments' : 'Domestic equity',
      });
      upsert({
        canonicalId,
        instrumentName: pos.name,
        issuer: normalizeIssuer(pos.name) || pos.name,
        isin: cleanIsin,
        resolvedSymbol: pos.resolvedSymbol || pos.symbol,
        assetClass:
          pos.asset === 'Foreign'
            ? 'International equity'
            : pos.asset === 'Crypto'
              ? 'Crypto'
              : 'Domestic equity',
        sector: pos.sector || 'Unclassified',
        industry: null,
        country: pos.country || (pos.asset === 'Foreign' ? 'International' : 'India'),
        currency: pos.currency,
        marketCapBucket: 'Unknown',
        amount: val,
        isDirect: true,
        isUnresolved: false,
        source: {
          path: ['Direct'],
          sourceLabel: 'Direct Holdings',
          sourceType: 'direct',
          marketValue: val,
          effectiveWeightPct: totalPortfolioValue > 0 ? (val / totalPortfolioValue) * 100 : 0,
          depth: 0,
        },
      });
      coveredValue += val;
    }
  }

  const rows = Array.from(rowMap.values())
    .map((r) => {
      const fundNames = new Set(
        r.sources
          .filter((s) => s.sourceType === 'fund' || s.sourceType === 'nested_fund')
          .map((s) => s.sourceLabel),
      );
      const topSrc = [...r.sources].sort((a, b) => b.marketValue - a.marketValue)[0];
      return {
        ...r,
        effectiveWeightPct: totalPortfolioValue > 0 ? (r.totalValue / totalPortfolioValue) * 100 : 0,
        directWeightPct: totalPortfolioValue > 0 ? (r.directValue / totalPortfolioValue) * 100 : 0,
        contributingFundsCount: fundNames.size,
        largestSource: topSrc?.sourceLabel || r.largestSource,
      };
    })
    .sort((a, b) => b.totalValue - a.totalValue);

  const reconciledTotalValue = sum(rows.map((r) => r.totalValue));
  const reconciliationDiff = Math.abs(reconciledTotalValue - totalPortfolioValue);

  const directMetrics = computeDiversificationStats(
    positions.map((p) => ({
      name: p.name,
      value: Math.max(0, p.marketValue),
      sector: p.isFundOrEtf ? 'Mutual Funds (Wrapper)' : p.sector || 'Unclassified',
      country: p.country || (p.asset === 'Foreign' ? 'International' : 'India'),
      assetClass: p.isFundOrEtf ? 'Mutual fund units' : p.asset,
      currency: p.currency,
      marketCapBucket: 'Unknown',
    })),
    totalPortfolioValue,
  );

  const lookThroughMetrics = computeDiversificationStats(
    rows.map((r) => ({
      name: r.instrumentName,
      value: r.totalValue,
      sector: r.sector,
      country: r.country,
      assetClass: r.assetClass,
      currency: r.currency,
      marketCapBucket: r.marketCapBucket,
    })),
    totalPortfolioValue,
  );

  const sortedDates = Array.from(usedDates).sort();
  const oldestDisclosureDate = sortedDates[0] || null;
  const newestDisclosureDate = sortedDates[sortedDates.length - 1] || null;
  const maxDisclosureAgeDays = daysBetween(oldestDisclosureDate, valuationDate);

  if (maxDisclosureAgeDays != null && maxDisclosureAgeDays > 60) {
    warnings.push(
      `Oldest used AMC disclosure (${oldestDisclosureDate}) is ${maxDisclosureAgeDays} days old relative to ${valuationDate}.`,
    );
  }

  // Deterministic factual observations
  const observations: LookThroughResult['observations'] = [];
  const multiSource = rows.find((r) => r.directValue > 0 && r.contributingFundsCount >= 1);
  if (multiSource) {
    observations.push({
      text: `You hold ${multiSource.instrumentName} both directly (${multiSource.directWeightPct.toFixed(2)}%) and through ${multiSource.contributingFundsCount} mutual fund${multiSource.contributingFundsCount > 1 ? 's' : ''}, bringing effective exposure to ${multiSource.effectiveWeightPct.toFixed(2)}%.`,
      metric: `${multiSource.effectiveWeightPct.toFixed(2)}%`,
      severity: multiSource.effectiveWeightPct >= concThreshold ? 'notice' : 'info',
      category: 'overlap',
    });
  }

  const topDirectSector = new Map(directMetrics.sectorConcentration.map((s) => [s.sector, s.weightPct]));
  for (const s of lookThroughMetrics.sectorConcentration.slice(0, 3)) {
    if (s.sector.startsWith('Unclassified')) continue;
    const prev = topDirectSector.get(s.sector) || 0;
    const delta = s.weightPct - prev;
    if (s.weightPct >= sectorThreshold && delta >= 5) {
      observations.push({
        text: `${s.sector} exposure increases by ${delta.toFixed(1)} pp (from ${prev.toFixed(1)}% direct to ${s.weightPct.toFixed(1)}% look-through) after including disclosed fund holdings.`,
        metric: `${s.weightPct.toFixed(1)}%`,
        severity: 'notice',
        category: 'sector',
      });
    }
  }

  if (uncoveredValue > 0 && totalPortfolioValue > 0) {
    const pctUncovered = (uncoveredValue / totalPortfolioValue) * 100;
    observations.push({
      text: `${pctUncovered.toFixed(2)}% of portfolio value remains unclassified because monthly AMC disclosures are unavailable or incomplete.`,
      metric: `${pctUncovered.toFixed(2)}%`,
      severity: pctUncovered > 20 ? 'notice' : 'info',
      category: 'coverage',
    });
  }

  if (maxDisclosureAgeDays != null && maxDisclosureAgeDays > 60) {
    observations.push({
      text: `One or more portfolio disclosures are ${maxDisclosureAgeDays} days old. Indirect weights represent estimated exposure as of the disclosure date, not live positions.`,
      metric: `${maxDisclosureAgeDays}d`,
      severity: 'notice',
      category: 'freshness',
    });
  }

  return {
    valuationDate,
    totalPortfolioValue,
    coveredValue,
    uncoveredValue,
    reconciledTotalValue,
    reconciliationDiff,
    hasEstimatedExposure,
    oldestDisclosureDate,
    newestDisclosureDate,
    maxDisclosureAgeDays,
    rows,
    directMetrics,
    lookThroughMetrics,
    observations,
    warnings,
    cyclesDetected,
  };
}

/* ── Monthly Portfolio Change Tracking ──────────────────────────────────── */

export function diffPortfolioSnapshots(
  prev: MfPortfolioSnapshot,
  curr: MfPortfolioSnapshot,
): MonthlySnapshotDiff {
  const mapPrev = new Map<string, MfHoldingItem>();
  const mapCurr = new Map<string, MfHoldingItem>();

  for (const h of prev.holdings) {
    if (!h.isDerivative) mapPrev.set(h.canonicalId, h);
  }
  for (const h of curr.holdings) {
    if (!h.isDerivative) mapCurr.set(h.canonicalId, h);
  }

  const allKeys = new Set([...mapPrev.keys(), ...mapCurr.keys()]);
  const allChanges: MonthlyHoldingChange[] = [];
  const warnings: string[] = [
    'Weight changes alone do not confirm buying or selling; price moves, inflows/outflows, and corporate actions also shift portfolio weights.',
  ];

  for (const k of allKeys) {
    const a = mapPrev.get(k);
    const b = mapCurr.get(k);

    if (!a && b) {
      allChanges.push({
        canonicalId: k,
        instrumentName: b.instrumentName,
        isin: b.isin,
        resolvedSymbol: b.resolvedSymbol,
        sector: b.sector,
        assetClass: b.assetClass,
        prevQty: null,
        currQty: b.quantity,
        qtyChange: b.quantity,
        qtyChangePct: null,
        prevWeightPct: 0,
        currWeightPct: b.weightPct,
        weightChangePp: b.weightPct,
        prevValue: 0,
        currValue: b.marketValue,
        status: 'New',
        attributionNote: 'Newly disclosed in current snapshot.',
      });
    } else if (a && !b) {
      allChanges.push({
        canonicalId: k,
        instrumentName: a.instrumentName,
        isin: a.isin,
        resolvedSymbol: a.resolvedSymbol,
        sector: a.sector,
        assetClass: a.assetClass,
        prevQty: a.quantity,
        currQty: null,
        qtyChange: a.quantity != null ? -a.quantity : null,
        qtyChangePct: a.quantity ? -100 : null,
        prevWeightPct: a.weightPct,
        currWeightPct: 0,
        weightChangePp: -a.weightPct,
        prevValue: a.marketValue,
        currValue: 0,
        status: 'Exited',
        attributionNote: 'Absent from current disclosure (exit, maturity, or below disclosure threshold).',
      });
    } else if (a && b) {
      const weightChangePp = b.weightPct - a.weightPct;
      const qtyChange =
        a.quantity != null && b.quantity != null ? b.quantity - a.quantity : null;
      const qtyChangePct =
        a.quantity && a.quantity > 0 && qtyChange != null ? (qtyChange / a.quantity) * 100 : null;

      let status: HoldingChangeStatus = 'Unchanged';
      let attributionNote = 'No meaningful change.';

      if (qtyChange != null && Math.abs(qtyChange) > 0) {
        if (qtyChangePct != null && Math.abs(qtyChangePct) >= 95 && Math.abs(weightChangePp) < 1.5) {
          status = 'Possible Corporate Action';
          attributionNote =
            'Large quantity jump with modest weight shift — check for stock split or bonus before assuming trading activity.';
        } else if (qtyChange > 0) {
          status = 'Qty Increased';
          attributionNote = 'Share/unit count increased (could reflect additions or inflows).';
        } else {
          status = 'Qty Decreased';
          attributionNote = 'Share/unit count decreased (could reflect trims or redemptions).';
        }
      } else if (Math.abs(weightChangePp) >= 0.01) {
        status = 'Weight Changed Only';
        attributionNote =
          qtyChange === 0
            ? 'Quantity unchanged — weight shift reflects price movement or overall AUM change, NOT confirmed buying/selling.'
            : 'Quantity unavailable — weight shift cannot be classified as a purchase or sale.';
      }

      allChanges.push({
        canonicalId: k,
        instrumentName: b.instrumentName,
        isin: b.isin || a.isin,
        resolvedSymbol: b.resolvedSymbol || a.resolvedSymbol,
        sector: b.sector,
        assetClass: b.assetClass,
        prevQty: a.quantity,
        currQty: b.quantity,
        qtyChange,
        qtyChangePct,
        prevWeightPct: a.weightPct,
        currWeightPct: b.weightPct,
        weightChangePp,
        prevValue: a.marketValue,
        currValue: b.marketValue,
        status,
        attributionNote,
      });
    }
  }

  allChanges.sort((a, b) => Math.abs(b.weightChangePp) - Math.abs(a.weightChangePp));

  // Sector rotation
  const secPrev = new Map<string, number>();
  const secCurr = new Map<string, number>();
  for (const h of prev.holdings) {
    if (!h.isDerivative) secPrev.set(h.sector, (secPrev.get(h.sector) || 0) + h.weightPct);
  }
  for (const h of curr.holdings) {
    if (!h.isDerivative) secCurr.set(h.sector, (secCurr.get(h.sector) || 0) + h.weightPct);
  }
  const allSectors = new Set([...secPrev.keys(), ...secCurr.keys()]);
  const sectorRotation = Array.from(allSectors)
    .map((sector) => {
      const p = secPrev.get(sector) || 0;
      const c = secCurr.get(sector) || 0;
      return { sector, prevWeightPct: p, currWeightPct: c, changePp: c - p };
    })
    .sort((a, b) => Math.abs(b.changePp) - Math.abs(a.changePp));

  const top10Sum = (s: MfPortfolioSnapshot) =>
    sum(
      s.holdings
        .filter((h) => !h.isDerivative && !h.isCashEquivalent)
        .sort((a, b) => b.weightPct - a.weightPct)
        .slice(0, 10)
        .map((h) => h.weightPct),
    );
  const prevTop10Pct = top10Sum(prev);
  const currTop10Pct = top10Sum(curr);

  return {
    schemeFamilyKey: curr.schemeFamilyKey,
    prevDate: prev.snapshotDate,
    currDate: curr.snapshotDate,
    prevCashWeightPct: prev.cashWeightPct,
    currCashWeightPct: curr.cashWeightPct,
    cashChangePp: curr.cashWeightPct - prev.cashWeightPct,
    prevTop10Pct,
    currTop10Pct,
    top10ChangePp: currTop10Pct - prevTop10Pct,
    newEntries: allChanges.filter((c) => c.status === 'New'),
    exits: allChanges.filter((c) => c.status === 'Exited'),
    qtyIncreases: allChanges.filter((c) => c.status === 'Qty Increased'),
    qtyDecreases: allChanges.filter((c) => c.status === 'Qty Decreased'),
    weightOnlyChanges: allChanges.filter((c) => c.status === 'Weight Changed Only'),
    allChanges,
    sectorRotation,
    warnings,
  };
}

/* ── Deterministic Factual Insights ─────────────────────────────────────── */

export function generateMfInsights(params: {
  schemeName: string;
  overlapResults?: MfOverlapResult[];
  lookThrough?: LookThroughResult | null;
  rollingOutperfPct?: number | null;
  rollingWindowLabel?: string;
  directTerPct?: number | null;
  regularTerPct?: number | null;
  staleDisclosureCount?: number;
  calculatedAt?: string;
}): MfInsight[] {
  const calculatedAt = params.calculatedAt || new Date().toISOString().slice(0, 10);
  const out: MfInsight[] = [];

  if (params.overlapResults) {
    const high = [...params.overlapResults]
      .filter((r) => r.weightedOverlapPct > 0)
      .sort((a, b) => b.weightedOverlapPct - a.weightedOverlapPct)[0];
    if (high) {
      out.push({
        id: 'overlap-top',
        title: `Weighted overlap between ${high.fundA.name} and ${high.fundB.name}`,
        detail: `Common disclosed positions account for ${high.weightedOverlapPct.toFixed(1)}% (${high.sharedCount} shared securities, Jaccard ${high.jaccardSimilarityPct.toFixed(1)}%).`,
        metric: `${high.weightedOverlapPct.toFixed(1)}%`,
        calculatedAt,
        coverage: `${high.fundA.coveragePct.toFixed(0)}% / ${high.fundB.coveragePct.toFixed(0)}% disclosed`,
        period: `${high.fundA.snapshotDate || '—'} vs ${high.fundB.snapshotDate || '—'}`,
        targetTab: 'compare',
      });
    }
  }

  if (params.lookThrough) {
    const topIndirect = params.lookThrough.rows
      .filter((r) => r.indirectValue > 0 && r.coverageStatus !== 'unresolved')
      .sort((a, b) => b.indirectValue - a.indirectValue)[0];
    if (topIndirect) {
      out.push({
        id: 'lookthrough-top-indirect',
        title: `Largest indirect holding: ${topIndirect.instrumentName}`,
        detail: `Effective weight is ${topIndirect.effectiveWeightPct.toFixed(2)}% across direct holdings and ${topIndirect.contributingFundsCount} fund${topIndirect.contributingFundsCount === 1 ? '' : 's'}.`,
        metric: `${topIndirect.effectiveWeightPct.toFixed(2)}%`,
        calculatedAt,
        coverage: params.lookThrough.oldestDisclosureDate ? `Disclosed ${params.lookThrough.oldestDisclosureDate}` : 'Estimated',
        period: params.lookThrough.valuationDate,
      });
    }
  }

  if (
    params.directTerPct != null &&
    params.regularTerPct != null &&
    params.regularTerPct > params.directTerPct
  ) {
    const diff = params.regularTerPct - params.directTerPct;
    out.push({
      id: 'ter-gap',
      title: 'Regular plan has a higher published expense ratio',
      detail: `The Regular plan TER (${params.regularTerPct.toFixed(2)}%) exceeds the Direct plan (${params.directTerPct.toFixed(2)}%) by ${diff.toFixed(2)} percentage points per year.`,
      metric: `+${diff.toFixed(2)} pp`,
      calculatedAt,
      coverage: 'Published/verified TER input',
      period: 'Current annualised rate',
      targetTab: 'expenses',
    });
  }

  if (params.rollingOutperfPct != null && params.rollingWindowLabel) {
    out.push({
      id: 'rolling-outperf',
      title: `Historical ${params.rollingWindowLabel} rolling outperformance`,
      detail: `${params.schemeName} outperformed its selected benchmark in ${params.rollingOutperfPct.toFixed(1)}% of observed rolling windows. Past frequency does not guarantee future results.`,
      metric: `${params.rollingOutperfPct.toFixed(1)}%`,
      calculatedAt,
      coverage: 'Synchronized NAV vs benchmark closes',
      period: params.rollingWindowLabel,
      targetTab: 'performance',
    });
  }

  if (params.staleDisclosureCount && params.staleDisclosureCount > 0) {
    out.push({
      id: 'stale-disclosures',
      title: `${params.staleDisclosureCount} portfolio disclosure${params.staleDisclosureCount === 1 ? ' is' : 's are'} more than 60 days old`,
      detail: 'Import the latest monthly AMC portfolio spreadsheet to refresh overlap and look-through estimates.',
      metric: `${params.staleDisclosureCount} stale`,
      calculatedAt,
      coverage: 'Local disclosure store',
      period: 'As of today',
      targetTab: 'holdings',
    });
  }

  return out;
}
