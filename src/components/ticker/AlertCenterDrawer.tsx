import { Bell, Check, Plus, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { formatMarketTimestamp } from '../../intelligence/marketStatus';
import type { AlertEvent, AlertRule, AlertType } from '../../intelligence/types';

interface AlertCenterDrawerProps {
  open: boolean;
  rules: AlertRule[];
  history: AlertEvent[];
  prefill?: { symbol: string; price?: number } | null;
  browserNotifications: boolean;
  onToggleBrowserNotifications: (enabled: boolean) => void;
  onSaveRule: (rule: AlertRule) => void;
  onToggleRule: (id: string) => void;
  onDeleteRule: (id: string) => void;
  onMarkAllRead: () => void;
  onClose: () => void;
}

const ALERT_TYPES: ReadonlyArray<{ id: AlertType; label: string; group: string; needsThreshold?: boolean; needsKeyword?: boolean }> = [
  { id: 'price_above', label: 'Price above threshold', group: 'Price', needsThreshold: true },
  { id: 'price_below', label: 'Price below threshold', group: 'Price', needsThreshold: true },
  { id: 'pct_move', label: 'Absolute % move ≥', group: 'Price', needsThreshold: true },
  { id: 'new_52w_high', label: 'Near/New 52-week high', group: 'Price' },
  { id: 'new_52w_low', label: 'Near/New 52-week low', group: 'Price' },
  { id: 'rel_volume', label: 'Relative volume ≥ (×)', group: 'Activity', needsThreshold: true },
  { id: 'activity_score', label: 'Activity score ≥', group: 'Activity', needsThreshold: true },
  { id: 'momentum_change', label: 'Momentum change ≥ (%)', group: 'Activity', needsThreshold: true },
  { id: 'news_material', label: 'Material announcement', group: 'News' },
  { id: 'news_earnings', label: 'Earnings release', group: 'News' },
  { id: 'news_regulatory', label: 'Regulatory development', group: 'News' },
  { id: 'news_neg_sentiment', label: 'Negative sentiment', group: 'News' },
  { id: 'news_pos_sentiment', label: 'Positive sentiment', group: 'News' },
  { id: 'news_keyword', label: 'Custom keyword match', group: 'News', needsKeyword: true },
  { id: 'portfolio_move', label: 'Holding unusual move ≥ (%)', group: 'Portfolio', needsThreshold: true },
  { id: 'portfolio_contribution', label: 'Daily contribution ≥ (pp)', group: 'Portfolio', needsThreshold: true },
  { id: 'watchlist_announcement', label: 'Watchlisted announcement', group: 'Portfolio' },
  { id: 'valuation_threshold', label: 'Price below valuation threshold', group: 'Portfolio', needsThreshold: true },
];

export function AlertCenterDrawer({
  open,
  rules,
  history,
  prefill,
  browserNotifications,
  onToggleBrowserNotifications,
  onSaveRule,
  onToggleRule,
  onDeleteRule,
  onMarkAllRead,
  onClose,
}: AlertCenterDrawerProps) {
  const [tab, setTab] = useState<'rules' | 'history' | 'create'>(prefill ? 'create' : 'rules');
  const [type, setType] = useState<AlertType>('price_above');
  const [symbol, setSymbol] = useState(prefill?.symbol || '');
  const [threshold, setThreshold] = useState(prefill?.price ? String(Number((prefill.price * 1.02).toFixed(2))) : '');
  const [keyword, setKeyword] = useState('');
  const [cooldownMinutes, setCooldownMinutes] = useState('60');
  const [quietStart, setQuietStart] = useState('');
  const [quietEnd, setQuietEnd] = useState('');
  const [notifMessage, setNotifMessage] = useState('');

  const meta = ALERT_TYPES.find((t) => t.id === type)!;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const symClean = symbol.trim().toUpperCase();
    const thrNum = threshold ? Number(threshold) : undefined;
    if (meta.needsThreshold && (thrNum === undefined || !Number.isFinite(thrNum))) return;
    if (meta.needsKeyword && !keyword.trim()) return;

    const rule: AlertRule = {
      id: crypto.randomUUID(),
      label: `${symClean ? `${symClean} · ` : ''}${meta.label}${meta.needsThreshold && thrNum !== undefined ? ` ${thrNum}` : ''}${meta.needsKeyword ? ` "${keyword.trim()}"` : ''}`,
      type,
      symbol: symClean || undefined,
      keyword: meta.needsKeyword ? keyword.trim() : undefined,
      threshold: meta.needsThreshold ? thrNum : undefined,
      enabled: true,
      cooldownMinutes: Math.max(1, Number(cooldownMinutes) || 60),
      quietStart: quietStart || undefined,
      quietEnd: quietEnd || undefined,
      createdAt: new Date().toISOString(),
    };
    onSaveRule(rule);
    setTab('rules');
    setThreshold('');
    setKeyword('');
  };

  const handleBrowserToggle = async () => {
    setNotifMessage('');
    if (browserNotifications) {
      onToggleBrowserNotifications(false);
      return;
    }
    if (typeof Notification === 'undefined') {
      setNotifMessage('Browser notifications are unsupported on this device.');
      return;
    }
    if (Notification.permission === 'granted') {
      onToggleBrowserNotifications(true);
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') onToggleBrowserNotifications(true);
    else setNotifMessage('Permission denied — in-app alerts remain active.');
  };

  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px]"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Alert Center"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[460px] flex-col border-l border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-[var(--border-divider)] px-5 py-4">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[var(--ink-primary)]" />
                <h2 className="text-sm font-bold text-[var(--ink-primary)]">Market Alerts</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close alerts"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-2 text-[11px] text-[var(--ink-secondary)]">
              Monitoring runs locally <strong>only while AXIOM is open</strong>. No background service, email, or account is required.
            </div>

            <div className="flex items-center gap-1 border-b border-[var(--border-hairline)] px-4 py-2">
              {(['rules', 'create', 'history'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                    tab === t
                      ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {t === 'history' ? `History (${history.filter((h) => !h.read).length})` : t === 'rules' ? `Rules (${rules.length})` : 'New Alert'}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {tab === 'create' ? (
                <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                  <label className="block space-y-1">
                    <span className="font-semibold text-[var(--ink-secondary)]">Alert Condition</span>
                    <select
                      value={type}
                      onChange={(e) => setType(e.target.value as AlertType)}
                      className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[var(--ink-primary)]"
                    >
                      {ALERT_TYPES.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.group}: {a.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="font-semibold text-[var(--ink-secondary)]">Symbol (optional for news/portfolio)</span>
                    <input
                      value={symbol}
                      onChange={(e) => setSymbol(e.target.value)}
                      placeholder="e.g. RELIANCE.NS, AAPL, BTC-USD"
                      className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 font-mono text-[var(--ink-primary)]"
                    />
                  </label>

                  {meta.needsThreshold ? (
                    <label className="block space-y-1">
                      <span className="font-semibold text-[var(--ink-secondary)]">Threshold Value</span>
                      <input
                        type="number"
                        step="any"
                        required
                        value={threshold}
                        onChange={(e) => setThreshold(e.target.value)}
                        className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 font-mono text-[var(--ink-primary)]"
                      />
                    </label>
                  ) : null}

                  {meta.needsKeyword ? (
                    <label className="block space-y-1">
                      <span className="font-semibold text-[var(--ink-secondary)]">Keyword</span>
                      <input
                        required
                        value={keyword}
                        onChange={(e) => setKeyword(e.target.value)}
                        placeholder="e.g. RBI, buyback, ETF"
                        className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[var(--ink-primary)]"
                      />
                    </label>
                  ) : null}

                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-1">
                      <span className="font-semibold text-[var(--ink-secondary)]">Cooldown (m)</span>
                      <input
                        type="number"
                        min={1}
                        value={cooldownMinutes}
                        onChange={(e) => setCooldownMinutes(e.target.value)}
                        className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 font-mono text-[var(--ink-primary)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold text-[var(--ink-secondary)]">Quiet from</span>
                      <input
                        type="time"
                        value={quietStart}
                        onChange={(e) => setQuietStart(e.target.value)}
                        className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 font-mono text-[var(--ink-primary)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold text-[var(--ink-secondary)]">Quiet to</span>
                      <input
                        type="time"
                        value={quietEnd}
                        onChange={(e) => setQuietEnd(e.target.value)}
                        className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 font-mono text-[var(--ink-primary)]"
                      />
                    </label>
                  </div>

                  <button
                    type="submit"
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-solid-bg)] font-bold text-[var(--accent-solid-ink)]"
                  >
                    <Plus className="h-4 w-4" />
                    Save Alert Rule
                  </button>
                </form>
              ) : null}

              {tab === 'rules' ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
                    <span className="text-[var(--ink-secondary)]">Browser notifications (optional)</span>
                    <button
                      type="button"
                      onClick={() => void handleBrowserToggle()}
                      className={`rounded-md px-2.5 py-1 font-mono text-[10px] font-bold ${
                        browserNotifications
                          ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                          : 'border border-[var(--border-strong)] text-[var(--ink-primary)]'
                      }`}
                    >
                      {browserNotifications ? 'ON' : 'Enable'}
                    </button>
                  </div>
                  {notifMessage ? (
                    <p className="text-[11px] text-[var(--neg-ink)]">{notifMessage}</p>
                  ) : null}
                  {rules.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[var(--ink-muted)]">
                      No alert rules configured yet. Create one to monitor prices, volume, news, or holdings while AXIOM is open.
                    </p>
                  ) : (
                    rules.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-start justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--ink-primary)]">{r.label}</div>
                          <div className="mt-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
                            Cooldown {r.cooldownMinutes}m{r.quietStart && r.quietEnd ? ` · Quiet ${r.quietStart}–${r.quietEnd}` : ''}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleRule(r.id)}
                            className={`rounded-md px-2 py-1 font-mono text-[10px] font-bold ${
                              r.enabled
                                ? 'bg-[var(--accent-solid-bg)] text-[var(--accent-solid-ink)]'
                                : 'border border-[var(--border-strong)] text-[var(--ink-muted)]'
                            }`}
                          >
                            {r.enabled ? 'ON' : 'OFF'}
                          </button>
                          <button
                            type="button"
                            aria-label="Delete alert"
                            onClick={() => onDeleteRule(r.id)}
                            className="rounded-md p-1 text-[var(--ink-muted)] hover:text-[var(--neg-ink)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : null}

              {tab === 'history' ? (
                <div className="space-y-2">
                  {history.length > 0 ? (
                    <button
                      type="button"
                      onClick={onMarkAllRead}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Mark all read
                    </button>
                  ) : null}
                  {history.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[var(--ink-muted)]">
                      No triggered alerts yet.
                    </p>
                  ) : (
                    history.map((e) => (
                      <div
                        key={e.id}
                        className={`rounded-xl border p-3 text-xs ${
                          e.read
                            ? 'border-[var(--border-hairline)] bg-[var(--bg-surface)] opacity-80'
                            : 'border-[var(--border-strong)] bg-[var(--bg-panel)]'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono text-[10px] text-[var(--ink-muted)]">
                          <span>{e.ruleLabel}</span>
                          <span>{formatMarketTimestamp(e.timestamp)}</span>
                        </div>
                        <div className="mt-1 font-medium text-[var(--ink-primary)]">{e.message}</div>
                        {e.observedValue ? (
                          <div className="mt-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
                            Observed: {e.observedValue}
                          </div>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}
