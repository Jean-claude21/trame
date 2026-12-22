import { wakesOn } from '@trame/contracts';
import { z } from 'zod';

/** Days of the week, Monday first (0) as in the console. */
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

const Hour = z.int().min(0).max(23);
/** Minutes came with spec 025; a routine saved before has none and wakes on the hour. */
const Minute = z.int().min(0).max(59).default(0);

/**
 * When a routine wakes, at the hour and minute the person chose (spec 025, D-026). The clock is
 * computed: it sleeps until the earliest wake-up, so the database is touched only when one is due.
 */
export const RoutineWhen = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('daily'), hour: Hour, minute: Minute }),
  z.object({ kind: z.literal('weekly'), day: z.int().min(0).max(6), hour: Hour, minute: Minute }),
  /** Each month on `day`, the last one of a shorter month; `months` keeps some months only. */
  z.object({
    kind: z.literal('monthly'),
    day: z.int().min(1).max(31),
    months: z.array(z.int().min(1).max(12)).min(1).max(12).optional(),
    hour: Hour,
    minute: Minute,
  }),
  /** Each day at `hour`, the entries of `type` whose date `field` falls `days` days ahead. */
  z.object({
    kind: z.literal('deadline'),
    type: z.uuid(),
    field: z.string().min(1).max(60),
    days: z.array(z.int().min(0).max(400)).min(1).max(4),
    hour: Hour,
    minute: Minute,
  }),
]);
export type RoutineWhen = z.infer<typeof RoutineWhen>;
/** A schedule as written, the minute left out meaning on the hour. */
export type RoutineWhenInput = z.input<typeof RoutineWhen>;

/**
 * What it does: a reminder in the person's words; a skill of the space, which the person's
 * assistant reads and follows (spec 024); an agent asked to act, with a skill if one says how; or
 * an entry written from a template of its collection (spec 037), with no assistant at all.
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
  z.object({
    kind: z.literal('create'),
    type: z.uuid(),
    template: z.string().min(1).max(40),
  }),
]);

/**
 * Trame runs no assistant of its own: a skill is followed by the person's assistant (their chat) or
 * by an agent, never sent as an e-mail or a phone message.
 */
export const skillNeedsAssistant = (what: RoutineWhat, where: string) =>
  what.kind === 'skill' && where !== 'chat';
/** The chat holds what an assistant must follow: a reminder left there would reach nobody (038). */
export const reminderInChat = (what: RoutineWhat, where: string) =>
  what.kind === 'remind' && where === 'chat';
export type RoutineWhat = z.infer<typeof RoutineWhat>;

/**
 * Where it goes: an e-mail, the person's devices (spec 038), their linked phone (Telegram, spec 015)
 * or, for a skill only, their chat (their assistant follows it on its next `find`). What a routine writes stays in the space: nothing is sent.
 */
export const CHANNELS = ['email', 'device', 'messenger', 'chat', 'space'] as const;
export type Channel = (typeof CHANNELS)[number];

const TimeZone = z
  .string()
  .min(1)
  .max(60)
  .refine((zone) => validTimeZone(zone), 'unknown time zone');

export const RoutineInput = z.object({
  when: RoutineWhen,
  what: RoutineWhat,
  /** Left out only when the routine writes in the space. */
  where: z.enum(CHANNELS).optional(),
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

/** Where a routine speaks: in the space when it writes there, and only then; null when it is wrong. */
export function channelOf(what: RoutineWhat, where: Channel | undefined): Channel | null {
  if (what.kind === 'create') return 'space';
  return where && where !== 'space' ? where : null;
}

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

/** The instant a wall clock (date, hour and minute) shows in `timeZone`. */
export function instantOf(
  date: { year: number; month: number; day: number },
  hour: number,
  timeZone: string,
  minute = 0,
): Date {
  const wanted = Date.UTC(date.year, date.month - 1, date.day, hour, minute);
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
export function nextRun(when: RoutineWhenInput, timeZone: string, after: Date): Date {
  const today = wallClock(after, timeZone);
  // One month of the year is at most a year and a day away.
  for (let ahead = 0; ahead <= 367; ahead += 1) {
    const date = addDays(today, ahead);
    if (!wakesOn(when, isoDate(date))) continue;
    const at = instantOf(date, when.hour, timeZone, when.minute ?? 0);
    if (at.getTime() > after.getTime()) return at;
  }
  throw new Error('no next run within a year');
}

/** The dates a deadline routine looks for when it runs on `today` (its local date). */
export function deadlineDates(
  when: { days: number[] },
  today: { year: number; month: number; day: number },
): string[] {
  return [...new Set(when.days)].sort((a, b) => a - b).map((d) => isoDate(addDays(today, d)));
}
