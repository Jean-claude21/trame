import { addDays } from './chart.ts';
import { nextTime } from './coming.ts';
import type { ListSettings } from './layout.ts';
import { owedOf } from './parts.ts';
import { doneOf, happenedOn, isDone, type TableEntry, type TableField } from './table.ts';
import { fold } from './table-rows.ts';

/**
 * What is worth a look in a list (spec 139): the same thing twice, what went up, what comes back by
 * itself, what nothing confirms. Rules over names, amounts and days, never over what a list is about.
 */
export interface Notice {
  kind: 'twice' | 'more' | 'again' | 'alone' | 'owed';
  /** What an answer is kept under: the same thing is not asked again. */
  key: string;
  name: string;
  amount: number;
  currency?: string;
  /** The day it happened; for what comes back, the next one. */
  day: string;
  /** The entries it speaks of. */
  ids: string[];
  /** What it was before. */
  was?: number;
  /** Every how many months it comes back. */
  every?: number;
  /** For what went up: its entry in the list of what comes back. */
  held?: string;
  /** For what nothing confirms: since how many days. */
  since?: number;
  /** For what someone owes: the date to fill once it is settled. */
  settled?: string;
}
interface Seen {
  id: string;
  name: string;
  /** Its name without what changes from one time to the next: a number, a sign. */
  like: string;
  amount: number;
  currency?: string;
  day: string;
}

const grouped = <T, K>(of: T[], key: (one: T) => K): Map<K, T[]> => {
  const out = new Map<K, T[]>();
  for (const one of of) out.set(key(one), [...(out.get(key(one)) ?? []), one]);
  return out;
};
/** The name two lines share: « Shop 7512 » and « Shop 0981 » are the same shop. */
export const likeName = (name: string) =>
  fold(name)
    .replace(/[^\p{L}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const daysFrom = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const amountOf = (value: unknown) => {
  const held = value as { amount?: unknown; currency?: string } | number | null | undefined;
  return typeof held === 'object' && held
    ? { amount: Number(held.amount), ...(held.currency ? { currency: held.currency } : {}) }
    : { amount: typeof held === 'number' ? held : NaN };
};
const amountField = (fields: TableField[]) =>
  fields.find((f) => f.kind === 'money') ?? fields.find((f) => f.kind === 'number');

/** The days between two times of what comes back each month, each quarter, each year. */
const RHYTHMS = [
  { every: 1, from: 26, to: 35 },
  { every: 3, from: 84, to: 98 },
  { every: 12, from: 350, to: 380 },
];
/** How often these come back, when every one of them keeps the time; null: no rhythm is sure. */
function rhythm(of: Seen[]): number | null {
  if (of.length < 2) return null;
  const gaps = of.slice(1).map((e, i) => daysFrom(of[i]!.day, e.day));
  const found = RHYTHMS.find((r) => gaps.every((g) => g >= r.from && g <= r.to));
  if (!found) return null;
  const amounts = of.map((e) => e.amount);
  const near = Math.max(...amounts) <= Math.min(...amounts) * 1.5;
  // Two times are enough for the same amount to the cent; a changing one needs a third.
  return near && (of.length > 2 || amounts[0] === amounts[1]) ? found.every : null;
}

const MOST = 6;
/** How long something written here waits for the tool to show it, then how long it is worth asking. */
const WAIT = 4;
const LATE = 31;

export function noticesOf<E extends TableEntry>(
  list: ListSettings,
  fields: TableField[],
  entries: E[],
  today: string,
  more: {
    /** The list that holds what comes back. */
    planned?: { fields: TableField[]; entries: TableEntry[] } | null | undefined;
    /** What the tool that fills this list knows; absent when nothing fills it. */
    known?: ReadonlySet<string> | null | undefined;
  } = {},
): Notice[] {
  const field = amountField(fields);
  const date = happenedOn(fields);
  if (!field || !date) return [];
  const all: Seen[] = entries
    .flatMap((e) => {
      const day = e.values[date.key];
      const name = e.values.title;
      const held = amountOf(e.values[field.key]);
      if (typeof day !== 'string' || typeof name !== 'string' || !(held.amount > 0)) return [];
      const like = likeName(name);
      return like && day.slice(0, 10) <= today
        ? [{ id: e.id, name, like, day: day.slice(0, 10), ...held }]
        : [];
    })
    .sort((a, b) => a.day.localeCompare(b.day));
  const by = grouped(all, (e) => `${e.like}|${e.currency ?? ''}`);
  const out: Notice[] = [];
  const put = (n: Omit<Notice, 'currency'>, currency: string | undefined) =>
    void out.push({ ...n, ...(currency ? { currency } : {}) });

  for (const group of by.values()) {
    const last = group.at(-1)!;
    // The same amount, under the same name, within a day.
    const twins = grouped(
      group.filter((e) => daysFrom(e.day, today) <= LATE),
      (e) => e.amount,
    );
    for (const [amount, same] of twins) {
      const close = same.filter((e, i) =>
        [same[i - 1], same[i + 1]].some((x) => x && Math.abs(daysFrom(x.day, e.day)) <= 1),
      );
      if (close.length > 1)
        put({ kind: 'twice', key: `twice:${last.like}:${amount}`, name: last.name, amount, day: close.at(-1)!.day, ids: close.map((e) => e.id) }, last.currency); // prettier-ignore
    }
    if (!list.planned || !more.planned) continue;
    const { planned } = list;
    const done = doneOf(more.planned.fields);
    const held = more.planned.entries.find(
      (e) => typeof e.values.title === 'string' && likeName(e.values.title) === last.like,
    );
    if (held) {
      const was = amountOf(held.values[planned.amount]);
      const first = held.values[planned.date];
      const on = typeof first === 'string' ? first.slice(0, 10) : last.day;
      const every = planned.every ? held.values[planned.every] : 1;
      const grown = last.amount > was.amount * 1.005 && last.amount < was.amount * 3;
      if (grown && !(done && isDone(done, held.values)) && daysFrom(last.day, today) <= LATE * 2)
        put({ kind: 'more', key: `more:${last.like}:${last.amount}`, name: String(held.values.title), amount: last.amount, was: was.amount, day: nextTime(on, every, addDays(today, 1)), ids: [last.id], held: held.id }, last.currency); // prettier-ignore
      continue;
    }
    const every = rhythm(group);
    // One that should have come again and did not is over.
    if (every && daysFrom(last.day, today) <= every * 31 + 10)
      put({ kind: 'again', key: `again:${last.like}`, name: last.name, amount: last.amount, day: nextTime(last.day, every, addDays(today, 1)), ids: group.map((e) => e.id), every }, last.currency); // prettier-ignore
  }
  const { alone } = list;
  if (alone && more.known)
    for (const e of all) {
      const since = daysFrom(e.day, today);
      const values = entries.find((x) => x.id === e.id)!.values;
      if (more.known.has(e.id) || values[alone.field] || since < WAIT || since > LATE) continue;
      put({ kind: 'alone', key: `alone:${e.id}`, name: e.name, amount: e.amount, day: e.day, ids: [e.id], since }, e.currency); // prettier-ignore
    }
  const seen = new Set(list.seen);
  const rank = { more: 0, twice: 1, alone: 2, again: 3, owed: 4 };
  const settled = fields.find((f) => f.split)?.split?.settled;
  const owed = owedOf(fields, entries).map((o) => ({ kind: 'owed' as const, key: `owed:${o.name}:${o.currency ?? ''}`, day: today, ...o, ...(settled ? { settled } : {}) })); // prettier-ignore
  return out
    .filter((n) => !seen.has(n.key))
    .sort((a, b) => rank[a.kind] - rank[b.kind] || b.day.localeCompare(a.day))
    .slice(0, MOST)
    .concat(owed);
}
