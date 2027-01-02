import { withSystem, type Database } from '@trame/platform';
import type { Saying } from './domain.ts';

/** What this person said of a tool's items, by what makes them alike. */
export const sayingsOf = async (
  db: Database,
  account: string,
  tool: string,
): Promise<Map<string, Saying>> =>
  new Map(
    (
      await withSystem(db, (c) =>
        c.query<Saying & { alike: string }>(
          'select alike, name, sort from sayings where account_id = $1 and tool = $2',
          [account, tool],
        ),
      )
    ).rows.map(({ alike, name, sort }) => [alike, { name, sort }]),
  );
