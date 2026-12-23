/**
 * How an entry's date and an event say the same thing (spec 050). A date is kept as Trame keeps it:
 * `2027-01-12`, `2027-01-12T09:00`, or two of them around a `/` (both days included).
 */
export interface Dated {
  title: string;
  when: string;
}
/** A date as the calendar's service wants it: an end left out of the event, days or local times. */
export interface Span {
  start: string;
  end: string;
  allDay: boolean;
}

const MINUTE = 60_000;
const local = (ms: number) => new Date(ms).toISOString().slice(0, 16);
const at = (value: string) => Date.parse(value.length === 10 ? `${value}T00:00Z` : `${value}Z`);
const nextDay = (day: string, by = 1) => local(at(day) + by * 86_400_000).slice(0, 10);

const HOUR = 60 * MINUTE;
const midnight = (value: string) => value.length === 10 || value.endsWith('T00:00');

/**
 * One hour when the entry gives no end; a whole day ends the day after, as calendars count. A field
 * with hours keeps a day alone at midnight: it is a whole day too.
 */
export function spanOfWhen(when: string): Span {
  const [start = '', said] = when.split('/');
  const end = said || undefined;
  if (midnight(start) && (!end || midnight(end)))
    return {
      start: start.slice(0, 10),
      end: nextDay((end ?? start).slice(0, 10)),
      allDay: true,
    };
  const from = start.length === 10 ? `${start}T00:00` : start;
  return { start: from, end: end && end > from ? end : local(at(from) + HOUR), allDay: false };
}

/** The entry's date an event says, in what the field can hold: a day only, or without an end. */
export function whenOfSpan(
  span: Span,
  field: { time?: boolean | undefined; end?: boolean | undefined },
): string {
  const day = (value: string) => (field.time ? `${value}T00:00` : value);
  if (span.allDay || !field.time) {
    const start = span.start.slice(0, 10);
    const last = span.allDay ? nextDay(span.end.slice(0, 10), -1) : span.end.slice(0, 10);
    return field.end && last > start ? `${day(start)}/${day(last)}` : day(start);
  }
  const start = span.start.slice(0, 16);
  const end = span.end.slice(0, 16);
  // One hour is what an entry without an end already means.
  return !field.end || end <= start || at(end) - at(start) === HOUR ? start : `${start}/${end}`;
}

/** What two states are compared by. */
export const stampOf = (d: Dated) => `${d.when}|${d.title.trim()}`;

export type Move = 'none' | 'write' | 'read';
/**
 * Which side speaks: the one that changed since they last agreed; when both did, the last one touched.
 */
export function moveOf(
  before: { entry: string; event: string },
  now: { entry: string; event: string | null; entryAt: number; eventAt: number },
): Move {
  const entry = now.entry !== before.entry;
  const event = now.event !== null && now.event !== before.event;
  if (entry && event) return now.eventAt > now.entryAt ? 'read' : 'write';
  return entry ? 'write' : event ? 'read' : 'none';
}
