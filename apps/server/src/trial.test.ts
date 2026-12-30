import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import { createDatabase, PLATFORM_MIGRATIONS, runMigrations, type Database } from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import { ACCESS_MIGRATIONS } from '@trame/access';
import { ENTRIES_MIGRATIONS, submitChange, undoChange } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { PLANS_MIGRATIONS } from '@trame/plans';
import { listRoutines, ROUTINES_MIGRATIONS } from '@trame/routines';
import { listSpaces, SPACES_MIGRATIONS } from '@trame/spaces';
import { readStructure, STRUCTURE_MIGRATIONS } from '@trame/structure';
import { EXAMPLES } from '../../web/src/landing/trial/examples.ts';
import { trialOps } from '../../web/src/landing/trial/trial.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;

/** What the public page draws in the browser must be what a space really takes (spec 099). */
describe.skipIf(!adminUrl)('a trial kept from the public page', () => {
  let test: TestDatabase;
  let db: Database;
  let account: Account;
  let space: string;

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      FILES_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
      ACCESS_MIGRATIONS,
      PLANS_MIGRATIONS,
    ]);
    const password = 'un-mot-de-passe-long';
    ({ account } = await signUp(
      db,
      { email: 'visitor@example.com', password, confirm: password, terms: true, locale: 'fr' },
      { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
    ));
    space = (await listSpaces(db, account))[0]!.id;
  });
  afterAll(async () => {
    await db.end();
    await test.drop();
  });

  it.each(EXAMPLES.flatMap(({ id }) => [[id, 'fr'] as const, [id, 'en'] as const]))(
    '%s in %s becomes real in one Change, and is undone in one',
    async (example, lang) => {
      const words = EXAMPLES.find((e) => e.id === example)![lang];
      const [app, type] = [randomUUID(), randomUUID()];
      const change = await submitChange(db, account, space, {
        via: 'console',
        said: words.name,
        ops: trialOps(
          { lang, example, name: words.name, tried: true },
          { app, type, today: new Date(), timeZone: 'Asia/Tokyo' },
        ),
      } as never);
      expect(change.state).toBe('applied');
      const now = await readStructure(db, account, space);
      expect(now.apps.find((a) => a.id === app)?.name).toBe(words.name);
      expect(now.types.find((t) => t.id === type)?.fields.map((f) => f.label)).toEqual(
        words.fields.map((f) => f.label),
      );
      expect(now.views.filter((v) => v.appId === app).map((v) => v.name)).toEqual(
        words.views.map((v) => v.name),
      );
      expect(await listRoutines(db, account, space)).toHaveLength(words.remind ? 1 : 0);
      await undoChange(db, account, space, change.id);
      expect((await readStructure(db, account, space)).apps.some((a) => a.id === app)).toBe(false);
    },
  );
});
