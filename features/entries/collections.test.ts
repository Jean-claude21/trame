import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cpSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Hono } from 'hono';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createLogger,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withSystem,
  type Database,
  type MigrationSource,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountsRoutes } from '@trame/accounts';
import { SPACES_MIGRATIONS, spacesRoutes } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS, structureRoutes } from '@trame/structure';
import { ENTRIES_MIGRATIONS, entriesRoutes } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A copy of a feature's migrations without those from `from` on: the database as it was before. */
function before(source: MigrationSource, from: string): MigrationSource {
  const dir = mkdtempSync(join(tmpdir(), 'trame-mig-'));
  for (const file of readdirSync(source.dir).filter((f) => f.endsWith('.sql') && f < from))
    cpSync(join(source.dir, file), join(dir, file));
  return { scope: source.scope, dir };
}

describe.skipIf(!adminUrl)('everything is a collection (spec 021)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const copies: string[] = [];
  let legacySpace = '';
  let legacyNote = '';
  let legacyFiled = '';
  let legacyType = '';

  async function call(method: string, path: string, body?: unknown, who = 'ada') {
    return app.request(path, {
      method,
      headers: {
        'content-type': 'application/json',
        origin: PUBLIC,
        cookie: who ? cookies[who]! : '',
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }
  const json = async (r: Response) => (await r.json()) as Json;
  const spaces = async (who = 'ada') =>
    (await json(await call('GET', '/v1/spaces', undefined, who))).spaces as Json[];
  const change = (space: string, body: unknown, who = 'ada') =>
    call('POST', `/v1/spaces/${space}/changes`, body, who);
  const entriesOf = async (space: string, type: string, who = 'ada') =>
    (await json(await call('GET', `/v1/spaces/${space}/entries?type=${type}`, undefined, who)))
      .entries as Json[];

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.ownerUrl);
    // The database as it was before spec 021: notes are entries without a type.
    const oldStructure = before(STRUCTURE_MIGRATIONS, '0003');
    const oldEntries = before(ENTRIES_MIGRATIONS, '0003');
    const oldSpaces = before(SPACES_MIGRATIONS, '0003');
    copies.push(oldStructure.dir, oldEntries.dir, oldSpaces.dir);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      oldSpaces,
      oldStructure,
      oldEntries,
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
    for (const [name, locale] of [
      ['ada', 'fr'],
      ['ben', 'en'],
    ] as const) {
      const r = await call('POST', '/auth/sign-up', {
        email: `${name}@example.com`,
        password: PASSWORD,
        confirm: PASSWORD,
        terms: true,
        locale,
      });
      cookies[name] =
        `trame_session=${/trame_session=([^;]+)/.exec(r.headers.get('set-cookie')!)![1]}`;
      ids[name] = ((await r.json()) as Json).id;
    }
    // Written the old way, straight in the tables: a note, a filed note and its history.
    await withSystem(db, async (c) => {
      legacySpace = (
        await c.query<{ id: string }>(
          "insert into spaces (name, kind, created_by) values ('Avant', 'shared', $1) returning id",
          [ids.ada],
        )
      ).rows[0]!.id;
      await c.query("insert into members (space_id, account_id, role) values ($1, $2, 'owner')", [
        legacySpace,
        ids.ada,
      ]);
      legacyType = (
        await c.query<{ id: string }>(
          `insert into types (space_id, name, fields) values ($1, 'Achat',
             '[{"key":"title","label":"Titre","kind":"text","long":false,"unique":false}]') returning id`,
          [legacySpace],
        )
      ).rows[0]!.id;
      legacyNote = (
        await c.query<{ id: string }>(
          `insert into entries (space_id, type_id, values) values ($1, null, '{"text":"appeler le plombier"}') returning id`,
          [legacySpace],
        )
      ).rows[0]!.id;
      legacyFiled = (
        await c.query<{ id: string }>(
          `insert into entries (space_id, type_id, values, provenance)
           values ($1, $2, '{"title":"Pharmacie"}', '{"title":{"how":"said"}}') returning id`,
          [legacySpace, legacyType],
        )
      ).rows[0]!.id;
      await c.query(
        `insert into changes (space_id, state, account_id, actor, via, ops, effects)
         values ($1, 'applied', $2, 'ada@example.com', 'console',
           $3::jsonb, $4::jsonb)`,
        [
          legacySpace,
          ids.ada,
          JSON.stringify([
            {
              op: 'note.file',
              note: legacyFiled,
              type: legacyType,
              values: { title: 'Pharmacie' },
              provenance: {},
            },
          ]),
          JSON.stringify([
            {
              kind: 'note.filed',
              id: legacyFiled,
              type: legacyType,
              before: { values: { text: 'pharmacie 12,40' }, provenance: {} },
              after: { values: { title: 'Pharmacie' }, provenance: { title: { how: 'said' } } },
            },
          ]),
        ],
      );
      await c.query(
        `insert into changes (space_id, state, account_id, actor, via, ops)
         values ($1, 'proposed', $2, 'ada@example.com', 'console', $3::jsonb)`,
        [
          legacySpace,
          ids.ada,
          JSON.stringify([
            { op: 'entry.create', type: null, values: { text: 'idée' }, provenance: {} },
          ]),
        ],
      );
    });
    // Spec 021 arrives.
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
    ]);
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
    for (const dir of copies) rmSync(dir, { recursive: true, force: true });
  });

  it('gives every space an ordinary « Notes » collection that receives quick notes (C2, C3, C4)', async () => {
    const [personal] = await spaces('ben');
    expect(personal!.captureTypeId).toBeTruthy();
    const structure = await json(
      await call('GET', `/v1/spaces/${personal!.id}/structure`, undefined, 'ben'),
    );
    const notes = (structure.types as Json[]).find((t) => t.id === personal!.captureTypeId)!;
    // In the creator's language; title optional, text required; no app.
    expect(notes).toMatchObject({ name: 'Notes', appId: null });
    expect(notes.fields).toEqual([
      expect.objectContaining({ key: 'title', label: 'Title', required: false }),
      expect.objectContaining({ key: 'text', label: 'Text', long: true, required: true }),
    ]);
    // Written without a collection, an entry lands there; without its text, it is refused.
    const kept = await json(
      await change(
        personal!.id,
        { ops: [{ op: 'entry.create', values: { text: 'milk' } }] },
        'ben',
      ),
    );
    expect(kept.state).toBe('applied');
    expect((await entriesOf(personal!.id, notes.id, 'ben')).map((e) => e.values.text)).toEqual([
      'milk',
    ]);
    // An ordinary collection: renamed and given a field like any other.
    const renamed = await change(
      personal!.id,
      {
        ops: [
          {
            op: 'type.update',
            type: notes.id,
            values: {
              name: 'Inbox',
              fields: [...notes.fields, { key: 'tag', label: 'Tag', kind: 'text' }],
            },
          },
        ],
      },
      'ben',
    );
    expect(renamed.status).toBe(201);
  });

  it('moves the old notes into « Notes » and keeps their history undoable (C2, C5)', async () => {
    const space = (await spaces()).find((s) => s.id === legacySpace)!;
    expect(space.captureTypeId).toBeTruthy();
    const notes = await entriesOf(legacySpace, space.captureTypeId);
    expect(notes.map((e) => e.id)).toEqual([legacyNote]);
    const history = (await json(await call('GET', `/v1/spaces/${legacySpace}/changes?limit=10`)))
      .changes as Json[];
    const filed = history.find((h) => h.state === 'applied')!;
    expect(filed.ops[0]).toMatchObject({ op: 'entry.move', entry: legacyFiled, type: legacyType });
    expect(filed.effects[0]).toMatchObject({
      kind: 'entry.moved',
      from: space.captureTypeId,
      to: legacyType,
    });
    // Undoing the old filing puts the entry back in « Notes » with its text.
    expect(
      (await json(await call('POST', `/v1/spaces/${legacySpace}/changes/${filed.id}/undo`, {})))
        .state,
    ).toBe('undone');
    const back = await json(await call('GET', `/v1/spaces/${legacySpace}/entries/${legacyFiled}`));
    expect(back.entry).toMatchObject({
      typeId: space.captureTypeId,
      values: { text: 'pharmacie 12,40' },
    });
    // The old proposal without a collection now names « Notes », and is accepted.
    const proposed = history.find((h) => h.state === 'proposed')!;
    expect(proposed.ops[0].type).toBe(space.captureTypeId);
    const accepted = await json(
      await call('POST', `/v1/spaces/${legacySpace}/changes/${proposed.id}/accept`, {}),
    );
    expect(accepted.state, JSON.stringify(accepted)).toBe('applied');
  });

  it('lets the owner choose where quick notes land, or none (C4)', async () => {
    const space = (await spaces()).find((s) => s.id === legacySpace)!;
    expect(
      (await call('PUT', `/v1/spaces/${legacySpace}/capture`, { type: legacyType })).status,
    ).toBe(204);
    expect((await spaces()).find((s) => s.id === legacySpace)!.captureTypeId).toBe(legacyType);
    // Achat has no text: a quick note there must give a title.
    const note = await json(
      await change(legacySpace, { ops: [{ op: 'entry.create', values: { title: 'Lait' } }] }),
    );
    expect(note.state).toBe('applied');
    expect((await call('PUT', `/v1/spaces/${legacySpace}/capture`, { type: null })).status).toBe(
      204,
    );
    const refused = await json(
      await change(legacySpace, { ops: [{ op: 'entry.create', values: { text: 'x' } }] }),
    );
    expect(refused.error.code).toBe('capture_not_set');
    // A collection of another space is refused; the space goes back to « Notes ».
    const other = (await spaces('ben'))[0]!;
    expect(
      (await call('PUT', `/v1/spaces/${legacySpace}/capture`, { type: other.captureTypeId }))
        .status,
    ).toBe(404);
    expect(
      (await call('PUT', `/v1/spaces/${legacySpace}/capture`, { type: space.captureTypeId }))
        .status,
    ).toBe(204);
  });

  it('keeps a collection on its own, with its own views, and moves it into an app (C6)', async () => {
    const space = (await spaces())[0]!;
    const lectures = await json(
      await change(space.id, {
        ops: [
          {
            op: 'type.create',
            type: {
              name: 'Livres',
              fields: [
                { key: 'title', label: 'Titre', kind: 'text' },
                { key: 'read_on', label: 'Lu le', kind: 'date' },
              ],
            },
          },
        ],
      }),
    );
    const type = lectures.effects[0].id as string;
    const view = await json(
      await change(space.id, {
        ops: [{ op: 'view.create', view: { typeId: type, name: 'Calendrier', kind: 'calendar' } }],
      }),
    );
    expect(view.state).toBe('applied');
    const both = await json(
      await change(space.id, {
        ops: [
          {
            op: 'view.create',
            view: { appId: type, typeId: type, name: 'X', kind: 'table' },
          },
        ],
      }),
    );
    expect(both.error.code).toBe('invalid_view');
    const gallery = await json(
      await change(space.id, {
        ops: [{ op: 'view.create', view: { typeId: type, name: 'G', kind: 'gallery' } }],
      }),
    );
    expect(gallery.error.code).toBe('view_kind_unavailable');
    const structure = await json(await call('GET', `/v1/spaces/${space.id}/structure`));
    expect(structure.views).toContainEqual(
      expect.objectContaining({ typeId: type, appId: null, kind: 'calendar' }),
    );
    // Into an app, then out again: a type change like any other.
    const appMade = await json(
      await change(space.id, { ops: [{ op: 'app.create', app: { name: 'Culture' } }] }),
    );
    const fields = (structure.types as Json[]).find((t) => t.id === type)!.fields;
    for (const appId of [appMade.effects[0].id, null]) {
      const moved = await json(
        await change(space.id, {
          ops: [{ op: 'type.update', type, values: { name: 'Livres', appId, fields } }],
        }),
      );
      expect(moved.state).toBe('applied');
    }
  });
});
