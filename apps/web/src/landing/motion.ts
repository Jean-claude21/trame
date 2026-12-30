import { useEffect, useRef, useState, type RefObject } from 'react';

/** Classes of the public pages: `c('btn pri')` is `lp-btn lp-pri` (packages/design/styles/landing.css). */
export const c = (...names: (string | false | null | undefined)[]) =>
  names
    .filter(Boolean)
    .join(' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((name) => `lp-${name}`)
    .join(' ');

/** Whether the person asked for less motion. False on the server: the page is complete either way. */
export function useStill(): boolean {
  const [still, setStill] = useState(false);
  useEffect(() => {
    const asked = matchMedia('(prefers-reduced-motion: reduce)');
    const read = () => setStill(asked.matches);
    read();
    asked.addEventListener('change', read);
    return () => asked.removeEventListener('change', read);
  }, []);
  return still;
}

/** Runs once, the first time enough of the element is on screen. */
export function useFirstSight(ref: RefObject<Element | null>, then: () => void, share = 0.4) {
  const run = useRef(then);
  useEffect(() => {
    run.current = then;
  });
  useEffect(() => {
    if (!ref.current) return;
    const watch = new IntersectionObserver(
      (seen) => {
        if (!seen.some((x) => x.isIntersecting)) return;
        watch.disconnect();
        run.current();
      },
      { threshold: share },
    );
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [ref, share]);
}

/** Timers that all stop together: a click takes over from what was playing by itself. */
export function useTimers() {
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stop = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => stop, []);
  return {
    stop,
    after: (ms: number, then: () => void) => void timers.current.push(setTimeout(then, ms)),
  };
}
