import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountsRoutes } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS, structureRoutes } from '@trame/structure';
import { ROUTINES_MIGRATIONS, routinesRoutes, runDue } from '@trame/routines';
import { createByRoutineIn, ENTRIES_MIGRATIONS, entriesRoutes, lockChanges } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('templates, people, routines that write (spec 037)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const deps = {
    mailer: { send: async () => {} },
    publicUrl: PUBLIC,
    entries: { lock: lockChanges, create: createByRoutineIn },
  };
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  let space = '';
  let type = '';
  let type2 = '';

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
    app.route('/', structureRoutes({ db }));
    app.route('/', entriesRoutes({ db }));
    app.route('/', routinesRoutes({ db, deps }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    for (const [name, locale] of [
      ['ada', 'fr'],
      ['pia', 'en'],
      ['leo', 'fr'],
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
    space = await withSystem(db, async (c) => {
      const id = (
        await c.query(
          "insert into spaces (name, kind, created_by) values ('Maison', 'shared', $1) returning id",
          [ids.ada],
        )
      ).rows[0].id;
      await c.query(
        "insert into members (space_id, account_id, role) values ($1, $2, 'owner'), ($1, $3, 'propose'), ($1, $4, 'read')",
        [id, ids.ada, ids.pia, ids.leo],
      );
      return id as string;
    });
    const made = await ops([
      {
        op: 'type.create',
        type: {
          name: 'Things',
          fields: [
            { key: 'title', label: 'Title', kind: 'text' },
            { key: 'due', label: 'Due', kind: 'date' },
            { key: 'n', label: 'N', kind: 'number', default: 1 },
            { key: 'state', label: 'State', kind: 'choice', options: ['a', 'b'], default: 'a' },
            { key: 'who', label: 'Who', kind: 'person' },
            { key: 'team', label: 'Team', kind: 'person', multiple: true },
          ],
          templates: [
            {
              key: 'monthly',
              name: 'Monthly',
              values: { title: 'Report {mois}', due: 'today+5', state: 'b', who: 'me' },
            },
          ],
        },
      },
    ]);
    if (!made.effects) throw new Error(JSON.stringify(made));
    type = made.effects[0].id;
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  async function call(method: string, path: string, body?: unknown, as = 'ada') {
    return app.request(path, {
      method,
      headers: {
        'content-type': 'application/json',
        origin: PUBLIC,
        ...(cookies[as] ? { cookie: cookies[as] } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }
  const json = async (r: Response) => (await r.json()) as Json;
  const ops = async (list: unknown[], as = 'ada') =>
    json(await call('POST', `/v1/spaces/${space}/changes`, { ops: list }, as));
  const undo = async (id: string) =>
    json(await call('POST', `/v1/spaces/${space}/changes/${id}/undo`));
  const structure = async () => json(await call('GET', `/v1/spaces/${space}/structure`));
  const typeNow = async (id = type) =>
    ((await structure()).types as Json[]).find((t) => t.id === id)!;
  const entries = async (of = type) =>
    (await json(await call('GET', `/v1/spaces/${space}/entries?type=${of}`))).entries as Json[];
  const read = async (id: string) =>
    (await json(await call('GET', `/v1/spaces/${space}/entries/${id}`))).entry as Json;
  const start = (extra: Json = {}, as = 'ada') =>
    ops(
      [
        {
          op: 'entry.create',
          type,
          template: 'monthly',
          today: '2026-12-30',
          values: {},
          ...extra,
        },
      ],
      as,
    );

  it('keeps templates with the structure, refuses an impossible value, undoes (C1)', async () => {
    const before = (await typeNow()).templates;
    const bad = async (values: Json) =>
      (
        await ops([
          { op: 'type.update', type, values: { templates: [{ key: 'x', name: 'X', values }] } },
        ])
      ).error as Json;
    expect(await bad({ state: 'zzz' })).toMatchObject({
      code: 'template_value',
      details: { key: 'state', label: 'State', template: 'X' },
    });
    expect((await bad({ gone: 'x' })).details.key).toBe('gone');
    expect((await bad({ due: 'soon' })).details.key).toBe('due');
    expect((await bad({ due: 'today+x' })).details.key).toBe('due');
    const second = { key: 'plain', name: 'Plain', values: { due: 'today', team: ['me'] } };
    const done = await ops([
      { op: 'type.update', type, values: { templates: [...before, second] } },
    ]);
    expect((await typeNow()).templates).toEqual([...before, second]);
    expect((await undo(done.id)).state).toBe('undone');
    expect((await typeNow()).templates).toEqual(before);
  });

  it('starts from a template: given, then template, then field default (C2, C3)', async () => {
    const made = await start({ values: { title: 'Mine' } });
    const entry = await read(made.effects[0].id);
    expect(entry.values).toEqual({
      title: 'Mine',
      due: '2027-01-04',
      n: 1,
      state: 'b',
      who: ids.ada,
    });
    // Only what the person gave has a source.
    expect(Object.keys(entry.provenance)).toEqual(['title']);
    expect((await read((await start()).effects[0].id)).values.title).toBe('Report décembre 2026');
    expect((await start({ template: 'none' })).error.code).toBe('template_not_found');
    // A null leaves the field empty.
    expect((await read((await start({ values: { due: null } })).effects[0].id)).values.due).toBe(
      undefined,
    );
  });

  it('follows the structure: a field or an option gone leaves the template (C4)', async () => {
    const now = await typeNow();
    const done = await ops([
      {
        op: 'type.update',
        type,
        values: {
          fields: now.fields
            .filter((f: Json) => f.key !== 'due')
            .map((f: Json) => (f.key === 'state' ? { ...f, options: ['a', 'c'] } : f)),
        },
      },
    ]);
    expect(done.state).toBe('applied');
    expect((await typeNow()).templates[0].values).toEqual({ title: 'Report {mois}', who: 'me' });
    expect((await undo(done.id)).state).toBe('undone');
    expect(await typeNow()).toEqual(now);
  });

  it('keeps people: members only, « me » and e-mails understood (C6)', async () => {
    const made = await ops([
      {
        op: 'entry.create',
        type,
        values: { title: 'P', who: 'PIA@example.com', team: ['me', ids.leo] },
      },
    ]);
    const id = made.effects[0].id;
    expect((await read(id)).values).toMatchObject({ who: ids.pia, team: [ids.ada, ids.leo] });
    for (const who of ['nobody@example.com', '11111111-1111-4111-8111-111111111111', 'x'])
      expect((await ops([{ op: 'entry.update', entry: id, values: { who } }])).error.code).toMatch(
        /^value_/,
      );
    // A member who leaves stays readable, and the entry can still be changed.
    await withSystem(db, (c) =>
      c.query('delete from members where space_id = $1 and account_id = $2', [space, ids.leo]),
    );
    expect((await structure()).people.map((p: Json) => p.id)).not.toContain(ids.leo);
    const renamed = await ops([{ op: 'entry.update', entry: id, values: { title: 'Q' } }]);
    expect(renamed.state).toBe('applied');
    expect((await read(id)).values.team).toEqual([ids.ada, ids.leo]);
    expect(
      (await ops([{ op: 'entry.update', entry: id, values: { who: ids.leo } }])).error.code,
    ).toBe('value_person_invalid');
  });

  it('copies a collection: fields, templates, links to itself; no entry; undoable (C5)', async () => {
    const now = await typeNow();
    await ops([
      {
        op: 'type.update',
        type,
        values: {
          fields: [
            ...now.fields,
            { key: 'up', label: 'Up', kind: 'link', target: type },
            { key: 'subs', label: 'Subs', kind: 'rollup', from: { type, link: 'up' }, op: 'count' },
          ],
        },
      },
    ]);
    const done = await ops([{ op: 'type.copy', type, name: 'Things 2' }]);
    expect(done.state).toBe('applied');
    type2 = done.effects[0].id;
    const copy = await typeNow(type2);
    expect(copy.templates).toEqual((await typeNow()).templates);
    expect(copy.fields.find((f: Json) => f.key === 'up').target).toBe(type2);
    expect(copy.fields.find((f: Json) => f.key === 'subs').from.type).toBe(type2);
    expect(await entries(type2)).toEqual([]);
    expect((await ops([{ op: 'type.copy', type, name: 'things' }])).error.code).toBe('type_taken');
    expect((await undo(done.id)).state).toBe('undone');
    expect(await typeNow(type2)).toBeUndefined();
  });

  describe('a routine that writes (C8, C9)', () => {
    const routine = (extra: Json = {}) => ({
      when: { kind: 'monthly', day: 31, hour: 8 },
      what: { kind: 'create', type, template: 'monthly' },
      timeZone: 'Pacific/Auckland',
      ...extra,
    });
    let id = '';
    const last = async () =>
      ((await json(await call('GET', `/v1/spaces/${space}/routines`))).routines as Json[]).find(
        (r) => r.id === id,
      )!;
    const dueAt = (at: string) =>
      withSystem(db, (c) =>
        c.query('update routines set next_run_at = $2 where id = $1', [id, at]),
      );

    it('is refused without its template, with a deadline, or silent without a channel', async () => {
      const refused = async (r: Json) =>
        (await ops([{ op: 'routine.create', routine: r }])).error.code;
      expect(await refused(routine({ what: { kind: 'create', type, template: 'no' } }))).toBe(
        'template_not_found',
      );
      expect(
        await refused(
          routine({ when: { kind: 'deadline', type, field: 'due', days: [1], hour: 8 } }),
        ),
      ).toBe('invalid_routine');
      expect(await refused(routine({ what: { kind: 'remind', text: 'x' } }))).toBe(
        'invalid_routine',
      );
      const made = await ops([{ op: 'routine.create', routine: routine() }]);
      expect(made.error).toBeUndefined();
      id = made.effects[0].id;
      expect((await last()).where).toBe('space');
    });

    it('writes once, on the day of the person, signed « routine », and it is undone', async () => {
      const before = (await entries()).length;
      // 31 January 08:00 in Auckland is still the 30th in UTC.
      const at = new Date('2027-01-30T19:00:00Z');
      await dueAt(at.toISOString());
      const ran = await Promise.all([runDue(db, deps, at), runDue(db, deps, at)]);
      expect(ran[0]! + ran[1]!).toBe(1);
      expect(await runDue(db, deps, at)).toBe(0);
      const now = await entries();
      expect(now.length).toBe(before + 1);
      const written = now.find((e) => e.values.title === 'Report janvier 2027')!;
      expect(written.values).toMatchObject({ due: '2027-02-05', who: ids.ada });
      const r = await last();
      expect(r.lastState).toBe('sent');
      expect(new Date(r.nextRunAt).toISOString()).toBe('2027-02-27T19:00:00.000Z');
      const history = (await json(await call('GET', `/v1/spaces/${space}/changes`)))
        .changes as Json[];
      const change = history.find((c) => c.via === 'routine')!;
      expect(change.effects[0].id).toBe(written.id);
      expect((await undo(change.id)).state).toBe('undone');
      expect((await entries()).length).toBe(before);
    });

    it('fails in sight and writes nothing when the template is gone', async () => {
      const before = (await entries()).length;
      const kept = (await typeNow()).templates;
      await ops([{ op: 'type.update', type, values: { templates: [] } }]);
      const run = () => call('POST', `/v1/spaces/${space}/routines/${id}/run`);
      expect(await json(await run())).toEqual({ state: 'failed', detail: 'template_not_found' });
      expect((await entries()).length).toBe(before);
      expect((await last()).lastDetail).toBe('template_not_found');
      await ops([{ op: 'type.update', type, values: { templates: kept } }]);
      expect((await json(await run())).state).toBe('sent');
      expect((await entries()).length).toBe(before + 1);
    });
  });
});
