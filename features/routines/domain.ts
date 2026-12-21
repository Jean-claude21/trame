import { z } from 'zod';

/** Days of the week, Monday first (0) as in the console. */
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

const Hour = z.int().min(0).max(23);

/**
 * When a routine wakes. Times are whole hours: Trame's clock ticks on the hour at most (REGLES §2),
 * so the database sleeps between two runs.
 */
export const RoutineWhen = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('daily'), hour: Hour }),
  z.object({ kind: z.literal('weekly'), day: z.int().min(0).max(6), hour: Hour }),
  /** Each day at `hour`, the entries of `type` whose date `field` falls `days` days ahead. */
  z.object({
    kind: z.literal('deadline'),
    type: z.uuid(),
    field: z.string().min(1).max(60),
    days: z.array(z.int().min(0).max(400)).min(1).max(4),
    hour: Hour,
  }),
]);
export type RoutineWhen = z.infer<typeof RoutineWhen>;

/**
 * What it does: a reminder in the person's words; a skill of the space, which the person's
 * assistant reads and follows (spec 024); or an agent asked to act, with a skill if one says how.
 */
export const RoutineWhat = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('remind'), text: z.string().trim().min(1).max(400) }),
  z.object({
    kind: z.literal('skill'),
    skill: z.uuid(),
    text: z.string().trim().max(400).optional(),
  }),
  /** Asks an agent of the space (spec 016): its wake address gets a number, never the words. */
  z.object({
    kind: z.literal('agent'),
    agent: z.uuid(),
    text: z.string().trim().min(1).max(400),
    skill: z.uuid().optional(),
  }),
]);

/**
 * Trame runs no assistant of its own: a skill is followed by the person's assistant (their chat) or
 * by an agent, never sent as an e-mail or a phone message.
 */
export const skillNeedsAssistant = (what: RoutineWhat, where: string) =>
  what.kind === 'skill' && where !== 'chat';
export type RoutineWhat = z.infer<typeof RoutineWhat>;

/**
 * Where it goes: an e-mail, the person's chat (their AI says it on its next `find`), or their
 * linked phone (Telegram, spec 015).
 */
export const CHANNELS = ['email', 'chat', 'messenger'] as const;
export type Channel = (typeof CHANNELS)[number];

const TimeZone = z
  .string()
  .min(1)
  .max(60)
  .refine((zone) => validTimeZone(zone), 'unknown time zone');

export const RoutineInput = z.object({
  when: RoutineWhen,
  what: RoutineWhat,
  where: z.enum(CHANNELS),
  timeZone: TimeZone.default('Europe/Paris'),
  paused: z.boolean().default(false),
});
export type RoutineInput = z.input<typeof RoutineInput>;

/**
 * What `routine.update` may change: only the keys given, never a default (a pause must not reset
 * the time zone, a new text must not resume a paused routine).
 */
export const RoutinePatch = z
  .object({
    when: RoutineWhen,
    what: RoutineWhat,
    where: z.enum(CHANNELS),
    timeZone: TimeZone,
    paused: z.boolean(),
  })
  .partial();

export function validTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The wall clock of `instant` in `timeZone`. */
export function wallClock(instant: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(instant)
      .map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** The instant a wall clock (date and whole hour) shows in `timeZone`. */
export function instantOf(
  date: { year: number; month: number; day: number },
  hour: number,
  timeZone: string,
): Date {
  const wanted = Date.UTC(date.year, date.month - 1, date.day, hour);
  let guess = wanted;
  // Two passes settle the offset, also on the day it changes.
  for (let pass = 0; pass < 2; pass += 1) {
    const seen = wallClock(new Date(guess), timeZone);
    const shown = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute);
    guess += wanted - shown;
  }
  return new Date(guess);
}

/** Monday 0 … Sunday 6, of a calendar date. */
export function weekdayOf(date: { year: number; month: number; day: number }): number {
  return (new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay() + 6) % 7;
}

/** A calendar date `days` after another (dates as YYYY-MM-DD parts). */
export function addDays(date: { year: number; month: number; day: number }, days: number) {
  const moved = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return { year: moved.getUTCFullYear(), month: moved.getUTCMonth() + 1, day: moved.getUTCDate() };
}

export const isoDate = (date: { year: number; month: number; day: number }) =>
  `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;

/** The first time the routine wakes strictly after `after`. */
export function nextRun(when: RoutineWhen, timeZone: string, after: Date): Date {
  const today = wallClock(after, timeZone);
  for (let ahead = 0; ahead <= 8; ahead += 1) {
    const date = addDays(today, ahead);
    if (when.kind === 'weekly' && weekdayOf(date) !== when.day) continue;
    const at = instantOf(date, when.hour, timeZone);
    if (at.getTime() > after.getTime()) return at;
  }
  throw new Error('no next run within eight days');
}

/** The dates a deadline routine looks for when it runs on `today` (its local date). */
export function deadlineDates(
  when: Extract<RoutineWhen, { kind: 'deadline' }>,
  today: { year: number; month: number; day: number },
): string[] {
  return [...new Set(when.days)].sort((a, b) => a - b).map((d) => isoDate(addDays(today, d)));
}
