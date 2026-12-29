import { mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import { createDatabase, type Database } from '@trame/platform';
import { copiesState, copyDatabase, lastCopy, restoreCopy, tryCopy } from './application.ts';
import { KEPT_DAYS, nextAt, tooOld } from './domain.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const on = (day: string, hour = '02:00') => new Date(`2026-12-${day}T${hour}:00Z`);

describe('when a copy is made and kept (spec 090)', () => {
  it('S6: at two, or as soon as the hour turns when the last one is late', () => {
    expect(nextAt(on('29', '01:30'), on('28'))).toEqual(on('29'));
    expect(nextAt(on('29', '09:12'), on('29'))).toEqual(on('30'));
    expect(nextAt(on('29', '09:12'), on('27'))).toEqual(on('29', '10:00'));
    expect(nextAt(on('29', '23:50'), null)).toEqual(on('30', '00:00'));
  });

  it('S5: keeps the last ones, and never touches what is not a copy', () => {
    const names = Array.from(
      { length: KEPT_DAYS + 2 },
      (_, i) => `trame-2026-12-${String(i + 1).padStart(2, '0')}.dump`,
    );
    expect(tooOld([...names, 'notes.txt', 'trame-2026-12-01.dump.7.part'])).toEqual([
      'trame-2026-12-02.dump',
      'trame-2026-12-01.dump',
    ]);
    expect(tooOld(names.slice(0, KEPT_DAYS))).toEqual([]);
  });
});

describe.skipIf(!adminUrl)('a copy of the database, and its return (spec 090)', () => {
  let from: TestDatabase;
  let to: TestDatabase;
  let source: Database;
  let target: Database;
  let dir = '';

  beforeAll(async () => {
    [from, to] = [await createTestDatabase(adminUrl!), await createTestDatabase(adminUrl!)];
    source = createDatabase(from.ownerUrl);
    target = createDatabase(to.ownerUrl);
    await source.query(`
      create table notes (id int primary key, owner text not null, body text, data jsonb);
      insert into notes select i, case when i % 2 = 0 then 'ada' else 'ben' end,
        'Été n° ' || i || E'\\n« à garder »', jsonb_build_object('n', i) from generate_series(1, 500) i;
      alter table notes enable row level security;
      alter table notes force row level security;
      create policy own on notes using (owner = current_setting('test.who', true));
      create table empty_one (id int);`);
  }, 40_000);
  afterAll(async () => {
    await source?.end();
    await target?.end();
    await from?.drop();
    await to?.drop();
  });
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'trame-copies-'));
    return () => rm(dir, { recursive: true, force: true });
  });

  it('S1, S2, S3: every row comes back, with its rules, into an empty database only', async () => {
    const name = await copyDatabase({ dir, url: from.ownerUrl }, on('29'));
    expect(await readdir(dir)).toEqual(['trame-2026-12-29.dump']);
    await restoreCopy(join(dir, name), to.ownerUrl, to.restrictedRole);
    // The server's role reads again, and only what the rules let it.
    const seen = await target.connect();
    await seen.query(`set role ${to.restrictedRole}; set test.who = 'ada'`);
    expect((await seen.query('select 1 from notes')).rowCount).toBe(250);
    await seen.query('reset role; reset test.who');
    seen.release();
    const all = 'select * from notes order by id';
    const back = await target.query(all);
    expect(back.rowCount).toBe(500);
    expect(back.rows).toEqual((await source.query(all)).rows);
    const rules = await target.query(
      `select relrowsecurity and relforcerowsecurity as kept,
         (select count(*)::int from pg_policies where tablename = 'notes') as policies
       from pg_class where relname = 'notes'`,
    );
    expect(rules.rows).toEqual([{ kept: true, policies: 1 }]);
    await target.query('update notes set body = null');
    await expect(restoreCopy(join(dir, name), to.ownerUrl)).rejects.toThrow('not empty');
    expect((await target.query('select count(body)::int as n from notes')).rows).toEqual([
      { n: 0 },
    ]);
  }, 40_000);

  it('S2, S9: a copy proves itself beside the living database, and leaves nothing there', async () => {
    const file = join(dir, await copyDatabase({ dir, url: from.ownerUrl }, on('29')));
    expect(await tryCopy(file, from.ownerUrl)).toEqual({ tables: 2, rows: 500, differences: [] });
    await source.query('insert into empty_one values (1)');
    expect((await tryCopy(file, from.ownerUrl)).differences).toEqual([
      { table: 'empty_one', living: 1, copy: 0 },
    ]);
    const left = await source.query("select 1 from pg_database where datname like 'copy_check_%'");
    expect(left.rowCount).toBe(0);
  }, 40_000);

  it('S4, S8: a failure leaves nothing, throws nothing away, and never says the password', async () => {
    for (let d = 1; d <= KEPT_DAYS; d++)
      await writeFile(join(dir, `trame-2026-12-${String(d).padStart(2, '0')}.dump`), 'x');
    const url = new URL(from.ownerUrl);
    url.pathname = '/no_such_database';
    url.password = 'very-secret-word';
    const failed = await copyDatabase({ dir, url: url.href }, on('29')).catch((e: Error) => e);
    expect(failed).toBeInstanceOf(Error);
    expect(String(failed)).not.toContain('very-secret-word');
    expect(await readdir(dir)).toHaveLength(KEPT_DAYS);
  }, 20_000);

  it('S5, S6: one a day, and the oldest leaves when a new one is whole', async () => {
    for (let d = 1; d <= KEPT_DAYS; d++)
      await writeFile(join(dir, `trame-2026-12-${String(d).padStart(2, '0')}.dump`), 'x');
    await writeFile(join(dir, 'notes.txt'), 'x');
    const deps = { dir, url: from.ownerUrl };
    await copyDatabase(deps, on('29'));
    const names = await readdir(dir);
    expect(names).toHaveLength(KEPT_DAYS + 1);
    expect(names).toContain('notes.txt');
    expect(names).not.toContain('trame-2026-12-01.dump');
    const made = await lastCopy(dir);
    await copyDatabase(deps, on('29', '02:01'));
    expect(await lastCopy(dir)).toEqual(made);
  }, 20_000);

  it('S7: says when the last one was made, and when it is late', async () => {
    expect(await copiesState(join(dir, 'nowhere'))).toEqual({ last: null, late: true });
    const file = join(dir, 'trame-2026-12-28.dump');
    await writeFile(file, 'four');
    await utimes(file, on('28'), on('28'));
    expect(await copiesState(dir, on('28', '20:00'))).toEqual({
      last: { at: on('28'), bytes: 4 },
      late: false,
    });
    expect((await copiesState(dir, on('29', '05:00'))).late).toBe(true);
  });
});
