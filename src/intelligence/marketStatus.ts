import type { MarketStatusCode } from './types';

// Partial static holiday sets (major national exchange closures for NSE/NYSE).
// Always disclose that holiday schedules are partial when relying on calendar heuristics.
const INDIA_HOLIDAYS = new Set([
  '2026-01-26', '2026-03-03', '2026-03-26', '2026-03-31', '2026-04-03',
  '2026-04-14', '2026-05-01', '2026-08-15', '2026-10-02', '2026-10-20',
  '2026-11-10', '2026-11-24', '2026-12-25',
]);

const US_HOLIDAYS = new Set([
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25',
  '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
]);

function getLocalParts(date: Date, timeZone: string): { isoDate: string; weekday: number; minutes: number } {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const pick = (t: string) => parts.find((p) => p.type === t)?.value || '';
  const wk = pick('weekday');
  const wkMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hour = Number(pick('hour')) % 24;
  const minute = Number(pick('minute'));
  return {
    isoDate: `${pick('year')}-${pick('month')}-${pick('day')}`,
    weekday: wkMap[wk] ?? 0,
    minutes: hour * 60 + minute,
  };
}

export function resolveMarketStatus(options: {
  isCrypto?: boolean;
  country?: 'IN' | 'US' | 'GLOBAL' | 'CRYPTO';
  providerState?: string;
  marketTimeIso?: string;
  now?: Date;
  isStale?: boolean;
}): { code: MarketStatusCode; label: string } {
  const now = options.now ?? new Date();
  if (options.isCrypto || options.country === 'CRYPTO') {
    if (options.marketTimeIso) {
      const ageMin = (now.getTime() - Date.parse(options.marketTimeIso)) / 60_000;
      if (ageMin > 30) return { code: 'delayed', label: '24/7 · Delayed' };
    }
    return { code: 'always_open', label: '24/7 Market' };
  }

  if (options.isStale) {
    return { code: 'last_session', label: 'Last Session' };
  }

  const state = (options.providerState || '').toUpperCase();
  if (state === 'PRE' || state === 'PREPRE') return { code: 'pre_market', label: 'Pre-Market' };
  if (state === 'REGULAR') return { code: 'open', label: 'Market Open' };
  if (state === 'POST' || state === 'POSTPOST') return { code: 'post_market', label: 'Post-Market' };

  if (options.marketTimeIso) {
    const ageHours = (now.getTime() - Date.parse(options.marketTimeIso)) / 3_600_000;
    if (ageHours > 72) return { code: 'last_session', label: 'Last Session' };
  }

  if (options.country === 'IN') {
    const lp = getLocalParts(now, 'Asia/Kolkata');
    if (lp.weekday === 0 || lp.weekday === 6 || INDIA_HOLIDAYS.has(lp.isoDate)) {
      return { code: 'closed', label: 'Market Closed' };
    }
    if (lp.minutes >= 540 && lp.minutes < 555) return { code: 'pre_market', label: 'Pre-Market' };
    if (lp.minutes >= 555 && lp.minutes <= 930) return { code: 'open', label: 'Market Open' };
    return { code: 'closed', label: 'Market Closed' };
  }

  if (options.country === 'US') {
    const lp = getLocalParts(now, 'America/New_York');
    if (lp.weekday === 0 || lp.weekday === 6 || US_HOLIDAYS.has(lp.isoDate)) {
      return { code: 'closed', label: 'Market Closed' };
    }
    if (lp.minutes >= 240 && lp.minutes < 570) return { code: 'pre_market', label: 'Pre-Market' };
    if (lp.minutes >= 570 && lp.minutes <= 960) return { code: 'open', label: 'Market Open' };
    if (lp.minutes > 960 && lp.minutes <= 1200) return { code: 'post_market', label: 'Post-Market' };
    return { code: 'closed', label: 'Market Closed' };
  }

  if (state === 'CLOSED') return { code: 'closed', label: 'Market Closed' };
  return { code: 'delayed', label: 'Delayed' };
}

export function formatMarketTimestamp(iso?: string, timeZone?: string): string {
  if (!iso || iso.startsWith('1970-01-01')) return 'Date unavailable';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Date unavailable';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: timeZone || undefined,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
  }
}
