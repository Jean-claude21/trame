import { useEffect, useState, type RefObject } from 'react';
import { Icon } from '@trame/design';
import * as m from '@/paraglide/messages.js';

/** Folds the bar to its icons, or opens it again; Ctrl B does the same, except while writing. */
export function FoldButton({
  folded,
  onFold,
}: Readonly<{ folded: boolean; onFold: (folded: boolean) => void }>) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'b')
        return;
      const at = e.target as HTMLElement | null;
      if (at?.isContentEditable || at?.tagName === 'TEXTAREA' || at?.tagName === 'INPUT') return;
      e.preventDefault();
      onFold(!folded);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [folded, onFold]);
  const name = folded ? m.nav_unfold() : m.nav_fold();
  return (
    <button
      className="iconbtn fold"
      type="button"
      aria-label={name}
      aria-expanded={!folded}
      aria-controls="side"
      data-name={name}
      onClick={() => onFold(!folded)}
    >
      <Icon name="i-side" />
    </button>
  );
}

/** The name of what is pointed at, or reached with the keyboard, beside the folded bar. */
export function FoldedName({ bar }: Readonly<{ bar: RefObject<HTMLElement | null> }>) {
  const [name, setName] = useState<{ text: string; top: number } | null>(null);
  useEffect(() => {
    const side = bar.current;
    if (!side) return;
    const show = (e: Event) => {
      const on = (e.target as HTMLElement).closest<HTMLElement>('a,button');
      if (!on || on.closest('.spl')) return setName(null);
      const words = [...on.querySelectorAll<HTMLElement>(':scope > span:not(.hmark,.cnt,.face)')];
      const text =
        on.dataset.name ??
        on.getAttribute('aria-label') ??
        words
          .map((w) => w.textContent)
          .join(' ')
          .trim();
      const box = on.getBoundingClientRect();
      setName(text ? { text, top: box.top + box.height / 2 } : null);
    };
    const hide = () => setName(null);
    side.addEventListener('pointerover', show);
    side.addEventListener('focusin', show);
    side.addEventListener('pointerleave', hide);
    side.addEventListener('focusout', hide);
    side.addEventListener('click', hide);
    side.addEventListener('scroll', hide, true);
    return () => {
      side.removeEventListener('pointerover', show);
      side.removeEventListener('focusin', show);
      side.removeEventListener('pointerleave', hide);
      side.removeEventListener('focusout', hide);
      side.removeEventListener('click', hide);
      side.removeEventListener('scroll', hide, true);
    };
  }, [bar]);
  return name ? (
    <div className="side-name" style={{ top: name.top }} aria-hidden="true">
      {name.text}
    </div>
  ) : null;
}
