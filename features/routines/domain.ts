import {
  clocksOf,
  Condition,
  settleWays,
  wakesOn,
  Where as Conditions,
  type TableField,
} from '@trame/contracts';
import { z } from 'zod';

/** Days of the week, Monday first (0) as in the console. */
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

const Hour = z.int().min(0).max(23);
/** Minutes came with spec 025; a routine saved before has none and wakes on the hour. */
const Minute = z.int().min(0).max(59).default(0);

/** Other hours of the same days (spec 083); the first stays apart, as every routine before has it. */
const More = z
  .array(z.object({ hour: Hour, minute: Minute }))
  .max(5)
  .optional();

const Clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
/** Where one moment speaks, when it is not where the others do. */
const SENT = ['email', 'device', 'messenger'] as const;
const MomentWhere = z
  .union([z.enum(SENT), z.array(z.enum(SENT)).min(1).max(6)])
  .transform((where) => settleWays(where, SENT))
  .optional();
const Moment = z.union([
  z.strictObject({
    at: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/)
      .refine((at) => z.iso.date().safeParse(at.slice(0, 10)).success),
    where: MomentWhere,
  }),
  z.strictObject({
    before: z.int().min(0).max(1000),
    unit: z.enum(['minute', 'hour', 'day', 'week']),
    time: Clock.optional(),
    where: MomentWhere,
  }),
]);

/**
 * When a routine wakes, at the hour and minute the person chose (spec 025, D-026). The clock is
 * computed: it sleeps until the earliest wake-up, so the database is touched only when one is due.
 */
export const RoutineWhen = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('daily'), hour: Hour, minute: Minute, more: More }),
  z.object({
    kind: z.literal('weekly'),
    day: z.int().min(0).max(6),
    hour: Hour,
    minute: Minute,
    more: More,
  }),
  /** Each month on `day`, the last one of a shorter month; `months` keeps some months only. */
  z.object({
    kind: z.literal('monthly'),
    day: z.int().min(1).max(31),
    months: z.array(z.int().min(1).max(12)).min(1).max(12).optional(),
    hour: Hour,
    minute: Minute,
    more: More,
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
  /**
   * Exact moments (spec 047): at a date and hour, or a time before a date: the one of `entry`, or of
   * each entry of `type`. Each may go its own way; `again` insists until the routine is paused.
   */
  z.object({
    kind: z.literal('moments'),
    entry: z.uuid().optional(),
    type: z.uuid().optional(),
    field: z.string().min(1).max(60).optional(),
    moments: z.array(Moment).min(1).max(12),
    again: z
      .object({ every: z.int().min(1).max(400), unit: z.enum(['hour', 'day', 'week']) })
      .optional(),
  }),
  /**
   * When something happens (spec 104): an entry of a collection is added or changed into what the
   * conditions say, a mail is received, another routine comes to its end. Or when the person presses
   * it on an entry (spec 111): a button of the collection, shown where the conditions hold.
   */
  z.object({
    kind: z.literal('event'),
    on: z.enum(['entry', 'mail', 'routine', 'press']),
    type: z.uuid().optional(),
    /** Only when added, or only when changed; both when left out. */
    only: z.enum(['added', 'changed']).optional(),
    routine: z.uuid().optional(),
  }),
]);
export type RoutineWhen = z.infer<typeof RoutineWhen>;
/** A schedule as written, the minute left out meaning on the hour. */
export type RoutineWhenInput = z.input<typeof RoutineWhen>;

/** A field of a collection, by its key, and what goes in it. */
const ByField = z.record(z.string().min(1).max(60), z.string().min(1).max(200));
/** Which service, which action, with what: the same for bringing and for doing. */
const Asked = {
  /** The person's words for it: what its line says. */
  name: z.string().trim().min(1).max(120),
  /** A tool of the person, by id: Trame's own services are one of them. */
  tool: z.uuid(),
  action: z.string().min(1).max(200),
  /** What is sent, as agreed. `{today}`, `{today-7}` and `{last}` are the only words that move. */
  input: z.record(z.string(), z.unknown()).default({}),
  /** The most it may cost in a month of the person's services credit, in euros (spec 093). */
  monthly: z.number().positive().max(100).optional(),
};

/**
 * What it does: a reminder in the person's words; a skill of the space, which the person's
 * assistant reads and follows (spec 024); or an entry written from a template of its collection
 * (spec 037), with no assistant at all; or some work asked of Trame's own AI (spec 049), whose words
 * are what is sent.
 */
export const RoutineWhat = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('remind'), text: z.string().trim().min(1).max(400) }),
  z.object({
    kind: z.literal('skill'),
    skill: z.uuid(),
    text: z.string().trim().max(400).optional(),
  }),
  z.object({
    kind: z.literal('create'),
    type: z.uuid(),
    template: z.string().min(1).max(40),
  }),
  z.object({
    kind: z.literal('ask'),
    text: z.string().trim().min(1).max(2000),
    skill: z.uuid().optional(),
    /** The most it may cost in a month, in euros (spec 105). */
    monthly: z.number().positive().max(100).optional(),
  }),
  /** The notes waiting to be filed are put in their place (spec 062); silent unless a way is given. */
  z.object({ kind: z.literal('tidy') }),
  /** The space is copied, readable, in the Drive of who set it (spec 063); always silent. */
  z.object({ kind: z.literal('copy') }),
  /** The person's day across their spaces, in one message (spec 075); one for each person. */
  z.object({ kind: z.literal('morning') }),
  /**
   * Trame's own AI looks at what the person connected and holds, and proposes (spec 083); one for each
   * person. `tools`: only these services, by id; `text`: what counts for them.
   */
  z.object({
    kind: z.literal('ideas'),
    tools: z.array(z.uuid()).max(30).optional(),
    text: z.string().trim().max(600).optional(),
  }),
  /**
   * A service brings rows into a collection (spec 092), without any AI: where the rows are in its
   * answer, what makes each one unique, which part goes in which field.
   */
  z.object({
    kind: z.literal('bring'),
    ...Asked,
    /** Where the rows are, as `body.data`; found by itself when left out. */
    list: z.string().max(200).optional(),
    /** The part that names a row for good; found by itself when left out. */
    unique: z.string().max(200).optional(),
    map: ByField,
    /** The same value on every new entry. */
    set: z.record(z.string().max(60), z.unknown()).default({}),
    /** Fields that follow the service when the row is already there; the others are the person's. */
    follow: z.array(z.string().max(60)).max(40).default([]),
    /** Fields that, all equal, make a new row look like an entry already there: the person decides. */
    same: z.array(z.string().max(60)).max(5).default([]),
    /** Told only of the rows that meet this, such as a price under an amount; no AI reads them (spec 094). */
    tell: Condition.optional(),
    /** The collection; the quick notes when left out. */
    type: z.uuid().optional(),
  }),
  /** One action of a service, frozen as the person agreed to it (spec 092). */
  z.object({
    kind: z.literal('act'),
    ...Asked,
    /** Once it is done, and only then: what changes in an entry. */
    after: z
      .object({ entry: z.uuid(), values: z.record(z.string().max(60), z.unknown()) })
      .optional(),
  }),
  /**
   * Rules (spec 104): conditions, then steps done as a work (spec 103), as far as the person lets it go.
   * Its steps read what woke it as `{0.part}`.
   */
  z.object({
    kind: z.literal('rule'),
    name: z.string().trim().min(1).max(120),
    /** At an hour: the collection whose entries are looked at; each that meets the conditions, once. */
    of: z.uuid().optional(),
    if: z
      .object({
        /** As a table is filtered; a date may be counted from today: `{today-7}`. */
        where: Conditions.optional(),
        /** What no field says, in words: answered yes, no or unsure by Trame's AI. */
        judged: z.string().trim().min(3).max(600).optional(),
        /** Said by an assistant when it means each one, without any condition (spec 127). */
        every: z.literal(true).optional(),
      })
      .default({}),
    steps: z.array(z.record(z.string(), z.unknown())).min(1).max(20),
    /** Proposes all it does; asks before anything leaves; does it alone. */
    level: z.enum(['propose', 'ask', 'alone']).default('ask'),
    /** The most it does in a day; what is over waits for the person. */
    perDay: z.int().min(1).max(200).default(20),
    /** The most it may cost in a month, in euros (spec 105). */
    monthly: z.number().positive().max(100).optional(),
  }),
]);
/** It uses the person's own services: theirs alone to set, change and run. */
export const byService = (what: { kind: string }) =>
  what.kind === 'bring' || what.kind === 'act' || what.kind === 'rule';

/**
 * A skill alone is followed by the person's assistant (their chat), never sent as an e-mail or a
 * phone message; asked of Trame's own AI, it is an `ask`.
 */
export const skillNeedsAssistant = (what: RoutineWhat, where: Where) =>
  what.kind === 'skill' && where !== 'chat';
/** The chat holds what an assistant must follow: a reminder left there would reach nobody (038). */
export const reminderInChat = (what: RoutineWhat, where: Where) =>
  ['remind', 'ask', 'tidy', 'morning', 'ideas', 'bring', 'act', 'rule'].includes(what.kind) &&
  where === 'chat';
/** Work that takes a while (Trame's AI, a copy, the calendar read afar): it runs outside the transaction that woke it. */
export const byTrame = (what: RoutineWhat) =>
  ['ask', 'tidy', 'copy', 'morning', 'ideas', 'bring', 'act', 'rule'].includes(what.kind);
export type RoutineWhat = z.infer<typeof RoutineWhat>;

/**
 * Where it goes: an e-mail, the person's devices (spec 038), their linked phone (Telegram, spec 015)
 * or, for a skill only, their chat (their assistant follows it on its next `find`). What a routine writes stays in the space: nothing is sent.
 */
export const CHANNELS = ['email', 'device', 'messenger', 'chat', 'space'] as const;
export type Channel = (typeof CHANNELS)[number];
/** One channel, or several that all receive it (spec 079); a list always holds two or more. */
export type Where = Channel | Channel[];
const Ways = z
  .union([z.enum(CHANNELS), z.array(z.enum(CHANNELS)).min(1).max(10)])
  .transform((where): Where => settleWays(where, CHANNELS));

const TimeZone = z
  .string()
  .min(1)
  .max(60)
  .refine((zone) => validTimeZone(zone), 'unknown time zone');

export const RoutineInput = z.object({
  when: RoutineWhen,
  what: RoutineWhat,
  /** Left out only when the routine writes in the space. */
  where: Ways.optional(),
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
    where: Ways,
    timeZone: TimeZone,
    paused: z.boolean(),
  })
  .partial();

/** Where a routine speaks: in the space when it writes there, and only then; null when it is wrong. */
export function channelOf(what: RoutineWhat, where: Where | undefined): Where | null {
  if (what.kind === 'create' || what.kind === 'copy') return 'space';
  // Several at once are ways to reach the person: the chat and the space stand alone.
  if (Array.isArray(where) && (where.includes('chat') || where.includes('space'))) return null;
  if (what.kind === 'tidy' || byService(what)) return where ?? 'space';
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

/** A schedule of days and hours; moments are computed from the dates they follow. */
export type DayWhen = Exclude<RoutineWhenInput, { kind: 'moments' | 'event' }>;
export type MomentsWhen = Extract<RoutineWhen, { kind: 'moments' }>;

/** The clock of `instant` in `timeZone`, to the minute: `YYYY-MM-DDTHH:MM`. */
export function clockAt(instant: Date, timeZone: string): string {
  const w = wallClock(instant, timeZone);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${isoDate(w)}T${two(w.hour)}:${two(w.minute)}`;
}

/** The instant a clock time names in `timeZone`. */
export function instantAt(clock: string, timeZone: string): Date {
  const [year = 0, month = 1, day = 1, hour = 0, minute = 0] = clock.split(/[-T:]/).map(Number);
  return instantOf({ year, month, day }, hour, timeZone, minute);
}

/** The first time the routine wakes strictly after `after`. */
export function nextRun(when: DayWhen, timeZone: string, after: Date): Date {
  const today = wallClock(after, timeZone);
  // One month of the year is at most a year and a day away.
  for (let ahead = 0; ahead <= 367; ahead += 1) {
    const date = addDays(today, ahead);
    if (!wakesOn(when, isoDate(date))) continue;
    for (const clock of clocksOf(when)) {
      const [hour = 0, minute = 0] = clock.split(':').map(Number);
      const at = instantOf(date, hour, timeZone, minute);
      if (at.getTime() > after.getTime()) return at;
    }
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

const field = (key: string, kind: string, more: Partial<TableField> = {}): TableField => ({
  key,
  label: key,
  kind,
  ...more,
});
/** What the conditions of a rule may read of a mail. */
export const MAIL_FIELDS: TableField[] = [
  field('from', 'text'),
  field('name', 'text'),
  field('subject', 'text'),
  field('summary', 'text'),
  field('date', 'date'),
  field('waits', 'checkbox'),
];
/** The days an entry was added and last changed, for « nothing for a week ». */
export const WHEN_FIELDS: TableField[] = [field('added_on', 'date'), field('changed_on', 'date')];

/** The moving days of conditions put in: `{today}`, `{today-7}`, `{today+30}`. */
export function dated(where: Conditions, today: string): Conditions {
  const day = (text: string) =>
    text.replace(/\{today(?:([+-])(\d{1,4}))?\}/g, (_, sign?: string, n?: string) => {
      const at = new Date(`${today}T00:00:00Z`);
      at.setUTCDate(at.getUTCDate() + Number(n ?? 0) * (sign === '-' ? -1 : 1));
      return at.toISOString().slice(0, 10);
    });
  return JSON.parse(day(JSON.stringify(where))) as Conditions;
}

/** A button: the person's own hand wakes it, so there is nothing to try first. */
export const isPressed = (when: RoutineWhen) => when.kind === 'event' && when.on === 'press';

/** What may be changed without a new trial: how far it goes, how often, where it speaks. */
export const sameRule = (
  a: { when: RoutineWhen; what: RoutineWhat },
  b: { when: RoutineWhen; what: RoutineWhat },
): boolean => {
  const core = ({ when, what }: typeof a) =>
    JSON.stringify(sorted({ when, what: { ...what, level: 0, perDay: 0, name: '' } }));
  return core(a) === core(b);
};
const sorted = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(sorted)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => [k, sorted(v)]),
        )
      : value;
