/**
 * Changes the master key (spec 109). Put the new one in TRAME_SECRETS_KEY and the one it replaces in
 * TRAME_SECRETS_KEY_FORMER, restart, run this, then empty the former one. Nobody connects anything again.
 * What this leaves closed: the pictures found online in older answers, and calendar notices until they renew.
 */
import { createDatabase, createLogger, createVault, loadConfig, withSystem } from '@trame/platform';

/** Everything sealed that lasts, and whose it is; what is missing here would be lost. */
export const SEALED = [
  { table: 'tools', id: 'id', context: 'tool' },
  { table: 'calendar_links', id: 'account_id', context: 'calendar' },
  { table: 'drive_links', id: 'account_id', context: 'drive' },
  { table: 'own_ai', id: 'account_id', context: 'ai' },
  { table: 'follow_keys', id: "account_id || ':' || tool", context: 'follow-key' },
  { table: 'browsers', id: 'account_id', context: 'browser' },
  { table: 'computers', id: 'account_id', context: 'computer' },
] as const;

type Db = Parameters<typeof withSystem>[0];
export async function reseal(db: Db, now: string, former: string): Promise<number> {
  const both = createVault(now, former);
  return withSystem(db, async (c) => {
    let done = 0;
    for (const { table, id, context } of SEALED) {
      const { rows } = await c.query<{ id: string; sealed: string }>(
        `select ${id} as id, sealed from ${table} where sealed is not null for update`,
      );
      for (const row of rows) {
        const aad = `${context}:${row.id}`;
        await c.query(`update ${table} set sealed = $2 where ${id} = $1`, [
          row.id,
          both.seal(both.open(row.sealed, aad), aad),
        ]);
        done += 1;
      }
    }
    return done;
  });
}

if (process.argv[1]?.endsWith('reseal.ts')) {
  const config = loadConfig(process.env);
  const log = createLogger(config.LOG_LEVEL);
  const { TRAME_SECRETS_KEY: now, TRAME_SECRETS_KEY_FORMER: former, DATABASE_URL: url } = config;
  if (!now || !former || !url)
    throw new Error('DATABASE_URL, TRAME_SECRETS_KEY and TRAME_SECRETS_KEY_FORMER are needed');
  const db = createDatabase(url);
  try {
    log.info('sealed again', { secrets: await reseal(db, now, former) });
  } finally {
    await db.end();
  }
}
