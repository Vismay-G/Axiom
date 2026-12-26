import { getUserTimezone } from './eventEngine';
import type {
  CalendarPreferences,
  FinancialEvent,
  IncomeGoal,
  ManualCalendarEvent,
  RecurringScheduleItem,
} from './types';

const PREFS_KEY = 'axiom_calendar_prefs_v1';
const MANUAL_KEY = 'axiom_calendar_manual_events_v1';
const GOALS_KEY = 'axiom_calendar_income_goals_v1';
const RECURRING_KEY = 'axiom_calendar_recurring_v1';

export const DEFAULT_CALENDAR_PREFS: CalendarPreferences = {
  subTab: 'overview',
  viewMode: 'month',
  marketScope: 'all',
  selectedPortfolioId: 'all',
  selectedAccount: 'all',
  selectedAssetClass: 'all',
  selectedExchange: 'all',
  selectedCategories: [],
  reportingCurrency: 'INR',
  timezone: getUserTimezone(),
  dateRangePreset: '90D',
  customFrom: new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10),
  customTo: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
  reminderDefaultLeadMinutes: 1440,
  quietStart: '',
  quietEnd: '',
  browserNotifications: false,
};

export function loadCalendarPrefs(): CalendarPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_CALENDAR_PREFS;
    return { ...DEFAULT_CALENDAR_PREFS, ...(JSON.parse(raw) as Partial<CalendarPreferences>) };
  } catch {
    return DEFAULT_CALENDAR_PREFS;
  }
}

export function saveCalendarPrefs(prefs: CalendarPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadManualEvents(): ManualCalendarEvent[] {
  try {
    const raw = localStorage.getItem(MANUAL_KEY);
    return raw ? (JSON.parse(raw) as ManualCalendarEvent[]) : [];
  } catch {
    return [];
  }
}

export function saveManualEvents(events: ManualCalendarEvent[]): void {
  try {
    localStorage.setItem(MANUAL_KEY, JSON.stringify(events));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadIncomeGoals(): IncomeGoal[] {
  try {
    const raw = localStorage.getItem(GOALS_KEY);
    if (raw) return JSON.parse(raw) as IncomeGoal[];
  } catch {
    // Ignore
  }
  return [
    {
      id: 'goal-default-10k',
      name: 'Starter Passive Income',
      targetMonthlyIncome: 10000,
      currency: 'INR',
      assumedAnnualYieldPct: 4,
      inflationPct: 5,
      horizonYears: 10,
      createdAt: new Date().toISOString(),
    },
  ];
}

export function saveIncomeGoals(goals: IncomeGoal[]): void {
  try {
    localStorage.setItem(GOALS_KEY, JSON.stringify(goals));
  } catch {
    // Ignore
  }
}

export function loadRecurringSchedules(): RecurringScheduleItem[] {
  try {
    const raw = localStorage.getItem(RECURRING_KEY);
    return raw ? (JSON.parse(raw) as RecurringScheduleItem[]) : [];
  } catch {
    return [];
  }
}

export function saveRecurringSchedules(items: RecurringScheduleItem[]): void {
  try {
    localStorage.setItem(RECURRING_KEY, JSON.stringify(items));
  } catch {
    // Ignore
  }
}

export function expandManualEvents(
  items: ManualCalendarEvent[],
  fromDate: string,
  toDate: string,
): FinancialEvent[] {
  const out: FinancialEvent[] = [];
  for (const m of items) {
    const dates: string[] = [];
    if (m.recurrence === 'none') {
      dates.push(m.startDate);
    } else {
      const startMs = Date.parse(`${m.startDate}T00:00:00Z`);
      for (let i = 0; i < 60; i++) {
        let d = m.startDate;
        if (m.recurrence === 'daily') d = new Date(startMs + i * 86400000).toISOString().slice(0, 10);
        else if (m.recurrence === 'weekly') d = new Date(startMs + i * 7 * 86400000).toISOString().slice(0, 10);
        else if (m.recurrence === 'fortnightly') d = new Date(startMs + i * 14 * 86400000).toISOString().slice(0, 10);
        else {
          const step = m.recurrence === 'monthly' ? 1 : m.recurrence === 'quarterly' ? 3 : m.recurrence === 'half_yearly' ? 6 : 12;
          const dt = new Date(startMs);
          dt.setUTCMonth(dt.getUTCMonth() + i * step);
          d = dt.toISOString().slice(0, 10);
        }
        if (d > toDate) break;
        if (d >= fromDate) dates.push(d);
      }
    }

    for (const date of dates) {
      if (m.skippedDates?.includes(date)) continue;
      const completed = m.completedDates?.includes(date);
      out.push({
        eventId: m.recurrence === 'none' ? `manual:${m.id}` : `manual:${m.id}:${date}`,
        category: m.category,
        symbol: m.symbol || undefined,
        issuer: m.symbol || undefined,
        market: m.symbol?.endsWith('.NS') || m.symbol?.endsWith('.BO') ? 'india' : m.symbol?.includes('-USD') ? 'crypto' : 'us',
        announcementDate: m.createdAt.slice(0, 10),
        eventDate: date,
        endDate: m.recurrence === 'none' ? m.endDate : date,
        eventTimestamp: !m.allDay && m.time ? `${date}T${m.time}:00` : undefined,
        allDay: m.allDay,
        timezone: m.timezone,
        currency: m.currency,
        totalAmount: m.expectedAmount,
        status: completed ? 'completed' : 'scheduled',
        title: m.title,
        description: m.description || m.notes || 'Personal calendar reminder.',
        source: 'Personal Reminder (Local)',
        retrievedAt: m.updatedAt,
        lastUpdatedAt: m.updatedAt,
        portfolioRelevance: 'personal',
        confidence: 'manual',
        revisions: [],
        isManual: true,
        metadata: {
          manualId: m.id,
          recurrence: m.recurrence,
          reminderLeadMinutes: m.reminderLeadMinutes,
          notes: m.notes,
        },
      });
    }
  }
  return out;
}

export function formatMoney(value: number | null | undefined, currency = 'INR', compact = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  if (compact) {
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    const sym = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : `${currency} `;
    if (currency === 'INR') {
      if (abs >= 1e7) return `${sign}${sym}${(abs / 1e7).toFixed(2)} Cr`;
      if (abs >= 1e5) return `${sign}${sym}${(abs / 1e5).toFixed(2)} L`;
      if (abs >= 1e3) return `${sign}${sym}${(abs / 1e3).toFixed(1)}K`;
    } else {
      if (abs >= 1e9) return `${sign}${sym}${(abs / 1e9).toFixed(2)}B`;
      if (abs >= 1e6) return `${sign}${sym}${(abs / 1e6).toFixed(2)}M`;
      if (abs >= 1e3) return `${sign}${sym}${(abs / 1e3).toFixed(1)}K`;
    }
    return `${sign}${sym}${abs.toFixed(0)}`;
  }
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: Math.abs(value) >= 1000 ? 0 : 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}
