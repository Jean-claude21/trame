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
import {
  changeHabit,
  dropHabit,
  keepHabit,
  listHabits,
  MAX_HABITS,
  STRUCTURE_MIGRATIONS,
} from '@trame/structure';
import { submitChange } from '@trame/entries';
import { ENTRIES_MIGRATIONS } from '@trame/entries';
import { FILES_MIGRATIONS, type LocalStore } from '@trame/files';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { TOOLS_MIGRATIONS } from '@trame/tools';
import { ACCESS_MIGRATIONS } from '@trame/access';
import { callTool, CONNECTOR_MIGRATIONS, type ConnectorDeps } from '@trame/connector';
import { ASSISTANT_MIGRATIONS, seeFile, tidyAlone, type AssistantDeps } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)('filing habits (spec 072)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let ben: Account;
  let space = '';
  const asked: { instructions: string; tools: string[] }[] = [];
  const drive = new Map<string, Uint8Array>();
  const local: LocalStore = {
    put: async ({ name, bytes }) => (drive.set(name, bytes), { ref: name, link: '' }),
    get: async (ref) => drive.get(ref) ?? null,
  };
  let deps: AssistantDeps;
  let connector: ConnectorDeps;
  const from = async (
    name: string,
    args: Record<string, unknown>,
    who: Record<string, unknown> = {},
  ) => {
    const r = await callTool(
      connector,
      { id: ada.id, email: ada.email, client: 'Claude', access: 'edit', ...who } as never,
      name,
      { space, ...args },
    );
    return r.content.map((c) => c.text).join('\n');
  };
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
    connector = {
      db,
      originals: { kind: 'local', local },
      publicUrl: 'https://t.test',
      see: (account, file) => seeFile(deps, account, file),
    };
    deps = {
      db,
      brain: {
        look: async () => ({ text: '', cost: 0 }),
        think: async (ask) => {
          asked.push({ instructions: ask.instructions, tools: ask.tools.map((t) => t.name) });
          return { text: 'NOTHING', calls: [], kept: [], cost: 0 };
        },
      },
      voice: null,
      connector,
      tools: {} as never,
      dailyLimit: 1_000_000,
    };
  }, 40_000);
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('H2 H3: said twice it stays one, it is corrected and forgotten, and forty is the end', async () => {
    const one = await keepHabit(db, ada, space, '  Le sport va dans   Santé. ');
    expect(one.text).toBe('Le sport va dans Santé.');
    expect((await keepHabit(db, ada, space, 'le sport va dans sante')).id).toBe(one.id);
    expect((await changeHabit(db, ada, space, one.id, 'Le sport va dans Forme')).text).toBe(
      'Le sport va dans Forme',
    );
    await expect(keepHabit(db, ada, space, '   ')).rejects.toMatchObject({ code: 'invalid_habit' });
    await expect(keepHabit(db, ada, space, 'x'.repeat(241))).rejects.toMatchObject({
      code: 'invalid_habit',
    });
    for (let i = 1; i < MAX_HABITS; i++) await keepHabit(db, ada, space, `Règle ${i}`);
    await expect(keepHabit(db, ada, space, 'Une de trop')).rejects.toMatchObject({
      code: 'habits_full',
    });
    for (const h of await listHabits(db, ada, space)) await dropHabit(db, ada, space, h.id);
    expect(await listHabits(db, ada, space)).toEqual([]);
    await expect(dropHabit(db, ada, space, one.id)).rejects.toMatchObject({
      code: 'habit_not_found',
    });
  });

  it('H4: another member of the space neither sees nor changes mine', async () => {
    await withSystem(db, (c) =>
      c.query("insert into members (space_id, account_id, role) values ($1, $2, 'edit')", [
        space,
        ben.id,
      ]),
    );
    const mine = await keepHabit(db, ada, space, 'Les reçus vont dans Comptes');
    expect(await listHabits(db, ben, space)).toEqual([]);
    await expect(changeHabit(db, ben, space, mine.id, 'Autre')).rejects.toMatchObject({
      code: 'habit_not_found',
    });
    await expect(dropHabit(db, ben, space, mine.id)).rejects.toMatchObject({
      code: 'habit_not_found',
    });
    expect((await listHabits(db, ada, space)).map((h) => h.text)).toEqual([mine.text]);
  });

  it('H5: a connected AI receives them and keeps new ones; one that only reads does not write', async () => {
    expect(await from('find', {})).toContain('Les reçus vont dans Comptes');
    expect(await from('habit', { learn: 'Les livres vont dans Lectures' })).toContain('Remembered');
    expect(await from('habit', { learn: 'Une autre' }, { access: 'read' })).toContain('only read');
    const key = { id: 'k', spaceId: space, name: 'Script', access: 'edit' };
    expect(await from('habit', {}, { key })).toContain('no filing habits');
    expect(await from('find', {}, { key })).not.toContain('Les reçus vont dans Comptes');
    expect(await listHabits(db, ada, space)).toHaveLength(2);
  });

  it('H6: the daily filing knows them, may propose and remind, never decide', async () => {
    const notes = (await listSpaces(db, ada))[0]!.captureTypeId!;
    await submitChange(db, ada, space, {
      ops: [{ op: 'entry.create', type: notes, values: { text: 'Rendre la perceuse' } }],
    });
    asked.length = 0;
    await tidyAlone(deps, { accountId: ada.id, spaceId: space, timeZone: 'UTC', since: null });
    expect(asked[0]!.instructions).toContain('Les livres vont dans Lectures');
    expect(asked[0]!.tools).toEqual(expect.arrayContaining(['remember', 'shape', 'schedule']));
    expect(asked[0]!.tools).not.toContain('decide');
    expect(asked[0]!.tools).not.toContain('habit');
  });

  it('H8: an id copied with a wrong letter still means its thing, and only that', async () => {
    const notes = (await listSpaces(db, ada))[0]!.captureTypeId!;
    const slip = notes.slice(0, 9) + 'ffff' + notes.slice(13);
    expect(await from('find', { type: slip })).toContain('Rendre la perceuse');
    const far = 'ffffffff' + notes.slice(8);
    expect(await from('find', { type: far })).not.toContain('Rendre la perceuse');
  });

  it('H8: a link is said by its name in a collection the same list makes, and in its templates', async () => {
    const made = await submitChange(db, ada, space, {
      ops: [
        {
          op: 'type.create',
          type: { name: 'Rayons', fields: [{ key: 'title', label: 'Nom', kind: 'text' }] },
        },
      ],
    });
    const shelf = (made.effects[0] as { id: string }).id;
    await submitChange(db, ada, space, {
      ops: [{ op: 'entry.create', type: shelf, values: { title: 'Outils' } }],
    });
    const said = await from('shape', {
      nothing: true,
      ops: [
        {
          op: 'type.create',
          type: {
            name: 'Objets',
            fields: [
              { key: 'title', label: 'Nom', kind: 'text' },
              { key: 'shelf', label: 'Rayon', kind: 'link', target: 'Rayons' },
            ],
            templates: [{ key: 'Nouvel-outil', name: 'Outil', values: { shelf: 'Outils' } }],
          },
        },
      ],
    });
    expect(said).toMatch(/Proposed|Applied/);
  });
});
