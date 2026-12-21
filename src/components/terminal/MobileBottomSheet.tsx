import { X } from 'lucide-react';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import type { ReactNode } from 'react';
import { useBackClose } from '../../hooks/useBackClose';

interface MobileBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerSummary?: ReactNode;
  children: ReactNode;
}

export function MobileBottomSheet({
  open,
  onClose,
  title,
  subtitle,
  headerSummary,
  children,
}: MobileBottomSheetProps) {
  useBackClose(open, onClose);

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 80 || info.velocity.y > 380) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.div
            key="mbs-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] lg:hidden"
          />
          <motion.div
            key="mbs-panel"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 390, damping: 36 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.35 }}
            onDragEnd={handleDragEnd}
            style={{
              paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))',
            }}
            className="fixed inset-x-0 bottom-0 z-50 flex max-h-[86dvh] flex-col rounded-t-3xl border-t border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl lg:hidden"
          >
            {/* Drag Handle & Header */}
            <div className="shrink-0 border-b border-[var(--border-hairline)] px-4 pb-3 pt-2.5">
              <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-[var(--border-strong)]" />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  {subtitle ? <span className="micro-label">{subtitle}</span> : null}
                  <h2 className="text-base font-bold text-[var(--ink-primary)]">{title}</h2>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={`Close ${title}`}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {headerSummary ? <div className="mt-2.5">{headerSummary}</div> : null}
            </div>

            {/* Scrollable Body */}
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">{children}</div>
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>
  );
}
