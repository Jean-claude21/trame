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

describe.skipIf(!adminUrl)(
  'dates with an hour and an end, yes or no, field settings (spec 022)',
  () => {
    let test: TestDatabase;
    let db: Database;
    let app: Hono;
    let cookie = '';
    let space = '';
    let type = '';

    const call = (method: string, path: string, body?: unknown) =>
      app.request(path, {
        method,
        headers: { 'content-type': 'application/json', origin: PUBLIC, cookie },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    const json = async (r: Response) => (await r.json()) as Json;
    const change = async (ops: unknown[]) =>
      json(await call('POST', `/v1/spaces/${space}/changes`, { ops }));
    const create = (values: Json) => change([{ op: 'entry.create', type, values }]);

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
      const made = await change([
        {
          op: 'type.create',
          type: {
            name: 'Séances',
            fields: [
              { key: 'title', label: 'Titre', kind: 'text' },
              { key: 'when', label: 'Quand', kind: 'date', time: true, end: true },
              { key: 'day', label: 'Jour', kind: 'date' },
              { key: 'done', label: 'Fait', kind: 'checkbox' },
            ],
          },
        },
      ]);
      expect(made.state).toBe('applied');
      type = made.effects[0].id;
    });

    afterAll(async () => {
      await db?.end();
      await test?.drop();
    });

    it('keeps an hour, an end and a yes or no (C1, C2)', async () => {
      const made = await create({
        title: 'Atelier',
        when: '2026-12-23T18:30/2026-12-23T20:00',
        day: '2026-12-24',
        done: true,
      });
      expect(made.state).toBe('applied');
      const entry = (
        await json(await call('GET', `/v1/spaces/${space}/entries/${made.effects[0].id}`))
      ).entry as Json;
      expect(entry.values).toMatchObject({
        when: '2026-12-23T18:30/2026-12-23T20:00',
        day: '2026-12-24',
        done: true,
      });
      // A day alone in a field with an hour starts at midnight.
      const day = await create({ title: 'Journée', when: '2026-12-25' });
      expect(day.state).toBe('applied');
    });

    it('refuses an end before the start, a day with two readings, words for a yes or no (C3)', async () => {
      for (const values of [
        { title: 'a', when: '2026-12-23T20:00/2026-12-23T18:30' },
        { title: 'b', day: '03/04/2026' },
        { title: 'c', done: 'peut-être' },
      ]) {
        const r = await call('POST', `/v1/spaces/${space}/changes`, {
          ops: [{ op: 'entry.create', type, values }],
        });
        expect(r.status).toBe(400);
        expect((await json(r)).error.code).toBe('value_bad_value');
      }
    });

    it('098: keeps the day of a moment, and a yes said in words', async () => {
      const made = await create({ title: 'Taxi', day: '2026-12-24T20:00:00.000Z', done: 'oui' });
      const { entry } = await json(
        await call('GET', `/v1/spaces/${space}/entries/${made.effects[0].id}`),
      );
      expect(entry.values).toMatchObject({ day: '2026-12-24', done: true });
    });

    it('changes the settings of a field that exists, keeping its values (C6)', async () => {
      const structure = await json(await call('GET', `/v1/spaces/${space}/structure`));
      const fields = (structure.types as Json[]).find((t) => t.id === type)!.fields as Json[];
      const next = fields.map((f) => (f.key === 'day' ? { ...f, time: true } : f));
      const changed = await change([
        { op: 'type.update', type, values: { name: 'Séances', fields: next } },
      ]);
      expect(changed.state).toBe('applied');
      const now = await create({ title: 'Rendez-vous', day: '2026-12-28T09:15' });
      expect(now.state).toBe('applied');
    });
  },
);
