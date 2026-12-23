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
  'what an entry may hold: required, unique, bounds, starting values (spec 035)',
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
            name: 'Things',
            fields: [
              { key: 'title', label: 'Title', kind: 'text' },
              { key: 'ref', label: 'Ref', kind: 'text' },
              { key: 'n', label: 'N', kind: 'number' },
              { key: 'p', label: 'P', kind: 'money', default: '5.00', atLeast: 1, atMost: 10 },
              { key: 'c', label: 'C', kind: 'choice', options: ['a', 'b'], default: 'a' },
              { key: 'd', label: 'D', kind: 'date', default: 'today' },
              { key: 'ok', label: 'Ok', kind: 'checkbox', default: true },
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

    const read = async (id: string) =>
      (await json(await call('GET', `/v1/spaces/${space}/entries/${id}`))).entry as Json;
    const fieldsNow = async () =>
      ((await json(await call('GET', `/v1/spaces/${space}/structure`))).types as Json[]).find(
        (t) => t.id === type,
      )!.fields as Json[];
    const setField = async (key: string, more: Json) =>
      change([
        {
          op: 'type.update',
          type,
          values: {
            fields: (await fieldsNow()).map((f) => (f.key === key ? { ...f, ...more } : f)),
          },
        },
      ]);

    it('starts a new entry with the defaults, and keeps empty what was cleared (C3)', async () => {
      const made = await create({ title: 'one', ref: 'x', c: null });
      const { values, provenance } = await read(made.effects[0].id);
      expect(values).toMatchObject({ p: { amount: '5.00', currency: 'EUR' }, ok: true });
      expect(values.d).toBe(new Date().toISOString().slice(0, 10));
      expect(values.c).toBeUndefined();
      expect(provenance.p).toBeUndefined();
      expect(provenance.ref).toBeDefined();
    });

    it('refuses out of bounds, saying the limits (C4)', async () => {
      expect((await create({ title: 'two', p: '10' })).state).toBe('applied');
      expect((await create({ title: 'three', p: '10.01' })).error).toMatchObject({
        code: 'value_out_of_bounds',
        details: { label: 'P', atLeast: 1, atMost: 10 },
      });
    });

    it('leaves what was there before a rule, checks what is written after (C1, C4)', async () => {
      const made = await create({ title: 'old', n: 50 });
      const id = made.effects[0].id as string;
      expect((await setField('n', { atMost: 10 })).state).toBe('applied');
      expect((await setField('ref', { required: true })).state).toBe('applied');
      const edit = (values: Json) => change([{ op: 'entry.update', entry: id, values }]);
      expect((await edit({ title: 'renamed' })).state).toBe('applied');
      expect((await edit({ n: 11 })).error.code).toBe('value_out_of_bounds');
      expect((await create({ title: 'new' })).error).toMatchObject({
        code: 'value_required',
        details: { label: 'Ref' },
      });
    });

    it('refuses to make unique a field that holds twins, naming one (C2)', async () => {
      const a = await create({ title: 'a', ref: 'Same' });
      await create({ title: 'b', ref: 'same ' });
      const refused = await setField('ref', { unique: true });
      expect(refused.error.code).toBe('field_has_twins');
      expect(refused.error.details).toMatchObject({ label: 'Ref' });
      expect(String(refused.error.details.value).toLowerCase()).toContain('same');
      await change([{ op: 'entry.delete', entry: a.effects[0].id }]);
      expect((await setField('ref', { unique: true })).state).toBe('applied');
      expect((await create({ title: 'c', ref: 'SAME' })).error.code).toBe('value_not_unique');
    });

    it('refuses rules that contradict each other', async () => {
      expect((await setField('p', { atLeast: 20 })).error.code).toBe('field_bounds');
      expect((await setField('p', { default: '11.00' })).error.code).toBe('field_default');
      expect((await setField('c', { default: 'z' })).error.code).toBe('field_default');
    });

    it('shows an entry the long texts that name it (spec 036, C5)', async () => {
      const notes = (
        await change([
          {
            op: 'type.create',
            type: {
              name: 'Pages',
              fields: [
                { key: 'title', label: 'Title', kind: 'text', required: false },
                { key: 'body', label: 'Body', kind: 'text', long: true },
              ],
            },
          },
        ])
      ).effects[0].id;
      const target = (await create({ title: 'named', ref: 'named' })).effects[0].id as string;
      const text = `See [named](trame:${target}).`;
      const page = await change([
        { op: 'entry.create', type: notes, values: { body: `# Page\n${text}` } },
        { op: 'entry.create', type: notes, values: { title: 'q', body: `only ${target}` } },
      ]);
      const seen = await json(await call('GET', `/v1/spaces/${space}/entries/${target}`));
      expect(seen.linkedHere).toEqual([
        {
          typeId: notes,
          field: 'body',
          entries: [expect.objectContaining({ id: page.effects[0].id, title: 'Page' })],
          total: 1,
        },
      ]);
    });

    it('names and describes a collection in one undoable Change (C6)', async () => {
      const done = await change([
        {
          op: 'type.update',
          type,
          values: { name: 'Items', aliases: ['stuff'], description: 'What is kept' },
        },
      ]);
      expect(done.state).toBe('applied');
      const now = async () =>
        ((await json(await call('GET', `/v1/spaces/${space}/structure`))).types as Json[]).find(
          (t) => t.id === type,
        )!;
      expect(await now()).toMatchObject({ name: 'Items', aliases: ['stuff'] });
      await call('POST', `/v1/spaces/${space}/changes/${done.id}/undo`);
      expect(await now()).toMatchObject({ name: 'Things', aliases: [], description: '' });
    });
  },
);
