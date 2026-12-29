import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createLogger,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountsRoutes } from '@trame/accounts';
import { SPACES_MIGRATIONS, spacesRoutes } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS, structureRoutes } from '@trame/structure';
import { ENTRIES_MIGRATIONS, entriesRoutes } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('skills, the tenth notion, through the single pipe (spec 024)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let cookie = '';
  let space = '';

  const call = (method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { 'content-type': 'application/json', origin: PUBLIC, cookie },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const json = async (r: Response) => (await r.json()) as Json;
  const change = async (ops: unknown[]) =>
    json(await call('POST', `/v1/spaces/${space}/changes`, { ops }));
  const skills = async () =>
    (await json(await call('GET', `/v1/spaces/${space}/structure`))).skills as Json[];
  const undo = (id: string) => call('POST', `/v1/spaces/${space}/changes/${id}/undo`, {});

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
    ]);
    app = new Hono();
    app.route(
      '/',
      accountsRoutes({
        db,
        mailer: { send: async () => {} },
        admins: [],
        publicUrl: PUBLIC,
        log: createLogger('error'),
      }),
    );
    app.route('/', spacesRoutes({ db, mailer: { send: async () => {} }, publicUrl: PUBLIC }));
    app.route('/', structureRoutes({ db }));
    app.route('/', entriesRoutes({ db }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    const r = await call('POST', '/auth/sign-up', {
      email: 'ada@example.com',
      password: PASSWORD,
      confirm: PASSWORD,
      terms: true,
      locale: 'fr',
    });
    cookie = `trame_session=${/trame_session=([^;]+)/.exec(r.headers.get('set-cookie')!)![1]}`;
    space = ((await json(await call('GET', '/v1/spaces'))).spaces as Json[])[0]!.id;
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('creates, changes and removes a skill, each undoable (C1, C2)', async () => {
    const made = await change([
      {
        op: 'skill.create',
        skill: { name: 'Point', description: 'Le dimanche.', body: '## Étapes\n1. Lire' },
      },
    ]);
    expect(made.state).toBe('applied');
    const id = made.effects[0].id as string;
    expect(await skills()).toEqual([
      expect.objectContaining({
        id,
        name: 'Point',
        description: 'Le dimanche.',
        body: '## Étapes\n1. Lire',
      }),
    ]);

    // A change names only what it changes; undo gives the skill back as it was.
    const edited = await change([
      { op: 'skill.update', skill: id, values: { body: '1. Lire\n2. Dire' } },
    ]);
    expect((await skills())[0]).toMatchObject({ name: 'Point', body: '1. Lire\n2. Dire' });
    expect((await undo(edited.id)).status).toBe(200);
    expect((await skills())[0]).toMatchObject({ body: '## Étapes\n1. Lire' });

    // Removed, then put back with the same id; undoing the creation removes it.
    const removed = await change([{ op: 'skill.delete', skill: id }]);
    expect(await skills()).toEqual([]);
    expect((await undo(removed.id)).status).toBe(200);
    expect((await skills()).map((s) => s.id)).toEqual([id]);
    expect((await undo(made.id)).status).toBe(200);
    expect(await skills()).toEqual([]);
  });

  it('stands under a category, changed, taken off and undone like the rest (080 S2)', async () => {
    const made = await change([
      { op: 'skill.create', skill: { name: 'Bilan', category: '  Travail ' } },
      { op: 'skill.create', skill: { name: 'Menu' } },
    ]);
    const id = made.effects[0].id as string;
    const under = async () => (await skills()).map((s) => [s.name, s.category]);
    expect(await under()).toEqual([
      ['Bilan', 'Travail'],
      ['Menu', ''],
    ]);
    // Renaming it leaves its category alone.
    await change([{ op: 'skill.update', skill: id, values: { description: 'Le vendredi.' } }]);
    expect((await under())[0]).toEqual(['Bilan', 'Travail']);
    const off = await change([{ op: 'skill.update', skill: id, values: { category: '' } }]);
    expect((await under())[0]).toEqual(['Bilan', '']);
    expect((await undo(off.id)).status).toBe(200);
    expect((await under())[0]).toEqual(['Bilan', 'Travail']);
    const gone = await change([{ op: 'skill.delete', skill: id }]);
    expect((await undo(gone.id)).status).toBe(200);
    expect((await under())[0]).toEqual(['Bilan', 'Travail']);
    const long = { op: 'skill.update', skill: id, values: { category: 'x'.repeat(41) } };
    expect((await call('POST', `/v1/spaces/${space}/changes`, { ops: [long] })).status).toBe(400);
    for (const s of await skills()) await change([{ op: 'skill.delete', skill: s.id }]);
  });

  it('refuses a skill without a name, and an unknown one (C1)', async () => {
    const bad = await call('POST', `/v1/spaces/${space}/changes`, {
      ops: [{ op: 'skill.create', skill: { name: ' ', body: 'x' } }],
    });
    expect(bad.status).toBe(400);
    const gone = await call('POST', `/v1/spaces/${space}/changes`, {
      ops: [{ op: 'skill.delete', skill: '00000000-0000-4000-8000-000000000000' }],
    });
    expect(gone.status).toBe(404);
  });
});
