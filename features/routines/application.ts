import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Scoped,
} from '@trame/platform';
import type { Account, Mailer } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import {
  RoutineInput,
  RoutinePatch,
  addDays,
  deadlineDates,
  isoDate,
  nextRun,
  wallClock,
  type Channel,
  type RoutineWhat,
  type RoutineWhen,
} from './domain.ts';
import { TEXTS, routineMail } from './mail.ts';

export interface Routine {
  id: string;
  spaceId: string;
  accountId: string;
  when: RoutineWhen;
  what: RoutineWhat;
  where: Channel;
  timeZone: string;
  paused: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastState: 'sent' | 'nothing' | 'failed' | null;
  lastDetail: string | null;
}

/** What a Change sets on a routine: compared to undo it, run times aside. */
export interface RoutineState {
  when: RoutineWhen;
  what: RoutineWhat;
  where: Channel;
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
  action as "what", channel as "where", time_zone as "timeZone", paused,
  next_run_at as "nextRunAt", last_run_at as "lastRunAt", last_state as "lastState",
  last_detail as "lastDetail"`;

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

/** An agent routine names a live agent of the same space. */
async function checkWhat(c: Scoped, spaceId: string, what: RoutineWhat) {
  if (what.kind !== 'agent') return;
  const found = await c.query(
    'select 1 from agents where id = $1 and space_id = $2 and revoked_at is null',
    [what.agent, spaceId],
  );
  if (!found.rowCount) throw new AppError('agent_not_found', 404);
}

/** A deadline routine names a type of the space and one of its date fields. */
async function checkWhen(c: Scoped, spaceId: string, when: RoutineWhen) {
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

const nextOf = (state: RoutineState, now: Date) =>
  state.paused ? null : nextRun(state.when, state.timeZone, now);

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
  const state = parsed.data;
  await checkWhen(c, spaceId, state.when);
  await checkWhat(c, spaceId, state.what);
  const next = nextOf(state, now);
  const row = (
    await c.query<Routine>(
      `insert into routines (space_id, account_id, schedule, action, channel, time_zone, paused, next_run_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning ${COLUMNS}`,
      [
        spaceId,
        personId,
        JSON.stringify(state.when),
        JSON.stringify(state.what),
        state.where,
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
  await checkWhen(c, spaceId, after.when);
  if (parsed.data.what) await checkWhat(c, spaceId, after.what);
  const next = nextOf(after, now);
  await c.query(
    `update routines set schedule = $3, action = $4, channel = $5, time_zone = $6, paused = $7,
       next_run_at = $8 where id = $1 and space_id = $2`,
    [
      id,
      spaceId,
      JSON.stringify(after.when),
      JSON.stringify(after.what),
      after.where,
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
  const next = nextOf(routine, now);
  await c.query(
    `insert into routines (id, space_id, account_id, schedule, action, channel, time_zone, paused, next_run_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      routine.id,
      spaceId,
      routine.accountId,
      JSON.stringify(routine.when),
      JSON.stringify(routine.what),
      routine.where,
      routine.timeZone,
      routine.paused,
      next,
    ],
  );
  await journal(c, account, 'routines.restored', routine.id, { space: spaceId });
  scheduled(next);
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
      .query<Routine>(`select ${COLUMNS} from routines where space_id = $1 order by created_at`, [
        spaceId,
      ])
      .then((r) => r.rows),
  );
}

interface Person {
  email: string;
  locale: 'fr' | 'en';
  role: string | null;
}

/** The message of a routine at `now`, or null when there is nothing to say. */
async function compose(
  c: Scoped,
  routine: Routine,
  person: Person,
  now: Date,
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
    return { subject: t.subjectRemind, lines: [routine.what.text] };

  // The brief: what comes in the next seven days, what waits for the person.
  const soon = (
    await c.query<{ title: string; date: string; label: string }>(
      `select ${titleOf} as title, left(e.values->>(f->>'key'), 10) as date, f->>'label' as label
       from entries e join types t on t.id = e.type_id, jsonb_array_elements(t.fields) f
       where e.space_id = $1 and e.deleted_at is null and f->>'kind' = 'date'
         and left(e.values->>(f->>'key'), 10) between $2 and $3
       order by 2, 1 limit 20`,
      [routine.spaceId, isoDate(today), isoDate(addDays(today, 7))],
    )
  ).rows;
  const counts = (
    await c.query<{ waiting: number; notes: number }>(
      `select (select count(*)::int from changes where space_id = $1 and state = 'proposed') as waiting,
              (select count(*)::int from entries e join spaces s on s.id = e.space_id
                 where e.space_id = $1 and e.type_id = s.capture_type_id and e.deleted_at is null) as notes`,
      [routine.spaceId],
    )
  ).rows[0]!;
  const canDecide = person.role === 'edit' || person.role === 'owner';
  return {
    subject: t.subjectBrief,
    lines: [
      ...(soon.length
        ? [
            t.briefSoon,
            ...soon.map((r) => `• ${r.title}: ${r.label} ${r.date} (${t.inDays(daysTo(r.date))})`),
          ]
        : [t.briefNothingSoon]),
      ...(canDecide && counts.waiting ? [t.briefWaiting(counts.waiting)] : []),
      ...(counts.notes ? [t.briefNotes(counts.notes)] : []),
    ],
  };
}

export interface RoutineDeps {
  mailer: Mailer;
  publicUrl: string;
  /** Calls an agent's wake address (spec 016); tests give their own. */
  wake?: (url: string, body: { wake: string; read: string }) => Promise<boolean>;
  /** Sends to the person's linked phone (spec 015); false when none is linked. */
  say?: (accountId: string, text: string) => Promise<boolean>;
}

/** Private, loopback and link-local hosts: a wake address never reaches inside the server's network. */
export function privateHost(hostname: string): boolean {
  const h = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal')) return true;
  if (/^(127|10|0)\./.test(h) || /^169\.254\./.test(h) || /^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h))
    return true;
  return h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80');
}

/** The default wake: a POST of the number, ten seconds at most, https only. */
export async function wakeByHttp(url: string, body: { wake: string; read: string }) {
  const target = new URL(url);
  if (target.protocol !== 'https:' || privateHost(target.hostname)) return false;
  const answer = await fetch(target, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'Trame' },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  return Boolean(answer?.ok);
}

/** Wakes the agent a routine asks: the words wait in Trame, its address only gets their number. */
async function wakeAgent(
  c: Scoped,
  deps: RoutineDeps,
  routine: Routine,
  what: { agent: string; text: string },
): Promise<RunResult> {
  const agent = (
    await c.query<{ id: string; paused: boolean; wake_url: string | null }>(
      `select id, paused, wake_url from agents
       where id = $1 and space_id = $2 and revoked_at is null`,
      [what.agent, routine.spaceId],
    )
  ).rows[0];
  if (!agent) return { state: 'failed', detail: 'agent_not_found' };
  if (agent.paused) return { state: 'failed', detail: 'agent_paused' };
  if (!agent.wake_url) return { state: 'failed', detail: 'agent_no_wake_url' };
  const wake = (
    await c.query<{ id: string }>(
      'insert into agent_wakes (agent_id, routine_id, text) values ($1, $2, $3) returning id',
      [agent.id, routine.id, what.text],
    )
  ).rows[0]!.id;
  const woke = await (deps.wake ?? wakeByHttp)(agent.wake_url, {
    wake: wake,
    read: `${deps.publicUrl}/v1/agent/wakes/${wake}`,
  });
  return woke ? { state: 'sent', detail: null } : { state: 'failed', detail: 'agent_unreachable' };
}

type RunResult = { state: 'sent' | 'nothing' | 'failed'; detail: string | null };

/** Composes and delivers one routine now; records how it went. */
async function runOne(
  c: Scoped,
  deps: RoutineDeps,
  routine: Routine,
  now: Date,
): Promise<RunResult> {
  let result: RunResult;
  try {
    const person = (
      await c.query<Person>(
        `select a.email, a.locale, m.role from accounts a
         left join members m on m.account_id = a.id and m.space_id = $2 where a.id = $1`,
        [routine.accountId, routine.spaceId],
      )
    ).rows[0];
    if (!person?.role) result = { state: 'failed', detail: 'not_a_member' };
    else if (routine.what.kind === 'agent')
      result = await wakeAgent(c, deps, routine, routine.what);
    else {
      const message = await compose(c, routine, person, now);
      if (!message) result = { state: 'nothing', detail: null };
      else if (routine.where === 'chat') {
        await c.query(
          'insert into routine_messages (routine_id, space_id, account_id, text) values ($1, $2, $3, $4)',
          [routine.id, routine.spaceId, routine.accountId, message.lines.join('\n')],
        );
        result = { state: 'sent', detail: null };
      } else if (routine.where === 'messenger') {
        const said = deps.say
          ? await deps.say(routine.accountId, [message.subject, ...message.lines].join('\n'))
          : false;
        result = said
          ? { state: 'sent', detail: null }
          : { state: 'failed', detail: 'messenger_not_linked' };
      } else {
        await deps.mailer.send(
          routineMail(
            person.email,
            message.subject,
            message.lines,
            `${deps.publicUrl}/s/${routine.spaceId}`,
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
  await c.query(
    'update routines set last_run_at = $2, last_state = $3, last_detail = $4 where id = $1',
    [routine.id, now, result.state, result.detail],
  );
  return result;
}

/** Runs every routine due at `now` and computes its next wake-up. Returns how many ran. */
export async function runDue(db: Database, deps: RoutineDeps, now = new Date()): Promise<number> {
  return withSystem(db, async (c) => {
    const due = (
      await c.query<Routine>(
        `select ${COLUMNS} from routines where not paused and next_run_at <= $1
         order by next_run_at limit 200 for update skip locked`,
        [now],
      )
    ).rows;
    for (const routine of due) {
      await runOne(c, deps, routine, now);
      await c.query('update routines set next_run_at = $2 where id = $1', [
        routine.id,
        nextRun(routine.when, routine.timeZone, now),
      ]);
    }
    return due.length;
  });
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
  return withSystem(db, async (c) => {
    const routine = await routineIn(c, spaceId, id);
    if (!routine) throw new AppError('routine_not_found', 404);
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
 * The clock: ticks one second after each whole hour and touches the database only when a routine
 * is due (REGLES §2). It reads the earliest wake-up once at start, then learns new ones as they
 * are written.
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
      // The server keeps running; the next whole hour tries again.
      options.onError?.(error);
      earliest = new Date(0);
    }
  };
  const watch = (at: Date) => {
    if (!earliest || at < earliest) earliest = at;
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
    const at = now().getTime();
    const hour = 3600000;
    timer = setTimeout(() => void tick(), Math.floor(at / hour + 1) * hour - at + 1000);
  };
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
