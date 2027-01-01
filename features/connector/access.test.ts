import { createHash } from 'node:crypto';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SKILLS_MIGRATIONS } from '@trame/skills';
import { Hono } from 'hono';
import { UNDERSTANDING_MIGRATIONS } from '@trame/understanding';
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
import { ROUTINES_MIGRATIONS, routinesRoutes } from '@trame/routines';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, entriesRoutes, submitChange, undoChange } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { ACCESS_MIGRATIONS, accessRoutes, holderOfKey, listKeys } from '@trame/access';
import { localFiles } from '@trame/adapter-local-files';
import { CONNECTOR_MIGRATIONS, connectorRoutes } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('keys: limited access through the MCP door (specs 016, 039)', () => {
  let test: TestDatabase;
  let db: Database;
  let dir: string;
  let app: Hono;
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const spaces: Record<string, string> = {};
  const apps: Record<string, string> = {};
  const types: Record<string, string> = {};

  const req = (method: string, path: string, who?: string, body?: unknown, headers = {}) =>
    app.request(path, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(who ? { cookie: cookies[who]!, origin: PUBLIC } : {}),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const ok = async (r: Response) => {
    const body = (await r.json()) as Json;
    if (r.status >= 300) throw new Error(`${r.status} ${JSON.stringify(body)}`);
    return body;
  };
  let rpcId = 0;
  async function call(key: string, name: string, args: Json = {}) {
    const r = (await (
      await req(
        'POST',
        '/mcp',
        undefined,
        {
          jsonrpc: '2.0',
          id: ++rpcId,
          method: 'tools/call',
          params: { name, arguments: args },
        },
        { authorization: `Bearer ${key}` },
      )
    ).json()) as Json;
    return { text: r.result.content[0].text as string, error: r.result.isError === true };
  }
  const changes = async (who: string, space: string) =>
    (await ok(await req('GET', `/v1/spaces/${space}/changes?limit=50`, who))).changes as Json[];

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
      CONNECTOR_MIGRATIONS,
    ]);
    dir = await mkdtemp(join(tmpdir(), 'trame-access-'));
    const originals = { kind: 'local' as const, local: localFiles(dir) };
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
    app.route('/', entriesRoutes({ db }));
    app.route(
      '/',
      accessRoutes({
        db,
        submit: async (account, space, input) =>
          submitChange(db, account, space, input, { internal: true }),
      }),
    );
    app.route(
      '/',
      routinesRoutes({ db, deps: { mailer: { send: async () => {} }, publicUrl: PUBLIC } }),
    );
    app.route(
      '/',
      connectorRoutes({ deps: { db, originals, publicUrl: PUBLIC }, publicUrl: PUBLIC }),
    );
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    for (const name of ['ada', 'bob', 'cleo']) {
      const r = await req(
        'POST',
        '/auth/sign-up',
        undefined,
        {
          email: `${name}@example.com`,
          password: PASSWORD,
          confirm: PASSWORD,
          terms: true,
          locale: 'fr',
        },
        { origin: PUBLIC },
      );
      cookies[name] =
        `trame_session=${/trame_session=([^;]+)/.exec(r.headers.get('set-cookie')!)![1]}`;
      ids[name] = ((await r.json()) as Json).id;
    }
    await withSystem(db, async (c) => {
      const make = async (name: string) =>
        (
          await c.query(
            'insert into spaces (name, kind, created_by) values ($1, $2, $3) returning id',
            [name, 'shared', ids.ada!],
          )
        ).rows[0].id as string;
      spaces.atelier = await make('Atelier');
      spaces.maison = await make('Maison');
      await c.query(
        `insert into members (space_id, account_id, role) values
         ($1, $3, 'owner'), ($2, $3, 'owner'), ($1, $4, 'propose'), ($1, $5, 'read')`,
        [spaces.atelier, spaces.maison, ids.ada, ids.bob, ids.cleo],
      );
    });
    // Two apps in Atelier (Candidatures, Comptes), one in Maison.
    const shape = async (space: string, name: string, type: string) => {
      const change = await ok(
        await req('POST', `/v1/spaces/${space}/changes`, 'ada', {
          ops: [
            { op: 'app.create', app: { name } },
            {
              op: 'type.create',
              appOp: 0,
              type: {
                name: type,
                fields: [
                  { key: 'title', label: 'Titre', kind: 'text' },
                  { key: 'note', label: 'Note', kind: 'text' },
                ],
              },
            },
          ],
        }),
      );
      apps[name] = change.effects[0].id;
      types[name] = change.effects[1].id;
    };
    await shape(spaces.atelier!, 'Candidatures', 'Offre');
    await shape(spaces.atelier!, 'Comptes', 'Dépense');
    await shape(spaces.maison!, 'Courses', 'Article');
    await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/changes`, 'ada', {
        ops: [
          { op: 'entry.create', type: types.Comptes, values: { title: 'Loyer secret' } },
          { op: 'entry.create', type: types.Candidatures, values: { title: 'Offre Lyon' } },
          { op: 'entry.create', type: null, values: { text: 'note privée' } },
        ],
      }),
    );
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  let key = '';
  let id = '';

  it('gives a key once, only to who may edit, as an undoable Change (C1, C6)', async () => {
    const body = {
      name: 'Service Atelier',
      rights: { [apps.Candidatures!]: 'edit' },
      dailyLimit: 50,
    };
    expect((await req('POST', `/v1/spaces/${spaces.atelier}/keys`, 'bob', body)).status).toBe(403);
    expect(
      (
        await req('POST', `/v1/spaces/${spaces.atelier}/keys`, 'ada', {
          ...body,
          dailyLimit: 0,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await req('POST', `/v1/spaces/${spaces.atelier}/keys`, 'ada', {
          ...body,
          rights: { [apps.Courses!]: 'edit' },
        })
      ).status,
    ).toBe(404);
    // A collection on its own is given a right like an app (spec 021, C7).
    const capture = await withSystem(db, (c) =>
      c.query<{ id: string }>('select capture_type_id as id from spaces where id = $1', [
        spaces.atelier,
      ]),
    );
    const lone = await req('POST', `/v1/spaces/${spaces.atelier}/keys`, 'ada', {
      ...body,
      name: 'Tri',
      rights: { [capture.rows[0]!.id]: 'read' },
    });
    const loneKey = await ok(lone);
    await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/keys/${loneKey.id}/revoke`, 'ada', {}),
    );
    // The pipe refuses access operations sent from anywhere else.
    expect(
      (
        await req('POST', `/v1/spaces/${spaces.atelier}/changes`, 'ada', {
          ops: [{ op: 'access.revoke', access: '00000000-0000-4000-8000-000000000000' }],
        })
      ).status,
    ).toBe(400);
    const made = await ok(await req('POST', `/v1/spaces/${spaces.atelier}/keys`, 'ada', body));
    key = made.key;
    id = made.id;
    expect(key).toMatch(/^trm_[\w-]{32}$/);
    const listed = (await ok(await req('GET', `/v1/spaces/${spaces.atelier}/keys`, 'cleo')))
      .keys as Json[];
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      name: 'Service Atelier',
      keyTail: key.slice(-4),
      dailyLimit: 50,
      paused: false,
      usedToday: 0,
      // A program does not hear the person: to verify unless they say otherwise.
      verify: true,
    });
    expect(JSON.stringify(listed)).not.toContain(key);
    await withSystem(db, async (c) => {
      const stored = await c.query('select key_hash from access_keys');
      expect(JSON.stringify(stored.rows)).not.toContain(key);
      const change = await c.query(
        "select ops from changes where ops::text like '%access.create%'",
      );
      expect(JSON.stringify(change.rows)).not.toContain(key);
    });
    // Undo removes it; undoing the undo is not offered, so give it again.
    const created = (await changes('ada', spaces.atelier!)).find((c) =>
      c.ops.some((o: Json) => o.op === 'access.create'),
    )!;
    await ok(await req('POST', `/v1/spaces/${spaces.atelier}/changes/${created.id}/undo`, 'ada'));
    expect(
      (
        await req(
          'POST',
          '/mcp',
          undefined,
          { jsonrpc: '2.0', id: 1, method: 'ping' },
          {
            authorization: `Bearer ${key}`,
          },
        )
      ).status,
    ).toBe(401);
    const again = await ok(await req('POST', `/v1/spaces/${spaces.atelier}/keys`, 'ada', body));
    key = again.key;
    // Its name signs what it writes: never twice in a space, whatever the case.
    const twin = { ...body, name: body.name.toUpperCase() };
    expect((await req('POST', `/v1/spaces/${spaces.atelier}/keys`, 'ada', twin)).status).toBe(409);
    id = again.id;
  });

  it('sees one space, only its apps and collections (C2; spec 021 C7)', async () => {
    const map = await call(key, 'find');
    expect(map.text).toContain('## Atelier');
    expect(map.text).not.toContain('## Maison');
    expect(map.text).toContain('App Candidatures');
    expect(map.text).toContain('you may: edit');
    expect(map.text).not.toContain('Comptes');
    expect(map.text).not.toContain('Quick notes land');
    expect((await call(key, 'find', { query: 'Loyer' })).text).toContain('Nothing found');
    expect((await call(key, 'find', { query: 'Offre' })).text).toContain('Offre Lyon');
    expect((await call(key, 'find', { query: 'note' })).text).not.toContain('note privée');
    expect((await call(key, 'count', { type: 'Dépense' })).error).toBe(true);
    expect((await call(key, 'find', { space: 'Maison' })).text).toContain('space_not_found');
    const secret = (await changes('ada', spaces.atelier!))
      .flatMap((c) => c.effects)
      .find((e: Json) => e.kind === 'entry.created')!;
    expect((await call(key, 'show', { entry: secret.id })).text).toMatch(/not found/);
  });

  it('writes only where allowed; what it writes is to check (spec 039, C4)', async () => {
    const written = await call(key, 'remember', {
      said: 'nouvelle offre trouvée',
      ops: [
        {
          op: 'entry.create',
          type: types.Candidatures,
          values: { title: 'Offre Nantes', note: 'CDI' },
          provenance: { title: { how: 'said' }, note: { how: 'deduced' } },
        },
      ],
    });
    expect(written.text).toMatch(/^Applied/);
    const offer = /entry\.created ([0-9a-f-]{36})/.exec(written.text)![1]!;
    const entry = async () =>
      (await ok(await req('GET', `/v1/spaces/${spaces.atelier}/entries/${offer}`, 'ada'))).entry;
    // Whatever it says, the person did not say it: the access is the source.
    expect((await entry()).provenance).toEqual({
      title: { how: 'read', from: 'Service Atelier' },
      note: { how: 'deduced' },
    });
    expect((await changes('ada', spaces.atelier!))[0]).toMatchObject({
      state: 'applied',
      via: 'api',
      access: 'Service Atelier',
      said: 'nouvelle offre trouvée',
    });
    expect(
      (
        await call(key, 'remember', {
          ops: [{ op: 'entry.create', type: types.Comptes, values: { title: 'x' } }],
        })
      ).text,
    ).toContain('may not write there');
    expect((await call(key, 'remember', { note: 'une note' })).text).toContain('may not write');
    for (const gesture of ['shape', 'schedule', 'decide'])
      expect((await call(key, gesture, {})).text).toContain('has a key');
    // Only a person confirms, on the screen; the entry leaves what is to check.
    const confirm = { op: 'entry.confirm', entry: offer, keys: ['title', 'note'] };
    expect((await call(key, 'remember', { ops: [confirm] })).text).toContain('may not confirm');
    await ok(await req('POST', `/v1/spaces/${spaces.atelier}/changes`, 'ada', { ops: [confirm] }));
    expect((await entry()).provenance.title).toMatchObject({ how: 'confirmed' });

    // Verify off: what it says of each value is kept.
    await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/keys/${id}`, 'ada', { verify: false }),
    );
    const plain = await call(key, 'remember', {
      ops: [{ op: 'entry.update', entry: offer, values: { note: 'CDD' } }],
    });
    expect(plain.text).toMatch(/^Applied/);
    expect((await entry()).provenance.note).toEqual({ how: 'said' });
    // The history of one access, for its sheet.
    const own = (
      await ok(await req('GET', `/v1/spaces/${spaces.atelier}/changes?by=Service%20Atelier`, 'ada'))
    ).changes as Json[];
    expect(own.length).toBeGreaterThanOrEqual(2);
    expect(own.every((c) => c.access === 'Service Atelier')).toBe(true);
  });

  it('reads a saved view as the screen does, within its rights (spec 039, C9)', async () => {
    const view = async (name: string, app: string, type: string) =>
      (
        await ok(
          await req('POST', `/v1/spaces/${spaces.atelier}/changes`, 'ada', {
            ops: [
              {
                op: 'view.create',
                view: {
                  appId: apps[app],
                  name,
                  kind: 'table',
                  filter: { types: [types[type]], unsure: true },
                },
              },
            ],
          }),
        )
      ).effects[0].id as string;
    const waiting = await view('À traiter', 'Candidatures', 'Candidatures');
    const secret = await view('Privé', 'Comptes', 'Comptes');
    await ok(await req('POST', `/v1/spaces/${spaces.atelier}/keys/${id}`, 'ada', { verify: true }));
    await call(key, 'remember', {
      ops: [{ op: 'entry.create', type: types.Candidatures, values: { title: 'Offre Metz' } }],
    });
    const map = await call(key, 'find');
    expect(map.text).toContain('À traiter');
    expect(map.text).not.toContain('Privé');
    const read = await call(key, 'find', { view: waiting });
    expect(read.text).toContain('Offre Metz');
    expect(read.text).not.toContain('Offre Nantes');
    expect((await call(key, 'find', { view: secret })).error).toBe(true);
  });

  it('never goes beyond the role of who gave the key', async () => {
    // Ada becomes a proposer: what the key writes now waits too.
    await withSystem(db, (c) =>
      c.query("update members set role = 'propose' where space_id = $1 and account_id = $2", [
        spaces.atelier,
        ids.ada,
      ]),
    );
    const capped = await call(key, 'remember', {
      ops: [{ op: 'entry.create', type: types.Candidatures, values: { title: 'Offre Caen' } }],
    });
    expect(capped.text).toMatch(/^Proposed/);
    await withSystem(db, (c) =>
      c.query("update members set role = 'owner' where space_id = $1 and account_id = $2", [
        spaces.atelier,
        ids.ada,
      ]),
    );
  });

  it('stops at its daily limit and says so; the console shows the use (C4)', async () => {
    const listed = (await ok(await req('GET', `/v1/spaces/${spaces.atelier}/keys`, 'ada')))
      .keys as Json[];
    const used = listed[0]!.usedToday as number;
    expect(used).toBeGreaterThan(0);
    await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/keys/${id}`, 'ada', {
        dailyLimit: used + 1,
      }),
    );
    expect((await call(key, 'find')).error).toBe(false);
    const over = await call(key, 'find');
    expect(over.error).toBe(true);
    expect(over.text).toContain(`reached its limit of ${used + 1} calls today`);
    await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/keys/${id}`, 'ada', { dailyLimit: 100 }),
    );
  });

  it('pauses in one gesture, takes a new key, is removed; all in the history (C5, C6)', async () => {
    await ok(await req('POST', `/v1/spaces/${spaces.atelier}/keys/${id}`, 'ada', { paused: true }));
    const paused = await call(key, 'find');
    expect(paused).toMatchObject({ error: true, text: 'Service Atelier is paused in Trame.' });
    const pause = (await changes('ada', spaces.atelier!))[0]!;
    await ok(await req('POST', `/v1/spaces/${spaces.atelier}/changes/${pause.id}/undo`, 'ada'));
    expect((await call(key, 'find')).error).toBe(false);

    const rotated = await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/keys/${id}/key`, 'ada'),
    );
    expect(rotated.key).not.toBe(key);
    expect(
      (
        await req(
          'POST',
          '/mcp',
          undefined,
          { jsonrpc: '2.0', id: 1, method: 'ping' },
          {
            authorization: `Bearer ${key}`,
          },
        )
      ).status,
    ).toBe(401);
    key = rotated.key;
    expect((await call(key, 'find')).error).toBe(false);

    const kinds = (await changes('ada', spaces.atelier!)).flatMap((c) =>
      c.effects.map((e: Json) => e.kind),
    );
    expect(kinds.filter((k: string) => k.startsWith('access.')).length).toBeGreaterThanOrEqual(4);
  });

  it('is removed: the key opens nothing', async () => {
    await ok(await req('POST', `/v1/spaces/${spaces.atelier}/keys/${id}/revoke`, 'ada'));
    const ping = await req(
      'POST',
      '/mcp',
      undefined,
      { jsonrpc: '2.0', id: 1, method: 'ping' },
      { authorization: `Bearer ${key}` },
    );
    expect(ping.status).toBe(401);
  });
});

describe.skipIf(!adminUrl)('what existed before accesses (spec 039, C7, C8)', () => {
  const NEW = [
    '0005_no_wake.sql',
    '0006_ask.sql',
    '0007_tidy.sql',
    '0008_copy.sql',
    '0009_morning.sql',
    '0010_several_ways.sql',
    '0011_ideas.sql',
    '0012_services.sql',
    '0013_rules.sql',
    '0003_access.sql',
    '0004_access.sql',
  ];
  let test: TestDatabase;
  let db: Database;
  let dir: string;

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.ownerUrl);
    dir = await mkdtemp(join(tmpdir(), 'trame-before-'));
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it('carries keys, rights, history and routines over', async () => {
    const all = [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      FILES_MIGRATIONS,
      CONNECTOR_MIGRATIONS,
      UNDERSTANDING_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
      ACCESS_MIGRATIONS,
    ];
    // The database as it was before 039.
    const before = await Promise.all(
      all.map(async ({ scope, dir: from }) => {
        const to = join(dir, scope);
        await cp(from, to, { recursive: true, filter: (f) => !NEW.some((n) => f.endsWith(n)) });
        return { scope, dir: to };
      }),
    );
    await runMigrations(db, before);
    const app = '11111111-1111-4111-8111-111111111111';
    const { person, space } = await withSystem(db, async (c) => {
      const one = async (sql: string, args: unknown[] = []) =>
        (await c.query<{ id: string }>(sql, args)).rows[0]!.id;
      const person = await one(
        `insert into accounts (email, password_hash, terms_version, terms_accepted_at)
         values ('avant@example.com', 'x', '1', now()) returning id`,
      );
      const space = await one(
        "insert into spaces (name, kind, created_by) values ('Avant', 'shared', $1) returning id",
        [person],
      );
      await c.query("insert into members (space_id, account_id, role) values ($1, $2, 'owner')", [
        space,
        person,
      ]);
      const agent = await one(
        `insert into agents (space_id, account_id, name, key_hash, key_tail, rights, wake_url)
         values ($1, $2, 'Ancien', $3, 'abcd', $4, 'https://x.example/wake') returning id`,
        [
          space,
          person,
          createHash('sha256').update('trm_ancienne').digest('hex'),
          JSON.stringify({ [app]: 'propose' }),
        ],
      );
      await c.query('insert into agent_usage (agent_id, day, calls) values ($1, current_date, 7)', [
        agent,
      ]);
      const state = {
        name: 'Ancien',
        rights: { [app]: 'propose' },
        dailyLimit: 100,
        wakeUrl: 'https://x.example/wake',
        paused: false,
        revoked: false,
      };
      await c.query(
        `insert into changes (space_id, state, account_id, actor, agent, via, ops, effects) values
         ($1, 'applied', $2, 'avant', null, 'console', $3, $4), ($1, 'applied', $2, 'avant', 'Ancien', 'api', '[]', '[]')`,
        [
          space,
          person,
          JSON.stringify([{ op: 'agent.create', agent: state, keyTail: 'abcd' }]),
          JSON.stringify([{ kind: 'agent.created', id: agent, after: state }]),
        ],
      );
      const when = JSON.stringify({ kind: 'daily', hour: 7, minute: 0 });
      await c.query(
        `insert into routines (space_id, account_id, schedule, action, channel, time_zone, next_run_at)
         values ($1, $2, $3, $4, 'chat', 'Europe/Paris', now())`,
        [space, person, when, JSON.stringify({ kind: 'agent', agent, text: 'Cherche les offres' })],
      );
      return { person, space };
    });

    await runMigrations(db, all);
    const held = await holderOfKey(db, 'trm_ancienne');
    expect(held?.key).toMatchObject({ rights: { [app]: 'edit' }, verify: true, dailyLimit: 100 });
    const account = { id: person, email: 'avant@example.com' } as never;
    expect((await listKeys(db, account, space))[0]).toMatchObject({ usedToday: 7 });
    const { routine, given, wakes } = await withSystem(db, async (c) => ({
      routine: (await c.query('select action, channel, paused, next_run_at from routines')).rows[0],
      given: (await c.query("select id, ops from changes where via = 'console'")).rows[0],
      wakes: (await c.query("select to_regclass('agent_wakes') as t")).rows[0].t,
    }));
    expect(routine).toEqual({
      action: { kind: 'remind', text: 'Cherche les offres' },
      channel: 'email',
      paused: true,
      next_run_at: null,
    });
    expect(wakes).toBeNull();
    expect(given.ops[0]).toMatchObject({ op: 'access.create', access: { name: 'Ancien' } });
    // The former gesture still undoes: the key stops.
    expect((await undoChange(db, account, space, given.id)).state).toBe('undone');
    expect(await holderOfKey(db, 'trm_ancienne')).toBeNull();
  });
});
