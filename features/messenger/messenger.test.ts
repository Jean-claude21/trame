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
import { ACCOUNTS_MIGRATIONS, accountsRoutes } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, entriesRoutes } from '@trame/entries';
import { FILES_MIGRATIONS, filesRoutes, type Originals } from '@trame/files';
import { ROUTINES_MIGRATIONS, routinesRoutes, runDue } from '@trame/routines';
import { localFiles } from '@trame/adapter-local-files';
import {
  chatOf,
  MESSENGER_MIGRATIONS,
  messengerRoutes,
  type Incoming,
  type Messenger,
} from './index.ts';

// The adapter reads the provider's own update (its tests cover that); here, what it hands over.
const readUpdate = (body: unknown) => body as Incoming | null;
const WEBHOOK_PATH = '/messenger/hook';
const SECRET_HEADER = 'x-hook-secret';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';
const SECRET = 'webhook-secret-for-tests';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('messenger: phone notes, files and routines (spec 015)', () => {
  let test: TestDatabase;
  let db: Database;
  let dir: string;
  let app: Hono;
  let originals: Originals;
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const spaces: Record<string, string> = {};
  const said: { chat: string; text: string; places?: { label: string; data: string }[] }[] = [];
  const bot: Messenger = {
    name: 'trame_test_bot',
    say: async (chat, text, places) =>
      void said.push({ chat, text, ...(places ? { places } : {}) }),
    download: async (id) => new TextEncoder().encode(`le fichier ${id}`),
  };
  let update = 1000;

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
  /** A message as the adapter hands it over (text, or a file with its caption). */
  const message = (chat: number, fields: Json, id = ++update): Incoming => ({
    updateId: id,
    chatId: String(chat),
    from: 'Ada',
    text: (fields.text ?? fields.caption ?? '') as string,
    file: fields.file ?? null,
    ...(fields.voice ? { voice: fields.voice } : {}),
  });
  const hook = (body: unknown, secret = SECRET) =>
    req('POST', WEBHOOK_PATH, undefined, body, {
      [SECRET_HEADER]: secret,
    });
  /** The entries of the space's collection for quick captures (spec 021). */
  const notes = async (space: string) => {
    const capture = await withSystem(db, (c) =>
      c.query<{ id: string }>('select capture_type_id as id from spaces where id = $1', [space]),
    );
    return (
      await ok(await req('GET', `/v1/spaces/${space}/entries?type=${capture.rows[0]!.id}`, 'ada'))
    ).entries as Json[];
  };
  const lastSaid = () => said[said.length - 1]?.text ?? '';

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
      MESSENGER_MIGRATIONS,
    ]);
    dir = await mkdtemp(join(tmpdir(), 'trame-messenger-'));
    originals = { kind: 'local', local: localFiles(dir) };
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
    app.route('/', filesRoutes({ db, originals, publicUrl: PUBLIC }));
    app.route(
      '/',
      routinesRoutes({ db, deps: { mailer: { send: async () => {} }, publicUrl: PUBLIC } }),
    );
    app.route(
      '/',
      messengerRoutes({
        db,
        originals,
        messenger: bot,
        secret: SECRET,
        read: readUpdate,
        hook: { path: WEBHOOK_PATH, header: SECRET_HEADER },
      }),
    );
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    for (const name of ['ada', 'bob']) {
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
      spaces.foyer = (
        await c.query(
          "insert into spaces (name, kind, created_by) values ('Foyer', 'shared', $1) returning id",
          [ids.ada],
        )
      ).rows[0].id;
      await c.query(
        "insert into members (space_id, account_id, role) values ($1, $2, 'owner'), ($1, $3, 'read')",
        [spaces.foyer, ids.ada, ids.bob],
      );
    });
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it('C1: a one-time code links the chat; the status says linked', async () => {
    const before = await ok(await req('GET', '/v1/messenger', 'ada'));
    expect(before).toMatchObject({ configured: true, bot: 'trame_test_bot', linked: false });
    const { code, link } = await ok(await req('POST', '/v1/messenger/code', 'ada'));
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    expect(link).toBe(`https://t.me/trame_test_bot?start=${code}`);
    expect((await hook(message(501, { text: `/start ${code}` }))).status).toBe(200);
    expect(lastSaid()).toMatch(/^Relié\./);
    const after = await ok(await req('GET', '/v1/messenger', 'ada'));
    expect(after.linked).toBe(true);
    expect(after.space).toBeTruthy(); // the personal space first
    // The same code a second time does nothing (used once).
    await hook(message(777, { text: code }));
    expect(lastSaid()).toMatch(/ne marche pas/);
  });

  it('C7: the arrival space changes in one gesture; a read-only space is refused', async () => {
    const r = await ok(await req('POST', '/v1/messenger', 'ada', { space: spaces.foyer }));
    expect(r.space).toBe(spaces.foyer);
    expect(
      (await req('POST', '/v1/messenger/code', 'bob')).status, // bob may only read Foyer
    ).toBe(201);
  });

  it('C2: a text becomes a note of the chosen space, signed messenger, and the bot says kept', async () => {
    await hook(message(501, { text: 'Rappeler le plombier jeudi' }));
    expect(lastSaid()).toBe(
      'Gardé dans « Foyer ». Ton IA le rangera.\nPour le mettre ailleurs, touche un espace :',
    );
    const found = (await notes(spaces.foyer!)).find(
      (n) => n.values.text === 'Rappeler le plombier jeudi',
    );
    expect(found).toBeTruthy();
    const changes = (await ok(await req('GET', `/v1/spaces/${spaces.foyer}/changes`, 'ada')))
      .changes as Json[];
    expect(changes[0]).toMatchObject({ via: 'messenger', state: 'applied' });
  });

  it('C5: a wrong secret is refused; the same update twice makes one note', async () => {
    expect((await hook(message(501, { text: 'intrus' }), 'wrong')).status).toBe(401);
    expect((await hook(message(501, { text: 'intrus' }), '')).status).toBe(401);
    const twice = message(501, { text: 'Une seule fois' });
    await hook(twice);
    await hook(twice);
    const same = (await notes(spaces.foyer!)).filter((n) => n.values.text === 'Une seule fois');
    expect(same).toHaveLength(1);
    expect((await notes(spaces.foyer!)).some((n) => n.values.text === 'intrus')).toBe(false);
  });

  it('C3: a photo is dropped as a file with its caption as a note', async () => {
    await hook(
      message(501, {
        caption: 'Facture du plombier',
        file: { id: 'big', name: 'photo.jpg', mime: 'image/jpeg', size: 2000 },
      }),
    );
    expect(lastSaid()).toMatch(/^« photo-\d{12}\.jpg » gardé dans « Foyer »\.\n/);
    const files = (await ok(await req('GET', `/v1/spaces/${spaces.foyer}/files`, 'ada')))
      .files as Json[];
    expect(files.some((f) => /^photo-/.test(f.name))).toBe(true);
    expect((await notes(spaces.foyer!)).some((n) => n.values.text === 'Facture du plombier')).toBe(
      true,
    );
  });

  it('C3: without file storage the bot says so and keeps the caption', async () => {
    const plain = new Hono();
    plain.route(
      '/',
      messengerRoutes({
        db,
        originals: { kind: 'none' },
        messenger: bot,
        secret: SECRET,
        read: readUpdate,
        hook: { path: WEBHOOK_PATH, header: SECRET_HEADER },
      }),
    );
    await plain.request(WEBHOOK_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [SECRET_HEADER]: SECRET },
      body: JSON.stringify(
        message(501, {
          caption: 'Contrat',
          file: { id: 'd', name: 'contrat.pdf', mime: 'application/pdf', size: 900 },
        }),
      ),
    });
    expect(lastSaid()).toMatch(/^Pas de fichier gardé/);
    expect((await notes(spaces.foyer!)).some((n) => n.values.text === 'Contrat')).toBe(true);
  });

  it('062: a spoken message becomes a note in its own words, its recording kept', async () => {
    const voice = { id: 'v', mime: 'audio/ogg', size: 900, seconds: 4 };
    // Nothing listens here: the recording is kept, and the person is told.
    await hook(message(501, { voice }));
    expect(lastSaid()).toMatch(
      /^Je n’ai pas pu écouter ce message : son enregistrement est gardé\./,
    );
    const at = new Date('2030-01-07T20:00:00Z');
    const listening = new Hono();
    listening.route(
      '/',
      messengerRoutes({
        db,
        originals,
        messenger: bot,
        secret: SECRET,
        read: readUpdate,
        hook: { path: WEBHOOK_PATH, header: SECRET_HEADER },
        hear: async () => 'Racheter du café demain',
        tidiedAt: async () => ({ at, timeZone: 'Europe/Paris' }),
      }),
    );
    await listening.request(WEBHOOK_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [SECRET_HEADER]: SECRET },
      body: JSON.stringify(message(501, { voice })),
    });
    expect(lastSaid()).toBe(
      '« Racheter du café demain »\nGardé dans « Foyer ». Trame le range lundi 7 janvier à 21:00.\nPour le mettre ailleurs, touche un espace :',
    );
    expect(
      (await notes(spaces.foyer!)).some((n) => n.values.text === 'Racheter du café demain'),
    ).toBe(true);
    const files = (await ok(await req('GET', `/v1/spaces/${spaces.foyer}/files`, 'ada')))
      .files as Json[];
    expect(files.some((x) => /^vocal-\d{12}\.ogg$/.test(x.name))).toBe(true);
  });

  describe('085: the space chosen under each message', () => {
    const touch = (data: string, chat = 501): Incoming => ({
      ...message(chat, {}),
      touched: { id: 't', message: 1, data },
    });
    const last = () => said[said.length - 1]!;
    const filesOf = async (space: string) =>
      (await ok(await req('GET', `/v1/spaces/${space}/files`, 'ada'))).files as Json[];
    const texts = async (space: string) => (await notes(space)).map((n) => n.values.text);
    let home = '';
    beforeAll(async () => {
      home = await withSystem(db, async (c) => {
        const mine = "select id from spaces where kind = 'personal' and created_by = $1";
        return (await c.query<{ id: string }>(mine, [ids.ada])).rows[0]!.id;
      });
    });

    it('S7 S8: words and a file go where one touches, and can go again', async () => {
      await hook(
        message(501, {
          caption: 'Devis du toit',
          file: { id: 'roof', name: 'toit.pdf', mime: 'application/pdf', size: 900 },
        }),
      );
      expect(last().places).toHaveLength(1);
      expect(Buffer.byteLength(last().places![0]!.data)).toBeLessThanOrEqual(64);
      const first = last().places![0]!;
      await hook(touch(first.data));
      expect(last().text).toMatch(/^Gardé dans « (?!Foyer)/);
      expect(last().places!.map((p) => p.label)).toEqual(['Foyer']);
      expect(await texts(home)).toContain('Devis du toit');
      expect(await texts(spaces.foyer!)).not.toContain('Devis du toit');
      expect((await filesOf(home)).map((f) => f.name)).toContain('toit.pdf');
      expect((await filesOf(spaces.foyer!)).map((f) => f.name)).not.toContain('toit.pdf');
      const back = last().places![0]!;
      // The same button twice moves it once.
      await hook(touch(first.data));
      expect(last().text).toMatch(/^Je ne l’ai pas déplacé/);
      await hook(touch(back.data));
      expect(await texts(spaces.foyer!)).toContain('Devis du toit');
      expect(await texts(home)).not.toContain('Devis du toit');
    });

    it('S9: corrected since, or touched by someone else, it stays where it is, once', async () => {
      await hook(message(501, { text: 'Appeler Zoé' }));
      const { data } = last().places![0]!;
      const { code } = await ok(await req('POST', '/v1/messenger/code', 'bob'));
      await hook(message(888, { text: code }));
      await hook(touch(data, 888));
      expect(last().text).toMatch(/^Je ne l’ai pas déplacé/);
      const note = (await notes(spaces.foyer!)).find((n) => n.values.text === 'Appeler Zoé')!;
      await ok(
        await req('POST', `/v1/spaces/${spaces.foyer}/changes`, 'ada', {
          ops: [{ op: 'entry.update', entry: note.id, values: { text: 'Appeler Zoé lundi' } }],
        }),
      );
      await hook(touch(data));
      expect(last().text).toMatch(/^Je ne l’ai pas déplacé/);
      expect(await texts(spaces.foyer!)).toContain('Appeler Zoé lundi');
      expect(await texts(home)).not.toContain('Appeler Zoé');
    });

    it('S10: with one space to write in, no button', async () => {
      await hook(message(888, { text: 'Seul chez moi' }));
      expect(last().text).toMatch(/^Gardé dans/);
      expect(last().places).toBeUndefined();
    });
  });

  it('C4: an unlinked chat creates nothing and is told how to link', async () => {
    const count = (await notes(spaces.foyer!)).length;
    await hook(message(999, { text: 'Bonjour Trame' }));
    expect(lastSaid()).toMatch(/n’est pas relié/);
    expect((await notes(spaces.foyer!)).length).toBe(count);
  });

  it('C6: a routine goes to the phone; without a link it fails saying why', async () => {
    const at = new Date('2030-01-07T07:00:00Z');
    const created = await ok(
      await req('POST', `/v1/spaces/${spaces.foyer}/changes`, 'ada', {
        ops: [
          {
            op: 'routine.create',
            routine: {
              when: { kind: 'daily', hour: 8 },
              what: { kind: 'remind', text: 'Sortir les poubelles' },
              where: 'messenger',
            },
          },
        ],
      }),
    );
    const routine = { id: created.effects[0].id as string };
    const say = async (accountId: string, text: string) => {
      const chat = await chatOf(db, accountId);
      if (!chat) return false;
      await bot.say(chat, text);
      return true;
    };
    await withSystem(db, (c) =>
      c.query('update routines set next_run_at = $2 where id = $1', [routine.id, at]),
    );
    await runDue(db, { mailer: { send: async () => {} }, publicUrl: PUBLIC, say }, at);
    expect(said.at(-1)).toMatchObject({ chat: '501' });
    expect(lastSaid()).toMatch(/Sortir les poubelles/);

    await ok(await req('DELETE', '/v1/messenger', 'ada'));
    await withSystem(db, (c) =>
      c.query('update routines set next_run_at = $2 where id = $1', [routine.id, at]),
    );
    await runDue(db, { mailer: { send: async () => {} }, publicUrl: PUBLIC, say }, at);
    const list = (await ok(await req('GET', `/v1/spaces/${spaces.foyer}/routines`, 'ada')))
      .routines as Json[];
    expect(list.find((r) => r.id === routine.id)).toMatchObject({
      lastState: 'failed',
      lastDetail: 'messenger_not_linked',
    });
  });

  it('E5 E8: one search for ideas a person, each told with its answers; a touch is answered (spec 083)', async () => {
    const { code } = await ok(await req('POST', '/v1/messenger/code', 'ada'));
    await hook(message(777, { text: `/start ${code}` }));
    const create = () =>
      req('POST', `/v1/spaces/${spaces.foyer}/changes`, 'ada', {
        ops: [
          {
            op: 'routine.create',
            routine: {
              when: { kind: 'daily', hour: 8, more: [{ hour: 18 }] },
              what: { kind: 'ideas', text: 'mes clients' },
              where: 'messenger',
              timeZone: 'Europe/Paris',
            },
          },
        ],
      });
    await ok(await create());
    expect((await create()).status).toBe(409);
    const { routine } = await ok(await req('GET', '/v1/me/ideas/routine', 'ada'));
    expect(routine.when.more).toEqual([{ hour: 18, minute: 0 }]);
    const told: { text: string; answers: unknown }[] = [];
    let found = false;
    const wake = async () => {
      const at = new Date('2027-01-05T07:00:00Z');
      await withSystem(db, (c) =>
        c.query('update routines set next_run_at = $2 where id = $1', [routine.id, at]),
      );
      await runDue(
        db,
        {
          mailer: { send: async () => {} },
          publicUrl: PUBLIC,
          say: async (_account, text, answers) => (told.push({ text, answers }), true),
          ideas: async (ask) => {
            expect(ask.text).toBe('mes clients');
            const answers = [{ label: 'Oui', data: 'idea:1:yes' }];
            return found
              ? {
                  lines: ['Une', 'Deux'],
                  path: '',
                  pieces: ['Une', 'Deux'].map((text) => ({ text, answers })),
                }
              : null;
          },
        },
        at,
      );
      return (await ok(await req('GET', '/v1/me/ideas/routine', 'ada'))).routine;
    };
    expect((await wake()).lastState).toBe('nothing');
    expect(told).toHaveLength(0);
    found = true;
    const after = await wake();
    expect(after.lastState).toBe('sent');
    expect(after.nextRunAt).toBe('2027-01-05T17:00:00.000Z');
    expect(told.map((t) => t.text)).toEqual(['Une', 'Deux']);

    const settled: unknown[] = [];
    const app = new Hono();
    app.route(
      '/',
      messengerRoutes({
        db,
        originals,
        messenger: { ...bot, settle: async (_chat, touch) => void settled.push(touch) },
        secret: SECRET,
        read: readUpdate,
        hook: { path: WEBHOOK_PATH, header: SECRET_HEADER },
        touched: async (_account, data) => ({ say: `reçu ${data}`, follow: async () => 'fait' }),
      }),
    );
    const touch = { id: 'q', message: 7, data: 'idea:1:yes' };
    const body = JSON.stringify({ ...message(777, {}), touched: touch });
    const press = () =>
      app.request(WEBHOOK_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [SECRET_HEADER]: SECRET },
        body,
      });
    said.length = 0;
    await press();
    await press();
    await expect.poll(() => said.map((s) => s.text)).toEqual(['reçu idea:1:yes', 'fait']);
    expect(settled).toEqual([touch]);
    await ok(await req('DELETE', '/v1/messenger', 'ada'));
  });

  it('C7: after unlinking, a message creates nothing', async () => {
    const count = (await notes(spaces.foyer!)).length;
    await hook(message(501, { text: 'Après déliaison' }));
    expect(lastSaid()).toMatch(/n’est pas relié/);
    expect((await notes(spaces.foyer!)).length).toBe(count);
  });

  it('C8: without a bot, the status says not configured and asking a code is refused', async () => {
    const off = new Hono();
    off.route(
      '/',
      messengerRoutes({
        db,
        originals,
        messenger: null,
        secret: null,
        read: readUpdate,
        hook: { path: WEBHOOK_PATH, header: SECRET_HEADER },
      }),
    );
    off.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    const headers = { cookie: cookies.ada!, origin: PUBLIC };
    expect(await (await off.request('/v1/messenger', { headers })).json()).toMatchObject({
      configured: false,
      bot: null,
    });
    expect((await off.request('/v1/messenger/code', { method: 'POST', headers })).status).toBe(409);
    expect((await off.request(WEBHOOK_PATH, { method: 'POST', body: '{}' })).status).toBe(401);
  });
});
