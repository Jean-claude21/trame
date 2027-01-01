/** Which days a routine wakes on (spec 037): the server's clock and the console's agenda agree. */
export type DayRule =
  | { kind: 'daily' | 'deadline' | 'moments' }
  /** Monday is day 0. */
  | { kind: 'weekly'; day: number }
  /** A day of the month, the last one when the month is shorter; some months only, or all. */
  | { kind: 'monthly'; day: number; months?: number[] | undefined };

/** Whether a routine wakes on a calendar day (`YYYY-MM-DD`). */
export function wakesOn(rule: DayRule, day: string): boolean {
  const date = new Date(`${day}T00:00:00Z`);
  switch (rule.kind) {
    case 'weekly':
      return (date.getUTCDay() + 6) % 7 === rule.day;
    case 'monthly': {
      const month = date.getUTCMonth() + 1;
      if (rule.months?.length && !rule.months.includes(month)) return false;
      const last = new Date(Date.UTC(date.getUTCFullYear(), month, 0)).getUTCDate();
      return date.getUTCDate() === Math.min(rule.day, last);
    }
    // Moments fall on dates, not on days of a calendar: momentsBetween answers for them.
    case 'moments':
      return false;
    default:
      return true;
  }
}

/** The hours a routine wakes at on its days (spec 083), as `HH:MM`, the earliest first, once each. */
export function clocksOf(when: {
  hour: number;
  minute?: number | undefined;
  more?: { hour: number; minute?: number | undefined }[] | undefined;
}): string[] {
  const two = (n: number) => String(n).padStart(2, '0');
  const all = [when, ...(when.more ?? [])].map((c) => `${two(c.hour)}:${two(c.minute ?? 0)}`);
  return [...new Set(all)].sort();
}

/** The ways a routine speaks (spec 079): one, or several at once. */
export const waysOf = <T extends string>(where: T | readonly T[] | null | undefined): T[] =>
  !where ? [] : typeof where === 'string' ? [where] : [...where];

/** One way is written alone, several as a list in `order`: the same choice is always written the same. */
export function settleWays<T extends string>(
  where: T | readonly T[],
  order: readonly T[],
): T | T[] {
  const ways = waysOf(where);
  const kept = order.filter((way) => ways.includes(way));
  return kept.length === 1 ? kept[0]! : kept;
}

/** One moment of a routine (spec 047): an exact one, or a time before an entry's date. */
export type Moment =
  /** `YYYY-MM-DDTHH:MM` on the person's clock. */
  | { at: string; where?: string | string[] | undefined }
  | {
      before: number;
      unit: MomentUnit;
      /** The hour it speaks at, days or weeks ahead; the date's own hour otherwise. */
      time?: string | undefined;
      where?: string | string[] | undefined;
    };
export type MomentUnit = 'minute' | 'hour' | 'day' | 'week';

export interface MomentRule {
  moments: Moment[];
  /** After the last moment, again and again until someone says it is done. */
  again?: { every: number; unit: MomentUnit } | undefined;
}

/** When a date has no hour, its day starts here. */
export const DAY_STARTS = '09:00';
const MINUTES: Record<MomentUnit, number> = { minute: 1, hour: 60, day: 1440, week: 10080 };

/** A clock time (`YYYY-MM-DDTHH:MM`) moved by some minutes, as a clock shows it. */
export function shiftClock(clock: string, minutes: number): string {
  return new Date(Date.parse(`${clock}:00Z`) + minutes * 60000).toISOString().slice(0, 16);
}

/** The clock time of a moment; null when it counts from a date nobody gave. */
export function clockOf(moment: Moment, date: string | null): string | null {
  if ('at' in moment) return moment.at;
  const start = date?.split('/')[0];
  if (!start) return null;
  // A date kept at midnight is a day whose hour nobody gave.
  const timed = start.length > 10 && start.slice(11, 16) !== '00:00';
  const from = timed ? start.slice(0, 16) : `${start.slice(0, 10)}T${DAY_STARTS}`;
  const clock = shiftClock(from, -moment.before * MINUTES[moment.unit]);
  return moment.time ? `${clock.slice(0, 10)}T${moment.time}` : clock;
}

export interface MomentDue {
  clock: string;
  where?: string | string[] | undefined;
}

/** The moments strictly after `after` and up to `until`, in order; `again` gives one at a time. */
export function momentsBetween(
  rule: MomentRule,
  date: string | null,
  after: string,
  until?: string,
): MomentDue[] {
  const all = rule.moments
    .flatMap((moment) => {
      const clock = clockOf(moment, date);
      return clock ? [{ clock, ...(moment.where ? { where: moment.where } : {}) }] : [];
    })
    .sort((a, b) => a.clock.localeCompare(b.clock));
  const last = all.at(-1);
  if (last && rule.again) {
    const step = rule.again.every * MINUTES[rule.again.unit];
    const passed = (Date.parse(`${after}:00Z`) - Date.parse(`${last.clock}:00Z`)) / 60000;
    const turn = Math.max(1, Math.floor(passed / step) + 1);
    all.push({ ...last, clock: shiftClock(last.clock, turn * step) });
  }
  return all.filter((m) => m.clock > after && (!until || m.clock <= until));
}

interface Hours {
  hour: number;
  minute?: number | undefined;
  more?: { hour: number; minute?: number | undefined }[] | undefined;
}
/** How many times a routine may work in a month, its longest (spec 093). */
export function runsAMonth(
  when:
    | ({ kind: 'daily' | 'weekly' | 'monthly' } & Hours)
    | { kind: 'deadline' }
    /** How often something happens is not known: once a day is counted. */
    | { kind: 'event' }
    | {
        kind: 'moments';
        moments: readonly unknown[];
        again?: { every: number; unit: 'minute' | 'hour' | 'day' | 'week' } | undefined;
      },
): number {
  if (when.kind === 'event') return 31;
  if (when.kind === 'moments') {
    if (!when.again) return when.moments.length;
    const hours =
      { minute: 1 / 60, hour: 1, day: 24, week: 168 }[when.again.unit] * when.again.every;
    return when.moments.length * Math.ceil((31 * 24) / hours);
  }
  if (when.kind === 'deadline') return 31;
  return clocksOf(when).length * { daily: 31, weekly: 5, monthly: 1 }[when.kind];
}
/** The monthly limit offered, in euros: what it should cost with half as much again, in whole cents. */
export const limitFor = (micro: number) => Math.max(0.01, Math.ceil((micro * 1.5) / 1e4) / 100);
