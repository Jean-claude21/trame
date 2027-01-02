import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';

/**
 * A small list of choices: beside what opened it, or up from the bottom on a phone, where the thumb is.
 * Nothing around it can cut it.
 */
export function Drop({
  label,
  anchor,
  onClose,
  children,
}: Readonly<{
  label: string;
  /** What opened it: it stands above or below; without one, at the bottom. */
  anchor?: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
}>) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const from = anchor?.current?.getBoundingClientRect();
    const el = box.current;
    if (!from || !el || matchMedia('(max-width:760px)').matches) return;
    const { offsetWidth: w, offsetHeight: h } = el;
    setAt({
      left: Math.max(8, Math.min(from.right - w, innerWidth - w - 8)),
      top: from.top - h - 6 > 8 ? from.top - h - 6 : Math.min(from.bottom + 6, innerHeight - h - 8),
    });
  }, [anchor]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>('button,textarea,input,a')?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close.current();
    };
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      before?.focus?.();
    };
  }, []);
  return createPortal(
    <>
      <div className="drop-catch" onClick={onClose} />
      <div
        className="drop"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        ref={box}
        style={at ?? undefined}
      >
        {children}
      </div>
    </>,
    document.body,
  );
}
