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
export const fit = async (width: number, height: number) => {
  // The first program (0.1) answers nothing: it only knows the right side.
  const side = await window.__TAURI__!.core.invoke('fit', { width, height }).catch(() => undefined);
  document.documentElement.classList.toggle('on-left', side === 'left');
};
/** Let go against the other edge, it opens the other way. */
export function onSide() {
  const turn = (e: Event) =>
    document.documentElement.classList.toggle('on-left', (e as CustomEvent).detail === 'left');
  window.addEventListener('trame-side', turn);
  return () => window.removeEventListener('trame-side', turn);
}
/** Moves the window with the mouse. */
export const drag = () => invoke('drag');
/**
 * A page of Trame, in the person's own browser. The window opens nothing else: an outside address goes
 * through the page of Trame that says where it leads.
 */
export function openTrame(path: string) {
  const url = new URL(path, location.origin);
  if (!isDesk()) window.open(url, '_blank', 'noopener');
  else
    invoke('open_trame', {
      url:
        url.origin === location.origin
          ? url.href
          : `${location.origin}/go?to=${encodeURIComponent(url.href)}`,
    });
}

/** What the shortcut or the icon beside the clock asked for. */
export type Asked = 'talk' | 'write';
export function onAsked(then: (asked: Asked) => void) {
  const hear = (e: Event) => then((e as CustomEvent<Asked>).detail);
  window.addEventListener('trame', hear);
  return () => window.removeEventListener('trame', hear);
}
