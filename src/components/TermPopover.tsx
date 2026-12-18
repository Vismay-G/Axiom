import {
  autoUpdate,
  flip,
  FloatingPortal,
  offset,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useHover,
  useInteractions,
  useRole,
} from '@floating-ui/react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { useLearnContext } from '../context/LearnContext';
import { GLOSSARY } from '../data/glossary';
import type { GlossaryTermKey } from '../types/valuation';

interface TermLabelProps {
  term: GlossaryTermKey;
  children?: ReactNode;
  className?: string;
  /** When true (e.g. inside buttons/tabs), clicks always pass straight to the parent control and popovers open only after a 400ms hover. */
  hoverOnly?: boolean;
}

export function TermLabel({
  term,
  children,
  className = '',
  hoverOnly = false,
}: TermLabelProps) {
  const [open, setOpen] = useState(false);
  const ctx = useLearnContext();
  const entry = GLOSSARY[term];

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'top',
    whileElementsMounted: autoUpdate,
    middleware: [offset(8), flip({ padding: 12 }), shift({ padding: 12 })],
  });

  const hover = useHover(context, {
    delay: { open: hoverOnly ? 400 : 140, close: 90 },
  });
  const click = useClick(context, { enabled: !hoverOnly });
  const dismiss = useDismiss(context, { escapeKey: true });
  const role = useRole(context, { role: 'tooltip' });

  const { getReferenceProps, getFloatingProps } = useInteractions([
    hover,
    click,
    dismiss,
    role,
  ]);

  const learnMode = ctx?.learnMode ?? false;
  const liveContext = ctx ? entry.getLiveContext(ctx) : '';

  const impactStyle =
    entry.impact === 'raises'
      ? {
          color: 'var(--pos-ink)',
          backgroundColor: 'var(--pos-bg)',
          borderColor: 'var(--pos-border)',
        }
      : entry.impact === 'lowers'
        ? {
            color: 'var(--neg-ink)',
            backgroundColor: 'var(--neg-bg)',
            borderColor: 'var(--neg-border)',
          }
        : {
            color: 'var(--ink-secondary)',
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
          };

  return (
    <>
      <span
        ref={refs.setReference}
        {...getReferenceProps({
          onClick: (e) => {
            if (hoverOnly) {
              // Dismiss popover immediately and let parent button/tab switch cleanly
              setOpen(false);
              return;
            }
            e.stopPropagation();
          },
        })}
        className={`inline-flex items-center text-inherit no-underline decoration-transparent ${
          hoverOnly
            ? 'cursor-pointer'
            : learnMode
              ? 'cursor-help rounded px-1 -mx-1 transition-colors hover:bg-black/5 [[data-theme=dark]_&]:hover:bg-white/10'
              : 'cursor-help transition-opacity'
        } ${className}`}
      >
        {children ?? term}
      </span>

      <FloatingPortal>
        <AnimatePresence>
          {open ? (
            <div
              ref={refs.setFloating}
              style={floatingStyles}
              {...getFloatingProps()}
              className={`z-[90] w-80 max-w-[calc(100vw-24px)] ${
                hoverOnly ? 'pointer-events-none' : ''
              }`}
            >
              <motion.div
                initial={{ opacity: 0, y: 4, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 3, scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-4 text-left shadow-2xl"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[14px] font-bold text-[var(--ink-primary)]">
                    {entry.title}
                  </span>
                </div>

                <p className="mt-1.5 text-[14px] leading-[1.45] text-[var(--ink-secondary)]">
                  {entry.definition}
                </p>

                {liveContext ? (
                  <div className="mt-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs text-[var(--ink-primary)]">
                    {liveContext}
                  </div>
                ) : null}

                <div className="mt-3 flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold"
                    style={impactStyle}
                  >
                    {entry.impactText}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                    ESC to close
                  </span>
                </div>
              </motion.div>
            </div>
          ) : null}
        </AnimatePresence>
      </FloatingPortal>
    </>
  );
}

export function LearnSubtitle({ text }: { text: string }) {
  const ctx = useLearnContext();
  if (!ctx?.learnMode) return null;

  return (
    <p className="mt-1 text-xs leading-snug text-[var(--ink-muted)]">
      {text}
    </p>
  );
}

interface ConceptLabelProps {
  title: string;
  definition: string;
  badgeText?: string;
  badgeTone?: 'positive' | 'negative' | 'neutral';
  liveContext?: string;
  children: ReactNode;
  className?: string;
  hoverOnly?: boolean;
}

/**
 * Reusable Learner Mode popover trigger for non-equity workspaces (Mutual Funds, Crypto)
 * with strictly zero text underlines and tap-to-open mobile support.
 */
export function ConceptLabel({
  title,
  definition,
  badgeText,
  badgeTone = 'neutral',
  liveContext,
  children,
  className = '',
  hoverOnly = false,
}: ConceptLabelProps) {
  const [open, setOpen] = useState(false);
  const ctx = useLearnContext();

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'top',
    whileElementsMounted: autoUpdate,
    middleware: [offset(8), flip({ padding: 12 }), shift({ padding: 12 })],
  });

  const hover = useHover(context, {
    delay: { open: hoverOnly ? 400 : 140, close: 90 },
  });
  const click = useClick(context, { enabled: !hoverOnly });
  const dismiss = useDismiss(context, { escapeKey: true });
  const role = useRole(context, { role: 'tooltip' });

  const { getReferenceProps, getFloatingProps } = useInteractions([
    hover,
    click,
    dismiss,
    role,
  ]);

  const learnMode = ctx?.learnMode ?? false;

  const badgeStyle =
    badgeTone === 'positive'
      ? {
          color: 'var(--pos-ink)',
          backgroundColor: 'var(--pos-bg)',
          borderColor: 'var(--pos-border)',
        }
      : badgeTone === 'negative'
        ? {
            color: 'var(--neg-ink)',
            backgroundColor: 'var(--neg-bg)',
            borderColor: 'var(--neg-border)',
          }
        : {
            color: 'var(--ink-secondary)',
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
          };

  return (
    <>
      <span
        ref={refs.setReference}
        {...getReferenceProps({
          onClick: (e) => {
            if (hoverOnly) {
              setOpen(false);
              return;
            }
            e.stopPropagation();
          },
        })}
        className={`inline-flex items-center text-inherit no-underline decoration-transparent ${
          hoverOnly
            ? 'cursor-pointer'
            : learnMode
              ? 'cursor-help rounded px-1 -mx-1 transition-colors hover:bg-black/5 [[data-theme=dark]_&]:hover:bg-white/10'
              : 'cursor-help transition-opacity'
        } ${className}`}
      >
        {children}
      </span>

      <FloatingPortal>
        <AnimatePresence>
          {open ? (
            <div
              ref={refs.setFloating}
              style={floatingStyles}
              {...getFloatingProps()}
              className={`z-[90] w-80 max-w-[calc(100vw-24px)] ${
                hoverOnly ? 'pointer-events-none' : ''
              }`}
            >
              <motion.div
                initial={{ opacity: 0, y: 4, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 3, scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-4 text-left shadow-2xl"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[14px] font-bold text-[var(--ink-primary)]">
                    {title}
                  </span>
                </div>

                <p className="mt-1.5 text-[14px] leading-[1.45] text-[var(--ink-secondary)]">
                  {definition}
                </p>

                {liveContext ? (
                  <div className="mt-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs text-[var(--ink-primary)]">
                    {liveContext}
                  </div>
                ) : null}

                {badgeText ? (
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold"
                      style={badgeStyle}
                    >
                      {badgeText}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                      ESC to close
                    </span>
                  </div>
                ) : null}
              </motion.div>
            </div>
          ) : null}
        </AnimatePresence>
      </FloatingPortal>
    </>
  );
}
