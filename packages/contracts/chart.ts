import { z } from 'zod';
import type { StoredValue } from './formula.ts';
import {
  canGroup,
  DATE_STEPS,
  dateOf,
  happenedOn,
  omit,
  stageOf,
  summaryOps,
  type DateStep,
  type TableEntry,
  type TableField,
} from './table.ts';
import { groupEntries, stepStart, summarize, valueOf, type ReadOptions } from './table-rows.ts';

/**
 * Charts (spec 042): one collection read as a figure, a line, columns, ranked bars, a grid of days or
 * progress to a target. One pure engine over the table's own, so a chart, a table and the AI give the
 * same number. Every rule reads a field's kind, never what the collection is about.
 */
export const CHART_FORMS = ['figure', 'line', 'columns', 'bars', 'days', 'progress'] as const;
export type ChartForm = (typeof CHART_FORMS)[number];
export const MEASURE_OPS = ['count', 'sum', 'avg', 'min', 'max'] as const;
export type MeasureOp = (typeof MEASURE_OPS)[number];

const Key = z.string().min(1).max(60);
/** Entries to come: how much, when, and every how many months when they come back. */
export const Planned = z.object({ type: z.uuid(), amount: Key, date: Key, every: Key.optional() });
export type Planned = z.infer<typeof Planned>;
export const ChartSettings = z.object({
  /** The collection it reads. */
  type: z.uuid(),
  form: z.enum(CHART_FORMS),
  /** What is measured: how many entries, or a figure of one field. */
  measure: z.object({ op: z.enum(MEASURE_OPS), field: Key.optional() }).default({ op: 'count' }),
  /** What it is spread over: a date by step, or any field that makes groups. */
  by: z.object({ field: Key, step: z.enum(DATE_STEPS).optional() }).optional(),
  /** For lines and columns: one line, or one layer, per value of this field. */
  split: Key.optional(),
  /** For progress: what to reach. */
  target: z.number().positive().max(1e12).optional(),
  /** The target is a ceiling: what matters is what is left under it (spec 138). */
  limit: z.boolean().optional(),
  /** For progress: what another collection will add before the span ends. */
  planned: Planned.optional(),
  /** For bars and columns: only what falls in the span of today, by the date it happened on. */
  during: z.enum(DATE_STEPS).optional(),
});
export type ChartSettings = z.infer<typeof ChartSettings>;

/** A measure: exact as stored, and as a number to draw. Null when it cannot be computed. */
export interface Measured {
  exact: StoredValue | null;
  n: number | null;
  ids: string[];
}
export interface ChartPoint extends Measured {
  /** An option, a linked id, a span's first day; null when empty. */
  value: StoredValue | null;
  by?: DateStep;
  /** How many values were gathered here (« the others »). */
  folded?: number;
  /** One per series, in their order; empty without a split. */
  parts: Measured[];
}
export interface ChartSeries {
  value: StoredValue | null;
  folded?: number;
}
export interface ChartData {
  form: ChartForm;
  total: Measured;
  points: ChartPoint[];
  series: ChartSeries[];
  /** Entries left out because they have no date to place them. */
  undated: string[];
  /** Entries left out because they come before what is drawn. */
  before: string[];
  /** Several currencies: no total can be true. */
  currencies: string[];
  /** The days a figure, a progress or a grid of days covers. */
  span?: { from: string; to: string; step: DateStep };
  /** The span before, stopped at the same day. */
  previous?: Measured & { from: string; to: string };
  target?: number;
  /** How much of the span has passed, from 0 to 1. */
  pace?: number;
}

/** The most bars, layers, columns and weeks drawn: beyond, a chart stops being readable. */
export const MAX_BARS = 12;
export const MAX_SERIES = 8;
export const MAX_COLUMNS = 60;
export const DAY_WEEKS = 26;

const isDate = (f: TableField | undefined) => f?.kind === 'date';
const canSplit = (f: TableField) =>
  ['choice', 'link', 'person'].includes(f.kind) ? !f.multiple : f.kind === 'checkbox';
const needsDate = (form: ChartForm) => form === 'line' || form === 'days';
const spread = (form: ChartForm) => ['line', 'columns', 'bars', 'days'].includes(form);
const adds = (op: MeasureOp) => op === 'count' || op === 'sum';

/** The operations a field may be measured by. */
export const measureOps = (field: TableField): MeasureOp[] =>
  summaryOps(field).includes('sum') ? ['sum', 'avg', 'min', 'max'] : [];
/** The fields a chart may spread over, for a form. */
export const chartBy = (form: ChartForm, fields: TableField[]): TableField[] =>
  form === 'bars' || form === 'columns'
    ? fields.filter((f) => canGroup(f) && f.key !== 'title')
    : fields.filter(isDate);
export const chartSplit = (fields: TableField[]) => fields.filter(canSplit);

export type ChartProblem = {
  code: 'unknown_field' | 'chart_measure' | 'chart_by' | 'chart_split' | 'chart_target';
  field: string;
};

/** What a chart asks that these fields cannot give, or null. */
export function chartProblem(fields: TableField[], c: ChartSettings): ChartProblem | null {
  const find = (key: string) => fields.find((f) => f.key === key);
  const { op, field } = c.measure;
  if (op !== 'count') {
    const measured = field === undefined ? undefined : find(field);
    if (field && !measured) return { code: 'unknown_field', field };
    if (!measured || !measureOps(measured).includes(op))
      return { code: 'chart_measure', field: field ?? op };
  }
  if (c.by) {
    const by = find(c.by.field);
    if (!by) return { code: 'unknown_field', field: c.by.field };
    if (!chartBy(c.form, fields).includes(by)) return { code: 'chart_by', field: c.by.field };
  } else if (spread(c.form)) return { code: 'chart_by', field: 'by' };
  if (c.split !== undefined) {
    const split = find(c.split);
    if (!split) return { code: 'unknown_field', field: c.split };
    // Layers are added up: only what adds up may be stacked.
    if (!canSplit(split) || !(c.form === 'line' || (c.form === 'columns' && adds(op))))
      return { code: 'chart_split', field: c.split };
  }
  if (c.form === 'progress' && c.target === undefined)
    return { code: 'chart_target', field: 'target' };
  return null;
}

/**
 * A good chart to start from, by form: the first amount or number added up, else a count; over the
 * collection's date by month, or its stages. Null when the fields cannot give that form.
 */
export function startingChart(
  type: { id: string; fields: TableField[] },
  form: ChartForm,
): ChartSettings | null {
  const measured = type.fields.find((f) => f.kind === 'money' || f.kind === 'number');
  const date = type.fields.find(isDate) && dateOf(type.fields);
  const group =
    stageOf(type.fields) ??
    type.fields.find(canSplit) ??
    type.fields.find((f) => f.kind === 'link');
  const measure =
    measured && form !== 'days'
      ? ({ op: 'sum', field: measured.key } as const)
      : ({ op: 'count' } as const);
  const over = date && ({ field: date.key, step: form === 'days' ? 'day' : 'month' } as const);
  if (needsDate(form) && !over) return null;
  const by =
    form === 'bars'
      ? group
        ? { field: group.key }
        : over
      : (over ?? (form === 'columns' && group ? { field: group.key } : undefined));
  if (spread(form) && !by) return null;
  return { type: type.id, form, measure, ...(by ? { by } : {}) };
}
/** The forms these fields can give. */
export const chartForms = (type: { id: string; fields: TableField[] }) =>
  CHART_FORMS.filter((form) => startingChart(type, form) !== null);

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (day: string) => new Date(`${day.slice(0, 10)}T00:00:00Z`);
const daysBetween = (a: string, b: string) => (utc(b).getTime() - utc(a).getTime()) / 86_400_000;
export const addDays = (day: string, n: number) =>
  iso(new Date(utc(day).getTime() + n * 86_400_000));
/** The first day of the span `n` steps away from the one that starts on `start`. */
export function addSteps(start: string, step: DateStep, n: number): string {
  if (step === 'day') return addDays(start, n);
  if (step === 'week') return addDays(start, 7 * n);
  const d = utc(start);
  const months = { month: 1, quarter: 3, year: 12 }[step] * n;
  return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1)));
}

/** A chart's figures. The entries given are those the view keeps; the settings hold (`chartProblem`). */
export function chartOf<E extends TableEntry>(
  c: ChartSettings,
  fields: TableField[],
  entries: E[],
  today: string,
  options: ReadOptions & {
    /** The days a dashboard covers (spec 088). A target and a grid of days keep their own. */
    period?: { from: string; to: string } | undefined;
  } = {},
): ChartData {
  const { period } = options;
  const when = c.during && !period ? happenedOn(fields) : null;
  if (when && c.during) {
    const from = stepStart(today, c.during);
    const to = addDays(addSteps(from, c.during, 1), -1);
    return chartDuring(omit(c, 'during'), fields, entries, today, options, when, { from, to });
  }
  if (period && c.form !== 'progress' && c.form !== 'days') {
    const by = fields.find((f) => f.key === c.by?.field);
    const date = by?.kind === 'date' ? by : happenedOn(fields);
    if (date) return chartDuring(c, fields, entries, today, options, date, period);
  }
  const field = fields.find((f) => f.key === c.measure.field);
  const { op } = c.measure;
  const measure = (list: E[]): Measured => {
    const exact = op === 'count' ? list.length : field ? summarize(op, field, list) : null;
    const n =
      typeof exact === 'number'
        ? exact
        : exact && typeof exact === 'object' && 'amount' in exact
          ? Number(exact.amount)
          : null;
    return { exact, n, ids: list.map((e) => e.id) };
  };
  const currencies = new Set(
    op === 'count' || !field
      ? []
      : entries.flatMap((e) => {
          const cv = valueOf(field, e.values[field.key]);
          return cv?.t === 'money' ? [cv.cur] : [];
        }),
  );
  const by = c.by && fields.find((f) => f.key === c.by!.field);
  const dayOf = (e: E) => {
    const cv = by ? valueOf(by, e.values[by.key]) : undefined;
    return cv?.t === 'date' ? cv.v.slice(0, 10) : null;
  };
  const dated = by?.kind === 'date';
  const step = c.by?.step ?? (c.form === 'days' ? 'day' : 'month');
  const base = {
    form: c.form,
    points: [],
    series: [],
    undated: dated ? entries.filter((e) => dayOf(e) === null).map((e) => e.id) : [],
    before: [],
    currencies: currencies.size > 1 ? [...currencies].sort() : [],
    ...(c.target === undefined ? {} : { target: c.target }),
  };
  const within = (from: string, to: string) =>
    entries.filter((e) => {
      const day = dayOf(e);
      return day !== null && day >= from && day <= to;
    });

  if (c.form === 'figure' || c.form === 'progress') {
    if (!dated) return { ...base, total: measure(entries) };
    const from = stepStart(today, step);
    const end = addDays(addSteps(from, step, 1), -1);
    if (c.form === 'progress') {
      const passed = daysBetween(from, today) + 1;
      return {
        ...base,
        total: measure(within(from, end)),
        span: { from, to: end, step },
        pace: passed / (daysBetween(from, end) + 1),
      };
    }
    // The span before is stopped at the same day: a month begun is not compared with a whole one.
    const first = addSteps(from, step, -1);
    const same = addDays(first, daysBetween(from, today));
    const last = addDays(from, -1);
    const to = same < last ? same : last;
    return {
      ...base,
      total: measure(within(from, today)),
      span: { from, to: today, step },
      previous: { ...measure(within(first, to)), from: first, to },
    };
  }

  if (c.form === 'days') {
    const week = stepStart(today, 'week');
    const from = addDays(week, -7 * (DAY_WEEKS - 1));
    const to = addDays(week, 6);
    const kept = within(from, to);
    return {
      ...base,
      total: measure(kept),
      span: { from, to, step: 'day' },
      before: entries.filter((e) => (dayOf(e) ?? from) < from).map((e) => e.id),
      points: groupEntries(kept, fields, [{ field: by!.key, by: 'day' }], options).map((g) => ({
        value: g.value,
        by: 'day' as const,
        ...measure(g.entries),
        parts: [],
      })),
    };
  }

  // Lines, columns and bars: entries by group, then each group by series.
  const drawn = dated ? entries.filter((e) => dayOf(e) !== null) : entries;
  const groups = groupEntries(drawn, fields, [{ field: by!.key, by: step }], options);
  let buckets: { value: StoredValue | null; by?: DateStep; entries: E[]; folded?: number }[] =
    groups.map((g) => ({ value: g.value, ...(g.by ? { by: g.by } : {}), entries: g.entries }));
  let before: string[] = [];
  if (c.form === 'bars') {
    const ranked = buckets
      .map((b) => ({ b, n: measure(b.entries).n }))
      .sort((x, y) => (y.n ?? -Infinity) - (x.n ?? -Infinity))
      .map((x) => x.b);
    buckets = fold(ranked, MAX_BARS);
  } else if (dated) {
    const byStart = new Map(buckets.map((b) => [String(b.value), b]));
    const starts = [...byStart.keys()].sort();
    const now = stepStart(today, step);
    if (starts.length) {
      const last = starts.at(-1)! > now ? starts.at(-1)! : now;
      const from = addSteps(last, step, 1 - MAX_COLUMNS);
      before = starts
        .filter((s) => s < from)
        .flatMap((s) => byStart.get(s)!.entries.map((e) => e.id));
      buckets = [];
      // Every span has its place, the empty ones too.
      for (let s = starts[0]! > from ? starts[0]! : from; s <= last; s = addSteps(s, step, 1))
        buckets.push(byStart.get(s) ?? { value: s, by: step, entries: [] });
    }
  } else {
    if (by!.kind === 'choice') {
      const held = new Map(buckets.map((b) => [b.value, b]));
      buckets = [
        ...(by!.options ?? []).map((o) => held.get(o) ?? { value: o, entries: [] }),
        ...buckets.filter((b) => !(by!.options ?? []).includes(String(b.value))),
      ];
    }
    buckets = fold(buckets, MAX_COLUMNS);
  }
  let series: { value: StoredValue | null; folded?: number; entries: E[] }[] = [];
  if (c.split !== undefined) {
    const parts = groupEntries(drawn, fields, [{ field: c.split }], options);
    if (parts.length > MAX_SERIES) {
      // The largest keep a colour of their own; they stay in their field's order.
      const big = new Set(
        [...parts]
          .sort((x, y) => (measure(y.entries).n ?? 0) - (measure(x.entries).n ?? 0))
          .slice(0, MAX_SERIES - 1),
      );
      const rest = parts.filter((p) => !big.has(p));
      series = [
        ...parts.filter((p) => big.has(p)),
        { value: null, folded: rest.length, entries: rest.flatMap((p) => p.entries) },
      ];
    } else series = parts;
  }
  const seriesOf = series.map((s) => new Set(s.entries.map((e) => e.id)));
  const kept = new Set(before);
  return {
    ...base,
    before,
    total: measure(before.length ? drawn.filter((e) => !kept.has(e.id)) : drawn),
    series: series.map(({ value, folded }) => ({ value, ...(folded ? { folded } : {}) })),
    points: buckets.map((b) => ({
      value: b.value,
      ...(b.by ? { by: b.by } : {}),
      ...(b.folded ? { folded: b.folded } : {}),
      ...measure(b.entries),
      parts: seriesOf.map((ids) => measure(b.entries.filter((e) => ids.has(e.id)))),
    })),
  };
}

/** A chart over the days asked: a figure is compared with as many days before; a line shows them all. */
function chartDuring<E extends TableEntry>(
  c: ChartSettings,
  fields: TableField[],
  entries: E[],
  today: string,
  options: ReadOptions,
  date: TableField,
  { from, to }: { from: string; to: string },
): ChartData {
  const during = (a: string, b: string) =>
    entries.filter((e) => {
      const cv = valueOf(date, e.values[date.key]);
      return cv?.t === 'date' && cv.v.slice(0, 10) >= a && cv.v.slice(0, 10) <= b;
    });
  const plain: ReadOptions = {
    ...(options.names ? { names: options.names } : {}),
    ...(options.locale ? { locale: options.locale } : {}),
  };
  const kept = during(from, to);
  if (c.form !== 'figure') {
    const data = chartOf(c, fields, kept, today, plain);
    const step = c.by?.step ?? 'month';
    if (c.by?.field !== date.key || !data.points.length) return data;
    // From the first day asked, even when nothing happened yet.
    const empty: Measured = { ...chartOf(whole(c), fields, [], today).total, ids: [] };
    const first = [];
    for (let s = stepStart(from, step); s < String(data.points[0]!.value); s = addSteps(s, step, 1))
      first.push({ value: s, by: step, ...empty, parts: data.series.map(() => empty) });
    return { ...data, points: [...first, ...data.points].slice(-MAX_COLUMNS) };
  }
  const length = daysBetween(from, to) + 1;
  const last = addDays(from, -1);
  const first = addDays(from, -length);
  return {
    ...chartOf(whole(c), fields, kept, today, plain),
    span: { from, to, step: 'day' },
    previous: {
      ...chartOf(whole(c), fields, during(first, last), today, plain).total,
      from: first,
      to: last,
    },
  };
}
/** The same measure as one figure over all the entries given. */
const whole = (c: ChartSettings): ChartSettings => ({
  type: c.type,
  form: 'figure',
  measure: c.measure,
});

/** The first groups, and what is left gathered into one; an entry in several of them counts once. */
function fold<E extends TableEntry>(
  list: { value: StoredValue | null; by?: DateStep; entries: E[]; folded?: number }[],
  most: number,
) {
  if (list.length <= most) return list;
  const rest = list.slice(most - 1);
  return [
    ...list.slice(0, most - 1),
    { value: null, folded: rest.length, entries: [...new Set(rest.flatMap((b) => b.entries))] },
  ];
}

/** Round values for an axis, zero always among them. */
export function ticksOf(low: number, high: number, about = 4): number[] {
  const min = Math.min(0, low);
  const max = Math.max(0, high);
  if (min === max) return [0, 1];
  const raw = (max - min) / about;
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = [1, 2, 2.5, 5, 10].map((k) => k * power).find((k) => k >= raw - 1e-9)!;
  const out: number[] = [];
  for (let i = Math.floor(min / unit + 1e-9); i * unit < max + unit - 1e-9; i++)
    out.push(Number((i * unit).toPrecision(12)));
  return out;
}
