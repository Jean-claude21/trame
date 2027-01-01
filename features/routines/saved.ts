import { needPlusIn } from '@trame/plans';
import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Scoped,
} from '@trame/platform';
import { tableProblem, waysOf, type TableField } from '@trame/contracts';
import { type Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import {
  RoutineInput,
  RoutinePatch,
  RoutineWhat,
  byService,
  channelOf,
  nextRun,
  reminderInChat,
  isPressed,
  sameRule,
  skillNeedsAssistant,
  type Channel,
  type RoutineWhen,
  type Where,
} from './domain.ts';
import { checkRule } from './rule.ts';
import { checkMoments, anchorsOf, nextMoment } from './moments.ts';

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
  /** For one made of rules (spec 104): what its trial found, and the agreements in a row. */
  tried: unknown;
  trust: number;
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

export const COLUMNS = `id, space_id as "spaceId", account_id as "accountId", schedule as "when",
  action as "what", coalesce(to_jsonb(channels), to_jsonb(channel)) as "where", time_zone as "timeZone", paused,
  next_run_at as "nextRunAt", last_run_at as "lastRunAt", last_state as "lastState",
  last_detail as "lastDetail", tried, trust`;

/** The two columns a routine's ways are kept in: the first, and all of them when there are several. */
export const kept = (where: Where): [Channel, Channel[] | null] => [
  waysOf(where)[0]!,
  Array.isArray(where) ? where : null,
];

// The clock learns of each new wake-up without asking the database (startRoutineClock).
export const watchers = new Set<(at: Date) => void>();

export const scheduled = (at: Date | null) => {
  if (at) for (const watch of watchers) watch(at);
};

export async function journal(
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
  if (what.kind === 'rule') return checkRule(c, spaceId, personId, when, what);
  if (when.kind === 'event') throw new AppError('invalid_routine', 400, { path: 'when' });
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

export function channel(what: RoutineWhat, where: Where | undefined): Where {
  const found = channelOf(what, where);
  if (!found) throw new AppError('invalid_routine', 400, { path: 'where' });
  return found;
}

export async function nextOf(
  c: Scoped,
  spaceId: string,
  state: Pick<RoutineState, 'when' | 'timeZone' | 'paused'>,
  now: Date,
): Promise<Date | null> {
  if (state.paused || state.when.kind === 'event') return null;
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
  const state = {
    ...parsed.data,
    where: channel(parsed.data.what, parsed.data.where),
    // Made of rules, it does nothing before it was tried; a button waits for the person's hand.
    paused:
      parsed.data.paused || (parsed.data.what.kind === 'rule' && !isPressed(parsed.data.when)),
  };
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
  if (after.what.kind === 'rule' && !isPressed(after.when)) {
    // Changed, it is tried again first.
    if (!sameRule(before, after)) {
      after.paused = true;
      await c.query('update routines set tried_at = null, tried = null, trust = 0 where id = $1', [
        id,
      ]);
    } else if (before.paused && !after.paused) {
      const ready = await c.query(
        `update routines set on_at = $2, seen_at = $2 where id = $1 and tried_at is not null`,
        [id, now],
      );
      if (!ready.rowCount) throw new AppError('rule_not_tried', 409);
    }
  }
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

/** A routine's name and what it may cost in a month, in millionths of a euro: for who counts. */
export async function costOfRoutine(c: Scoped, id: string) {
  const { rows } = await c.query<{ name: string | null; monthly: number | null }>(
    `select coalesce(action->>'name', left(action->>'text', 80)) as name,
         (action->>'monthly')::float as monthly from routines where id = $1`,
    [id],
  );
  const { name = null, monthly = null } = rows[0] ?? {};
  return { name, most: monthly === null ? null : Math.round(monthly * 1e6) };
}
