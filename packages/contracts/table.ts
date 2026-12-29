import { z } from 'zod';
import { cvOf, rollup, storedOf, type Cv, type StoredValue } from './formula.ts';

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
});
export type TableSettings = z.infer<typeof TableSettings>;

const COMPUTED = ['rollup', 'formula'];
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

const canStage = (field: TableField) => field.kind === 'choice' && !field.multiple;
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

/**
 * What is wrong with the conditions of a rollup (spec 041): they read the stored fields of the linked
 * entries, never further links, computed values or « me », which would differ by reader.
 */
export function rollupWhereProblem(fields: TableField[], where: Where): TableProblem | null {
  const stored = fields.filter((f) => !COMPUTED.includes(f.kind));
  const problem = tableProblem(stored, { where });
  if (problem) return problem;
  const rules = where.rules.flatMap((r) => ('rules' in r ? r.rules : [r]));
  const mine = rules.find((c) => list(c.value).includes(ME));
  return mine ? { code: 'condition_value', field: mine.field } : null;
}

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

const isEmpty = (v: unknown) =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
const list = (v: unknown): string[] => (Array.isArray(v) ? v : isEmpty(v) ? [] : [v]).map(String);
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const DAY = /^\d{4}-\d{2}-\d{2}/;

/** A value as the exact engine reads it; a computed one by what it came out as. */
export function valueOf(field: TableField, value: unknown): Cv | undefined {
  if (isEmpty(value)) return undefined;
  if (!COMPUTED.includes(field.kind)) return cvOf(field, value);
  if (typeof value === 'number') return { t: 'num', v: value };
  if (typeof value === 'boolean') return { t: 'bool', v: value };
  if (typeof value === 'object') return cvOf({ ...field, kind: 'money' }, value);
  const text = String(value);
  return DAY.test(text) ? { t: 'date', v: text } : { t: 'text', v: text };
}

const amount = (cv: Cv | undefined): number | undefined =>
  cv?.t === 'num' ? cv.v : cv?.t === 'money' ? cv.cents / 100 : undefined;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (day: string) => new Date(`${day.slice(0, 10)}T00:00:00Z`);
const shift = (day: string, days: number) => iso(new Date(utc(day).getTime() + days * 86_400_000));
const monday = (day: string) => shift(day, -((utc(day).getUTCDay() + 6) % 7));
const monthStart = (day: string, months = 0) => {
  const d = utc(day);
  return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1)));
};

/** First and last day of a span, today included; null leaves a side open. */
export function spanOf(span: DateSpan, today: string): [string | null, string | null] {
  switch (span) {
    case 'past':
      return [null, shift(today, -1)];
    case 'today':
      return [today, today];
    case 'next7':
      return [today, shift(today, 7)];
    case 'future':
      return [today, null];
    case 'week':
      return [monday(today), shift(monday(today), 6)];
    case 'month':
      return [monthStart(today), shift(monthStart(today, 1), -1)];
    case 'last_month':
      return [monthStart(today, -1), shift(monthStart(today), -1)];
    case 'year':
      return [`${today.slice(0, 4)}-01-01`, `${today.slice(0, 4)}-12-31`];
  }
}

const needsNothing = (op: ConditionOp) => ['checked', 'unchecked', 'empty', 'filled'].includes(op);
/** Whether a condition says enough to be applied; one being written filters nothing yet. */
export const isComplete = (c: Condition) => needsNothing(c.op) || !isEmpty(c.value);

function holds(c: Condition, field: TableField, entry: TableEntry, today: string): boolean {
  const raw = entry.values[field.key];
  switch (c.op) {
    case 'empty':
      return isEmpty(raw);
    case 'filled':
      return !isEmpty(raw);
    case 'checked':
      return raw === true;
    case 'unchecked':
      return raw !== true;
    case 'any':
      return list(raw).some((v) => list(c.value).includes(v));
    case 'none':
      return !list(raw).some((v) => list(c.value).includes(v));
    case 'contains':
      return !isEmpty(raw) && fold(list(raw).join(' ')).includes(fold(String(c.value)));
    case 'not_contains':
      return isEmpty(raw) || !fold(list(raw).join(' ')).includes(fold(String(c.value)));
  }
  const cv = valueOf(field, raw);
  // An empty value is not anything in particular: only « is not » keeps it.
  if (!cv) return c.op === 'is_not';
  if (cv.t === 'date') {
    // A period counts from its first to its last day.
    const [start = '', end] = String(raw).split('/');
    const from = start.slice(0, 10);
    const to = (end ?? start).slice(0, 10);
    if (c.op === 'during') {
      if (!DATE_SPANS.includes(c.value as DateSpan)) return false;
      const [a, b] = spanOf(c.value as DateSpan, today);
      // Past means over: a period still running is not past.
      if (c.value === 'past') return to <= b!;
      return (a === null || to >= a) && (b === null || from <= b);
    }
    const day = String(c.value).slice(0, 10);
    if (c.op === 'is') return from <= day && to >= day;
    if (c.op === 'is_not') return !(from <= day && to >= day);
    if (c.op === 'gt') return from > day;
    if (c.op === 'gte') return from >= day;
    if (c.op === 'lt') return from < day;
    return from <= day;
  }
  if (c.op === 'during') return false;
  const n = amount(cv);
  if (n !== undefined) {
    const wanted = Number(String(c.value).replace(/\s/g, '').replace(',', '.'));
    if (Number.isNaN(wanted)) return false;
    if (c.op === 'is') return n === wanted;
    if (c.op === 'is_not') return n !== wanted;
    if (c.op === 'gt') return n > wanted;
    if (c.op === 'gte') return n >= wanted;
    if (c.op === 'lt') return n < wanted;
    return n <= wanted;
  }
  const same = fold(String(raw)) === fold(String(c.value));
  return c.op === 'is' ? same : c.op === 'is_not' ? !same : false;
}

/** What each « not » denies: across several linked entries, it holds when none of them is so. */
const DENIED: Partial<Record<ConditionOp, ConditionOp>> = {
  not_contains: 'contains',
  is_not: 'is',
  none: 'any',
  unchecked: 'checked',
  empty: 'filled',
};

/** The entries that meet the conditions. One on a field that is gone, or not finished, is left out. */
export function whereEntries<E extends TableEntry>(
  entries: E[],
  fields: TableField[],
  where: Where | undefined,
  today: string,
  linked?: Linked,
): E[] {
  if (!where?.rules.length) return entries;
  type Test = (e: TableEntry) => boolean;
  const join = (match: 'all' | 'any', tests: Test[]): Test | null =>
    !tests.length
      ? null
      : match === 'any'
        ? (e) => tests.some((t) => t(e))
        : (e) => tests.every((t) => t(e));
  const one = (asking: Condition): Test | null => {
    let c = asking;
    const at = fieldAt(fields, c.field, linked);
    if (!at || !isComplete(c) || !conditionOps(at.field).includes(c.op)) return null;
    const { field, link } = at;
    if (field.kind === 'person' && linked?.me)
      c = { ...c, value: list(c.value).map((v) => (v === ME ? linked.me! : v)) };
    if (!link) return (e) => holds(c, field, e, today);
    const denied = DENIED[c.op];
    const asked = denied ? { ...c, op: denied } : c;
    return (e) =>
      list(e.values[link.key]).some((id) => {
        const values = linked?.values?.(id);
        return values !== undefined && holds(asked, field, { id, values }, today);
      }) === !denied;
  };
  const some = (tests: (Test | null)[]) => tests.filter((t): t is Test => t !== null);
  const test = join(
    where.match,
    some(where.rules.map((r) => ('rules' in r ? join(r.match, some(r.rules.map(one))) : one(r)))),
  );
  return test ? entries.filter(test) : entries;
}

/** The place of a value in its field's order: an option by its rank, the rest by value. */
function rankOf(field: TableField, raw: unknown, names: Names): number | string | null {
  if (field.kind === 'checkbox') return raw === true ? 1 : 0;
  if (isEmpty(raw)) return null;
  if (field.kind === 'choice') {
    const at = (field.options ?? []).indexOf(list(raw)[0]!);
    return at < 0 ? (field.options ?? []).length : at;
  }
  if (field.kind === 'link' || field.kind === 'person')
    return list(raw)
      .map((id) => names[id] ?? '')
      .join(', ');
  if (field.kind === 'file') return list(raw).length;
  const cv = valueOf(field, raw);
  if (cv?.t === 'bool') return cv.v ? 1 : 0;
  return amount(cv) ?? String(raw);
}

/** The names of linked entries and of people, by id: links and persons sort and group by them. */
export type Names = Record<string, string>;

function compare(
  a: number | string | null,
  b: number | string | null,
  desc: boolean,
  locale?: string,
) {
  // Nothing comes last, whichever way the rest goes.
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  const order =
    typeof a === 'number' && typeof b === 'number'
      ? a - b
      : String(a).localeCompare(String(b), locale, { numeric: true, sensitivity: 'base' });
  return desc ? -order : order;
}

export interface ReadOptions {
  names?: Names;
  locale?: string;
}

/** The entries in the order asked; equal ones keep the order they came in. */
export function sortEntries<E extends TableEntry>(
  entries: E[],
  fields: TableField[],
  sort: SortKey[] | undefined,
  { names = {}, locale }: ReadOptions = {},
): E[] {
  const keys = (sort ?? []).flatMap((s) => {
    const field = fields.find((f) => f.key === s.field);
    return field ? [{ field, desc: s.desc === true }] : [];
  });
  if (!keys.length) return entries;
  return entries
    .map((entry) => ({
      entry,
      ranks: keys.map((k) => rankOf(k.field, entry.values[k.field.key], names)),
    }))
    .sort((a, b) => {
      for (const [i, k] of keys.entries()) {
        const order = compare(a.ranks[i]!, b.ranks[i]!, k.desc, locale);
        if (order) return order;
      }
      return 0;
    })
    .map((x) => x.entry);
}

/** The first day of the span a date falls in. */
export function stepStart(day: string, step: DateStep): string {
  switch (step) {
    case 'day':
      return day.slice(0, 10);
    case 'week':
      return monday(day);
    case 'month':
      return monthStart(day);
    case 'quarter':
      return `${day.slice(0, 4)}-${String(Math.floor((Number(day.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;
    case 'year':
      return `${day.slice(0, 4)}-01-01`;
  }
}

export interface Group<E> {
  field: string;
  /** For a date group: the span it covers. */
  by?: DateStep;
  /** The value shared by its entries: an option, a linked id, a span's first day; null when empty. */
  value: StoredValue | null;
  entries: E[];
  groups: Group<E>[];
}

/** Entries in groups, up to three levels. One with several options is in each of their groups. */
export function groupEntries<E extends TableEntry>(
  entries: E[],
  fields: TableField[],
  group: GroupKey[] | undefined,
  options: ReadOptions = {},
): Group<E>[] {
  const [key, ...rest] = (group ?? []).filter((g) => {
    const field = fields.find((f) => f.key === g.field);
    return field && canGroup(field);
  });
  if (!key) return [];
  const field = fields.find((f) => f.key === key.field)!;
  const made = new Map<string, Group<E> & { rank: number | string | null }>();
  const add = (value: StoredValue | null, rank: number | string | null, e: E, by?: DateStep) => {
    const id = JSON.stringify(value);
    let g = made.get(id);
    if (!g) {
      g = { field: field.key, ...(by ? { by } : {}), value, entries: [], groups: [], rank };
      made.set(id, g);
    }
    g.entries.push(e);
  };
  for (const e of entries) {
    const raw = e.values[field.key];
    if (field.kind === 'checkbox') add(raw === true, raw === true ? 1 : 0, e);
    else if (isEmpty(raw)) add(null, null, e);
    else if (['choice', 'link', 'person'].includes(field.kind))
      for (const v of new Set(list(raw))) add(v, rankOf(field, v, options.names ?? {}), e);
    else {
      const cv = valueOf(field, raw);
      if (cv?.t === 'date') {
        const by = key.by ?? 'month';
        const start = stepStart(cv.v, by);
        add(start, start, e, by);
      } else if (cv) add(storedOf(cv), amount(cv) ?? String(raw), e);
      else add(null, null, e);
    }
  }
  return [...made.values()]
    .sort((a, b) => compare(a.rank, b.rank, key.desc === true, options.locale))
    .map(({ rank: _rank, ...g }) => ({
      ...g,
      groups: groupEntries(g.entries, fields, rest, options),
    }));
}

/**
 * One summary over entries: a count, or an exact value. Null when it cannot be computed: nothing to
 * average, or amounts in several currencies.
 */
export function summarize(
  op: SummaryOp,
  field: TableField,
  entries: TableEntry[],
): StoredValue | null {
  const raws = entries.map((e) => e.values[field.key]);
  switch (op) {
    case 'filled':
      return raws.filter((v) => !isEmpty(v)).length;
    case 'empty':
      return raws.filter(isEmpty).length;
    case 'checked':
      return raws.filter((v) => v === true).length;
    case 'unique':
      return new Set(
        raws
          .flatMap((v) => (Array.isArray(v) ? v : isEmpty(v) ? [] : [v]))
          .map((v) => JSON.stringify(v)),
      ).size;
    default: {
      const cvs = raws.map((v) => valueOf(field, v));
      const money = cvs.some((v) => v?.t === 'money') || field.kind === 'money';
      const out = rollup(op, cvs, {
        kind: money ? 'money' : 'number',
        ...(field.currency ? { currency: field.currency } : {}),
      });
      return out ? storedOf(out) : null;
    }
  }
}

export type TableProblem = {
  code: 'unknown_field' | 'condition' | 'condition_value' | 'group' | 'summary' | 'stage' | 'cover';
  field: string;
};

/** What a saved setting asks that these fields cannot give, or null. */
export function tableProblem(
  fields: TableField[],
  settings: TableSettings,
  linked?: Linked,
): TableProblem | null {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const conditions = (settings.where?.rules ?? []).flatMap((r) => ('rules' in r ? r.rules : [r]));
  for (const c of conditions) {
    const field = fieldAt(fields, c.field, linked)?.field;
    if (!field) return { code: 'unknown_field', field: c.field };
    if (!conditionOps(field).includes(c.op)) return { code: 'condition', field: c.field };
    if (!isComplete(c)) return { code: 'condition_value', field: c.field };
    if (c.op === 'during' && !DATE_SPANS.includes(c.value as DateSpan))
      return { code: 'condition_value', field: c.field };
    if (
      field.kind === 'choice' &&
      (c.op === 'any' || c.op === 'none') &&
      list(c.value).some((v) => !(field.options ?? []).includes(v))
    )
      return { code: 'condition_value', field: c.field };
  }
  for (const key of [...(settings.sort ?? []).map((s) => s.field), ...(settings.columns ?? [])])
    if (!byKey.has(key)) return { code: 'unknown_field', field: key };
  for (const g of settings.group ?? []) {
    const field = byKey.get(g.field);
    if (!field) return { code: 'unknown_field', field: g.field };
    if (!canGroup(field)) return { code: 'group', field: g.field };
  }
  if (settings.stage !== undefined) {
    const field = byKey.get(settings.stage);
    if (!field) return { code: 'unknown_field', field: settings.stage };
    if (!canStage(field)) return { code: 'stage', field: settings.stage };
  }
  if (settings.cover) {
    const field = byKey.get(settings.cover);
    if (!field) return { code: 'unknown_field', field: settings.cover };
    if (!canCover(field)) return { code: 'cover', field: settings.cover };
  }
  for (const [key, op] of Object.entries(settings.summary ?? {})) {
    const field = byKey.get(key);
    if (!field) return { code: 'unknown_field', field: key };
    if (!summaryOps(field).includes(op)) return { code: 'summary', field: key };
  }
  return null;
}

/** What a view keeps in every collection it shows (specs 023, 026), read by kind of field. */
export interface KeptFilter {
  types?: string[] | undefined;
  open?: boolean | undefined;
  unsure?: boolean | undefined;
  when?: 'past' | 'today' | 'week' | 'future' | undefined;
}
interface FiledEntry extends TableEntry {
  typeId: string;
  provenance?: Record<string, { how: string }>;
}

/**
 * The entries a view keeps: some collections only; entries with a box left unticked; entries dated
 * in a window (`week` is the next seven days); entries with a value no person confirmed.
 */
export function keptEntries<E extends FiledEntry>(
  entries: E[],
  types: { id: string; fields: TableField[] }[],
  filter: KeptFilter,
  today: string,
): E[] {
  const byId = new Map(types.map((t) => [t.id, t.fields]));
  const span = filter.when === 'week' ? 'next7' : filter.when;
  return entries.filter((e) => {
    if (filter.types?.length && !filter.types.includes(e.typeId)) return false;
    const fields = byId.get(e.typeId);
    if (!fields) return false;
    if (
      filter.unsure &&
      !fields.some(
        (f) =>
          e.values[f.key] !== undefined &&
          ['read', 'deduced'].includes(e.provenance?.[f.key]?.how ?? ''),
      )
    )
      return false;
    if (filter.open) {
      const boxes = fields.filter((f) => f.kind === 'checkbox');
      if (!boxes.length || boxes.every((f) => e.values[f.key] === true)) return false;
    }
    return (
      !span ||
      fields.some(
        (f) => f.kind === 'date' && holds({ field: f.key, op: 'during', value: span }, f, e, today),
      )
    );
  });
}

/** The settings without what these fields no longer give: a field removed since is forgotten. */
export function pruneSettings(
  fields: TableField[],
  s: TableSettings,
  linked?: Linked,
): TableSettings {
  const has = (key: string) => fields.some((f) => f.key === key);
  const good = (c: Condition) =>
    tableProblem(fields, { where: { match: 'all', rules: [c] } }, linked) === null;
  const rules = (s.where?.rules ?? []).flatMap((r): WhereRule[] => {
    if (!('rules' in r)) return good(r) ? [r] : [];
    const kept = r.rules.filter(good);
    return kept.length ? [{ ...r, rules: kept }] : [];
  });
  const sort = (s.sort ?? []).filter((x) => has(x.field));
  const group = (s.group ?? []).filter((g) => tableProblem(fields, { group: [g] }) === null);
  const summary = Object.fromEntries(
    Object.entries(s.summary ?? {}).filter(
      ([key, op]) => tableProblem(fields, { summary: { [key]: op } }) === null,
    ),
  );
  const columns = (s.columns ?? []).filter(has);
  return {
    ...(rules.length ? { where: { match: s.where!.match, rules } } : {}),
    ...(sort.length ? { sort } : {}),
    ...(group.length ? { group } : {}),
    ...(Object.keys(summary).length ? { summary } : {}),
    ...(s.stage && tableProblem(fields, { stage: s.stage }) === null ? { stage: s.stage } : {}),
    ...(columns.length || s.columns?.length === 0 ? { columns } : {}),
    ...(s.cover === null || (s.cover && tableProblem(fields, { cover: s.cover }) === null)
      ? { cover: s.cover }
      : {}),
  };
}
