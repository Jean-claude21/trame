import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import { createDatabase, PLATFORM_MIGRATIONS, runMigrations, type Database } from '@trame/platform';
import { ACCOUNTS_MIGRATIONS } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const LAST = '0006_view_tables.sql';

describe.skipIf(!adminUrl)('the totals rule becomes summaries (spec 033)', () => {
  let test: TestDatabase;
  let db: Database;
  const sql = (file: string) => readFileSync(join(STRUCTURE_MIGRATIONS.dir, file), 'utf8');

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS, SPACES_MIGRATIONS]);
    // The database as it was before this spec: every earlier file, one by one.
    const earlier = readdirSync(STRUCTURE_MIGRATIONS.dir)
      .filter((f) => f.endsWith('.sql') && f < LAST)
      .sort();
    for (const file of earlier) await db.query(sql(file));
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('keeps the totals of whoever had them, in a view, and removes the rule', async () => {
    const one = async (text: string, values: unknown[] = []) =>
      (await db.query<{ id: string }>(text, values)).rows[0]!.id;
    const account = await one(
      `insert into accounts (email, password_hash, terms_version, terms_accepted_at)
       values ('ada@example.com', 'x', '2026-01-01', now()) returning id`,
    );
    const space = await one(
      `insert into spaces (name, kind, created_by) values ('S', 'personal', $1) returning id`,
      [account],
    );
    const app = await one(`insert into apps (space_id, name) values ($1, 'A') returning id`, [
      space,
    ]);
    const fields = JSON.stringify([
      { key: 'title', label: 'T', kind: 'text' },
      { key: 'in', label: 'In', kind: 'money', currency: 'EUR' },
      { key: 'out', label: 'Out', kind: 'money', currency: 'EUR' },
    ]);
    const type = (name: string, appId: string | null, rules: object) =>
      one(
        `insert into types (space_id, app_id, name, fields, rules)
         values ($1, $2, $3, $4, $5) returning id`,
        [space, appId, name, fields, JSON.stringify(rules)],
      );
    const inApp = await type('In app', app, { sum: true, stages: true });
    const alone = await type('Alone', null, { sum: true });
    const quiet = await type('Quiet', null, { sum: false });
    const saved = await one(
      `insert into views (space_id, app_id, name, kind) values ($1, $2, 'Mine', 'table')
       returning id`,
      [space, app],
    );

    await db.query(sql(LAST));

    const views = (await db.query('select id, type_id, name, kind, tables from views')).rows;
    const summary = { summary: { in: 'sum', out: 'sum' } };
    expect(views).toHaveLength(2);
    expect(views.find((v) => v.id === saved)).toMatchObject({ tables: { [inApp]: summary } });
    expect(views.find((v) => v.type_id === alone)).toMatchObject({
      name: 'Tableau',
      kind: 'table',
      tables: { [alone]: summary },
    });
    const rules = (await db.query('select id, rules from types')).rows;
    expect(rules.find((r) => r.id === inApp).rules).toEqual({ stages: true });
    expect(rules.find((r) => r.id === quiet).rules).toEqual({});
  });
});
