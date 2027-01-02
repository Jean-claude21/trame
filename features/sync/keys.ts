import { AppError, withSystem, type Database } from '@trame/platform';
import type { SyncDeps } from './engine.ts';

const keyContext = (account: string, tool: string) => `follow-key:${account}:${tool}`;

export async function sealKey(
  deps: Pick<SyncDeps, 'db' | 'vault'>,
  accountId: string,
  tool: string,
  key: string,
): Promise<void> {
  const sealed = deps.vault!.seal(key, keyContext(accountId, tool));
  await withSystem(deps.db, (c) =>
    c.query(
      `insert into follow_keys (account_id, tool, sealed) values ($1, $2, $3)
       on conflict (account_id, tool) do update set sealed = excluded.sealed`,
      [accountId, tool, sealed],
    ),
  );
}
/** The way in of a tool opened with the person's key, or on its own page. */
export const byKey =
  (db: Database, vault: SyncDeps['vault'], tool: string) =>
  async (accountId: string): Promise<string> => {
    const row = await withSystem(
      db,
      async (c) =>
        (
          await c.query<{ sealed: string }>(
            'select sealed from follow_keys where account_id = $1 and tool = $2',
            [accountId, tool],
          )
        ).rows[0],
    );
    if (!row || !vault) throw new AppError('follow_closed', 409);
    return vault.open(row.sealed, keyContext(accountId, tool));
  };
