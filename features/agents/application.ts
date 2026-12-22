import { createHash, randomBytes } from 'node:crypto';
import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Scoped,
} from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { AgentInput, AgentPatch, KEY_PREFIX, type Right } from './domain.ts';

export interface Agent {
  id: string;
  spaceId: string;
  accountId: string;
  name: string;
  keyTail: string;
  rights: Record<string, Right>;
  dailyLimit: number;
  wakeUrl: string | null;
  paused: boolean;
  revokedAt: string | null;
  createdAt: string;
}

/** What a Change sets on an agent: compared to undo it. */
export interface AgentState {
  name: string;
  rights: Record<string, Right>;
  dailyLimit: number;
  wakeUrl: string | null;
  paused: boolean;
  revoked: boolean;
}

export const agentState = (a: Agent): AgentState => ({
  name: a.name,
  rights: a.rights,
  dailyLimit: a.dailyLimit,
  wakeUrl: a.wakeUrl,
  paused: a.paused,
  revoked: a.revokedAt !== null,
});

const COLUMNS = `id, space_id as "spaceId", account_id as "accountId", name, key_tail as "keyTail",
  rights, daily_limit as "dailyLimit", wake_url as "wakeUrl", paused, revoked_at as "revokedAt",
  created_at as "createdAt"`;

export const keyHash = (key: string) => createHash('sha256').update(key).digest('hex');

/** A new key: `trm_` and 32 random characters. */
export function newKey(): { key: string; hash: string; tail: string } {
  const key = `${KEY_PREFIX}${randomBytes(24).toString('base64url')}`;
  return { key, hash: keyHash(key), tail: key.slice(-4) };
}

async function journal(
  c: Scoped,
  account: Account,
  kind: string,
  subject: string,
  data: Record<string, unknown>,
) {
  await recordJournal(c, { accountId: account.id, actor: account.email, kind, subject, data });
}

function invalid(error: { issues: { path: PropertyKey[] }[] }) {
  return new AppError('invalid_agent', 400, {
    path: error.issues[0]?.path.map(String).join('.') ?? '',
  });
}

/** Rights name only apps of the space, or its collections on their own (spec 021). */
async function checkRights(c: Scoped, spaceId: string, rights: Record<string, Right>) {
  const ids = Object.keys(rights);
  if (!ids.length) return;
  const found = await c.query(
    `select id from apps where space_id = $1 and id = any($2::uuid[])
     union select id from types where space_id = $1 and app_id is null and id = any($2::uuid[])`,
    [spaceId, ids],
  );
  if (found.rowCount !== ids.length) throw new AppError('app_not_found', 404);
}

export async function agentIn(c: Scoped, spaceId: string, id: string): Promise<Agent | null> {
  return (
    (
      await c.query<Agent>(`select ${COLUMNS} from agents where id = $1 and space_id = $2`, [
        id,
        spaceId,
      ])
    ).rows[0] ?? null
  );
}

/** Saves an agent inside a Change's transaction; its key comes hashed. */
export async function createAgentIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  input: unknown,
  key: { hash: string; tail: string },
): Promise<Agent> {
  const parsed = AgentInput.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error);
  await checkRights(c, spaceId, parsed.data.rights);
  const row = (
    await c.query<Agent>(
      `insert into agents (space_id, account_id, name, key_hash, key_tail, rights, daily_limit, wake_url)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning ${COLUMNS}`,
      [
        spaceId,
        account.id,
        parsed.data.name,
        key.hash,
        key.tail,
        JSON.stringify(parsed.data.rights),
        parsed.data.dailyLimit,
        parsed.data.wakeUrl,
      ],
    )
  ).rows[0]!;
  await journal(c, account, 'agents.created', row.id, { space: spaceId });
  return row;
}

/** Changes an agent (rights, limit, address, pause, removal); returns before and after. */
export async function updateAgentIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  id: string,
  patch: unknown,
  revoke?: boolean,
): Promise<{ before: AgentState; after: AgentState }> {
  const parsed = AgentPatch.safeParse(patch);
  if (!parsed.success) throw invalid(parsed.error);
  const current = (
    await c.query<Agent>(
      `select ${COLUMNS} from agents where id = $1 and space_id = $2 for update`,
      [id, spaceId],
    )
  ).rows[0];
  if (!current) throw new AppError('agent_not_found', 404);
  const before = agentState(current);
  const given = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
  const after: AgentState = {
    ...before,
    ...given,
    ...(revoke === undefined ? {} : { revoked: revoke }),
  };
  if (before.revoked && after.revoked && revoke === undefined)
    throw new AppError('agent_not_found', 404);
  await checkRights(c, spaceId, after.rights);
  await c.query(
    `update agents set name = $3, rights = $4, daily_limit = $5, wake_url = $6, paused = $7,
       revoked_at = case when $8 then coalesce(revoked_at, now()) else null end
     where id = $1 and space_id = $2`,
    [
      id,
      spaceId,
      after.name,
      JSON.stringify(after.rights),
      after.dailyLimit,
      after.wakeUrl,
      after.paused,
      after.revoked,
    ],
  );
  await journal(c, account, 'agents.updated', id, { space: spaceId });
  return { before, after };
}

/** A new key for an agent: the old one stops at once (not a Change, never undone). */
export async function rotateKey(
  db: Database,
  account: Account,
  spaceId: string,
  id: string,
): Promise<{ key: string }> {
  await requireRole(db, account.id, spaceId, 'apply');
  const key = newKey();
  return withSystem(db, async (c) => {
    const done = await c.query(
      `update agents set key_hash = $3, key_tail = $4
       where id = $1 and space_id = $2 and revoked_at is null`,
      [id, spaceId, key.hash, key.tail],
    );
    if (!done.rowCount) throw new AppError('agent_not_found', 404);
    await journal(c, account, 'agents.key_rotated', id, { space: spaceId });
    return { key: key.key };
  });
}

export interface AgentView extends Agent {
  usedToday: number;
  routines: { id: string; text: string }[];
  recent: { id: string; createdAt: string; state: string; said: string; ops: number }[];
}

/** The agents of a space with today's use, their routines and latest changes. */
export async function listAgents(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<AgentView[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const agents = (
      await c.query<Agent & { usedToday: number }>(
        `select ${COLUMNS}, coalesce((select calls from agent_usage u
           where u.agent_id = agents.id and u.day = current_date), 0) as "usedToday"
         from agents where space_id = $1 and revoked_at is null order by created_at, id`,
        [spaceId],
      )
    ).rows;
    const out: AgentView[] = [];
    for (const agent of agents) {
      const routines = (
        await c.query<{ id: string; text: string }>(
          `select id, action->>'text' as text from routines
           where space_id = $1 and action->>'kind' = 'agent' and action->>'agent' = $2`,
          [spaceId, agent.id],
        )
      ).rows;
      const recent = (
        await c.query<{ id: string; createdAt: string; state: string; said: string; ops: number }>(
          `select id, created_at as "createdAt", state, said, jsonb_array_length(ops) as ops
           from changes where space_id = $1 and via = 'api' and agent = $2
           order by created_at desc, id limit 5`,
          [spaceId, agent.name],
        )
      ).rows;
      out.push({ ...agent, routines, recent });
    }
    return out;
  });
}

export interface AgentPerson {
  agent: Agent;
  account: { id: string; email: string };
}

/** The agent a key opens, with the person who gave it; null when unknown or removed. */
export async function agentOfKey(db: Database, key: string): Promise<AgentPerson | null> {
  if (!key.startsWith(KEY_PREFIX)) return null;
  return withSystem(db, async (c) => {
    const agent = (
      await c.query<Agent>(
        `select ${COLUMNS} from agents where key_hash = $1 and revoked_at is null`,
        [keyHash(key)],
      )
    ).rows[0];
    if (!agent) return null;
    const account = (
      await c.query<{ id: string; email: string }>('select id, email from accounts where id = $1', [
        agent.accountId,
      ])
    ).rows[0];
    return account ? { agent, account } : null;
  });
}

/** Counts one call of the day; false when the limit is already reached. */
export async function countCall(db: Database, agent: Agent): Promise<boolean> {
  return withSystem(db, async (c) => {
    const calls = (
      await c.query<{ calls: number }>(
        `insert into agent_usage (agent_id, day, calls) values ($1, current_date, 1)
         on conflict (agent_id, day) do update set calls = agent_usage.calls + 1
         where agent_usage.calls < $2
         returning calls`,
        [agent.id, agent.dailyLimit],
      )
    ).rows[0];
    return Boolean(calls);
  });
}

/** A routine's call: kept for the agent to read with its key. Returns the wake's id. */
export async function wakeAgentIn(
  c: Scoped,
  agentId: string,
  routineId: string,
  text: string,
): Promise<string> {
  return (
    await c.query<{ id: string }>(
      'insert into agent_wakes (agent_id, routine_id, text) values ($1, $2, $3) returning id',
      [agentId, routineId, text],
    )
  ).rows[0]!.id;
}

/** The words of a wake, for the agent it was meant for. */
export async function readWake(
  db: Database,
  key: string,
  wakeId: string,
): Promise<{
  id: string;
  text: string;
  space: string;
  createdAt: string;
  skill: { id: string; name: string; description: string; body: string } | null;
}> {
  const found = await agentOfKey(db, key);
  if (!found) throw new AppError('unauthorized', 401);
  return withSystem(db, async (c) => {
    const wake = (
      await c.query<{ id: string; text: string; createdAt: string; skillId: string | null }>(
        `update agent_wakes set read_at = coalesce(read_at, now())
         where id = $1 and agent_id = $2
         returning id, text, created_at as "createdAt", skill_id as "skillId"`,
        [wakeId, found.agent.id],
      )
    ).rows[0];
    if (!wake) throw new AppError('wake_not_found', 404);
    // The skill that says how, read as it is now (a later edit of the skill applies).
    const skill = wake.skillId
      ? ((
          await c.query<{ id: string; name: string; description: string; body: string }>(
            'select id, name, description, body from skills where id = $1 and space_id = $2',
            [wake.skillId, found.agent.spaceId],
          )
        ).rows[0] ?? null)
      : null;
    return {
      id: wake.id,
      text: wake.text,
      createdAt: wake.createdAt,
      space: found.agent.spaceId,
      skill,
    };
  });
}
