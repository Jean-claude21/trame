import { getLocale } from '@/paraglide/runtime.js';
import type { CalendarMode, Field, Entry, Type } from '@/shared/data/shapes.ts';
import { titleOf } from '@/shared/words/format.ts';
import {
  atNoon,
  monday,
  addDays,
  iso,
  clock,
  minutesOf,
  ends,
  timed,
} from '@/shared/words/time.ts';
import * as m from '@/paraglide/messages.js';

/** An event read from the person's own calendar: shown, never written (spec 017). */
export interface OuterEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  link: string | null;
  place?: string;
  /** Where it is joined on video. */
  meet?: string;
  guests?: { email: string; name?: string; answer: 'yes' | 'no' | 'maybe' | 'waiting' }[];
  /** Which of the person's calendars it is in, and the colour it has there (spec 076). */
  calendar?: string;
  color?: string;
}

/** Things of the whole day shown at once: the hours stay in sight. */
export const DAY_FIRST = 4;
export const MODES: CalendarMode[] = ['day', 'week', 'month', 'list'];
export const MODE_NAME: Record<CalendarMode, () => string> = {
  day: m.cal_day,
  week: m.agenda_week,
  month: m.agenda_month,
  list: m.cal_list,
};
/** One hour of the grid, in pixels; the grid runs from 00:00 to 24:00. */
export const HOUR = 48;
export const SNAP = 15;
/** What the list reads of the outer calendar and the routines; its entries have no end. */
const LIST_DAYS = 60;
/** How many days of the list show at first, and how many more each time. */
export const LIST_SLICE = 60;

export type DateField = Extract<Field, { kind: 'date' }>;
export interface Item {
  key: string;
  start: string;
  end: string | null;
  title: string;
  deadline: boolean;
  entry?: Entry;
  field?: DateField;
  outer?: OuterEvent;
  /** A routine's run (spec 025): shown where it happens, opened in Settings › Routines. */
  mark?: boolean;
  /** Its app's colour, or its calendar's. */
  color?: string | undefined;
}

/** A routine's run on the calendar: when, and the sentence that says what it does. */
export interface RoutineMark {
  key: string;
  at: string;
  title: string;
}

const locale = () => (getLocale() === 'fr' ? 'fr-FR' : 'en-GB');
export const label = (day: string, options: Intl.DateTimeFormatOptions) =>
  atNoon(day).toLocaleDateString(locale(), options);

/** The days a mode shows around `anchor`. */
export function rangeOf(mode: CalendarMode, anchor: string): string[] {
  if (mode === 'day') return [anchor];
  if (mode === 'week') {
    const first = monday(anchor);
    return Array.from({ length: 7 }, (_, i) => addDays(first, i));
  }
  if (mode === 'list') return Array.from({ length: LIST_DAYS }, (_, i) => addDays(anchor, i));
  const a = atNoon(anchor);
  const start = iso(new Date(a.getFullYear(), a.getMonth(), 1, 12));
  const last = iso(new Date(a.getFullYear(), a.getMonth() + 1, 0, 12));
  const days: string[] = [];
  for (let d = monday(start); d <= last || days.length % 7; d = addDays(d, 1)) days.push(d);
  return days;
}

/** Every date of every entry, then the outer events, as items of the calendar. */
export function itemsOf(
  entries: Entry[],
  types: Type[],
  events: OuterEvent[],
  marks: RoutineMark[],
  /** The colour of each app, by its id. */
  colors: Map<string, string>,
): Item[] {
  const out: Item[] = [];
  for (const r of marks)
    out.push({
      key: `routine:${r.key}`,
      start: r.at,
      // A run has no length: it takes the smallest block, within its day.
      end: `${r.at.slice(0, 11)}${clock(Math.min(minutesOf(r.at) + 20, 24 * 60 - 1))}`,
      title: r.title,
      deadline: false,
      mark: true,
    });
  for (const entry of entries) {
    const type = types.find((t) => t.id === entry.typeId);
    for (const field of type?.fields ?? []) {
      const value = entry.values[field.key];
      if (field.kind !== 'date' || typeof value !== 'string' || !value) continue;
      const { start, end } = ends(value);
      out.push({
        key: `${entry.id}:${field.key}`,
        start,
        end,
        title: titleOf(entry),
        deadline: field.deadline,
        entry,
        field,
        color: type?.appId ? colors.get(type.appId) : undefined,
      });
    }
  }
  for (const e of events)
    out.push({
      key: `outer:${e.id}`,
      start: e.allDay ? e.start.slice(0, 10) : e.start.slice(0, 16),
      // A whole day from the outer calendar ends the day before its end date (Google's rule).
      end: e.allDay ? addDays(e.end.slice(0, 10), -1) : e.end.slice(0, 16),
      title: e.title || m.agenda_untitled(),
      deadline: false,
      outer: e,
      color: e.color,
    });
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/** When it is, in words: its day, then its hours or its last day. */
export function whenOf({ start, end }: Item): string {
  const long: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' };
  const [day, last] = [start.slice(0, 10), (end ?? start).slice(0, 10)];
  const hour = (at: string) => (timed(at) ? `, ${at.slice(11, 16)}` : '');
  const first = `${label(day, long)}${hour(start)}`;
  if (!end || end === start) return first;
  return day === last
    ? `${first}–${end.slice(11, 16)}`
    : `${first} – ${label(last, long)}${hour(end)}`;
}

/** Whether an item covers a day: its start day, or every day up to its end. */
export const covers = (item: Item, day: string) =>
  item.start.slice(0, 10) === day ||
  (item.end !== null && item.start.slice(0, 10) < day && item.end.slice(0, 10) >= day);

/** Items with an hour that start on a day, in lanes so that none hides another. */
export function lanesOf(
  items: Item[],
): { item: Item; top: number; height: number; lane: number; of: number }[] {
  const placed = items.map((item) => {
    const from = minutesOf(item.start);
    const sameDay =
      item.end && timed(item.end) && item.end.slice(0, 10) === item.start.slice(0, 10);
    const to = sameDay ? Math.max(minutesOf(item.end!), from + 20) : Math.min(from + 60, 24 * 60);
    return { item, from, to, lane: 0 };
  });
  const lanes: number[] = [];
  for (const p of placed) {
    let lane = lanes.findIndex((end) => end <= p.from);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = p.to;
    p.lane = lane;
  }
  const of = Math.max(1, lanes.length);
  return placed.map((p) => ({
    item: p.item,
    top: (p.from / 60) * HOUR,
    height: Math.max(((p.to - p.from) / 60) * HOUR, 22),
    lane: p.lane,
    of,
  }));
}
