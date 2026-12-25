import type {
  NewsEventCategory,
  SecurityMapping,
  SentimentLabel,
  SentimentResult,
} from './types';

export interface SentimentProvider {
  name: string;
  analyze(title: string, description: string): SentimentResult;
}

const EVENT_RULES: ReadonlyArray<{ category: NewsEventCategory; pattern: RegExp }> = [
  { category: 'rbi', pattern: /\b(rbi|reserve bank of india|mpc meeting|repo rate|reverse repo|shaktikanta|sanjay malhotra)\b/i },
  { category: 'federal_reserve', pattern: /\b(federal reserve|\bfed\b|fomc|powell|fed rate|fed minutes)\b/i },
  { category: 'interest_rates', pattern: /\b(interest rate|rate cut|rate hike|rate pause|basis points|bps|repo rate|policy rate|treasury yield|bond yield)\b/i },
  { category: 'inflation', pattern: /\b(inflation|cpi|wpi|pce|core inflation|consumer price)\b/i },
  { category: 'government_policy', pattern: /\b(government policy|union budget|budget|fiscal|tariff|tariffs|subsidy|ministry|tax regime|gst council)\b/i },
  { category: 'regulatory', pattern: /\b(sebi|sec |regulatory|regulator|penalty|fined|probe|ban|crackdown|compliance|cftc|rbi directive)\b/i },
  { category: 'earnings', pattern: /\b(earnings|quarterly results|q[1-4]\s?(fy)?\d{0,2}|net profit|revenue|ebitda|eps|margin|guidance|results)\b/i },
  { category: 'mergers_acquisitions', pattern: /\b(merger|merge|acquisition|acquire|acquires|takeover|buyout|stake sale|joint venture)\b/i },
  { category: 'buyback', pattern: /\b(buyback|share repurchase|repurchase program)\b/i },
  { category: 'dividend', pattern: /\b(dividend|interim dividend|final dividend|special dividend|payout)\b/i },
  { category: 'stock_split', pattern: /\b(stock split|share split|sub-division)\b/i },
  { category: 'bonus_issue', pattern: /\b(bonus issue|bonus shares|bonus ratio)\b/i },
  { category: 'ipo', pattern: /\b(ipo|initial public offering|listing debut|drhp|rhp|fpo)\b/i },
  { category: 'credit_rating', pattern: /\b(credit rating|moody|fitch|s&p|crisil|icra|care ratings|outlook revised|rating upgrade|rating downgrade)\b/i },
  { category: 'leadership_resignation', pattern: /\b(resigns|resignation|steps down|stepped down|ousted|fired|exits as ceo|departing ceo)\b/i },
  { category: 'management_change', pattern: /\b(appoints|appointed|new ceo|new cfo|managing director|management change|board reshuffle|named ceo)\b/i },
  { category: 'product_launch', pattern: /\b(launches|launched|unveils|unveiled|new product|rollout|release|introduces)\b/i },
  { category: 'legal', pattern: /\b(lawsuit|sued|court|verdict|settlement|litigation|indicted|antitrust|subpoena)\b/i },
  { category: 'institutional_activity', pattern: /\b(fii|dii|institutional|block deal|bulk deal|etf inflows|etf outflows|stake buy)\b/i },
  { category: 'crypto', pattern: /\b(bitcoin|btc|ethereum|eth|solana|crypto|blockchain|defi|mainnet|protocol|halving|stablecoin|exchange listing|delisting|token unlock|outage)\b/i },
  { category: 'geopolitical', pattern: /\b(war|conflict|sanctions|geopolitical|middle east|tariff war|border|missile|trade war)\b/i },
  { category: 'commodity', pattern: /\b(gold|silver|crude oil|brent|wti|opec|copper|iron ore|natural gas|commodity)\b/i },
  { category: 'corporate_announcement', pattern: /\b(contract|order win|expansion|capex|deal|partnership|filing|announces|announced)\b/i },
];

export function classifyEventCategories(title: string, description: string): NewsEventCategory[] {
  const hay = `${title} ${description}`;
  const out = new Set<NewsEventCategory>();
  for (const rule of EVENT_RULES) {
    if (rule.pattern.test(hay)) out.add(rule.category);
  }
  if (out.size === 0) out.add('corporate_announcement');
  return Array.from(out);
}

const CONTEXT_PHRASES: ReadonlyArray<{ pattern: RegExp; weight: number; label: string }> = [
  // Strong contextual overrides (evaluated first)
  { pattern: /\b(fell|declined|dropped|slipped|contracted)\s+less\s+than\s+(expected|forecast|estimated|feared)\b/i, weight: 28, label: 'Better-than-feared decline' },
  { pattern: /\b(rose|grew|increased|jumped|surged)\s+but\s+(missed|below|short of)\s+(estimates?|expectations?|forecasts?)\b/i, weight: -28, label: 'Growth missed expectations' },
  { pattern: /\b(beat|beats|topped|exceeded|surpassed)\s+(estimates?|expectations?|forecasts?|consensus)\b/i, weight: 36, label: 'Beat expectations' },
  { pattern: /\b(missed|misses|fell short of|below)\s+(estimates?|expectations?|forecasts?|consensus)\b/i, weight: -34, label: 'Missed expectations' },
  { pattern: /\b(cuts?|lowers?|slashes?|reduces?|trims?)\s+(full[- ]year\s+|fy\d{2}\s+|future\s+)?guidance\b/i, weight: -44, label: 'Lowered guidance' },
  { pattern: /\b(raises?|lifts?|hikes?|upgrades?)\s+(full[- ]year\s+|fy\d{2}\s+|future\s+)?guidance\b/i, weight: 40, label: 'Raised guidance' },
  { pattern: /\b(regulatory\s+)?(penalty|fine|fined|sanction|ban|crackdown|enforcement action)\b/i, weight: -38, label: 'Regulatory penalty/action' },
  { pattern: /\b(exchange\s+)?outage|hack(ed)?|exploit|breach|insolvency|bankruptcy|halted withdrawals\b/i, weight: -52, label: 'Operational/security disruption' },
  { pattern: /\b(buyback|share repurchase)\b/i, weight: 26, label: 'Share buyback' },
  { pattern: /\b(wins?|won|secures?|secured|bags?|bagged)\s+[\w\s$₹.,-]{0,40}\b(contract|order|deal|mandate)\b/i, weight: 34, label: 'Contract/order win' },
  { pattern: /\b(loses?|lost)\s+(a\s+)?(major\s+|key\s+|large\s+)?(contract|order|deal|client)\b/i, weight: -36, label: 'Contract loss' },
  { pattern: /\b(delists?|delisting)\b/i, weight: -36, label: 'Exchange delisting' },
  { pattern: /\b(rating\s+upgrade|upgrades?\s+to\s+buy|price\s+target\s+raised)\b/i, weight: 30, label: 'Rating upgrade' },
  { pattern: /\b(rating\s+downgrade|downgrades?\s+to\s+sell|price\s+target\s+cut)\b/i, weight: -32, label: 'Rating downgrade' },
  { pattern: /\b(record|all[- ]time)\s+(high|profit|revenue|earnings)\b/i, weight: 30, label: 'Record high/result' },
  { pattern: /\b(52[- ]week\s+low|profit\s+warning|warning)\b/i, weight: -30, label: 'Weakness/warning' },
  { pattern: /\b(etf\s+inflows?|strong\s+inflows?|institutional\s+buying)\b/i, weight: 26, label: 'Institutional inflows' },
  { pattern: /\b(etf\s+outflows?|heavy\s+outflows?|sell[- ]?off|rout|plunge[sd]?|crash(ed|es)?|tumble[sd]?)\b/i, weight: -32, label: 'Selling pressure' },
  { pattern: /\b(surge[sd]?|soar[sd]?|rally|rallies|rallied|jump[sd]?|gain[sd]?|rebound[sd]?)\b/i, weight: 22, label: 'Positive price move' },
  { pattern: /\b(drop[sd]?|fall[s]?|fell|decline[sd]?|slump[sd]?|sink[s]?|slide[sd]?)\b/i, weight: -20, label: 'Negative price move' },
  { pattern: /\b(lawsuit|sued|probe|investigation|fraud|default|downgrade|loss widens|net loss|layoffs|resigns|steps down)\b/i, weight: -28, label: 'Legal/governance risk' },
  { pattern: /\b(approval|approved|clearance|patent|breakthrough|partnership|expansion|special dividend|dividend hike|bonus issue)\b/i, weight: 24, label: 'Constructive corporate event' },
  { pattern: /\b(rate\s+cut|easing|dovish|cooling\s+inflation|inflation\s+eases)\b/i, weight: 22, label: 'Supportive macro' },
  { pattern: /\b(rate\s+hike|hawkish|inflation\s+surges|stagflation|recession)\b/i, weight: -26, label: 'Restrictive macro' },
];

const UNCERTAINTY_RE =
  /\b(unconfirmed|rumou?r(ed|s)?|reportedly|sources say|alleged(ly)?|may|might|could|potentially|speculat(ed|ion)|weighs?|exploring|in talks|considering)\b/i;

const OPINION_RE =
  /\b(opinion|editorial|commentary|why i|should you buy|analyst says|expects?|forecast[s]?|predict[s]?|outlook|bullish case|bearish case|my view)\b/i;

const NEGATION_PREFIX_RE =
  /\b(no|not|never|unlikely|denies|denied|dismissed|avoids?|avoided|without|fails?\s+to|failed\s+to)\s+[\w\s]{0,18}$/i;

function scoreToLabel(score: number, hasUncertainty: boolean, hasContradiction: boolean): SentimentLabel {
  if (hasContradiction) return 'Mixed';
  if (hasUncertainty && Math.abs(score) < 28) return 'Uncertain';
  if (score >= 45) return 'Strongly Positive';
  if (score >= 15) return 'Positive';
  if (score <= -45) return 'Strongly Negative';
  if (score <= -15) return 'Negative';
  return 'Neutral';
}

export function analyzeFinancialSentiment(title: string, description = ''): SentimentResult {
  const full = `${title}. ${description}`.trim();
  if (!full || full.length < 4) {
    return {
      score: 0,
      label: 'Uncertain',
      confidence: 20,
      isOpinionOrForecast: false,
      hasNegation: false,
      hasUncertainty: true,
      hasContradiction: false,
      drivers: ['Insufficient text'],
      engine: 'deterministic_financial_rules',
    };
  }

  let rawScore = 0;
  let posHits = 0;
  let negHits = 0;
  let hasNegation = false;
  const drivers: string[] = [];

  for (const rule of CONTEXT_PHRASES) {
    const match = rule.pattern.exec(full);
    if (!match) continue;
    const prefix = full.slice(Math.max(0, match.index - 28), match.index);
    const negated = NEGATION_PREFIX_RE.test(prefix);
    let contribution = rule.weight;
    if (negated) {
      hasNegation = true;
      contribution = -Math.round(rule.weight * 0.65);
      drivers.push(`Negated: ${rule.label}`);
    } else {
      drivers.push(rule.label);
    }
    rawScore += contribution;
    if (contribution > 0) posHits += 1;
    else if (contribution < 0) negHits += 1;
  }

  const hasUncertainty = UNCERTAINTY_RE.test(full);
  const isOpinionOrForecast = OPINION_RE.test(full);
  const hasContradiction =
    (posHits > 0 && negHits > 0 && Math.abs(rawScore) < 35) ||
    /\b(but|however|despite|although|yet)\b/i.test(title) && posHits > 0 && negHits > 0;

  if (hasUncertainty) {
    rawScore = Math.round(rawScore * 0.6);
    drivers.push('Uncertainty/speculation dampener');
  }
  if (isOpinionOrForecast) {
    rawScore = Math.round(rawScore * 0.85);
    drivers.push('Opinion/forecast phrasing');
  }

  const score = Math.max(-100, Math.min(100, Math.round(rawScore)));
  const label = scoreToLabel(score, hasUncertainty, hasContradiction);

  let confidence = 45 + Math.min(35, drivers.length * 10);
  if (description.trim().length > 40) confidence += 8;
  if (hasUncertainty) confidence -= 18;
  if (hasContradiction) confidence -= 14;
  if (isOpinionOrForecast) confidence -= 10;
  confidence = Math.max(15, Math.min(92, confidence));

  return {
    score,
    label,
    confidence,
    isOpinionOrForecast,
    hasNegation,
    hasUncertainty,
    hasContradiction,
    drivers: drivers.slice(0, 5),
    engine: 'deterministic_financial_rules',
  };
}

/**
 * Evaluates asymmetric instrument-level sentiment when an article names multiple companies
 * (e.g., "Company A wins contract previously held by Company B").
 */
export function applyInstrumentSentiment(
  title: string,
  description: string,
  base: SentimentResult,
  securities: SecurityMapping[],
): SecurityMapping[] {
  if (securities.length < 2) {
    return securities.map((s) => ({
      ...s,
      instrumentSentiment: {
        label: base.label,
        score: base.score,
        reason: base.drivers[0] || 'Article-level financial sentiment',
      },
    }));
  }

  const full = `${title}. ${description}`;
  const winFromRe = /([A-Za-z0-9&. ]{2,35})\s+(?:wins?|won|takes?|secures?|snatches?|replaces?)\s+[\w\s$₹,-]{0,40}(?:from|previously held by|held by|rival|competitor)\s+([A-Za-z0-9&. ]{2,35})/i;
  const hit = winFromRe.exec(full);

  return securities.map((sec) => {
    const tokens = [
      sec.symbol.replace(/\.(NS|BO)$/, '').replace(/-USD$/, '').toLowerCase(),
      sec.matchedTerm.toLowerCase(),
      sec.name.split(' ')[0].toLowerCase(),
    ].filter((t) => t.length >= 2);

    if (hit) {
      const winnerSide = hit[1].toLowerCase();
      const loserSide = hit[2].toLowerCase();
      if (tokens.some((t) => winnerSide.includes(t))) {
        return {
          ...sec,
          instrumentSentiment: {
            label: 'Positive',
            score: 42,
            reason: 'Identified as beneficiary/winner in competitive development',
          },
        };
      }
      if (tokens.some((t) => loserSide.includes(t))) {
        return {
          ...sec,
          instrumentSentiment: {
            label: 'Negative',
            score: -38,
            reason: 'Identified as displaced/losing counterparty in competitive development',
          },
        };
      }
    }

    if (sec.relevance === 'indirect' && base.hasContradiction) {
      return {
        ...sec,
        instrumentSentiment: {
          label: 'Uncertain',
          score: 0,
          reason: 'Indirect mention in mixed headline — impact uncertain',
        },
      };
    }

    return {
      ...sec,
      instrumentSentiment: {
        label: base.label,
        score: base.score,
        reason: base.drivers[0] || 'Article-level contextual sentiment',
      },
    };
  });
}

export const defaultDeterministicSentimentProvider: SentimentProvider = {
  name: 'AXIOM Deterministic Financial Rules Engine',
  analyze: analyzeFinancialSentiment,
};
