import { needPlusIn } from '@trame/plans';
import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Scoped,
} from '@trame/platform';
import { momentsBetween, tableProblem, waysOf, type TableField } from '@trame/contracts';
import type { Account, Mailer } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import {
  RoutineInput,
  RoutinePatch,
  RoutineWhat,
  byService,
  byTrame,
  channelOf,
  clockAt,
  deadlineDates,
  instantAt,
  isoDate,
  nextRun,
  reminderInChat,
  skillNeedsAssistant,
  wallClock,
  type Channel,
  type MomentsWhen,
  type RoutineWhen,
  type Where,
} from './domain.ts';
import { TEXTS, routineMail } from './mail.ts';
import { composeMorning, type TodayEvent } from './morning.ts';

export interface Routine {
  id: string;
  spaceId: string;
  accountId: string;
  when: RoutineWhen;
  what: RoutineWhat;
  where: Where;
  timeZone: string;
  paused: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastState: 'sent' | 'nothing' | 'failed' | 'running' | null;
  lastDetail: string | null;
}

/** What a Change sets on a routine: compared to undo it, run times aside. */
export interface RoutineState {
  when: RoutineWhen;
  what: RoutineWhat;
  where: Where;
  timeZone: string;
  paused: boolean;
}

export const routineState = (r: RoutineState): RoutineState => ({
  when: r.when,
  what: r.what,
  where: r.where,
  timeZone: r.timeZone,
  paused: r.paused,
});

const COLUMNS = `id, space_id as "spaceId", account_id as "accountId", schedule as "when",
  action as "what", coalesce(to_jsonb(channels), to_jsonb(channel)) as "where", time_zone as "timeZone", paused,
  next_run_at as "nextRunAt", last_run_at as "lastRunAt", last_state as "lastState",
  last_detail as "lastDetail"`;

/** The two columns a routine's ways are kept in: the first, and all of them when there are several. */
const kept = (where: Where): [Channel, Channel[] | null] => [
  waysOf(where)[0]!,
  Array.isArray(where) ? where : null,
];

// The clock learns of each new wake-up without asking the database (startRoutineClock).
const watchers = new Set<(at: Date) => void>();
const scheduled = (at: Date | null) => {
  if (at) for (const watch of watchers) watch(at);
};

async function journal(
  c: Scoped,
  account: Account,
  kind: string,
  subject: string,
  data: Record<string, unknown>,
) {
  await recordJournal(c, { accountId: account.id, actor: account.email, kind, subject, data });
}

/** What it names (a collection and its template, a skill) belongs to the same space. */
async function checkWhat(
  c: Scoped,
  spaceId: string,
  { when, what, where }: RoutineState,
  personId: string,
) {
  if (what.kind === 'bring' || what.kind === 'act') {
    const wrong = (path: string) => new AppError('invalid_routine', 400, { path });
    if (when.kind === 'deadline' || (when.kind === 'moments' && when.type)) throw wrong('when');
    const mine = await c.query('select 1 from tools where id = $1 and account_id = $2', [
      what.tool,
      personId,
    ]);
    if (!mine.rowCount) throw new AppError('tool_not_found', 404);
    if (what.kind === 'act' && what.after) {
      const { entry, values } = what.after;
      const there = await c.query<{ fields: { key: string; options?: string[] }[] }>(
        `select t.fields from entries e join types t on t.id = e.type_id
         where e.id = $1 and e.space_id = $2 and e.deleted_at is null`,
        [entry, spaceId],
      );
      const fields = there.rows[0]?.fields;
      if (!fields) throw new AppError('entry_not_found', 404);
      // Said now: once the action is done, it would be too late to put the entry right.
      for (const [key, value] of Object.entries(values)) {
        const field = fields.find((f) => f.key === key);
        const options = field?.options;
        const known = !options || value === null || [value].flat().every((v) => options.includes(v as string)); // prettier-ignore
        if (!field || !known)
          throw new AppError('invalid_routine', 400, {
            path: `what.after.values.${key}`,
            expected: field ? options : fields.map((f) => f.key),
          });
      }
    }
    if (what.kind === 'act') return;
    if (!what.type) {
      if (what.tell) throw wrong('what.type');
      return;
    }
    const fields = (
      await c.query<{ fields: TableField[] }>(
        'select fields from types where id = $1 and space_id = $2',
        [what.type, spaceId],
      )
    ).rows[0]?.fields;
    if (!fields) throw new AppError('type_not_found', 404);
    const lost = [...Object.keys(what.map), ...Object.keys(what.set), ...what.follow, ...what.same]
      .find((key) => !fields.some((f) => f.key === key)); // prettier-ignore
    if (lost) throw wrong(`what.map.${lost}`);
    if (what.tell) {
      if (tableProblem(fields, { where: { match: 'all', rules: [what.tell] } }))
        throw wrong('what.tell');
      // Asked to be told, and nowhere to tell it.
      if (!where || where === 'space') throw wrong('where');
    }
    return;
  }
  if (what.kind === 'create') {
    // One entry for each date found would need to know which: not in this version (spec 037).
    if (when.kind === 'deadline') throw new AppError('invalid_routine', 400, { path: 'what' });
    const type = (
      await c.query<{ templates: { key: string }[] }>(
        'select templates from types where id = $1 and space_id = $2',
        [what.type, spaceId],
      )
    ).rows[0];
    if (!type) throw new AppError('type_not_found', 404);
    if (!type.templates.some((t) => t.key === what.template))
      throw new AppError('template_not_found', 404);
    return;
  }
  if (
    ['tidy', 'copy', 'morning', 'ideas'].includes(what.kind) &&
    !['daily', 'weekly', 'monthly'].includes(when.kind)
  )
    throw new AppError('invalid_routine', 400, { path: 'what' });
  if (skillNeedsAssistant(what, where)) throw new AppError('skill_needs_assistant', 400);
  if (reminderInChat(what, where)) throw new AppError('reminder_in_chat', 400);
  const skill = 'skill' in what ? what.skill : undefined;
  if (skill) {
    const found = await c.query('select 1 from skills where id = $1 and space_id = $2', [
      skill,
      spaceId,
    ]);
    if (!found.rowCount) throw new AppError('skill_not_found', 404);
  }
}

/** A deadline routine names a type of the space and one of its date fields. */
async function checkWhen(c: Scoped, spaceId: string, when: RoutineWhen) {
  if (when.kind === 'moments') return checkMoments(c, spaceId, when);
  if (when.kind !== 'deadline') return;
  const type = (
    await c.query<{ fields: { key: string; kind: string }[] }>(
      'select fields from types where id = $1 and space_id = $2',
      [when.type, spaceId],
    )
  ).rows[0];
  if (!type) throw new AppError('type_not_found', 404);
  if (!type.fields.some((f) => f.key === when.field && f.kind === 'date'))
    throw new AppError('invalid_routine', 400, { path: 'when.field' });
}

/** Moments that count from a date say whose: one entry's, or each entry's of a collection. */
async function checkMoments(c: Scoped, spaceId: string, when: MomentsWhen) {
  const wrong = (path: string) => new AppError('invalid_routine', 400, { path });
  if (when.entry && when.type) throw wrong('when.type');
  if (!when.moments.some((m) => 'before' in m) && !when.entry && !when.type) return;
  if (!when.entry && !when.type) throw wrong('when.entry');
  if (!when.moments.some((m) => 'before' in m) && !when.type) {
    const there = await c.query('select 1 from entries where id = $1 and space_id = $2', [
      when.entry,
      spaceId,
    ]);
    if (!there.rowCount) throw new AppError('entry_not_found', 404);
    return;
  }
  const fields = (
    await c.query<{ fields: { key: string; kind: string }[] }>(
      `select fields from types where space_id = $1
         and id = coalesce($2::uuid, (select type_id from entries where id = $3 and space_id = $1))`,
      [spaceId, when.type ?? null, when.entry ?? null],
    )
  ).rows[0]?.fields;
  if (!fields) throw new AppError(when.type ? 'type_not_found' : 'entry_not_found', 404);
  if (!fields.some((f) => f.key === when.field && f.kind === 'date')) throw wrong('when.field');
}

/** The dates moments count from: none for a free reminder, one entry's, or a collection's. */
interface Anchor {
  id: string | null;
  title: string;
  date: string | null;
  label: string;
}
async function anchorsOf(c: Scoped, spaceId: string, when: MomentsWhen): Promise<Anchor[]> {
  if (!when.entry && !when.type) return [{ id: null, title: '', date: null, label: '' }];
  return (
    await c.query<Anchor>(
      `select e.id, coalesce(nullif(e.values->>'title', ''), e.values->>'text', '') as title,
         e.values->>$4 as date,
         coalesce((select f->>'label' from jsonb_array_elements(t.fields) f where f->>'key' = $4), '') as label
       from entries e join types t on t.id = e.type_id
       where e.space_id = $1 and e.deleted_at is null and (e.id = $2 or e.type_id = $3)`,
      [spaceId, when.entry ?? null, when.type ?? null, when.field ?? ''],
    )
  ).rows;
}

/** The next moment of a routine, from the dates as they are now; null when none is ahead. */
async function nextMoment(
  c: Scoped,
  spaceId: string,
  when: MomentsWhen,
  timeZone: string,
  now: Date,
): Promise<Date | null> {
  const after = clockAt(now, timeZone);
  let first: string | null = null;
  for (const anchor of await anchorsOf(c, spaceId, when)) {
    const clock = momentsBetween(when, anchor.date, after)[0]?.clock;
    if (clock && (!first || clock < first)) first = clock;
  }
  return first ? instantAt(first, timeZone) : null;
}

/** What a routine says now, by channel: every moment since the one it was woken for. */
async function dueMoments(c: Scoped, routine: Routine, when: MomentsWhen, now: Date) {
  const until = clockAt(now, routine.timeZone);
  // One minute before the wake-up it was planned for, so that very moment counts.
  const from = clockAt(
    new Date(new Date(routine.nextRunAt ?? now).getTime() - 60000),
    routine.timeZone,
  );
  const due = new Map<Channel, Anchor[]>();
  for (const anchor of await anchorsOf(c, routine.spaceId, when))
    for (const { where } of momentsBetween(when, anchor.date, from, until)) {
      for (const to of waysOf((where as Where | undefined) ?? routine.where)) {
        const said = due.get(to) ?? [];
        if (!said.includes(anchor)) due.set(to, [...said, anchor]);
      }
    }
  return due;
}

/**
 * Entries changed (written, moved, deleted, brought back): the routines that count from their dates
 * are planned again, in the same transaction, so nothing has to look for them later (spec 047).
 */
export async function replanMomentsIn(
  c: Scoped,
  spaceId: string,
  entries: string[],
  types: string[] = [],
  now = new Date(),
): Promise<void> {
  if (!entries.length) return;
  const rows = (
    await c.query<Routine>(
      `select ${COLUMNS} from routines where space_id = $1 and not paused
         and schedule->>'kind' = 'moments' and (schedule->>'entry' = any($2::text[])
           or schedule->>'type' = any($3::text[] || array(
             select distinct type_id::text from entries where id = any($2::uuid[]))))
       for update`,
      [spaceId, entries, types],
    )
  ).rows;
  for (const r of rows) {
    if (r.when.kind !== 'moments') continue;
    const next = await nextMoment(c, spaceId, r.when, r.timeZone, now);
    await c.query('update routines set next_run_at = $2 where id = $1', [r.id, next]);
    scheduled(next);
  }
}

function channel(what: RoutineWhat, where: Where | undefined): Where {
  const found = channelOf(what, where);
  if (!found) throw new AppError('invalid_routine', 400, { path: 'where' });
  return found;
}

async function nextOf(
  c: Scoped,
  spaceId: string,
  state: Pick<RoutineState, 'when' | 'timeZone' | 'paused'>,
  now: Date,
): Promise<Date | null> {
  if (state.paused) return null;
  return state.when.kind === 'moments'
    ? nextMoment(c, spaceId, state.when, state.timeZone, now)
    : nextRun(state.when, state.timeZone, now);
}

export async function routineIn(c: Scoped, spaceId: string, id: string): Promise<Routine | null> {
  return (
    (await c
      .query<Routine>(`select ${COLUMNS} from routines where id = $1 and space_id = $2`, [
        id,
        spaceId,
      ])
      .then((r) => r.rows[0])) ?? null
  );
}

/** Saves a routine inside a Change's transaction; it speaks to `personId`, the Change's author. */
export async function createRoutineIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  personId: string,
  input: unknown,
  now = new Date(),
): Promise<Routine> {
  const parsed = RoutineInput.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_routine', 400, {
      path: parsed.error.issues[0]?.path.map(String).join('.') ?? '',
    });
  const state = { ...parsed.data, where: channel(parsed.data.what, parsed.data.where) };
  await checkWhen(c, spaceId, state.when);
  if (byService(state.what) && account.id !== personId)
    throw new AppError('routine_not_yours', 403);
  await checkWhat(c, spaceId, state, personId);
  const next = await nextOf(c, spaceId, state, now);
  // A reminder already past would never speak: better to say so than to keep it silent.
  if (!next && !state.paused && state.when.kind === 'moments' && !state.when.type) {
    const [anchor] = await anchorsOf(c, spaceId, state.when);
    if (anchor?.date || !state.when.entry) throw new AppError('moment_past', 400);
  }
  if (state.what.kind === 'morning' || state.what.kind === 'ideas') {
    const there = await c.query<{ id: string }>(
      `select id from routines where account_id = $1 and action->>'kind' = $2`,
      [personId, state.what.kind],
    );
    if (there.rowCount) throw new AppError('routine_exists', 409, { change: there.rows[0]!.id });
  }
  if (state.what.kind === 'tidy' || state.what.kind === 'copy') {
    const there = await c.query(
      `select 1 from routines where space_id = $1 and action->>'kind' = $2
         and ($2 = 'tidy' or account_id = $3)`,
      [spaceId, state.what.kind, personId],
    );
    if (there.rowCount) throw new AppError('routine_exists', 409);
    await needPlusIn(c, personId);
  }
  const row = (
    await c.query<Routine>(
      `insert into routines (space_id, account_id, schedule, action, channel, channels, time_zone, paused, next_run_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning ${COLUMNS}`,
      [
        spaceId,
        personId,
        JSON.stringify(state.when),
        JSON.stringify(state.what),
        ...kept(state.where),
        state.timeZone,
        state.paused,
        next,
      ],
    )
  ).rows[0]!;
  await journal(c, account, 'routines.created', row.id, { space: spaceId });
  scheduled(next);
  return row;
}

/** Changes a routine (pause included); returns what it was and what it is. */
export async function updateRoutineIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  id: string,
  patch: unknown,
  now = new Date(),
): Promise<{ before: RoutineState; after: RoutineState }> {
  const parsed = RoutinePatch.safeParse(patch);
  if (!parsed.success)
    throw new AppError('invalid_routine', 400, {
      path: parsed.error.issues[0]?.path.map(String).join('.') ?? '',
    });
  const current = (
    await c.query<Routine>(
      `select ${COLUMNS} from routines where id = $1 and space_id = $2 for update`,
      [id, spaceId],
    )
  ).rows[0];
  if (!current) throw new AppError('routine_not_found', 404);
  const before = routineState(current);
  const given = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
  const after = routineState({ ...before, ...given } as RoutineState);
  after.where = channel(after.what, after.where);
  await checkWhen(c, spaceId, after.when);
  // Another member may stop what uses this person's services, never start or change it.
  if (
    (byService(before.what) || byService(after.what)) &&
    account.id !== current.accountId &&
    Object.keys(given).some((key) => key !== 'paused' || !after.paused)
  )
    throw new AppError('routine_not_yours', 403);
  if (parsed.data.what || parsed.data.where || parsed.data.when)
    await checkWhat(c, spaceId, after, current.accountId);
  const next = await nextOf(c, spaceId, after, now);
  await c.query(
    `update routines set schedule = $3, action = $4, channel = $5, channels = $6, time_zone = $7,
       paused = $8, next_run_at = $9 where id = $1 and space_id = $2`,
    [
      id,
      spaceId,
      JSON.stringify(after.when),
      JSON.stringify(after.what),
      ...kept(after.where),
      after.timeZone,
      after.paused,
      next,
    ],
  );
  await journal(c, account, 'routines.updated', id, { space: spaceId });
  scheduled(next);
  return { before, after };
}

export async function deleteRoutineIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  id: string,
): Promise<Routine> {
  const row = (
    await c.query<Routine>(
      `delete from routines where id = $1 and space_id = $2 returning ${COLUMNS}`,
      [id, spaceId],
    )
  ).rows[0];
  if (!row) throw new AppError('routine_not_found', 404);
  await journal(c, account, 'routines.deleted', id, { space: spaceId });
  return row;
}

/** Puts a removed routine back with its id (undoing its removal). */
export async function restoreRoutineIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  routine: Routine,
  now = new Date(),
): Promise<void> {
  // What it did may no longer exist (a version before spec 039 woke agents).
  if (!RoutineWhat.safeParse(routine.what).success)
    throw new AppError('invalid_routine', 400, { path: 'what' });
  const next = await nextOf(c, spaceId, routine, now);
  await c.query(
    `insert into routines (id, space_id, account_id, schedule, action, channel, channels, time_zone, paused, next_run_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      routine.id,
      spaceId,
      routine.accountId,
      JSON.stringify(routine.when),
      JSON.stringify(routine.what),
      ...kept(routine.where),
      routine.timeZone,
      routine.paused,
      next,
    ],
  );
  await journal(c, account, 'routines.restored', routine.id, { space: spaceId });
  scheduled(next);
}

/** When the notes of a space are next filed by themselves, or null when nothing does it. */
export async function tidiedAt(
  db: Database,
  spaceId: string,
): Promise<{ at: Date; timeZone: string } | null> {
  const row = await withSystem(db, async (c) =>
    c
      .query<{ at: Date; timeZone: string }>(
        `select next_run_at as at, time_zone as "timeZone" from routines
         where space_id = $1 and action->>'kind' = 'tidy' and next_run_at is not null and not paused`,
        [spaceId],
      )
      .then((r) => r.rows[0]),
  );
  return row ? { at: new Date(row.at), timeZone: row.timeZone } : null;
}

/** The routines of a space, for any member. */
export async function listRoutines(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<Routine[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) =>
    c
      .query<Routine>(
        `select ${COLUMNS} from routines where space_id = $1 order by created_at, id`,
        [spaceId],
      )
      .then((r) => r.rows),
  );
}

/** The routine a person has only one of, or null: their message of the morning, their ideas. */
export async function onlyOne(
  db: Database,
  account: Account,
  kind: 'morning' | 'ideas',
): Promise<Routine | null> {
  return withSystem(db, async (c) =>
    c
      .query<Routine>(
        `select ${COLUMNS} from routines where account_id = $1 and action->>'kind' = $2`,
        [account.id, kind],
      )
      .then((r) => r.rows[0] ?? null),
  );
}

interface Person {
  email: string;
  locale: 'fr' | 'en';
  role: string | null;
  space: string;
}

/** The message of a routine at `now`, or null when there is nothing to say. */
async function compose(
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
async function asked(c: Scoped, routine: Routine, about: Anchor[]): Promise<string> {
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
async function through(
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

type RunResult = { state: 'sent' | 'nothing' | 'failed'; detail: string | null };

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
async function deliver(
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

/**
 * Trame's AI works outside any transaction: it writes through the pipe itself, and may take a while.
 * The routine says it is running, then how it went.
 */
async function runAsk(
  db: Database,
  deps: RoutineDeps,
  routine: Routine,
  now: Date,
  due?: Map<Channel, Anchor[]>,
  since: string | null = routine.lastRunAt,
  /** Reminders of the same minute on a channel, said within the day's message (spec 075). */
  within: (where: Channel) => string[] | undefined = () => undefined,
): Promise<RunResult> {
  let result: RunResult;
  const about = [...new Set([...(due?.values() ?? [])].flat())];
  const ways = waysOf(routine.where).map((where): [Channel, Anchor[]] => [where, []]);
  try {
    const { accountId, spaceId, timeZone } = routine;
    // The period paid may have ended since the routine was set.
    if (routine.what.kind === 'tidy') await withSystem(db, (c) => needPlusIn(c, accountId));
    if (routine.what.kind === 'copy') {
      if (!deps.copy) throw new AppError('drive_unavailable', 409);
      const { left } = await deps.copy({ accountId, spaceId });
      return await ran(db, routine, now, {
        state: 'sent',
        detail: left ? 'copy_goes_on' : null,
      });
    }
    if (routine.what.kind === 'morning') {
      const day = isoDate(wallClock(now, timeZone));
      const events =
        (await deps.today?.({ accountId, day, timeZone }).catch(() => undefined)) ?? [];
      return await ran(
        db,
        routine,
        now,
        await through(ways, (where) =>
          withSystem(db, async (c) => {
            const locale = (
              await c.query<{ locale: 'fr' | 'en' }>('select locale from accounts where id = $1', [
                accountId,
              ])
            ).rows[0]?.locale;
            const message = await composeMorning(
              c,
              { id: accountId, locale: locale ?? 'fr' },
              { today: day, timeZone, events, reminders: within(where) ?? [] },
            );
            return message
              ? deliver(c, deps, { ...routine, where }, now, [], { ...message, path: '' })
              : { state: 'nothing', detail: null };
          }),
        ),
      );
    }
    if (routine.what.kind === 'ideas') {
      if (!deps.ideas) throw new AppError('assistant_unavailable', 409);
      const { tools, text } = routine.what;
      const found = await deps.ideas({ accountId, spaceId, timeZone, tools, text });
      return await ran(
        db,
        routine,
        now,
        found
          ? await through(ways, (where) =>
              withSystem(db, (c) => deliver(c, deps, { ...routine, where }, now, [], found)),
            )
          : { state: 'nothing', detail: null },
      );
    }
    if (routine.what.kind === 'bring' || routine.what.kind === 'act') {
      if (!deps.serve) throw new AppError('assistant_unavailable', 409);
      const { id: routineId, what, lastRunAt } = routine;
      const { written, stops, ...end } = await deps.serve({
        accountId, spaceId, routineId, timeZone, lastRunAt, what }); // prettier-ignore
      // It stopped for lack of credit: told once, even by a routine that works in silence.
      const again = stops && what.kind === 'bring' && routine.lastDetail === end.detail;
      const silent = ways.every(([where]) => where === 'space');
      const by: typeof ways = stops && silent ? [['email', []]] : ways;
      const told =
        written && !again
          ? await through(by, (where) =>
              withSystem(db, (c) => deliver(c, deps, { ...routine, where }, now, [], written)),
            )
          : null;
      // What the service did is the state; a message that did not leave is only its detail.
      return await ran(db, routine, now, { ...end, detail: end.detail ?? told?.detail ?? null });
    }
    const tidies = routine.what.kind === 'tidy';
    if (tidies ? !deps.tidy : !deps.ask) throw new AppError('assistant_unavailable', 409);
    const written = tidies
      ? await deps.tidy!({ accountId, spaceId, timeZone, since })
      : await deps.ask!({
          accountId,
          spaceId,
          timeZone,
          text: await withSystem(db, (c) => asked(c, routine, about)),
        });
    result = { state: 'nothing', detail: null };
    if (written)
      // One answer for all it is about: each way says the whole of it.
      result = await through(
        due?.size ? [...due.keys()].map((where) => [where, []]) : ways,
        (where) =>
          withSystem(db, (c) =>
            deliver(c, deps, { ...routine, where }, now, about, {
              lines: written.text.split('\n'),
              path: `/talk?t=${written.talk}`,
            }),
          ),
      );
  } catch (error) {
    if (!(error instanceof AppError)) deps.onError?.(error);
    result = { state: 'failed', detail: error instanceof AppError ? error.code : 'ask_failed' };
  }
  return ran(db, routine, now, result);
}

async function ran(db: Database, routine: Routine, now: Date, result: RunResult) {
  await withSystem(db, (c) =>
    c.query(
      'update routines set last_run_at = $2, last_state = $3, last_detail = $4 where id = $1',
      [routine.id, now, result.state, result.detail],
    ),
  );
  return result;
}

/** How many routines may ask Trame's AI to work at the same time. */
const ASKS_AT_ONCE = 3;

/** Puts what a reminder says in the day's message instead of sending it. */
async function hold(
  c: Scoped,
  routine: Routine,
  now: Date,
  about: Anchor[],
  held: string[],
): Promise<RunResult> {
  const person = (
    await c.query<Person>(
      `select a.email, a.locale, m.role, '' as space from accounts a
       left join members m on m.account_id = a.id and m.space_id = $2 where a.id = $1`,
      [routine.accountId, routine.spaceId],
    )
  ).rows[0];
  if (!person?.role) return { state: 'failed', detail: 'not_a_member' };
  const message = await compose(c, routine, person, now, about);
  if (!message) return { state: 'nothing', detail: null };
  held.push(...message.lines.map((line) => line.replace(/^• /, '')));
  return { state: 'sent', detail: null };
}

/** Runs one routine now, by each of its ways, and records how it went. */
async function runOne(
  c: Scoped,
  deps: RoutineDeps,
  routine: Routine,
  now: Date,
  due?: Map<Channel, Anchor[]>,
  /** The day's message of the same minute, on this channel: what is said goes in it (spec 075). */
  into?: (where: Channel) => string[] | undefined,
): Promise<RunResult> {
  const ways = due
    ? [...due]
    : waysOf(routine.where).map((where): [Channel, Anchor[]] => [where, []]);
  const result = await through(ways, (where, about) => {
    const held = routine.what.kind === 'remind' ? into?.(where) : undefined;
    return held
      ? hold(c, routine, now, about, held)
      : deliver(c, deps, { ...routine, where }, now, about);
  });
  await c.query(
    'update routines set last_run_at = $2, last_state = $3, last_detail = $4 where id = $1',
    [routine.id, now, result.state, result.detail],
  );
  return result;
}

/**
 * Runs every routine due at `now` and computes its next wake-up. Returns how many ran. Each has
 * its own transaction: what it did and its next wake-up are kept together, whatever the others do.
 */
export async function runDue(db: Database, deps: RoutineDeps, now = new Date()): Promise<number> {
  const due = await withSystem(db, (c) =>
    c
      .query<{ id: string; spaceId: string; writes: boolean; morning: string[] | null }>(
        `select id, space_id as "spaceId", action->>'kind' = 'create' as writes,
           case when action->>'kind' = 'morning' then array(
             select account_id || way from unnest(coalesce(channels, array[channel])) way) end as morning
         from routines where not paused and next_run_at <= $1
         order by next_run_at limit 200`,
        [now],
      )
      .then((r) => r.rows),
  );
  let ran = 0;
  const mornings = new Map(
    due.flatMap((d) => (d.morning ?? []).map((way): [string, string[]] => [way, []])),
  );
  const asks: { routine: Routine; due: Map<Channel, Anchor[]> | undefined }[] = [];
  for (const { id, spaceId, writes } of due)
    await withSystem(db, async (c) => {
      // Only a routine that writes holds the space's writes: sending may take seconds.
      if (writes) await deps.entries?.lock(c, spaceId);
      // Still due: another run may have taken it, or the person may just have paused it.
      const routine = (
        await c.query<Routine>(
          `select ${COLUMNS} from routines where id = $1 and not paused and next_run_at <= $2
           for update skip locked`,
          [id, now],
        )
      ).rows[0];
      if (!routine) return;
      const { when } = routine;
      const moments = when.kind === 'moments' ? await dueMoments(c, routine, when, now) : undefined;
      if (byTrame(routine.what)) {
        await c.query(
          `update routines set last_run_at = $2, last_state = 'running', last_detail = null where id = $1`,
          [routine.id, now],
        );
        asks.push({ routine, due: moments });
      } else
        await runOne(c, deps, routine, now, moments, (where) =>
          mornings.get(routine.accountId + where),
        );
      await c.query('update routines set next_run_at = $2 where id = $1', [
        routine.id,
        await nextOf(c, spaceId, routine, now),
      ]);
      ran += 1;
    });
  await Promise.all(
    Array.from({ length: ASKS_AT_ONCE }, async () => {
      for (let next = asks.shift(); next; next = asks.shift())
        await runAsk(db, deps, next.routine, now, next.due, undefined, (where) =>
          mornings.get(next.routine.accountId + where),
        );
    }),
  );
  return ran;
}

/** « Essayer maintenant »: runs one routine at once, its next wake-up unchanged. */
export async function runRoutineNow(
  db: Database,
  deps: RoutineDeps,
  account: Account,
  spaceId: string,
  id: string,
  now = new Date(),
): Promise<RunResult> {
  await requireRole(db, account.id, spaceId, 'apply');
  const known = await withSystem(db, (c) => routineIn(c, spaceId, id));
  if (known && byService(known.what) && known.accountId !== account.id)
    throw new AppError('routine_not_yours', 403);
  if (known && byTrame(known.what)) {
    // Asked for now: everything that waits is looked at again.
    const result = await runAsk(db, deps, known, now, undefined, null);
    await withSystem(db, async (c) => {
      // Sent by hand ahead of its hour: that moment is spent, it must not leave a second time.
      if (known.what.kind === 'act' && known.when.kind === 'moments' && known.nextRunAt)
        if (result.state === 'sent') {
          const spent = new Date(known.nextRunAt);
          const next = await nextMoment(c, spaceId, known.when, known.timeZone, spent);
          await c.query('update routines set next_run_at = $2 where id = $1', [id, next]);
        }
      await journal(c, account, 'routines.ran', id, { space: spaceId, state: result.state });
    });
    return result;
  }
  return withSystem(db, async (c) => {
    const routine = await routineIn(c, spaceId, id);
    if (!routine) throw new AppError('routine_not_found', 404);
    if (routine.what.kind === 'create') await deps.entries?.lock(c, spaceId);
    const result = await runOne(c, deps, routine, now);
    await journal(c, account, 'routines.ran', id, { space: spaceId, state: result.state });
    return result;
  });
}

/** What routines said in the person's chat and was not shown yet; shown now, so marked read. */
export async function takeChatMessages(
  db: Database,
  accountId: string,
): Promise<{ space: string; text: string; at: string }[]> {
  return withSystem(db, async (c) =>
    c
      .query<{ space: string; text: string; at: string }>(
        `update routine_messages m set read_at = now()
         from members s
         where m.account_id = $1 and m.read_at is null
           and s.space_id = m.space_id and s.account_id = m.account_id
         returning m.space_id as space, m.text, m.created_at as at`,
        [accountId],
      )
      .then((r) => r.rows.sort((a, b) => String(a.at).localeCompare(String(b.at)))),
  );
}

/**
 * The clock: sleeps until the earliest wake-up (one hour at most, without reading anything) and
 * touches the database only when a routine is due (REGLES §2, D-026). It reads the earliest
 * wake-up once at start, then learns new ones as they are written.
 */
export async function startRoutineClock(
  db: Database,
  deps: RoutineDeps,
  options: { now?: () => Date; onError?: (error: unknown) => void } = {},
): Promise<{ stop: () => void; next: () => Date | null }> {
  const now = options.now ?? (() => new Date());
  let earliest: Date | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = async () => {
    try {
      const at = (
        await withSystem(db, (c) =>
          c.query<{ at: Date | null }>(
            'select min(next_run_at) as at from routines where not paused',
          ),
        )
      ).rows[0]?.at;
      earliest = at ? new Date(at) : null;
    } catch (error) {
      // The server keeps running; the next tick, within the hour, tries again.
      options.onError?.(error);
      earliest = new Date(0);
    }
  };
  const watch = (at: Date) => {
    if (earliest && at >= earliest) return;
    earliest = at;
    // A wake-up sooner than the one the clock sleeps for: it wakes for this one instead.
    clearTimeout(timer);
    plan();
  };
  watchers.add(watch);
  const tick = async () => {
    try {
      const at = now();
      if (earliest && earliest <= at) {
        await runDue(db, deps, at);
        await refresh();
      }
    } catch (error) {
      options.onError?.(error);
    }
    plan();
  };
  const plan = () => {
    const hour = 3600000;
    const wait = earliest ? Math.max(0, earliest.getTime() - now().getTime()) + 1000 : hour;
    timer = setTimeout(() => void tick(), Math.min(wait, hour));
  };
  // A stop in the middle of a work leaves it said as running: it says it was interrupted.
  await withSystem(db, (c) =>
    c.query(
      "update routines set last_state = 'failed', last_detail = 'interrupted' where last_state = 'running'",
    ),
  ).catch((error: unknown) => options.onError?.(error));
  await refresh();
  plan();
  return {
    stop: () => {
      clearTimeout(timer);
      watchers.delete(watch);
    },
    next: () => earliest,
  };
}
