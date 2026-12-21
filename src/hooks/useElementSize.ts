import { useCallback, useEffect, useState } from 'react';

export function useElementSize<T extends HTMLElement>(
  defaultWidth = 760,
  defaultHeight = 260,
) {
  const [element, setElement] = useState<T | null>(null);
  const [size, setSize] = useState({ width: defaultWidth, height: defaultHeight });

  const ref = useCallback((node: T | null) => {
    setElement(node);
  }, []);

  useEffect(() => {
    if (!element) return;

    const measure = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0) {
        setSize((prev) =>
          Math.abs(prev.width - rect.width) < 1 &&
          Math.abs(prev.height - rect.height) < 1
            ? prev
            : { width: Math.round(rect.width), height: Math.round(rect.height) },
        );
      }
    };

    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.round(entry.contentRect.width);
      const h = Math.round(entry.contentRect.height);
      if (w > 0) {
        setSize((prev) =>
          Math.abs(prev.width - w) < 1 && Math.abs(prev.height - h) < 1
            ? prev
            : { width: w, height: h },
        );
      }
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return { ref, width: size.width, height: size.height };
}
