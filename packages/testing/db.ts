import { randomBytes } from 'node:crypto';
import pg from 'pg';

export interface TestDatabase {
  /** Connection string of a fresh, empty database. */
  url: string;
  /**
   * A role that obeys row level security (not a superuser, no BYPASSRLS), with rights on the
   * public schema. Tests switch to it with `set local role` to prove the policies hold.
   */
  restrictedRole: string;
  drop(): Promise<void>;
}

/** Creates a throwaway database (and role) on the server of `adminUrl`; `drop` removes both. */
export async function createTestDatabase(adminUrl: string): Promise<TestDatabase> {
  const suffix = randomBytes(5).toString('hex');
  const name = `trame_test_${suffix}`;
  const role = `trame_rls_${suffix}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database ${name}`);
  await admin.query(`create role ${role} nologin nosuperuser nobypassrls`);
  await admin.end();

  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const inside = new pg.Client({ connectionString: url.toString() });
  await inside.connect();
  await inside.query(`grant usage, create on schema public to ${role}`);
  await inside.query(
    `alter default privileges in schema public grant select, insert, update, delete on tables to ${role}`,
  );
  await inside.query(
    `alter default privileges in schema public grant usage on sequences to ${role}`,
  );
  await inside.query(`grant ${role} to current_user`);
  await inside.end();

  return {
    url: url.toString(),
    restrictedRole: role,
    async drop() {
      const cleanup = new pg.Client({ connectionString: adminUrl });
      await cleanup.connect();
      await cleanup.query(`drop database if exists ${name} with (force)`);
      await cleanup.query(`drop role if exists ${role}`);
      await cleanup.end();
    },
  };
}
