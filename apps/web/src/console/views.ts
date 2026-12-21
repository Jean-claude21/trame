import type { Entry, Field, Structure, Type, ViewFilter, ViewKind } from './api.ts';
import { formatValue, titleOf } from './format.ts';
import { addDays, ends, iso } from './time.ts';

/** The layouts in the order of the mockup's `KINDS`. */
export const VIEW_KINDS: ViewKind[] = [
  'table',
  'kanban',
  'deadline',
  'calendar',
  'gallery',
  'overview',
];

/** The field whose options are a type's stages: its first single choice (as the server). */
export const stageField = (type: Type) =>
  type.fields.find(
    (f): f is Extract<Field, { kind: 'choice' }> => f.kind === 'choice' && !f.multiple,
  ) ?? null;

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
      (k === 'kanban' && types.some((t) => t.rules.stages && stageField(t))) ||
      ((k === 'deadline' || k === 'calendar') && has('date')) ||
      (k === 'gallery' && has('file')),
  );
}

/** Entries whose title or any shown value holds every word of the filter (case and accents aside). */
export function filterEntries(entries: Entry[], structure: Structure, query: string): Entry[] {
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return entries;
  return entries.filter((entry) => {
    const type = structure.types.find((t) => t.id === entry.typeId);
    const text = fold(
      [
        titleOf(entry),
        ...(type?.fields ?? []).map((f) =>
          entry.values[f.key] === undefined ? '' : formatValue(f, entry.values[f.key]),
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

/**
 * The entries a view keeps (spec 023), read by field kind so it holds across collections: some
 * collections only; entries with a box left unticked; entries with a date in a window.
 */
export function keptBy(entries: Entry[], types: Type[], filter: ViewFilter = {}): Entry[] {
  const today = iso(new Date());
  const week = addDays(today, 7);
  const inWindow = (from: string, to: string) => {
    switch (filter.when) {
      case 'past':
        return to < today;
      case 'today':
        return from <= today && to >= today;
      case 'week':
        return to >= today && from <= week;
      default:
        return to >= today;
    }
  };
  return entries.filter((entry) => {
    if (filter.types?.length && !filter.types.includes(entry.typeId)) return false;
    const type = types.find((t) => t.id === entry.typeId);
    if (!type) return false;
    if (
      filter.unsure &&
      !type.fields.some(
        (f) =>
          entry.values[f.key] !== undefined &&
          ['read', 'deduced'].includes(entry.provenance?.[f.key]?.how ?? ''),
      )
    )
      return false;
    if (filter.open) {
      const boxes = type.fields.filter((f) => f.kind === 'checkbox');
      if (!boxes.length || boxes.every((f) => entry.values[f.key] === true)) return false;
    }
    if (filter.when)
      return type.fields.some((f) => {
        const value = entry.values[f.key];
        if (f.kind !== 'date' || typeof value !== 'string' || !value) return false;
        const { start, end } = ends(value);
        return inWindow(start.slice(0, 10), (end ?? start).slice(0, 10));
      });
    return true;
  });
}
