import { z } from 'zod';
import type { TableEntry, TableField } from './table.ts';

/**
 * What an amount is made of, and who it is split with (spec 140). Settings of a field: a link whose
 * entries are the parts of what it points to, a choice that names who shares.
 */
const Key = z.string().min(1).max(60);
export const Parts = z.object({
  /** The figure of each part. */
  of: Key,
  /** The figure of the whole they add up to. */
  total: Key,
  /** How much of it: « 0.8 kg », « 6 ». */
  size: Key.optional(),
  /** The files of the whole they are read from. */
  from: Key.optional(),
});
export type Parts = z.infer<typeof Parts>;
export const Split = z.object({
  /** The amount shared in equal parts with whoever is chosen. */
  of: Key,
  /** The day it was settled; empty, it is still owed. */
  settled: Key.optional(),
});
export type Split = z.infer<typeof Split>;

/** A figure as stored, in cents; null when there is none. */
export function centsIn(value: unknown): number | null {
  const held = typeof value === 'object' && value ? (value as { amount?: unknown }).amount : value;
  const n = held === undefined || held === null || held === '' ? NaN : Number(held);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

/** What the parts make beside the whole, in units: `gap` is what is missing, negative when too much. */
export function addUp(parts: unknown[], total: unknown): { sum: number; gap: number | null } {
  const sum = parts.reduce<number>((all, p) => all + (centsIn(p) ?? 0), 0);
  const whole = centsIn(total);
  return { sum: sum / 100, gap: whole === null ? null : (whole - sum) / 100 };
}

/** The name or names chosen; none: it is theirs alone. */
export const sharedWith = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === 'string' && !!v);
/** What each of the others owes; the cent that does not divide stays with who paid. */
export const shareOf = (amount: unknown, others: number): number => {
  const cents = centsIn(amount) ?? 0;
  return (Math.sign(cents) * Math.floor(Math.abs(cents) / (others + 1))) / 100;
};

export interface Owed {
  name: string;
  amount: number;
  currency?: string;
  /** The entries not settled yet, latest first. */
  ids: string[];
}
/** What each one still owes, over every entry split with them. */
export function owedOf(fields: TableField[], entries: TableEntry[]): Owed[] {
  const field = fields.find((f) => f.kind === 'choice' && f.split);
  const split = field?.split;
  if (!field || !split) return [];
  const all = new Map<string, Owed & { cents: number }>();
  for (const e of entries) {
    if (split.settled && e.values[split.settled]) continue;
    const held = e.values[split.of] as { currency?: string } | undefined;
    const names = sharedWith(e.values[field.key]);
    const each = shareOf(held, names.length);
    for (const name of each ? names : []) {
      const currency = held && typeof held === 'object' ? held.currency : undefined;
      const key = `${name}|${currency ?? ''}`;
      const one = all.get(key) ?? { name, ...(currency ? { currency } : {}), amount: 0, cents: 0, ids: [] }; // prettier-ignore
      one.cents += Math.round(each * 100);
      one.ids.push(e.id);
      all.set(key, one);
    }
  }
  return [...all.values()]
    .filter((o) => o.cents !== 0)
    .map(({ cents, ...o }) => ({ ...o, amount: cents / 100 }));
}
