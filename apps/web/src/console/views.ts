import {
  keptEntries,
  stageOf,
  whereEntries,
  type Linked,
  type Names,
  type TableSettings,
} from '@trame/contracts';
import type { Entry, Field, Structure, Type, ViewFilter, ViewKind } from './api.ts';
import { formatValue, titleOf } from './format.ts';
import { isNamed, linkText } from './table.ts';
import { iso } from './time.ts';

/** The layouts in the order of the mockup's `KINDS`. */
export const VIEW_KINDS: ViewKind[] = ['table', 'kanban', 'calendar', 'gallery', 'overview'];

/** The date that orders a type's entries: its deadline, else its first date. */
export const dateField = (type: Type) =>
  type.fields.find((f): f is Extract<Field, { kind: 'date' }> => f.kind === 'date' && f.deadline) ??
  type.fields.find((f): f is Extract<Field, { kind: 'date' }> => f.kind === 'date') ??
  null;

/** The layouts an app's types make possible (same rule as the server's `viewKindsFor`). */
export function viewKindsFor(types: Type[]): ViewKind[] {
  const has = (kind: Field['kind']) => types.some((t) => t.fields.some((f) => f.kind === kind));
  return VIEW_KINDS.filter(
    (k) =>
      k === 'table' ||
      k === 'overview' ||
      (k === 'kanban' && types.some((t) => stageOf(t.fields))) ||
      (k === 'calendar' && has('date')) ||
      (k === 'gallery' && has('file')),
  );
}

/** Entries whose title or any shown value holds every word of the filter (case and accents aside). */
export function filterEntries(
  entries: Entry[],
  structure: Structure,
  query: string,
  names: Names = {},
): Entry[] {
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return entries;
  return entries.filter((entry) => {
    const type = structure.types.find((t) => t.id === entry.typeId);
    const text = fold(
      [
        titleOf(entry),
        ...(type?.fields ?? []).map((f) =>
          entry.values[f.key] === undefined
            ? ''
            : isNamed(f)
              ? linkText(f, entry.values[f.key], names)
              : formatValue(f, entry.values[f.key]),
        ),
      ].join(' '),
    );
    return words.every((w) => text.includes(w));
  });
}

/** Dated entries of these types, soonest first, with the date that places them. */
export function datedEntries(entries: Entry[], types: Type[]) {
  return entries
    .flatMap((entry) => {
      const type = types.find((t) => t.id === entry.typeId);
      const field = type ? dateField(type) : null;
      const value = field ? entry.values[field.key] : undefined;
      return field && typeof value === 'string' ? [{ entry, type: type!, field, date: value }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** A stable key from a label (same rule as the structure domain's `keyFrom`). */
export function keyFrom(label: string, taken: Set<string>): string {
  const stem =
    label
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .replace(/^(\d)/, 'f_$1')
      .slice(0, 36) || 'field';
  let key = stem;
  for (let i = 2; taken.has(key); i++) key = `${stem}_${i}`;
  taken.add(key);
  return key;
}

/** The entries a view keeps (spec 023), against today where the person is. */
export const keptBy = (entries: Entry[], types: Type[], filter: ViewFilter = {}): Entry[] =>
  keptEntries(entries, types, filter, iso(new Date()));

/** What a filter reads beyond its collection: the others' fields, linked values, who reads. */
export function linkedIn(
  structure: Structure,
  entries: Entry[],
  more: Record<string, Entry['values']> = {},
  me?: string,
): Linked {
  const values = new Map(entries.map((e) => [e.id, e.values]));
  return {
    fields: (type) => structure.types.find((t) => t.id === type)?.fields,
    values: (id) => values.get(id) ?? more[id],
    me,
  };
}

/**
 * The entries of a view, each collection by its own conditions (spec 033): those it keeps, or the
 * ones set on the screen in their place.
 */
export function viewEntries(
  entries: Entry[],
  types: Type[],
  filter: ViewFilter,
  tables: Record<string, TableSettings>,
  linked: Linked,
): Entry[] {
  const today = iso(new Date());
  const kept = keptBy(entries, types, filter);
  const hidden = new Set<string>();
  for (const type of types) {
    const where = tables[type.id]?.where;
    if (!where) continue;
    const mine = kept.filter((e) => e.typeId === type.id);
    const shown = new Set(whereEntries(mine, type.fields, where, today, linked).map((e) => e.id));
    for (const e of mine) if (!shown.has(e.id)) hidden.add(e.id);
  }
  return hidden.size ? kept.filter((e) => !hidden.has(e.id)) : kept;
}

/** Entries holding a value read or deduced that no person confirmed, with the fields concerned. */
export function toCheck(
  entries: Entry[],
  structure: Structure,
): { entry: Entry; fields: Field[] }[] {
  const byId = new Map(structure.types.map((t) => [t.id, t.fields]));
  return entries
    .map((entry) => ({
      entry,
      fields: (byId.get(entry.typeId ?? '') ?? []).filter(
        (f) =>
          entry.values[f.key] !== undefined &&
          ['read', 'deduced'].includes(entry.provenance[f.key]?.how ?? ''),
      ),
    }))
    .filter((row) => row.fields.length > 0);
}
