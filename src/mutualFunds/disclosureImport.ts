import { inspect, parse, workbook, type FileData, type Review } from '../portfolio/csv';
import { indexListings, type HoldingLine } from '../portfolio/holdings';
import { book } from '../portfolio/model';
import { normalizeSnapshotFromHoldingLines } from './overlapEngine';
import type { MfPortfolioSnapshot } from './types';

export interface ParsedDisclosurePreview {
  fileData: FileData;
  review: Review;
  lines: HoldingLine[];
  detectedDate: string;
  publishedTotalValue: number | null;
  publishedWeightTotalPct: number | null;
  reconciliationTolerance: number | null;
  derivativeNotionalTotal: number;
  sourceFormat: MfPortfolioSnapshot['sourceFormat'];
}

function detectFormat(filename: string): MfPortfolioSnapshot['sourceFormat'] {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.xlsx')) return 'xlsx';
  if (lower.endsWith('.xls')) return 'xls';
  if (lower.endsWith('.tsv')) return 'tsv';
  if (lower.endsWith('.pdf')) return 'pdf';
  return 'csv';
}

/**
 * Reuses AXIOM's existing local spreadsheet/CSV/PDF parsers and security master (`listings.json`)
 * to parse an AMC monthly portfolio disclosure completely offline in the browser.
 */
export async function parseLocalAmcDisclosureFile(
  file: File,
  currency = 'INR',
): Promise<ParsedDisclosurePreview> {
  const format = detectFormat(file.name);
  let fileData: FileData;

  if (format === 'xlsx' || format === 'xls') {
    const ab = await file.arrayBuffer();
    fileData = await workbook(ab);
  } else if (format === 'pdf') {
    const pdfMod = await import('../portfolio/pdf');
    const ab = await file.arrayBuffer();
    const ctrl = new AbortController();
    const extracted = await pdfMod.readPdf(
      ab,
      ctrl.signal,
      (_retry, submit) => submit(''),
      () => undefined,
    );
    const activeSheet = extracted.sheets[extracted.index] || extracted.sheets[0];
    if (!activeSheet || !activeSheet.grid.length) {
      throw new Error(
        'No readable portfolio disclosure table found in this PDF. Please upload an Excel (.xlsx/.xls) or CSV disclosure file.',
      );
    }
    fileData = parse(activeSheet.grid.map((r) => r.join(',')).join('\n'));
  } else {
    const text = await file.text();
    fileData = parse(text);
  }

  const listingsMod = await import('../portfolio/listings.json');
  const master = indexListings(listingsMod.default.listings);

  const review = inspect(fileData, {
    b: book(),
    master,
    account: 'Main',
    asset: 'Indian',
    currency,
    format: 'Auto',
    skip: [],
    keep: [],
    batch: `mf-disc-${Date.now()}`,
  });

  if (!review.analysis) {
    throw new Error(
      'This file does not appear to be a supported mutual fund portfolio disclosure table. Ensure columns include Instrument/Name, ISIN, Quantity, Market Value, and/or % to Net Assets.',
    );
  }

  const a = review.analysis;
  const lines: HoldingLine[] = a.lines.map((x, i) => ({
    ...x,
    status: review.preview[i]?.status || 'Ready',
    issues: review.preview[i]?.issues || [],
  }));

  const publishedTotalValue = a.published ? Number(a.published) : null;
  const publishedWeightTotalPct = a.publishedWeight ? Number(a.publishedWeight) * 100 : null;
  const reconciliationTolerance = a.tolerance ? Number(a.tolerance) : null;
  const derivativeNotionalTotal = a.exposure ? Number(a.exposure) : 0;

  return {
    fileData,
    review,
    lines,
    detectedDate:
      fileData.detectedStatementDate || new Date().toISOString().slice(0, 10),
    publishedTotalValue:
      publishedTotalValue != null && Number.isFinite(publishedTotalValue)
        ? publishedTotalValue
        : null,
    publishedWeightTotalPct:
      publishedWeightTotalPct != null && Number.isFinite(publishedWeightTotalPct)
        ? publishedWeightTotalPct
        : null,
    reconciliationTolerance:
      reconciliationTolerance != null && Number.isFinite(reconciliationTolerance)
        ? reconciliationTolerance
        : null,
    derivativeNotionalTotal: Number.isFinite(derivativeNotionalTotal)
      ? derivativeNotionalTotal
      : 0,
    sourceFormat: format,
  };
}

export function finalizeDisclosureSnapshot(params: {
  preview: ParsedDisclosurePreview;
  schemeFamilyKey: string;
  schemeCode?: string;
  schemeName: string;
  amc?: string;
  snapshotDate: string;
  publicationDate?: string | null;
  currency?: string;
  sourceName: string;
  notes?: string;
}): MfPortfolioSnapshot {
  return normalizeSnapshotFromHoldingLines({
    schemeFamilyKey: params.schemeFamilyKey,
    schemeCode: params.schemeCode,
    schemeName: params.schemeName,
    amc: params.amc,
    snapshotDate: params.snapshotDate,
    publicationDate: params.publicationDate ?? null,
    currency: params.currency || 'INR',
    sourceName: params.sourceName,
    sourceFormat: params.preview.sourceFormat,
    sourceReference: params.sourceName,
    publishedTotalValue: params.preview.publishedTotalValue,
    publishedWeightTotalPct: params.preview.publishedWeightTotalPct,
    reconciliationTolerance: params.preview.reconciliationTolerance,
    derivativeNotionalTotal: params.preview.derivativeNotionalTotal,
    lines: params.preview.lines,
    notes: params.notes,
  });
}

export function exportHoldingsToCsv(snapshot: MfPortfolioSnapshot): string {
  const escape = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    'Instrument',
    'ISIN',
    'Resolved Symbol',
    'Sector',
    'Asset Class',
    'Quantity',
    `Market Value (${snapshot.currency})`,
    'Weight %',
    'Country',
    'Resolution',
  ];
  const rows = snapshot.holdings.map((h) => [
    h.instrumentName,
    h.isin || '',
    h.resolvedSymbol || '',
    h.sector,
    h.assetClass,
    h.quantity ?? '',
    h.marketValue.toFixed(2),
    h.weightPct.toFixed(4),
    h.country,
    h.resolutionConfidence,
  ]);
  return [header, ...rows].map((r) => r.map(escape).join(',')).join('\n');
}
