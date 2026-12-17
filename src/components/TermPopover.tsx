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
}

/**
 * Interactive finance term label that opens a Floating UI concept card
 * on hover or click (via portal, never clipped by overflow-hidden containers).
 */
export function TermLabel({ term, children, className = '' }: TermLabelProps) {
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

  const hover = useHover(context, { delay: { open: 140, close: 100 } });
  const click = useClick(context);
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
          color: 'var(--pos-color)',
          backgroundColor: 'var(--pos-bg)',
          borderColor: 'var(--pos-border)',
        }
      : entry.impact === 'lowers'
        ? {
            color: 'var(--neg-color)',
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
          onClick: (e) => e.stopPropagation(),
        })}
        className={`inline-flex cursor-help items-center transition-colors ${
          learnMode
            ? 'underline decoration-dotted underline-offset-4 decoration-[var(--ink-muted)] hover:decoration-[var(--ink-primary)]'
            : 'hover:text-[var(--ink-primary)]'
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
              className="z-[90] w-72 max-w-[calc(100vw-24px)]"
            >
              <motion.div
                initial={{ opacity: 0, y: 4, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 3, scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-3.5 text-left shadow-2xl"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--ink-primary)]">
                    {entry.title}
                  </span>
                </div>

                <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--ink-secondary)]">
                  {entry.definition}
                </p>

                {liveContext ? (
                  <div className="mt-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-[10.5px] text-[var(--ink-primary)]">
                    {liveContext}
                  </div>
                ) : null}

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold"
                    style={impactStyle}
                  >
                    {entry.impactText}
                  </span>
                  <span className="font-mono text-[9px] text-[var(--ink-muted)]">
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
    <p className="mt-1 text-[11px] leading-snug text-[var(--ink-muted)]">
      {text}
    </p>
  );
}
