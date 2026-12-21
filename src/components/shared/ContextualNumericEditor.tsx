import {
  arrow,
  autoUpdate,
  flip,
  FloatingArrow,
  FloatingPortal,
  offset,
  shift,
  useFloating,
} from '@floating-ui/react';
import { RotateCcw, X } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { MobileBottomSheet } from '../terminal/MobileBottomSheet';

export interface ContextualNumericEditorProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  title: string;
  subtitle?: string;
  unitLabel: string;
  initialValue: number;
  decimals?: number;
  min?: number;
  max?: number;
  formulaText?: string;
  baselineLabel?: string;
  baselineFormatted?: string;
  hasOverride?: boolean;
  validate?: (value: number) => string | null;
  onApply: (value: number) => void;
  onRestore?: () => void;
  onCancel: () => void;
  onStepCell?: (direction: 'next' | 'prev') => void;
}

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return isMobile;
}

function formatDraftNumber(val: number, decimals: number): string {
  if (!Number.isFinite(val)) return '';
  if (decimals === 0) return Math.round(val).toString();
  return Number(val.toFixed(decimals)).toString();
}

export function ContextualNumericEditor({
  open,
  anchorEl,
  title,
  subtitle,
  unitLabel,
  initialValue,
  decimals = 1,
  min,
  max,
  formulaText,
  baselineLabel = 'Model value',
  baselineFormatted,
  hasOverride = false,
  validate,
  onApply,
  onRestore,
  onCancel,
  onStepCell,
}: ContextualNumericEditorProps) {
  const isMobile = useIsMobileViewport();
  const arrowRef = useRef<SVGSVGElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState(() => formatDraftNumber(initialValue, decimals));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(formatDraftNumber(initialValue, decimals));
    setErrorMsg(null);
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 20);
    return () => window.clearTimeout(id);
  }, [open, initialValue, decimals, anchorEl, title]);

  const { refs, floatingStyles, context } = useFloating({
    open: open && !isMobile,
    elements: { reference: anchorEl },
    placement: 'bottom',
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(10),
      flip({ fallbackPlacements: ['top', 'right', 'left'] }),
      shift({ padding: 12 }),
      arrow({ element: arrowRef }),
    ],
  });

  // Escape & outside-click dismissal on desktop popover
  useEffect(() => {
    if (!open || isMobile) return;
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      const floatingEl = refs.floating.current;
      if (
        floatingEl &&
        !floatingEl.contains(target) &&
        (!anchorEl || !anchorEl.contains(target))
      ) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open, isMobile, anchorEl, refs.floating, onCancel]);

  const tryCommit = (): boolean => {
    const cleaned = draft.replace(/,/g, '').replace(/%/g, '').trim();
    const parsed = Number(cleaned);
    if (!cleaned || !Number.isFinite(parsed)) {
      setErrorMsg('Enter a valid numeric value.');
      return false;
    }
    if (min !== undefined && parsed < min) {
      setErrorMsg(`Value must be at least ${min}${unitLabel ? ` ${unitLabel}` : ''}.`);
      return false;
    }
    if (max !== undefined && parsed > max) {
      setErrorMsg(`Value cannot exceed ${max}${unitLabel ? ` ${unitLabel}` : ''}.`);
      return false;
    }
    if (validate) {
      const customErr = validate(parsed);
      if (customErr) {
        setErrorMsg(customErr);
        return false;
      }
    }
    setErrorMsg(null);
    onApply(parsed);
    return true;
  };

  const handleInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      tryCommit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    } else if (e.key === 'Tab' && onStepCell) {
      e.preventDefault();
      if (tryCommit()) {
        onStepCell(e.shiftKey ? 'prev' : 'next');
      }
    }
  };

  const editorBody = (
    <div className="space-y-3.5">
      {/* Header (desktop only; mobile uses MobileBottomSheet title) */}
      {!isMobile ? (
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-[13.5px] font-semibold text-[var(--ink-primary)]">
              {title}
            </h3>
            {subtitle ? (
              <p className="truncate text-[11px] text-[var(--ink-muted)]">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close editor"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Prominent Numeric Input + Unit */}
      <div className="flex items-baseline justify-between gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 focus-within:border-[var(--ink-primary)]">
        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          aria-label={title}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (errorMsg) setErrorMsg(null);
          }}
          onKeyDown={handleInputKeyDown}
          className="min-w-0 flex-1 bg-transparent font-mono text-[23px] font-semibold leading-tight text-[var(--ink-primary)] outline-none tabular-nums"
        />
        <span className="shrink-0 font-mono text-xs font-medium text-[var(--ink-muted)]">
          {unitLabel}
        </span>
      </div>

      {/* Validation Error */}
      {errorMsg ? (
        <p className="text-xs font-medium" style={{ color: 'var(--neg-ink)' }}>
          {errorMsg}
        </p>
      ) : null}

      {/* Formula / Baseline Context */}
      {(formulaText || baselineFormatted) ? (
        <div className="space-y-1 text-xs">
          {formulaText ? (
            <p className="text-[var(--ink-muted)]">{formulaText}</p>
          ) : null}
          {baselineFormatted ? (
            <div className="flex items-center justify-between gap-2 text-[var(--ink-secondary)]">
              <span>{baselineLabel}</span>
              <span className="font-mono font-medium tabular-nums">
                {baselineFormatted}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Restore Model Value (only if overridden) */}
      {hasOverride && onRestore ? (
        <button
          type="button"
          onClick={() => {
            onRestore();
          }}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Restore {baselineLabel.toLowerCase()}</span>
        </button>
      ) : null}

      {/* Actions Footer */}
      <div className="flex items-center justify-between border-t border-[var(--border-divider)] pt-3">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-[34px] items-center rounded-lg px-2.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => tryCommit()}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[var(--accent-solid-bg)] px-3.5 text-xs font-semibold text-[var(--accent-solid-ink)] transition-opacity hover:opacity-90"
        >
          <span>Apply</span>
          <span className="font-mono text-[11px] opacity-75">↵</span>
        </button>
      </div>
    </div>
  );

  if (!open) return null;

  if (isMobile) {
    return (
      <MobileBottomSheet
        open={open}
        onClose={onCancel}
        title={title}
        subtitle={subtitle}
      >
        {editorBody}
      </MobileBottomSheet>
    );
  }

  return (
    <FloatingPortal>
      <div
        ref={refs.setFloating}
        role="dialog"
        aria-label={title}
        style={floatingStyles}
        className="z-[70] w-[308px] max-w-[calc(100vw-24px)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-4 shadow-xl sm:p-5"
      >
        <FloatingArrow
          ref={arrowRef}
          context={context}
          width={12}
          height={6}
          fill="var(--bg-panel)"
          stroke="var(--border-strong)"
          strokeWidth={1}
        />
        {editorBody}
      </div>
    </FloatingPortal>
  );
}

interface ReadOnlyFormulaPopoverProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  title: string;
  formulaText: string;
  valueFormatted: string;
  onClose: () => void;
}

export function ReadOnlyFormulaPopover({
  open,
  anchorEl,
  title,
  formulaText,
  valueFormatted,
  onClose,
}: ReadOnlyFormulaPopoverProps) {
  const isMobile = useIsMobileViewport();
  const arrowRef = useRef<SVGSVGElement | null>(null);

  const { refs, floatingStyles, context } = useFloating({
    open: open && !isMobile,
    elements: { reference: anchorEl },
    placement: 'bottom',
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(8),
      flip({ fallbackPlacements: ['top', 'right', 'left'] }),
      shift({ padding: 12 }),
      arrow({ element: arrowRef }),
    ],
  });

  useEffect(() => {
    if (!open || isMobile) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      const floatingEl = refs.floating.current;
      if (
        floatingEl &&
        !floatingEl.contains(target) &&
        (!anchorEl || !anchorEl.contains(target))
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, isMobile, anchorEl, refs.floating, onClose]);

  if (!open) return null;

  const content = (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] font-semibold text-[var(--ink-primary)]">
          {title}
        </span>
        {!isMobile ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close formula popover"
            className="flex h-5 w-5 items-center justify-center rounded text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <div className="font-mono text-base font-semibold text-[var(--ink-primary)] tabular-nums">
        {valueFormatted}
      </div>
      <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
        Calculated line item (read-only): {formulaText}
      </p>
    </div>
  );

  if (isMobile) {
    return (
      <MobileBottomSheet open={open} onClose={onClose} title={title} subtitle="Calculated Line Item">
        {content}
      </MobileBottomSheet>
    );
  }

  return (
    <FloatingPortal>
      <div
        ref={refs.setFloating}
        role="dialog"
        aria-label={title}
        style={floatingStyles}
        className="z-[70] w-[280px] max-w-[calc(100vw-24px)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-4 shadow-xl"
      >
        <FloatingArrow
          ref={arrowRef}
          context={context}
          width={12}
          height={6}
          fill="var(--bg-panel)"
          stroke="var(--border-strong)"
          strokeWidth={1}
        />
        {content}
      </div>
    </FloatingPortal>
  );
}
