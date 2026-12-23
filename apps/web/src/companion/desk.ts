/**
 * The desktop window around the companion (spec 052). The same screen lives in a browser tab, where
 * every one of these does the closest thing a page can do.
 */
type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;
declare global {
  interface Window {
    __TAURI__?: { core: { invoke: Invoke } };
  }
}
const invoke = (command: string, args?: Record<string, unknown>) =>
  void window.__TAURI__?.core.invoke(command, args).catch(() => undefined);

export const isDesk = () => typeof window !== 'undefined' && Boolean(window.__TAURI__);
/** The window takes the size of what it shows, its bottom right corner staying in place. */
export const fit = (width: number, height: number) => invoke('fit', { width, height });
/** Moves the window with the mouse. */
export const drag = () => invoke('drag');
/** A page of Trame, in the person's own browser. */
export function openTrame(path: string) {
  const url = new URL(path, location.origin).href;
  if (isDesk()) invoke('open_trame', { url });
  else window.open(url, '_blank', 'noopener');
}

/** What the shortcut or the icon beside the clock asked for. */
export type Asked = 'talk' | 'write';
export function onAsked(then: (asked: Asked) => void) {
  const hear = (e: Event) => then((e as CustomEvent<Asked>).detail);
  window.addEventListener('trame', hear);
  return () => window.removeEventListener('trame', hear);
}
