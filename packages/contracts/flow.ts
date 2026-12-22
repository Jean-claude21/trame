import { z } from 'zod';
import { addDays } from './chart.ts';
import type { TableField } from './table.ts';

/**
 * Two ways to follow entries (spec 044): a feed reads their long texts one under the other, a timeline
 * lays them over time. Both work out what they need from the fields.
 */

/** What a feed shows of an entry: its text, the page it comes from, its picture. */
export function feedFields<F extends TableField>(
  fields: F[],
): { text: F | null; link: F | null; image: F | null } {
  const texts = fields.filter((f) => f.kind === 'text' && f.key !== 'title');
  return {
    text: texts.find((f) => f.long) ?? null,
    link: texts.find((f) => f.format === 'url') ?? null,
    image: fields.find((f) => f.kind === 'file') ?? null,
  };
}

/** The dates that lay an entry over time: from its start to its end. */
export const Span = z.object({
  start: z.string().min(1).max(60),
  end: z.string().min(1).max(60).optional(),
});
export type Span = z.infer<typeof Span>;
export const Spans = z.record(z.uuid(), Span);

export function spanProblem(
  fields: TableField[],
  span: Span,
): { code: 'unknown_field' | 'span_date'; field: string } | null {
  for (const key of [span.start, ...(span.end ? [span.end] : [])]) {
    const field = fields.find((f) => f.key === key);
    if (!field) return { code: 'unknown_field', field: key };
    if (field.kind !== 'date') return { code: 'span_date', field: key };
  }
  return null;
}

/**
 * The dates of a collection on a timeline: those chosen while they still exist, else its first date
 * that is no deadline, up to the date that has its own end, else to the next date.
 */
export function spanDates(fields: TableField[], saved?: Span): Span | null {
  if (saved && !spanProblem(fields, saved)) return saved;
  const dates = fields.filter((f) => f.kind === 'date');
  const start = dates.find((f) => !f.deadline) ?? dates[0];
  if (!start) return null;
  if (start.end) return { start: start.key };
  const others = dates.filter((f) => f !== start);
  const end = others.find((f) => f.deadline) ?? others[0];
  return { start: start.key, ...(end ? { end: end.key } : {}) };
}

export interface Bar {
  from: string;
  to: string;
}
const moments = (value: unknown) =>
  typeof value === 'string' && value ? (value.split('/') as [string, string?]) : null;

/** The days an entry covers, both included; null without any date. An end before its start is that day. */
export function barOf(values: Record<string, unknown>, span: Span): Bar | null {
  const a = moments(values[span.start]);
  const b = span.end ? moments(values[span.end]) : null;
  const from = (a ?? b)?.[0].slice(0, 10);
  if (!from) return null;
  const to = (b ? (b[1] ?? b[0]) : (a?.[1] ?? a![0])).slice(0, 10);
  return { from, to: to < from ? from : to };
}

/** The ends of a bar that may be drawn out: each needs a date of its own. */
export function barEdges(
  values: Record<string, unknown>,
  span: Span,
  fields: TableField[],
): { start: boolean; end: boolean } {
  const own = Boolean(fields.find((f) => f.key === span.start)?.end) && !span.end;
  const both = own ? Boolean(moments(values[span.start])) : Boolean(values[span.start]);
  return {
    start: both && (own || Boolean(values[span.end ?? ''])),
    end: both && (own || !!span.end),
  };
}

const shift = (moment: string, days: number) =>
  addDays(moment.slice(0, 10), days) + moment.slice(10);

/**
 * What to write when a bar moves by some days, whole or by one end. An end never passes the other, and
 * the hours stay. Null when nothing changes.
 */
export function moveBar(
  values: Record<string, unknown>,
  span: Span,
  part: 'all' | 'start' | 'end',
  days: number,
): Record<string, string> | null {
  const bar = barOf(values, span);
  if (!bar || !days) return null;
  const length = Math.round((Date.parse(bar.to) - Date.parse(bar.from)) / 864e5);
  const n =
    part === 'start' ? Math.min(days, length) : part === 'end' ? Math.max(days, -length) : days;
  if (!n) return null;
  const out: Record<string, string> = {};
  const a = moments(values[span.start]);
  if (span.end && span.end !== span.start) {
    const b = moments(values[span.end]);
    const move = (at: [string, string?]) => at.map((x) => shift(x!, n)).join('/');
    if (a && part !== 'end') out[span.start] = move(a);
    if (b && part !== 'start') out[span.end] = move(b);
    // No end yet: drawing it out gives one.
    if (!b && part === 'end') out[span.end] = addDays(bar.to, n);
  } else if (a) {
    const [from, to] = [a[0], a[1] ?? (part === 'all' ? undefined : a[0])];
    const next = [part === 'end' ? from : shift(from, n)];
    if (to) next.push(part === 'start' ? to : shift(to, n));
    out[span.start] = next[1] && next[1] !== next[0] ? next.join('/') : next[0]!;
  }
  return Object.keys(out).length ? out : null;
}

export const TIMELINE_SCALES = ['month', 'quarter', 'year'] as const;
export type TimelineScale = (typeof TIMELINE_SCALES)[number];
/** The days a timeline shows: the month, the quarter (three months from this one) or the year. */
export function timelineRange(anchor: string, scale: TimelineScale): Bar {
  const [y, mo] = [Number(anchor.slice(0, 4)), Number(anchor.slice(5, 7)) - 1];
  const first = (year: number, month: number) =>
    new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  const [from, months] =
    scale === 'year' ? [first(y, 0), 12] : [first(y, mo), scale === 'month' ? 1 : 3];
  const start = Number(from.slice(5, 7)) - 1;
  return { from, to: addDays(first(y, start + months), -1) };
}
export const daysIn = ({ from, to }: Bar) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
/** Where a bar sits in what is shown, in shares of its width; null when it falls outside. */
export function barPlace(bar: Bar, range: Bar): { left: number; width: number } | null {
  if (bar.to < range.from || bar.from > range.to) return null;
  const total = daysIn(range);
  const from = bar.from < range.from ? range.from : bar.from;
  const to = bar.to > range.to ? range.to : bar.to;
  return {
    left: (daysIn({ from: range.from, to: from }) - 1) / total,
    width: daysIn({ from, to }) / total,
  };
}
