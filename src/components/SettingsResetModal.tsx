import { RotateCcw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface SettingsResetModalProps {
  open: boolean;
  onClose: () => void;
  onResetAll: () => void;
  customTickerCount: number;
  overrideCount: number;
}

export function SettingsResetModal({
  open,
  onClose,
  onResetAll,
  customTickerCount,
  overrideCount,
}: SettingsResetModalProps) {
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-5 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <span className="micro-label">Terminal Preferences</span>
                <h2 className="mt-0.5 text-base font-bold text-[var(--ink-primary)]">
                  Model Persistence & Reset
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="axiom-subcard space-y-2 rounded-2xl p-3.5 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--ink-muted)]">Storage Mode</span>
                <span className="text-[var(--ink-primary)]">localStorage (Zero-Friction)</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--ink-muted)]">Custom Tracked Tickers</span>
                <span className="text-[var(--ink-primary)]">{customTickerCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--ink-muted)]">Active Cell Overrides</span>
                <span className="text-[var(--ink-primary)]">{overrideCount}</span>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Resetting clears all saved assumptions, bottom-up WACC customizations, schedule cell overrides, and custom searched tickers from local storage.
            </p>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-hover)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetAll();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-solid-bg)] px-4 py-2 text-xs font-bold text-[var(--accent-solid-ink)] transition-transform hover:scale-[1.02]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Terminal</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
