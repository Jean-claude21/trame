import { checkSpacesIn } from '@trame/plans';
import { z } from 'zod';
import {
  type Scoped,
  recordJournal,
  type Database,
  withSystem,
  AppError,
  withAccount,
} from '@trame/platform';
import type { Account } from '@trame/accounts';
import {
  type Role,
  type Action,
  can,
  type Space,
  type SpaceKind,
  SpaceName,
  deletionConfirmed,
} from './domain.ts';

const PERSONAL_NAME = { fr: 'Personnel', en: 'Personal' } as const;

export async function journal(
  c: Scoped,
  account: Account,
  kind: string,
  spaceId: string,
  data = {},
) {
  await recordJournal(c, {
    accountId: account.id,
    actor: account.email,
    kind,
    subject: spaceId,
    data,
  });
}

/** The account's role in a space, or null when it is not a member. */
export const roleIn = (db: Database, accountId: string, spaceId: string): Promise<Role | null> =>
  withSystem(db, (c) => memberRoleIn(c, accountId, spaceId));

/** `roleIn` inside a caller's transaction. */
export async function memberRoleIn(
  c: Scoped,
  accountId: string,
  spaceId: string,
): Promise<Role | null> {
  const result = await c.query<{ role: Role }>(
    'select role from members where space_id = $1 and account_id = $2',
    [spaceId, accountId],
  );
  return result.rows[0]?.role ?? null;
}

/** Throws unless the account may do `action` in the space; a non-member learns nothing (404). */
export async function requireRole(
  db: Database,
  accountId: string,
  spaceId: string,
  action: Action,
): Promise<Role> {
  const role = await roleIn(db, accountId, spaceId);
  if (!role) throw new AppError('space_not_found', 404);
  if (!can(role, action)) throw new AppError('forbidden', 403);
  return role;
}

/** Every account has one personal space, made at its first visit; never shared, never deleted. */
export async function ensurePersonalSpace(db: Database, account: Account): Promise<string> {
  return withSystem(db, async (c) => {
    const found = await c.query<{ id: string }>(
      "select id from spaces where created_by = $1 and kind = 'personal'",
      [account.id],
    );
    if (found.rows[0]) return found.rows[0].id;
    const created = await c.query<{ id: string }>(
      `insert into spaces (name, kind, created_by) values ($1, 'personal', $2)
       on conflict (created_by) where kind = 'personal' do nothing returning id`,
      [PERSONAL_NAME[account.locale], account.id],
    );
    const id =
      created.rows[0]?.id ??
      (
        await c.query<{ id: string }>(
          "select id from spaces where created_by = $1 and kind = 'personal'",
          [account.id],
        )
      ).rows[0]!.id;
    await c.query(
      "insert into members (space_id, account_id, role) values ($1, $2, 'owner') on conflict do nothing",
      [id, account.id],
    );
    if (created.rows[0]) await journal(c, account, 'space.created', id, { kind: 'personal' });
    return id;
  });
}

/** The person's spaces, personal first; read under row level security as the person. */
export async function listSpaces(db: Database, account: Account): Promise<Space[]> {
  await ensurePersonalSpace(db, account);
  const mine = await withAccount(db, account.id, (c) =>
    c.query<{
      id: string;
      name: string;
      kind: SpaceKind;
      role: Role;
      captureTypeId: string | null;
    }>(
      `select s.id, s.name, s.kind, m.role, s.capture_type_id as "captureTypeId" from spaces s
       join members m on m.space_id = s.id and m.account_id = $1
       order by (s.kind = 'personal') desc, s.created_at`,
      [account.id],
    ),
  );
  const ids = mine.rows.map((row) => row.id);
  const counts = await withSystem(db, (c) =>
    c.query<{ space_id: string; n: string }>(
      'select space_id, count(*) as n from members where space_id = any($1) group by space_id',
      [ids],
    ),
  );
  const count = new Map(counts.rows.map((row) => [row.space_id, Number(row.n)]));
  return mine.rows.map((row) => ({ ...row, members: count.get(row.id) ?? 1 }));
}

export async function createSpace(db: Database, account: Account, name: unknown): Promise<Space> {
  const parsed = SpaceName.safeParse(name);
  if (!parsed.success) throw new AppError('invalid_name', 400);
  return withSystem(db, async (c) => {
    await checkSpacesIn(c, account.id);
    const id = (
      await c.query<{ id: string }>(
        "insert into spaces (name, kind, created_by) values ($1, 'shared', $2) returning id",
        [parsed.data, account.id],
      )
    ).rows[0]!.id;
    await c.query("insert into members (space_id, account_id, role) values ($1, $2, 'owner')", [
      id,
      account.id,
    ]);
    await journal(c, account, 'space.created', id, { kind: 'shared', name: parsed.data });
    // The database gave the space its starting collection (structure migration 0003).
    const capture = await c.query<{ capture_type_id: string | null }>(
      'select capture_type_id from spaces where id = $1',
      [id],
    );
    return {
      id,
      name: parsed.data,
      kind: 'shared' as const,
      role: 'owner' as const,
      members: 1,
      captureTypeId: capture.rows[0]?.capture_type_id ?? null,
    };
  });
}

export async function renameSpace(db: Database, account: Account, spaceId: string, name: unknown) {
  await requireRole(db, account.id, spaceId, 'manage');
  const parsed = SpaceName.safeParse(name);
  if (!parsed.success) throw new AppError('invalid_name', 400);
  await withSystem(db, async (c) => {
    const before = await c.query<{ name: string }>('select name from spaces where id = $1', [
      spaceId,
    ]);
    await c.query('update spaces set name = $2 where id = $1', [spaceId, parsed.data]);
    await journal(c, account, 'space.renamed', spaceId, {
      before: before.rows[0]?.name,
      after: parsed.data,
    });
  });
}

/** Chooses the collection quick captures land in: one of the space's, or none. */
export async function setCapture(db: Database, account: Account, spaceId: string, typeId: unknown) {
  await requireRole(db, account.id, spaceId, 'manage');
  const id = typeId === null ? null : z.uuid().safeParse(typeId).data;
  if (id === undefined) throw new AppError('invalid_capture', 400);
  await withSystem(db, async (c) => {
    if (id) {
      const found = await c.query('select 1 from types where id = $1 and space_id = $2', [
        id,
        spaceId,
      ]);
      if (!found.rowCount) throw new AppError('type_not_found', 404);
    }
    const before = await c.query<{ capture_type_id: string | null }>(
      'select capture_type_id from spaces where id = $1',
      [spaceId],
    );
    await c.query('update spaces set capture_type_id = $2 where id = $1', [spaceId, id]);
    await journal(c, account, 'space.capture_set', spaceId, {
      before: before.rows[0]?.capture_type_id ?? null,
      after: id,
    });
  });
}

/** The collection quick captures land in; refused with a clear code when none is chosen. */
export async function captureTypeOf(db: Database, spaceId: string): Promise<string> {
  const row = await withSystem(db, (c) =>
    c.query<{ capture_type_id: string | null }>(
      'select capture_type_id from spaces where id = $1',
      [spaceId],
    ),
  );
  const id = row.rows[0]?.capture_type_id;
  if (!id) throw new AppError('capture_not_set', 409);
  return id;
}

/** Deletes a shared space and all it holds; the owner types its name again. */
export async function deleteSpace(db: Database, account: Account, spaceId: string, typed: unknown) {
  await requireRole(db, account.id, spaceId, 'manage');
  await withSystem(db, async (c) => {
    const space = (
      await c.query<{ name: string; kind: SpaceKind }>(
        'select name, kind from spaces where id = $1',
        [spaceId],
      )
    ).rows[0]!;
    if (space.kind === 'personal') throw new AppError('personal_space', 409);
    if (!deletionConfirmed(space.name, typed)) throw new AppError('confirm_name', 400);
    await c.query('delete from spaces where id = $1', [spaceId]);
    await journal(c, account, 'space.deleted', spaceId, { name: space.name });
  });
}
