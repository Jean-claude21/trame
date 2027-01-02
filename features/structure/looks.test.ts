import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import { createDatabase, PLATFORM_MIGRATIONS, runMigrations, withAccount, withSystem, type Database } from '@trame/platform'; // prettier-ignore
import { ACCOUNTS_MIGRATIONS, type Account } from '@trame/accounts';
import { SPACES_MIGRATIONS, createSpace } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS, createApp, createType, readStructure } from './index.ts';
import { findLooks, forgetLook, keepLook } from './looks.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;

describe.skipIf(!adminUrl)('looks on a real Postgres (spec 136)', () => {
  let test: TestDatabase;
  let db: Database;
  let space = '';
  const who: Record<string, Account> = {};
  const asked: string[][] = [];
  const pictures = async (_: Account, names: { name: string }[]) => {
    asked.push(names.map((n) => n.name));
    return { Zorglub: ['box' as const, 'star' as const] };
  };

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
    ]);
    for (const name of ['ada', 'bob', 'eve']) {
      const { rows } = await withSystem(db, (c) =>
        c.query<{ id: string }>(
          "insert into accounts (email, password_hash, terms_version, terms_accepted_at) values ($1, 'x', 'x', now()) returning id",
          [`${name}@example.com`],
        ),
      );
      who[name] = { id: rows[0]!.id, email: `${name}@example.com`, locale: 'fr' } as Account;
    }
    space = (await createSpace(db, who.ada!, 'Maison')).id;
    await withSystem(db, (c) =>
      c.query("insert into members (space_id, account_id, role) values ($1, $2, 'read')", [
        space,
        who.bob!.id,
      ]),
    );
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  const looks = async (name = 'ada') => (await readStructure(db, who[name]!, space)).looks;
  const code = (p: Promise<unknown>) => p.then(() => 'ok', (e: { code: string }) => e.code); // prettier-ignore

  it('a topic made by hand takes the colour of what it names', async () => {
    const app = await createApp(db, who.ada!, space, { name: 'Santé' });
    expect([app.hue, app.icon]).toEqual([350, null]);
    expect((await createApp(db, who.ada!, space, { name: 'Dentiste' })).hue).not.toBe(350);
  });
  it('asks once for what no word knows, and keeps even that there is no answer', async () => {
    await createApp(db, who.ada!, space, { name: 'Zorglub' });
    await createApp(db, who.ada!, space, { name: 'Bidule' });
    await findLooks(db, pictures, who.ada!, space);
    await findLooks(db, pictures, who.ada!, space);
    expect(asked).toEqual([['Zorglub', 'Bidule']]);
    expect(await looks()).toEqual({
      zorglub: { icons: ['box', 'star'], hue: 45, own: false },
      bidule: { icons: [], hue: null, own: false },
    });
  });
  it('without an AI, or refused by the person, nothing is kept: it may be asked later', async () => {
    await createApp(db, who.ada!, space, { name: 'Machin' });
    await findLooks(db, undefined, who.ada!, space);
    await findLooks(db, async () => null, who.ada!, space);
    await findLooks(db, () => Promise.reject(new Error('down')), who.ada!, space);
    expect(await looks()).not.toHaveProperty('machin');
  });
  it('a person’s choice is kept, for a list and for a name, and taken back', async () => {
    const made = (await createType(db, who.ada!, space, {
      name: 'Courses',
      fields: [{ key: 'title', label: 'Titre', kind: 'text' }],
    })) as { created: { id: string } };
    const type = made.created.id;
    await keepLook(db, who.ada!, space, { type, icon: 'leaf', hue: 155 });
    await keepLook(db, who.ada!, space, { name: 'ZORGLUB', icon: 'cup' });
    await findLooks(db, async () => ({ Zorglub: ['box'] }), who.ada!, space);
    expect(await looks('bob')).toMatchObject({
      [type]: { icons: ['leaf'], hue: 155, own: true },
      zorglub: { icons: ['cup'], own: true },
    });
    await forgetLook(db, who.ada!, space, { type });
    expect(await looks()).not.toHaveProperty(type);
  });
  it('who only reads cannot change them, nor someone outside read them', async () => {
    expect(await code(keepLook(db, who.bob!, space, { name: 'x', icon: 'cup' }))).toBe('forbidden');
    expect(await code(findLooks(db, pictures, who.bob!, space))).toBe('forbidden');
    const seen = await withAccount(db, who.eve!.id, (c) => c.query('select key from looks'));
    expect(seen.rows).toEqual([]);
  });
  it('refuses a picture or a colour that does not exist', async () => {
    for (const bad of [{ icon: 'rocket' }, { icon: 'cup', hue: 12 }, { icon: 'cup', name: '!!' }])
      expect(await code(keepLook(db, who.ada!, space, { name: 'x', ...bad }))).toBe(
        'invalid_input',
      );
  });
});
