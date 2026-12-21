import { ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { DataClassification } from '../types/snapshot';

export function DataKindBadge({ kind }: { kind: DataClassification }) {
  const styles: Record<DataClassification, { label: string; style: Record<string, string> }> = {
    REPORTED: {
      label: 'Reported',
      style: {
        color: 'var(--ink-secondary)',
        backgroundColor: 'var(--bg-surface-2)',
        borderColor: 'var(--border-hairline)',
      },
    },
    CALCULATED: {
      label: 'Calculated',
      style: {
        color: 'var(--ink-secondary)',
        backgroundColor: 'var(--bg-surface-2)',
        borderColor: 'var(--border-hairline)',
      },
    },
    ESTIMATED: {
      label: 'Estimated',
      style: {
        color: 'var(--ink-primary)',
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-strong)',
      },
    },
    INTERPRETED: {
      label: 'Interpreted',
      style: {
        color: 'var(--ink-secondary)',
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      },
    },
    UNAVAILABLE: {
      label: 'Unavailable',
      style: {
        color: 'var(--ink-muted)',
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      },
    },
  };

  const item = styles[kind];
  return (
    <span
      className="inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide"
      style={item.style}
    >
      {item.label}
    </span>
  );
}

interface SnapshotExplanationProps {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
}

export function SnapshotExplanation({
  title,
  children,
  defaultOpen = false,
}: SnapshotExplanationProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)]"
      >
        <span>{title}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>
      {open ? (
        <div className="border-t border-[var(--border-hairline)] px-3.5 py-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
          {children}
        </div>
      ) : null}
    </div>
  );
}
