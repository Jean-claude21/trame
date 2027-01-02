import {
  clocksOf,
  momentsBetween,
  settleWays,
  wakesOn,
  waysOf,
  type MomentUnit,
} from '@trame/contracts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import type { Clock, Routine, RoutineInput, Way } from '@/shared/data/routineShapes.ts';
import type { Entry, Structure } from '@/shared/data/shapes.ts';
import { addDays, iso } from './time.ts';

/** « 07:45 »; a routine saved before spec 025 has no minute and wakes on the hour. */
export const timeText = (hour: number, minute = 0) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
/** `HH:MM`s as a routine keeps them: the first, then the others of the day. */
export function fromClocks(clocks: string[]): Clock & { more?: Clock[] } {
  const [first = { hour: 7, minute: 0 }, ...more] = [...clocks].sort().map((clock) => {
    const [hour = 0, minute = 0] = clock.split(':').map(Number);
    return { hour, minute };
  });
  return { ...first, more: more.length ? more : undefined } as Clock & { more?: Clock[] };
}
export const WEEKDAY = [
  m.weekday_0,
  m.weekday_1,
  m.weekday_2,
  m.weekday_3,
  m.weekday_4,
  m.weekday_5,
  m.weekday_6,
];

/** « janvier », from 1. */
export const monthName = (month: number) =>
  new Date(Date.UTC(2026, month - 1, 1)).toLocaleDateString(
    getLocale() === 'fr' ? 'fr-FR' : 'en-GB',
    { month: 'long', timeZone: 'UTC' },
  );

/** The person's time zone, as their browser knows it. */
export const myTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris';

/** `YYYY-MM-DDTHH:MM` on this device's clock. */
export const nowClock = (at = new Date()) =>
  `${iso(at)}T${timeText(at.getHours(), at.getMinutes())}`;

/** A clock time as « mar. 13 janv., 10:00 ». */
export const formatClock = (clock: string) => formatMoment(`${clock}:00`);

const UNIT: Record<MomentUnit, () => string> = {
  minute: m.remind_unit_minute,
  hour: m.remind_unit_hour,
  day: m.remind_unit_day,
  week: m.remind_unit_week,
};
const ONE_UNIT: Record<MomentUnit, () => string> = {
  minute: m.remind_unit_minute_one,
  hour: m.remind_unit_hour_one,
  day: m.remind_unit_day_one,
  week: m.remind_unit_week_one,
};
/** The unit as it reads after its number: « 1 semaine », « 2 semaines ». */
const unitOf = (n: number, unit: MomentUnit) => (n === 1 ? ONE_UNIT : UNIT)[unit]();

/** Moments as words: « Le mar. 13 janv., 10:00 » or « 1 heure avant de « Date » (Rendez-vous) ». */
function momentsSentence(
  when: Extract<RoutineInput['when'], { kind: 'moments' }>,
  structure: Structure,
): string {
  const said = when.moments
    .map((x) =>
      'at' in x
        ? m.routine_s_at({ when: formatClock(x.at) })
        : x.before === 0 && !x.time
          ? m.routine_s_on_time()
          : x.time
            ? m.routine_s_before_time({ n: x.before, unit: unitOf(x.before, x.unit), hour: x.time })
            : m.routine_s_before({ n: x.before, unit: unitOf(x.before, x.unit) }),
    )
    .join(m.routine_s_and());
  const type = structure.types.find((t) => t.id === when.type);
  const field =
    (type?.fields ?? structure.types.flatMap((t) => t.fields)).find((f) => f.key === when.field)
      ?.label ?? when.field;
  const counted = field && when.moments.some((x) => 'before' in x);
  const base = !counted
    ? said
    : type
      ? m.routine_s_of({ moments: said, field, type: type.name })
      : m.routine_s_of_entry({ moments: said, field });
  return when.again
    ? `${base}, ${m.routine_s_again({ n: when.again.every, unit: unitOf(when.again.every, when.again.unit) })}`
    : base;
}

/** When a routine speaks, in the middle of a sentence: « 30 jours avant de « Fin » (Contrats), à 09:00 ». */
export function routineWhen(r: RoutineInput, structure: Structure): string {
  const said = whenOf(r, structure);
  const small = (text: string) => text.replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase());
  const and = m.routine_s_and();
  return said.split(and).map(small).join(and);
}

/** A routine as the sentence the mockup shows: « Chaque jour à 07:00, suivre « Point de la semaine » ». */
export const routineSentence = (r: RoutineInput, structure: Structure): string =>
  `${whenOf(r, structure)}, ${routineWhat(r, structure)}`;

function whenOf(r: RoutineInput, structure: Structure): string {
  if (r.when.kind === 'moments') return momentsSentence(r.when, structure);
  if (r.when.kind === 'event') {
    const { on, only, type: id } = r.when;
    if (on === 'mail') return m.routine_s_on_mail();
    if (on === 'routine') return m.routine_s_on_end();
    const type = structure.types.find((t) => t.id === id)?.name ?? '?';
    if (on === 'press') return m.routine_s_on_press({ type });
    return { added: m.routine_s_on_added, changed: m.routine_s_on_changed, both: m.routine_s_on_entry }[only ?? 'both']({ type }); // prettier-ignore
  }
  const hour = clocksOf(r.when).join(', ');
  let when: string;
  if (r.when.kind === 'daily') when = m.routine_s_daily({ hour });
  else if (r.when.kind === 'weekly')
    when = m.routine_s_weekly({ day: WEEKDAY[r.when.day]!(), hour });
  else if (r.when.kind === 'monthly') {
    const { day, months } = r.when;
    when = months?.length
      ? m.routine_s_months({
          day,
          months: [...months]
            .sort((a, b) => a - b)
            .map(monthName)
            .join(', '),
          hour,
        })
      : m.routine_s_monthly({ day, hour });
  } else {
    const w = r.when;
    const type = structure.types.find((t) => t.id === w.type);
    when = m.routine_s_deadline({
      days: [...new Set(w.days)]
        .sort((a, b) => b - a)
        .map((n) =>
          n === 0
            ? m.routine_s_same_day()
            : n === 1
              ? m.routine_s_day_before()
              : m.routine_s_days_before({ n }),
        )
        .join(m.routine_s_and()),
      field: type?.fields.find((f) => f.key === w.field)?.label ?? w.field,
      type: type?.name ?? '?',
      hour,
    });
  }
  return when;
}

/** What a routine does, as the end of its sentence: « suivre « Point de la semaine » ». */
export function routineWhat(r: RoutineInput, structure: Structure): string {
  const skillName = (id?: string) =>
    structure.skills.find((s) => s.id === id)?.name ?? m.routine_s_skill_unknown();
  if (r.what.kind === 'create') {
    const { type: id, template } = r.what;
    const type = structure.types.find((t) => t.id === id);
    return m.routine_s_create({
      type: type?.name ?? '?',
      name: type?.templates.find((t) => t.key === template)?.name ?? '?',
    });
  }
  if (r.what.kind === 'tidy') return m.routine_s_tidy();
  if (r.what.kind === 'copy') return m.routine_s_copy();
  if (r.what.kind === 'morning') return m.routine_s_morning();
  if (r.what.kind === 'ideas') return m.routine_s_ideas();
  if (r.what.kind === 'act' || r.what.kind === 'rule')
    return m.routine_s_act({ name: r.what.name });
  if (r.what.kind === 'bring') {
    const { type: id, name } = r.what;
    const type = id
      ? (structure.types.find((t) => t.id === id)?.name ?? '?')
      : m.routine_s_bring_notes();
    return m.routine_s_bring({ name, type });
  }
  if (r.what.kind === 'ask')
    return m.routine_s_ask({
      text: r.what.text.length > 90 ? `${r.what.text.slice(0, 87)}…` : r.what.text,
    });
  return r.what.kind === 'skill'
    ? m.routine_s_skill({ name: skillName(r.what.skill) })
    : m.routine_s_remind({ text: r.what.text });
}

/** A moment as « dim. 21 déc., 07:00 ». */
export function formatMoment(iso: string): string {
  return new Date(iso).toLocaleString(getLocale() === 'fr' ? 'fr-FR' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const WAYS: readonly Way[] = ['device', 'messenger', 'email'];
export const isWay = (way: string): way is Way => (WAYS as readonly string[]).includes(way);
export const settled = (ways: Way[]): Way | Way[] => settleWays(ways, WAYS);

export type Speaks = Way | 'chat' | 'space';
/** Every way a routine speaks: its own, or the ones its moments were given (spec 079). */
export function waysIn({ when, where }: RoutineInput): Speaks[] {
  const own = waysOf<Speaks>(where ?? 'email');
  if (when.kind !== 'moments') return own;
  const said = when.moments.flatMap((x) => (x.where ? waysOf(x.where).filter(isWay) : own));
  return [...new Set(said)];
}

/** What to change for a routine to speak by these ways, at each of its moments. */
export const throughWays = ({ when }: RoutineInput, ways: Way[]) => ({
  where: ways.length ? settled(ways) : 'space',
  ...(when.kind === 'moments'
    ? { when: { ...when, moments: when.moments.map((x) => ({ ...x, where: undefined })) } }
    : {}),
});

/** The next wake-up, computed in the browser for the form's preview (the server decides). */
export function previewNext(when: RoutineInput['when'], from = new Date()): Date {
  if (when.kind === 'moments') {
    const next = momentsBetween(when, null, nowClock(from))[0];
    return next ? new Date(next.clock) : from;
  }
  // What happens has no hour known ahead.
  if (when.kind === 'event') return from;
  for (let ahead = 0; ahead <= 367; ahead += 1) {
    const at = new Date(from);
    at.setDate(from.getDate() + ahead);
    if (!wakesOn(when, iso(at))) continue;
    for (const clock of clocksOf(when)) {
      const [hour = 0, minute = 0] = clock.split(':').map(Number);
      at.setHours(hour, minute, 0, 0);
      if (at > from) return at;
    }
  }
  return from;
}

/**
 * When a routine runs on the days shown (spec 025), as « YYYY-MM-DDTHH:MM » on the person's clock.
 * A deadline routine runs where an entry's date falls the number of days ahead it watches.
 */
export function routineTimes(routine: Routine, days: string[], entries: Entry[]): string[] {
  const w = routine.when;
  if (routine.paused || w.kind === 'event') return [];
  if (w.kind === 'moments') {
    const about =
      w.entry || w.type ? entries.filter((e) => e.id === w.entry || e.typeId === w.type) : [null];
    const [first = '', last = first] = [days[0], days.at(-1)];
    return [
      ...new Set(
        about.flatMap((e) =>
          momentsBetween(
            w,
            ((w.field && e?.values[w.field]) as string | undefined) ?? null,
            `${addDays(first, -1)}T23:59`,
            `${last}T23:59`,
          ).map((due) => due.clock),
        ),
      ),
    ].sort();
  }
  const at = timeText(w.hour, w.minute);
  if (w.kind !== 'deadline')
    return days
      .filter((d) => wakesOn(w, d))
      .flatMap((d) => clocksOf(w).map((clock) => `${d}T${clock}`))
      .sort();
  const shown = new Set(days);
  const hits = new Set<string>();
  for (const entry of entries) {
    const value = entry.typeId === w.type ? entry.values[w.field] : undefined;
    if (typeof value !== 'string' || value.length < 10) continue;
    for (const n of w.days) {
      const day = addDays(value.slice(0, 10), -n);
      if (shown.has(day)) hits.add(`${day}T${at}`);
    }
  }
  return [...hits].sort();
}
