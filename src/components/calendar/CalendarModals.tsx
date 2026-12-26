import { Bell, Check, Download, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { EVENT_CATEGORY_META } from '../../calendar/eventEngine';
import type { EventCategory, ManualCalendarEvent, RecurrenceFrequency } from '../../calendar/types';
import type { AlertEvent } from '../../intelligence/types';

interface ManualEventModalProps {
  open: boolean;
  editing: ManualCalendarEvent | null;
  defaultDate: string;
  defaultTimezone: string;
  defaultCurrency: string;
  onClose: () => void;
  onSave: (event: ManualCalendarEvent) => void;
}

const MANUAL_CATEGORIES: EventCategory[] = [
  'reminder',
  'dividend',
  'earnings',
  'sip',
  'scheduled_deposit',
  'bond_coupon',
  'bond_maturity',
  'crypto_unlock',
  'crypto_staking',
  'stock_split',
  'bonus_issue',
  'rights_issue',
  'buyback',
];

export function ManualEventModal({
  open,
  editing,
  defaultDate,
  defaultTimezone,
  defaultCurrency,
  onClose,
  onSave,
}: ManualEventModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState(defaultDate);
  const [time, setTime] = useState('09:30');
  const [allDay, setAllDay] = useState(true);
  const [category, setCategory] = useState<EventCategory>('reminder');
  const [symbol, setSymbol] = useState('');
  const [recurrence, setRecurrence] = useState<RecurrenceFrequency>('none');
  const [reminderLeadMinutes, setReminderLeadMinutes] = useState<string>('1440');
  const [expectedAmount, setExpectedAmount] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setTitle(editing.title);
      setDescription(editing.description);
      setStartDate(editing.startDate);
      setEndDate(editing.endDate);
      setTime(editing.time || '09:30');
      setAllDay(editing.allDay);
      setCategory(editing.category);
      setSymbol(editing.symbol || '');
      setRecurrence(editing.recurrence);
      setReminderLeadMinutes(editing.reminderLeadMinutes === null ? 'none' : String(editing.reminderLeadMinutes));
      setExpectedAmount(editing.expectedAmount !== undefined ? String(editing.expectedAmount) : '');
      setCurrency(editing.currency);
      setNotes(editing.notes || '');
    } else {
      setTitle('');
      setDescription('');
      setStartDate(defaultDate);
      setEndDate(defaultDate);
      setTime('09:30');
      setAllDay(true);
      setCategory('reminder');
      setSymbol('');
      setRecurrence('none');
      setReminderLeadMinutes('1440');
      setExpectedAmount('');
      setCurrency(defaultCurrency);
      setNotes('');
    }
  }, [open, editing, defaultDate, defaultCurrency]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startDate) return;
    const nowIso = new Date().toISOString();
    onSave({
      id: editing?.id || crypto.randomUUID(),
      title: title.trim(),
      description: description.trim(),
      startDate,
      endDate: endDate >= startDate ? endDate : startDate,
      time: allDay ? undefined : time,
      allDay,
      timezone: editing?.timezone || defaultTimezone,
      category,
      symbol: symbol.trim().toUpperCase() || undefined,
      recurrence,
      reminderLeadMinutes: reminderLeadMinutes === 'none' ? null : Number(reminderLeadMinutes),
      expectedAmount: expectedAmount && Number.isFinite(Number(expectedAmount)) ? Number(expectedAmount) : undefined,
      currency,
      notes: notes.trim() || undefined,
      completedDates: editing?.completedDates || [],
      skippedDates: editing?.skippedDates || [],
      createdAt: editing?.createdAt || nowIso,
      updatedAt: nowIso,
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/50 backdrop-blur-[1px]"
          />
          <motion.form
            role="dialog"
            aria-modal="true"
            aria-label={editing ? 'Edit Personal Event' : 'Add Manual Event or Reminder'}
            onSubmit={handleSubmit}
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            className="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-divider)] px-5 py-3.5">
              <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                {editing ? 'Edit Personal Event' : 'Add Manual Event / Reminder'}
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={onClose}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 overflow-y-auto px-5 py-4 text-xs sm:grid-cols-2">
              <label className="sm:col-span-2">
                <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Title *</span>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Review portfolio allocation"
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Category</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EventCategory)}
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-3 pr-7 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
                >
                  {MANUAL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {EVENT_CATEGORY_META[c]?.label || c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Symbol (optional)</span>
                <input
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  placeholder="TCS.NS, AAPL, BTC-USD"
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-mono text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Start Date *</span>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-mono text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">End Date</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-mono text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
                />
              </label>

              <div className="flex min-h-[2rem] items-center gap-3 sm:col-span-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-secondary)]">
                  <input
                    type="checkbox"
                    checked={allDay}
                    onChange={(e) => setAllDay(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--accent-solid-bg)]"
                  />
                  All-day event
                </label>
                {!allDay ? (
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
                  />
                ) : null}
              </div>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Recurrence</span>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as RecurrenceFrequency)}
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-3 pr-7 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
                >
                  <option value="none">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="fortnightly">Fortnightly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="half_yearly">Half-yearly</option>
                  <option value="annual">Annual</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Reminder</span>
                <select
                  value={reminderLeadMinutes}
                  onChange={(e) => setReminderLeadMinutes(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-3 pr-7 text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
                >
                  <option value="none">No reminder</option>
                  <option value="0">At event time</option>
                  <option value="15">15 minutes before</option>
                  <option value="60">1 hour before</option>
                  <option value="1440">1 day before</option>
                  <option value="4320">3 days before</option>
                  <option value="10080">7 days before</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Expected Amount (optional)</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={expectedAmount}
                  onChange={(e) => setExpectedAmount(e.target.value)}
                  placeholder="0.00"
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-mono text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Currency</span>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-3 pr-7 font-mono text-xs text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
                >
                  <option value="INR">INR</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                </select>
              </label>

              <label className="sm:col-span-2">
                <span className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">Notes / Description</span>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional details stored locally on this device..."
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 text-xs text-[var(--ink-primary)]"
                />
              </label>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--border-divider)] bg-[var(--bg-header)] px-5 py-3">
              <span className="text-[11px] text-[var(--ink-muted)]">Stored locally · Separate from provider records</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-8 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 rounded-lg bg-[var(--accent-solid-bg)] px-3.5 text-xs font-semibold text-[var(--accent-solid-ink)] hover:opacity-90"
                >
                  {editing ? 'Save Changes' : 'Create Event'}
                </button>
              </div>
            </div>
          </motion.form>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

interface ExportModalProps {
  open: boolean;
  counts: { all: number; portfolio: number; dividends: number; sip: number; earnings: number; manual: number };
  onClose: () => void;
  onExport: (scope: 'all' | 'portfolio' | 'dividends' | 'sip' | 'earnings' | 'manual', format: 'ics' | 'csv') => void;
}

export function CalendarExportModal({ open, counts, onClose, onExport }: ExportModalProps) {
  const [scope, setScope] = useState<'all' | 'portfolio' | 'dividends' | 'sip' | 'earnings' | 'manual'>('all');
  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-black/50" />
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-divider)] px-5 py-3.5">
              <h3 className="text-sm font-bold text-[var(--ink-primary)]">Export Calendar</h3>
              <button type="button" onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              <p className="text-[var(--ink-muted)]">
                Download standard RFC 5545 <code className="font-mono">.ics</code> files compatible with Google Calendar, Outlook, and Apple Calendar, or <code className="font-mono">.csv</code> tables. Sensitive account details are omitted by default. This is a one-way file export (no cloud sync or OAuth).
              </p>
              <div className="space-y-1.5">
                {(
                  [
                    ['all', 'Filtered Calendar View', counts.all],
                    ['portfolio', 'Portfolio-Relevant Events', counts.portfolio],
                    ['dividends', 'Dividend Calendar', counts.dividends],
                    ['sip', 'SIP & Recurring Schedule', counts.sip],
                    ['earnings', 'Earnings Calendar', counts.earnings],
                    ['manual', 'Personal Reminders', counts.manual],
                  ] as const
                ).map(([id, label, count]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setScope(id)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors ${
                      scope === id
                        ? 'border-[var(--ink-primary)] bg-[var(--bg-surface)] font-semibold text-[var(--ink-primary)]'
                        : 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span>{label}</span>
                    <span className="font-mono tabular-nums text-[var(--ink-muted)]">{count}</span>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { onExport(scope, 'ics'); onClose(); }}
                  className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-solid-bg)] text-xs font-semibold text-[var(--accent-solid-ink)] hover:opacity-90"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export .ics
                </button>
                <button
                  type="button"
                  onClick={() => { onExport(scope, 'csv'); onClose(); }}
                  className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export .csv
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

interface CalendarNotifDrawerProps {
  open: boolean;
  alerts: AlertEvent[];
  quietStart: string;
  quietEnd: string;
  browserNotifications: boolean;
  onChangeQuietHours: (start: string, end: string) => void;
  onToggleBrowserNotifications: (enabled: boolean) => void;
  onMarkAllRead: () => void;
  onDismiss: (id: string) => void;
  onClose: () => void;
}

export function CalendarNotificationsDrawer({
  open,
  alerts,
  quietStart,
  quietEnd,
  browserNotifications,
  onChangeQuietHours,
  onToggleBrowserNotifications,
  onMarkAllRead,
  onDismiss,
  onClose,
}: CalendarNotifDrawerProps) {
  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="fixed inset-0 z-40 bg-black/40" />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Calendar notifications"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 400, damping: 36 }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-[var(--border-divider)] bg-[var(--bg-panel)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-divider)] px-4 py-3.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
                <Bell className="h-4 w-4" />
                Notifications
              </div>
              <div className="flex items-center gap-2">
                {alerts.some((a) => !a.read) ? (
                  <button type="button" onClick={onMarkAllRead} className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]">
                    <Check className="h-3 w-3" /> Read all
                  </button>
                ) : null}
                <button type="button" onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
              <div className="axiom-subcard space-y-2 rounded-xl p-3">
                <label className="flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--ink-primary)]">
                  <span>Optional browser notifications</span>
                  <input
                    type="checkbox"
                    checked={browserNotifications}
                    onChange={(e) => {
                      const next = e.target.checked;
                      if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') {
                        void Notification.requestPermission().then((p) => onToggleBrowserNotifications(p === 'granted'));
                      } else {
                        onToggleBrowserNotifications(next);
                      }
                    }}
                    className="accent-[var(--accent-solid-bg)]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label>
                    <span className="text-[10px] text-[var(--ink-muted)]">Quiet start</span>
                    <input type="time" value={quietStart} onChange={(e) => onChangeQuietHours(e.target.value, quietEnd)} className="mt-0.5 h-8 w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 font-mono text-[11px]" />
                  </label>
                  <label>
                    <span className="text-[10px] text-[var(--ink-muted)]">Quiet end</span>
                    <input type="time" value={quietEnd} onChange={(e) => onChangeQuietHours(quietStart, e.target.value)} className="mt-0.5 h-8 w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 font-mono text-[11px]" />
                  </label>
                </div>
                <p className="text-[10px] text-[var(--ink-muted)]">
                  Local reminders run inside AXIOM (zero external servers) and require the app to be open to fire browser notifications.
                </p>
              </div>
              {alerts.length === 0 ? (
                <p className="py-8 text-center text-[var(--ink-muted)]">No calendar notifications yet.</p>
              ) : (
                alerts.map((a) => (
                  <div
                    key={a.id}
                    className={`rounded-xl border p-3 ${
                      a.read ? 'border-[var(--border-hairline)] bg-[var(--bg-surface)]' : 'border-[var(--ink-primary)] bg-[var(--bg-panel)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-[var(--ink-primary)]">{a.ruleLabel}</span>
                      <button type="button" onClick={() => onDismiss(a.id)} className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)]">
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                    <p className="mt-1 text-[var(--ink-secondary)]">{a.message}</p>
                    <span className="mt-1 block font-mono text-[10px] text-[var(--ink-muted)]">{a.timestamp.slice(0, 16).replace('T', ' ')}</span>
                  </div>
                ))
              )}
            </div>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}
