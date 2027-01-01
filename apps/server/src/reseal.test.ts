import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { TOOLS_MIGRATIONS } from '@trame/tools';
import { BROWSER_MIGRATIONS } from '@trame/browser';
import { COMPUTER_MIGRATIONS } from '@trame/computer';
import { reseal, SEALED } from './reseal.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const key = () => randomBytes(32).toString('base64');
describe.skipIf(!adminUrl)('the master key is changed (spec 109)', { timeout: 60_000 }, () => {
  let test: TestDatabase;
  let db: Database;
  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      TOOLS_MIGRATIONS,
      BROWSER_MIGRATIONS,
      COMPUTER_MIGRATIONS,
    ]);
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('B13: what the former key sealed opens with the new one alone', async () => {
    const [former, now] = [key(), key()];
    const { account } = await signUp(
      db,
      {
        email: 'ada@example.com',
        password: 'une-longue-phrase',
        confirm: 'une-longue-phrase',
        locale: 'fr',
        terms: true,
      },
      { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
    );
    const aad = `browser:${account.id}`;
    await withSystem(db, async (c) => {
      // The tables of the features not installed here, empty.
      for (const { table, id } of SEALED.filter(
        (s) => !['tools', 'browsers', 'computers', 'follow_keys'].includes(s.table),
      ))
        await c.query(`create table ${table} (${id} uuid, sealed text)`).catch(() => undefined);
      // A key has two owners' words: the account and the tool (spec 110).
      await c.query('create table follow_keys (account_id uuid, tool text, sealed text)');
      await c.query('insert into follow_keys values ($1, $2, $3)', [
        account.id,
        'sample',
        createVault(former).seal('its key', `follow-key:${account.id}:sample`),
      ]);
      await c.query('insert into browsers (account_id, machine, sealed) values ($1, $2, $3)', [
        account.id,
        'm',
        createVault(former).seal('secret', aad),
      ]);
    });
    const kept = async () =>
      withSystem(db, async (c) => {
        const rows = await c.query<{ sealed: string }>('select sealed from browsers');
        return rows.rows[0]!.sealed;
      });
    // While one replaces the other, both open.
    expect(createVault(now, former).open(await kept(), aad)).toBe('secret');
    expect(() => createVault(now).open('v1:AAAA', aad)).toThrow();
    expect(await reseal(db, now, former)).toBe(2);
    expect(createVault(now).open(await kept(), aad)).toBe('secret');
    expect(() => createVault(former).open('v1:AAAA', aad)).toThrow();
    expect(SEALED).toHaveLength(7);
  });
});
