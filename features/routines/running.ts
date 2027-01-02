import { spendingFor } from '@trame/plans';
import { needPlusIn } from '@trame/plans';
import { AppError, withSystem, type Database, type Scoped } from '@trame/platform';
import { waysOf } from '@trame/contracts';
import { type Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { byService, byTrame, isoDate, wallClock, type Channel } from './domain.ts';
import { composeMorning } from './morning.ts';
import { type Routine, COLUMNS, watchers } from './kept.ts';
import { journal, nextOf, routineIn } from './saved.ts';
import { type Anchor, nextMoment, dueMoments } from './moments.ts';
import {
  type Person,
  compose,
  asked,
  type RoutineDeps,
  through,
  type RunResult,
  deliver,
} from './speaking.ts';

/**
 * Trame's AI works outside any transaction: it writes through the pipe itself, and may take a while.
 * The routine says it is running, then how it went.
 */
/** What it costs is counted for the routine; woken by its hour, it stops before the conversation. */
const runAsk = (...[db, deps, routine, ...rest]: Parameters<typeof askIt>): Promise<RunResult> =>
  spendingFor({ routine: { id: routine.id }, behind: rest[3] !== null }, () =>
    askIt(db, deps, routine, ...rest),
  );

async function askIt(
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
    if (routine.what.kind === 'rule') {
      if (!deps.rule) throw new AppError('assistant_unavailable', 409);
      return await ran(db, routine, now, await deps.rule(routine.id));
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

/** Told when a routine has done what it is for: another may begin at its end (spec 104). */
type Ended = (routine: { id: string; accountId: string; name: string }, at: Date) => void;

const enders = new Set<Ended>();

export function onRoutineEnded(then: Ended): () => void {
  enders.add(then);
  return () => enders.delete(then);
}

export function ended({ id, accountId, what }: Routine, at: Date, { state }: RunResult) {
  // One made of rules ends with its works, which say it themselves.
  if (state !== 'sent' || what.kind === 'rule') return;
  const name = 'name' in what ? what.name : 'text' in what ? (what.text ?? '') : '';
  for (const tell of enders) tell({ id, accountId, name }, at);
}

/** Says something by the ways of a routine, outside its hour: how a work it began went. */
export async function tellByRoutine(
  db: Database,
  deps: RoutineDeps,
  routineId: string,
  lines: string[],
): Promise<void> {
  await withSystem(db, async (c) => {
    const routine = (
      await c.query<Routine>(`select ${COLUMNS} from routines where id = $1`, [routineId])
    ).rows[0];
    if (!routine) return;
    const ways = waysOf(routine.where).map((where): [Channel, Anchor[]] => [where, []]);
    await through(ways, (where) =>
      deliver(c, deps, { ...routine, where }, new Date(), [], { lines, path: '' }),
    );
  });
}

async function ran(db: Database, routine: Routine, now: Date, result: RunResult) {
  await withSystem(db, (c) =>
    c.query(
      'update routines set last_run_at = $2, last_state = $3, last_detail = $4 where id = $1',
      [routine.id, now, result.state, result.detail],
    ),
  );
  ended(routine, now, result);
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
  ended(routine, now, result);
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
  // By hand, it is tried: its own door says what it would do.
  if (known?.what.kind === 'rule') throw new AppError('rule_tried_apart', 409);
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
