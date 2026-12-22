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
import { AccessInput, AccessPatch, KEY_PREFIX, type Right } from './domain.ts';

/** A program's access to one space: its key opens the same door as an assistant. */
export interface AccessKey {
  id: string;
  spaceId: string;
  accountId: string;
  name: string;
  keyTail: string;
  rights: Record<string, Right>;
  dailyLimit: number | null;
  verify: boolean;
  paused: boolean;
  revokedAt: string | null;
  createdAt: string;
}

/** What a Change sets on a key: compared to undo it. */
export interface AccessState {
  name: string;
  rights: Record<string, Right>;
  dailyLimit: number | null;
  verify: boolean;
  paused: boolean;
  revoked: boolean;
}

export const accessState = (a: AccessKey): AccessState => ({
  name: a.name,
  rights: a.rights,
  dailyLimit: a.dailyLimit,
  verify: a.verify,
  paused: a.paused,
  revoked: a.revokedAt !== null,
});

const COLUMNS = `id, space_id as "spaceId", account_id as "accountId", name, key_tail as "keyTail",
  rights, daily_limit as "dailyLimit", verify, paused, revoked_at as "revokedAt",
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
  return new AppError('invalid_access', 400, {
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

export async function keyIn(c: Scoped, spaceId: string, id: string): Promise<AccessKey | null> {
  return (
    (
      await c.query<AccessKey>(
        `select ${COLUMNS} from access_keys where id = $1 and space_id = $2`,
        [id, spaceId],
      )
    ).rows[0] ?? null
  );
}

/** Saves a key inside a Change's transaction; it comes hashed. */
export async function createKeyIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  input: unknown,
  key: { hash: string; tail: string },
): Promise<AccessKey> {
  const parsed = AccessInput.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error);
  await checkRights(c, spaceId, parsed.data.rights);
  // Its name signs what it writes: two keys of a space never share one.
  const same = await c.query(
    'select 1 from access_keys where space_id = $1 and lower(name) = lower($2) and revoked_at is null',
    [spaceId, parsed.data.name],
  );
  if (same.rowCount) throw new AppError('access_name_taken', 409);
  const row = (
    await c.query<AccessKey>(
      `insert into access_keys (space_id, account_id, name, key_hash, key_tail, rights, daily_limit, verify)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning ${COLUMNS}`,
      [
        spaceId,
        account.id,
        parsed.data.name,
        key.hash,
        key.tail,
        JSON.stringify(parsed.data.rights),
        parsed.data.dailyLimit,
        parsed.data.verify,
      ],
    )
  ).rows[0]!;
  await journal(c, account, 'access.created', row.id, { space: spaceId });
  return row;
}

/** Changes a key (rights, limit, verify, pause, removal); returns before and after. */
export async function updateKeyIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  id: string,
  patch: unknown,
  revoke?: boolean,
): Promise<{ before: AccessState; after: AccessState }> {
  const parsed = AccessPatch.safeParse(patch);
  if (!parsed.success) throw invalid(parsed.error);
  const current = (
    await c.query<AccessKey>(
      `select ${COLUMNS} from access_keys where id = $1 and space_id = $2 for update`,
      [id, spaceId],
    )
  ).rows[0];
  if (!current) throw new AppError('access_not_found', 404);
  const before = accessState(current);
  const given = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
  const after: AccessState = {
    ...before,
    ...given,
    ...(revoke === undefined ? {} : { revoked: revoke }),
  };
  if (before.revoked && after.revoked && revoke === undefined)
    throw new AppError('access_not_found', 404);
  // Only when they change: an app removed since must not keep a key from being paused or removed.
  if (given.rights) await checkRights(c, spaceId, after.rights);
  await c.query(
    `update access_keys set name = $3, rights = $4, daily_limit = $5, verify = $6, paused = $7,
       revoked_at = case when $8 then coalesce(revoked_at, now()) else null end
     where id = $1 and space_id = $2`,
    [
      id,
      spaceId,
      after.name,
      JSON.stringify(after.rights),
      after.dailyLimit,
      after.verify,
      after.paused,
      after.revoked,
    ],
  );
  await journal(c, account, 'access.updated', id, { space: spaceId });
  return { before, after };
}

/** A new key for the same access: the old one stops at once (not a Change, never undone). */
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
      `update access_keys set key_hash = $3, key_tail = $4
       where id = $1 and space_id = $2 and revoked_at is null`,
      [id, spaceId, key.hash, key.tail],
    );
    if (!done.rowCount) throw new AppError('access_not_found', 404);
    await journal(c, account, 'access.key_rotated', id, { space: spaceId });
    return { key: key.key };
  });
}

export interface AccessView extends AccessKey {
  usedToday: number;
}

/** The keys of a space, with today's use. */
export async function listKeys(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<AccessView[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) =>
    c
      .query<AccessView>(
        `select ${COLUMNS}, ${USED_TODAY} as "usedToday"
         from access_keys where space_id = $1 and revoked_at is null order by created_at, id`,
        [spaceId],
      )
      .then((r) => r.rows),
  );
}

export interface KeyHolder {
  key: AccessKey;
  account: { id: string; email: string };
}

/** The access a key opens, with the person who gave it; null when unknown or removed. */
export async function holderOfKey(db: Database, key: string): Promise<KeyHolder | null> {
  if (!key.startsWith(KEY_PREFIX)) return null;
  return withSystem(db, async (c) => {
    const found = (
      await c.query<AccessKey>(
        `select ${COLUMNS} from access_keys where key_hash = $1 and revoked_at is null`,
        [keyHash(key)],
      )
    ).rows[0];
    if (!found) return null;
    const account = (
      await c.query<{ id: string; email: string }>('select id, email from accounts where id = $1', [
        found.accountId,
      ])
    ).rows[0];
    return account ? { key: found, account } : null;
  });
}

/** Calls made today, from the row of an access. */
export const USED_TODAY = 'case when used_on = current_date then used else 0 end';

/**
 * Counts one call of the day; false when the limit is already reached. Keys and connected
 * assistants count the same way, each on its own row.
 */
export async function countCall(
  db: Database,
  table: 'access_keys' | 'oauth_grants',
  id: string,
): Promise<boolean> {
  return withSystem(db, async (c) => {
    const done = await c.query(
      `update ${table} set used = ${USED_TODAY} + 1, used_on = current_date
       where id = $1 and (daily_limit is null or ${USED_TODAY} < daily_limit)`,
      [id],
    );
    return Boolean(done.rowCount);
  });
}
