import {
  dateOf,
  feedFields,
  shownFields,
  type DateStep,
  type Names,
  type StoredValue,
  type SummaryOp,
  type TableSettings,
  type ViewKind,
} from '@trame/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { isComputed, type Field, type Type, type Value } from '@/shared/data/shapes.ts';
import { formatDate, formatValue } from './format.ts';

/** What the console says of a table's settings (spec 033): the engine is `@trame/contracts`. */

/** An object without one of its keys. */
export const omit = <T extends object, K extends keyof T>(from: T, key: K): Omit<T, K> =>
  Object.fromEntries(Object.entries(from).filter(([k]) => k !== key)) as Omit<T, K>;

/** The columns of a table: those chosen, else the first five people write and the computed ones. */
export function columnsOf(type: Type, chosen?: string[]): Field[] {
  const title = type.fields.filter((f) => f.key === 'title');
  if (chosen)
    return [
      ...title,
      ...chosen.flatMap((key) => type.fields.filter((f) => f.key === key && key !== 'title')),
    ];
  return [
    ...type.fields
      .filter((f) => !(f.kind === 'text' && f.long) && f.kind !== 'file' && !isComputed(f))
      .slice(0, 5),
    ...type.fields.filter(isComputed).slice(0, 3),
  ];
}

/** What a card shows beside its name when nobody chose, layout by layout (spec 087). */
export function firstFields(kind: ViewKind, type: Type): Field[] {
  const some = (...list: (Field | null | undefined)[]) =>
    list.filter((f): f is Field => Boolean(f));
  if (kind === 'table') return columnsOf(type).filter((f) => f.key !== 'title');
  if (kind === 'kanban') return some(type.fields.find((f) => f.kind === 'date'));
  if (kind === 'tree') return some(dateOf(type.fields));
  if (kind === 'feed') {
    const { text, link } = feedFields(type.fields);
    return some(link, text);
  }
  return [];
}
/** What a card shows beside its name: what was chosen, else what its layout starts with. */
export const cardFields = (kind: ViewKind, type: Type, settings?: TableSettings): Field[] =>
  shownFields(type.fields, settings?.columns, firstFields(kind, type));

export const SUMMARY_NAME: Record<SummaryOp, () => string> = {
  filled: m.sum_filled,
  empty: m.sum_empty,
  unique: m.sum_unique,
  checked: m.sum_checked,
  sum: m.sum_sum,
  avg: m.sum_avg,
  min: m.sum_min,
  max: m.sum_max,
};
const COUNTS: SummaryOp[] = ['filled', 'empty', 'unique', 'checked'];

/** A summary as people read it: a count, or a value of its field; a dash when there is none. */
export function summaryText(op: SummaryOp, field: Field, value: StoredValue | null): string {
  if (value === null) return '—';
  return COUNTS.includes(op) ? String(value) : formatValue(field, value as Value);
}

/** The names of a link's entries, or how many when they are not known; the names of people. */
export function linkText(field: Field, value: Value | undefined, names: Names): string {
  const ids = Array.isArray(value) ? (value as string[]) : value ? [String(value)] : [];
  if (field.kind === 'person') return ids.map((id) => names[id] ?? m.person_former()).join(', ');
  const known = ids.flatMap((id) => (names[id] ? [names[id]] : []));
  return known.length === ids.length ? known.join(', ') : formatValue(field, value);
}

/** Whether a value is read by the names of what it points to. */
export const isNamed = (field: Field) => field.kind === 'link' || field.kind === 'person';

/** What a group is called: its option, its linked entry, or the span its dates fall in. */
export function groupText(
  field: Field,
  by: DateStep | undefined,
  value: StoredValue | null,
  names: Names,
): string {
  if (value === null) return m.group_none({ field: field.label });
  if (field.kind === 'link') return names[String(value)] ?? m.entry_untitled();
  if (field.kind === 'person') return names[String(value)] ?? m.person_former();
  if (!by) return formatValue(field, value as Value);
  const day = String(value);
  const tag = getLocale() === 'fr' ? 'fr-FR' : 'en-GB';
  switch (by) {
    case 'day':
      return formatDate(day);
    case 'week':
      return m.group_week({ date: formatDate(day) });
    case 'month':
      return new Date(`${day}T00:00:00Z`).toLocaleDateString(tag, {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
    case 'quarter':
      return m.group_quarter({
        quarter: Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1,
        year: day.slice(0, 4),
      });
    case 'year':
      return day.slice(0, 4);
  }
}

/** How many settings are on, for the button that opens them. */
export const activeCount = (s: TableSettings) => ({
  where: (s.where?.rules ?? []).flatMap((r) => ('rules' in r ? r.rules : [r])).length,
  sort: s.sort?.length ?? 0,
  group: s.group?.length ?? 0,
  columns: s.columns || s.cover !== undefined ? 1 : 0,
});
