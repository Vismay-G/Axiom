import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useBackClose } from '../hooks/useBackClose';
import type { Book } from './model';
export type Save = (b: Book) => Promise<void>;
export function Select({
  label,
  value,
  list,
  set,
}: {
  label: string;
  value: string;
  list: readonly string[];
  set: (s: string) => void;
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
      {list.map((x) => (
        <option key={x} value={x}>
          {x || label}
        </option>
      ))}
    </select>
  );
}
export function Dialog({
  title,
  close,
  children,
  drawer = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [ready, enable] = useState(false);
  useEffect(() => enable(true), []);
  useBackClose(ready, close);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={drawer ? 'drawer' : ''}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Paged<T>({ items, render }: { items: T[]; render: (items: T[]) => ReactNode }) {
  const [page, set] = useState(0),
    max = Math.max(0, Math.ceil(items.length / 25) - 1),
    i = Math.min(page, max);
  return (
    <>
      {items.length ? render(items.slice(i * 25, i * 25 + 25)) : <p>No matching records.</p>}
      {max > 0 && (
        <footer>
          <button disabled={!i} onClick={() => set(i - 1)}>
            Previous
          </button>
          {i + 1} / {max + 1}
          <button disabled={i === max} onClick={() => set(i + 1)}>
            Next
          </button>
        </footer>
      )}
    </>
  );
}
export function download(file: string, data: BlobPart) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
