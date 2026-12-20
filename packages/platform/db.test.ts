import { afterAll, describe, expect, it } from 'vitest';
import { createDatabase, pingDatabase } from './db.ts';

const url = process.env.TRAME_TEST_DATABASE_URL;
// The CI always provides a real Postgres; locally the test runs when the variable is set.
const real = url ? createDatabase(url) : undefined;

describe.skipIf(!real)('pingDatabase on a real Postgres', () => {
  afterAll(async () => {
    await real?.end();
  });

  it('answers true', async () => {
    expect(await pingDatabase(real!)).toBe(true);
  });
});

describe('pingDatabase without a reachable database', () => {
  it('answers false instead of throwing', async () => {
    const db = createDatabase('postgres://nobody:nothing@127.0.0.1:1/none');
    expect(await pingDatabase(db)).toBe(false);
    await db.end();
  });
});
