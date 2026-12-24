import { en } from './texts.en.ts';
import { fr } from './texts.fr.ts';

/** The same shape in both languages: words may differ, places may not. */
type Same<T> = T extends string
  ? string
  : T extends number
    ? number
    : T extends readonly (infer U)[]
      ? Same<U>[]
      : { [K in keyof T]: Same<T[K]> };

export type Who = 'claude' | 'chatgpt' | 'voice';
export interface Idea {
  short: string;
  who: string;
  say: string;
  name: string;
  dot: number;
  board?: (string | string[][])[][];
  todo?: (string | number)[][];
  total?: string[];
  list?: (string | number)[][];
  time?: (string | number)[][];
}
export interface Asked {
  short: string;
  q: string;
  think: string;
  say: string;
  bars?: (string | number)[][];
  kept?: string[];
  list?: string[][];
}
export type LandingTexts = Omit<Same<typeof fr>, 'ideas' | 'asks'> & {
  ideas: Idea[];
  asks: Asked[];
};

export type Lang = 'fr' | 'en';
export const LANGS: Lang[] = ['fr', 'en'];
export const isLang = (value: string): value is Lang => (LANGS as string[]).includes(value);
export const LANDING: Record<Lang, LandingTexts> = { fr, en };
