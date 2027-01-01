import { canBeLate, doneOf, isDone, isMine, LATE_DAYS } from '@trame/contracts';
import type { Scoped } from '@trame/platform';

/** One event of the person's own calendar, today. */
export interface TodayEvent {
  title: string;
  /** ISO date-time, or a day when it lasts all day. */
  start: string;
  allDay: boolean;
}
type Locale = 'fr' | 'en';
type Field = Parameters<typeof doneOf>[0][number] & { label: string; deadline?: boolean };

const TEXTS = {
  fr: {
    things: (n: number) => (n === 1 ? '1 chose' : `${n} choses`),
    allDay: 'Toute la journée',
    due: 'Échéance',
    late: (n: number) => (n === 1 ? 'En retard depuis hier' : `En retard de ${n} jours`),
    waits: (n: number) =>
      n === 1 ? '1 proposition attend ton accord' : `${n} propositions attendent ton accord`,
    notes: (n: number) => (n === 1 ? '1 note à ranger' : `${n} notes à ranger`),
    more: (n: number) => (n === 1 ? 'Et 1 autre dans Trame' : `Et ${n} autres dans Trame`),
  },
  en: {
    things: (n: number) => (n === 1 ? '1 thing' : `${n} things`),
    allDay: 'All day',
    due: 'Due',
    late: (n: number) => (n === 1 ? 'Late since yesterday' : `${n} days late`),
    waits: (n: number) =>
      n === 1 ? '1 proposal waits for your word' : `${n} proposals wait for your word`,
    notes: (n: number) => (n === 1 ? '1 note to file' : `${n} notes to file`),
    more: (n: number) => (n === 1 ? 'And 1 more in Trame' : `And ${n} more in Trame`),
  },
} as const;

/** What a locked screen still shows. */
const MOST = 8;

/**
 * The day of a person across their spaces (spec 075): what is at an hour, what is due or late and not
 * done, what waits for them. Null when there is nothing: no message is better than an empty one.
 */
export async function composeMorning(
  c: Scoped,
  person: { id: string; locale: Locale },
  ask: { today: string; timeZone: string; events: TodayEvent[]; reminders: string[] },
): Promise<{ subject: string; lines: string[] } | null> {
  const t = TEXTS[person.locale];
  const day = (n: number) =>
    new Date(Date.parse(`${ask.today}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const { rows } = await c.query<{
    values: Record<string, unknown>;
    fields: Field[];
    roles: string[] | null;
  }>(
    `select e.values, t.fields, u.roles from entries e join types t on t.id = e.type_id
       join members m on m.space_id = e.space_id and m.account_id = $1
       left join meanings u on u.type_id = t.id and u.account_id = $1
         and u.phrase <> '' and u.state not in ('private', 'left_out')
     where e.deleted_at is null and exists (
       select 1 from jsonb_array_elements(t.fields) f where f->>'kind' = 'date'
         and left(e.values->>(f->>'key'), 10) between $2 and $3)
     order by e.created_at limit 500`,
    [person.id, day(-LATE_DAYS), ask.today],
  );
  const timed: { at: string; line: string }[] = [];
  const due: string[] = [];
  const late: { days: number; line: string }[] = [];
  for (const { values, fields, roles } of rows) {
    const done = doneOf(fields);
    if (done && (isDone(done, values) || !isMine(fields, values, person.id))) continue;
    const title = String(values.title || values.text || '').slice(0, 90);
    for (const f of fields) {
      const value = f.kind === 'date' ? values[f.key] : null;
      if (typeof value !== 'string' || !title) continue;
      const on = value.slice(0, 10);
      if (on === ask.today && value.length > 10)
        timed.push({ at: value.slice(11, 16), line: `${value.slice(11, 16)} ${title}` });
      else if (on === ask.today && f.deadline) due.push(`${t.due} : ${title}`);
      // A bare date with nothing to do says when something happened: it is not of today's work.
      else if (on === ask.today && done) due.push(title);
      else if (done && on < ask.today && canBeLate(f, roles)) {
        const days = Math.round((Date.parse(ask.today) - Date.parse(on)) / 86_400_000);
        late.push({ days, line: `${t.late(days)} : ${title}` });
      }
    }
  }
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: ask.timeZone,
    hour: '2-digit',
    minute: '2-digit',
  });
  const whole: string[] = [];
  for (const e of ask.events)
    if (e.allDay) whole.push(`${t.allDay} : ${e.title}`);
    else {
      const at = clock.format(new Date(e.start));
      timed.push({ at, line: `${at} ${e.title}` });
    }
  timed.sort((a, b) => a.at.localeCompare(b.at));
  late.sort((a, b) => a.days - b.days);
  const said = [
    ...timed.map((x) => x.line),
    ...ask.reminders,
    ...due,
    ...whole,
    ...late.map((x) => x.line),
  ].map((line) => (person.locale === 'en' ? line.replace(' : ', ': ') : line));
  const waits = (
    await c.query<{ changes: number; notes: number }>(
      `select
         (select count(*)::int from changes h join members m on m.space_id = h.space_id and m.account_id = $1
          where h.state = 'proposed' and m.role in ('edit', 'owner')) as changes,
         (select count(*)::int from entries e join spaces s on s.id = e.space_id and s.capture_type_id = e.type_id
            join members m on m.space_id = s.id and m.account_id = $1 and m.role in ('edit', 'owner')
          where e.deleted_at is null) as notes`,
      [person.id],
    )
  ).rows[0]!;
  if (waits.changes) said.push(t.waits(waits.changes));
  if (!said.length) return null;
  const head = new Intl.DateTimeFormat(person.locale === 'fr' ? 'fr-FR' : 'en-GB', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${ask.today}T12:00:00Z`));
  const subject = `${head[0]!.toUpperCase()}${head.slice(1)}${person.locale === 'fr' ? ' : ' : ': '}${t.things(said.length)}`;
  const shown = said.length > MOST ? said.slice(0, MOST - 1) : said;
  return {
    subject,
    lines: [
      subject,
      ...shown,
      ...(said.length > shown.length ? [t.more(said.length - shown.length)] : []),
      // Alone, notes to file would be the same message each day.
      ...(waits.notes ? [t.notes(waits.notes)] : []),
    ],
  };
}
