import { useEffect, useRef, type RefObject } from 'react';

/** What a window over the page owes the keyboard: Escape closes it, Tab stays in it, focus comes back. */
export function useModal(
  box: RefObject<HTMLElement | null>,
  onClose: () => void,
  /** What takes the focus first. */
  first: string,
) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close.current();
      if (e.key !== 'Tab' || !box.current) return;
      const all = [
        ...box.current.querySelectorAll<HTMLElement>('button, input, select, summary, a[href]'),
      ].filter((el) => !el.hasAttribute('disabled') && !el.closest('[inert]') && el.offsetParent);
      const [start, end] = [all[0], all.at(-1)];
      if (e.shiftKey && document.activeElement === start) {
        e.preventDefault();
        end?.focus();
      } else if (!e.shiftKey && document.activeElement === end) {
        e.preventDefault();
        start?.focus();
      }
    };
    window.addEventListener('keydown', key);
    box.current?.querySelector<HTMLElement>(first)?.focus();
    return () => {
      window.removeEventListener('keydown', key);
      before?.focus();
    };
  }, [box, first]);
}
