import { useState } from 'react';
import { createIsomorphicFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';

/** Kept in cookies, so that the page arrives with the bar as the person left it (specs 095, 117). */
const cookies = createIsomorphicFn()
  .server(() => getRequestHeader('cookie') ?? '')
  .client(() => document.cookie);
const TOLD = 'trame:pins';
/** What the bar shows of a space until the person has chosen. */
const FIRST = 7;

const kept = (name: string) => {
  const found = new RegExp(`(?:^|;\\s*)${name}=([a-z0-9.]*)`).exec(cookies());
  return found ? found[1]!.split('.').filter(Boolean) : null;
};
const short = (id: string) => id.slice(0, 8);

/** The pins of one place, shared by the bar and the page that sets them. */
function usePins(name: string) {
  const [, again] = useState(0);
  const pins = kept(name);
  return {
    pins,
    set(next: string[]) {
      document.cookie = `${name}=${next.join('.')}; path=/; max-age=34560000; samesite=lax`;
      again((n) => n + 1);
      window.dispatchEvent(new Event(TOLD));
    },
  };
}

/**
 * The tools pinned in the bar. Those of `own` are there by themselves, such as the mail once a mailbox is
 * connected: for them the cookie keeps the « no ».
 */
export function useToolPins(own: readonly string[] = []) {
  const { pins, set } = usePins('trame_bar');
  const all = pins ?? [];
  const kept = (key: string) => (own.includes(key) ? `no${key}` : key);
  return {
    on: (key: string) => all.includes(kept(key)) !== own.includes(key),
    toggle: (key: string) =>
      set(all.includes(kept(key)) ? all.filter((k) => k !== kept(key)) : [...all, kept(key)]),
  };
}

/** The bar folded to its icons (spec 127). */
export function useFolded() {
  const [folded, setFolded] = useState(() => kept('trame_side')?.[0] === 'min');
  return {
    folded,
    fold(next: boolean) {
      document.cookie = `trame_side=${next ? 'min' : ''}; path=/; max-age=34560000; samesite=lax`;
      setFolded(next);
    },
  };
}

/** The topics and lists pinned in the bar of a space: the first ones, until the person chooses. */
export function useTopicPins(space: string, ids: string[]) {
  const { pins, set } = usePins(`trame_pins_${short(space)}`);
  const now = pins ?? ids.slice(0, FIRST).map(short);
  const on = (id: string) => now.includes(short(id));
  return {
    on,
    toggle: (id: string) =>
      // One that is gone leaves the cookie at the next choice.
      set(ids.filter((i) => (i === id ? !on(i) : on(i))).map(short)),
  };
}

/** Called by the bar: it follows a pin set on another part of the page. */
export const PINS_TOLD = TOLD;
