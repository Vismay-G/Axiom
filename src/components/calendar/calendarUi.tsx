import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  Coins,
  Globe2,
  Landmark,
  Repeat,
  Split,
  TrendingUp,
} from 'lucide-react';
import { EVENT_CATEGORY_META, STATUS_LABELS } from '../../calendar/eventEngine';
import type { EventCategory, EventStatus } from '../../calendar/types';

export function categoryDotColor(category: EventCategory): string {
  const group = EVENT_CATEGORY_META[category]?.group || 'personal';
  switch (group) {
    case 'income':
      return 'var(--pos-color)';
    case 'earnings':
      return 'var(--ink-primary)';
    case 'corporate':
      return '#d97706';
    case 'economic':
      return 'var(--ink-secondary)';
    case 'recurring':
      return 'var(--pos-color)';
    case 'crypto':
      return '#d97706';
    default:
      return 'var(--ink-muted)';
  }
}

export function CategoryIcon({ category, className = 'h-3.5 w-3.5' }: { category: EventCategory; className?: string }) {
  if (category === 'dividend' || category === 'mf_idcw') return <Coins className={className} />;
  if (category === 'interest_payment' || category === 'bond_coupon' || category === 'bond_maturity' || category === 'principal_repayment') {
    return <Landmark className={className} />;
  }
  if (category === 'earnings') return <BarChart3 className={className} />;
  if (category === 'stock_split' || category === 'reverse_split' || category === 'bonus_issue') return <Split className={className} />;
  if (category === 'economic') return <Globe2 className={className} />;
  if (category === 'sip' || category === 'scheduled_purchase' || category === 'scheduled_deposit' || category === 'swp' || category === 'stp') {
    return <Repeat className={className} />;
  }
  if (category.startsWith('crypto_')) return <Activity className={className} />;
  if (category === 'reminder') return <Bell className={className} />;
  if (category === 'buyback' || category === 'rights_issue' || category === 'merger') return <Building2 className={className} />;
  if (category.startsWith('mf_')) return <TrendingUp className={className} />;
  return <CalendarClock className={className} />;
}

export function StatusPill({ status }: { status: EventStatus }) {
  const tone =
    status === 'received' || status === 'completed' || status === 'confirmed'
      ? 'border-[var(--pos-border)] bg-[var(--pos-bg)] text-[var(--pos-ink)]'
      : status === 'cancelled'
        ? 'border-[var(--neg-border)] bg-[var(--neg-bg)] text-[var(--neg-ink)]'
        : status === 'postponed' || status === 'revised' || status === 'estimated'
          ? 'border-[#d97706]/35 bg-[#d97706]/10 text-[#b45309] dark:text-[#fbbf24]'
          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]';

  return (
    <span className={`inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${tone}`}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

export function ConfidenceBadge({ confidence }: { confidence: 'high' | 'medium' | 'low' | 'manual' }) {
  const label =
    confidence === 'high' ? 'Verified' : confidence === 'medium' ? 'Estimated' : confidence === 'manual' ? 'Manual' : 'Low';
  return (
    <span className="inline-flex shrink-0 items-center rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-muted)]">
      {label}
    </span>
  );
}

export function EmptyStateBox({ title, detail, action }: { title: string; detail: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-10 text-center">
      <p className="text-sm font-semibold text-[var(--ink-primary)]">{title}</p>
      <p className="mt-1 max-w-md text-xs text-[var(--ink-muted)]">{detail}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function MetricTile({
  label,
  value,
  sub,
  tone = 'neutral',
  badge,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'neutral' | 'positive' | 'negative' | 'warning';
  badge?: string;
}) {
  const valColor =
    tone === 'positive'
      ? 'text-[var(--pos-ink)]'
      : tone === 'negative'
        ? 'text-[var(--neg-ink)]'
        : tone === 'warning'
          ? 'text-[#b45309] dark:text-[#fbbf24]'
          : 'text-[var(--ink-primary)]';

  return (
    <div className="axiom-card flex min-w-0 flex-col justify-between rounded-2xl p-3.5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-medium text-[var(--ink-muted)]">{label}</span>
        {badge ? (
          <span className="shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {badge}
          </span>
        ) : null}
      </div>
      <div className={`mt-1.5 truncate font-mono text-lg font-bold tabular-nums sm:text-xl ${valColor}`}>
        {value}
      </div>
      {sub ? <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[var(--ink-muted)]">{sub}</p> : null}
    </div>
  );
}

export function formatShortDate(dateIso: string): string {
  if (!dateIso || dateIso.length < 10) return dateIso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const y = dateIso.slice(0, 4);
  const m = Number(dateIso.slice(5, 7)) - 1;
  const d = Number(dateIso.slice(8, 10));
  return `${d} ${months[m] || ''} ${y}`;
}
