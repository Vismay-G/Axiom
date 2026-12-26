import type {
  CalendarEventOccurrence,
  EconomicIndicatorMeta,
  EventCategory,
  EventRevision,
  EventStatus,
  FinancialEvent,
} from './types';

export const EVENT_CATEGORY_META: Record<
  EventCategory,
  { label: string; short: string; group: 'income' | 'corporate' | 'earnings' | 'economic' | 'recurring' | 'crypto' | 'personal' }
> = {
  dividend: { label: 'Dividend', short: 'DIV', group: 'income' },
  mf_idcw: { label: 'MF IDCW', short: 'IDCW', group: 'income' },
  interest_payment: { label: 'Interest', short: 'INT', group: 'income' },
  bond_coupon: { label: 'Bond Coupon', short: 'CPN', group: 'income' },
  bond_maturity: { label: 'Bond Maturity', short: 'MAT', group: 'income' },
  principal_repayment: { label: 'Principal Repayment', short: 'PRIN', group: 'income' },
  earnings: { label: 'Earnings', short: 'EARN', group: 'earnings' },
  stock_split: { label: 'Stock Split', short: 'SPLT', group: 'corporate' },
  reverse_split: { label: 'Reverse Split', short: 'RSPL', group: 'corporate' },
  bonus_issue: { label: 'Bonus Issue', short: 'BNS', group: 'corporate' },
  rights_issue: { label: 'Rights Issue', short: 'RGHT', group: 'corporate' },
  buyback: { label: 'Buyback', short: 'BBK', group: 'corporate' },
  merger: { label: 'Merger', short: 'MRG', group: 'corporate' },
  demerger: { label: 'Demerger', short: 'DMRG', group: 'corporate' },
  spinoff: { label: 'Spin-off', short: 'SPIN', group: 'corporate' },
  delisting: { label: 'Delisting', short: 'DLST', group: 'corporate' },
  symbol_change: { label: 'Symbol Change', short: 'SYM', group: 'corporate' },
  isin_change: { label: 'ISIN Change', short: 'ISIN', group: 'corporate' },
  scheme_merger: { label: 'Scheme Merger', short: 'SMRG', group: 'corporate' },
  face_value_change: { label: 'Face Value Change', short: 'FV', group: 'corporate' },
  mf_lockin_expiry: { label: 'Lock-in Expiry', short: 'LOCK', group: 'corporate' },
  mf_exit_load: { label: 'Exit Load Free', short: 'EXIT', group: 'corporate' },
  mf_manager_change: { label: 'Fund Manager Change', short: 'MGR', group: 'corporate' },
  mf_expense_change: { label: 'TER Change', short: 'TER', group: 'corporate' },
  mf_mandate_change: { label: 'Mandate Change', short: 'MND', group: 'corporate' },
  mf_nfo: { label: 'NFO', short: 'NFO', group: 'corporate' },
  sip: { label: 'SIP Installment', short: 'SIP', group: 'recurring' },
  scheduled_purchase: { label: 'Scheduled Buy', short: 'BUY', group: 'recurring' },
  scheduled_deposit: { label: 'Scheduled Deposit', short: 'DEP', group: 'recurring' },
  swp: { label: 'SWP Withdrawal', short: 'SWP', group: 'recurring' },
  stp: { label: 'STP Transfer', short: 'STP', group: 'recurring' },
  economic: { label: 'Economic Release', short: 'ECON', group: 'economic' },
  crypto_unlock: { label: 'Token Unlock', short: 'UNLK', group: 'crypto' },
  crypto_upgrade: { label: 'Network Upgrade', short: 'UPG', group: 'crypto' },
  crypto_halving: { label: 'Halving Event', short: 'HLV', group: 'crypto' },
  crypto_staking: { label: 'Staking Reward', short: 'STK', group: 'crypto' },
  crypto_listing: { label: 'Listing / Delisting', short: 'LST', group: 'crypto' },
  crypto_governance: { label: 'Governance Vote', short: 'GOV', group: 'crypto' },
  reminder: { label: 'Personal Reminder', short: 'NOTE', group: 'personal' },
};

export const STATUS_LABELS: Record<EventStatus, string> = {
  announced: 'Announced',
  scheduled: 'Scheduled',
  confirmed: 'Confirmed',
  estimated: 'Estimated',
  pending: 'Pending',
  completed: 'Completed',
  received: 'Received',
  cancelled: 'Cancelled',
  postponed: 'Postponed',
  revised: 'Revised',
};

export const ECONOMIC_GLOSSARY: EconomicIndicatorMeta[] = [
  {
    key: 'rbi',
    label: 'RBI Monetary Policy / Repo Rate',
    country: 'India',
    unit: 'bps',
    explanation: 'Reserve Bank of India Monetary Policy Committee (MPC) decision on the benchmark repo rate governing short-term liquidity and borrowing costs.',
  },
  {
    key: 'cpi_in',
    label: 'India CPI Inflation',
    country: 'India',
    unit: 'pct',
    explanation: 'Consumer Price Index year-over-year inflation released by MoSPI, tracking retail price changes across food, fuel, housing, and services.',
  },
  {
    key: 'wpi_in',
    label: 'India WPI Inflation',
    country: 'India',
    unit: 'pct',
    explanation: 'Wholesale Price Index measuring bulk/producer-level price trends before goods reach retail consumers.',
  },
  {
    key: 'gdp_in',
    label: 'India GDP Growth',
    country: 'India',
    unit: 'pct',
    explanation: 'Quarterly real Gross Domestic Product expansion adjusted for inflation, indicating overall economic output momentum.',
  },
  {
    key: 'budget_in',
    label: 'Union Budget',
    country: 'India',
    unit: 'currency',
    explanation: 'Annual fiscal roadmap detailing Government of India revenues, capital expenditure, fiscal deficit targets, and taxation changes.',
  },
  {
    key: 'fomc',
    label: 'Federal Reserve / FOMC Decision',
    country: 'United States',
    unit: 'bps',
    explanation: 'Federal Open Market Committee target range for the federal funds rate, influencing global bond yields, USD strength, and equity discount rates.',
  },
  {
    key: 'cpi_us',
    label: 'US CPI / PCE Inflation',
    country: 'United States',
    unit: 'pct',
    explanation: 'Headline and core US consumer inflation gauges closely monitored by the Federal Reserve for rate-path calibration.',
  },
  {
    key: 'nfp_us',
    label: 'US Nonfarm Payrolls',
    country: 'United States',
    unit: 'count',
    explanation: 'Monthly net change in US non-agricultural employment released by the Bureau of Labor Statistics (BLS), a core labor-demand indicator.',
  },
  {
    key: 'ecb',
    label: 'ECB Policy Decision',
    country: 'Global',
    unit: 'bps',
    explanation: 'European Central Bank deposit facility and refinancing rate announcement for the Eurozone.',
  },
  {
    key: 'boe',
    label: 'Bank of England Decision',
    country: 'Global',
    unit: 'bps',
    explanation: 'UK Monetary Policy Committee Bank Rate decision impacting GBP and UK gilt yields.',
  },
  {
    key: 'boj',
    label: 'Bank of Japan Decision',
    country: 'Global',
    unit: 'bps',
    explanation: 'Bank of Japan policy rate and yield-curve guidance affecting JPY carry trades and Asian markets.',
  },
];

export function matchEconomicGlossary(title: string): EconomicIndicatorMeta | null {
  const lower = title.toLowerCase();
  if (lower.includes('rbi') || lower.includes('repo')) return ECONOMIC_GLOSSARY[0];
  if (lower.includes('wpi')) return ECONOMIC_GLOSSARY[2];
  if (lower.includes('india') && lower.includes('cpi')) return ECONOMIC_GLOSSARY[1];
  if (lower.includes('india') && lower.includes('gdp')) return ECONOMIC_GLOSSARY[3];
  if (lower.includes('budget')) return ECONOMIC_GLOSSARY[4];
  if (lower.includes('fomc') || lower.includes('federal reserve') || /\bfed\b/.test(lower)) return ECONOMIC_GLOSSARY[5];
  if (lower.includes('pce') || lower.includes('cpi')) return ECONOMIC_GLOSSARY[6];
  if (lower.includes('payroll') || lower.includes('nfp')) return ECONOMIC_GLOSSARY[7];
  if (lower.includes('ecb')) return ECONOMIC_GLOSSARY[8];
  if (lower.includes('bank of england') || /\bboe\b/.test(lower)) return ECONOMIC_GLOSSARY[9];
  if (lower.includes('bank of japan') || /\bboj\b/.test(lower)) return ECONOMIC_GLOSSARY[10];
  return null;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
}

/**
 * Adds `months` to an ISO YYYY-MM-DD date while clamping month-end days
 * (e.g., Jan 31 + 1 month -> Feb 28 or Feb 29 in leap years).
 */
export function addMonthsClamped(dateIso: string, months: number, preferredDay?: number): string {
  const [yStr, mStr, dStr] = dateIso.split('-');
  const y = Number(yStr);
  const m = Number(mStr) - 1;
  const targetDay = preferredDay && preferredDay > 0 ? preferredDay : Number(dStr);
  const totalMonths = y * 12 + m + months;
  const ny = Math.floor(totalMonths / 12);
  const nm = ((totalMonths % 12) + 12) % 12;
  const clampedDay = Math.min(targetDay, daysInMonth(ny, nm));
  return `${ny}-${String(nm + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function addDaysIso(dateIso: string, days: number): string {
  const ms = Date.parse(`${dateIso}T00:00:00Z`) + days * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function getUserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    return 'Asia/Kolkata';
  }
}

export function formatEventTimeInZone(isoTimestamp: string, timezone: string): string {
  try {
    const dt = new Date(isoTimestamp);
    if (!Number.isFinite(dt.getTime())) return isoTimestamp;
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: timezone,
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZoneName: 'short',
    }).format(dt);
  } catch {
    return isoTimestamp;
  }
}

export function normalizeEconomicDiff(
  actual: number | null | undefined,
  previous: number | null | undefined,
  unit: EconomicIndicatorMeta['unit'],
): string | null {
  if (actual === null || actual === undefined || previous === null || previous === undefined) {
    return null;
  }
  const diff = actual - previous;
  const sign = diff > 0 ? '+' : '';
  if (unit === 'bps') return `${sign}${Math.round(diff * 100)} bps`;
  if (unit === 'pp' || unit === 'pct') return `${sign}${diff.toFixed(2)} pp`;
  if (unit === 'count') return `${sign}${Math.round(diff).toLocaleString('en-US')}`;
  return `${sign}${diff.toFixed(2)}`;
}

/**
 * Generates a canonical deduplication key so the same event reported by two
 * providers collapses into a single FinancialEvent while preserving revisions.
 */
export function canonicalEventKey(ev: Partial<FinancialEvent>): string {
  const sym = (ev.symbol || ev.instrumentId || ev.title || '')
    .toUpperCase()
    .replace(/[^A-Z0-9.:-]/g, '');
  const anchorDate =
    ev.category === 'dividend'
      ? ev.exDate || ev.eventDate || ''
      : ev.eventDate || ev.exDate || ev.effectiveDate || '';
  const cat =
    ev.category === 'stock_split' || ev.category === 'reverse_split'
      ? 'split'
      : ev.category || 'other';
  return `${cat}|${sym}|${anchorDate}`;
}

function confidenceRank(c: FinancialEvent['confidence']): number {
  return c === 'high' ? 4 : c === 'medium' ? 3 : c === 'manual' ? 2 : 1;
}

/**
 * Deduplicates FinancialEvents across multiple providers while tracking
 * field-level revisions (e.g., revised payment dates, revised EPS, cancellation).
 */
export function deduplicateFinancialEvents(events: FinancialEvent[]): FinancialEvent[] {
  const map = new Map<string, FinancialEvent>();
  for (const ev of events) {
    const key = ev.isManual ? `manual|${ev.eventId}` : canonicalEventKey(ev);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { ...ev, revisions: ev.revisions ? [...ev.revisions] : [] });
      continue;
    }

    const revisions: EventRevision[] = [...existing.revisions];
    const compareFields: Array<keyof FinancialEvent> = [
      'paymentDate',
      'recordDate',
      'amountPerUnit',
      'status',
      'ratio',
      'eventDate',
    ];
    for (const field of compareFields) {
      const prevVal = existing[field];
      const nextVal = ev[field];
      if (
        prevVal !== undefined &&
        nextVal !== undefined &&
        prevVal !== null &&
        nextVal !== null &&
        String(prevVal) !== String(nextVal)
      ) {
        revisions.push({
          revisedAt: ev.lastUpdatedAt || new Date().toISOString(),
          field,
          previousValue: prevVal as string | number,
          newValue: nextVal as string | number,
          source: ev.source,
          note: `Updated from ${existing.source} → ${ev.source}`,
        });
      }
    }

    const preferIncoming =
      ev.status === 'cancelled' ||
      ev.status === 'revised' ||
      ev.status === 'received' ||
      (confidenceRank(ev.confidence) > confidenceRank(existing.confidence)) ||
      (confidenceRank(ev.confidence) === confidenceRank(existing.confidence) &&
        ev.lastUpdatedAt > existing.lastUpdatedAt);

    const primary = preferIncoming ? ev : existing;
    const secondary = preferIncoming ? existing : ev;

    map.set(key, {
      ...secondary,
      ...primary,
      eventId: existing.eventId,
      paymentDate: primary.paymentDate || secondary.paymentDate,
      recordDate: primary.recordDate || secondary.recordDate,
      announcementDate: primary.announcementDate || secondary.announcementDate,
      amountPerUnit: primary.amountPerUnit ?? secondary.amountPerUnit,
      sourceUrl: primary.sourceUrl || secondary.sourceUrl,
      isin: primary.isin || secondary.isin,
      sector: primary.sector || secondary.sector,
      revisions,
      metadata: { ...(secondary.metadata || {}), ...(primary.metadata || {}) },
    });
  }
  return Array.from(map.values()).sort((a, b) => a.eventDate.localeCompare(b.eventDate));
}

/**
 * Expands a single FinancialEvent across its meaningful lifecycle dates
 * (ex-date, record-date, payment-date) for calendar grid rendering WITHOUT
 * duplicating the underlying transaction/entitlement.
 */
export function expandLifecycleOccurrences(events: FinancialEvent[]): CalendarEventOccurrence[] {
  const out: CalendarEventOccurrence[] = [];
  for (const ev of events) {
    if (ev.category === 'dividend') {
      const ex = ev.exDate || ev.eventDate;
      out.push({
        occurrenceId: `${ev.eventId}:ex`,
        event: ev,
        date: ex,
        stageLabel: 'Ex-Dividend',
        stage: 'ex_date',
      });
      if (ev.recordDate && ev.recordDate !== ex) {
        out.push({
          occurrenceId: `${ev.eventId}:rec`,
          event: ev,
          date: ev.recordDate,
          stageLabel: 'Record Date',
          stage: 'record_date',
        });
      }
      if (ev.paymentDate && ev.paymentDate !== ex && ev.paymentDate !== ev.recordDate) {
        out.push({
          occurrenceId: `${ev.eventId}:pay`,
          event: ev,
          date: ev.paymentDate,
          stageLabel: 'Payment Date',
          stage: 'payment_date',
        });
      }
    } else {
      out.push({
        occurrenceId: `${ev.eventId}:evt`,
        event: ev,
        date: ev.eventDate,
        stageLabel: EVENT_CATEGORY_META[ev.category]?.label || 'Event',
        stage: 'event',
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Strict Historical Replay (Time Travel) isolation:
 * - Hides events announced after `asOfDate`.
 * - Hides actual earnings/economic results published after `asOfDate`.
 * - Future scheduled events appear ONLY if their announcementDate <= asOfDate.
 * - Preserves manual reminders created on or before `asOfDate`.
 */
export function filterEventsPointInTime(
  events: FinancialEvent[],
  asOfDate: string | null | undefined,
): { events: FinancialEvent[]; hiddenCount: number; limitedCoverageNote: string | null } {
  if (!asOfDate) {
    return { events, hiddenCount: 0, limitedCoverageNote: null };
  }
  let hiddenCount = 0;
  let missingAnnouncementCount = 0;
  const filtered: FinancialEvent[] = [];

  for (const ev of events) {
    const ann = ev.announcementDate;
    if (ann) {
      if (ann > asOfDate) {
        hiddenCount++;
        continue;
      }
      // Announced on or before asOfDate: strip future actuals if event itself hasn't occurred yet
      if (ev.eventDate > asOfDate && (ev.status === 'completed' || ev.status === 'received')) {
        filtered.push({
          ...ev,
          status: 'scheduled',
          description: `${ev.description.split('Reported')[0].trim()} (Scheduled as of ${asOfDate})`,
          metadata: ev.metadata
            ? {
                ...ev.metadata,
                epsActual: null,
                revenueActual: null,
                earningsActual: null,
                surprisePct: null,
              }
            : undefined,
        });
        continue;
      }
      filtered.push(ev);
    } else {
      // No explicit announcement timestamp — only allow past/on-day events
      if (ev.eventDate > asOfDate) {
        hiddenCount++;
        continue;
      }
      missingAnnouncementCount++;
      filtered.push(ev);
    }
  }

  return {
    events: filtered,
    hiddenCount,
    limitedCoverageNote:
      missingAnnouncementCount > 0
        ? `${missingAnnouncementCount} historical event(s) lack publication timestamps; filtered strictly by event date ≤ ${asOfDate}.`
        : null,
  };
}
