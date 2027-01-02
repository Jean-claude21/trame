import { withSystem, AppError, type Database } from '@trame/platform';
import { accountById } from '@trame/accounts';
import {
  type WorkState,
  type KeptStep,
  SPARE_MS,
  givenBy,
  Missing,
  asked,
  MOST,
  MANY,
  triesOf,
  stateOf,
  filled,
  at,
} from './domain.ts';
import { type WorksDeps, workIn, unitsIn, moved, viewOf, type Outcome, KEPT } from './kept.ts';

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

export async function settle(deps: WorksDeps, id: string, state: WorkState, detail: string | null) {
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
export function leaveAt(deps: WorksDeps, id: string, at: Date) {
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
