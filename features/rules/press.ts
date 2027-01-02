import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { type Database, AppError, withSystem, withAccount } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { clockAt } from '@trame/routines';
import { type Verdict, TRIAL_DAYS, TRIAL_JUDGED, type Why, Held, type Woken } from './domain.ts';
import { entriesNow } from '@trame/entries';
import { wokenSince, pressedOn } from './sources.ts';
import {
  type Row,
  ruleById,
  type RulesDeps,
  clock,
  RULE,
  inTurn,
  note,
  begin,
  last,
} from './taking.ts';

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
