/** How often an open page is read again, and when it stops: nobody touched it for that long. */
export const EVERY_MS = 60_000;
export const STILL_MS = 15 * 60_000;

/**
 * Reads again on coming back to the page, then each minute while it is on screen (spec 076). Left
 * alone a quarter of an hour, it stops until the next gesture: the database can sleep.
 */
export function keepFresh(again: () => Promise<void>): () => void {
  let last = Date.now();
  let touched = Date.now();
  let busy = false;
  const run = () => {
    if (busy || document.visibilityState !== 'visible' || Date.now() - last < EVERY_MS / 2) return;
    busy = true;
    last = Date.now();
    void again().finally(() => (busy = false));
  };
  const back = () => {
    touched = Date.now();
    run();
  };
  const gesture = () => {
    const slept = Date.now() - touched > STILL_MS;
    touched = Date.now();
    if (slept) run();
  };
  const timer = setInterval(() => {
    if (Date.now() - touched <= STILL_MS) run();
  }, EVERY_MS);
  const gestures = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
  document.addEventListener('visibilitychange', back);
  window.addEventListener('focus', back);
  for (const g of gestures) window.addEventListener(g, gesture, { passive: true });
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', back);
    window.removeEventListener('focus', back);
    for (const g of gestures) window.removeEventListener(g, gesture);
  };
}
