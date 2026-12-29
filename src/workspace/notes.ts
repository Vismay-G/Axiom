import { makeId } from './watchlists';
import type {
  NoteColorLabel,
  NoteFolder,
  NoteLinkRef,
  NoteRevision,
  NoteTemplate,
  ResearchNote,
} from './types';

export const BUILT_IN_NOTE_TEMPLATES: readonly NoteTemplate[] = [
  {
    id: 'tpl_thesis',
    name: 'Investment Thesis',
    description: 'Structured thesis covering moat, growth drivers, valuation, and invalidation triggers.',
    category: 'Equity Research',
    isBuiltIn: true,
    defaultTitle: 'Investment Thesis — ',
    tags: ['thesis'],
    html: '<h2>Core Thesis</h2><p>Summarize why this investment is attractive in 2–3 sentences.</p><h2>Key Drivers</h2><ul><li>Driver 1:</li><li>Driver 2:</li><li>Driver 3:</li></ul><h2>Valuation &amp; Margin of Safety</h2><p>Current price vs intrinsic value assumptions.</p><h2>Key Risks &amp; Disconfirming Evidence</h2><ul><li>Risk 1:</li><li>What would make me exit:</li></ul>',
  },
  {
    id: 'tpl_company',
    name: 'Company Research',
    description: 'Deep-dive business model, unit economics, management quality, and industry structure.',
    category: 'Equity Research',
    isBuiltIn: true,
    defaultTitle: 'Company Research — ',
    tags: ['research'],
    html: '<h2>Business Model</h2><p>How does the company earn revenue and cash flow?</p><h2>Competitive Advantage</h2><p>Switching costs, network effects, cost leadership, or regulatory barriers.</p><h2>Management &amp; Capital Allocation</h2><p>Track record on ROIC, buybacks, dividends, and debt.</p><h2>Financial Quality Notes</h2><p>Margins, cash conversion, balance sheet leverage.</p>',
  },
  {
    id: 'tpl_earnings',
    name: 'Quarterly Earnings Review',
    description: 'Track revenue, margins, guidance changes, and management commentary after earnings.',
    category: 'Earnings',
    isBuiltIn: true,
    defaultTitle: 'Earnings Review — ',
    tags: ['earnings'],
    html: '<h2>Headline Numbers</h2><table><thead><tr><th>Metric</th><th>Actual</th><th>Prior / Expectation</th><th>Note</th></tr></thead><tbody><tr><td>Revenue</td><td></td><td></td><td></td></tr><tr><td>Operating Margin</td><td></td><td></td><td></td></tr><tr><td>EPS / Cash Flow</td><td></td><td></td><td></td></tr></tbody></table><h2>Guidance &amp; Outlook</h2><p></p><h2>Changes to Thesis</h2><ul><li>Does this alter DCF assumptions?</li></ul>',
  },
  {
    id: 'tpl_dcf',
    name: 'DCF Assumptions',
    description: 'Document rationale behind growth, margin, CapEx, WACC, and terminal growth choices.',
    category: 'Valuation',
    isBuiltIn: true,
    defaultTitle: 'DCF Assumptions — ',
    tags: ['valuation', 'dcf'],
    html: '<h2>Growth Assumptions</h2><p>Why is the projected revenue/book-value CAGR reasonable?</p><h2>Margin &amp; Reinvestment</h2><p>EBIT margin, tax rate, CapEx %, D&amp;A %, and working capital intensity.</p><h2>Discount Rate &amp; Terminal Value</h2><p>Risk-free rate, beta, ERP, and perpetuity growth rationale.</p>',
  },
  {
    id: 'tpl_bull_bear',
    name: 'Bull Case / Bear Case',
    description: 'Side-by-side upside and downside scenarios with key signposts to monitor.',
    category: 'Valuation',
    isBuiltIn: true,
    defaultTitle: 'Bull vs Bear — ',
    tags: ['scenarios'],
    html: '<h2>Bull Case</h2><ul><li>Upside catalyst:</li><li>Implied valuation:</li></ul><h2>Base Case</h2><ul><li>Expected compounding:</li></ul><h2>Bear Case</h2><ul><li>Downside risk:</li><li>Floor valuation:</li></ul><h2>Signposts to Track</h2><p></p>',
  },
  {
    id: 'tpl_mf',
    name: 'Mutual Fund Research',
    description: 'Evaluate mandate, rolling consistency, manager tenure, expense ratio, and overlap.',
    category: 'Funds',
    isBuiltIn: true,
    defaultTitle: 'Fund Research — ',
    tags: ['mutual-fund'],
    html: '<h2>Scheme Overview</h2><p>Category, AMC, benchmark, AUM, and Direct TER.</p><h2>Portfolio Construction &amp; Overlap</h2><p>Top holdings, sector concentration, and overlap with existing holdings.</p><h2>Performance Consistency</h2><p>Rolling 3Y / 5Y returns vs benchmark and downside capture.</p><h2>Role in Portfolio</h2><p></p>',
  },
  {
    id: 'tpl_crypto',
    name: 'Cryptocurrency Research',
    description: 'Network utility, tokenomics, supply unlocks, liquidity, and drawdown scenarios.',
    category: 'Crypto',
    isBuiltIn: true,
    defaultTitle: 'Crypto Research — ',
    tags: ['crypto'],
    html: '<h2>Network &amp; Use Case</h2><p>Core utility, adoption metrics, and competitive positioning.</p><h2>Tokenomics &amp; Supply</h2><p>Circulating supply, max supply, FDV ratio, and unlock schedule.</p><h2>Risk Assessment</h2><ul><li>Regulatory risk:</li><li>Liquidity &amp; volatility:</li></ul>',
  },
  {
    id: 'tpl_decision',
    name: 'Investment Decision Review',
    description: 'Pre-trade journal capturing rationale, position sizing, and post-decision review criteria.',
    category: 'Journal',
    isBuiltIn: true,
    defaultTitle: 'Decision Review — ',
    tags: ['decision'],
    html: '<h2>Decision</h2><p>Action (Buy / Add / Hold / Trim / Exit), target sizing, and date.</p><h2>Reasoning</h2><p>What evidence supports this decision right now?</p><h2>Alternatives Considered</h2><p></p><h2>Review Date &amp; Checkpoints</h2><p></p>',
  },
  {
    id: 'tpl_general',
    name: 'General Note',
    description: 'Clean blank research note for ad-hoc observations and links.',
    category: 'General',
    isBuiltIn: true,
    defaultTitle: 'Untitled Note',
    tags: [],
    html: '<p></p>',
  },
];

const ALLOWED_TAGS = new Set([
  'H1', 'H2', 'H3', 'H4', 'P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'STRIKE',
  'UL', 'OL', 'LI', 'BLOCKQUOTE', 'HR', 'A', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
  'CODE', 'PRE', 'SPAN', 'DIV', 'INPUT', 'LABEL', 'IMG',
]);

export function sanitizeNoteHtml(input: string): string {
  if (!input) return '';
  // Fast deterministic fallback when DOMParser is unavailable (e.g. Node unit tests)
  if (typeof DOMParser === 'undefined') {
    return input
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
      .replace(/<object[\s\S]*?<\/object>/gi, '')
      .replace(/<embed[\s\S]*?>/gi, '')
      .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript\s*:/gi, '');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(input, 'text/html');

  const cleanNode = (node: Node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === 1) {
        const el = child as HTMLElement;
        const tag = el.tagName.toUpperCase();
        if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH'].includes(tag)) {
          el.remove();
          continue;
        }
        if (!ALLOWED_TAGS.has(tag)) {
          const frag = doc.createDocumentFragment();
          while (el.firstChild) frag.appendChild(el.firstChild);
          cleanNode(frag);
          el.replaceWith(frag);
          continue;
        }
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          if (name.startsWith('on')) {
            el.removeAttribute(attr.name);
            continue;
          }
          if (tag === 'A' && name === 'href') {
            const val = attr.value.trim().toLowerCase();
            if (!(val.startsWith('http://') || val.startsWith('https://') || val.startsWith('mailto:') || val.startsWith('#'))) {
              el.removeAttribute(attr.name);
            } else {
              el.setAttribute('rel', 'noopener noreferrer nofollow');
              el.setAttribute('target', '_blank');
            }
            continue;
          }
          if (tag === 'IMG' && name === 'src') {
            const val = attr.value.trim().toLowerCase();
            if (!(val.startsWith('data:image/png;base64,') || val.startsWith('data:image/jpeg;base64,') || val.startsWith('data:image/webp;base64,') || val.startsWith('https://'))) {
              el.removeAttribute(attr.name);
            }
            continue;
          }
          if (tag === 'INPUT' && (name === 'type' || name === 'checked' || name === 'disabled')) {
            if (name === 'type' && attr.value.toLowerCase() !== 'checkbox') {
              el.setAttribute('type', 'checkbox');
            }
            continue;
          }
          if (name === 'class' || name === 'data-symbol' || name === 'data-snapshot-kind' || name === 'data-snapshot-date' || name === 'data-snapshot-source' || name === 'alt') {
            continue;
          }
          el.removeAttribute(attr.name);
        }
        cleanNode(el);
      }
    }
  };

  cleanNode(doc.body);
  return doc.body.innerHTML;
}

export function htmlToPlainText(html: string): string {
  return sanitizeNoteHtml(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|h1|h2|h3|h4|li|blockquote|tr|div)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractMentionedSymbols(text: string): string[] {
  const regex = /\$([A-Z][A-Z0-9._-]{0,19})/g;
  const set = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text.toUpperCase())) !== null) {
    if (match[1]) set.add(match[1]);
  }
  return Array.from(set);
}

export function createResearchNote(params?: {
  title?: string;
  html?: string;
  folderId?: string | null;
  tags?: string[];
  colorLabel?: NoteColorLabel;
  links?: NoteLinkRef[];
  template?: NoteTemplate;
}): ResearchNote {
  const now = new Date().toISOString();
  const safeHtml = sanitizeNoteHtml(params?.html ?? params?.template?.html ?? '<p></p>');
  const plainText = htmlToPlainText(safeHtml);
  return {
    id: makeId('note'),
    title: params?.title?.trim() || params?.template?.defaultTitle || 'Untitled Note',
    html: safeHtml,
    plainText,
    folderId: params?.folderId ?? null,
    tags: params?.tags ? Array.from(new Set(params.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))) : [...(params?.template?.tags || [])],
    colorLabel: params?.colorLabel || 'none',
    pinned: false,
    favorite: false,
    archived: false,
    trashedAt: null,
    links: params?.links || [],
    mentionedSymbols: extractMentionedSymbols(`${params?.title || ''} ${plainText}`),
    revisions: [
      {
        id: makeId('rev'),
        savedAt: now,
        title: params?.title?.trim() || params?.template?.defaultTitle || 'Untitled Note',
        html: safeHtml,
        plainText,
      },
    ],
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export function updateNoteWithRevision(
  note: ResearchNote,
  patch: Partial<Pick<ResearchNote, 'title' | 'html' | 'folderId' | 'tags' | 'colorLabel' | 'pinned' | 'favorite' | 'archived' | 'trashedAt' | 'links'>>,
  forceRevision = false,
): ResearchNote {
  const now = new Date().toISOString();
  const nextTitle = patch.title !== undefined ? patch.title : note.title;
  const nextHtml = patch.html !== undefined ? sanitizeNoteHtml(patch.html) : note.html;
  const nextPlain = patch.html !== undefined ? htmlToPlainText(nextHtml) : note.plainText;
  const mentionedSymbols = extractMentionedSymbols(`${nextTitle} ${nextPlain}`);

  const lastRev = note.revisions[0];
  const contentChanged = nextHtml !== note.html || nextTitle !== note.title;
  const elapsedMs = lastRev ? Date.now() - Date.parse(lastRev.savedAt) : Infinity;

  let revisions: NoteRevision[] = note.revisions;
  if (contentChanged && (forceRevision || elapsedMs > 60_000 || revisions.length === 0)) {
    revisions = [
      {
        id: makeId('rev'),
        savedAt: now,
        title: nextTitle,
        html: nextHtml,
        plainText: nextPlain,
      },
      ...note.revisions,
    ].slice(0, 25);
  }

  return {
    ...note,
    ...patch,
    title: nextTitle,
    html: nextHtml,
    plainText: nextPlain,
    mentionedSymbols,
    revisions,
    version: note.version + 1,
    updatedAt: now,
  };
}

export function restoreNoteRevision(
  note: ResearchNote,
  revisionId: string,
): ResearchNote {
  const rev = note.revisions.find((r) => r.id === revisionId);
  if (!rev) return note;
  return updateNoteWithRevision(note, { title: rev.title, html: rev.html }, true);
}

export function duplicateResearchNote(note: ResearchNote): ResearchNote {
  const now = new Date().toISOString();
  return {
    ...note,
    id: makeId('note'),
    title: `${note.title} (Copy)`,
    pinned: false,
    trashedAt: null,
    revisions: [
      {
        id: makeId('rev'),
        savedAt: now,
        title: `${note.title} (Copy)`,
        html: note.html,
        plainText: note.plainText,
      },
    ],
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export function searchNotes(
  notes: ResearchNote[],
  query: string,
  options?: {
    includeTrashed?: boolean;
    includeArchived?: boolean;
    folderId?: string | null;
    tag?: string | null;
    linkedInstrumentId?: string | null;
    onlyFavorites?: boolean;
  },
): ResearchNote[] {
  const q = query.trim().toLowerCase();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  const instKey = options?.linkedInstrumentId?.toUpperCase() || null;

  return notes
    .filter((n) => {
      if (options?.includeTrashed) {
        if (!n.trashedAt) return false;
      } else {
        if (n.trashedAt) return false;
      }
      if (!options?.includeArchived && n.archived && !options?.includeTrashed) {
        return false;
      }
      if (options?.onlyFavorites && !n.favorite) return false;
      if (options?.folderId !== undefined && options.folderId !== null && n.folderId !== options.folderId) {
        return false;
      }
      if (options?.tag && !n.tags.includes(options.tag.toLowerCase())) return false;
      if (instKey) {
        const linked = n.links.some(
          (l) => l.kind === 'instrument' && l.id.toUpperCase() === instKey,
        );
        const mentioned = n.mentionedSymbols.some((s) => s.toUpperCase() === instKey || instKey.startsWith(s.toUpperCase()));
        if (!linked && !mentioned) return false;
      }
      if (terms.length > 0) {
        const hay = `${n.title} ${n.plainText} ${n.tags.join(' ')} ${n.mentionedSymbols.join(' ')} ${n.links.map((l) => l.label).join(' ')}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      }
      return true;
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    });
}

export function noteToMarkdown(note: ResearchNote): string {
  let body = sanitizeNoteHtml(note.html)
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '# $1\n\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '## $1\n\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '### $1\n\n')
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, '> $1\n\n')
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*')
    .replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, '*$1*')
    .replace(/<(s|strike)[^>]*>([\s\S]*?)<\/\1>/gi, '~~$2~~')
    .replace(/<hr\s*\/?>/gi, '\n---\n\n')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const headerLines = [`# ${note.title}`];
  if (note.tags.length > 0) headerLines.push(`Tags: ${note.tags.map((t) => `#${t}`).join(' ')}`);
  headerLines.push(`Updated: ${note.updatedAt}`);
  if (note.links.length > 0) {
    headerLines.push(`Links: ${note.links.map((l) => l.label).join(', ')}`);
  }
  return `${headerLines.join('\n')}\n\n${body}\n`;
}

export function createNoteFolder(name: string, parentId: string | null = null, order = 0): NoteFolder {
  return {
    id: makeId('fld'),
    name: name.trim() || 'New Folder',
    parentId,
    order,
    createdAt: new Date().toISOString(),
  };
}
