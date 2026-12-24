import { useSyncExternalStore } from 'react';
import type { Look } from '@trame/render';

/** Light or dark, as the page is now. */
const read = (): Look =>
  getComputedStyle(document.documentElement).colorScheme.includes('dark') ? 'dark' : 'light';
function watch(tell: () => void) {
  const seen = new MutationObserver(tell);
  seen.observe(document.documentElement, { attributes: true });
  const system = matchMedia('(prefers-color-scheme: dark)');
  system.addEventListener('change', tell);
  return () => {
    seen.disconnect();
    system.removeEventListener('change', tell);
  };
}
export const useLook = (): Look => useSyncExternalStore(watch, read, () => 'light');
