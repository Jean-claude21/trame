import { type Database, withSystem, AppError, recordJournal, withAccount } from '@trame/platform';
import type { Account } from '@trame/accounts';
import {
  type ToolLink,
  type ToolSecrets,
  withRights,
  doorReason,
  doorWords,
  NewTool,
  MAX_TOOLS,
  ToolPatch,
} from './domain.ts';
import { HOUSE } from './house.ts';
import {
  type Tools,
  type ToolRow,
  vaultOf,
  contextOf,
  type Tool,
  rowOf,
  shown,
} from './application.ts';

/** The tool as the door takes it: its secrets open, and a way to keep what a sign-in renews. */
export function linkOf(db: Database, tools: Tools, row: ToolRow): ToolLink {
  const vault = vaultOf(tools);
  return {
    id: row.id,
    kind: row.kind,
    address: row.address,
    auth: row.auth,
    secrets: row.sealed
      ? (JSON.parse(vault.open(row.sealed, contextOf(row.id))) as ToolSecrets)
      : {},
    save: async (secrets) => {
      await withSystem(db, (c) =>
        c.query('update tools set sealed = $2 where id = $1', [
          row.id,
          vault.seal(JSON.stringify(secrets), contextOf(row.id)),
        ]),
      );
    },
  };
}

/** One at a time for a tool: a sign-in renewed twice at once would lose the second answer. */
const turns = new Map<string, Promise<unknown>>();
export async function inTurn<T>(id: string, run: () => Promise<T>): Promise<T> {
  const before = turns.get(id) ?? Promise.resolve();
  const mine = before.catch(() => undefined).then(run);
  turns.set(id, mine);
  try {
    return await mine;
  } finally {
    if (turns.get(id) === mine) turns.delete(id);
  }
}

export async function setState(
  db: Database,
  id: string,
  state: Tool['state'],
  detail: string | null,
  words: string | null = null,
) {
  await withSystem(db, (c) =>
    c.query('update tools set state = $2, detail = $3, words = $4 where id = $1', [
      id,
      state,
      detail,
      words,
    ]),
  );
}

/** Asks the tool what it can do, and keeps the rights already given. */
export async function refreshTool(
  db: Database,
  tools: Tools,
  account: Account,
  id: string,
): Promise<Tool> {
  await inTurn(id, async () => {
    const row = await rowOf(db, account, id);
    if (row.address === HOUSE) return;
    try {
      const found = await tools.door.actions(linkOf(db, tools, row));
      await withSystem(db, (c) =>
        c.query(
          `update tools set actions = $2, state = 'connected', detail = null, words = null, checked_at = now() where id = $1`,
          [id, JSON.stringify(withRights(found, row.actions))],
        ),
      );
    } catch (error) {
      const reason = doorReason(error);
      const signIn = reason === 'sign_in' && row.auth === 'oauth';
      await setState(
        db,
        id,
        signIn ? 'sign_in' : 'broken',
        signIn ? null : reason,
        signIn ? null : doorWords(error),
      );
    }
  });
  return shown(await rowOf(db, account, id));
}

/** Connects a new tool: its key is sealed, then it says what it can do (or asks for a sign-in). */
export async function addTool(
  db: Database,
  tools: Tools,
  account: Account,
  input: unknown,
): Promise<Tool> {
  const vault = vaultOf(tools);
  const parsed = NewTool.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_tool', 400, { path: parsed.error.issues[0]?.path.join('.') });
  const t = parsed.data;
  const id = await withSystem(db, async (c) => {
    const count = (
      await c.query<{ n: number }>(
        'select count(*)::int as n from tools where account_id = $1 and address <> $2',
        [account.id, HOUSE],
      )
    ).rows[0]!.n;
    if (count >= MAX_TOOLS) throw new AppError('too_many_tools', 400, { max: MAX_TOOLS });
    // An AI calls a tool by its name: a second account of the same service gets its own.
    const names = new Set(
      (
        await c.query<{ name: string }>(
          'select lower(name) as name from tools where account_id = $1',
          [account.id],
        )
      ).rows.map((r) => r.name),
    );
    let name = t.name;
    for (let n = 2; names.has(name.toLowerCase()); n++) name = `${t.name.slice(0, 54)} ${n}`;
    const made = (
      await c.query<{ id: string }>(
        `insert into tools (account_id, name, kind, address, auth, preset, notes)
         values ($1, $2, $3, $4, $5, $6, $7) returning id`,
        [account.id, name, t.kind, t.address, t.auth, t.preset ?? null, t.notes],
      )
    ).rows[0]!.id;
    if (t.key)
      await c.query('update tools set sealed = $2 where id = $1', [
        made,
        vault.seal(JSON.stringify({ key: t.key, header: t.header }), contextOf(made)),
      ]);
    await recordJournal(c, {
      accountId: account.id,
      actor: account.email,
      kind: 'tool.added',
      subject: made,
      data: { name },
    });
    return made;
  });
  return t.auth === 'oauth'
    ? shown(await rowOf(db, account, id))
    : refreshTool(db, tools, account, id);
}

export async function patchTool(
  db: Database,
  tools: Tools,
  account: Account,
  id: string,
  input: unknown,
): Promise<Tool> {
  const parsed = ToolPatch.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_tool', 400, { path: parsed.error.issues[0]?.path.join('.') });
  const { name, notes, paused, key, actions } = parsed.data;
  await inTurn(id, async () => {
    const row = await rowOf(db, account, id);
    const next = row.actions.map((a) => {
      const said = actions?.[a.name];
      if (!said) return a;
      const inner = said.inner ? a.inner?.filter((n) => said.inner!.includes(n)) : a.inner;
      return {
        ...a,
        right: said.right ?? a.right,
        fixed: said.fixed ?? a.fixed,
        ...(inner ? { inner } : {}),
      };
    });
    await withSystem(db, (c) =>
      c.query('update tools set name = $2, notes = $3, paused = $4, actions = $5 where id = $1', [
        id,
        name ?? row.name,
        notes ?? row.notes,
        paused ?? row.paused,
        JSON.stringify(next),
      ]),
    );
    if (key) {
      const link = linkOf(db, tools, row);
      await link.save({ ...link.secrets, key });
    }
  });
  return key ? refreshTool(db, tools, account, id) : shown(await rowOf(db, account, id));
}

/** Living accesses, in memory only. */
const livingAccess = new Map<string, { token: string; expiresAt: number }>();
/**
 * What opens the provider behind one of a person's services (spec 110), found by its address. A
 * service paused, or not connected, opens nothing.
 */
export async function accessThrough(
  db: Database,
  tools: Tools,
  accountId: string,
  address: string,
): Promise<string> {
  const row = await withSystem(
    db,
    async (c) =>
      (
        await c.query<{ id: string }>(
          `select id from tools where account_id = $1 and address = $2 and state = 'connected'
             and not paused`,
          [accountId, address],
        )
      ).rows[0],
  );
  if (!row || !tools.door.access) throw new AppError('follow_closed', 409);
  const known = livingAccess.get(row.id);
  if (known && known.expiresAt > Date.now() + 60_000) return known.token;
  try {
    const fresh = await inTurn(row.id, async () => {
      const link = linkOf(db, tools, await rowOf(db, { id: accountId } as Account, row.id));
      return tools.door.access!(link);
    });
    livingAccess.set(row.id, fresh);
    return fresh.token;
  } catch (error) {
    throw new AppError(
      doorReason(error) === 'unreachable' ? 'follow_unreachable' : 'follow_closed',
      409,
    );
  }
}

/** When each tool last answered, by its id (spec 109). */
export const lastUses = (db: Database, account: Account): Promise<Map<string, string>> =>
  withAccount(db, account.id, async (c) => {
    const rows = await c.query<{ id: string; at: Date }>(
      `select tool_id as id, max(created_at) as at from tool_calls
       where account_id = $1 and state = 'done' group by tool_id`,
      [account.id],
    );
    return new Map(rows.rows.map((r) => [r.id, r.at.toISOString()]));
  });

export async function removeTool(
  db: Database,
  tools: Tools,
  account: Account,
  id: string,
): Promise<void> {
  const row = await rowOf(db, account, id);
  // Trame's own services come with the account: they are paused, not removed.
  if (row.address === HOUSE) throw new AppError('tool_of_trame', 409);
  // Withdrawn there first; a service that does not answer never keeps it connected here.
  if (row.auth === 'oauth' && row.sealed)
    await tools.door.end?.(linkOf(db, tools, row)).catch(() => undefined);
  await withSystem(db, async (c) => {
    const gone = await c.query<{ name: string }>(
      'delete from tools where id = $1 and account_id = $2 returning name',
      [id, account.id],
    );
    if (!gone.rows[0]) throw new AppError('tool_not_found', 404);
    await recordJournal(c, {
      accountId: account.id,
      actor: account.email,
      kind: 'tool.removed',
      subject: id,
      data: { name: gone.rows[0].name },
    });
  });
}
