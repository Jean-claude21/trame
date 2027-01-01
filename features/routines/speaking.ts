import { AppError, type Scoped } from '@trame/platform';
import { type Mailer } from '@trame/accounts';
import { RoutineWhat, deadlineDates, isoDate, wallClock, type Channel } from './domain.ts';
import { TEXTS, routineMail } from './mail.ts';
import { type TodayEvent } from './morning.ts';
import { type Routine } from './saved.ts';
import { type Anchor } from './moments.ts';

export interface Person {
  email: string;
  locale: 'fr' | 'en';
  role: string | null;
  space: string;
}

/** The message of a routine at `now`, or null when there is nothing to say. */
export async function compose(
  c: Scoped,
  routine: Routine,
  person: Person,
  now: Date,
  about: Anchor[] = [],
): Promise<{ subject: string; lines: string[] } | null> {
  const t = TEXTS[person.locale];
  const today = wallClock(now, routine.timeZone);
  const day = Date.UTC(today.year, today.month - 1, today.day);
  const daysTo = (date: string) => Math.round((Date.parse(`${date}T00:00:00Z`) - day) / 86400000);
  const titleOf = `coalesce(nullif(e.values->>'title', ''), e.values->>'text', '')`;

  if (routine.when.kind === 'deadline') {
    const when = routine.when;
    const rows = (
      await c.query<{ title: string; date: string; label: string }>(
        `select ${titleOf} as title, left(e.values->>$3, 10) as date,
           (select f->>'label' from jsonb_array_elements(t.fields) f where f->>'key' = $3) as label
         from entries e join types t on t.id = e.type_id
         where e.space_id = $1 and e.type_id = $2 and e.deleted_at is null
           and left(e.values->>$3, 10) = any($4::text[])
         order by e.values->>$3, 1`,
        [routine.spaceId, when.type, when.field, deadlineDates(when, today)],
      )
    ).rows;
    if (!rows.length) return null;
    const head = routine.what.kind === 'remind' ? routine.what.text : t.deadlineHead;
    return {
      subject: t.subjectDeadline,
      lines: [
        head,
        ...rows.map((r) => `• ${r.title}: ${r.label} ${r.date} (${t.inDays(daysTo(r.date))})`),
      ],
    };
  }

  if (routine.what.kind === 'remind')
    return {
      subject: t.subjectRemind,
      lines: [
        routine.what.text,
        ...about.flatMap((a) =>
          a.id && a.date
            ? [
                `• ${a.title}: ${a.label} ${a.date.slice(0, 16).replace('T', ' ')} (${t.inDays(daysTo(a.date.slice(0, 10)))})`,
              ]
            : [],
        ),
      ],
    };

  // A skill: the person's assistant reads it (tool `skill`) and does what it says, now.
  if (routine.what.kind === 'skill') {
    const skill = (
      await c.query<{ name: string }>('select name from skills where id = $1 and space_id = $2', [
        routine.what.skill,
        routine.spaceId,
      ])
    ).rows[0];
    if (!skill) throw new AppError('skill_not_found', 404);
    return {
      subject: t.subjectSkill(skill.name),
      lines: [
        t.runSkill(skill.name, routine.what.skill),
        ...(routine.what.text ? [routine.what.text] : []),
      ],
    };
  }
  return null;
}

/** The words that ask Trame's own AI to work, with the skill to follow and what it is about. */
export async function asked(c: Scoped, routine: Routine, about: Anchor[]): Promise<string> {
  if (routine.what.kind !== 'ask') return '';
  const { text, skill } = routine.what;
  const about_ = about.flatMap((a) =>
    a.id ? [`${a.title} (entry ${a.id}), ${a.date ?? ''}`] : [],
  );
  if (skill) {
    const there = await c.query('select 1 from skills where id = $1 and space_id = $2', [
      skill,
      routine.spaceId,
    ]);
    if (!there.rowCount) throw new AppError('skill_not_found', 404);
  }
  return [
    text,
    skill ? `Follow the skill ${skill}: read it first.` : null,
    about_.length ? `It is about: ${about_.join('; ')}` : null,
  ]
    .filter(Boolean)
    .join('\n');
}

/** A word the person may answer with one touch, where the way allows it. */
export interface Answer {
  label: string;
  data: string;
}

/** What is said whole, and piece by piece where each piece can be answered on its own. */
interface Written {
  subject?: string;
  lines: string[];
  path: string;
  pieces?: { text: string; answers: Answer[] }[];
}

export interface RoutineDeps {
  mailer: Mailer;
  publicUrl: string;
  /** Told of a failure nobody expected: the routine only says it failed. */
  onError?: (error: unknown) => void;
  /** Sends to the person's linked phone (spec 015); false when none is linked. */
  say?: (accountId: string, text: string, answers?: Answer[]) => Promise<boolean>;
  /** Sends to the person's devices (spec 038). */
  notify?: (
    accountId: string,
    notice: { title: string; body: string; path: string },
  ) => Promise<'sent' | 'no_device' | 'failed'>;
  /** Trame's own AI at work (spec 049): what to tell the person, or null when nothing is worth it. */
  ask?: (ask: {
    accountId: string;
    spaceId: string;
    text: string;
    timeZone: string;
  }) => Promise<{ text: string; talk: string } | null>;
  /** Files the notes that wait (spec 062); null when there was nothing new to file. */
  tidy?: (ask: {
    accountId: string;
    spaceId: string;
    timeZone: string;
    /** Notes older than this were already looked at. */
    since: string | null;
  }) => Promise<{ text: string; talk: string } | null>;
  /** Trame's own AI looks for what to propose (spec 083); null when nothing is worth it. */
  ideas?: (ask: {
    accountId: string;
    spaceId: string;
    timeZone: string;
    tools?: string[] | undefined;
    text?: string | undefined;
  }) => Promise<Written | null>;
  /** The person's own calendar today (spec 075); nothing when it is not linked or does not answer. */
  today?: (ask: { accountId: string; day: string; timeZone: string }) => Promise<TodayEvent[]>;
  /** Has a service bring rows, or do one action (spec 092); null when there was nothing to say. */
  serve?: (ask: {
    accountId: string;
    spaceId: string;
    routineId: string;
    timeZone: string;
    lastRunAt: string | null;
    what: Extract<RoutineWhat, { kind: 'bring' | 'act' }>;
  }) => Promise<Served>;
  /** Looks at what a rule was set for, at its hour (spec 104). */
  rule?: (routineId: string) => Promise<RunResult>;
  /** Brings the person's copy of a space up to date (spec 063). */
  copy?: (ask: { accountId: string; spaceId: string }) => Promise<{ left: number }>;
  /** Writes in the space through the single pipe (spec 037), in the routine's transaction. */
  entries?: {
    /** Taken before the routine is held, as every Change does, so neither waits for the other. */
    lock: (c: Scoped, spaceId: string) => Promise<unknown>;
    create: (
      c: Scoped,
      ask: { accountId: string; spaceId: string; type: string; template: string; today: string },
    ) => Promise<unknown>;
  };
}

/** Writes the entry of a routine, or nothing of it at all. */
async function writeEntry(
  c: Scoped,
  deps: RoutineDeps,
  routine: Routine,
  what: { type: string; template: string },
  now: Date,
): Promise<RunResult> {
  if (!deps.entries) return { state: 'failed', detail: 'delivery_failed' };
  await c.query('savepoint entry');
  try {
    await deps.entries.create(c, {
      accountId: routine.accountId,
      spaceId: routine.spaceId,
      type: what.type,
      template: what.template,
      today: isoDate(wallClock(now, routine.timeZone)),
    });
    return { state: 'sent', detail: null };
  } catch (error) {
    await c.query('rollback to savepoint entry');
    throw error;
  }
}

/** A routine on the one channel it is being said on. */
type OneWay = Omit<Routine, 'where'> & { where: Channel };

/**
 * Says something by each of its ways (spec 079). What reached the person by one way is said, and the way
 * that failed is told with it; what reached them by none has failed.
 */
export async function through(
  ways: [Channel, Anchor[]][],
  say: (where: Channel, about: Anchor[]) => Promise<RunResult>,
): Promise<RunResult> {
  let result: RunResult = { state: 'nothing', detail: null };
  const told = new Set<string | null>();
  const missed: { ids: (string | null)[]; result: RunResult }[] = [];
  for (const [where, about] of ways) {
    const ids = about.length ? about.map((a) => a.id) : [null];
    const one = await say(where, about);
    if (one.state === 'failed') missed.push({ ids, result: one });
    else if (one.state === 'sent') {
      result = one;
      for (const id of ids) told.add(id);
    }
  }
  const lost = missed.find(({ ids }) => ids.some((id) => !told.has(id)));
  if (lost) return lost.result;
  return missed[0] ? { state: 'sent', detail: missed[0].result.detail } : result;
}

/** How a service's work ended: what to tell the person, and where it shows. */
export interface Served {
  state: 'sent' | 'nothing' | 'failed';
  detail: string | null;
  /** Null: nothing worth a message. */
  written: Written | null;
  /** It stopped for lack of credit, or at its own limit: said once, not at each hour (spec 093). */
  stops?: boolean;
}

export type RunResult = { state: 'sent' | 'nothing' | 'failed'; detail: string | null };

/** One message for each piece, each with its own answers; told once the first one arrived. */
async function sayPieces(
  say: NonNullable<RoutineDeps['say']>,
  accountId: string,
  pieces: NonNullable<Written['pieces']>,
): Promise<boolean> {
  for (const { text, answers } of pieces) if (!(await say(accountId, text, answers))) return false;
  return pieces.length > 0;
}

/** Composes and delivers one routine now, on one channel. */
export async function deliver(
  c: Scoped,
  deps: RoutineDeps,
  routine: OneWay,
  now: Date,
  about: Anchor[] = [],
  /** What was written before, when it is what must be said: by Trame's AI, or the day's message. */
  written?: Written,
): Promise<RunResult> {
  let result: RunResult;
  // One entry: the message opens it, with what to do about its reminder.
  const only = about.length === 1 ? about[0]?.id : null;
  const path = `/s/${routine.spaceId}${written ? written.path : only ? `?e=${only}` : ''}`;
  try {
    const person = (
      await c.query<Person>(
        `select a.email, a.locale, m.role, (select name from spaces where id = $2) as space
         from accounts a left join members m on m.account_id = a.id and m.space_id = $2 where a.id = $1`,
        [routine.accountId, routine.spaceId],
      )
    ).rows[0];
    if (!person?.role) result = { state: 'failed', detail: 'not_a_member' };
    else if (routine.what.kind === 'create')
      result = await writeEntry(c, deps, routine, routine.what, now);
    else {
      const message = written
        ? { subject: written.subject ?? TEXTS[person.locale].subjectAsk, lines: written.lines }
        : await compose(c, routine, person, now, about);
      if (!message) result = { state: 'nothing', detail: null };
      // Done in the space, where the person finds it: nothing is sent.
      else if (routine.where === 'space') result = { state: 'sent', detail: null };
      else if (routine.where === 'chat') {
        await c.query(
          'insert into routine_messages (routine_id, space_id, account_id, text) values ($1, $2, $3, $4)',
          [routine.id, routine.spaceId, routine.accountId, message.lines.join('\n')],
        );
        result = { state: 'sent', detail: null };
      } else if (routine.where === 'device') {
        // The words themselves are the title: they must read on a locked screen.
        const [title = message.subject, ...rest] = message.lines;
        const said = await deps.notify?.(routine.accountId, {
          title,
          body: rest.join('\n') || person.space,
          path,
        });
        result =
          said === 'sent'
            ? { state: 'sent', detail: null }
            : { state: 'failed', detail: said === 'no_device' ? 'no_device' : 'delivery_failed' };
      } else if (routine.where === 'messenger') {
        const said = !deps.say
          ? false
          : written?.pieces
            ? await sayPieces(deps.say, routine.accountId, written.pieces)
            : await deps.say(
                routine.accountId,
                // The day's message begins with its own title.
                [...new Set([message.subject, ...message.lines])].join('\n'),
              );
        result = said
          ? { state: 'sent', detail: null }
          : { state: 'failed', detail: 'messenger_not_linked' };
      } else {
        await deps.mailer.send(
          routineMail(
            person.email,
            message.subject,
            message.lines,
            `${deps.publicUrl}${path}`,
            person.locale,
          ),
        );
        result = { state: 'sent', detail: null };
      }
    }
  } catch (error) {
    result = {
      state: 'failed',
      detail: error instanceof AppError ? error.code : 'delivery_failed',
    };
  }
  return result;
}
