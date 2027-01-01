import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { spendingFor } from '@trame/plans';
import { AppError, withAccount, withSystem, type Database, type Scoped } from '@trame/platform';
import { accountById, type Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import type { RunResult } from '@trame/routines';
import { clockAt } from '@trame/routines';
import { startWork, type WorksDeps, type WorkView } from '@trame/works';
import {
  follows,
  Held,
  TOGETHER,
  TRIAL_DAYS,
  TRIAL_JUDGED,
  TRUSTED,
  trustAfter,
  type EventState,
  type Verdict,
  type Why,
  type Woken,
} from './domain.ts';
import { entriesNow } from '@trame/entries';
import { pressedOn, wokenSince, type Rule } from './sources.ts';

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

const RULE = `id, space_id as "spaceId", account_id as "accountId", schedule as "when", action as "what",
  time_zone as "timeZone", paused, trust, tried, seen_at as "seenAt", on_at as "onAt"`;
type Row = Rule & { seenAt: Date | null; onAt: Date | null };
const clock = (deps: RulesDeps) => deps.now?.() ?? new Date();

async function ruleById(db: Database, id: string): Promise<Row | null> {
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

const last = (db: Database, id: string, result: RunResult, at: Date) =>
  withSystem(db, (c) =>
    c.query(
      'update routines set last_run_at = $2, last_state = $3, last_detail = $4 where id = $1',
      [id, at, result.state, result.detail],
    ),
  );

// One hand at a time on each rule, in the order things happened.
const busy = new Map<string, Promise<unknown>>();
function inTurn<T>(id: string, then: () => Promise<T>): Promise<T> {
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
async function note(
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
async function begin(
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
async function take(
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

export interface Trial {
  days: number;
  /** How many things were looked at, and how many met the conditions. */
  seen: number;
  found: number;
  cases: { title: string; at: string; verdict: Verdict | null }[];
  steps: { name: string; does: 'reads' | 'writes' | 'sends' }[];
  at: string;
}

async function mine(db: Database, account: Account, spaceId: string, id: string): Promise<Row> {
  await requireRole(db, account.id, spaceId, 'apply');
  const rule = await ruleById(db, id);
  if (rule?.spaceId !== spaceId) throw new AppError('routine_not_found', 404);
  if (rule.accountId !== account.id) throw new AppError('routine_not_yours', 403);
  return rule;
}

/** What the rule would have caught over the last month: it writes nothing and sends nothing. */
export async function tryRule(
  deps: RulesDeps,
  account: Account,
  spaceId: string,
  id: string,
): Promise<Trial> {
  const { db } = deps;
  const rule = await mine(db, account, spaceId, id);
  const steps: Trial['steps'] = [];
  for (const step of rule.what.steps as never[]) {
    const { reads } = await deps.works.hands.check(account, step);
    const { use, name } = step as { use: string; name: string };
    steps.push({ name, does: reads ? 'reads' : use === 'tool' ? 'sends' : 'writes' });
  }
  const now = clock(deps);
  const since = new Date(now.getTime() - TRIAL_DAYS * 86_400_000);
  const { seen, woken } = await wokenSince(db, account, rule, since, now, deps.publicUrl);
  // The latest first: it is what the person remembers.
  const shown = woken.toReversed().slice(0, TRIAL_JUDGED);
  const { judged } = rule.what.if;
  const verdicts = await Promise.all(
    shown.map((w) =>
      judged ? deps.judge({ account, question: judged, about: w.about }) : Promise.resolve(null),
    ),
  );
  const trial: Trial = {
    days: rule.when.kind === 'event' && rule.when.on !== 'press' ? TRIAL_DAYS : 0,
    seen,
    found: woken.length,
    cases: shown.map((w, i) => ({ title: w.title, at: w.at, verdict: verdicts[i]! })),
    steps,
    at: now.toISOString(),
  };
  // Changed meanwhile, it is another rule: this trial says nothing of it.
  const kept = await withSystem(db, (c) =>
    c.query(
      `update routines set tried_at = $2, tried = $3 where id = $1 and action = $4 and schedule = $5`,
      [id, now, JSON.stringify(trial), JSON.stringify(rule.what), JSON.stringify(rule.when)],
    ),
  );
  if (!kept.rowCount) throw new AppError('change_conflict', 409);
  return trial;
}

export interface Button {
  id: string;
  name: string;
}

/** The entry of a button, when it is of its collection. */
async function entryFor(db: Database, account: Account, spaceId: string, id: string) {
  const entry = z.uuid().safeParse(id).success
    ? (await entriesNow(db, account, spaceId, [id]))[0]
    : undefined;
  if (!entry) throw new AppError('entry_not_found', 404);
  return entry;
}

/** The person's own buttons that show on an entry (spec 111): those whose conditions hold now. */
export async function buttonsOn(
  deps: RulesDeps,
  account: Account,
  spaceId: string,
  entryId: string,
): Promise<Button[]> {
  await requireRole(deps.db, account.id, spaceId, 'read');
  const entry = await entryFor(deps.db, account, spaceId, entryId);
  const found = await withSystem(
    deps.db,
    async (c) =>
      (
        await c.query<Row>(
          `select ${RULE} from routines where space_id = $1 and account_id = $2 and not paused
             and action->>'kind' = 'rule' and schedule->>'on' = 'press' and schedule->>'type' = $3
           order by created_at, id limit 20`,
          [spaceId, account.id, entry.typeId],
        )
      ).rows,
  );
  const now = clock(deps);
  const shown = await Promise.all(
    found.map((rule) => pressedOn(deps.db, account, rule, entry, now, deps.publicUrl)),
  );
  return found.filter((_, i) => shown[i]).map((rule) => ({ id: rule.id, name: rule.what.name }));
}

/**
 * A button pressed on an entry: its steps begin as a work, with the same agreement and the same limits
 * as any rule. While that work goes on, or just after, the same press is the same work.
 */
export async function press(
  deps: RulesDeps,
  account: Account,
  spaceId: string,
  id: string,
  input: unknown,
): Promise<{ work: string }> {
  const parsed = z.object({ entry: z.uuid() }).safeParse(input);
  if (!parsed.success) throw new AppError('entry_not_found', 404);
  const { db } = deps;
  await mine(db, account, spaceId, id);
  return inTurn(id, async () => {
    const rule = await mine(db, account, spaceId, id);
    if (rule.when.kind !== 'event' || rule.when.on !== 'press')
      throw new AppError('invalid_routine', 400, { path: 'when' });
    if (rule.paused) throw new AppError('button_off', 409);
    const entry = await entryFor(db, account, spaceId, parsed.data.entry);
    const now = clock(deps);
    const about =
      entry.typeId === rule.when.type
        ? await pressedOn(db, account, rule, entry, now, deps.publicUrl)
        : null;
    if (!about) throw new AppError('button_not_here', 409);
    const today = clockAt(now, rule.timeZone).slice(0, 10);
    const { going, begun } = await withSystem(db, async (c) => ({
      going: (
        await c.query<{ id: string }>(
          `select w.id from routine_events e join works w on w.id = e.work_id
           where e.routine_id = $1 and e.about->>'id' = $2
             and (w.state in ('running', 'waiting') or e.created_at > now() - interval '5 seconds')
           order by e.created_at desc limit 1`,
          [rule.id, entry.id],
        )
      ).rows[0]?.id,
      begun: (
        await c.query<{ n: number }>(
          `select count(*)::int as n from routine_events where routine_id = $1 and state = 'started'
             and (created_at at time zone $3)::date = $2::date`,
          [rule.id, today, rule.timeZone],
        )
      ).rows[0]!.n,
    }));
    if (going) return { work: going };
    if (begun >= rule.what.perDay) throw new AppError('button_limit', 409);
    const woken = { ...about, key: `press:${randomUUID()}` };
    const event = await withSystem(db, (c) => note(c, rule, woken, 'started'));
    const why = await begin(deps, rule, account, { ...woken, id: event! });
    if (why) throw new AppError(why, 409);
    const work = await withSystem(
      db,
      async (c) =>
        (
          await c.query<{ work: string }>(
            'select work_id as work from routine_events where id = $1',
            [event],
          )
        ).rows[0]!.work,
    );
    await last(db, rule.id, { state: 'sent', detail: null }, now);
    return { work };
  });
}

export interface HeldRow {
  id: string;
  routineId: string;
  title: string;
  why: Why;
  at: Date;
}
/** What waits for the person's word, in a space or everywhere. */
export async function heldFor(
  db: Database,
  account: Account,
  spaceId?: string,
): Promise<HeldRow[]> {
  return withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<HeldRow>(
          `select e.id, e.routine_id as "routineId", e.title, e.why, e.created_at as at
         from routine_events e join routines r on r.id = e.routine_id
         where e.account_id = $1 and e.state = 'held' and ($2::uuid is null or r.space_id = $2)
         order by e.created_at, e.id limit 500`,
          [account.id, spaceId ?? null],
        )
      ).rows,
  );
}

/** The person's word on what a rule holds: do them, or leave them. */
export async function decideHeld(
  deps: RulesDeps,
  account: Account,
  spaceId: string,
  id: string,
  input: unknown,
): Promise<{ begun: number; left: number }> {
  const parsed = Held.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_routine', 400, { path: 'answer' });
  const rule = await mine(deps.db, account, spaceId, id);
  const { answer, events } = parsed.data;
  const chosen = await withSystem(
    deps.db,
    async (c) =>
      (
        await c.query<{ id: string } & Omit<Woken, 'at'>>(
          `update routine_events set state = $3, created_at = now() where routine_id = $1 and state = 'held'
             and ($2::uuid[] is null or id = any($2)) returning id, key, title, about, chain`,
          [id, events ?? null, answer === 'go' ? 'started' : 'left'],
        )
      ).rows,
  );
  let begun = 0;
  if (answer === 'go')
    for (const event of chosen) if (!(await begin(deps, rule, account, event))) begun += 1;
  return { begun, left: answer === 'leave' ? chosen.length : 0 };
}
