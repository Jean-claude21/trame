import { PLANS_MIGRATIONS } from '@trame/plans';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SKILLS_MIGRATIONS } from '@trame/skills';
import { UNDERSTANDING_MIGRATIONS } from '@trame/understanding';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import { listSpaces, SPACES_MIGRATIONS } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { TOOLS_MIGRATIONS } from '@trame/tools';
import { ACCESS_MIGRATIONS } from '@trame/access';
import { CONNECTOR_MIGRATIONS } from '@trame/connector';
import { ASSISTANT_MIGRATIONS } from './index.ts';
import { keepHeard } from './calls.ts';
import { listTalks, nameCalls, nameTalk, readTalk } from './talks.ts';
import type { AssistantDeps } from './turn.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)('conversations one finds again (spec 073)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let ben: Account;
  let space = '';
  let asked = 0;
  let deps: AssistantDeps;
  /** A call as it is opened: without a name. */
  const opened = async (ago = '0 seconds') =>
    withSystem(
      db,
      async (c) =>
        (
          await c.query<{ id: string }>(
            `insert into talks (account_id, space_id, title, named, updated_at)
             values ($1, $2, '', 'none', now() - $3::interval) returning id`,
            [ada.id, space, ago],
          )
        ).rows[0]!.id,
    );
  const say = (id: string, text: string, more: Record<string, unknown> = {}) =>
    keepHeard(deps, ada, id, { said: [{ who: 'person', text, shown: [] }], heard: 70, ...more });
  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      SKILLS_MIGRATIONS,
      FILES_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
      ACCESS_MIGRATIONS,
      TOOLS_MIGRATIONS,
      CONNECTOR_MIGRATIONS,
      UNDERSTANDING_MIGRATIONS,
      PLANS_MIGRATIONS,
      ASSISTANT_MIGRATIONS,
    ]);
    const join = async (email: string) =>
      (
        await signUp(
          db,
          {
            email,
            password: 'un-mot-de-passe-long',
            confirm: 'un-mot-de-passe-long',
            terms: true,
            locale: 'fr',
          },
          { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
        )
      ).account;
    ada = await join('ada@example.com');
    ben = await join('ben@example.com');
    space = (await listSpaces(db, ada))[0]!.id;
    deps = {
      db,
      brain: {
        look: async () => ({ text: '', cost: 0 }),
        think: async () => {
          asked += 1;
          return { text: '« Vélo de Léa. »', calls: [], kept: [], cost: 10 };
        },
      },
      voice: null,
      connector: {} as never,
      tools: {} as never,
      dailyLimit: 1_000_000,
    };
  }, 40_000);
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('P4: a call is named once it is over, from what was said, once', async () => {
    const id = await opened();
    expect((await say(id, 'Il faut réparer le vélo de Léa')).title).toBeUndefined();
    expect((await listTalks(db, ada, space))[0]).toMatchObject({ title: '', callSeconds: 70 });
    const end = await keepHeard(deps, ada, id, { said: [], end: true });
    expect(end.title).toBe('Vélo de Léa');
    await keepHeard(deps, ada, id, { said: [], end: true });
    expect(asked).toBe(1);
  });

  it('P4: a call from before gets its name when the list is read; an empty one is left', async () => {
    const id = await opened('1 day');
    await opened('2 days');
    await say(id, 'La chaudière fuit');
    await withSystem(db, (c) =>
      c.query("update talks set updated_at = now() - interval '1 day' where id = $1", [id]),
    );
    const before = asked;
    await nameCalls(deps, ada, space);
    await nameCalls(deps, ada, space);
    expect(asked).toBe(before + 1);
    expect((await listTalks(db, ada, space)).find((t) => t.id === id)?.title).toBe('Vélo de Léa');
  });

  it('P4: without an AI, or its day spent, the first words are the name', async () => {
    const id = await opened();
    await say(id, 'Prévenir le voisin pour samedi');
    const end = await keepHeard({ ...deps, dailyLimit: 1 }, ada, id, { said: [], end: true });
    expect(end.title).toBe('Prévenir le voisin pour samedi');
  });

  it('P5 P9: a chosen name stays, and only its person gives it', async () => {
    const id = await opened();
    await say(id, 'On parle du jardin');
    await nameTalk(db, ada, id, { title: '  Mon   jardin ' });
    expect((await keepHeard(deps, ada, id, { said: [], end: true })).title).toBe('Mon jardin');
    await expect(nameTalk(db, ben, id, { title: 'À moi' })).rejects.toMatchObject({
      code: 'talk_not_found',
    });
    await expect(nameTalk(db, ada, id, { title: '   ' })).rejects.toMatchObject({
      code: 'invalid_talk_name',
    });
  });

  it('P6 P9: found by a word said in it, without its accents, with what was around', async () => {
    const id = await opened();
    await say(id, `${'Avant tout, on regarde le reste. '.repeat(8)}Le résumé du préau est prêt.`);
    const found = await listTalks(db, ada, space, 'preau RESUME');
    expect(found.map((t) => t.id)).toEqual([id]);
    expect(found[0]!.found).toContain('préau');
    expect(found[0]!.found!.length).toBeLessThan(130);
    expect(await listTalks(db, ada, space, 'introuvable')).toEqual([]);
    expect(await listTalks(db, ben, space, 'preau')).toEqual([]);
    expect((await readTalk(db, ada, id)).length).toBe(1);
  });
});
