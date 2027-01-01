import { AppError, withAccount, withSystem, type Database, type Scoped } from '@trame/platform';
import { accountById, type Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { onCallEnded } from '@trame/tools';
import {
  afterStop,
  heldBy,
  type Level,
  asked,
  at,
  Decision,
  filled,
  givenBy,
  MANY,
  MOST_MICRO,
  Missing,
  MOST,
  SPARE_MS,
  stateOf,
  triesOf,
  wantedOf,
  WorkInput,
  wrongStep,
  type KeptStep,
  type Step,
  type StepState,
  type Unit,
  type WorkState,
} from './domain.ts';

/** How one doing of a step ended. */
export type Outcome =
  | { state: 'done'; result: string }
  | { state: 'failed'; detail: string }
  | { state: 'waiting'; callId: string };
export interface Doing {
  account: Account;
  spaceId: string;
  timeZone: string;
  step: KeptStep;
  input: Record<string, unknown>;
  /** What was done until now, in words, for a step that thinks. */
  before: string;
  /** The routine it works for: what it costs is told by routine. */
  routine?: string | undefined;
  /** Names this doing for good: written on the call, looked up after a stop. */
  unit: string;
  /** What it costs is counted for it, up to this. */
  work: { id: string; most: number };
}
/** What does the steps: Trame's gestures, the person's services, Trame's AI. Wired by the server. */
export interface Hands {
  /**
   * Whether a step can be done for this person, whether it only reads, and whether its service asks them
   * each time; refuses what cannot.
   */
  check(account: Account, step: Step): Promise<{ reads: boolean; asks?: boolean }>;
  act(doing: Doing): Promise<Outcome>;
}
export interface WorksDeps {
  db: Database;
  hands: Hands;
  /** A work ended, or waits for its person: told where it was asked. */
  told?: (work: WorkView, account: Account) => Promise<void>;
  onError?: (error: unknown) => void;
  /** How long what a routine sends alone can still be stopped. */
  spareMs?: number;
}

interface WorkRow {
  /** The most it may cost, in millionths of a euro. */
  most: number;
  id: string;
  accountId: string;
  spaceId: string;
  name: string;
  origin: 'chat' | 'routine';
  originId: string | null;
  timeZone: string;
  steps: KeptStep[];
  state: WorkState;
  detail: string | null;
  createdAt: Date;
  endedAt: Date | null;
  about: Record<string, unknown> | null;
  chain: string[];
  agreed: boolean;
  leavesAt: Date | null;
}
export interface StepView {
  name: string;
  use: Step['use'];
  state: StepState;
  /** How many were done, of how many, for a step done for each of a list. */
  done: number;
  of: number;
  detail: string | null;
  /** The calls that wait for the person's word. */
  calls: string[];
}
export interface WorkView {
  id: string;
  spaceId: string;
  name: string;
  origin: 'chat' | 'routine';
  originId: string | null;
  state: WorkState;
  detail: string | null;
  createdAt: Date;
  endedAt: Date | null;
  steps: StepView[];
  /** The routines it came through, and whether the person agreed to something in it. */
  chain: string[];
  agreed: boolean;
  /** What is about to leave, and when: it can be stopped until then. */
  leaves: { at: Date; what: Record<string, unknown>[] } | null;
  /** What the last step that thinks said: the answer of the work. */
  answer: string | null;
  /** Moves with each change, for who watches. */
  version: number;
}

const WORK = `id, account_id as "accountId", space_id as "spaceId", name, origin, origin_id as "originId",
  time_zone as "timeZone", about, chain, agreed, leaves_at as "leavesAt", most_micro::int as most, steps, state, detail, created_at as "createdAt", ended_at as "endedAt"`;
const UNIT = `id, step, item, input, state, tries, call_id as "callId", result, detail`;
/** The most of an answer that is kept. */
const KEPT = 60_000;

const workIn = async (c: Scoped, id: string) =>
  (await c.query<WorkRow>(`select ${WORK} from works where id = $1`, [id])).rows[0];
const unitsIn = async (c: Scoped, id: string) =>
  (
    await c.query<Unit>(`select ${UNIT} from work_units where work_id = $1 order by step, item`, [
      id,
    ])
  ).rows;

// Who watches a work is told when it moves, in memory: the database is never asked again and again.
const versions = new Map<string, number>();
const watchers = new Map<string, Set<() => void>>();
function moved(id: string) {
  versions.set(id, (versions.get(id) ?? 0) + 1);
  for (const tell of watchers.get(id) ?? []) tell();
}

function viewOf(work: WorkRow, units: Unit[]): WorkView {
  const { id, spaceId, name, origin, originId, state, detail, createdAt, endedAt, steps } = work;
  const answer = steps
    .map((s, i) => (s.use === 'think' && !s.gives && !s.each ? i : -1))
    .filter((i) => i >= 0)
    .map((i) => units.find((u) => u.step === i && u.state === 'done')?.result)
    .findLast(Boolean);
  return {
    ...{ id, spaceId, name, origin, originId, state, detail, createdAt, endedAt },
    chain: work.chain,
    agreed: work.agreed,
    steps: steps.map((s, i) => {
      const mine = units.filter((u) => u.step === i);
      const at = stateOf(mine);
      return {
        name: s.name,
        use: s.use,
        // Held for the person's word: it is not being done.
        state: state === 'waiting' && at === 'running' ? 'waiting' : at,
        done: mine.filter((u) => u.state === 'done').length,
        of: mine.length,
        detail: mine.find((u) => u.detail)?.detail ?? null,
        calls: mine.flatMap((u) => (u.state === 'waiting' && u.callId ? [u.callId] : [])),
      };
    }),
    leaves:
      state === 'waiting' && detail === 'soon' && work.leavesAt
        ? {
            at: work.leavesAt,
            what: units.filter((u) => u.state === 'next').map((u) => u.input),
          }
        : null,
    answer: answer ?? null,
    version: versions.get(id) ?? 0,
  };
}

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

const running = new Map<string, Promise<void>>();
/** Goes on with a work, one hand at a time on each. */
export function advance(deps: WorksDeps, id: string): Promise<void> {
  const next = (running.get(id) ?? Promise.resolve())
    .then(() => run(deps, id))
    .catch(async (error: unknown) => {
      deps.onError?.(error);
      await settle(deps, id, 'failed', 'broken').catch(() => undefined);
    });
  running.set(id, next);
  void next.finally(() => {
    if (running.get(id) === next) running.delete(id);
  });
  return next;
}
/** Every work that is on its way, for the tests and a clean stop. */
export const worksIdle = async () => {
  while (running.size) await Promise.all(running.values());
};

async function settle(deps: WorksDeps, id: string, state: WorkState, detail: string | null) {
  const view = await withSystem(deps.db, async (c) => {
    const ended = state === 'done' || state === 'failed' || state === 'stopped';
    const moved = await c.query(
      `update works set state = $2, detail = $3, ended_at = case when $4 then now() end
       where id = $1 and state in ('running', 'waiting')`,
      [id, state, detail, ended],
    );
    const work = moved.rowCount ? await workIn(c, id) : undefined;
    return work ? { work, units: await unitsIn(c, id) } : null;
  });
  moved(id);
  if (!view || state === 'running') return;
  const account = await accountById(deps.db, view.work.accountId);
  if (account) await deps.told?.(viewOf(view.work, view.units), account);
}

const inWords = (
  given: Record<string, unknown>,
  steps: KeptStep[],
  about: Record<string, unknown> | null,
) =>
  [
    ...(about ? [`0. What woke this work: ${JSON.stringify(about).slice(0, 12_000)}`] : []),
    ...steps.flatMap((s, i) => {
      const value = given[String(i + 1)];
      if (value === undefined || (Array.isArray(value) && !value.length)) return [];
      return `${i + 1}. ${s.name}: ${(typeof value === 'string' ? value : JSON.stringify(value)).slice(0, 12_000)}`;
    }),
  ].join('\n');

// What is about to leave, by its work: a timer in memory, set again from the base at a start.
const leaving = new Map<string, NodeJS.Timeout>();
function leaveAt(deps: WorksDeps, id: string, at: Date) {
  clearTimeout(leaving.get(id));
  const timer = setTimeout(
    () => {
      leaving.delete(id);
      void withSystem(deps.db, (c) =>
        c.query(
          `update works set state = 'running', detail = null, leaves_at = null
           where id = $1 and state = 'waiting' and detail = 'soon'`,
          [id],
        ),
      ).then(
        (r) => {
          if (!r.rowCount) return;
          moved(id);
          void advance(deps, id);
        },
        (error: unknown) => deps.onError?.(error),
      );
    },
    Math.max(0, at.getTime() - Date.now()),
  );
  // Written down: a stop of the server loses nothing.
  timer.unref();
  leaving.set(id, timer);
}
/** What a routine does alone outside is said first, and leaves after a while unless it is stopped. */
async function later(deps: WorksDeps, id: string) {
  const at = new Date(Date.now() + (deps.spareMs ?? SPARE_MS));
  await withSystem(deps.db, (c) =>
    c.query('update works set leaves_at = $2 where id = $1', [id, at]),
  );
  await settle(deps, id, 'waiting', 'soon');
  leaveAt(deps, id, at);
}

async function run(deps: WorksDeps, id: string): Promise<void> {
  const { db, hands } = deps;
  const first = await withSystem(db, (c) => workIn(c, id));
  if (first?.state !== 'running') return;
  const account = await accountById(db, first.accountId);
  if (!account) return;
  for (let index = 0; index < first.steps.length; index++) {
    const step = first.steps[index]!;
    let units = (await withSystem(db, (c) => unitsIn(c, id))).filter((u) => u.step === index);
    if (!units.length) {
      const all = await withSystem(db, (c) => unitsIn(c, id));
      const given = { ...givenBy(first.steps, all), ...(first.about ? { 0: first.about } : {}) };
      let inputs: Record<string, unknown>[];
      try {
        inputs = inputsOf(step, given);
      } catch (error) {
        if (!(error instanceof Missing)) throw error;
        await write(db, id, first.accountId, index, [{ input: asked(step), failed: 'missing' }]);
        return settle(deps, id, 'failed', 'missing');
      }
      if (inputs.length > MOST) return settle(deps, id, 'failed', 'too_many');
      await write(
        db,
        id,
        first.accountId,
        index,
        inputs.map((input) => ({ input })),
      );
      moved(id);
      // For nothing in the list, there is nothing to do: the next step is told so.
      if (!inputs.length) continue;
      if (step.asks) return settle(deps, id, 'waiting', 'ask');
      if (inputs.length > MANY && !step.reads) return settle(deps, id, 'waiting', 'many');
      if (step.soon && !step.shown && deps.spareMs !== 0) return later(deps, id);
      units = (await withSystem(db, (c) => unitsIn(c, id))).filter((u) => u.step === index);
    }
    for (const unit of units) {
      if (unit.state !== 'next') continue;
      const before = inWords(
        givenBy(first.steps, await withSystem(db, (c) => unitsIn(c, id))),
        first.steps,
        first.about,
      );
      for (let tries = unit.tries; ;) {
        // Stopped meanwhile: nothing more starts.
        const go = await withSystem(db, (c) =>
          c.query(
            `update work_units set state = 'running', tries = tries + 1, detail = null where id = $1
               and exists (select 1 from works where id = $2 and state = 'running')`,
            [unit.id, id],
          ),
        );
        if (!go.rowCount) return;
        tries += 1;
        moved(id);
        const outcome = await hands
          .act({
            account,
            spaceId: first.spaceId,
            timeZone: first.timeZone,
            step,
            input: unit.input,
            before,
            unit: unit.id,
            work: { id, most: first.most },
            routine: first.origin === 'routine' ? (first.originId ?? undefined) : undefined,
          })
          .catch((error: unknown): Outcome => {
            if (!(error instanceof AppError)) deps.onError?.(error);
            return { state: 'failed', detail: error instanceof AppError ? error.code : 'broken' };
          });
        // Its limit is reached before doing more: this part is done after a yes.
        if (outcome.state === 'failed' && outcome.detail.includes('work_limit')) {
          await withSystem(db, (c) =>
            c.query(`update work_units set state = 'next', tries = 0 where id = $1`, [unit.id]),
          );
          return settle(deps, id, 'waiting', 'limit');
        }
        const again = outcome.state === 'failed' && tries < triesOf(step);
        await withSystem(db, (c) =>
          c.query(
            `update work_units set state = $2, result = $3, detail = $4, call_id = $5,
               ended_at = case when $2 in ('done', 'failed') then now() end where id = $1`,
            [
              unit.id,
              again ? 'next' : outcome.state,
              outcome.state === 'done' ? outcome.result.slice(0, KEPT) : null,
              outcome.state === 'failed' ? outcome.detail.slice(0, 300) : null,
              outcome.state === 'waiting' ? outcome.callId : null,
            ],
          ),
        );
        moved(id);
        if (!again) break;
      }
    }
    const now = (await withSystem(db, (c) => unitsIn(c, id))).filter((u) => u.step === index);
    const state = stateOf(now);
    if (state === 'waiting') return settle(deps, id, 'waiting', 'call');
    if (state === 'unsure') return settle(deps, id, 'waiting', 'unsure');
    if (state === 'failed') return settle(deps, id, 'failed', now[0]!.detail);
    if (state === 'running') return;
  }
  const units = await withSystem(db, (c) => unitsIn(c, id));
  const partly = first.steps.some(
    (_, i) => stateOf(units.filter((u) => u.step === i)) === 'partly',
  );
  await settle(deps, id, partly ? 'failed' : 'done', partly ? 'partly' : null);
}

function inputsOf(step: KeptStep, given: Record<string, unknown>): Record<string, unknown>[] {
  const one = (item?: unknown) => {
    const from = { ...given, ...(item === undefined ? {} : { item }) };
    const input = filled(asked(step), from) as Record<string, unknown>;
    // What is thought about is always words, even when it is one thing taken whole.
    if (step.use !== 'think' || typeof input.ask === 'string') return input;
    return { ask: JSON.stringify(input.ask) };
  };
  if (!step.each) return [one()];
  const word = /^\{?([^{}]+)\}?$/.exec(step.each)?.[1] ?? '';
  const list = at(given, word.split('.'));
  if (!Array.isArray(list)) throw new Missing(step.each);
  return list.map((item: unknown) => one(item));
}

const write = (
  db: Database,
  id: string,
  accountId: string,
  step: number,
  units: { input: Record<string, unknown>; failed?: string }[],
) =>
  withSystem(db, async (c) => {
    for (const [item, { input, failed }] of units.entries())
      await c.query(
        `insert into work_units (work_id, account_id, step, item, input, state, detail)
         values ($1, $2, $3, $4, $5, $6, $7)`,
        [id, accountId, step, item, JSON.stringify(input), failed ? 'failed' : 'next', failed ?? null], // prettier-ignore
      );
  });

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
