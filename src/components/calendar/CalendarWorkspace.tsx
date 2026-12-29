import {
  Bell,
  Download,
  Lock,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { calculateDividendEntitlement } from '../../calendar/dividendEngine';
import {
  deduplicateFinancialEvents,
  filterEventsPointInTime,
} from '../../calendar/eventEngine';
import {
  generateEventsCsv,
  generateIcsCalendar,
  triggerTextDownload,
} from '../../calendar/exportEngine';
import {
  computeMonthlyFundingProjection,
  generateRecurringOccurrences,
  recurringToCalendarEvents,
} from '../../calendar/fundingEngine';
import { extractIncomeRecords, summarizeIncome } from '../../calendar/incomeEngine';
import {
  expandManualEvents,
  loadCalendarPrefs,
  loadIncomeGoals,
  loadManualEvents,
  loadRecurringSchedules,
  saveCalendarPrefs,
  saveIncomeGoals,
  saveManualEvents,
  saveRecurringSchedules,
} from '../../calendar/storage';
import type {
  CalendarMarketScope,
  CalendarPreferences,
  CalendarSubTab,
  DividendMeta,
  FinancialEvent,
  IncomeGoal,
  ManualCalendarEvent,
  RecurringScheduleItem,
} from '../../calendar/types';
import {
  loadAlertHistory,
  saveAlertHistory,
} from '../../intelligence/alertEngine';
import { cachedFetchJson } from '../../intelligence/requestManager';
import type { AlertEvent } from '../../intelligence/types';
import { today as localToday, type Book } from '../../portfolio/model';
import { read as readRealPortfolio } from '../../portfolio/storage';
import { books as readVirtualPortfolios } from '../../portfolio/virtualStorage';
import { CalendarCorporateActionsTab, CalendarEarningsTab } from './CalendarActionsEarningsTab';
import { CalendarEconomicTab } from './CalendarEconomicTab';
import { CalendarEventDrawer } from './CalendarEventDrawer';
import { CalendarForecastTab } from './CalendarForecastTab';
import { CalendarGridTab } from './CalendarGridTab';
import { CalendarIncomeTab } from './CalendarIncomeTab';
import {
  CalendarExportModal,
  CalendarNotificationsDrawer,
  ManualEventModal,
} from './CalendarModals';
import { CalendarOverviewTab } from './CalendarOverviewTab';
import { CalendarRecurringTab } from './CalendarRecurringTab';

const CALENDAR_TABS: ReadonlyArray<{ id: CalendarSubTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'income', label: 'Income' },
  { id: 'actions', label: 'Corporate Actions' },
  { id: 'earnings', label: 'Earnings' },
  { id: 'economic', label: 'Economic Events' },
  { id: 'recurring', label: 'Recurring' },
  { id: 'forecast', label: 'Forecast' },
];

const MARKET_SCOPES: ReadonlyArray<{ id: CalendarMarketScope; label: string }> = [
  { id: 'all', label: 'All Markets' },
  { id: 'india', label: 'India' },
  { id: 'us', label: 'United States' },
  { id: 'global', label: 'Global' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'my_portfolio', label: 'My Portfolio' },
  { id: 'virtual_portfolio', label: 'Virtual Portfolio' },
  { id: 'watchlist', label: 'Watchlist' },
];

interface CalendarWorkspaceProps {
  watchlistSymbols: string[];
  isReplayActive?: boolean;
  replayAsOfDate?: string | null;
  personalReviewReminders?: ManualCalendarEvent[];
  externalSubTab?: CalendarSubTab;
  onSubTabChange?: (tab: CalendarSubTab) => void;
  onOpenTerminal: (symbol: string) => void;
  onOpenNews: (symbol: string) => void;
  onOpenVirtual: (symbol: string) => void;
  onOpenPortfolio: () => void;
  initialFocusSymbol?: string | null;
}

export function CalendarWorkspace({
  watchlistSymbols,
  isReplayActive = false,
  replayAsOfDate = null,
  personalReviewReminders = [],
  externalSubTab,
  onSubTabChange,
  onOpenTerminal,
  onOpenNews,
  onOpenVirtual,
  onOpenPortfolio,
}: CalendarWorkspaceProps) {
  const [prefs, setPrefs] = useState<CalendarPreferences>(() => loadCalendarPrefs());
  const [manualEvents, setManualEvents] = useState<ManualCalendarEvent[]>(() => loadManualEvents());
  const [goals, setGoals] = useState<IncomeGoal[]>(() => loadIncomeGoals());
  const [recurring, setRecurring] = useState<RecurringScheduleItem[]>(() => loadRecurringSchedules());
  const [alerts, setAlerts] = useState<AlertEvent[]>(() => loadAlertHistory());

  const [realBooks, setRealBooks] = useState<Book[]>([]);
  const [virtualBooks, setVirtualBooks] = useState<Book[]>([]);
  const [providerEvents, setProviderEvents] = useState<FinancialEvent[]>([]);
  const [econEvents, setEconEvents] = useState<FinancialEvent[]>([]);
  const [econSources, setEconSources] = useState<Array<{ source: string; ok: boolean; count: number; error?: string }>>([]);
  const [dividendMetaMap, setDividendMetaMap] = useState<Record<string, DividendMeta>>({});
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [providerNote, setProviderNote] = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<string | null>(null);

  const [selectedEvent, setSelectedEvent] = useState<FinancialEvent | null>(null);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [editingManual, setEditingManual] = useState<ManualCalendarEvent | null>(null);
  const [manualDefaultDate, setManualDefaultDate] = useState(() => localToday());
  const [exportOpen, setExportOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const todayIso = isReplayActive && replayAsOfDate ? replayAsOfDate : localToday();

  const updatePrefs = useCallback((patch: Partial<CalendarPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveCalendarPrefs(next);
      return next;
    });
    if (patch.subTab && onSubTabChange) {
      onSubTabChange(patch.subTab);
    }
  }, [onSubTabChange]);

  useEffect(() => {
    if (externalSubTab && externalSubTab !== prefs.subTab) {
      setPrefs((prev) => {
        const next = { ...prev, subTab: externalSubTab };
        saveCalendarPrefs(next);
        return next;
      });
    }
  }, [externalSubTab, prefs.subTab]);

  // Load local real & virtual portfolios (read-only)
  useEffect(() => {
    let alive = true;
    void readRealPortfolio()
      .then((s) => {
        if (alive) setRealBooks(s.books || []);
      })
      .catch(() => {});
    void readVirtualPortfolios()
      .then((vb) => {
        if (alive) setVirtualBooks(vb || []);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const activeBook = useMemo<Book | null>(() => {
    if (prefs.selectedPortfolioId.startsWith('real:')) {
      const id = prefs.selectedPortfolioId.slice(5);
      return realBooks.find((b) => b.id === id) || null;
    }
    if (prefs.selectedPortfolioId.startsWith('virtual:')) {
      const id = prefs.selectedPortfolioId.slice(8);
      return virtualBooks.find((b) => b.id === id) || null;
    }
    if (prefs.marketScope === 'virtual_portfolio' && virtualBooks.length > 0) return virtualBooks[0];
    return realBooks[0] || virtualBooks[0] || null;
  }, [prefs.selectedPortfolioId, prefs.marketScope, realBooks, virtualBooks]);

  const heldSymbolsSet = useMemo(() => {
    const s = new Set<string>();
    for (const b of realBooks) {
      for (const r of b.rows) {
        if (!r.void && r.symbol && !r.symbol.startsWith('AMFI:')) {
          s.add(r.symbol.toUpperCase());
        }
      }
    }
    return s;
  }, [realBooks]);

  const virtualSymbolsSet = useMemo(() => {
    const s = new Set<string>();
    for (const b of virtualBooks) {
      for (const r of b.rows) {
        if (!r.void && r.symbol && !r.symbol.startsWith('AMFI:')) {
          s.add(r.symbol.toUpperCase());
        }
      }
    }
    return s;
  }, [virtualBooks]);

  const watchSet = useMemo(
    () => new Set(watchlistSymbols.map((x) => x.toUpperCase())),
    [watchlistSymbols],
  );

  // Public symbol list only — NEVER sends quantities, balances, or account IDs!
  const fetchSymbols = useMemo(() => {
    const core = ['TCS.NS', 'INFY.NS', 'HDFCBANK.NS', 'ITC.NS', 'RELIANCE.NS', 'SBIN.NS', 'MSFT', 'AAPL'];
    const merged = Array.from(
      new Set([
        ...core,
        ...Array.from(heldSymbolsSet).slice(0, 6),
        ...Array.from(virtualSymbolsSet).slice(0, 4),
        ...watchlistSymbols.filter((x) => !x.startsWith('AMFI:') && !x.includes('-USD')).slice(0, 6),
      ]),
    );
    return merged.slice(0, 18);
  }, [heldSymbolsSet, virtualSymbolsSet, watchlistSymbols]);

  const fetchCalendarData = useCallback(async (force = false) => {
    if (isReplayActive) return; // Never leak live provider responses into historical replay!
    setLoadingEvents(true);
    try {
      const symQuery = encodeURIComponent(fetchSymbols.join(','));
      const [eqRes, ecRes] = await Promise.allSettled([
        cachedFetchJson<{
          events: Array<Record<string, unknown>>;
          dividendMeta: DividendMeta[];
          retrievedAt: string;
          coverageNote?: string;
        }>(`cal:sym:${fetchSymbols.join(',')}`, `/api/market-intel?mode=calendar-symbols&symbols=${symQuery}${force ? '&refresh=1' : ''}`, {
          provider: 'calendar-events',
          ttlMs: 900_000,
        }),
        cachedFetchJson<{
          items: Array<Record<string, unknown>>;
          sourceStatus: Array<{ source: string; ok: boolean; count: number; error?: string }>;
          retrievedAt: string;
        }>('cal:econ:v2', `/api/market-intel?mode=calendar-economic${force ? '&refresh=1' : ''}`, {
          provider: 'calendar-economic',
          ttlMs: 1_800_000,
        }),
      ]);

      if (eqRes.status === 'fulfilled') {
        const mapped: FinancialEvent[] = (eqRes.value.data.events || []).map((raw) => {
          const sym = String(raw.symbol || '').toUpperCase();
          const relevance: FinancialEvent['portfolioRelevance'] = heldSymbolsSet.has(sym)
            ? 'held'
            : virtualSymbolsSet.has(sym)
              ? 'virtual'
              : watchSet.has(sym)
                ? 'watchlist'
                : 'market';
          return {
            ...(raw as unknown as FinancialEvent),
            portfolioRelevance: relevance,
            revisions: [],
          };
        });
        setProviderEvents(mapped);
        const metaMap: Record<string, DividendMeta> = {};
        for (const m of eqRes.value.data.dividendMeta || []) {
          metaMap[m.symbol.toUpperCase()] = m;
        }
        setDividendMetaMap(metaMap);
        setLastFetchedAt(eqRes.value.data.retrievedAt);
        setProviderNote(eqRes.value.data.coverageNote || null);
      }

      if (ecRes.status === 'fulfilled') {
        const seenEconIds = new Set<string>();
        const econMapped: FinancialEvent[] = [];
        for (const raw of ecRes.value.data.items || []) {
          const baseId = String(raw.id);
          const uniqueId = seenEconIds.has(baseId) ? `${baseId}-${econMapped.length}` : baseId;
          seenEconIds.add(uniqueId);
          econMapped.push({
            eventId: uniqueId,
            providerEventId: raw.providerEventId ? String(raw.providerEventId) : undefined,
            category: 'economic',
            market: (raw.market as FinancialEvent['market']) || 'global',
            eventDate: String(raw.eventDate),
            eventTimestamp: raw.eventTimestamp ? String(raw.eventTimestamp) : undefined,
            allDay: !raw.eventTimestamp,
            timezone: String(raw.timezone || 'UTC'),
            currency: raw.market === 'india' ? 'INR' : 'USD',
            status: (raw.status as FinancialEvent['status']) || 'completed',
            title: String(raw.title),
            description: String(raw.description || raw.title),
            source: String(raw.source),
            sourceUrl: raw.sourceUrl ? String(raw.sourceUrl) : undefined,
            retrievedAt: String(raw.retrievedAt || new Date().toISOString()),
            lastUpdatedAt: String(raw.retrievedAt || new Date().toISOString()),
            portfolioRelevance: 'market',
            confidence: 'medium',
            revisions: [],
            metadata: { importance: raw.importance || 'medium' },
          });
        }
        setEconEvents(econMapped);
        setEconSources(ecRes.value.data.sourceStatus || []);
      }
    } finally {
      setLoadingEvents(false);
    }
  }, [fetchSymbols, heldSymbolsSet, virtualSymbolsSet, watchSet, isReplayActive]);

  useEffect(() => {
    void fetchCalendarData(false);
  }, [fetchCalendarData]);

  // Recurring occurrences for -30d to +365d
  const fromOcc = useMemo(() => new Date(Date.parse(`${todayIso}T00:00:00Z`) - 30 * 86400000).toISOString().slice(0, 10), [todayIso]);
  const toOcc = useMemo(() => new Date(Date.parse(`${todayIso}T00:00:00Z`) + 365 * 86400000).toISOString().slice(0, 10), [todayIso]);

  const occurrences = useMemo(() => generateRecurringOccurrences(recurring, fromOcc, toOcc), [recurring, fromOcc, toOcc]);
  const recurringEvents = useMemo(() => recurringToCalendarEvents(occurrences, prefs.timezone), [occurrences, prefs.timezone]);
  const manualExpanded = useMemo(
    () => expandManualEvents([...manualEvents, ...personalReviewReminders], fromOcc, toOcc),
    [manualEvents, personalReviewReminders, fromOcc, toOcc],
  );

  // Combine, deduplicate, and apply strict Historical Replay isolation
  const { allEvents, replayHiddenCount, replayNote } = useMemo(() => {
    const deduped = deduplicateFinancialEvents([
      ...providerEvents,
      ...econEvents,
      ...recurringEvents,
      ...manualExpanded,
    ]);
    const pit = filterEventsPointInTime(deduped, isReplayActive ? replayAsOfDate : null);
    return { allEvents: pit.events, replayHiddenCount: pit.hiddenCount, replayNote: pit.limitedCoverageNote };
  }, [providerEvents, econEvents, recurringEvents, manualExpanded, isReplayActive, replayAsOfDate]);

  // Apply global scope filter
  const scopedEvents = useMemo(() => {
    return allEvents.filter((ev) => {
      if (prefs.marketScope === 'india' && ev.market !== 'india') return false;
      if (prefs.marketScope === 'us' && ev.market !== 'us') return false;
      if (prefs.marketScope === 'global' && ev.market !== 'global' && ev.market !== 'us') return false;
      if (prefs.marketScope === 'crypto' && ev.market !== 'crypto' && !ev.category.startsWith('crypto_')) return false;
      if (prefs.marketScope === 'my_portfolio' && ev.portfolioRelevance !== 'held' && ev.portfolioRelevance !== 'personal') return false;
      if (prefs.marketScope === 'virtual_portfolio' && ev.portfolioRelevance !== 'virtual' && !ev.isVirtual) return false;
      if (prefs.marketScope === 'watchlist' && ev.portfolioRelevance !== 'watchlist') return false;
      return true;
    });
  }, [allEvents, prefs.marketScope]);

  // Income records strictly from ledger(s)
  const incomeRecords = useMemo(() => {
    const booksToRead: Array<{ book: Book; isVirtual: boolean }> = [];
    if (prefs.selectedPortfolioId.startsWith('real:')) {
      const b = realBooks.find((x) => x.id === prefs.selectedPortfolioId.slice(5));
      if (b) booksToRead.push({ book: b, isVirtual: false });
    } else if (prefs.selectedPortfolioId.startsWith('virtual:')) {
      const b = virtualBooks.find((x) => x.id === prefs.selectedPortfolioId.slice(8));
      if (b) booksToRead.push({ book: b, isVirtual: true });
    } else if (prefs.marketScope === 'virtual_portfolio') {
      virtualBooks.forEach((b) => booksToRead.push({ book: b, isVirtual: true }));
    } else {
      realBooks.forEach((b) => booksToRead.push({ book: b, isVirtual: false }));
    }
    return extractIncomeRecords(booksToRead, {
      targetBase: prefs.reportingCurrency,
      accountFilter: prefs.selectedAccount,
      asOfDate: isReplayActive ? replayAsOfDate || undefined : undefined,
    });
  }, [realBooks, virtualBooks, prefs.selectedPortfolioId, prefs.marketScope, prefs.reportingCurrency, prefs.selectedAccount, isReplayActive, replayAsOfDate]);

  const incomeSummary = useMemo(() => summarizeIncome(incomeRecords, todayIso), [incomeRecords, todayIso]);

  // Confirmed upcoming dividend income this month (strictly separated from received)
  const confirmedIncomeThisMonth = useMemo(() => {
    const monthPref = todayIso.slice(0, 7);
    let total = 0;
    for (const ev of scopedEvents) {
      if (ev.category !== 'dividend') continue;
      const payDate = ev.paymentDate || ev.exDate || ev.eventDate;
      if (!payDate.startsWith(monthPref)) continue;
      const ent = calculateDividendEntitlement({ event: ev, book: activeBook, todayIso });
      if (ent.status === 'confirmed' && ent.expectedGrossDividend > 0) {
        total += ent.expectedGrossDividend;
      }
    }
    return Number(total.toFixed(2));
  }, [scopedEvents, activeBook, todayIso]);

  // Estimated next 12m annual income from historical run-rate (never mixed into received)
  const estimatedNext12m = useMemo(() => {
    return incomeSummary.ttmGross > 0 ? incomeSummary.ttmGross : 0;
  }, [incomeSummary.ttmGross]);

  // Opening cash proxy from active ledger (or 0 if none)
  const openingCash = useMemo(() => {
    if (!activeBook) return 0;
    let cash = 0;
    for (const r of activeBook.rows) {
      if (r.void) continue;
      const p = Number(r.price || 0);
      const q = Number(r.qty || 1);
      if (r.type === 'DEPOSIT' || r.type === 'DIVIDEND' || r.type === 'INTEREST') cash += p;
      else if (r.type === 'WITHDRAWAL' || r.type === 'FEES' || r.type === 'TAXES') cash -= p;
      else if (r.type === 'BUY' || r.type === 'SIP') cash -= p * q;
      else if (r.type === 'SELL' || r.type === 'REDEMPTION') cash += p * q;
    }
    return Math.max(0, Number(cash.toFixed(2)));
  }, [activeBook]);

  const fundingThisMonth = useMemo(
    () =>
      computeMonthlyFundingProjection({
        month: todayIso.slice(0, 7),
        openingCash,
        confirmedIncomeThisMonth,
        occurrences,
      }),
    [todayIso, openingCash, confirmedIncomeThisMonth, occurrences],
  );

  // Manual CRUD handlers
  const handleSaveManual = (item: ManualCalendarEvent) => {
    setManualEvents((prev) => {
      const next = prev.some((x) => x.id === item.id)
        ? prev.map((x) => (x.id === item.id ? item : x))
        : [item, ...prev];
      saveManualEvents(next);
      return next;
    });
  };

  const handleDeleteManual = (manualId: string) => {
    setManualEvents((prev) => {
      const next = prev.filter((x) => x.id !== manualId);
      saveManualEvents(next);
      return next;
    });
    setSelectedEvent(null);
  };

  const handleDuplicateManual = (manualId: string) => {
    const src = manualEvents.find((x) => x.id === manualId);
    if (!src) return;
    handleSaveManual({
      ...src,
      id: crypto.randomUUID(),
      title: `${src.title} (Copy)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setSelectedEvent(null);
  };

  const handleToggleCompleteManual = (manualId: string, date: string) => {
    setManualEvents((prev) => {
      const next = prev.map((x) => {
        if (x.id !== manualId) return x;
        const done = x.completedDates.includes(date);
        return {
          ...x,
          completedDates: done ? x.completedDates.filter((d) => d !== date) : [...x.completedDates, date],
          updatedAt: new Date().toISOString(),
        };
      });
      saveManualEvents(next);
      return next;
    });
    setSelectedEvent(null);
  };

  // Export handler
  const handleExport = (scope: 'all' | 'portfolio' | 'dividends' | 'sip' | 'earnings' | 'manual', format: 'ics' | 'csv') => {
    let subset = scopedEvents;
    if (scope === 'portfolio') subset = scopedEvents.filter((e) => e.portfolioRelevance === 'held' || e.portfolioRelevance === 'virtual');
    else if (scope === 'dividends') subset = scopedEvents.filter((e) => e.category === 'dividend');
    else if (scope === 'sip') subset = scopedEvents.filter((e) => ['sip', 'scheduled_purchase', 'scheduled_deposit', 'swp', 'stp'].includes(e.category));
    else if (scope === 'earnings') subset = scopedEvents.filter((e) => e.category === 'earnings');
    else if (scope === 'manual') subset = scopedEvents.filter((e) => e.isManual);

    if (format === 'ics') {
      triggerTextDownload(`axiom-calendar-${scope}.ics`, generateIcsCalendar(subset), 'text/calendar;charset=utf-8');
    } else {
      triggerTextDownload(`axiom-calendar-${scope}.csv`, generateEventsCsv(subset), 'text/csv;charset=utf-8');
    }
  };

  const handleSetReminder = (ev: FinancialEvent) => {
    const newAlert: AlertEvent = {
      id: `cal-rem-${ev.eventId}-${Date.now()}`,
      ruleId: `cal:${ev.eventId}`,
      ruleLabel: `Calendar Reminder · ${ev.symbol || ev.category}`,
      type: 'watchlist_announcement',
      symbol: ev.symbol,
      message: `${ev.title} (${ev.eventDate})`,
      timestamp: new Date().toISOString(),
      read: false,
      sourceUrl: ev.sourceUrl,
    };
    setAlerts((prev) => {
      const next = [newAlert, ...prev];
      saveAlertHistory(next);
      return next;
    });
    setNotifOpen(true);
  };

  const unreadAlerts = alerts.filter((a) => !a.read).length;

  return (
    <div className="axiom-calendar axiom-container space-y-4 py-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-[var(--ink-primary)] sm:text-xl">
            Investment Calendar & Income Intelligence
          </h1>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            Dividends, earnings, corporate actions, macro releases, recurring SIPs, and passive income analytics.
            {lastFetchedAt ? ` · Updated ${lastFetchedAt.slice(11, 16)} UTC` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setEditingManual(null);
              setManualDefaultDate(todayIso);
              setManualModalOpen(true);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent-solid-bg)] px-3 text-xs font-semibold text-[var(--accent-solid-ink)] hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" /> Add Event
          </button>
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Download className="h-3.5 w-3.5" /> Export
          </button>
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label="Open calendar notifications"
            className="relative inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Bell className="h-3.5 w-3.5" />
            {unreadAlerts > 0 ? (
              <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--neg-color)] px-1 font-mono text-[9px] font-bold text-white">
                {unreadAlerts}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            disabled={loadingEvents || isReplayActive}
            onClick={() => void fetchCalendarData(true)}
            aria-label="Refresh events"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingEvents ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Historical Replay Isolation Banner */}
      {isReplayActive && replayAsOfDate ? (
        <div className="flex items-start gap-2 rounded-xl border border-[#d97706]/35 bg-[#d97706]/10 px-3.5 py-2 text-xs text-[#b45309] dark:text-[#fbbf24]">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Historical Replay Active ({replayAsOfDate}): {replayHiddenCount} future/unannounced event(s) hidden and live provider fetches paused. {replayNote || ''}
          </span>
        </div>
      ) : null}

      {/* Global Controls: Market Scope + Portfolio/Currency/Timezone */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-1">
          {MARKET_SCOPES.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => updatePrefs({ marketScope: sc.id })}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                prefs.marketScope === sc.id
                  ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {sc.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <select
            aria-label="Select portfolio"
            value={prefs.selectedPortfolioId}
            onChange={(e) => updatePrefs({ selectedPortfolioId: e.target.value })}
            className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] pl-2.5 pr-7 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
          >
            <option value="all">All Real Portfolios</option>
            {realBooks.map((b) => (
              <option key={b.id} value={`real:${b.id}`}>Real · {b.name}</option>
            ))}
            {virtualBooks.map((b) => (
              <option key={b.id} value={`virtual:${b.id}`}>Virtual · {b.name}</option>
            ))}
          </select>

          <select
            aria-label="Reporting currency"
            value={prefs.reportingCurrency}
            onChange={(e) => updatePrefs({ reportingCurrency: e.target.value as 'INR' | 'USD' })}
            className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] pl-2.5 pr-7 font-mono text-xs font-semibold text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
          >
            <option value="INR">INR (₹)</option>
            <option value="USD">USD ($)</option>
          </select>

          <select
            aria-label="Display timezone"
            value={prefs.timezone}
            onChange={(e) => updatePrefs({ timezone: e.target.value })}
            className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] pl-2.5 pr-7 font-mono text-[11px] text-[var(--ink-secondary)] outline-none focus:border-[var(--ink-primary)]"
          >
            <option value="Asia/Kolkata">IST (Asia/Kolkata)</option>
            <option value="America/New_York">ET (America/New_York)</option>
            <option value="Europe/London">UK (Europe/London)</option>
            <option value="UTC">UTC</option>
          </select>
        </div>
      </div>

      {/* Internal 8-Tab Bar */}
      <nav aria-label="Calendar sections" className="no-scrollbar flex gap-1 overflow-x-auto border-b border-[var(--border-divider)]">
        {CALENDAR_TABS.map((t) => {
          const active = prefs.subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => updatePrefs({ subTab: t.id })}
              className={`shrink-0 border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'border-[var(--ink-primary)] text-[var(--ink-primary)]'
                  : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </nav>

      {/* Active Tab Content */}
      {prefs.subTab === 'overview' ? (
        <CalendarOverviewTab
          todayIso={todayIso}
          currency={prefs.reportingCurrency}
          events={scopedEvents}
          incomeSummary={incomeSummary}
          funding={fundingThisMonth}
          upcomingOccurrences={occurrences}
          confirmedIncomeThisMonth={confirmedIncomeThisMonth}
          estimatedNext12m={estimatedNext12m}
          onSelectEvent={setSelectedEvent}
          onNavigateTab={(tab) => updatePrefs({ subTab: tab })}
          onOpenAddManual={(d) => {
            setEditingManual(null);
            setManualDefaultDate(d || todayIso);
            setManualModalOpen(true);
          }}
        />
      ) : prefs.subTab === 'calendar' ? (
        <CalendarGridTab
          todayIso={todayIso}
          viewMode={prefs.viewMode}
          onChangeViewMode={(mode) => updatePrefs({ viewMode: mode })}
          events={scopedEvents}
          onSelectEvent={setSelectedEvent}
          onOpenAddManual={(d) => {
            setEditingManual(null);
            setManualDefaultDate(d);
            setManualModalOpen(true);
          }}
        />
      ) : prefs.subTab === 'income' ? (
        <CalendarIncomeTab
          todayIso={todayIso}
          currency={prefs.reportingCurrency}
          records={incomeRecords}
          dividendEvents={scopedEvents.filter((e) => e.category === 'dividend')}
          dividendMetaMap={dividendMetaMap}
          activeBook={activeBook}
          confirmedUpcoming={confirmedIncomeThisMonth}
          estimatedAnnual={estimatedNext12m}
          onSelectEvent={setSelectedEvent}
        />
      ) : prefs.subTab === 'actions' ? (
        <CalendarCorporateActionsTab
          events={scopedEvents}
          activeBook={activeBook}
          onSelectEvent={setSelectedEvent}
        />
      ) : prefs.subTab === 'earnings' ? (
        <CalendarEarningsTab
          todayIso={todayIso}
          events={scopedEvents}
          onSelectEvent={setSelectedEvent}
          onOpenTerminal={onOpenTerminal}
        />
      ) : prefs.subTab === 'economic' ? (
        <CalendarEconomicTab
          events={allEvents}
          timezone={prefs.timezone}
          sourceStatus={econSources}
          marketScope={prefs.marketScope}
          onChangeMarketScope={(scope) => updatePrefs({ marketScope: scope })}
          onSelectEvent={setSelectedEvent}
        />
      ) : prefs.subTab === 'recurring' ? (
        <CalendarRecurringTab
          todayIso={todayIso}
          currency={prefs.reportingCurrency}
          schedules={recurring}
          occurrences={occurrences}
          openingCash={openingCash}
          confirmedIncomeThisMonth={confirmedIncomeThisMonth}
          onSaveSchedule={(item) => {
            setRecurring((prev) => {
              const next = prev.some((x) => x.id === item.id)
                ? prev.map((x) => (x.id === item.id ? item : x))
                : [item, ...prev];
              saveRecurringSchedules(next);
              return next;
            });
          }}
          onDeleteSchedule={(id) => {
            setRecurring((prev) => {
              const next = prev.filter((x) => x.id !== id);
              saveRecurringSchedules(next);
              return next;
            });
          }}
          onTogglePause={(id) => {
            setRecurring((prev) => {
              const next = prev.map((x) =>
                x.id === id ? { ...x, status: x.status === 'active' ? 'paused' as const : 'active' as const, updatedAt: new Date().toISOString() } : x,
              );
              saveRecurringSchedules(next);
              return next;
            });
          }}
          onSkipNext={(id, date) => {
            setRecurring((prev) => {
              const next = prev.map((x) =>
                x.id === id && !x.skippedDates.includes(date)
                  ? { ...x, skippedDates: [...x.skippedDates, date], updatedAt: new Date().toISOString() }
                  : x,
              );
              saveRecurringSchedules(next);
              return next;
            });
          }}
        />
      ) : (
        <CalendarForecastTab
          currency={prefs.reportingCurrency}
          trailingAnnualIncome={incomeSummary.ttmGross}
          confirmedUpcomingYear1={confirmedIncomeThisMonth}
          goals={goals}
          onSaveGoals={(next) => {
            setGoals(next);
            saveIncomeGoals(next);
          }}
        />
      )}

      {providerNote ? (
        <p className="text-[11px] text-[var(--ink-muted)]">{providerNote}</p>
      ) : null}

      {/* Drawers & Modals */}
      <CalendarEventDrawer
        event={selectedEvent}
        activeBook={activeBook}
        timezone={prefs.timezone}
        onClose={() => setSelectedEvent(null)}
        onOpenTerminal={onOpenTerminal}
        onOpenNews={onOpenNews}
        onOpenVirtual={onOpenVirtual}
        onExportIcs={(ev) => triggerTextDownload(`axiom-${ev.eventId.slice(0, 24)}.ics`, generateIcsCalendar([ev]), 'text/calendar;charset=utf-8')}
        onSetReminder={handleSetReminder}
        onEditManual={(id) => {
          const found = manualEvents.find((m) => m.id === id) || null;
          setEditingManual(found);
          setSelectedEvent(null);
          if (found) setManualModalOpen(true);
        }}
        onDuplicateManual={handleDuplicateManual}
        onDeleteManual={handleDeleteManual}
        onToggleCompleteManual={handleToggleCompleteManual}
        onApplyCorporateAction={() => {
          setSelectedEvent(null);
          onOpenPortfolio();
        }}
      />

      <ManualEventModal
        open={manualModalOpen}
        editing={editingManual}
        defaultDate={manualDefaultDate}
        defaultTimezone={prefs.timezone}
        defaultCurrency={prefs.reportingCurrency}
        onClose={() => setManualModalOpen(false)}
        onSave={handleSaveManual}
      />

      <CalendarExportModal
        open={exportOpen}
        counts={{
          all: scopedEvents.length,
          portfolio: scopedEvents.filter((e) => e.portfolioRelevance === 'held' || e.portfolioRelevance === 'virtual').length,
          dividends: scopedEvents.filter((e) => e.category === 'dividend').length,
          sip: scopedEvents.filter((e) => ['sip', 'scheduled_purchase', 'scheduled_deposit', 'swp', 'stp'].includes(e.category)).length,
          earnings: scopedEvents.filter((e) => e.category === 'earnings').length,
          manual: scopedEvents.filter((e) => e.isManual).length,
        }}
        onClose={() => setExportOpen(false)}
        onExport={handleExport}
      />

      <CalendarNotificationsDrawer
        open={notifOpen}
        alerts={alerts}
        quietStart={prefs.quietStart}
        quietEnd={prefs.quietEnd}
        browserNotifications={prefs.browserNotifications}
        onChangeQuietHours={(quietStart, quietEnd) => updatePrefs({ quietStart, quietEnd })}
        onToggleBrowserNotifications={(browserNotifications) => updatePrefs({ browserNotifications })}
        onMarkAllRead={() => {
          setAlerts((prev) => {
            const next = prev.map((a) => ({ ...a, read: true }));
            saveAlertHistory(next);
            return next;
          });
        }}
        onDismiss={(id) => {
          setAlerts((prev) => {
            const next = prev.filter((a) => a.id !== id);
            saveAlertHistory(next);
            return next;
          });
        }}
        onClose={() => setNotifOpen(false)}
      />
    </div>
  );
}

export default CalendarWorkspace;
