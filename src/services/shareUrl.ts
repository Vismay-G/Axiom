import type { DcfAssumptions, WaccInputs } from '../types/valuation';

export interface SharedModelParams {
  symbol?: string;
  assumptionsPatch?: Partial<DcfAssumptions>;
  waccPatch?: Partial<WaccInputs>;
}

/**
 * Encodes active ticker and DCF/WACC assumptions into compact URL query params:
 * e.g. /?t=RELIANCE.NS&g=11.5&m=16.0&tg=4.5&wacc=10.8
 */
export function buildShareUrl(
  symbol: string,
  assumptions: DcfAssumptions,
  effectiveWacc: number,
  waccInputs: WaccInputs,
  isBank: boolean,
): string {
  const params = new URLSearchParams();
  params.set('t', symbol);
  if (isBank) {
    params.set('roe', assumptions.roe.toFixed(1));
    params.set('ret', assumptions.retentionRatio.toFixed(1));
  } else {
    params.set('g', assumptions.revenueGrowth.toFixed(1));
    params.set('m', assumptions.ebitMargin.toFixed(1));
    params.set('capex', assumptions.capexPctRev.toFixed(1));
  }
  params.set('tax', assumptions.taxRate.toFixed(1));
  params.set('tg', assumptions.terminalGrowth.toFixed(1));
  params.set('wacc', effectiveWacc.toFixed(2));
  params.set('h', String(assumptions.horizonYears));
  params.set('tv', assumptions.terminalMethod);
  params.set('rf', waccInputs.riskFreeRate.toFixed(2));
  params.set('beta', waccInputs.beta.toFixed(2));

  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?${params.toString()}`;
}

export function parseShareUrl(search: string): SharedModelParams | null {
  const params = new URLSearchParams(search);
  const symbol = params.get('t')?.trim().toUpperCase();
  if (!symbol && !params.has('g') && !params.has('wacc')) {
    return null;
  }

  const assumptionsPatch: Partial<DcfAssumptions> = {};
  const waccPatch: Partial<WaccInputs> = {};

  const num = (key: string): number | undefined => {
    const raw = params.get(key);
    if (raw === null) return undefined;
    const v = Number(raw);
    return Number.isFinite(v) ? v : undefined;
  };

  const g = num('g');
  if (g !== undefined) assumptionsPatch.revenueGrowth = g;

  const m = num('m');
  if (m !== undefined) assumptionsPatch.ebitMargin = m;

  const roe = num('roe');
  if (roe !== undefined) assumptionsPatch.roe = roe;

  const ret = num('ret');
  if (ret !== undefined) assumptionsPatch.retentionRatio = ret;

  const tax = num('tax');
  if (tax !== undefined) assumptionsPatch.taxRate = tax;

  const capex = num('capex');
  if (capex !== undefined) assumptionsPatch.capexPctRev = capex;

  const tg = num('tg');
  if (tg !== undefined) assumptionsPatch.terminalGrowth = tg;

  const wacc = num('wacc');
  if (wacc !== undefined) {
    assumptionsPatch.useCustomWacc = true;
    assumptionsPatch.waccOverride = wacc;
  }

  const h = num('h');
  if (h === 5 || h === 10) assumptionsPatch.horizonYears = h;

  const tv = params.get('tv');
  if (tv === 'gordon' || tv === 'multiple') assumptionsPatch.terminalMethod = tv;

  const rf = num('rf');
  if (rf !== undefined) waccPatch.riskFreeRate = rf;

  const beta = num('beta');
  if (beta !== undefined) waccPatch.beta = beta;

  return {
    symbol: symbol || undefined,
    assumptionsPatch: Object.keys(assumptionsPatch).length > 0 ? assumptionsPatch : undefined,
    waccPatch: Object.keys(waccPatch).length > 0 ? waccPatch : undefined,
  };
}
