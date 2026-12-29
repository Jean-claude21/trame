import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createLogger,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withAccount,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountById, accountsRoutes, type Account } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import {
  callTool,
  findActions,
  TOOLS_MIGRATIONS,
  toolsRoutes,
  withRights,
  type FoundAction,
  type ToolDoor,
  type Tools,
} from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const action = (name: string, reads: boolean): FoundAction => ({
  name,
  title: name,
  description: `does ${name}`,
  schema: { type: 'object' },
  reads,
});

describe('rights of actions (spec 048)', () => {
  it('C2: reading goes, writing asks; what the person said stays, unless it stops being a reading', () => {
    const first = withRights([action('look', true), action('send', false)], []);
    expect(first.map((a) => a.right)).toEqual(['yes', 'ask']);
    const chosen = first.map((a) => (a.name === 'send' ? { ...a, right: 'yes' as const } : a));
    expect(withRights([action('look', false), action('send', false)], chosen)).toMatchObject([
      { name: 'look', right: 'ask' },
      { name: 'send', right: 'yes' },
    ]);
  });
  it('finds an action from words, accents or not', () => {
    const all = [action('create_page', false), action('search', true)];
    expect(findActions(all, 'Crée une page').map((a) => a.name)).toEqual(['create_page']);
    expect(findActions(all, '')).toHaveLength(2);
  });
});

describe.skipIf(!adminUrl)('tools of a person (spec 048)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const cookies: Record<string, string> = {};
  const people: Record<string, Account> = {};
  const sent: { action: string; input: Json; key?: string | undefined }[] = [];
  let failing: string | null = null;
  const door: ToolDoor = {
    actions: async (link) => {
      if (link.address.includes('/off'))
        throw Object.assign(new Error(), { reason: 'service_off', words: 'Switch it on.' });
      if (link.auth === 'oauth' && !link.secrets.signIn?.tokens)
        throw Object.assign(new Error(), { reason: 'sign_in' });
      if (link.address.includes('nowhere')) throw Object.assign(new Error(), { reason: 'refused' });
      return [action('look', true), action('send', false), action('erase', false)];
    },
    call: async (link, name, input) => {
      if (failing) throw Object.assign(new Error('secret detail'), { reason: failing });
      sent.push({ action: name, input, key: link.secrets.key });
      return { text: 'x'.repeat(3000), failed: false };
    },
    begin: async (_link, state) => `https://service.test/allow?state=${encodeURIComponent(state)}`,
    finish: async (link, answer) =>
      link.save({ ...link.secrets, signIn: { tokens: answer.get('code') } }),
    share: async (from, to) => to.save({ ...to.secrets, signIn: from.secrets.signIn }),
  };
  const tools: Tools = {
    door,
    vault: createVault(randomBytes(32).toString('base64')),
    offered: [],
  };

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      TOOLS_MIGRATIONS,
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
    app.route('/', toolsRoutes({ db, tools, publicUrl: PUBLIC }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    for (const name of ['ada', 'leo']) {
      const r = await call('POST', '/auth/sign-up', {
        email: `${name}@example.com`,
        password: PASSWORD,
        confirm: PASSWORD,
        terms: true,
        locale: 'fr',
      });
      cookies[name] =
        `trame_session=${/trame_session=([^;]+)/.exec(r.headers.get('set-cookie')!)![1]}`;
      const { id } = (await r.json()) as Json;
      people[name] = (await accountById(db, id))!;
    }
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  function call(method: string, path: string, body?: unknown, who?: string) {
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
  const json = async (method: string, path: string, body?: unknown, who = 'ada') =>
    (await (await call(method, path, body, who)).json()) as Json;
  const add = (more: Json = {}) =>
    json('POST', '/v1/me/tools', {
      name: 'Carnet',
      address: 'https://tool.test/mcp',
      auth: 'key',
      key: 'very-secret',
      ...more,
    });

  it('C1 C6: added with a key, it says its actions; the key never comes back, nor clear in the base', async () => {
    const tool = await add();
    expect(tool).toMatchObject({ state: 'connected', name: 'Carnet' });
    expect(tool.actions.map((a: Json) => [a.name, a.right])).toEqual([
      ['look', 'yes'],
      ['send', 'ask'],
      ['erase', 'ask'],
    ]);
    expect(JSON.stringify(await json('GET', '/v1/me/tools'))).not.toContain('very-secret');
    const kept = await withSystem(db, (c) => c.query('select sealed from tools'));
    expect(JSON.stringify(kept.rows)).not.toContain('very-secret');
    // A person's tools are theirs alone.
    expect((await json('GET', '/v1/me/tools', undefined, 'leo')).tools).toEqual([]);
    const seen = await withAccount(db, people.leo!.id, (c) => c.query('select id from tools'));
    expect(seen.rows).toHaveLength(0);
    expect(
      (await call('POST', `/v1/me/tools/${tool.id}/call`, { action: 'look' }, 'leo')).status,
    ).toBe(404);
    expect(
      (await call('POST', '/v1/me/tools', { name: 'x', address: 'ftp://a', auth: 'none' }, 'ada'))
        .status,
    ).toBe(400);
    const lost = await add({ name: 'Perdu', address: 'https://nowhere.test' });
    expect(lost).toMatchObject({ state: 'broken', detail: 'refused' });
    await call('DELETE', `/v1/me/tools/${lost.id}`, undefined, 'ada');
  });

  it('C2 C3 C4 C8: rights decide, imposed values win, the history says it all', async () => {
    const [tool] = (await json('GET', '/v1/me/tools')).tools;
    const from = { via: 'chat' as const };
    const ada = people.ada!;
    const read = await callTool(db, tools, ada, { tool: 'carnet', action: 'look' }, from);
    expect(read.state).toBe('done');
    await json('PATCH', `/v1/me/tools/${tool.id}`, {
      actions: { send: { fixed: { max: 1 } }, erase: { right: 'no' } },
    });
    await expect(
      callTool(db, tools, ada, { tool: tool.id, action: 'erase' }, from),
    ).rejects.toMatchObject({ code: 'tool_action_refused' });

    sent.length = 0;
    const ask = { tool: 'Carnet', action: 'send', input: { to: 'Léa', max: 900 }, why: 'écrire' };
    const first = await callTool(db, tools, ada, ask, from);
    expect(first.state).toBe('waiting');
    expect(sent).toHaveLength(0);
    const waiting = (await json('GET', '/v1/me/tool-calls?state=waiting')).calls;
    expect(waiting).toMatchObject([
      { action: 'send', tool: 'Carnet', input: { to: 'Léa', max: 1 } },
    ]);
    // Someone else cannot say yes; a refusal sends nothing; one word counts once.
    const path = `/v1/me/tool-calls/${first.id}/decide`;
    expect((await call('POST', path, { accept: true }, 'leo')).status).toBe(409);
    expect((await json('POST', path, { accept: false })).state).toBe('refused');
    expect((await call('POST', path, { accept: true }, 'ada')).status).toBe(409);
    expect(sent).toHaveLength(0);

    const second = await callTool(db, tools, ada, ask, from);
    const done = await json('POST', `/v1/me/tool-calls/${second.id}/decide`, {
      accept: true,
      always: true,
    });
    expect(done.state).toBe('done');
    expect(sent).toEqual([{ action: 'send', input: { to: 'Léa', max: 1 }, key: 'very-secret' }]);
    expect((await callTool(db, tools, ada, ask, from)).state).toBe('done');

    const { calls } = await json('GET', `/v1/me/tool-calls?tool=${tool.id}`);
    expect(calls.map((c: Json) => c.state)).toEqual(['done', 'done', 'refused', 'done']);
    expect(calls[0].result.length).toBeLessThan(1300);
  });

  it('C7: only the one who left may come back; a lost sign-in is said on the tool', async () => {
    const tool = await add({ name: 'Relié', auth: 'oauth', key: undefined });
    expect(tool.state).toBe('sign_in');
    const { url } = await json('POST', `/v1/me/tools/${tool.id}/connect`, { back: '//evil.test' });
    const state = new URL(url).searchParams.get('state')!;
    const back = `/auth/tools/callback?code=abc&state=${encodeURIComponent(state)}`;
    const other = await call('GET', back, undefined, 'leo');
    expect(other.headers.get('location')).toBe(`${PUBLIC}/?tool=failed`);
    const mine = await call('GET', back, undefined, 'ada');
    expect(mine.headers.get('location')).toBe(`${PUBLIC}/?tool=connected`);
    const ada = people.ada!;
    failing = 'sign_in';
    const lost = await callTool(db, tools, ada, { tool: 'Relié', action: 'look' }, { via: 'chat' });
    failing = null;
    expect(lost).toMatchObject({ state: 'failed', text: 'sign_in' });
    const now = (await json('GET', '/v1/me/tools')).tools.find((t: Json) => t.id === tool.id);
    expect(now.state).toBe('sign_in');
    await expect(
      callTool(db, tools, ada, { tool: 'Relié', action: 'look' }, { via: 'chat' }),
    ).rejects.toMatchObject({ code: 'tool_not_connected' });
  });

  it('G1 G2 G3: one sign-in opens the services of an account; one that is off says why, alone (spec 084)', async () => {
    const offer = (id: string, account?: string) => ({
      id,
      name: id,
      address: `https://account.test/${id}`,
      auth: 'oauth' as const,
      ready: true,
      ...(account ? { account } : {}),
    });
    tools.offered = [offer('one', 'big'), offer('two', 'big'), offer('off', 'big'), offer('solo')];
    const wrong = await call('POST', '/v1/me/tools/together', { presets: ['one', 'solo'] }, 'ada');
    expect(wrong.status).toBe(400);
    const { url } = await json('POST', '/v1/me/tools/together', {
      presets: ['one', 'two', 'off'],
      back: '/x',
    });
    const waiting = (await json('GET', '/v1/me/tools')).tools as Json[];
    expect(waiting.filter((t) => t.preset && t.state === 'sign_in')).toHaveLength(3);
    const state = new URL(url).searchParams.get('state')!;
    const back = await call(
      'GET',
      `/auth/tools/callback?code=both&state=${encodeURIComponent(state)}`,
      undefined,
      'ada',
    );
    expect(back.headers.get('location')).toBe(`${PUBLIC}/x?tool=failed`);
    const mine = (await json('GET', '/v1/me/tools')).tools as Json[];
    const of = (preset: string) => mine.find((t) => t.preset === preset)!;
    expect([of('one').state, of('two').state]).toEqual(['connected', 'connected']);
    expect(of('off')).toMatchObject({
      state: 'broken',
      detail: 'service_off',
      words: 'Switch it on.',
    });
    // Asked again, nothing is made twice and what is open is left alone.
    expect(await json('POST', '/v1/me/tools/together', { presets: ['one', 'two'] })).toEqual({
      url: null,
    });
    expect(((await json('GET', '/v1/me/tools')).tools as Json[]).length).toBe(mine.length);
    for (const t of mine.filter((x) => x.preset))
      await call('DELETE', `/v1/me/tools/${t.id}`, undefined, 'ada');
    tools.offered = [];
  });

  it('E1 E2 E3: a catalogue reads alone, asks to act, and « always » lets only that one go (spec 083)', async () => {
    const ada = people.ada!;
    const address = 'https://catalogue.test/mcp';
    let asked = 0;
    const catalogue: Tools = {
      ...tools,
      door: {
        ...door,
        actions: async () => [action('describe', true), action('run', false)],
        call: async (_link, name, input) => {
          if (name === 'describe') asked++;
          else sent.push({ action: String(input.id), input });
          return { text: String(input.id), failed: input.id === 'lost' };
        },
      },
      offered: [
        {
          id: 'c',
          name: 'Catalogue',
          address,
          auth: 'key',
          ready: true,
          carrier: {
            action: 'run',
            about: (i) =>
              typeof i.id === 'string'
                ? { name: i.id, ask: { action: 'describe', input: { id: i.id } } }
                : null,
            reads: (answer) => answer.startsWith('read'),
          },
        },
      ],
    };
    const shop = new Hono();
    shop.route('/', toolsRoutes({ db, tools: catalogue, publicUrl: PUBLIC }));
    const at = async (method: string, path: string, body?: unknown) =>
      (await (
        await shop.request(path, {
          method,
          headers: { 'content-type': 'application/json', origin: PUBLIC, cookie: cookies.ada! },
          ...(body ? { body: JSON.stringify(body) } : {}),
        })
      ).json()) as Json;
    const tool = await at('POST', '/v1/me/tools', { name: 'Catalogue', address, auth: 'none' });
    const run = (id: string, more: Json = {}) =>
      callTool(
        db,
        catalogue,
        ada,
        { tool: tool.id, action: 'run', input: { id } },
        { via: 'routine', ...more },
      );
    sent.length = 0;
    expect((await run('read.stats')).state).toBe('done');
    expect((await run('read.stats')).state).toBe('done');
    expect(asked).toBe(1);
    expect((await run('lost')).state).toBe('waiting');
    const publish = await run('publish');
    expect(publish.state).toBe('waiting');
    expect(sent.map((s) => s.action)).toEqual(['read.stats', 'read.stats']);

    await at('POST', `/v1/me/tool-calls/${publish.id}/decide`, { accept: true, always: true });
    expect((await run('publish')).state).toBe('done');
    expect((await run('erase')).state).toBe('waiting');
    // Who proposes never acts, even with what was allowed for good, nor beyond the tools chosen.
    await expect(run('publish', { readsOnly: true })).rejects.toMatchObject({
      code: 'tool_reads_only',
    });
    expect((await run('read.stats', { readsOnly: true })).state).toBe('done');
    await expect(run('read.stats', { among: [] })).rejects.toMatchObject({
      code: 'tool_not_found',
    });

    const kept = async () =>
      (await at('GET', '/v1/me/tools')).tools
        .find((t: Json) => t.id === tool.id)
        .actions.find((a: Json) => a.name === 'run');
    expect(await kept()).toMatchObject({ right: 'ask', inner: ['publish'] });
    await at('PATCH', `/v1/me/tools/${tool.id}`, { actions: { run: { inner: [] } } });
    expect((await run('publish')).state).toBe('waiting');
    // Nobody widens it from there.
    await at('PATCH', `/v1/me/tools/${tool.id}`, { actions: { run: { inner: ['erase'] } } });
    expect((await kept()).inner).toEqual([]);
  });
});
