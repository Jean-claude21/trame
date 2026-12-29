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

describe.skipIf(!adminUrl)('views across collections, kept and pinned (spec 023)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let cookie = '';
  let space = '';
  let books = '';
  let notes = '';

  const call = (method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { 'content-type': 'application/json', origin: PUBLIC, cookie },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const json = async (r: Response) => (await r.json()) as Json;
  const change = async (ops: unknown[]) =>
    json(await call('POST', `/v1/spaces/${space}/changes`, { ops }));
  const views = async () =>
    (await json(await call('GET', `/v1/spaces/${space}/structure`))).views as Json[];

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
          name: 'Livres',
          fields: [
            { key: 'title', label: 'Titre', kind: 'text' },
            { key: 'on', label: 'Le', kind: 'date' },
            { key: 'read', label: 'Lu', kind: 'checkbox' },
          ],
        },
      },
    ]);
    books = made.effects[0].id;
    notes = ((await json(await call('GET', '/v1/spaces'))).spaces as Json[])[0]!.captureTypeId;
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('keeps entries written together in one order, whatever changes in them (spec 032)', async () => {
    const made = await change(
      Array.from({ length: 12 }, (_, i) => ({
        op: 'entry.create',
        type: books,
        values: { title: `Same moment ${i}` },
      })),
    );
    const ids = made.effects.map((e: { id: string }) => e.id);
    const order = async () => {
      const read = await json(await call('GET', `/v1/spaces/${space}/entries?type=${books}`));
      return (read.entries as Json[]).map((e) => e.id).filter((id) => ids.includes(id));
    };
    const before = await order();
    for (const id of [ids[3], ids[7], ids[0]])
      await change([{ op: 'entry.update', entry: id, values: { title: 'Changed' } }]);
    expect(await order()).toEqual(before);
    await change(ids.map((entry: string) => ({ op: 'entry.delete', entry })));
  });

  it('saves a view of the whole space, with its filter and its pin (C1, C4)', async () => {
    const made = await change([
      {
        op: 'view.create',
        view: {
          name: 'Ouvert',
          kind: 'calendar',
          mode: 'list',
          filter: { open: true, when: 'week', types: [books] },
          pinned: true,
        },
      },
    ]);
    expect(made.state).toBe('applied');
    const view = (await views()).find((v) => v.id === made.effects[0].id)!;
    expect(view).toMatchObject({
      appId: null,
      typeId: null,
      kind: 'calendar',
      mode: 'list',
      filter: { open: true, when: 'week', types: [books] },
      pinned: true,
    });
  });

  it('offers across the space the layouts its collections allow (C1)', async () => {
    const r = await call('POST', `/v1/spaces/${space}/changes`, {
      ops: [{ op: 'view.create', view: { name: 'Images', kind: 'gallery' } }],
    });
    expect(r.status).toBe(400);
    expect((await json(r)).error.code).toBe('view_kind_unavailable');
    const both = await call('POST', `/v1/spaces/${space}/changes`, {
      ops: [{ op: 'view.create', view: { appId: books, typeId: notes, name: 'X', kind: 'table' } }],
    });
    expect(both.status).toBe(400);
  });

  it('changes only what it is told, and undoes back to the filter and pin it had (C4, C6)', async () => {
    const view = (await views()).find((v) => v.name === 'Ouvert')!;
    const unpin = await change([{ op: 'view.update', view: view.id, values: { pinned: false } }]);
    expect(unpin.state).toBe('applied');
    const after = (await views()).find((v) => v.id === view.id)!;
    expect(after).toMatchObject({ name: 'Ouvert', pinned: false, filter: view.filter });
    const undo = await json(await call('POST', `/v1/spaces/${space}/changes/${unpin.id}/undo`, {}));
    expect(undo.state ?? undo.change?.state).toBeDefined();
    expect((await views()).find((v) => v.id === view.id)).toMatchObject({ pinned: true });
  });

  it('keeps how each collection is read, refuses what its fields cannot give (spec 033)', async () => {
    const settings = {
      where: { match: 'all', rules: [{ field: 'read', op: 'unchecked' }] },
      group: [{ field: 'on', by: 'month' }],
      summary: { on: 'max' },
      columns: ['on', 'read'],
    };
    const view = { name: 'Lus', kind: 'table', typeId: books, tables: { [books]: settings } };
    const made = await change([{ op: 'view.create', view }]);
    const id = made.effects[0].id;
    const now = async () => (await views()).find((v) => v.id === id)!;
    expect((await now()).tables).toEqual({ [books]: settings });

    // A name alone leaves the settings; settings sent replace those of their collection.
    await change([{ op: 'view.update', view: id, values: { name: 'Lectures' } }]);
    expect((await now()).tables).toEqual({ [books]: settings });
    const sorted = { sort: [{ field: 'on', desc: true }] };
    const next = await change([
      { op: 'view.update', view: id, values: { tables: { [books]: sorted } } },
    ]);
    expect((await now()).tables).toEqual({ [books]: sorted });
    const undone = await call('POST', `/v1/spaces/${space}/changes/${next.id}/undo`);
    expect(undone.status).toBe(200);
    expect((await now()).tables).toEqual({ [books]: settings });

    const refused = async (tables: unknown) =>
      (await change([{ op: 'view.update', view: id, values: { tables } }])).error;
    expect(await refused({ [books]: { summary: { title: 'sum' } } })).toMatchObject({
      code: 'invalid_table',
      details: { code: 'summary', field: 'title' },
    });
    expect((await refused({ [books]: { sort: [{ field: 'gone' }] } })).code).toBe('invalid_table');
    expect((await refused({ [notes]: { sort: [{ field: 'title' }] } })).code).toBe(
      'type_not_found',
    );
  });

  it('follows any single choice as stages, and filters by what is linked (spec 034)', async () => {
    const f = (key: string, kind: string, more: object = {}) => ({
      key,
      label: key,
      kind,
      ...more,
    });
    const made = await change([
      {
        op: 'type.create',
        type: {
          name: 'Boxes',
          fields: [
            f('title', 'text'),
            f('state', 'choice', { options: ['a', 'b'] }),
            f('level', 'choice', { options: ['low', 'high'] }),
            f('tags', 'choice', { options: ['x'], multiple: true }),
          ],
        },
      },
    ]);
    const boxes = made.effects[0].id as string;
    const linked = await change([
      {
        op: 'type.create',
        type: { name: 'Parts', fields: [f('title', 'text'), f('box', 'link', { target: boxes })] },
      },
    ]);
    const parts = linked.effects[0].id as string;
    const view = (tables: object) => [
      { op: 'view.create', view: { name: 'V', kind: 'kanban', tables } },
    ];
    const board = await change(view({ [boxes]: { stage: 'level' } }));
    expect(board.state).toBe('applied');
    expect((await change(view({ [boxes]: { stage: 'tags' } }))).error).toMatchObject({
      code: 'invalid_table',
      details: { code: 'stage', field: 'tags' },
    });
    const rule = (field: string, op: string, value: unknown) => ({
      [parts]: { where: { rules: [{ field, op, value }] } },
    });
    expect((await change(view(rule('box.level', 'any', ['high'])))).state).toBe('applied');
    expect((await change(view(rule('box.gone', 'any', ['high'])))).error.code).toBe(
      'invalid_table',
    );
    // A list read alone brings what its links point to.
    const box = (
      await change([{ op: 'entry.create', type: boxes, values: { title: 'B', level: 'high' } }])
    ).effects[0].id as string;
    await change([{ op: 'entry.create', type: parts, values: { title: 'P', box } }]);
    const read = await json(await call('GET', `/v1/spaces/${space}/entries?type=${parts}`));
    expect(read.names).toEqual({ [box]: 'B' });
    expect(read.linked).toEqual({ [box]: { title: 'B', level: 'high' } });
  });

  it('keeps a chart and a dashboard, refuses what the fields cannot give, undoes (spec 042)', async () => {
    const made = await change([
      {
        op: 'type.create',
        type: {
          name: 'Jars',
          fields: [
            { key: 'title', label: 'title', kind: 'text' },
            { key: 'cost', label: 'cost', kind: 'money', currency: 'EUR' },
            { key: 'on', label: 'on', kind: 'date' },
          ],
        },
      },
    ]);
    const jars = made.effects[0].id as string;
    const chart = {
      type: jars,
      form: 'columns',
      measure: { op: 'sum', field: 'cost' },
      by: { field: 'on', step: 'month' },
    };
    const create = (kind: string, layout: object) =>
      change([{ op: 'view.create', view: { typeId: jars, name: kind, kind, layout } }]);
    const drawn = await create('chart', { chart });
    expect(drawn.state).toBe('applied');
    const id = drawn.effects[0].id as string;
    expect((await create('chart', {})).error).toMatchObject({
      code: 'invalid_layout',
      details: { code: 'chart_missing' },
    });
    expect(
      (await create('chart', { chart: { ...chart, by: { field: 'gone' } } })).error,
    ).toMatchObject({ code: 'invalid_layout', details: { code: 'unknown_field', field: 'gone' } });
    const views = async () =>
      (await json(await call('GET', `/v1/spaces/${space}/structure`))).views as Json[];
    const saved = async (view: string) => (await views()).find((v) => v.id === view)!.layout;
    const blocks = [
      { show: 'figures', size: 'l' },
      { view: id, size: 'm' },
    ];
    const board = (await create('overview', {})).effects[0].id as string;
    expect(await saved(board)).toEqual({});
    const arranged = await change([
      { op: 'view.update', view: board, values: { layout: { blocks } } },
    ]);
    expect(await saved(board)).toEqual({ blocks });
    await call('POST', `/v1/spaces/${space}/changes/${arranged.id}/undo`, {});
    expect(await saved(board)).toEqual({});
    // Cards with their own settings are kept as given, and only when their fields allow them (spec 088).
    const cards = [
      { chart, name: 'Pots', size: 's' },
      { list: { type: jars, order: 'latest' }, size: 'm' },
    ];
    const own = await create('overview', { blocks: cards, period: '12m' });
    expect(await saved(own.effects[0].id as string)).toEqual({ blocks: cards, period: '12m' });
    expect(
      (await create('overview', { blocks: [{ chart: { ...chart, by: { field: 'gone' } } }] }))
        .error,
    ).toMatchObject({ code: 'invalid_layout', details: { code: 'unknown_field', field: 'gone' } });
    expect(
      (await create('overview', { blocks: [{ list: { type: id, order: 'latest' } }] })).error,
    ).toMatchObject({ code: 'type_not_found' });
    // A chart removed leaves the dashboard readable, and comes back as it was.
    await change([{ op: 'view.update', view: board, values: { layout: { blocks } } }]);
    const gone = await change([{ op: 'view.delete', view: id }]);
    expect(gone.state).toBe('applied');
    expect(await saved(board)).toEqual({ blocks });
    await call('POST', `/v1/spaces/${space}/changes/${gone.id}/undo`, {});
    expect(await saved(id)).toMatchObject({ chart });
  });

  it('refuses a filter it cannot read (C1)', async () => {
    const r = await call('POST', `/v1/spaces/${space}/changes`, {
      ops: [{ op: 'view.create', view: { name: 'Y', kind: 'table', filter: { when: 'someday' } } }],
    });
    expect(r.status).toBe(400);
  });
});
