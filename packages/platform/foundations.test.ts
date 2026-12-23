import { randomUUID } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  bypassesRowLevelSecurity,
  createDatabase,
  PLATFORM_MIGRATIONS,
  readJournal,
  recordJournal,
  runMigrations,
  withAccount,
  withSystem,
  type Database,
  type Scoped,
} from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)('platform foundations on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  const alice = randomUUID();
  const bob = randomUUID();

  /** Same scope, but as a role that obeys row level security like production's. */
  const asRestricted =
    <T>(work: (client: Scoped) => Promise<T>) =>
    async (client: Scoped) => {
      await client.query(`set local role ${test.restrictedRole}`);
      return work(client);
    };

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.ownerUrl);
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('applies the migrations once, then nothing (C1)', async () => {
    expect(await runMigrations(db, [PLATFORM_MIGRATIONS])).toEqual([
      'platform/0001_platform.sql',
      'platform/0002_journal_erasure.sql',
    ]);
    expect(await runMigrations(db, [PLATFORM_MIGRATIONS])).toEqual([]);
  });

  it('refuses a migration edited after it was applied (C2)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'trame-mig-'));
    writeFileSync(join(dir, '0001_x.sql'), 'create table probe (id int);');
    await runMigrations(db, [{ scope: 'probe', dir }]);
    writeFileSync(join(dir, '0001_x.sql'), 'create table probe (id bigint);');
    await expect(runMigrations(db, [{ scope: 'probe', dir }])).rejects.toThrow(/edited/);
  });

  it('rolls back a failing migration entirely (C3)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'trame-mig-'));
    writeFileSync(join(dir, '0001_bad.sql'), 'create table half (id int); select nope();');
    await expect(runMigrations(db, [{ scope: 'bad', dir }])).rejects.toThrow();
    const left = await db.query("select to_regclass('half') as t");
    expect(left.rows[0].t).toBeNull();
  });

  it('keeps the journal append-only, even for its owner (C4)', async () => {
    await withSystem(db, (c) =>
      recordJournal(c, { accountId: null, actor: 'trame', kind: 'probe' }),
    );
    await expect(withSystem(db, (c) => c.query("update journal set kind = 'x'"))).rejects.toThrow(
      /append-only/,
    );
    await expect(withSystem(db, (c) => c.query('delete from journal'))).rejects.toThrow(
      /append-only/,
    );
    await expect(withSystem(db, (c) => c.query('truncate journal'))).rejects.toThrow(/append-only/);
  });

  it('shows each account only its own lines (C5)', async () => {
    await withAccount(
      db,
      alice,
      asRestricted((c) => recordJournal(c, { accountId: alice, actor: 'alice', kind: 'note' })),
    );
    await withAccount(
      db,
      bob,
      asRestricted((c) => recordJournal(c, { accountId: bob, actor: 'bob', kind: 'note' })),
    );
    const seenByAlice = await withAccount(
      db,
      alice,
      asRestricted((c) => readJournal(c)),
    );
    expect(seenByAlice.map((line) => line.actor)).toEqual(['alice']);
  });

  it("refuses a line written under another account's name (C5)", async () => {
    await expect(
      withAccount(
        db,
        alice,
        asRestricted((c) => recordJournal(c, { accountId: bob, actor: 'alice', kind: 'forged' })),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('shows nothing outside any scope, everything to Trame itself (C5)', async () => {
    const outside = await db.connect();
    try {
      await outside.query('begin');
      await outside.query(`set local role ${test.restrictedRole}`);
      expect((await outside.query('select count(*)::int as n from journal')).rows[0].n).toBe(0);
      await outside.query('rollback');
    } finally {
      outside.release();
    }
    const all = await withSystem(
      db,
      asRestricted((c) => readJournal(c)),
    );
    expect(all.length).toBeGreaterThanOrEqual(3);
  });

  it('tells whether the connected role bypasses row level security (C6)', async () => {
    // The CI connects as a superuser: exactly the role production must refuse.
    expect(await bypassesRowLevelSecurity(db)).toBe(true);
  });
});
