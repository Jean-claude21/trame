import { z } from 'zod';
import type { Parts, Split } from './parts.ts';

/**
 * How a collection is read as a table (spec 033): conditions, order, groups, summaries, columns.
 * One pure engine for the console and the connector, so the screen and the AI give the same answer.
 * Every rule reads a field's kind, never what the collection is about.
 */

/** What the engine needs to know of a field. */
export interface TableField {
  key: string;
  label: string;
  kind: string;
  options?: string[] | undefined;
  multiple?: boolean | undefined;
  currency?: string | undefined;
  /** For a link: the collection it points to. */
  target?: string | undefined;
  /** For a date: it is a deadline. */
  deadline?: boolean | undefined;
  /** For a date: it may have an end. */
  end?: boolean | undefined;
  /** For a text: it is long, or an address, an email… */
  long?: boolean | undefined;
  format?: string | undefined;
  /** For a choice: the option that means done; null when none does. */
  done?: string | null | undefined;
  /** For a choice: whoever is chosen shares an amount (spec 140). */
  split?: Split | undefined;
  /** For a link: these entries are the parts of what they point to (spec 140). */
  parts?: Parts | undefined;
}
export interface TableEntry {
  id: string;
  values: Record<string, unknown>;
}

/** Days and spans a date is compared with, against today. */
export const DATE_SPANS = [
  'past',
  'today',
  'next7',
  'future',
  'week',
  'month',
  'last_month',
  'year',
] as const;
export type DateSpan = (typeof DATE_SPANS)[number];

export const CONDITION_OPS = [
  'contains',
  'not_contains',
  'is',
  'is_not',
  'gt',
  'gte',
  'lt',
  'lte',
  'during',
  'any',
  'none',
  'checked',
  'unchecked',
  'empty',
  'filled',
] as const;
export type ConditionOp = (typeof CONDITION_OPS)[number];

const Key = z.string().min(1).max(60);
export const Condition = z.object({
  /** A field's key, or `link.key`: a field of the entries that link points to (spec 034). */
  field: z.string().min(1).max(121),
  op: z.enum(CONDITION_OPS),
  /** A text, a number, a date (YYYY-MM-DD), a span for `during`, or a list for `any` and `none`. */
  value: z
    .union([z.string().max(200), z.number(), z.array(z.string().max(200)).max(50)])
    .optional(),
});
export type Condition = z.infer<typeof Condition>;

const ConditionGroup = z.object({
  match: z.enum(['all', 'any']).default('all'),
  rules: z.array(Condition).max(20),
});
export const Where = z.object({
  match: z.enum(['all', 'any']).default('all'),
  /** Conditions, or groups of conditions one level deep. */
  rules: z.array(z.union([ConditionGroup, Condition])).max(20),
});
export type Where = z.infer<typeof Where>;
export type WhereRule = Where['rules'][number];

export const SortKey = z.object({ field: Key, desc: z.boolean().optional() });
export type SortKey = z.infer<typeof SortKey>;

export const DATE_STEPS = ['day', 'week', 'month', 'quarter', 'year'] as const;
export type DateStep = (typeof DATE_STEPS)[number];
export const GroupKey = z.object({
  field: Key,
  /** For a date: the span one group covers; a month when left out. */
  by: z.enum(DATE_STEPS).optional(),
  desc: z.boolean().optional(),
});
export type GroupKey = z.infer<typeof GroupKey>;

export const SUMMARY_OPS = [
  'filled',
  'empty',
  'unique',
  'checked',
  'sum',
  'avg',
  'min',
  'max',
] as const;
export type SummaryOp = (typeof SUMMARY_OPS)[number];

export const TableSettings = z.object({
  where: Where.optional(),
  sort: z.array(SortKey).max(3).optional(),
  group: z.array(GroupKey).max(3).optional(),
  summary: z.record(Key, z.enum(SUMMARY_OPS)).optional(),
  /** The fields shown, in order, in every layout that shows entries; the name always comes first. */
  columns: z.array(Key).max(80).optional(),
  /** The picture of a card: a file or a web address, or none; the first one there is when left out. */
  cover: Key.nullable().optional(),
  /** In columns: the single choice whose options are the stages; the first one when left out. */
  stage: Key.optional(),
  /** In a table: the choice whose options filter it in one touch, with their total (spec 141). */
  chips: Key.optional(),
  /** In a table: a column that says where each entry comes from (spec 141). */
  origin: z.literal(true).optional(),
});
export type TableSettings = z.infer<typeof TableSettings>;

export const COMPUTED = ['rollup', 'formula'];
const NUMERIC = ['money', 'number'];

/** What a table knows beyond its own entries: the fields of other collections, linked values. */
export interface Linked {
  fields: (type: string) => TableField[] | undefined;
  /** The values of a linked entry; none when it is gone, or may not be read. */
  values?: (entry: string) => Record<string, unknown> | undefined;
  /** Who reads: a condition on a person may say `me` (spec 037). */
  me?: string | undefined;
}

/** The field a condition reads: its own, or one of the collection a link points to. */
export function fieldAt(
  fields: TableField[],
  path: string,
  linked?: Linked,
): { field: TableField; link?: TableField } | null {
  const own = fields.find((f) => f.key === path);
  if (own) return { field: own };
  const [key, ...rest] = path.split('.');
  const link = fields.find((f) => f.key === key && f.kind === 'link' && f.target);
  const field = link && linked?.fields(link.target!)?.find((f) => f.key === rest.join('.'));
  return link && field ? { field, link } : null;
}

export const canStage = (field: TableField) => field.kind === 'choice' && !field.multiple;
/** The choice whose options are the stages of a collection: the one asked, else its first. */
export const stageOf = <F extends TableField>(fields: F[], stage?: string): F | null =>
  fields.find((f) => f.key === stage && canStage(f)) ?? fields.find(canStage) ?? null;

/** How a last option reads when it means done, for a choice that does not say it. */
const DONE_WORDS =
  /^(fait|faite|faits|faites|fini|finie|finis|finies|termin[ée]e?s?|achev[ée]e?s?|done|finished|complete|completed|closed|over)$/iu;
/**
 * The option of a choice that means done (spec 043): the one it says, or none when it says null; when it
 * says nothing, its last option if that reads as done. A list of categories has none.
 */
export function doneOption(field: TableField): string | null {
  if (!canStage(field)) return null;
  if (field.done !== undefined)
    return field.done !== null && field.options?.includes(field.done) ? field.done : null;
  const last = field.options?.at(-1);
  return last && (field.options?.length ?? 0) > 1 && DONE_WORDS.test(last.trim()) ? last : null;
}

/**
 * What says an entry of a collection is done (spec 041): its first box; without one, the first choice
 * with an option that means done. Null when nothing says it.
 */
export const doneOf = <F extends TableField>(fields: F[]): F | null =>
  fields.find((f) => f.kind === 'checkbox') ?? fields.find((f) => doneOption(f) !== null) ?? null;
/** Whether these values are done, by the field `doneOf` gives. */
export const isDone = (field: TableField, values: Record<string, unknown>): boolean =>
  field.kind === 'checkbox'
    ? values[field.key] === true
    : values[field.key] !== undefined && values[field.key] === doneOption(field);

/** The date that places the entries of a collection: its deadline, else its first date. */
export const dateOf = <F extends TableField>(fields: F[]): F | null =>
  fields.find((f) => f.kind === 'date' && f.deadline) ??
  fields.find((f) => f.kind === 'date') ??
  null;

/** The date that says when a thing happened: a deadline says when it must be done, not that (spec 088). */
export const happenedOn = <F extends TableField>(fields: F[]): F | null =>
  fields.find((f) => f.kind === 'date' && !f.deadline) ?? null;

/** The conditions a kind of field allows. A computed value is compared as the kind it comes out as. */
export function conditionOps(field: Pick<TableField, 'kind'>): ConditionOp[] {
  const ends: ConditionOp[] = ['empty', 'filled'];
  const compare: ConditionOp[] = ['is', 'is_not', 'gt', 'gte', 'lt', 'lte'];
  switch (field.kind) {
    case 'text':
      return ['contains', 'not_contains', 'is', 'is_not', ...ends];
    case 'money':
    case 'number':
      return [...compare, ...ends];
    case 'date':
      return ['during', ...compare, ...ends];
    case 'choice':
    case 'link':
    case 'person':
      return ['any', 'none', ...ends];
    case 'checkbox':
      return ['checked', 'unchecked'];
    case 'file':
      return ends;
    default:
      return [...compare, 'during', 'contains', 'checked', 'unchecked', ...ends];
  }
}

/** The summaries a kind of field allows. */
export function summaryOps(field: Pick<TableField, 'kind'>): SummaryOp[] {
  const base: SummaryOp[] = ['filled', 'empty', 'unique'];
  if (field.kind === 'checkbox') return ['checked'];
  if (field.kind === 'file') return ['filled', 'empty'];
  if (field.kind === 'date') return [...base, 'min', 'max'];
  if ([...NUMERIC, ...COMPUTED].includes(field.kind)) return [...base, 'sum', 'avg', 'min', 'max'];
  return base;
}

/** Whether a field can make groups: files cannot, nor can a long text make useful ones. */
export const canGroup = (field: Pick<TableField, 'kind'>) => field.kind !== 'file';

/** Whether a field can give a card its picture: a file, or the page a web address opens. */
export const canCover = (field: Pick<TableField, 'kind' | 'format'>) =>
  field.kind === 'file' || (field.kind === 'text' && field.format === 'url');

/** The fields a card takes its picture from, best first: the one chosen, else files, then links. */
export function coverFields<F extends TableField>(fields: F[], chosen?: string | null): F[] {
  if (chosen === null) return [];
  const can = fields.filter(canCover);
  const one = can.find((f) => f.key === chosen);
  return one
    ? [one]
    : [...can.filter((f) => f.kind === 'file'), ...can.filter((f) => f.kind !== 'file')];
}

/** The fields shown beside the name: those chosen that still exist, in order; else `first`. */
export function shownFields<F extends TableField>(
  fields: F[],
  chosen: string[] | undefined,
  first: F[],
): F[] {
  if (!chosen) return first;
  return chosen.flatMap((key) => fields.filter((f) => f.key === key && key !== 'title'));
}

/** The person who reads, in a value or a condition on a person. */
export const ME = 'me';

/** An object without one of its keys. */
export const omit = <T extends object, K extends keyof T>(from: T, key: K): Omit<T, K> =>
  Object.fromEntries(Object.entries(from).filter(([k]) => k !== key)) as Omit<T, K>;
