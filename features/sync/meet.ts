import type { Item, Meets, Values } from './domain.ts';

/** An entry that may already say the same thing. */
export interface Candidate {
  entry: string;
  values: Values;
}

/** The words of a name that count: no accent, no figure, nothing too short. */
export const words = (v: unknown) =>
  String(v ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !/^\d+$/.test(w));
/** Two names agree when one holds a word of the other: « Carrefour » and « CARREFOUR CITY 7512 PARIS ». */
export function alike(a: unknown, b: unknown): boolean {
  const [one, two] = [words(a), words(b)];
  return one.some((w) =>
    two.some(
      (x) => w === x || (w.length > 3 && x.length > 3 && (w.startsWith(x) || x.startsWith(w))),
    ),
  );
}

const day = (v: unknown) => (typeof v === 'string' && v ? Date.parse(v.slice(0, 10)) : NaN);
const DAY = 86_400_000;

/** What already here may be this item: the same figure, a few days apart at most. */
export function candidatesFor(
  how: Meets,
  item: Pick<Item, 'values'>,
  all: Candidate[],
): Candidate[] {
  const figure = item.values[how.same];
  const at = day(item.values[how.near.key]);
  if (typeof figure !== 'number' || Number.isNaN(at)) return [];
  const apart = (c: Candidate) => Math.abs(day(c.values[how.near.key]) - at);
  return all
    .filter((c) => c.values[how.same] === figure && apart(c) <= how.near.days * DAY)
    .sort((a, b) => apart(a) - apart(b));
}

/**
 * Sure: one alone agrees on the name too, or several that say exactly the same. Otherwise every one it
 * may be, for the person to say; none, it is new.
 */
export function meet(
  how: Meets,
  item: Pick<Item, 'values'>,
  all: Candidate[],
): { sure: Candidate } | { ask: Candidate[] } | null {
  const near = candidatesFor(how, item, all);
  const named = near.filter((c) => alike(c.values[how.like], item.values[how.like]));
  const says = (c: Candidate) =>
    JSON.stringify([c.values[how.near.key], words(c.values[how.like]).join(' ')]);
  if (named.length && named.every((c) => says(c) === says(named[0]!))) return { sure: named[0]! };
  return near.length ? { ask: (named.length ? named : near).slice(0, 5) } : null;
}
