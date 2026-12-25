import { SEED_CRYPTO_TOKENS } from '../data/seedCrypto';
import { SEED_TICKERS } from '../data/seedTickers';
import type { AssetWorkspace } from '../types/valuation';
import type { SecurityMapping, SecurityRelevanceKind } from './types';

export interface SecurityIndexEntry {
  symbol: string;
  name: string;
  workspace: AssetWorkspace;
  sector: string;
  aliases: string[];
  subsidiaries?: string[];
  isCrypto?: boolean;
  providerId?: string;
}

export interface MappingOverride {
  articleId: string;
  removeSymbols?: string[];
  addSymbols?: Array<{ symbol: string; name: string; workspace: AssetWorkspace }>;
  updatedAt: string;
}

const MAPPING_OVERRIDES_KEY = 'axiom_news_mapping_overrides_v1';

// Common English words / short tickers requiring strong financial context to avoid false positives
const AMBIGUOUS_SYMBOLS = new Set([
  'IT', 'ON', 'IN', 'ALL', 'CAT', 'SOL', 'META', 'XRP', 'APP', 'NOW', 'OPEN',
  'LIFE', 'PLAY', 'REAL', 'ONE', 'LINK', 'DOT', 'NEAR', 'ARB', 'OP', 'UNI',
  'SUI', 'APT', 'ATOM', 'LOW', 'COST', 'VISA', 'V', 'C', 'F', 'T', 'GM', 'GE',
  'GS', 'PG', 'KO', 'HD', 'AI', 'CASH', 'GOLD', 'OIL', 'BANK', 'GAS',
]);

// Known parent-subsidiary / well-known aliases supplementing dynamic seed & listing metadata
const KNOWN_RELATIONS: ReadonlyArray<{
  symbol: string;
  aliases: string[];
  subsidiaries?: string[];
}> = [
  { symbol: 'RELIANCE.NS', aliases: ['reliance industries', 'ril', 'reliance'], subsidiaries: ['jio', 'reliance jio', 'reliance retail'] },
  { symbol: 'TCS.NS', aliases: ['tata consultancy services', 'tata consultancy', 'tcs'] },
  { symbol: 'HDFCBANK.NS', aliases: ['hdfc bank', 'hdfcbank'] },
  { symbol: 'INFY.NS', aliases: ['infosys', 'infy'] },
  { symbol: 'ICICIBANK.NS', aliases: ['icici bank', 'icicibank'] },
  { symbol: 'SBIN.NS', aliases: ['state bank of india', 'sbi'] },
  { symbol: 'BHARTIARTL.NS', aliases: ['bharti airtel', 'airtel'] },
  { symbol: 'LT.NS', aliases: ['larsen & toubro', 'larsen and toubro', 'l&t'] },
  { symbol: 'TATAMOTORS.NS', aliases: ['tata motors'], subsidiaries: ['jaguar land rover', 'jlr'] },
  { symbol: 'BAJFINANCE.NS', aliases: ['bajaj finance'] },
  { symbol: 'ITC.NS', aliases: ['itc limited', 'itc ltd'] },
  { symbol: 'SUNPHARMA.NS', aliases: ['sun pharma', 'sun pharmaceutical'] },
  { symbol: 'HINDUNILVR.NS', aliases: ['hindustan unilever', 'hul'] },
  { symbol: 'M&M.NS', aliases: ['mahindra & mahindra', 'mahindra and mahindra'] },
  { symbol: 'MARUTI.NS', aliases: ['maruti suzuki', 'maruti'] },
  { symbol: 'AAPL', aliases: ['apple inc', 'apple'], subsidiaries: ['iphone', 'app store'] },
  { symbol: 'MSFT', aliases: ['microsoft', 'msft'], subsidiaries: ['azure', 'linkedin', 'github'] },
  { symbol: 'NVDA', aliases: ['nvidia', 'nvda'] },
  { symbol: 'GOOGL', aliases: ['alphabet', 'google', 'googl'], subsidiaries: ['youtube', 'deepmind', 'waymo'] },
  { symbol: 'AMZN', aliases: ['amazon', 'amzn'], subsidiaries: ['aws', 'amazon web services', 'prime video'] },
  { symbol: 'META', aliases: ['meta platforms'], subsidiaries: ['instagram', 'whatsapp', 'facebook'] },
  { symbol: 'TSLA', aliases: ['tesla', 'tsla'] },
  { symbol: 'CAT', aliases: ['caterpillar inc', 'caterpillar'] },
  { symbol: 'BTC-USD', aliases: ['bitcoin', 'btc'] },
  { symbol: 'ETH-USD', aliases: ['ethereum', 'ether', 'eth'] },
  { symbol: 'SOL-USD', aliases: ['solana'] },
  { symbol: 'XRP-USD', aliases: ['ripple', 'xrp'] },
  { symbol: 'BNB-USD', aliases: ['binance coin', 'bnb'] },
  { symbol: 'ADA-USD', aliases: ['cardano'] },
  { symbol: 'DOGE-USD', aliases: ['dogecoin'] },
  { symbol: 'AVAX-USD', aliases: ['avalanche'] },
  { symbol: 'LINK-USD', aliases: ['chainlink'] },
  { symbol: 'DOT-USD', aliases: ['polkadot'] },
  { symbol: 'USDT-USD', aliases: ['tether', 'usdt'] },
  { symbol: 'USDC-USD', aliases: ['usd coin', 'usdc'] },
];

const FINANCIAL_CONTEXT_RE =
  /\b(stock|stocks|share|shares|equity|equities|earnings|revenue|profit|q[1-4]|fy\d{2}|nse|bse|nyse|nasdaq|dividend|buyback|ipo|guidance|downgrade|upgrade|rating|rally|slump|market cap|results|acquisition|merger|contract|order win|cloud deal|ceo|cfo|sec|sebi|rbi)\b/i;

const CRYPTO_CONTEXT_RE =
  /\b(crypto|cryptocurrency|bitcoin|btc|ethereum|eth|token|coin|blockchain|defi|staking|exchange|wallet|mainnet|upgrade|etf|spot etf|sec|halving|whale|liquidation|on-chain|stablecoin|protocol|network)\b/i;

const SECTOR_WORDS: ReadonlyArray<{ sector: string; pattern: RegExp }> = [
  { sector: 'Banking & Financials', pattern: /\b(banking|banks|lenders|nbfc|credit growth|net interest margin|nim|rbi rate|deposits)\b/i },
  { sector: 'IT Services', pattern: /\b(it sector|software services|tech outsourcing|it services|it stocks)\b/i },
  { sector: 'Semiconductors', pattern: /\b(semiconductor|semiconductors|chipmaker|chipmakers|chips|foundry|gpu)\b/i },
  { sector: 'Automobiles', pattern: /\b(auto sector|automakers|ev sales|electric vehicles|passenger vehicles|car sales)\b/i },
  { sector: 'Pharma & Healthcare', pattern: /\b(pharma sector|drugmakers|usfda|healthcare stocks|pharmaceuticals)\b/i },
  { sector: 'Energy & Conglomerate', pattern: /\b(crude oil|opec|refining|oil prices|natural gas|energy sector)\b/i },
  { sector: 'Digital Assets', pattern: /\b(crypto market|digital assets|altcoins|defi sector|stablecoins)\b/i },
  { sector: 'Metals & Mining', pattern: /\b(steel prices|metals sector|mining|iron ore|aluminium)\b/i },
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanCompanyName(name: string): string {
  return name
    .replace(/\b(Limited|Ltd\.?|Incorporated|Inc\.?|Corp\.?|Corporation|PLC|Holdings?|Co\.?)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildSecurityIndex(extraEntries: SecurityIndexEntry[] = []): SecurityIndexEntry[] {
  const map = new Map<string, SecurityIndexEntry>();

  const ensure = (entry: SecurityIndexEntry) => {
    const key = entry.symbol.toUpperCase();
    const existing = map.get(key);
    if (existing) {
      existing.aliases = Array.from(new Set([...existing.aliases, ...entry.aliases]));
      if (entry.subsidiaries) {
        existing.subsidiaries = Array.from(new Set([...(existing.subsidiaries || []), ...entry.subsidiaries]));
      }
      if (!existing.name && entry.name) existing.name = entry.name;
      return;
    }
    map.set(key, { ...entry, symbol: key });
  };

  for (const t of SEED_TICKERS) {
    const shortName = cleanCompanyName(t.name);
    ensure({
      symbol: t.symbol,
      name: t.name,
      workspace: t.symbol.endsWith('.NS') || t.symbol.endsWith('.BO') ? 'indian_stocks' : 'global_stocks',
      sector: t.sector,
      aliases: [shortName.toLowerCase(), t.name.toLowerCase()].filter((x) => x.length >= 3),
    });
  }

  for (const c of SEED_CRYPTO_TOKENS) {
    ensure({
      symbol: c.symbol,
      name: c.name,
      workspace: 'crypto',
      sector: 'Digital Assets',
      aliases: [c.name.toLowerCase()],
      isCrypto: true,
      providerId: c.symbol,
    });
  }

  for (const extra of extraEntries) {
    const shortName = cleanCompanyName(extra.name);
    ensure({
      ...extra,
      aliases: [shortName.toLowerCase(), extra.name.toLowerCase(), ...extra.aliases].filter((x) => x.length >= 3),
    });
  }

  for (const rel of KNOWN_RELATIONS) {
    const existing = map.get(rel.symbol.toUpperCase());
    if (existing) {
      existing.aliases = Array.from(new Set([...existing.aliases, ...rel.aliases]));
      existing.subsidiaries = Array.from(new Set([...(existing.subsidiaries || []), ...(rel.subsidiaries || [])]));
    } else {
      const isCrypto = rel.symbol.endsWith('-USD');
      const isIn = rel.symbol.endsWith('.NS') || rel.symbol.endsWith('.BO');
      ensure({
        symbol: rel.symbol,
        name: rel.aliases[0] ? rel.aliases[0].replace(/\b\w/g, (ch) => ch.toUpperCase()) : rel.symbol,
        workspace: isCrypto ? 'crypto' : isIn ? 'indian_stocks' : 'global_stocks',
        sector: isCrypto ? 'Digital Assets' : 'Equities',
        aliases: rel.aliases,
        subsidiaries: rel.subsidiaries,
        isCrypto,
      });
    }
  }

  return Array.from(map.values());
}

export function detectArticleSectors(text: string): string[] {
  const sectors = new Set<string>();
  for (const entry of SECTOR_WORDS) {
    if (entry.pattern.test(text)) sectors.add(entry.sector);
  }
  return Array.from(sectors);
}

export function detectArticleCountries(text: string, market: 'india' | 'global' | 'crypto', symbols: string[]): string[] {
  const countries = new Set<string>();
  if (market === 'india' || symbols.some((s) => s.endsWith('.NS') || s.endsWith('.BO')) || /\b(india|indian|rbi|sebi|nifty|sensex|nse|bse|rupee|inr)\b/i.test(text)) {
    countries.add('IN');
  }
  if (/\b(u\.s\.|us |united states|fed |federal reserve|wall street|s&p 500|nasdaq|dow jones|nyse|sec )\b/i.test(text)) {
    countries.add('US');
  }
  if (/\b(ecb|europe|eurozone|uk|bank of england|china|pboc|japan|boj|global)\b/i.test(text) || (countries.size === 0 && market === 'global')) {
    countries.add('GLOBAL');
  }
  if (market === 'crypto' && countries.size === 0) countries.add('GLOBAL');
  return Array.from(countries);
}

function hasWordMatch(text: string, term: string, caseSensitive = false): boolean {
  const flags = caseSensitive ? '' : 'i';
  const re = new RegExp(`(^|[^a-zA-Z0-9])${escapeRegex(term)}([^a-zA-Z0-9]|$)`, flags);
  return re.test(text);
}

export function mapNewsToSecurities(params: {
  title: string;
  description: string;
  relatedTickers?: string[];
  market: 'india' | 'global' | 'crypto';
  index: SecurityIndexEntry[];
  articleId?: string;
  overrides?: MappingOverride[];
}): SecurityMapping[] {
  const { title, description, relatedTickers = [], market, index, articleId, overrides = [] } = params;
  const fullText = `${title}. ${description}`.trim();
  const hasFinCtx = FINANCIAL_CONTEXT_RE.test(fullText);
  const hasCryptoCtx = CRYPTO_CONTEXT_RE.test(fullText) || market === 'crypto';
  const found = new Map<string, SecurityMapping>();

  const register = (mapping: SecurityMapping) => {
    const existing = found.get(mapping.symbol);
    if (!existing || mapping.confidence > existing.confidence) {
      found.set(mapping.symbol, mapping);
    }
  };

  const relatedUpper = new Set(relatedTickers.map((s) => s.toUpperCase()));

  for (const entry of index) {
    const bareTicker = entry.symbol.replace(/\.(NS|BO|L|T|TO)$/, '').replace(/-USD$/, '');
    const isAmbiguous = AMBIGUOUS_SYMBOLS.has(bareTicker.toUpperCase());

    // 1. Exchange-qualified symbol (contains '.', '-', ':') or explicit $SYMBOL cashtag (highest confidence)
    const isQualifiedSymbol = /[.\-:]/.test(entry.symbol);
    const hasQualifiedMatch = isQualifiedSymbol && hasWordMatch(fullText.toUpperCase(), entry.symbol, true);
    const hasCashtagMatch = new RegExp(`\\$${escapeRegex(bareTicker)}(?![A-Z0-9])`, 'i').test(fullText);
    if (hasQualifiedMatch || hasCashtagMatch) {
      const qualifiedOk = !entry.isCrypto || hasCryptoCtx;
      if (qualifiedOk) {
        register({
          symbol: entry.symbol,
          name: entry.name,
          workspace: entry.workspace,
          relevance: 'direct',
          confidence: 95,
          matchedTerm: hasQualifiedMatch ? entry.symbol : `$${bareTicker}`,
          reason: `Matched explicit symbol reference (${hasQualifiedMatch ? entry.symbol : `$${bareTicker}`})`,
        });
        continue;
      }
    }

    // 2. Official / common company name & strong aliases
    let nameMatched: string | null = null;
    for (const alias of entry.aliases) {
      if (alias.length < 3) continue;
      // Avoid matching single common words like "apple" or "meta" without financial context unless multi-word
      const isSingleShortAmbiguous =
        !alias.includes(' ') &&
        (alias.length <= 4 || ['apple', 'meta', 'target', 'visa', 'ripple', 'ether', 'oracle', 'avalanche', 'chainlink'].includes(alias));
      if (hasWordMatch(title, alias)) {
        if (isSingleShortAmbiguous && !hasFinCtx && !hasCryptoCtx) continue;
        // Skip ambiguous single word "meta" when used generically (e.g., "meta analysis")
        if (alias === 'meta' && !/\bmeta\s+platforms|\bmeta\s+(stock|shares|earnings|ai|q[1-4])/i.test(fullText)) continue;
        // Skip "sol" in general words without crypto context
        if (alias === 'sol' && !hasCryptoCtx) continue;
        nameMatched = alias;
        break;
      }
      if (description && hasWordMatch(description, alias) && !isSingleShortAmbiguous) {
        nameMatched = alias;
        break;
      }
    }

    if (nameMatched) {
      const inTitle = hasWordMatch(title, nameMatched);
      const relevance: SecurityRelevanceKind = inTitle ? 'direct' : 'indirect';
      register({
        symbol: entry.symbol,
        name: entry.name,
        workspace: entry.workspace,
        relevance,
        confidence: inTitle ? 90 : 72,
        matchedTerm: nameMatched,
        reason: inTitle
          ? `Company/token name "${nameMatched}" directly in headline`
          : `Mentioned as "${nameMatched}" in article summary`,
      });
      continue;
    }

    // 3. Parent-subsidiary mapping (indirect relevance)
    if (entry.subsidiaries && entry.subsidiaries.length > 0) {
      const subHit = entry.subsidiaries.find(
        (sub) => hasWordMatch(title, sub) && (hasFinCtx || sub.includes(' ') || ['jio', 'aws', 'youtube', 'instagram', 'whatsapp', 'iphone', 'jlr'].includes(sub)),
      );
      if (subHit) {
        register({
          symbol: entry.symbol,
          name: entry.name,
          workspace: entry.workspace,
          relevance: 'indirect',
          confidence: 74,
          matchedTerm: subHit,
          reason: `Subsidiary/product "${subHit}" linked to parent ${entry.name}`,
        });
        continue;
      }
    }

    // 4. Exact uppercase ticker match ONLY when non-ambiguous OR paired with strong financial/crypto context
    if (bareTicker.length >= 2 && bareTicker.length <= 10) {
      const tickerInHeadline = hasWordMatch(title, bareTicker, true);
      if (tickerInHeadline) {
        if (!isAmbiguous && (hasFinCtx || (entry.isCrypto && hasCryptoCtx))) {
          register({
            symbol: entry.symbol,
            name: entry.name,
            workspace: entry.workspace,
            relevance: 'direct',
            confidence: 82,
            matchedTerm: bareTicker,
            reason: `Ticker "${bareTicker}" matched in financial context`,
          });
          continue;
        }
        if (isAmbiguous && entry.isCrypto && /\b(crypto|token|coin|blockchain|price|etf|sec|network|defi)\b/i.test(fullText) && relatedUpper.has(entry.symbol)) {
          register({
            symbol: entry.symbol,
            name: entry.name,
            workspace: entry.workspace,
            relevance: 'direct',
            confidence: 78,
            matchedTerm: bareTicker,
            reason: `Ambiguous crypto ticker "${bareTicker}" confirmed by provider metadata & crypto context`,
          });
          continue;
        }
      }
    }

    // 5. Provider-supplied related ticker (only if not blindly contradictory with sector/macro)
    if (relatedUpper.has(entry.symbol)) {
      register({
        symbol: entry.symbol,
        name: entry.name,
        workspace: entry.workspace,
        relevance: 'indirect',
        confidence: 65,
        matchedTerm: entry.symbol,
        reason: 'Associated via feed provider related-ticker metadata',
      });
    }
  }

  // Keep any unindexed provider related tickers (strictly valid symbols, excluding indexes)
  for (const rel of relatedUpper) {
    if (found.has(rel) || rel.startsWith('^') || !/^[A-Z0-9&.-]{2,18}$/.test(rel)) continue;
    // Never accept common ambiguous words blindly from uncontextualized feeds
    if (AMBIGUOUS_SYMBOLS.has(rel) && !hasFinCtx && !hasCryptoCtx) continue;
    const isCrypto = rel.endsWith('-USD');
    const isIn = rel.endsWith('.NS') || rel.endsWith('.BO');
    register({
      symbol: rel,
      name: rel.replace(/\.(NS|BO)$/, '').replace(/-USD$/, ''),
      workspace: isCrypto ? 'crypto' : isIn ? 'indian_stocks' : 'global_stocks',
      relevance: 'indirect',
      confidence: 58,
      matchedTerm: rel,
      reason: 'Provider related-ticker tag',
    });
  }

  // Apply local user overrides if present
  if (articleId) {
    const ov = overrides.find((o) => o.articleId === articleId);
    if (ov) {
      for (const rem of ov.removeSymbols || []) {
        found.delete(rem.toUpperCase());
      }
      for (const add of ov.addSymbols || []) {
        found.set(add.symbol.toUpperCase(), {
          symbol: add.symbol.toUpperCase(),
          name: add.name,
          workspace: add.workspace,
          relevance: 'direct',
          confidence: 100,
          matchedTerm: 'manual',
          reason: 'User-confirmed local association',
          isUserOverride: true,
        });
      }
    }
  }

  return Array.from(found.values())
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 6);
}

export function loadMappingOverrides(): MappingOverride[] {
  try {
    const raw = localStorage.getItem(MAPPING_OVERRIDES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMappingOverride(override: MappingOverride): MappingOverride[] {
  const existing = loadMappingOverrides().filter((o) => o.articleId !== override.articleId);
  const next = [override, ...existing].slice(0, 200);
  try {
    localStorage.setItem(MAPPING_OVERRIDES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return next;
}
