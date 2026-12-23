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

describe.skipIf(!adminUrl)('confirming or correcting a value read or deduced (spec 026)', () => {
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
  let type = '';
  const entry = async (id: string) =>
    (await json(await call('GET', `/v1/spaces/${space}/entries/${id}`))).entry as Json;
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
    const made = await change([
      {
        op: 'type.create',
        type: {
          name: 'Pièces',
          fields: [
            { key: 'title', label: 'Titre', kind: 'text' },
            { key: 'until', label: 'Valable jusqu’au', kind: 'date' },
            { key: 'number', label: 'Numéro', kind: 'text' },
          ],
        },
      },
    ]);
    type = made.effects[0].id;
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('confirms read and deduced values, keeps their source, and undoes (C1, C2)', async () => {
    const made = await change([
      {
        op: 'entry.create',
        type,
        values: { title: 'Carte', until: '2031-05-01', number: 'AB12' },
        provenance: {
          until: { how: 'read', from: 'scan.pdf', quote: 'valable jusqu’au 01/05/2031' },
          number: { how: 'deduced' },
        },
      },
    ]);
    const id = made.effects[0].id as string;
    expect((await entry(id)).provenance).toMatchObject({
      title: { how: 'said' },
      number: { how: 'deduced' },
    });

    const confirmed = await change([{ op: 'entry.confirm', entry: id, keys: ['until'] }]);
    expect(confirmed.state).toBe('applied');
    const after = await entry(id);
    expect(after.values.until).toBe('2031-05-01');
    expect(after.provenance.until).toEqual({
      how: 'confirmed',
      from: 'scan.pdf',
      quote: 'valable jusqu’au 01/05/2031',
    });
    expect(after.provenance.number).toEqual({ how: 'deduced' });

    // Undo gives the value back as read, not yet checked.
    expect((await undo(confirmed.id)).status).toBe(200);
    expect((await entry(id)).provenance.until.how).toBe('read');

    // Correcting is writing the right value: it becomes said by the person.
    await change([{ op: 'entry.update', entry: id, values: { number: 'AB13' } }]);
    expect((await entry(id)).provenance.number).toEqual({ how: 'said' });
  });

  it('refuses to confirm what needs no check (C1)', async () => {
    const made = await change([{ op: 'entry.create', type, values: { title: 'Dite' } }]);
    const r = await call('POST', `/v1/spaces/${space}/changes`, {
      ops: [{ op: 'entry.confirm', entry: made.effects[0].id, keys: ['title', 'until'] }],
    });
    expect(r.status).toBe(400);
    expect((await json(r)).error.code).toBe('nothing_to_confirm');
  });

  it('keeps entries with an unchecked value in a view filter (C4)', async () => {
    const view = await change([
      {
        op: 'view.create',
        view: { typeId: type, name: 'À vérifier', kind: 'table', filter: { unsure: true } },
      },
    ]);
    expect(view.state).toBe('applied');
    const views = (await json(await call('GET', `/v1/spaces/${space}/structure`))).views as Json[];
    expect(views.find((v) => v.name === 'À vérifier')!.filter).toEqual({ unsure: true });
  });
});
