import { AppError, withSystem, type Database, withAccount } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { onCallEnded } from '@trame/tools';
import {
  type Level,
  WorkInput,
  wrongStep,
  type KeptStep,
  wantedOf,
  heldBy,
  MOST_MICRO,
  Decision,
  type Unit,
  afterStop,
} from './domain.ts';
import {
  type WorksDeps,
  type WorkView,
  type WorkRow,
  WORK,
  viewOf,
  moved,
  workIn,
  unitsIn,
  watchers,
  versions,
  UNIT,
  KEPT,
} from './kept.ts';
import { advance, settle, leaveAt } from './running.ts';

/** Starts a work: every step is checked first, so nothing begins that could not go to its end. */
export async function startWork(
  deps: WorksDeps,
  account: Account,
  spaceId: string,
  input: unknown,
  from: {
    origin: 'chat' | 'routine';
    originId?: string | null | undefined;
    key?: string;
    /** What woke it: its steps read it as `{0}`. */
    about?: Record<string, unknown>;
    /** The routines it comes through, itself included. */
    chain?: string[];
    level?: Level;
    /** Nobody is there to see it leave: what acts outside waits a little first. */
    spare?: boolean;
  } = { origin: 'chat' },
): Promise<WorkView> {
  const parsed = WorkInput.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_work', 400, { path: parsed.error.issues[0]?.path.join('.') });
  const { name, steps, timeZone } = parsed.data;
  await requireRole(deps.db, account.id, spaceId, 'apply');
  const wrong = wrongStep(steps, Boolean(from.about));
  if (wrong) throw new AppError('invalid_work', 400, { ...wrong });
  const kept: KeptStep[] = [];
  for (const [i, step] of steps.entries()) {
    const { reads, asks } = await deps.hands.check(account, step);
    const soon = from.spare && step.use === 'tool' && !reads && !asks ? { soon: true } : {};
    const wanted = step.use === 'think' && step.gives ? { wanted: wantedOf(steps, i) } : {};
    kept.push({
      ...step,
      reads,
      ...heldBy(from.level ?? 'alone', step, reads),
      ...soon,
      ...wanted,
    });
  }
  const work = await withSystem(deps.db, async (c) => {
    const made = await c.query<WorkRow>(
      `insert into works (account_id, space_id, name, origin, origin_id, key, time_zone, steps, about, chain)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) on conflict (key) do nothing returning ${WORK}`,
      [account.id, spaceId, name, from.origin, from.originId ?? null, from.key ?? null, timeZone, JSON.stringify(kept), from.about ? JSON.stringify(from.about) : null, from.chain ?? []], // prettier-ignore
    );
    return made.rows[0];
  });
  if (!work) throw new AppError('work_already_started', 409);
  advance(deps, work.id);
  return viewOf(work, []);
}

/** Goes on after a wait: the work is open again, then its next step is done. */
async function reopen(deps: WorksDeps, id: string, agreed = false) {
  await withSystem(deps.db, (c) =>
    c.query(
      `update works set state = 'running', detail = null, ended_at = null, leaves_at = null, agreed = agreed or $2,
         most_micro = most_micro + case when detail = 'limit' then ${MOST_MICRO} else 0 end
       where id = $1 and state in ('waiting', 'failed')`,
      [id, agreed],
    ),
  );
  moved(id);
  advance(deps, id);
}

/** The person's word on a work: go on, start again what failed, say it was done, or stop. */
export async function decideWork(
  deps: WorksDeps,
  account: Account,
  id: string,
  input: unknown,
): Promise<WorkView> {
  const parsed = Decision.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_work', 400, { path: 'answer' });
  const { answer } = parsed.data;
  const work = await readWork(deps.db, account, id);
  if (answer === 'stop') {
    if (!['running', 'waiting'].includes(work.state)) throw new AppError('work_over', 409);
    await settle(deps, id, 'stopped', null);
    return readWork(deps.db, account, id);
  }
  const fits =
    answer === 'go'
      ? work.state === 'waiting' && ['ask', 'many', 'limit', 'soon'].includes(work.detail ?? '')
      : answer === 'done'
        ? work.state === 'waiting' && work.detail === 'unsure'
        : work.state === 'failed' || (work.state === 'waiting' && work.detail === 'unsure');
  if (!fits) throw new AppError('work_over', 409);
  if (answer !== 'go')
    await withSystem(deps.db, async (c) => {
      // What was read after the part that failed is read again; what was sent stays sent.
      if (answer === 'again')
        await c.query(
          `delete from work_units u using works w where w.id = u.work_id and w.id = $1
             and (w.steps->u.step->>'reads')::boolean
             and u.step > (select min(step) from work_units where work_id = $1 and state = 'failed')`,
          [id],
        );
      await c.query(
        answer === 'done'
          ? `update work_units set state = 'done', ended_at = now() where work_id = $1 and state = 'unsure'`
          : `update work_units set state = 'next', tries = 0, detail = null, call_id = null
             where work_id = $1 and state in ('unsure', 'failed')`,
        [id],
      );
    });
  await reopen(deps, id, answer === 'go');
  return readWork(deps.db, account, id);
}

export async function readWork(db: Database, account: Account, id: string): Promise<WorkView> {
  const found = await withAccount(db, account.id, async (c) => {
    const work = await workIn(c, id);
    return work?.accountId === account.id ? viewOf(work, await unitsIn(c, id)) : null;
  });
  if (!found) throw new AppError('work_not_found', 404);
  return found;
}

/** The same, once it has moved since `version`, or after a while: who watches asks only once. */
export async function watchWork(
  db: Database,
  account: Account,
  id: string,
  version: number,
  patience = 25_000,
): Promise<WorkView> {
  const now = await readWork(db, account, id);
  if (now.version !== version || !['running', 'waiting'].includes(now.state)) return now;
  await new Promise<void>((done) => {
    const mine = watchers.get(id) ?? new Set();
    const end = () => {
      clearTimeout(timer);
      mine.delete(end);
      if (!mine.size) watchers.delete(id);
      done();
    };
    const timer = setTimeout(end, patience);
    mine.add(end);
    watchers.set(id, mine);
    if ((versions.get(id) ?? 0) !== version) end();
  });
  return (versions.get(id) ?? 0) === version ? now : readWork(db, account, id);
}

/** The works of a person: those still open, or the latest ones. */
export async function listWorks(
  db: Database,
  account: Account,
  { open = false, spaceId }: { open?: boolean; spaceId?: string | undefined } = {},
): Promise<WorkView[]> {
  return withAccount(db, account.id, async (c) => {
    const works = (
      await c.query<WorkRow>(
        `select ${WORK} from works where account_id = $1 and ($2::uuid is null or space_id = $2)
           and (not $3 or state in ('running', 'waiting')
             or (state = 'failed' and ended_at > now() - interval '1 day'))
         order by created_at desc limit 30`,
        [account.id, spaceId ?? null, open],
      )
    ).rows;
    const units = works.length
      ? (
          await c.query<Unit & { work: string }>(
            `select work_id as work, ${UNIT} from work_units where work_id = any($1) order by step, item`,
            [works.map((w) => w.id)],
          )
        ).rows
      : [];
    return works.map((w) =>
      viewOf(
        w,
        units.filter((u) => u.work === w.id),
      ),
    );
  });
}

/** A call a step waited for has ended, by the person's word: the step takes it, and the work goes on. */
async function callEnded(deps: WorksDeps, callId: string) {
  const id = await withSystem(deps.db, async (c) => {
    const unit = await c.query<{ work: string }>(
      `update work_units u set state = case when t.state = 'done' then 'done' else 'failed' end,
         result = case when t.state = 'done' then left(t.result, ${KEPT}) end,
         detail = case when t.state = 'refused' then 'refused' when t.state = 'failed' then 'failed' end,
         ended_at = now()
       from tool_calls t where t.id = u.call_id and u.call_id = $1 and u.state = 'waiting'
         and t.state in ('done', 'failed', 'refused') returning u.work_id as work`,
      [callId],
    );
    const work = unit.rows[0]?.work;
    const left = work
      ? await c.query(`select 1 from work_units where work_id = $1 and state = 'waiting'`, [work])
      : null;
    return left?.rowCount === 0 ? work! : null;
  });
  if (id) await reopen(deps, id, true);
}

/**
 * Once at start: what was on its way goes on. What only reads starts again; what acts is looked up by its
 * call, and the person is asked when nobody can tell whether it left. Then only what happens wakes a work.
 */
export async function startWorks(deps: WorksDeps): Promise<() => void> {
  const stop = onCallEnded((id) => void callEnded(deps, id).catch((e) => deps.onError?.(e)));
  const open = await withSystem(deps.db, async (c) => {
    const works = (
      await c.query<WorkRow>(`select ${WORK} from works where state in ('running', 'waiting')`)
    ).rows;
    for (const work of works)
      for (const unit of await unitsIn(c, work.id)) {
        if (unit.state !== 'running') continue;
        const step = work.steps[unit.step]!;
        const call = (
          await c.query<{ id: string; state: string; result: string | null }>(
            'select id, state, result from tool_calls where unit_id = $1 order by created_at desc limit 1',
            [unit.id],
          )
        ).rows[0];
        const state = afterStop(step.reads, call ?? null, step.use === 'tool');
        await c.query(
          `update work_units set state = $2, result = $3, call_id = $4,
             detail = case when $2 = 'failed' then 'failed' end where id = $1`,
          [unit.id, state, state === 'done' ? (call?.result ?? '') : null, state === 'waiting' ? call!.id : null], // prettier-ignore
        );
      }
    // Decided while nobody was there to hear it.
    const ended = await c.query<{ id: string }>(
      `select u.call_id as id from work_units u join tool_calls t on t.id = u.call_id
       where u.state = 'waiting' and t.state in ('done', 'failed', 'refused')`,
    );
    return {
      running: works.filter((w) => w.state === 'running'),
      soon: works.filter((w) => w.state === 'waiting' && w.detail === 'soon' && w.leavesAt),
      ended: ended.rows,
    };
  });
  for (const { id } of open.ended) await callEnded(deps, id);
  for (const { id } of open.running) advance(deps, id);
  for (const { id, leavesAt } of open.soon) leaveAt(deps, id, leavesAt!);
  return stop;
}
