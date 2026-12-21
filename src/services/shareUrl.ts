import type {
  AssetWorkspace,
  CryptoAssumptions,
  CryptoScenarioId,
  DcfAssumptions,
  ExperienceMode,
  SipAssumptions,
  WaccInputs,
} from '../types/valuation';

export interface SharedModelParams {
  experience?: ExperienceMode;
  workspace?: AssetWorkspace;
  symbol?: string;
  assumptionsPatch?: Partial<DcfAssumptions>;
  waccPatch?: Partial<WaccInputs>;
  fundId?: string;
  sipPatch?: Partial<SipAssumptions>;
  cryptoSymbol?: string;
  cryptoPatch?: Partial<CryptoAssumptions>;
}

/**
 * Encodes active equity ticker and DCF/WACC assumptions into compact URL query params:
 * e.g. /?t=RELIANCE.NS&g=11.5&m=16.0&tg=4.5&wacc=10.8
 */
export function buildShareUrl(
  symbol: string,
  assumptions: DcfAssumptions,
  effectiveWacc: number,
  waccInputs: WaccInputs,
  isBank: boolean,
  experience?: ExperienceMode,
): string {
  const params = new URLSearchParams();
  params.set('t', symbol);
  if (experience) params.set('view', experience);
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

  const base =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://axiom-dcf.vercel.app/';
  return `${base}?${params.toString()}`;
}

/**
 * Encodes Mutual Fund ID & SIP/Lump-Sum inputs into a shareable deep link.
 */
export function buildFundShareUrl(
  fundId: string,
  sip: SipAssumptions,
  experience?: ExperienceMode,
): string {
  const params = new URLSearchParams();
  params.set('ws', 'funds');
  params.set('mf', fundId);
  if (experience) params.set('view', experience);
  params.set('sip', String(Math.round(sip.monthlySip)));
  params.set('lump', String(Math.round(sip.initialLumpSum)));
  params.set('step', String(Math.round(sip.annualStepUpPct)));
  params.set('yr', String(Math.round(sip.horizonYears)));
  params.set('cagr', sip.expectedCagrPct.toFixed(1));

  const base =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://axiom-dcf.vercel.app/';
  return `${base}?${params.toString()}`;
}

/**
 * Encodes Crypto token symbol & scenario assumptions into a shareable deep link.
 */
export function buildCryptoShareUrl(
  symbol: string,
  assumptions: CryptoAssumptions,
  experience?: ExperienceMode,
): string {
  const params = new URLSearchParams();
  params.set('ws', 'crypto');
  params.set('c', symbol);
  if (experience) params.set('view', experience);
  params.set('sc', assumptions.scenario);
  params.set('mcap', assumptions.targetMarketCapUsd.toFixed(1));
  params.set('dil', String(Math.round(assumptions.supplyDilutionPct)));

  const base =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://axiom-dcf.vercel.app/';
  return `${base}?${params.toString()}`;
}

export function parseShareUrl(search: string): SharedModelParams | null {
  const params = new URLSearchParams(search);

  const rawView = params.get('view')?.trim().toLowerCase();
  const explicitView: ExperienceMode | undefined =
    rawView === 'snapshot' || rawView === 'terminal'
      ? (rawView as ExperienceMode)
      : undefined;

  const num = (key: string): number | undefined => {
    const raw = params.get(key);
    if (raw === null) return undefined;
    const v = Number(raw);
    return Number.isFinite(v) ? v : undefined;
  };

  const ws = params.get('ws')?.trim().toLowerCase();
  if (ws === 'funds' || params.has('mf')) {
    const fundId = params.get('mf')?.trim();
    const sipPatch: Partial<SipAssumptions> = {};
    const sip = num('sip');
    if (sip !== undefined && sip >= 0) sipPatch.monthlySip = sip;
    const lump = num('lump');
    if (lump !== undefined && lump >= 0) sipPatch.initialLumpSum = lump;
    const step = num('step');
    if (step !== undefined && step >= 0 && step <= 50) sipPatch.annualStepUpPct = step;
    const yr = num('yr');
    if (yr !== undefined && yr >= 1 && yr <= 25) sipPatch.horizonYears = Math.round(yr);
    const cagr = num('cagr');
    if (cagr !== undefined && cagr >= 1 && cagr <= 40) sipPatch.expectedCagrPct = cagr;

    if (!fundId && Object.keys(sipPatch).length === 0) return null;
    return {
      experience: explicitView ?? 'terminal',
      workspace: 'mutual_funds',
      fundId: fundId || undefined,
      sipPatch: Object.keys(sipPatch).length > 0 ? sipPatch : undefined,
    };
  }

  if (ws === 'crypto' || params.has('c')) {
    const cryptoSymbol = params.get('c')?.trim().toUpperCase();
    const cryptoPatch: Partial<CryptoAssumptions> = {};
    const sc = params.get('sc')?.trim().toLowerCase();
    if (sc === 'conservative' || sc === 'base' || sc === 'bull') {
      cryptoPatch.scenario = sc as CryptoScenarioId;
    }
    const mcap = num('mcap');
    if (mcap !== undefined && mcap > 0) cryptoPatch.targetMarketCapUsd = mcap;
    const dil = num('dil');
    if (dil !== undefined && dil >= 0 && dil <= 100) {
      cryptoPatch.supplyDilutionPct = dil;
    }

    if (!cryptoSymbol && Object.keys(cryptoPatch).length === 0) return null;
    return {
      experience: explicitView ?? 'terminal',
      workspace: 'crypto',
      cryptoSymbol: cryptoSymbol || undefined,
      cryptoPatch: Object.keys(cryptoPatch).length > 0 ? cryptoPatch : undefined,
    };
  }

  const symbol = params.get('t')?.trim().toUpperCase();
  if (!symbol && !params.has('g') && !params.has('wacc')) {
    if (explicitView) {
      return { experience: explicitView };
    }
    return null;
  }

  const assumptionsPatch: Partial<DcfAssumptions> = {};
  const waccPatch: Partial<WaccInputs> = {};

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
    experience: explicitView ?? 'terminal',
    symbol: symbol || undefined,
    assumptionsPatch: Object.keys(assumptionsPatch).length > 0 ? assumptionsPatch : undefined,
    waccPatch: Object.keys(waccPatch).length > 0 ? waccPatch : undefined,
  };
}
