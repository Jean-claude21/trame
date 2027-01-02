/**
 * Days and moments as the console reads them (spec 022, 023). A date value is `YYYY-MM-DD`,
 * `YYYY-MM-DDTHH:MM`, or `start/end`; every moment is local time, as the person typed it.
 */

const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

/** A calendar day as YYYY-MM-DD, in local time. */
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** A moment as YYYY-MM-DDTHH:MM, in local time. */
export const isoMoment = (d: Date) => `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const atNoon = (day: string) => new Date(`${day}T12:00:00`);
export const addDays = (day: string, n: number) => iso(new Date(atNoon(day).getTime() + n * DAY));
/** The Monday of the week of `day`. */
export const monday = (day: string) => addDays(day, -((atNoon(day).getDay() + 6) % 7));

/** A value's two ends; an end is null when the value has none. */
export function ends(value: string): { start: string; end: string | null } {
  const [start = '', end] = value.split('/');
  return { start, end: end || null };
}

/** Whether a moment carries an hour. */
export const timed = (moment: string) => moment.length > 10;

/** Minutes since midnight of a moment with an hour. */
export const minutesOf = (moment: string) =>
  Number(moment.slice(11, 13)) * 60 + Number(moment.slice(14, 16));

/** HH:MM from minutes since midnight. */
export const clock = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

/**
 * The same value moved to start on `day` (and at `at` minutes when it carries an hour): an end
 * moves with it, so the length is kept.
 */
export function moveValue(value: string, day: string, at?: number): string {
  const { start, end } = ends(value);
  const from = timed(start) ? new Date(start) : atNoon(start);
  const to = timed(start) ? new Date(`${day}T${clock(at ?? minutesOf(start))}`) : atNoon(day);
  const shift = (moment: string) => {
    const d = new Date(
      (timed(moment) ? new Date(moment) : atNoon(moment)).getTime() +
        (to.getTime() - from.getTime()),
    );
    return timed(moment) ? isoMoment(d) : iso(d);
  };
  return end ? `${shift(start)}/${shift(end)}` : shift(start);
}

/**
 * A new value for a date field, from a day and maybe a moment of that day: a field without an hour
 * keeps the day; a field with an end gets one hour.
 */
export function valueAt(
  field: { time?: boolean; end?: boolean },
  day: string,
  at: number | null,
): string {
  if (!field.time) return day;
  const start = `${day}T${clock(at ?? 9 * 60)}`;
  if (!field.end) return start;
  return `${start}/${isoMoment(new Date(new Date(start).getTime() + 3_600_000))}`;
}
