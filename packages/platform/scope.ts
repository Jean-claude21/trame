import type pg from 'pg';
import type { Database } from './db.ts';

/** What a scoped callback receives: a connection inside one transaction. */
export type Scoped = pg.PoolClient;

async function inTransaction<T>(
  db: Database,
  settings: Record<string, string>,
  work: (client: Scoped) => Promise<T>,
): Promise<T> {
  const client = await db.connect();
  try {
    await client.query('begin');
    for (const [name, value] of Object.entries(settings)) {
      // Local to the transaction: the pooled connection forgets it at commit or rollback.
      await client.query('select set_config($1, $2, true)', [name, value]);
    }
    const result = await work(client);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** Runs `work` as one account: row level security shows and accepts only that account's rows. */
export function withAccount<T>(
  db: Database,
  accountId: string,
  work: (client: Scoped) => Promise<T>,
): Promise<T> {
  return inTransaction(db, { 'trame.account_id': accountId, 'trame.scope': 'account' }, work);
}

/** Runs `work` as Trame itself (loops, webhooks, administration): every row is in reach. */
export function withSystem<T>(db: Database, work: (client: Scoped) => Promise<T>): Promise<T> {
  return inTransaction(db, { 'trame.account_id': '', 'trame.scope': 'system' }, work);
}

/**
 * Row level security means nothing for a role that bypasses it (a superuser, or BYPASSRLS).
 * Production refuses to start with such a role; development only warns.
 */
export async function bypassesRowLevelSecurity(db: Database): Promise<boolean> {
  const result = await db.query<{ bypass: boolean }>(
    'select (rolsuper or rolbypassrls) as bypass from pg_roles where rolname = current_user',
  );
  return result.rows[0]?.bypass ?? true;
}
