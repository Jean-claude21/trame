import { withSystem, type Database } from '@trame/platform';
import { accountById, type Account } from '@trame/accounts';
import type { RunResult } from '@trame/routines';
import type { WorkView } from '@trame/works';
import { type Woken, TRUSTED, trustAfter } from './domain.ts';
import { wokenSince } from './sources.ts';
import { type RulesDeps, inTurn, ruleById, clock, take, last, busy, begin } from './taking.ts';

/** Looks at what happened since the last look of one rule, or at its hour. */
function look(deps: RulesDeps, id: string): Promise<RunResult> {
  return inTurn(id, async () => {
    const rule = await ruleById(deps.db, id);
    const account = rule && (await accountById(deps.db, rule.accountId));
    if (!account || rule.paused) return { state: 'nothing', detail: null };
    const now = clock(deps);
    // A minute back: two writes may end in another order than they began. Each case is done once anyway.
    const since = new Date(
      Math.max((rule.seenAt ?? now).getTime() - 60_000, rule.onAt?.getTime() ?? 0),
    );
    const { woken } = await wokenSince(deps.db, account, rule, since, now, deps.publicUrl);
    const result = await take(deps, rule, account, woken);
    await withSystem(deps.db, (c) =>
      c.query('update routines set seen_at = greatest(seen_at, $2) where id = $1', [id, now]),
    );
    return result;
  });
}

/** Every rule that one kind of thing wakes, for a space or a person. */
async function waking(
  db: Database,
  on: 'entry' | 'mail' | 'routine',
  of: string | null,
): Promise<string[]> {
  return withSystem(db, async (c) =>
    (
      await c.query<{ id: string }>(
        `select id from routines where action->>'kind' = 'rule' and not paused and schedule->>'on' = $1
           and ($2::uuid is null or case $1 when 'entry' then space_id when 'mail' then account_id
             else (schedule->>'routine')::uuid end = $2)`,
        [on, of],
      )
    ).rows.map((r) => r.id),
  );
}

export interface Rules {
  /** A space was written in: looked at shortly after, once for several writes together. */
  wrote: (spaceId: string) => void;
  mailed: (accountId: string) => void;
  /** A routine of another kind has done what it is for. */
  ended: (routine: { id: string; name: string }, at: Date) => void;
  /** At its hour: everything its collection holds is looked at. */
  hour: (routineId: string) => Promise<RunResult>;
  /** A work of a rule came to its end, or waits. */
  worked: (work: WorkView, account: Account) => Promise<void>;
  idle: () => Promise<void>;
  stop: () => void;
}

/**
 * The rules at work. Nothing is asked of the database in a loop: a write, a mail, an end or an hour wakes
 * them, and what happened while the server was stopped is looked at once, at its start.
 */
export async function startRules(deps: RulesDeps, patience = 1500): Promise<Rules> {
  const { db } = deps;
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const going = new Set<Promise<unknown>>();
  const follow = (work: Promise<unknown>) => {
    const kept: Promise<unknown> = work
      .catch((error: unknown) => deps.onError?.(error))
      .finally(() => going.delete(kept));
    going.add(kept);
  };
  const each = async (on: 'entry' | 'mail' | 'routine', of: string | null) => {
    for (const id of await waking(db, on, of)) {
      const result = await look(deps, id);
      if (result.state !== 'nothing') await last(db, id, result, clock(deps));
    }
  };
  const soon = (on: 'entry' | 'mail', of: string) => {
    const key = on + of;
    clearTimeout(timers.get(key));
    timers.set(
      key,
      setTimeout(() => {
        timers.delete(key);
        follow(each(on, of));
      }, patience),
    );
  };
  /** From the end of a routine, whatever its kind, to those that follow it. */
  const after = async (id: string, woken: Woken) => {
    for (const next of await waking(db, 'routine', id))
      await inTurn(next, async () => {
        const rule = await ruleById(db, next);
        const account = rule && (await accountById(db, rule.accountId));
        if (!account || rule.paused) return;
        const result = await take(deps, rule, account, [woken]);
        if (result.state !== 'nothing') await last(db, next, result, clock(deps));
      });
  };

  const rules: Rules = {
    wrote: (spaceId) => {
      soon('entry', spaceId);
      follow(undone(deps, spaceId));
    },
    mailed: (accountId) => soon('mail', accountId),
    ended: ({ id, name }, at) =>
      follow(
        after(id, {
          key: `${id}:${at.toISOString()}`,
          title: name,
          about: { title: name, today: at.toISOString().slice(0, 10) },
          chain: [id],
          at: at.toISOString(),
        }),
      ),
    hour: (id) => look(deps, id),
    worked: async (work, account) => {
      if (work.origin !== 'routine' || !work.originId) return;
      const rule = await ruleById(db, work.originId);
      if (!rule) return;
      const { name } = rule.what;
      if (work.state === 'waiting')
        return deps.tell?.(rule.id, account, { kind: work.leaves ? 'soon' : 'waits', name });
      const went = work.state !== 'done' ? 'wrong' : work.agreed ? 'agreed' : 'alone';
      const trust = await trusted(db, rule.id, went);
      if (work.state !== 'stopped') await deps.tell?.(rule.id, account, { kind: 'ended', work });
      if (trust === TRUSTED && went === 'agreed' && rule.what.level !== 'alone')
        await deps.tell?.(rule.id, account, { kind: 'trusted', name });
      if (work.state === 'done')
        follow(
          after(rule.id, {
            key: work.id,
            title: work.name,
            about: { title: work.name, answer: work.answer ?? '', today: work.createdAt.toISOString().slice(0, 10) }, // prettier-ignore
            chain: work.chain,
            at: new Date().toISOString(),
          }),
        );
    },
    idle: async () => {
      while (going.size || busy.size) await Promise.all([...going, ...busy.values()]);
    },
    stop: () => {
      for (const timer of timers.values()) clearTimeout(timer);
    },
  };
  // Written down and not begun when the server stopped, then what happened meanwhile.
  const left = await withSystem(
    db,
    async (c) =>
      (
        await c.query<{ id: string; routine: string } & Omit<Woken, 'at'>>(
          `select id, routine_id as routine, key, title, about, chain from routine_events
           where state = 'started' and work_id is null`,
        )
      ).rows,
  );
  for (const event of left)
    follow(
      (async () => {
        const rule = await ruleById(db, event.routine);
        const account = rule && (await accountById(db, rule.accountId));
        if (account) await begin(deps, rule, account, event);
      })(),
    );
  for (const on of ['entry', 'mail', 'routine'] as const) follow(each(on, null));
  return rules;
}

/** Keeps how a work went; a thing gone wrong takes back the right to do it alone. */
async function trusted(db: Database, id: string, went: 'agreed' | 'alone' | 'wrong') {
  return withSystem(db, async (c) => {
    const now = (
      await c.query<{ trust: number }>('select trust from routines where id = $1 for update', [id])
    ).rows[0];
    if (!now) return 0;
    const trust = trustAfter(now.trust, went);
    await c.query(
      `update routines set trust = $2, action = case when $3 and action->>'level' = 'alone'
         then jsonb_set(action, '{level}', '"ask"') else action end where id = $1`,
      [id, trust, went === 'wrong'],
    );
    return trust;
  });
}

/** What a rule wrote and the person undid: it asks again from now on. */
async function undone({ db }: RulesDeps, spaceId: string) {
  const wrong = await withSystem(
    db,
    async (c) =>
      (
        await c.query<{ id: string }>(
          `select distinct w.origin_id as id from changes h join work_units u on u.id = h.unit_id
           join works w on w.id = u.work_id join routines r on r.id = w.origin_id
           where h.space_id = $1 and h.state = 'undone' and h.undone_at > now() - interval '1 minute'
             and w.origin = 'routine' and (r.trust > 0 or r.action->>'level' = 'alone')`,
          [spaceId],
        )
      ).rows,
  );
  for (const { id } of wrong) await trusted(db, id, 'wrong');
}
