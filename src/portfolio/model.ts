import Decimal from 'decimal.js';
export const D = Decimal.clone({ precision: 42 });
export const types = [
  'BUY',
  'SELL',
  'DIVIDEND',
  'INTEREST',
  'DEPOSIT',
  'WITHDRAWAL',
  'SIP',
  'REDEMPTION',
  'BONUS',
  'STOCK_SPLIT',
  'FEES',
  'TAXES',
  'TRANSFER_IN',
  'TRANSFER_OUT',
  'OPENING_BALANCE',
] as const;
export const assets = ['Indian', 'Foreign', 'Fund', 'Crypto'] as const;
export const fees = ['brokerage', 'stt', 'gst', 'stamp', 'exchangeFee', 'other', 'taxes'] as const;
export type Tx = {
  id: string;
  created: string;
  account: string;
  date: string;
  type: (typeof types)[number];
  asset: (typeof assets)[number];
  symbol: string;
  exchange: string;
  currency: string;
  qty: string;
  price: string;
  fx: string;
  ref: string;
  notes: string;
  time: string;
  settlement: string;
  isin: string;
  name: string;
  sector: string;
  peer: string;
  batch?: string;
  reference?: string;
  broker?: string;
  order?: string;
  reportedAmount?: string;
  folio?: string;
  replacedBy?: string;
  void?: boolean;
  history?: Tx[];
  modified?: string;
} & Record<(typeof fees)[number], string>;
export type Book = {
  asOf?: string;
  benchmark?: string;
  customIndex?: string;
  id: string;
  name: string;
  base: string;
  accounts: string[];
  rows: Tx[];
  disclosures?: import('./holdings').Disclosure[];
  pending?: Tx[];
  batches: {
    id: string;
    source: string;
    audit?: {
      filename: string;
      hash: string;
      period: string;
      accounts: string[];
      sheet: string;
      details: string[][];
      mapping: Record<string, string>;
    };
    restored?: Tx[];
    count: number;
    date: string;
    undone?: boolean;
  }[];
  created: string;
  updated: string;
  archived?: boolean;
  cash: boolean;
  backup?: string;
  changes: number;
  dismissed?: boolean;
  mapping?: Record<string, string>;
};
export type State = {
  rev: number;
  books: Book[];
  active: string;
  hidden: boolean;
};
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const book = (name = 'My Portfolio', base = 'INR'): Book => ({
  id: uid(),
  name,
  base,
  accounts: ['Main'],
  rows: [],
  batches: [],
  created: now(),
  updated: now(),
  changes: 0,
  cash: false,
});
export const blank = (account = 'Main', currency = 'INR'): Tx => ({
  id: uid(),
  account,
  created: now(),
  date: today(),
  type: 'BUY',
  asset: 'Indian',
  exchange: 'NSE',
  symbol: '',
  qty: '',
  price: '',
  currency,
  fx: '',
  ref: '',
  notes: '',
  time: '',
  settlement: '',
  isin: '',
  name: '',
  sector: '',
  peer: '',
  brokerage: '',
  stt: '',
  gst: '',
  stamp: '',
  exchangeFee: '',
  other: '',
  taxes: '',
});
export const buy = (t: Tx) => ['BUY', 'SIP'].includes(t.type);
export const sell = (t: Tx) => ['SELL', 'REDEMPTION'].includes(t.type);
export const action = (t: Tx) => ['BONUS', 'STOCK_SPLIT'].includes(t.type);
export const transfer = (t: Tx) => t.type.startsWith('TRANSFER');
export const income = (t: Tx) => ['INTEREST', 'DIVIDEND'].includes(t.type);
export const security = (t: Tx) =>
  buy(t) || sell(t) || action(t) || t.type === 'OPENING_BALANCE' || (transfer(t) && !!t.symbol);
export const key = (t: Tx) =>
  JSON.stringify([
    t.asset,
    t.exchange,
    t.asset === 'Fund' ? ticker(t) : t.isin || ticker(t),
    t.currency,
  ]);
export const ticker = (t: Tx) =>
  t.asset === 'Indian'
    ? t.symbol.replace(/\.(NS|BO)$/, '') + (t.exchange === 'NSE' ? '.NS' : '.BO')
    : t.asset === 'Fund'
      ? 'AMFI:' + t.symbol.replace(/^AMFI:/, '')
      : t.asset === 'Crypto' && !t.symbol.includes('-')
        ? t.symbol + '-' + t.currency
        : t.symbol;
export const source = (t: Tx) => (t.type === 'TRANSFER_IN' ? t.peer : t.account);
export const target = (t: Tx) => (t.type === 'TRANSFER_IN' ? t.account : t.peer);
export const fy = (date: string) =>
  Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 4 ? 1 : 0);
export function revise(t: Tx, patch: Partial<Tx>): Tx {
  const { history = [], ...old } = t;
  return {
    ...old,
    ...patch,
    id: t.id,
    created: t.created,
    batch: t.batch,
    modified: now(),
    history: [...history, old],
  };
}
export function undo(b: Book, id: string): Book {
  const batch = b.batches.find((x) => x.id === id);
  if (batch?.undone) throw Error('Already reversed');
  const restored = batch?.restored || [];
  if (
    [...b.rows, ...(b.pending || [])].some((t) => t.batch === id && (t.modified || t.void)) ||
    restored.some((t) => b.batches.some((x) => x.id === t.batch && x.undone))
  )
    throw Error('Later edits or replacements depend on this batch. Review them before undo.');
  return {
    ...b,
    pending: [...(b.pending || []).filter((t) => t.batch !== id), ...restored],
    rows: b.rows.map((t) =>
      t.replacedBy === id
        ? revise(t, { void: false, replacedBy: undefined })
        : t.batch === id && !t.void
          ? revise(t, { void: true })
          : t,
    ),
    batches: b.batches.map((x) => (x.id === id ? { ...x, undone: true } : x)),
  };
}
