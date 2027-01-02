import { spendingFor } from '@trame/plans';
import { type Database, withSystem, type Scoped, AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { type RunResult, clockAt } from '@trame/routines';
import { type WorkView, type WorksDeps, startWork } from '@trame/works';
import {
  type Why,
  type Verdict,
  type Woken,
  type EventState,
  follows,
  TOGETHER,
} from './domain.ts';
import type { Rule } from './sources.ts';

/** What Trame has to say of a rule, put in the person's words by the server. */
export type Said =
  | { kind: 'held'; name: string; why: Why; count: number }
  | { kind: 'waits'; name: string }
  | { kind: 'soon'; name: string }
  | { kind: 'trusted'; name: string }
  | { kind: 'ended'; work: WorkView };
export interface RulesDeps {
  db: Database;
  works: WorksDeps;
  publicUrl: string;
  /** Trame's AI answers one question about what woke a rule. */
  judge: (ask: {
    account: Account;
    question: string;
    about: Record<string, unknown>;
  }) => Promise<Verdict>;
  /** Tells the person by the ways of the routine. */
  tell?: (routineId: string, account: Account, said: Said) => Promise<void>;
  onError?: (error: unknown) => void;
  now?: () => Date;
}

export const RULE = `id, space_id as "spaceId", account_id as "accountId", schedule as "when", action as "what",
  time_zone as "timeZone", paused, trust, tried, seen_at as "seenAt", on_at as "onAt"`;
export type Row = Rule & { seenAt: Date | null; onAt: Date | null };
export const clock = (deps: RulesDeps) => deps.now?.() ?? new Date();

export async function ruleById(db: Database, id: string): Promise<Row | null> {
  return withSystem(
    db,
    async (c) =>
      (
        await c.query<Row>(
          `select ${RULE} from routines where id = $1 and action->>'kind' = 'rule'`,
          [id],
        )
      ).rows[0] ?? null,
  );
}

export const last = (db: Database, id: string, result: RunResult, at: Date) =>
  withSystem(db, (c) =>
    c.query(
      'update routines set last_run_at = $2, last_state = $3, last_detail = $4 where id = $1',
      [id, at, result.state, result.detail],
    ),
  );

// One hand at a time on each rule, in the order things happened.
export const busy = new Map<string, Promise<unknown>>();
export function inTurn<T>(id: string, then: () => Promise<T>): Promise<T> {
  const next = (busy.get(id) ?? Promise.resolve()).catch(() => undefined).then(then);
  const kept = next
    .catch(() => undefined)
    .finally(() => {
      if (busy.get(id) === kept) busy.delete(id);
    });
  busy.set(id, kept);
  return next;
}

/** Writes what became of a case; false when it was already there, so nothing is done twice. */
export async function note(
  c: Scoped,
  rule: Rule,
  woken: Woken,
  state: EventState,
  why: string | null = null,
): Promise<string | null> {
  const made = await c.query<{ id: string }>(
    `insert into routine_events (routine_id, account_id, key, title, about, chain, state, why)
     values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict (routine_id, key) do nothing returning id`,
    [rule.id, rule.accountId, woken.key, woken.title, JSON.stringify(woken.about), woken.chain, state, why], // prettier-ignore
  );
  return made.rows[0]?.id ?? null;
}

/** Begins the work of a case already written down; what cannot begin says why. */
export async function begin(
  deps: RulesDeps,
  rule: Rule,
  account: Account,
  event: {
    id: string;
    key: string;
    title: string;
    about: Record<string, unknown>;
    chain: string[];
  },
): Promise<string | null> {
  const { name, steps, level } = rule.what;
  try {
    const work = await startWork(
      deps.works,
      account,
      rule.spaceId,
      {
        name: event.title ? `${name} · ${event.title}`.slice(0, 120) : name,
        steps,
        timeZone: rule.timeZone,
      },
      {
        origin: 'routine',
        originId: rule.id,
        key: `${rule.id}:${event.key}`,
        about: event.about,
        chain: [...event.chain, rule.id],
        level,
        // Pressed by the person, it goes at once: they are there.
        spare: !event.key.startsWith('press:'),
      },
    );
    await withSystem(deps.db, (c) =>
      c.query(`update routine_events set work_id = $2 where id = $1`, [event.id, work.id]),
    );
    return null;
  } catch (error) {
    if (!(error instanceof AppError)) deps.onError?.(error);
    const why = error instanceof AppError ? error.code : 'broken';
    // Begun before a stop of the server: its work goes on by itself.
    if (why === 'work_already_started') return null;
    await withSystem(deps.db, (c) =>
      c.query(`update routine_events set state = 'failed', why = $2 where id = $1`, [
        event.id,
        why,
      ]),
    );
    return why;
  }
}

/** Takes what woke a rule: what is new, judged when it must be, then begun or held for the person. */
export async function take(
  deps: RulesDeps,
  rule: Rule,
  account: Account,
  found: Woken[],
): Promise<RunResult> {
  const { db } = deps;
  const { judged } = rule.what.if;
  const known = await withSystem(
    db,
    async (c) =>
      new Set(
        (
          await c.query<{ key: string }>(
            'select key from routine_events where routine_id = $1 and key = any($2)',
            [rule.id, found.map((w) => w.key)],
          )
        ).rows.map((r) => r.key),
      ),
  );
  const fresh = found.filter((w) => !known.has(w.key) && follows(w.chain, rule.id));
  if (!fresh.length) return { state: 'nothing', detail: null };
  const hold = async (some: Woken[], why: Why) => {
    const ids = await withSystem(db, async (c) => {
      const made = [];
      for (const w of some) made.push(await note(c, rule, w, 'held', why));
      return made.filter(Boolean);
    });
    if (ids.length)
      await deps.tell?.(rule.id, account, {
        kind: 'held',
        name: rule.what.name,
        why,
        count: ids.length,
      });
  };
  if (fresh.length > TOGETHER) {
    await hold(fresh, 'many');
    return { state: 'sent', detail: 'held' };
  }
  const today = clockAt(clock(deps), rule.timeZone).slice(0, 10);
  let begun = await withSystem(
    db,
    async (c) =>
      (
        await c.query<{ n: number }>(
          `select count(*)::int as n from routine_events where routine_id = $1 and state = 'started'
             and (created_at at time zone $3)::date = $2::date`,
          [rule.id, today, rule.timeZone],
        )
      ).rows[0]!.n,
  );
  const unsure: Woken[] = [];
  const over: Woken[] = [];
  let did = 0;
  let wrong: string | null = null;
  for (const woken of fresh) {
    const verdict = judged
      ? await spendingFor({ routine: { id: rule.id }, behind: true }, () =>
          deps.judge({ account, question: judged, about: woken.about }),
        )
      : 'yes';
    if (verdict === 'no') await withSystem(db, (c) => note(c, rule, woken, 'no'));
    else if (verdict === 'unsure') unsure.push(woken);
    else if (begun >= rule.what.perDay) over.push(woken);
    else {
      const id = await withSystem(db, (c) => note(c, rule, woken, 'started'));
      if (!id) continue;
      begun += 1;
      const why = await begin(deps, rule, account, { ...woken, id });
      if (why) wrong = why;
      else did += 1;
    }
  }
  if (unsure.length) await hold(unsure, 'unsure');
  if (over.length) await hold(over, 'limit');
  if (wrong) return { state: 'failed', detail: wrong };
  if (did) return { state: 'sent', detail: null };
  return unsure.length || over.length
    ? { state: 'sent', detail: 'held' }
    : { state: 'nothing', detail: null };
}
