import {
  type ReactNode,
  type HTMLAttributes,
  useRef,
  useLayoutEffect,
  type MouseEvent,
} from 'react';
import * as m from '@/paraglide/messages.js';
import { isDesk, fit, onSide, openTrame, drag } from '@/shared/data/desk.ts';

/** The frame every state shares: it takes the window's size, and its links open in Trame. */
export function Frame({
  state,
  children,
  ...drop
}: Readonly<{ state: string; children: ReactNode } & HTMLAttributes<HTMLElement>>) {
  const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    document.documentElement.classList.add('companion');
    document.documentElement.classList.toggle('desk', isDesk());
    if (!isDesk()) return;
    // The window is as small as this box: only the screen tells how far it may grow.
    document.documentElement.style.setProperty('--screen', `${screen.availHeight}px`);
    const el = box.current!;
    const tell = () => void fit(el.offsetWidth, el.offsetHeight);
    const watch = new ResizeObserver(tell);
    watch.observe(el);
    tell();
    const side = onSide();
    return () => {
      watch.disconnect();
      side();
    };
  }, []);
  const outside = (e: MouseEvent) => {
    const link = (e.target as Element).closest('a[href]');
    if (!link) return;
    e.preventDefault();
    e.stopPropagation();
    openTrame(link.getAttribute('href')!);
  };
  return (
    <main className="comp" data-state={state} ref={box} onClickCapture={outside} {...drop}>
      {children}
    </main>
  );
}

/** Held by its thread, the window moves. */
export const Mark = () => (
  <span className="mark" aria-hidden="true">
    <svg>
      <use href="#m-trame" />
    </svg>
  </span>
);

/** Six dots to hold the open window by. */
export const Grip = () => (
  <span className="comp-grip" aria-hidden="true" title={m.comp_move()} onMouseDown={drag} />
);
