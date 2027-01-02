import { useEffect, useRef, useState, type RefObject } from 'react';
import { Icon } from '@trame/design';
import * as m from '@/paraglide/messages.js';

/**
 * A long answer is read from its start, so what it asks can be out of sight below: this says so,
 * and leads there. What asks carries `data-asks`.
 */
export function AsksBelow({ box }: Readonly<{ box: RefObject<HTMLElement | null> }>) {
  const [hidden, setHidden] = useState(false);
  const asked = useRef<Element | undefined>(undefined);
  useEffect(() => {
    const within = box.current;
    if (!within) return;
    const look = () => {
      asked.current = [...within.querySelectorAll('[data-asks]')].at(-1);
      const end = asked.current?.getBoundingClientRect().bottom ?? 0;
      setHidden(end > within.getBoundingClientRect().bottom + 8);
    };
    look();
    const size = new ResizeObserver(look);
    size.observe(within);
    const list = within.querySelector('.wlist');
    if (list) size.observe(list);
    within.addEventListener('scroll', look, { passive: true });
    return () => {
      size.disconnect();
      within.removeEventListener('scroll', look);
    };
  }, [box]);
  if (!hidden) return null;
  return (
    <button
      type="button"
      className="asks-below"
      onClick={() => asked.current?.scrollIntoView({ block: 'center' })}
    >
      {m.yes_waits()}
      <Icon name="i-chev" />
    </button>
  );
}
