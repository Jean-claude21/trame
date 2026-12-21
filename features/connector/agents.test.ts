import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
import { ACCOUNTS_MIGRATIONS, accountsRoutes, accountById } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { ROUTINES_MIGRATIONS, routinesRoutes, runDue } from '@trame/routines';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, entriesRoutes, submitChange } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { AGENTS_MIGRATIONS, agentsRoutes } from '@trame/agents';
import { localFiles } from '@trame/adapter-local-files';
import { CONNECTOR_MIGRATIONS, connectorRoutes } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('agents: limited keys through the MCP door (spec 016)', () => {
  let test: TestDatabase;
  let db: Database;
  let dir: string;
  let app: Hono;
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const spaces: Record<string, string> = {};
  const apps: Record<string, string> = {};
  const types: Record<string, string> = {};
  const woken: { url: string; body: { wake: string; read: string } }[] = [];
  let wakeAnswer = true;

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
      FILES_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
      AGENTS_MIGRATIONS,
      CONNECTOR_MIGRATIONS,
    ]);
    dir = await mkdtemp(join(tmpdir(), 'trame-agents-'));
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
      agentsRoutes({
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
  let agent = '';

  it('gives a key once, only to who may edit, as an undoable Change (C1, C6)', async () => {
    const body = {
      name: 'Service Atelier',
      rights: { [apps.Candidatures!]: 'propose' },
      dailyLimit: 50,
      wakeUrl: 'https://atelier.example/wake',
    };
    expect((await req('POST', `/v1/spaces/${spaces.atelier}/agents`, 'bob', body)).status).toBe(
      403,
    );
    expect(
      (
        await req('POST', `/v1/spaces/${spaces.atelier}/agents`, 'ada', {
          ...body,
          wakeUrl: 'http://x',
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await req('POST', `/v1/spaces/${spaces.atelier}/agents`, 'ada', {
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
    const lone = await req('POST', `/v1/spaces/${spaces.atelier}/agents`, 'ada', {
      ...body,
      name: 'Tri',
      rights: { [capture.rows[0]!.id]: 'read' },
    });
    const loneAgent = await ok(lone);
    await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/agents/${loneAgent.id}/revoke`, 'ada', {}),
    );
    // The pipe refuses agent operations sent from anywhere else.
    expect(
      (
        await req('POST', `/v1/spaces/${spaces.atelier}/changes`, 'ada', {
          ops: [{ op: 'agent.revoke', agent: '00000000-0000-4000-8000-000000000000' }],
        })
      ).status,
    ).toBe(400);
    const made = await ok(await req('POST', `/v1/spaces/${spaces.atelier}/agents`, 'ada', body));
    key = made.key;
    agent = made.id;
    expect(key).toMatch(/^trm_[\w-]{32}$/);
    const listed = (await ok(await req('GET', `/v1/spaces/${spaces.atelier}/agents`, 'cleo')))
      .agents as Json[];
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      name: 'Service Atelier',
      keyTail: key.slice(-4),
      dailyLimit: 50,
      paused: false,
      usedToday: 0,
    });
    expect(JSON.stringify(listed)).not.toContain(key);
    await withSystem(db, async (c) => {
      const stored = await c.query('select key_hash from agents');
      expect(JSON.stringify(stored.rows)).not.toContain(key);
      const change = await c.query("select ops from changes where ops::text like '%agent.create%'");
      expect(JSON.stringify(change.rows)).not.toContain(key);
    });
    // Undo removes it; undoing the undo is not offered, so give it again.
    const created = (await changes('ada', spaces.atelier!)).find((c) =>
      c.ops.some((o: Json) => o.op === 'agent.create'),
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
    const again = await ok(await req('POST', `/v1/spaces/${spaces.atelier}/agents`, 'ada', body));
    key = again.key;
    agent = again.id;
  });

  it('sees one space, only its apps and collections (C2; spec 021 C7)', async () => {
    const map = await call(key, 'find');
    expect(map.text).toContain('## Atelier');
    expect(map.text).not.toContain('## Maison');
    expect(map.text).toContain('App Candidatures');
    expect(map.text).toContain('you may: propose');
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

  it('writes only where allowed, proposes when it may only propose (C3)', async () => {
    const proposed = await call(key, 'remember', {
      said: 'nouvelle offre trouvée',
      ops: [{ op: 'entry.create', type: types.Candidatures, values: { title: 'Offre Nantes' } }],
    });
    expect(proposed.text).toMatch(/^Proposed/);
    expect(
      (
        await call(key, 'remember', {
          ops: [{ op: 'entry.create', type: types.Comptes, values: { title: 'x' } }],
        })
      ).text,
    ).toContain('may not write there');
    expect((await call(key, 'remember', { note: 'une note' })).text).toContain('may not write');
    for (const gesture of ['shape', 'schedule', 'decide'])
      expect((await call(key, gesture, {})).text).toContain('is an agent');
    const waiting = (await changes('ada', spaces.atelier!)).find((c) => c.state === 'proposed')!;
    expect(waiting).toMatchObject({
      via: 'api',
      agent: 'Service Atelier',
      said: 'nouvelle offre trouvée',
    });

    // Given edit, it applies; the Change is signed with its name.
    await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/agents/${agent}`, 'ada', {
        rights: { [apps.Candidatures!]: 'edit' },
      }),
    );
    const applied = await call(key, 'remember', {
      ops: [{ op: 'entry.create', type: types.Candidatures, values: { title: 'Offre Brest' } }],
    });
    expect(applied.text).toMatch(/^Applied/);
    // Only a person confirms what was read or deduced (spec 026): an agent never does.
    const offer = /entry\.created ([0-9a-f-]{36})/.exec(applied.text)![1]!;
    expect(
      (
        await call(key, 'remember', {
          ops: [{ op: 'entry.confirm', entry: offer, keys: ['title'] }],
        })
      ).text,
    ).toContain('only a person confirms values');
  });

  it('never goes beyond the role of who gave the key', async () => {
    // Ada becomes a proposer: the agent's edits now wait too.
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
    const listed = (await ok(await req('GET', `/v1/spaces/${spaces.atelier}/agents`, 'ada')))
      .agents as Json[];
    const used = listed[0]!.usedToday as number;
    expect(used).toBeGreaterThan(0);
    await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/agents/${agent}`, 'ada', {
        dailyLimit: used + 1,
      }),
    );
    expect((await call(key, 'find')).error).toBe(false);
    const over = await call(key, 'find');
    expect(over.error).toBe(true);
    expect(over.text).toContain(`reached its limit of ${used + 1} calls today`);
    await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/agents/${agent}`, 'ada', { dailyLimit: 100 }),
    );
  });

  it('pauses in one gesture, takes a new key, is removed; all in the history (C5, C6)', async () => {
    await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/agents/${agent}`, 'ada', { paused: true }),
    );
    const paused = await call(key, 'find');
    expect(paused).toMatchObject({ error: true, text: 'Service Atelier is paused in Trame.' });
    const pause = (await changes('ada', spaces.atelier!))[0]!;
    await ok(await req('POST', `/v1/spaces/${spaces.atelier}/changes/${pause.id}/undo`, 'ada'));
    expect((await call(key, 'find')).error).toBe(false);

    const rotated = await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/agents/${agent}/key`, 'ada'),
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
    expect(kinds.filter((k: string) => k.startsWith('agent.')).length).toBeGreaterThanOrEqual(4);
  });

  it('is woken by a routine, which reads its words with its key (C7)', async () => {
    const deps = {
      mailer: { send: async () => {} },
      publicUrl: PUBLIC,
      wake: async (url: string, body: { wake: string; read: string }) => {
        woken.push({ url, body });
        return wakeAnswer;
      },
    };
    const ada = (await accountById(db, ids.ada!))!;
    const routine = await submitChange(db, ada, spaces.atelier!, {
      ops: [
        {
          op: 'routine.create',
          routine: {
            when: { kind: 'daily', hour: 7 },
            what: { kind: 'agent', agent, text: 'Cherche les offres du jour' },
            where: 'chat',
          },
        },
      ],
    });
    expect(routine.state).toBe('applied');
    await withSystem(db, (c) =>
      c.query("update routines set next_run_at = now() - interval '1 minute'"),
    );
    expect(await runDue(db, deps)).toBe(1);
    expect(woken).toHaveLength(1);
    expect(woken[0]!.url).toBe('https://atelier.example/wake');
    expect(JSON.stringify(woken[0]!.body)).not.toContain('Cherche');
    const read = await req('GET', new URL(woken[0]!.body.read).pathname, undefined, undefined, {
      authorization: `Bearer ${key}`,
    });
    expect(await ok(read)).toMatchObject({
      text: 'Cherche les offres du jour',
      space: spaces.atelier,
    });
    expect(
      (
        await req('GET', new URL(woken[0]!.body.read).pathname, undefined, undefined, {
          authorization: 'Bearer trm_faux',
        })
      ).status,
    ).toBe(401);

    // Its sheet lists the routine; paused or unreachable, the routine says why.
    const listed = (await ok(await req('GET', `/v1/spaces/${spaces.atelier}/agents`, 'ada')))
      .agents as Json[];
    expect(listed[0]!.routines).toEqual([
      expect.objectContaining({ text: 'Cherche les offres du jour' }),
    ]);
    expect(listed[0]!.recent.length).toBeGreaterThan(0);
    await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/agents/${agent}`, 'ada', { paused: true }),
    );
    const state = async () => {
      await withSystem(db, (c) =>
        c.query("update routines set next_run_at = now() - interval '1 minute'"),
      );
      await runDue(db, deps);
      const r = (await ok(await req('GET', `/v1/spaces/${spaces.atelier}/routines`, 'ada')))
        .routines as Json[];
      return [r[0]!.lastState, r[0]!.lastDetail];
    };
    expect(await state()).toEqual(['failed', 'agent_paused']);
    await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/agents/${agent}`, 'ada', { paused: false }),
    );
    wakeAnswer = false;
    expect(await state()).toEqual(['failed', 'agent_unreachable']);
    await ok(
      await req('POST', `/v1/spaces/${spaces.atelier}/agents/${agent}`, 'ada', { wakeUrl: null }),
    );
    expect(await state()).toEqual(['failed', 'agent_no_wake_url']);

    // Removed: the key no longer opens anything.
    await ok(await req('POST', `/v1/spaces/${spaces.atelier}/agents/${agent}/revoke`, 'ada'));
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
    expect(await state()).toEqual(['failed', 'agent_not_found']);
  });
});
