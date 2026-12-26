import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Newspaper,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo } from 'react';
import { previewCorporateActionImpact } from '../../calendar/corporateActionsEngine';
import { calculateDividendEntitlement } from '../../calendar/dividendEngine';
import { EVENT_CATEGORY_META, formatEventTimeInZone, matchEconomicGlossary } from '../../calendar/eventEngine';
import { formatMoney } from '../../calendar/storage';
import type { FinancialEvent } from '../../calendar/types';
import type { Book } from '../../portfolio/model';
import { CategoryIcon, ConfidenceBadge, formatShortDate, StatusPill } from './calendarUi';

interface CalendarEventDrawerProps {
  event: FinancialEvent | null;
  activeBook: Book | null;
  timezone: string;
  onClose: () => void;
  onOpenTerminal: (symbol: string) => void;
  onOpenNews: (symbol: string) => void;
  onOpenVirtual: (symbol: string) => void;
  onExportIcs: (event: FinancialEvent) => void;
  onSetReminder: (event: FinancialEvent) => void;
  onEditManual?: (manualId: string) => void;
  onDuplicateManual?: (manualId: string) => void;
  onDeleteManual?: (manualId: string) => void;
  onToggleCompleteManual?: (manualId: string, date: string) => void;
  onApplyCorporateAction?: (event: FinancialEvent) => void;
}

export function CalendarEventDrawer({
  event,
  activeBook,
  timezone,
  onClose,
  onOpenTerminal,
  onOpenNews,
  onOpenVirtual,
  onExportIcs,
  onSetReminder,
  onEditManual,
  onDuplicateManual,
  onDeleteManual,
  onToggleCompleteManual,
  onApplyCorporateAction,
}: CalendarEventDrawerProps) {
  const entitlement = useMemo(() => {
    if (!event || event.category !== 'dividend') return null;
    return calculateDividendEntitlement({ event, book: activeBook });
  }, [event, activeBook]);

  const corpPreview = useMemo(() => {
    if (!event) return null;
    const actionCats = ['stock_split', 'reverse_split', 'bonus_issue', 'rights_issue', 'buyback'];
    if (!actionCats.includes(event.category)) return null;
    return previewCorporateActionImpact({ event, book: activeBook });
  }, [event, activeBook]);

  const econMeta = useMemo(() => {
    if (!event || event.category !== 'economic') return null;
    return matchEconomicGlossary(event.title);
  }, [event]);

  const manualId = event?.isManual ? String(event.metadata?.manualId || '') : '';
  const isPersonalManual = Boolean(event?.isManual && manualId);

  return (
    <AnimatePresence>
      {event ? (
        <>
          <motion.div
            key="cal-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px]"
          />
          <motion.aside
            key="cal-drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label={event.title}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 400, damping: 36 }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[var(--border-divider)] bg-[var(--bg-panel)] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-divider)] px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
                    <CategoryIcon category={event.category} className="h-3 w-3" />
                    {EVENT_CATEGORY_META[event.category]?.label || event.category}
                  </span>
                  <StatusPill status={event.status} />
                  <ConfidenceBadge confidence={event.confidence} />
                </div>
                <h2 className="mt-2 text-base font-bold leading-snug text-[var(--ink-primary)]">
                  {event.title}
                </h2>
                {event.symbol ? (
                  <p className="mt-0.5 font-mono text-xs text-[var(--ink-muted)]">
                    {event.symbol}
                    {event.exchange ? ` · ${event.exchange}` : ''}
                    {event.isin ? ` · ${event.isin}` : ''}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close event drawer"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
              <p className="leading-relaxed text-[var(--ink-secondary)]">{event.description}</p>

              {/* Key Lifecycle Dates */}
              <div className="axiom-subcard rounded-xl p-3">
                <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Lifecycle Dates
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="text-[10px] text-[var(--ink-muted)]">Event Date</div>
                    <div className="font-mono font-semibold text-[var(--ink-primary)]">{formatShortDate(event.eventDate)}</div>
                  </div>
                  {event.announcementDate ? (
                    <div>
                      <div className="text-[10px] text-[var(--ink-muted)]">Announced</div>
                      <div className="font-mono font-semibold text-[var(--ink-primary)]">{formatShortDate(event.announcementDate)}</div>
                    </div>
                  ) : null}
                  {event.exDate ? (
                    <div>
                      <div className="text-[10px] text-[var(--ink-muted)]">Ex-Date</div>
                      <div className="font-mono font-semibold text-[var(--ink-primary)]">{formatShortDate(event.exDate)}</div>
                    </div>
                  ) : null}
                  {event.recordDate ? (
                    <div>
                      <div className="text-[10px] text-[var(--ink-muted)]">Record Date</div>
                      <div className="font-mono font-semibold text-[var(--ink-primary)]">{formatShortDate(event.recordDate)}</div>
                    </div>
                  ) : null}
                  {event.category === 'dividend' ? (
                    <div>
                      <div className="text-[10px] text-[var(--ink-muted)]">Payment Date</div>
                      <div className="font-mono font-semibold text-[var(--ink-primary)]">
                        {event.paymentDate ? formatShortDate(event.paymentDate) : 'Unavailable'}
                      </div>
                    </div>
                  ) : null}
                  {event.effectiveDate && event.effectiveDate !== event.eventDate ? (
                    <div>
                      <div className="text-[10px] text-[var(--ink-muted)]">Effective Date</div>
                      <div className="font-mono font-semibold text-[var(--ink-primary)]">{formatShortDate(event.effectiveDate)}</div>
                    </div>
                  ) : null}
                </div>
                {event.eventTimestamp ? (
                  <div className="mt-2.5 border-t border-[var(--border-hairline)] pt-2 text-[11px] text-[var(--ink-muted)]">
                    <div>Local ({timezone}): <span className="font-mono text-[var(--ink-primary)]">{formatEventTimeInZone(event.eventTimestamp, timezone)}</span></div>
                    <div>Origin ({event.timezone}): <span className="font-mono text-[var(--ink-secondary)]">{formatEventTimeInZone(event.eventTimestamp, event.timezone)}</span></div>
                  </div>
                ) : null}
              </div>

              {/* Amount / Ratio */}
              {(event.amountPerUnit !== undefined || event.totalAmount !== undefined || event.ratio) ? (
                <div className="axiom-subcard flex items-center justify-between gap-3 rounded-xl p-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                      {event.ratio ? 'Action Ratio' : event.amountPerUnit !== undefined ? 'Amount / Unit' : 'Scheduled Amount'}
                    </div>
                    <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[var(--ink-primary)]">
                      {event.ratio
                        ? event.ratio
                        : formatMoney(event.amountPerUnit ?? event.totalAmount, event.currency)}
                    </div>
                  </div>
                  <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-1 font-mono text-[10px] font-semibold text-[var(--ink-secondary)]">
                    {event.currency}
                  </span>
                </div>
              ) : null}

              {/* Dividend Entitlement Audit */}
              {entitlement ? (
                <div className="axiom-subcard space-y-2 rounded-xl p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      Dividend Entitlement Audit
                    </span>
                    <StatusPill status={entitlement.status === 'overdue' ? 'pending' : entitlement.status === 'unknown' ? 'estimated' : entitlement.status} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="text-[10px] text-[var(--ink-muted)]">Eligible Qty</div>
                      <div className="font-mono font-semibold tabular-nums text-[var(--ink-primary)]">{entitlement.eligibleQty}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--ink-muted)]">Current Qty</div>
                      <div className="font-mono font-semibold tabular-nums text-[var(--ink-primary)]">{entitlement.currentQty}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--ink-muted)]">Expected Gross</div>
                      <div className="font-mono font-bold tabular-nums text-[var(--pos-ink)]">
                        {formatMoney(entitlement.expectedGrossDividend, entitlement.currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--ink-muted)]">Actual Received</div>
                      <div className="font-mono font-bold tabular-nums text-[var(--ink-primary)]">
                        {formatMoney(entitlement.actualReceived, entitlement.currency)}
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">{entitlement.auditNote}</p>
                  <p className="text-[10px] text-[var(--ink-muted)]">{entitlement.settlementRule}</p>
                  {entitlement.accountBreakdown.length > 0 ? (
                    <div className="border-t border-[var(--border-hairline)] pt-2">
                      {entitlement.accountBreakdown.map((row) => (
                        <div key={row.account} className="flex items-center justify-between py-0.5 font-mono text-[11px]">
                          <span className="text-[var(--ink-secondary)]">{row.account} ({row.eligibleQty} sh)</span>
                          <span className="tabular-nums text-[var(--ink-primary)]">{formatMoney(row.expectedGross, entitlement.currency)}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Corporate Action Impact Preview */}
              {corpPreview ? (
                <div className="axiom-subcard space-y-2 rounded-xl p-3">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#b45309] dark:text-[#fbbf24]">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Impact Preview ({corpPreview.ratioLabel})
                  </div>
                  {corpPreview.beforeQty > 0 ? (
                    <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                      <div>
                        <div className="text-[10px] text-[var(--ink-muted)]">Before</div>
                        <div>{corpPreview.beforeQty} sh @ {formatMoney(corpPreview.beforeAvgCost, event.currency)}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--ink-muted)]">After</div>
                        <div className="font-semibold text-[var(--ink-primary)]">{corpPreview.afterQty} sh @ {formatMoney(corpPreview.afterAvgCost, event.currency)}</div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[var(--ink-muted)]">No eligible shares held in the selected ledger prior to {formatShortDate(event.eventDate)}.</p>
                  )}
                  <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">{corpPreview.warning}</p>
                  {corpPreview.proposedTx && !corpPreview.alreadyRecordedInLedger && onApplyCorporateAction ? (
                    <button
                      type="button"
                      onClick={() => onApplyCorporateAction(event)}
                      className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-solid-bg)] px-3 py-2 text-xs font-semibold text-[var(--accent-solid-ink)] hover:opacity-90"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Review & Confirm in Portfolio Ledger
                    </button>
                  ) : null}
                </div>
              ) : null}

              {/* Economic Indicator Education */}
              {econMeta ? (
                <div className="axiom-subcard rounded-xl p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    What {econMeta.label} Measures
                  </div>
                  <p className="mt-1 leading-relaxed text-[var(--ink-secondary)]">{econMeta.explanation}</p>
                </div>
              ) : null}

              {/* Revision History */}
              {event.revisions.length > 0 ? (
                <div className="axiom-subcard space-y-1.5 rounded-xl p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    Revision History ({event.revisions.length})
                  </div>
                  {event.revisions.map((r, i) => (
                    <div key={`${r.revisedAt}-${i}`} className="border-t border-[var(--border-hairline)] pt-1.5 first:border-t-0 first:pt-0">
                      <div className="font-mono text-[11px] text-[var(--ink-primary)]">
                        {r.field}: <span className="line-through text-[var(--ink-muted)]">{String(r.previousValue)}</span> → <span className="font-semibold">{String(r.newValue)}</span>
                      </div>
                      <div className="text-[10px] text-[var(--ink-muted)]">{r.source} · {r.revisedAt.slice(0, 10)}</div>
                    </div>
                  ))}
                </div>
              ) : null}

              {/* Source & Metadata */}
              <div className="space-y-1 border-t border-[var(--border-hairline)] pt-3 text-[11px] text-[var(--ink-muted)]">
                <div className="flex items-center justify-between gap-2">
                  <span>Source</span>
                  <span className="text-right font-medium text-[var(--ink-secondary)]">{event.source}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>Retrieved</span>
                  <span className="font-mono tabular-nums">{event.retrievedAt.slice(0, 16).replace('T', ' ')} UTC</span>
                </div>
                {event.sourceUrl ? (
                  <a
                    href={event.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 font-medium text-[var(--ink-primary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:opacity-80"
                  >
                    Open Original Source
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-divider)] bg-[var(--bg-header)] px-5 py-3">
              {event.symbol && !event.symbol.startsWith('AMFI:') ? (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenTerminal(event.symbol!)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent-solid-bg)] px-3 text-xs font-semibold text-[var(--accent-solid-ink)] hover:opacity-90"
                  >
                    Terminal
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenNews(event.symbol!)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <Newspaper className="h-3.5 w-3.5" />
                    News
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenVirtual(event.symbol!)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    Invest Virtually
                  </button>
                </>
              ) : null}

              <button
                type="button"
                onClick={() => onSetReminder(event)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Bell className="h-3.5 w-3.5" />
                Remind
              </button>
              <button
                type="button"
                onClick={() => onExportIcs(event)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Download className="h-3.5 w-3.5" />
                .ics
              </button>

              {isPersonalManual ? (
                <div className="mt-1 flex w-full items-center gap-1.5 border-t border-[var(--border-hairline)] pt-2">
                  <button
                    type="button"
                    onClick={() => onToggleCompleteManual?.(manualId, event.eventDate)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2 text-[11px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {event.status === 'completed' ? 'Reopen' : 'Mark done'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditManual?.(manualId)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2 text-[11px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <Edit3 className="h-3 w-3" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateManual?.(manualId)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2 text-[11px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <Copy className="h-3 w-3" />
                    Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteManual?.(manualId)}
                    className="ml-auto inline-flex h-7 items-center gap-1 rounded-md border border-[var(--neg-border)] bg-[var(--neg-bg)] px-2 text-[11px] font-medium text-[var(--neg-ink)] hover:opacity-90"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </button>
                </div>
              ) : null}
            </div>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}
