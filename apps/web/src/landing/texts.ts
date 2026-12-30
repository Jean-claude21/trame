import { en } from './texts.en.ts';
import { fr } from './texts.fr.ts';

/** The same shape in both languages: words may differ, places may not. */
type Same<T> = T extends string
  ? string
  : T extends number
    ? number
    : T extends boolean
      ? boolean
      : T extends readonly (infer U)[]
        ? Same<U>[]
        : { [K in keyof T]: Same<T[K]> };

/** Something to say, and what Trame makes of it: one of the four shapes. */
export interface Idea {
  short: string;
  who: string;
  say: string;
  name: string;
  board?: (string | string[][])[][];
  todo?: { name: string; when: string; price: string; done: boolean }[];
  total?: string[];
  list?: string[][];
  time?: string[][];
}
/** A question asked aloud, and what shows. Bars: name, size, words. */
export interface Asked {
  q: string;
  say: string;
  bars?: (string | number)[][];
  kept?: string[];
  list?: string[][];
}
/** One question of the call on the phone: bars, columns or steps. */
export interface Turn {
  q: string;
  think: string;
  say: string;
  name: string;
  bars?: (string | number)[][];
  cols?: (string | number)[][];
  steps?: { name: string; when: string; done: boolean }[];
}
/** A moment of a life: what is said, what is there, what is new. */
export interface Moment {
  month: string;
  title: string;
  say: string;
  apps: { name: string; fresh: boolean; rows: string[][] }[];
}
export type LandingTexts = Omit<
  Same<typeof fr>,
  'ideas' | 'asks' | 'calls' | 'life3' | 'connect'
> & {
  ideas: Idea[];
  asks: Asked[];
  calls: Turn[];
  life3: Moment[];
  connect: Record<'claude' | 'chatgpt' | 'muse' | 'mcp', string[]>;
};

export type Lang = 'fr' | 'en';
export const LANGS: Lang[] = ['fr', 'en'];
export const isLang = (value: string): value is Lang => (LANGS as string[]).includes(value);
export const LANDING: Record<Lang, LandingTexts> = { fr, en };
