import { useCallback, useEffect, useRef, useState } from 'react';

interface ResizableSplitterProps {
  ariaLabel: string;
  value: number;
  min: number;
  max: number;
  defaultValue: number;
  onChange: (next: number) => void;
  onReset?: () => void;
  orientation?: 'vertical';
  direction?: 'right' | 'left';
}

export function ResizableSplitter({
  ariaLabel,
  value,
  min,
  max,
  defaultValue,
  onChange,
  onReset,
  direction = 'right',
}: ResizableSplitterProps) {
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef(0);
  const startValRef = useRef(value);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - startXRef.current;
      const delta = direction === 'right' ? dx : -dx;
      const clamped = Math.round(Math.min(max, Math.max(min, startValRef.current + delta)));
      onChange(clamped);
    };
    const onUp = () => setDragging(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [direction, dragging, max, min, onChange]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const step = e.shiftKey ? 24 : 8;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        onChange(Math.min(max, value + (direction === 'right' ? step : -step)));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onChange(Math.max(min, value + (direction === 'right' ? -step : step)));
      } else if (e.key === 'Home') {
        e.preventDefault();
        onChange(min);
      } else if (e.key === 'End') {
        e.preventDefault();
        onChange(max);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (onReset) onReset();
        else onChange(defaultValue);
      }
    },
    [defaultValue, direction, max, min, onChange, onReset, value],
  );

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={ariaLabel}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title={`${ariaLabel} (drag to resize, double-click to reset)`}
      onPointerDown={(e) => {
        e.preventDefault();
        startXRef.current = e.clientX;
        startValRef.current = value;
        setDragging(true);
      }}
      onDoubleClick={() => (onReset ? onReset() : onChange(defaultValue))}
      onKeyDown={handleKeyDown}
      className="group relative hidden w-[5px] shrink-0 cursor-col-resize items-center justify-center focus-visible:outline-none lg:flex"
    >
      <span
        className={`h-full w-px transition-colors ${
          dragging
            ? 'w-[2px] bg-[var(--ink-primary)]'
            : 'bg-[var(--border-divider)] group-hover:w-[2px] group-hover:bg-[var(--ink-muted)] group-focus-visible:w-[2px] group-focus-visible:bg-[var(--ink-primary)]'
        }`}
      />
    </div>
  );
}
