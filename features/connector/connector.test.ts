import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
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
import { ROUTINES_MIGRATIONS, runDue } from '@trame/routines';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, Operation } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { localFiles } from '@trame/adapter-local-files';
import { DEVICES_MIGRATIONS } from '@trame/devices';
import { ACCESS_MIGRATIONS } from '@trame/access';
import fr from '@trame/i18n/messages/fr.json' with { type: 'json' };
import en from '@trame/i18n/messages/en.json' with { type: 'json' };
import { CONNECTOR_MIGRATIONS, connectorRoutes } from './index.ts';
import type { SharedWith } from './person.ts';

const messages = { fr, en };

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';
const BACK = 'https://assistant.test/callback';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** What the person is shown by others, as the console would say it. */
let shared: SharedWith[] = [];

describe.skipIf(!adminUrl)('connector: OAuth and the MCP gestures (spec 012)', () => {
  let test: TestDatabase;
  let db: Database;
  let dir: string;
  let app: Hono;
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const spaces: Record<string, string> = {};

  const json = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    app.request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  const console_ = (who: string) => ({ cookie: cookies[who]!, origin: PUBLIC });

  /** The whole OAuth dance for one person; returns the tokens. */
  async function connect(who: string, access = 'edit', name = 'Claude') {
    const client = (await (
      await json('/oauth/register', { client_name: name, redirect_uris: [BACK] })
    ).json()) as Json;
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const authorize = await app.request(
      `/oauth/authorize?${new URLSearchParams({
        response_type: 'code',
        client_id: client.client_id,
        redirect_uri: BACK,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state: 'xyz',
      })}`,
    );
    expect(authorize.status).toBe(302);
    const request = new URL(authorize.headers.get('location')!).searchParams.get('r')!;
    const shown = (await (
      await app.request(`/v1/oauth/requests/${request}`, { headers: console_(who) })
    ).json()) as Json;
    expect(shown).toMatchObject({ clientName: name, redirectHost: 'assistant.test' });
    const answer = (await (
      await json(`/v1/oauth/requests/${request}`, { approve: true, access }, console_(who))
    ).json()) as Json;
    const back = new URL(answer.redirect);
    expect(back.searchParams.get('state')).toBe('xyz');
    const code = back.searchParams.get('code')!;
    const form = (extra: Record<string, string>) =>
      app.request('/oauth/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: client.client_id, ...extra }).toString(),
      });
    const tokens = (await (
      await form({
        grant_type: 'authorization_code',
        code,
        redirect_uri: BACK,
        code_verifier: verifier,
      })
    ).json()) as Json;
    // A code serves once.
    const replay = await form({
      grant_type: 'authorization_code',
      code,
      redirect_uri: BACK,
      code_verifier: verifier,
    });
    expect(replay.status).toBe(400);
    expect(tokens).toMatchObject({ token_type: 'Bearer', expires_in: 3600 });
    return {
      ...(tokens as { access_token: string; refresh_token: string }),
      client_id: client.client_id as string,
      form,
    };
  }

  let rpcId = 0;
  const rpc = (token: string, method: string, params: unknown = {}) =>
    json(
      '/mcp',
      { jsonrpc: '2.0', id: ++rpcId, method, params },
      { authorization: `Bearer ${token}` },
    );
  async function call(token: string, name: string, args: Json = {}) {
    const r = (await (await rpc(token, 'tools/call', { name, arguments: args })).json()) as Json;
    return {
      text: r.result.content[0].text as string,
      error: r.result.isError === true,
      screen: r.result.structuredContent as Json | undefined,
    };
  }
  const changeId = (text: string) => /change ([0-9a-f-]{36})/.exec(text)![1]!;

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
      DEVICES_MIGRATIONS,
      CONNECTOR_MIGRATIONS,
      UNDERSTANDING_MIGRATIONS,
    ]);
    dir = await mkdtemp(join(tmpdir(), 'trame-connector-'));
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
    app.route(
      '/',
      connectorRoutes({
        deps: { db, originals, publicUrl: PUBLIC, sharedWith: () => Promise.resolve(shared) },
        publicUrl: PUBLIC,
      }),
    );
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    for (const name of ['ada', 'pia']) {
      const r = await json(
        '/auth/sign-up',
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
      const make = async (name: string, kind: string, by: string) =>
        (
          await c.query(
            'insert into spaces (name, kind, created_by) values ($1, $2, $3) returning id',
            [name, kind, by],
          )
        ).rows[0].id as string;
      spaces.moi = await make('Moi', 'personal', ids.ada!);
      spaces.maison = await make('Maison', 'shared', ids.ada!);
      spaces.club = await make('Club', 'personal', ids.pia!);
      await c.query(
        `insert into members (space_id, account_id, role) values
         ($1, $4, 'owner'), ($2, $4, 'owner'), ($2, $5, 'propose'), ($3, $5, 'owner')`,
        [spaces.moi, spaces.maison, spaces.club, ids.ada, ids.pia],
      );
    });
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it('runs OAuth end to end and guards /mcp (C1, C2)', async () => {
    const meta = (await (
      await app.request('/.well-known/oauth-authorization-server')
    ).json()) as Json;
    expect(meta).toMatchObject({
      issuer: PUBLIC,
      code_challenge_methods_supported: ['S256'],
      registration_endpoint: `${PUBLIC}/oauth/register`,
    });
    const resource = (await (
      await app.request('/.well-known/oauth-protected-resource')
    ).json()) as Json;
    expect(resource.resource).toBe(`${PUBLIC}/mcp`);

    const none = await json('/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize' });
    expect(none.status).toBe(401);
    expect(none.headers.get('www-authenticate')).toContain('resource_metadata=');
    expect((await rpc('trame-at-faux', 'ping')).status).toBe(401);

    const t = await connect('ada');
    const init = (await (
      await rpc(t.access_token, 'initialize', { protocolVersion: '2025-06-18' })
    ).json()) as Json;
    expect(init.result.serverInfo.name).toBe('trame');
    expect(init.result.instructions).toContain('find without arguments');
    // Spec 030, C3: where a new collection goes, and how to avoid twins.
    expect(init.result.instructions).toContain('A new collection goes in the app it belongs to');
    expect(init.result.instructions).toContain('write with match');
    const list = (await (await rpc(t.access_token, 'tools/list')).json()) as Json;
    expect(list.result.tools.map((x: Json) => x.name)).toEqual([
      'find',
      'count',
      'show',
      'remember',
      'upload',
      'shape',
      'schedule',
      'habit',
      'skill',
      'decide',
      'manage',
      'confirm',
    ]);

    // The refresh token turns: the new one works, the old one no longer.
    const renewed = (await (
      await t.form({ grant_type: 'refresh_token', refresh_token: t.refresh_token })
    ).json()) as Json;
    expect(renewed.access_token).toMatch(/^trame-at-/);
    expect(
      (await t.form({ grant_type: 'refresh_token', refresh_token: t.refresh_token })).status,
    ).toBe(400);
    expect((await rpc(renewed.access_token, 'ping')).status).toBe(200);
  });

  it('shapes, remembers, finds, counts and shows through the gestures (C3, C4, C5)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');

    // Structure always waits for an OK, even for an assistant that may edit.
    const shaped = await call(ada, 'shape', {
      said: 'range mes factures',
      ops: [
        { op: 'app.create', app: { name: 'Maison' } },
        {
          op: 'type.create',
          appOp: 0,
          type: {
            name: 'Facture',
            aliases: ['Facturette'],
            fields: [
              { key: 'title', label: 'Titre', kind: 'text' },
              { key: 'amount', label: 'Montant', kind: 'money', currency: 'EUR' },
              { key: 'scan', label: 'Scan', kind: 'file' },
            ],
          },
        },
      ],
    });
    expect(shaped.text).toMatch(/^Proposed/);
    // Drawn for the person, and in words for an assistant without screens (spec 054).
    expect(shaped.screen).toMatchObject({
      kind: 'structure',
      state: 'proposed',
      canDecide: true,
      drawn: { title: 'Maison', collections: [{ name: 'Facture', mark: 'new' }] },
    });
    expect(shaped.text).toContain('  · Montant: money (EUR)');
    // Trame puts the list in order: a refusal names what is wrong instead of its place.
    const wrong = await call(ada, 'shape', {
      ops: [
        { op: 'view.create', view: { name: 'Colonnes', kind: 'nothing-known' } },
        { op: 'app.create', app: { name: 'Autre' } },
      ],
    });
    expect(wrong.text).toContain('view.create “Colonnes”');
    const waiting = await call(ada, 'decide', {});
    expect(waiting.text).toContain(changeId(shaped.text));
    expect(waiting.text).toContain('by Claude');
    expect(
      (await call(ada, 'decide', { change: changeId(shaped.text), answer: 'accept' })).text,
    ).toContain('applied');

    const map = await call(ada, 'find');
    expect(map.text).toContain('## Moi (personal, your role: owner');
    expect(map.text).toContain('## Maison (shared');
    expect(map.text).toContain('Collection Facture (also: Facturette), 0 entries');
    expect(map.text).toContain(
      '{"key":"amount","label":"Montant","kind":"money","currency":"EUR"}',
    );
    const typeId = /Collection Facture .*?id ([0-9a-f-]{36})/.exec(map.text)![1]!;

    const wrote = await call(ada, 'remember', {
      said: 'facture EDF 82,40 et plombier 120',
      ops: [
        {
          op: 'entry.create',
          type: typeId,
          values: { title: 'EDF janvier', amount: { amount: '82.40', currency: 'EUR' } },
          provenance: { amount: { how: 'said' } },
        },
        { op: 'entry.create', type: typeId, values: { title: 'Plombier évier', amount: 120 } },
      ],
      note: 'rappeler le syndic',
    });
    expect(wrote.text).toMatch(/^Applied/);
    expect(
      (await call(ada, 'remember', { ops: [{ op: 'app.create', app: { name: 'X' } }] })).text,
    ).toContain('structure goes through shape');

    const found = await call(ada, 'find', { query: 'evier' });
    expect(found.text).toContain('Plombier évier · Maison · Facture');
    const listed = await call(ada, 'find', { type: 'facturette' });
    expect(listed.text).toContain('2 entries of Facture in Moi');
    expect(listed.text).toContain('Montant (amount): 82.40 EUR');

    const counted = await call(ada, 'count', { type: 'Facture', field: 'amount' });
    expect(counted.text).toContain('2 Facture in Moi.');
    expect(counted.text).toContain('Sum of Montant: 202.40 EUR.');
    expect(
      (await call(ada, 'count', { type: 'Facture', field: 'amount', query: 'edf' })).text,
    ).toContain('Sum of Montant: 82.40 EUR.');

    const entry = /EDF janvier · Maison · Facture · entry ([0-9a-f-]{36})/.exec(
      (await call(ada, 'find', { query: 'edf' })).text,
    )![1]!;
    const shown = await call(ada, 'show', { entry });
    expect(shown.text).toContain('- Montant (amount): 82.40 EUR [said]');
    expect(shown.text).toContain('Claude via chat: applied — “facture EDF 82,40 et plombier 120”');

    // A file dropped through the assistant: its original kept, its text read, then linked.
    const up = await call(ada, 'upload', {
      name: 'edf.txt',
      mime: 'text/plain',
      text: 'Facture EDF janvier, total 82,40 EUR',
      app: 'Maison',
    });
    expect(up.text).toMatch(/^Applied/);
    const fileId = /file\.added ([0-9a-f-]{36})/.exec(up.text)![1]!;
    expect(
      (
        await call(ada, 'upload', {
          name: 'copie.txt',
          text: 'Facture EDF janvier, total 82,40 EUR',
        })
      ).text,
    ).toContain('already in Moi');
    await call(ada, 'remember', {
      ops: [{ op: 'entry.update', entry, values: { scan: [{ file: fileId }] } }],
    });
    const file = await call(ada, 'show', { file: fileId });
    expect(file.text).toContain('Used by 1 entry: EDF janvier');
    expect(file.text).toContain('total 82,40 EUR');
  });

  it('lets an assistant list the files no entry uses and read each, to take data over (spec 027)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const dropped = await call(ada, 'upload', {
      space: 'Moi',
      name: 'carnet › contacts.csv',
      mime: 'text/csv',
      text: 'nom;ville\nAmina Diallo;Lyon\n',
    });
    const id = /file\.added ([0-9a-f-]{36})/.exec(dropped.text)![1]!;
    // The map says files wait; the list gives each with its id; show reads it in full.
    expect((await call(ada, 'find', { space: 'Moi' })).text).toMatch(
      /\d+ file\(s\) no entry uses yet: list them with find \{files:"unfiled"\}/,
    );
    const unfiled = await call(ada, 'find', { space: 'Moi', files: 'unfiled' });
    // Its name is its link, ready to be given (spec 056); here Trame keeps the original.
    const link = new RegExp(`\\[carnet › contacts\\.csv\\]\\(\\S+/s/[0-9a-f-]{36}\\?f=${id}\\)`);
    expect(unfiled.text).toMatch(link);
    expect((await call(ada, 'find', { space: 'Moi', query: 'Amina' })).text).toMatch(link);
    expect((await call(ada, 'show', { file: id })).text).toMatch(link);
    expect(unfiled.text).toContain(`0 use(s) · file ${id}`);
    expect((await call(ada, 'show', { file: id })).text).toContain('Amina Diallo;Lyon');
    // Once an entry uses it, it leaves the unfiled list but stays in « all ».
    const made = await call(ada, 'shape', {
      space: 'Moi',
      ops: [
        {
          op: 'type.create',
          type: {
            name: 'Contacts',
            fields: [
              { key: 'title', label: 'Nom', kind: 'text' },
              { key: 'source', label: 'Source', kind: 'file' },
            ],
          },
        },
      ],
    });
    await call(ada, 'decide', { change: changeId(made.text), answer: 'accept' });
    const contacts = /Collection Contacts,.*?id ([0-9a-f-]{36})/.exec(
      (await call(ada, 'find', { space: 'Moi' })).text,
    )![1]!;
    const filed = await call(ada, 'remember', {
      space: 'Moi',
      ops: [
        {
          op: 'entry.create',
          type: contacts,
          values: { title: 'Amina Diallo', source: [{ file: id }] },
          provenance: { title: { how: 'read', from: 'carnet › contacts.csv' } },
        },
      ],
    });
    expect(filed.text).toMatch(/^Applied/);
    expect((await call(ada, 'find', { space: 'Moi', files: 'unfiled' })).text).not.toContain(id);
    expect((await call(ada, 'find', { space: 'Moi', files: 'all' })).text).toContain(id);
  });

  it('tells what waits beside a note, so that an app can be offered (spec 059)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const note = (words: string) => call(ada, 'remember', { space: 'Moi', note: words });
    const before = /(\d+) there now/.exec((await call(ada, 'find')).text)![1]!;
    for (let i = Number(before); i < 2; i++) await note(`Une note ${i}`);
    const third = await note('Lu Germinal, 4 sur 5');
    expect(third.text).toContain('Notes waiting there');
    expect(third.text).toContain('« Lu Germinal, 4 sur 5 »');
    // An entry written in a collection of its own says nothing of the notes.
    const filed = await call(ada, 'remember', {
      space: 'Moi',
      ops: [{ op: 'entry.create', type: 'Contacts', values: { title: 'Noé' } }],
    });
    expect(filed.text).not.toContain('Notes waiting there');
  });

  it('gives whole field definitions, changes only what is sent, places collections, writes without twins (spec 030)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const shape = async (ops: unknown[]) => {
      const made = await call(ada, 'shape', { space: 'Moi', ops });
      if (!/^Applied/.test(made.text))
        await call(ada, 'decide', { change: changeId(made.text), answer: 'accept' });
      return made.text;
    };
    const find = async () => (await call(ada, 'find', { space: 'Moi' })).text;
    const idOf = async (name: string) =>
      new RegExp(`Collection ${name},.*?id ([0-9a-f-]{36})`).exec(await find())![1]!;
    await shape([
      { op: 'app.create', app: { name: 'Suivi' } },
      {
        op: 'type.create',
        appOp: 0,
        type: {
          name: 'Sources',
          description: 'Où chercher',
          fields: [{ key: 'title', label: 'Nom', kind: 'text' }],
        },
      },
    ]);
    const sources = await idOf('Sources');
    await shape([
      {
        op: 'type.create',
        type: {
          name: 'Trouvailles',
          fields: [
            { key: 'title', label: 'Titre', kind: 'text' },
            { key: 'print', label: 'Empreinte', kind: 'text', unique: true },
            {
              key: 'state',
              label: 'État',
              kind: 'choice',
              options: ['neuf', 'vu'],
              colors: { neuf: 'blue' },
            },
            { key: 'source', label: 'Source', kind: 'link', target: sources },
            { key: 'score', label: 'Note', kind: 'number', unit: '/10', decimals: 1 },
            { key: 'double', label: 'Double', kind: 'formula', expr: 'score * 2' },
          ],
        },
      },
    ]);
    const found = await idOf('Trouvailles');
    // C1: every setting, the link's target by name, the description.
    const map = await find();
    expect(map).toContain('About: Où chercher.');
    expect(map).toContain(
      '{"key":"state","label":"État","kind":"choice","colors":{"neuf":"blue"},"options":["neuf","vu"]}',
    );
    expect(map).toContain(`"target":"${sources}","targetName":"Sources"`);
    expect(map).toContain('{"key":"print","label":"Empreinte","kind":"text","unique":true}');
    expect(map).toContain('"expr":"score * 2","computed":true');
    expect(map).toContain('"decimals":1,"unit":"/10"');
    // C2: moving a collection into an app, or renaming it, keeps its fields.
    const appId = /App Suivi \(id ([0-9a-f-]{36})\)/.exec(map)![1]!;
    await shape([{ op: 'type.update', type: found, values: { appId } }]);
    await shape([{ op: 'type.update', type: found, values: { name: 'Pistes' } }]);
    const after = await find();
    expect(after).toMatch(
      new RegExp(`App Suivi[^\n]*\n(  - [^\n]*\n)*  - Collection Pistes, 0 entries, id ${found}`),
    );
    expect(after).toContain('"expr":"score * 2","computed":true');
    expect(after).toContain('"colors":{"neuf":"blue"}');
    // C4: the same print twice updates the first entry; a field that is not unique is refused.
    const write = (values: Record<string, unknown>, match = 'print') =>
      call(ada, 'remember', {
        space: 'Moi',
        ops: [{ op: 'entry.create', type: found, match, values }],
      });
    const first = await write({ title: 'Offre A', print: 'acme dev lyon', score: 6 });
    expect(first.text).toMatch(/entry\.created ([0-9a-f-]{36})/);
    const id = /entry\.created ([0-9a-f-]{36})/.exec(first.text)![1]!;
    const again = await write({ title: 'Offre A (relayée)', print: '  ACME dev Lyon ', score: 8 });
    expect(again.text).toContain(`entry.updated ${id}`);
    const list = (await call(ada, 'find', { space: 'Moi', type: 'Pistes' })).text;
    expect(list.match(/- entry /g)).toHaveLength(1);
    expect(list).toContain('Offre A (relayée)');
    expect((await write({ title: 'X', print: 'y' }, 'title')).text).toContain('match_not_unique');
  });

  it('tells the points of the map worth a look, as the console shows them (spec 031)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const shape = async (ops: unknown[]) => {
      const made = await call(ada, 'shape', { space: 'Moi', ops });
      if (!/^Applied/.test(made.text))
        await call(ada, 'decide', { change: changeId(made.text), answer: 'accept' });
    };
    const find = async () => (await call(ada, 'find', { space: 'Moi' })).text;
    const idOf = async (name: string) =>
      new RegExp(`Collection ${name},.*?id ([0-9a-f-]{36})`).exec(await find())![1]!;
    // Made-up names: an app with one collection, and a collection on its own pointing into it.
    await shape([
      { op: 'app.create', app: { name: 'Atelier' } },
      {
        op: 'type.create',
        appOp: 0,
        type: { name: 'Lieux', fields: [{ key: 'title', label: 'Nom', kind: 'text' }] },
      },
    ]);
    const places = await idOf('Lieux');
    await shape([
      {
        op: 'type.create',
        type: {
          name: 'Frais',
          fields: [
            { key: 'title', label: 'Objet', kind: 'text' },
            { key: 'amount', label: 'Montant', kind: 'money', currency: 'EUR' },
            { key: 'place', label: 'Lieu', kind: 'link', target: places },
            { key: 'due', label: 'Rendre le', kind: 'date', deadline: true },
          ],
        },
      },
    ]);
    const map = await find();
    expect(map).toContain('Worth a look (say it to the person when it helps;');
    expect(map).toContain(
      'Frais is on its own, but its links all reach the app Atelier: it may belong there',
    );
    expect(map).toContain(
      'Frais points to Lieux (field place) with amounts or numbers (Montant), and nothing adds them up there',
    );
    expect(map).toContain('No routine watches the deadline Rendre le of Frais.');
    // Once the structure answers a point, the point goes.
    const fees = await idOf('Frais');
    const appId = /App Atelier \(id ([0-9a-f-]{36})\)/.exec(map)![1]!;
    await shape([
      { op: 'type.update', type: fees, values: { appId } },
      {
        op: 'type.update',
        type: places,
        values: {
          fields: [
            { key: 'title', label: 'Nom', kind: 'text' },
            {
              key: 'spent',
              label: 'Dépensé',
              kind: 'rollup',
              from: { type: fees, link: 'place' },
              op: 'sum',
              of: 'amount',
            },
          ],
        },
      },
    ]);
    const after = await find();
    expect(after).not.toContain('Frais is on its own');
    expect(after).not.toContain('Frais points to Lieux');
    expect(after).toContain('No routine watches the deadline Rendre le of Frais.');
  });

  it('knows templates, people, copies and monthly routines (spec 037, C10)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const shape = async (ops: unknown[]) => {
      const made = await call(ada, 'shape', { space: 'Maison', ops });
      expect(made.text).toMatch(/^(Applied|Proposed)/);
      if (!/^Applied/.test(made.text)) {
        const decided = await call(ada, 'decide', {
          space: 'Maison',
          change: changeId(made.text),
          answer: 'accept',
        });
        expect(decided.text).toMatch(/: applied/);
      }
      return made.text;
    };
    const find = async (args: Json = {}) =>
      (await call(ada, 'find', { space: 'Maison', ...args })).text;
    const idOf = async (name: string) =>
      new RegExp(`Collection ${name},.*?id ([0-9a-f-]{36})`).exec(await find())![1]!;
    expect(await find()).not.toContain('Members (for person fields)');
    await shape([
      {
        op: 'type.create',
        type: {
          name: 'Gardes',
          fields: [
            { key: 'title', label: 'Nom', kind: 'text' },
            { key: 'on', label: 'Le', kind: 'date' },
            { key: 'who', label: 'Qui', kind: 'person', default: 'me' },
          ],
          templates: [
            { key: 'round', name: 'Tour', values: { title: 'Tour {month}', on: 'today+7' } },
          ],
        },
      },
    ]);
    const gardes = await idOf('Gardes');

    // The map names the members and the templates.
    const map = await find();
    expect(map).toContain('Members (for person fields): ');
    expect(map).toContain(`(id ${ids.pia})`);
    expect(map).toContain('"key":"round","name":"Tour"');
    expect(map).not.toMatch(/Members[^\n]*null/);

    // An entry from the template; what is given wins; a member by e-mail.
    const write = (extra: Json) =>
      call(ada, 'remember', {
        space: 'Maison',
        ops: [
          { op: 'entry.create', type: gardes, template: 'round', today: '2031-03-28', ...extra },
        ],
      });
    expect((await write({ values: {} })).text).toMatch(/^Applied/);
    expect((await write({ values: { title: 'Pour Pia', who: 'pia@example.com' } })).text).toMatch(
      /^Applied/,
    );
    const listed = await find({ type: 'Gardes' });
    expect(listed).toContain('2031-04-04');
    expect(listed).toContain('Pour Pia');
    expect(listed).not.toContain(ids.pia!);
    const where = (value: string[]) => ({
      type: 'Gardes',
      where: { rules: [{ field: 'who', op: 'any', value }] },
    });
    expect(await find(where(['me']))).not.toContain('Pour Pia');
    expect(await find(where([ids.pia!]))).toContain('Pour Pia');
    expect((await write({ template: 'nope', values: {} })).text).toContain('template_not_found');
    expect((await write({ values: { who: 'eve@example.com' } })).text).toContain('value_bad_value');

    // The same structure under another name, without the entries.
    await shape([{ op: 'type.copy', type: gardes, name: 'Gardes 2' }]);
    expect(await find()).toMatch(/Collection Gardes 2, 0 entries[^\n]*"key":"round"/);

    // A monthly routine that writes the entry by itself.
    const made = await call(ada, 'schedule', {
      space: 'Maison',
      when: { kind: 'monthly', day: 31, months: [3, 9], hour: 7 },
      what: { kind: 'create', type: gardes, template: 'round' },
      timeZone: 'Europe/Paris',
    });
    expect(made.text).toMatch(/^Applied/);
    expect((await call(ada, 'schedule', { space: 'Maison' })).text).toContain(
      'on day 31 of months 3, 9 at 07:00 (Europe/Paris): write an entry in Gardes from the template round',
    );
  });

  it('filters, sorts, groups and summarizes, or reads a saved view, as the screen does (spec 033)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const shape = async (ops: unknown[]) => {
      const made = await call(ada, 'shape', { space: 'Moi', ops });
      if (!/^Applied/.test(made.text))
        await call(ada, 'decide', { change: changeId(made.text), answer: 'accept' });
    };
    const fields = [
      { key: 'title', label: 'Nom', kind: 'text' },
      { key: 'state', label: 'Étape', kind: 'choice', options: ['A', 'B'] },
      { key: 'cost', label: 'Coût', kind: 'money', currency: 'EUR' },
      { key: 'on', label: 'Le', kind: 'date' },
    ];
    await shape([{ op: 'type.create', type: { name: 'Blocs', fields } }]);
    const blocs = /Collection Blocs,.*?id ([0-9a-f-]{36})/.exec(
      (await call(ada, 'find', { space: 'Moi' })).text,
    )![1]!;
    const entry = (title: string, state: string, cost: string, on: string) => ({
      op: 'entry.create',
      type: blocs,
      values: { title, state, cost, on },
    });
    await call(ada, 'remember', {
      space: 'Moi',
      ops: [
        entry('un', 'B', '0.10', '2031-01-05'),
        entry('deux', 'A', '0.20', '2031-01-20'),
        entry('trois', 'B', '5.00', '2031-02-01'),
      ],
    });
    const base = { space: 'Moi', type: 'Blocs' };
    const where = { rules: [{ field: 'cost', op: 'lt', value: 1 }] };
    const group = [{ field: 'on', by: 'month' }, { field: 'state' }];
    const summary = { cost: 'sum' };

    const counted = (await call(ada, 'count', { ...base, group, summary })).text;
    expect(counted.split('\n')).toEqual([
      '3 Blocs in Moi.',
      'Sum of Coût: 5.30 EUR.',
      '- Le month from 2031-01-01: 2 (Sum of Coût: 0.30 EUR)',
      '  - Étape A: 1 (Sum of Coût: 0.20 EUR)',
      '  - Étape B: 1 (Sum of Coût: 0.10 EUR)',
      '- Le month from 2031-02-01: 1 (Sum of Coût: 5.00 EUR)',
      '  - Étape B: 1 (Sum of Coût: 5.00 EUR)',
    ]);
    const sort = [{ field: 'cost', desc: true }];
    const found = (await call(ada, 'find', { ...base, where, sort })).text;
    expect(found).toContain('2 entries of Blocs in Moi, in the order asked');
    expect(found.indexOf('deux')).toBeLessThan(found.indexOf('un\n'));
    expect(found).not.toContain('trois');

    // The same settings in a saved view give the same figures, by its id alone.
    const tables = { [blocs]: { where: { match: 'all', ...where }, group, summary } };
    await shape([
      { op: 'view.create', view: { name: 'Petits', kind: 'table', typeId: blocs, tables } },
    ]);
    const view = /- Petits \(table, Blocs, id ([0-9a-f-]{36})\)/.exec(
      (await call(ada, 'find', { space: 'Moi' })).text,
    )![1]!;
    const seen = (await call(ada, 'count', { space: 'Moi', view })).text;
    expect(seen).toBe((await call(ada, 'count', { ...base, where, group, summary })).text);
    expect(seen).toContain('2 Blocs in Moi.\nSum of Coût: 0.30 EUR.');
    // A field of what is linked, and a door that may not read the other side (spec 034).
    const more = {
      name: 'Vis',
      fields: [fields[0], { key: 'bloc', label: 'B', kind: 'link', target: blocs }],
    };
    await shape([{ op: 'type.create', type: more }]);
    const vis = /Collection Vis,.*?id ([0-9a-f-]{36})/.exec(
      (await call(ada, 'find', { space: 'Moi' })).text,
    )![1]!;
    const one = /entry ([0-9a-f-]{36})/.exec(
      (await call(ada, 'find', { ...base, query: 'trois' })).text,
    )![1]!;
    await call(ada, 'remember', {
      space: 'Moi',
      ops: [
        { op: 'entry.create', type: vis, values: { title: 'v1', bloc: one } },
        { op: 'entry.create', type: vis, values: { title: 'v2' } },
      ],
    });
    const near = { rules: [{ field: 'bloc.cost', op: 'gte', value: 5 }] };
    const count = async () =>
      (await call(ada, 'count', { space: 'Moi', type: 'Vis', where: near })).text;
    expect(await count()).toBe('1 Vis in Moi.');
    const doors = (await (
      await app.request('/v1/assistants', { headers: console_('ada') })
    ).json()) as Json;
    const claude = doors.assistants.find((a: Json) => a.name === 'Claude').id;
    const set = (rights: unknown) => json(`/v1/assistants/${claude}`, { rights }, console_('ada'));
    await set({ [blocs]: 'none' });
    expect(await count()).toMatch(/^unknown_field: field bloc.cost of Vis\./);
    await set({});
    expect(await count()).toBe('1 Vis in Moi.');

    // What a field cannot give is said, never guessed.
    const wrong = await call(ada, 'count', { ...base, summary: { title: 'sum' } });
    expect([wrong.error, wrong.text]).toEqual([true, 'summary: field title of Blocs.']);
  });

  it('lets an assistant create a rollup and a formula, then read computed values (spec 029, C8)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const typeId = async (name: string) =>
      new RegExp(`Collection ${name},.*?id ([0-9a-f-]{36})`).exec(
        (await call(ada, 'find', { space: 'Moi' })).text,
      )![1]!;
    const shape = async (ops: unknown[]) => {
      const made = await call(ada, 'shape', { space: 'Moi', ops });
      if (!/^Applied/.test(made.text))
        await call(ada, 'decide', { change: changeId(made.text), answer: 'accept' });
    };
    await shape([
      {
        op: 'type.create',
        type: { name: 'Lots', fields: [{ key: 'title', label: 'Nom', kind: 'text' }] },
      },
    ]);
    const lots = await typeId('Lots');
    await shape([
      {
        op: 'type.create',
        type: {
          name: 'Pièces',
          fields: [
            { key: 'title', label: 'Nom', kind: 'text' },
            { key: 'price', label: 'Prix', kind: 'money', decimals: 2 },
            { key: 'qty', label: 'Quantité', kind: 'number' },
            { key: 'lot', label: 'Lot', kind: 'link', target: lots },
            { key: 'cost', label: 'Coût', kind: 'formula', expr: 'price * qty', signed: true },
          ],
        },
      },
    ]);
    const parts = await typeId('Pièces');
    await shape([
      {
        op: 'type.update',
        type: lots,
        values: {
          name: 'Lots',
          fields: [
            { key: 'title', label: 'Nom', kind: 'text' },
            {
              key: 'cost',
              label: 'Coût total',
              kind: 'rollup',
              from: { type: parts, link: 'lot' },
              op: 'sum',
              of: 'price',
            },
          ],
        },
      },
    ]);
    // The map says which fields are computed.
    expect((await call(ada, 'find', { space: 'Moi' })).text).toMatch(
      /\{"key":"cost","label":"Coût total","kind":"rollup"[^}]*\}[^}]*"computed":true\}/,
    );
    // What an entry may hold reads in the map, and a refusal says why (spec 035).
    await shape([
      {
        op: 'type.create',
        type: {
          name: 'Règles',
          fields: [
            { key: 'title', label: 'Nom', kind: 'text' },
            { key: 'n', label: 'Note', kind: 'number', default: 5, atLeast: 0, atMost: 10 },
          ],
        },
        decision: { keepBoth: 'test' },
      },
    ]);
    const ruled = await typeId('Règles');
    expect((await call(ada, 'find', { space: 'Moi' })).text).toMatch(
      /"key":"n","label":"Note","kind":"number","atLeast":0,"atMost":10,"default":5/,
    );
    const write = (values: Json) =>
      call(ada, 'remember', { space: 'Moi', ops: [{ op: 'entry.create', type: ruled, values }] });
    expect((await write({ title: 'x', n: 11 })).text).toMatch(/out_of_bounds.*"atMost":10/);
    const kept = /entry\.created ([0-9a-f-]{36})/.exec((await write({ title: 'x' })).text)![1]!;
    expect((await call(ada, 'show', { entry: kept })).text).toContain('5');
    const lot = /entry\.created ([0-9a-f-]{36})/.exec(
      (
        await call(ada, 'remember', {
          space: 'Moi',
          ops: [{ op: 'entry.create', type: lots, values: { title: 'L1' } }],
        })
      ).text,
    )![1]!;
    await call(ada, 'remember', {
      space: 'Moi',
      ops: [
        { op: 'entry.create', type: parts, values: { title: 'a', price: '2.50', qty: 4, lot } },
        { op: 'entry.create', type: parts, values: { title: 'b', price: '0.10', qty: 3, lot } },
      ],
    });
    const shown = (await call(ada, 'show', { entry: lot })).text;
    expect(shown).toContain('Coût total (cost): 2.60 EUR [computed]');
    expect(shown).toMatch(/Pointing here from Pièces \(lot\), \d+: /);
    const counted = (await call(ada, 'count', { space: 'Moi', type: parts, field: 'cost' })).text;
    expect(counted).toContain('Sum of Coût: 10.30 EUR.');
    // Writing a computed value is refused.
    const refused = await call(ada, 'remember', {
      space: 'Moi',
      ops: [{ op: 'entry.create', type: lots, values: { title: 'L2', cost: '1.00' } }],
    });
    expect(refused.text).toMatch(/value_computed|computed/);
  });

  it('never goes beyond the person, the access given, a pause or a disconnection (C6)', async () => {
    // Pia's assistant sees Pia's spaces only, and her role in Maison is propose.
    const { access_token: pia } = await connect('pia', 'edit', 'ChatGPT');
    const map = await call(pia, 'find');
    expect(map.text).toContain('## Club');
    expect(map.text).toContain('## Maison (shared, your role: propose');
    expect(map.text).not.toContain('## Moi');
    expect((await call(pia, 'find', { space: 'Moi' })).text).toContain('space_not_found');
    const capped = await call(pia, 'remember', { space: 'Maison', note: 'acheter des ampoules' });
    expect(capped.text).toMatch(/^Proposed/);

    // Read only: every write refused with the way to change it.
    const { access_token: reader } = await connect('ada', 'read', 'Lecteur');
    expect(
      (
        await call(reader, 'decide', {
          change: changeId(capped.text),
          space: 'Maison',
          answer: 'accept',
        })
      ).error,
    ).toBe(true);
    const refused = await call(reader, 'remember', { note: 'non' });
    expect(refused).toMatchObject({ error: true });
    expect(refused.text).toContain('may only read');
    expect((await call(reader, 'find')).error).toBe(false);

    // Pause, then disconnect, from the console.
    const listed = (await (
      await app.request('/v1/assistants', { headers: console_('ada') })
    ).json()) as Json;
    expect(listed.url).toBe(`${PUBLIC}/mcp`);
    const lecteur = listed.assistants.find((a: Json) => a.name === 'Lecteur');
    expect(lecteur).toMatchObject({ access: 'read', paused: false });
    await json(`/v1/assistants/${lecteur.id}`, { paused: true }, console_('ada'));
    expect(await call(reader, 'find')).toMatchObject({
      error: true,
      text: 'Lecteur is paused in Trame.',
    });
    await json(`/v1/assistants/${lecteur.id}`, { paused: false, access: 'edit' }, console_('ada'));
    expect((await call(reader, 'remember', { note: 'maintenant oui' })).text).toMatch(/^Applied/);
    expect(
      (await json(`/v1/assistants/${lecteur.id}`, { access: 'all' }, console_('ada'))).status,
    ).toBe(400);
    // Pia cannot touch Ada's assistants.
    expect((await json(`/v1/assistants/${lecteur.id}/revoke`, {}, console_('pia'))).status).toBe(
      404,
    );
    await json(`/v1/assistants/${lecteur.id}/revoke`, {}, console_('ada'));
    expect((await rpc(reader, 'ping')).status).toBe(401);
  });

  it('serves the screens and feeds them, keeping the text (spec 013: C1 to C5)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const list = (await (await rpc(ada, 'resources/list')).json()) as Json;
    expect(list.result.resources.map((r: Json) => r.uri)).toEqual([
      'ui://trame/show',
      'ui://trame/decide',
      'ui://trame/drop',
    ]);
    const read = (await (
      await rpc(ada, 'resources/read', { uri: 'ui://trame/drop' })
    ).json()) as Json;
    const page = read.result.contents[0];
    expect(page.mimeType).toBe('text/html;profile=mcp-app');
    expect(page._meta.ui.csp).toEqual({
      frameDomains: [],
      resourceDomains: [],
      connectDomains: [],
    });
    expect(page.text).not.toMatch(/(src|href)=["']https?:/);
    expect(page.text).toContain('Déposer un fichier');
    expect(page.text).toContain('Drop a file');
    const tools = (await (await rpc(ada, 'tools/list')).json()) as Json;
    const uiOf = (n: string) =>
      tools.result.tools.find((x: Json) => x.name === n)._meta?.ui?.resourceUri;
    expect([uiOf('find'), uiOf('show'), uiOf('decide'), uiOf('upload'), uiOf('remember')]).toEqual([
      'ui://trame/show',
      'ui://trame/show',
      'ui://trame/decide',
      'ui://trame/drop',
      undefined,
    ]);

    // Show: a list, then one record with its provenance and file.
    const listed = await call(ada, 'find', { type: 'Facture' });
    expect(listed.text).toContain('of Facture in Moi');
    expect(listed.screen).toMatchObject({
      screen: 'show',
      kind: 'list',
      title: 'Facture',
      columns: ['Montant'],
    });
    const edf = listed.screen!.rows.find((r: Json) => r.title === 'EDF janvier');
    expect(edf.cells).toEqual([{ kind: 'money', value: { amount: '82.40', currency: 'EUR' } }]);
    expect(edf.link).toMatch(new RegExp(`^${PUBLIC}/s/${spaces.moi}\\?e=`));
    const shown = await call(ada, 'show', { entry: edf.link.split('e=')[1] });
    expect(shown.text).toContain('[said]');
    expect(shown.screen).toMatchObject({
      kind: 'entry',
      title: 'EDF janvier',
      where: 'Maison · Facture',
      files: [{ name: 'edf.txt' }],
    });
    expect(shown.screen!.fields).toContainEqual({
      label: 'Montant',
      kind: 'money',
      value: { amount: '82.40', currency: 'EUR' },
      how: 'said',
    });

    // Decide: the waiting changes, with labels, and who may decide.
    const proposed = await call(ada, 'shape', {
      ops: [{ op: 'app.create', app: { name: 'Voyages' } }],
    });
    const waiting = await call(ada, 'decide', {});
    expect(waiting.text).toContain(changeId(proposed.text));
    expect(waiting.screen).toMatchObject({ screen: 'decide', canDecide: true });
    expect(waiting.screen!.changes).toContainEqual(
      expect.objectContaining({ who: 'Claude', ops: [{ op: 'app.create', label: 'Voyages' }] }),
    );
    const { access_token: pia } = await connect('pia', 'edit', 'ChatGPT');
    expect((await call(pia, 'decide', { space: 'Maison' })).screen).toMatchObject({
      canDecide: false,
    });

    // Drop: without a file, the screen; with one, the file as before.
    const drop = await call(ada, 'upload', { space: 'Moi' });
    expect(drop.error).toBe(false);
    expect(drop.text).toContain('call upload with its name and content');
    expect(drop.screen).toMatchObject({ screen: 'drop', space: { name: 'Moi' } });
    expect(drop.screen!.apps.map((a: Json) => a.name)).toContain('Maison');
    const sent = await call(ada, 'upload', {
      space: 'Moi',
      name: 'billet.txt',
      mime: 'text/plain',
      base64: Buffer.from('Billet de train Lyon').toString('base64'),
    });
    expect(sent.text).toMatch(/^Applied/);
  });

  it('shows every kind of value in the chat, and views in their own order (spec 040)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const apply = async (ops: unknown[]) => {
      const sent = await call(ada, 'shape', { space: 'Moi', large: true, ops });
      if (!/^Applied/.test(sent.text))
        await call(ada, 'decide', { space: 'Moi', change: changeId(sent.text), answer: 'accept' });
      return withSystem(
        db,
        async (c) =>
          (
            await c.query<{ id: string; name: string }>(
              'select id, name from types where space_id = $1',
              [spaces.moi],
            )
          ).rows,
      );
    };
    const named = (types: { name: string; id: string }[], name: string) =>
      types.find((t) => t.name === name)!.id;
    const title = { key: 'title', label: 'Nom', kind: 'text' };
    let types = await apply([
      {
        op: 'type.create',
        type: { name: 'Chantier 040', fields: [title] },
        decision: { keepBoth: 'essai' },
      },
    ]);
    const site = named(types, 'Chantier 040');
    types = await apply([
      {
        op: 'type.create',
        decision: { keepBoth: 'essai' },
        type: {
          name: 'Étape 040',
          fields: [
            title,
            { key: 'site', label: 'Chantier', kind: 'link', target: site },
            { key: 'cost', label: 'Coût', kind: 'money', currency: 'EUR' },
            { key: 'on', label: 'Le', kind: 'date', time: true, end: true },
            { key: 'done', label: 'Fait', kind: 'checkbox' },
            { key: 'state', label: 'État', kind: 'choice', options: ['prévu', 'fini'] },
          ],
        },
      },
    ]);
    const step = named(types, 'Étape 040');
    await apply([
      {
        op: 'type.update',
        type: site,
        values: {
          fields: [
            title,
            {
              key: 'n',
              label: 'Étapes',
              kind: 'rollup',
              from: { type: step, link: 'site' },
              op: 'count',
            },
            {
              key: 'sum',
              label: 'Total',
              kind: 'rollup',
              from: { type: step, link: 'site' },
              op: 'sum',
              of: 'cost',
            },
            {
              key: 'last',
              label: 'Dernière',
              kind: 'rollup',
              from: { type: step, link: 'site' },
              op: 'max',
              of: 'on',
            },
            { key: 'big', label: 'Plusieurs', kind: 'formula', expr: 'n > 1' },
          ],
        },
      },
      ...['En colonnes:kanban', 'Au calendrier:calendar'].map((v) => ({
        op: 'view.create',
        view: { typeId: step, name: v.split(':')[0], kind: v.split(':')[1] },
      })),
    ]);
    const made = await call(ada, 'remember', {
      space: 'Moi',
      ops: [{ op: 'entry.create', type: site, values: { title: 'Cuisine' } }],
    });
    expect(made.text).toMatch(/^Applied/);
    const kitchen = (
      await call(ada, 'find', { space: 'Moi', type: site })
    ).screen!.rows[0].link.split('e=')[1];
    await call(ada, 'remember', {
      space: 'Moi',
      ops: [
        {
          op: 'entry.create',
          type: step,
          values: {
            title: 'Pose',
            site: kitchen,
            cost: '120.50',
            state: 'prévu',
            on: '2027-03-02T09:00/2027-03-02T11:30',
          },
        },
        {
          op: 'entry.create',
          type: step,
          values: { title: 'Devis', site: kitchen, cost: '10', state: 'fini', done: true },
        },
      ],
    });
    // Computed values come as what they are (C1), and say so (C4).
    const shown = await call(ada, 'show', { space: 'Moi', entry: kitchen });
    const field = (label: string) => shown.screen!.fields.find((f: Json) => f.label === label);
    expect(field('Total')).toEqual({
      label: 'Total',
      kind: 'money',
      value: { amount: '130.50', currency: 'EUR' },
      how: 'computed',
    });
    expect(field('Étapes')).toMatchObject({ kind: 'number', value: 2 });
    expect(field('Dernière')).toMatchObject({ kind: 'date' });
    expect(field('Plusieurs')).toMatchObject({ kind: 'checkbox', value: true });
    // The entries pointing here, to tick and to add from the chat (spec 041, C7, C8).
    expect(shown.text).toMatch(/Devis \S+ \(done\)/);
    const [linked] = shown.screen!.linked;
    expect(linked).toMatchObject({
      type: step,
      key: 'site',
      multiple: false,
      box: 'done',
      canWrite: true,
      total: 2,
      counts: true,
    });
    expect(Object.fromEntries(linked.entries.map((e: Json) => [e.title, e.done]))).toEqual({
      Pose: false,
      Devis: true,
    });
    const added = await call(ada, 'remember', {
      space: 'Moi',
      ops: [{ op: 'entry.create', type: step, values: { title: 'Peinture', site: kitchen } }],
    });
    expect(added.screen).toMatchObject({ state: 'applied', ids: [expect.any(String)] });
    await call(ada, 'remember', {
      space: 'Moi',
      ops: [{ op: 'entry.delete', entry: added.screen!.ids[0] }],
    });
    // A view in columns comes by stage, a calendar by day, the undated last (C6); links by name (C3).
    const board = (await call(ada, 'find', { space: 'Moi', view: 'En colonnes' })).screen!;
    expect(board.rows.map((r: Json) => [r.title, r.group.value])).toEqual([
      ['Pose', 'prévu'],
      ['Devis', 'fini'],
    ]);
    expect(board.rows[0].cells[0]).toEqual({ kind: 'link', value: ['Cuisine'] });
    const dated = (await call(ada, 'find', { space: 'Moi', view: 'Au calendrier' })).screen!;
    expect(dated.rows.map((r: Json) => r.group)).toEqual([
      { kind: 'date', value: '2027-03-02' },
      { kind: 'date', value: null },
    ]);
    // Whatever may wait for a decision has a name in both languages, today and later (C5).
    for (const locale of ['fr', 'en'] as const)
      for (const o of Operation.options)
        expect(messages[locale], o.shape.op.value).toHaveProperty(
          `screen_op_${o.shape.op.value.replace('.', '_')}`,
        );
    for (const locale of ['fr', 'en'] as const)
      for (const how of ['said', 'read', 'deduced', 'confirmed', 'computed'])
        expect(messages[locale]).toHaveProperty(`screen_how_${how}`);
  });

  it('draws a chart on demand or a saved one, with the figures in words (spec 042, C10)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const shape = async (ops: unknown[]) => {
      const sent = await call(ada, 'shape', { space: 'Moi', ops });
      if (!/^Applied/.test(sent.text))
        await call(ada, 'decide', { space: 'Moi', change: changeId(sent.text), answer: 'accept' });
    };
    await shape([
      {
        op: 'type.create',
        type: {
          name: 'Achat 042',
          fields: [
            { key: 'title', label: 'Nom', kind: 'text' },
            { key: 'cost', label: 'Prix', kind: 'money', currency: 'EUR' },
            { key: 'kind', label: 'Rayon', kind: 'choice', options: ['fruits', 'pain'] },
          ],
        },
      },
    ]);
    const type = (
      await withSystem(db, (c) =>
        c.query<{ id: string }>(`select id from types where name = 'Achat 042'`),
      )
    ).rows[0]!.id;
    await call(ada, 'remember', {
      space: 'Moi',
      ops: [
        ['a', '1.10', 'fruits'],
        ['b', '2.20', 'fruits'],
        ['c', '4', 'pain'],
      ].map(([title, cost, kind]) => ({
        op: 'entry.create',
        type,
        values: { title, cost, kind },
      })),
    });
    const bars = await call(ada, 'find', {
      space: 'Moi',
      type: 'Achat 042',
      chart: { form: 'bars', by: { field: 'kind' } },
    });
    expect(bars.text).toMatch(/pain: 4[.,]00 EUR/);
    expect(bars.screen).toMatchObject({ kind: 'charts' });
    expect(bars.screen!.charts[0].points.map((p: Json) => [p.label.value, p.n])).toEqual([
      ['pain', 4],
      ['fruits', 3.3],
    ]);
    // What the view keeps is what the chart draws (C7).
    const kept = await call(ada, 'find', {
      space: 'Moi',
      type: 'Achat 042',
      chart: { form: 'figure' },
      where: { rules: [{ field: 'kind', op: 'any', value: ['fruits'] }] },
    });
    expect(kept.screen!.charts[0]).toMatchObject({
      total: { kind: 'money', value: { amount: '3.30', currency: 'EUR' } },
      count: 2,
    });
    const refused = await call(ada, 'find', {
      space: 'Moi',
      type: 'Achat 042',
      chart: { form: 'line' },
    });
    expect(refused.text).toMatch(/chart_by/);
    await shape([
      {
        op: 'view.create',
        view: {
          typeId: type,
          name: 'Où va l’argent',
          kind: 'chart',
          layout: {
            chart: {
              type,
              form: 'bars',
              measure: { op: 'sum', field: 'cost' },
              by: { field: 'kind' },
            },
          },
        },
      },
    ]);
    const saved = await call(ada, 'find', { space: 'Moi', view: 'Où va l’argent' });
    expect(saved.screen).toMatchObject({ kind: 'charts', title: 'Où va l’argent' });
    expect(saved.screen!.charts[0].points).toEqual(bars.screen!.charts[0].points);
    // A dashboard of cards with their own settings: written, then read with the same figures (spec 088).
    const chart = {
      type,
      form: 'bars',
      measure: { op: 'sum', field: 'cost' },
      by: { field: 'kind' },
    };
    await shape([
      {
        op: 'view.create',
        view: {
          typeId: type,
          name: 'Bord 088',
          kind: 'overview',
          layout: {
            period: '3m',
            blocks: [
              { chart: { type, form: 'figure', measure: { op: 'count' } }, size: 's' },
              { chart, name: 'Rayons', size: 'm' },
              { list: { type, order: 'latest' }, name: 'Vus hier', size: 'm' },
            ],
          },
        },
      },
    ]);
    const board = await call(ada, 'find', { space: 'Moi', view: 'Bord 088' });
    expect(board.screen!.charts).toHaveLength(2);
    expect(board.screen!.charts[1].points).toEqual(bars.screen!.charts[0].points);
    expect(board.text).toMatch(/Vus hier, the latest \(3\): [abc]; [abc]; [abc]/);
    const broken = await call(ada, 'shape', {
      space: 'Moi',
      ops: [
        {
          op: 'view.create',
          view: {
            typeId: type,
            name: 'Cassé',
            kind: 'overview',
            layout: { blocks: [{ list: { type, order: 'coming' }, size: 'm' }] },
          },
        },
      ],
    });
    expect(broken.text).toMatch(/list_date/);
  });

  it('reads a tracker as its week, and ticks it (spec 043, C8)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const shape = async (ops: unknown[]) => {
      const sent = await call(ada, 'shape', { space: 'Moi', ops });
      if (!/^Applied/.test(sent.text))
        await call(ada, 'decide', { space: 'Moi', change: changeId(sent.text), answer: 'accept' });
    };
    const typeId = async (name: string) =>
      (
        await withSystem(db, (c) =>
          c.query<{ id: string }>(`select id from types where name = $1`, [name]),
        )
      ).rows[0]!.id;
    const title = { key: 'title', label: 'Nom', kind: 'text' };
    await shape([
      {
        op: 'type.create',
        type: {
          name: 'Gestes 043',
          fields: [title, { key: 'week', label: 'Par semaine', kind: 'number' }],
        },
      },
    ]);
    const rows = await typeId('Gestes 043');
    await shape([
      {
        op: 'type.create',
        type: {
          name: 'Journal 043',
          fields: [
            title,
            { key: 'what', label: 'Geste', kind: 'link', target: rows },
            { key: 'day', label: 'Jour', kind: 'date' },
            { key: 'min', label: 'Minutes', kind: 'number' },
          ],
        },
      },
    ]);
    const log = await typeId('Journal 043');
    const track = { type: log, row: 'what', date: 'day', amount: 'min', perWeek: 'week' };
    await shape([
      {
        op: 'view.create',
        view: { typeId: rows, name: 'Semaine 043', kind: 'tracker', layout: { track } },
      },
    ]);
    await call(ada, 'remember', {
      space: 'Moi',
      ops: [{ op: 'entry.create', type: rows, values: { title: 'Lire', week: 3 } }],
    });
    const first = (await call(ada, 'find', { space: 'Moi', view: 'Semaine 043' })).screen!;
    expect(first).toMatchObject({ kind: 'tracker', canWrite: true, row: 'what' });
    expect(first.rows).toMatchObject([{ title: 'Lire', perWeek: 3, count: 0 }]);
    // What the screen sends when a box is touched.
    await call(ada, 'remember', {
      space: 'Moi',
      ops: [
        {
          op: 'entry.create',
          type: first.type,
          values: {
            ...first.tick,
            title: 'Lire',
            [first.row]: first.rows[0].value,
            [first.date]: first.today,
            [first.amount.key]: 20,
          },
        },
      ],
    });
    const then = await call(ada, 'find', { space: 'Moi', view: 'Semaine 043' });
    expect(then.text).toMatch(/Lire \(.*\): 1 of 3 day\(s\), on \d{4}-\d\d-\d\d \(20\)/);
    expect(then.screen!.rows[0].cells[then.screen!.days.indexOf(first.today)]).toEqual({
      done: true,
      planned: false,
      amount: 20,
    });
    const wrong = await call(ada, 'shape', {
      space: 'Moi',
      ops: [
        {
          op: 'view.create',
          view: {
            typeId: rows,
            name: 'X',
            kind: 'tracker',
            layout: { track: { ...track, amount: 'day' } },
          },
        },
      ],
    });
    expect(wrong.text).toMatch(/track_amount|invalid_layout/);
  });

  it('087 A10, A12: sets the fields a view shows and shows the same ones; a place is written and found', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const shape = async (ops: unknown[]) => {
      const sent = await call(ada, 'shape', { space: 'Moi', ops });
      if (!/^Applied/.test(sent.text))
        await call(ada, 'decide', { space: 'Moi', change: changeId(sent.text), answer: 'accept' });
    };
    const text = (key: string, label: string, format?: string) => ({
      key,
      label,
      kind: 'text',
      ...(format ? { format } : {}),
    });
    const fields = [
      text('title', 'Titre'),
      text('a', 'Un'),
      text('b', 'Deux'),
      text('site', 'Site', 'url'),
      text('at', 'Adresse', 'place'),
    ];
    await shape([{ op: 'type.create', type: { name: 'Fiches 087', fields } }]);
    const type = (
      await withSystem(db, (c) =>
        c.query<{ id: string }>(`select id from types where name = 'Fiches 087'`),
      )
    ).rows[0]!.id;
    const tables = { [type]: { columns: ['at', 'site'], cover: 'site' } };
    await shape([
      { op: 'view.create', view: { typeId: type, name: 'Cartes 087', kind: 'gallery', tables } },
    ]);
    await call(ada, 'remember', {
      space: 'Moi',
      ops: ['10 rue de Rivoli, Paris', '3 quai Perrache, Lyon'].map((at, i) => ({
        op: 'entry.create',
        type,
        values: { title: `F${i}`, a: 'x', b: 'y', at },
      })),
    });
    const find = (more: object) => call(ada, 'find', { space: 'Moi', ...more });
    expect((await find({ view: 'Cartes 087' })).screen).toMatchObject({
      total: 2,
      columns: ['Adresse', 'Site'],
    });
    expect((await find({ type })).screen).toMatchObject({
      columns: ['Un', 'Deux', 'Site', 'Adresse'],
    });
    const where = { rules: [{ field: 'at', op: 'contains', value: 'lyon' }] };
    expect((await find({ type, where })).screen).toMatchObject({ total: 1 });
    const wrong = await call(ada, 'shape', {
      space: 'Moi',
      ops: [
        {
          op: 'view.create',
          view: { typeId: type, name: 'X', kind: 'gallery', tables: { [type]: { cover: 'a' } } },
        },
      ],
    });
    expect(wrong.text).toMatch(/cover/);
  });

  it('reads a feed and a timeline, and ticks what was read (spec 044, C6, C7)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const shape = async (ops: unknown[]) => {
      const sent = await call(ada, 'shape', { space: 'Moi', ops });
      if (!/^Applied/.test(sent.text))
        await call(ada, 'decide', { space: 'Moi', change: changeId(sent.text), answer: 'accept' });
    };
    await shape([
      {
        op: 'type.create',
        type: {
          name: 'Lectures 044',
          fields: [
            { key: 'title', label: 'Titre', kind: 'text' },
            { key: 'body', label: 'Texte', kind: 'text', long: true },
            { key: 'src', label: 'Source', kind: 'text', format: 'url' },
            { key: 'read', label: 'Lu', kind: 'checkbox' },
            { key: 'from', label: 'Du', kind: 'date' },
            { key: 'to', label: 'Au', kind: 'date' },
          ],
        },
      },
    ]);
    const type = (
      await withSystem(db, (c) =>
        c.query<{ id: string }>(`select id from types where name = 'Lectures 044'`),
      )
    ).rows[0]!.id;
    const view = (name: string, kind: string, layout = {}) => ({
      op: 'view.create',
      view: { typeId: type, name, kind, layout },
    });
    await shape([view('À lire 044', 'feed')]);
    await shape([view('Frise 044', 'timeline')]);
    const make = (title: string, values: object) => ({
      op: 'entry.create',
      type,
      values: { title, ...values },
    });
    await call(ada, 'remember', {
      space: 'Moi',
      ops: [
        make('Un', { body: '# Tout\n\nLe texte entier.', src: 'https://exemple.org/un' }),
        make('Deux', { body: 'Autre', read: true, from: '2026-03-02', to: '2026-03-09' }),
      ],
    });
    const find = (name: string) => call(ada, 'find', { space: 'Moi', view: name });
    const feed = await find('À lire 044');
    expect(feed.text).toMatch(/1 left to read of 2/);
    expect(feed.text).toContain('Le texte entier.');
    expect(feed.screen).toMatchObject({ kind: 'feed', total: 1 });
    const card = feed.screen!.cards[0];
    expect(card).toMatchObject({
      title: 'Un',
      source: 'https://exemple.org/un',
      tick: { key: 'read', label: 'Lu', value: true },
    });
    // What the screen sends when « Lu » is touched.
    await call(ada, 'remember', {
      space: 'Moi',
      ops: [{ op: 'entry.update', entry: card.id, values: { [card.tick.key]: card.tick.value } }],
    });
    expect((await find('À lire 044')).screen).toMatchObject({ total: 0, cards: [] });
    const line = await find('Frise 044');
    expect(line.text).toMatch(/1 over time, 1 without a date/);
    expect(line.text).toMatch(/Deux · 2026-03-02 to 2026-03-09 · done/);
    expect(line.screen!.bars[0]).toMatchObject({ from: '2026-03-02', to: '2026-03-09', left: 0 });
    const wrong = await call(ada, 'shape', {
      space: 'Moi',
      ops: [view('X', 'timeline', { spans: { [type]: { start: 'body' } } })],
    });
    expect(wrong.text).toMatch(/span_date|invalid_layout/);
  });

  it('reads a tree, and refuses a loop in it (spec 045, C5, C7)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const shape = async (ops: unknown[]) => {
      const sent = await call(ada, 'shape', { space: 'Moi', ops });
      if (!/^Applied/.test(sent.text))
        await call(ada, 'decide', { space: 'Moi', change: changeId(sent.text), answer: 'accept' });
    };
    const fields = [
      { key: 'title', label: 'Titre', kind: 'text' },
      { key: 'ok', label: 'Fait', kind: 'checkbox' },
    ];
    await shape([{ op: 'type.create', type: { name: 'Parties 045', fields } }]);
    const idOf = async (from: string, column: string, name: string) =>
      (
        await withSystem(db, (c) =>
          c.query<{ id: string }>(`select id from ${from} where ${column} = $1`, [name]),
        )
      ).rows[0]!.id;
    const type = await idOf('types', 'name', 'Parties 045');
    const up = { key: 'up', label: 'Fait partie de', kind: 'link', target: type };
    await shape([{ op: 'type.update', type, values: { fields: [...fields, up] } }]);
    const send = (ops: unknown[]) => call(ada, 'remember', { space: 'Moi', ops });
    const make = async (title: string, values = {}) => {
      await send([{ op: 'entry.create', type, values: { title, ...values } }]);
      return idOf('entries', `values ->> 'title'`, title);
    };
    const a = await make('Tout 045');
    const b = await make('Partie 045', { up: a, ok: true });
    const c = await make('Détail 045', { up: b });
    const hold = (entry: string, above: string) =>
      send([{ op: 'entry.update', entry, values: { up: above } }]);
    // An ordinary link may turn back on itself: the entries are friends, not parts.
    expect((await hold(a, c)).text).toMatch(/^Applied/);
    await send([{ op: 'entry.update', entry: a, values: { up: null } }]);
    const wrong = await call(ada, 'shape', {
      space: 'Moi',
      ops: [
        {
          op: 'view.create',
          view: { typeId: type, name: 'X', kind: 'tree', layout: { tree: { type, link: 'ok' } } },
        },
      ],
    });
    expect(wrong.text).toMatch(/tree_link|invalid_layout/);
    await shape([
      {
        op: 'view.create',
        view: {
          typeId: type,
          name: 'Arbre 045',
          kind: 'tree',
          layout: { tree: { type, link: 'up' } },
        },
      },
    ]);
    expect((await hold(a, c)).text).toMatch(/value_link_loop/);
    expect((await hold(a, a)).text).toMatch(/value_link_loop/);
    expect((await hold(c, a)).text).toMatch(/^Applied/);
    await hold(c, b);
    const seen = await call(ada, 'find', { space: 'Moi', view: 'Arbre 045' });
    expect(seen.text).toMatch(
      /- Tout 045 · 1 of 1 done.*\n {2}- Partie 045 · done · 0 of 1 done.*\n {4}- Détail 045 /,
    );
    expect(seen.screen).toMatchObject({
      kind: 'tree',
      total: 3,
      box: { key: 'ok', label: 'Fait' },
    });
    expect(seen.screen!.rows.map((r: { depth: number }) => r.depth)).toEqual([0, 1, 2]);
  });

  it('schedules routines, and says what they left in the chat (spec 014)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    expect((await call(ada, 'schedule', { space: 'Moi' })).text).toContain('No routine in Moi');
    const made = await call(ada, 'schedule', {
      space: 'Moi',
      said: 'rappelle-moi chaque matin de boire de l’eau',
      when: { kind: 'daily', hour: 8 },
      what: { kind: 'remind', text: 'Boire de l’eau' },
      timeZone: 'Europe/Paris',
    });
    expect(made.text).toMatch(/^Applied/);
    // Said nothing of where: by e-mail. The chat would reach nobody; a device must exist (spec 038).
    const remind = { when: { kind: 'daily', hour: 9 }, what: { kind: 'remind', text: 'Lever' } };
    expect(
      (await call(ada, 'schedule', { space: 'Moi', ...remind, where: 'chat' })).text,
    ).toContain('reminder_in_chat');
    const onDevice = await call(ada, 'schedule', { space: 'Moi', ...remind, where: 'device' });
    expect(onDevice.text).toMatch(/^Applied/);
    expect(onDevice.text).toContain('No device receives reminders yet');
    // Several ways at once (spec 079, W11): given as a list, read back as said.
    const both = await call(ada, 'schedule', {
      space: 'Moi',
      ...remind,
      where: ['email', 'device'],
    });
    expect(both.text).toContain('by e-mail and on their devices');
    expect(both.text).toContain('reaches nobody that way');
    expect((await call(ada, 'schedule', { space: 'Moi' })).text).toContain(
      'by e-mail and on their devices',
    );
    // A skill (spec 024): written through shape (a structure change, so proposed), read with skill.
    expect((await call(ada, 'skill', { space: 'Moi' })).text).toContain('(Trame’s own)');
    const shaped = await call(ada, 'shape', {
      space: 'Moi',
      ops: [
        {
          op: 'skill.create',
          skill: {
            name: 'Bilan',
            description: 'Le vendredi.',
            body: '## Étapes\n1. Lire',
            category: 'Travail',
          },
        },
      ],
    });
    expect(shaped.text).toMatch(/^Proposed/);
    const waiting = /change ([0-9a-f-]{36})/.exec(shaped.text)![1]!;
    expect(
      (await call(ada, 'decide', { space: 'Moi', change: waiting, answer: 'accept' })).text,
    ).toBe(`Change ${waiting}: applied.`);
    expect((await call(ada, 'find')).text).toContain('- Bilan: Le vendredi. [Travail] (id ');
    const read = await call(ada, 'skill', { space: 'Moi', skill: 'bilan' });
    expect(read.text).toContain('## Étapes\n1. Lire');
    expect((await call(ada, 'skill', { space: 'Moi', skill: 'autre' })).text).toContain(
      'Skill not found',
    );
    const listed = await call(ada, 'schedule', { space: 'Moi' });
    expect(listed.text).toContain(
      'every day at 08:00 (Europe/Paris): remind “Boire de l’eau”, by e-mail; next',
    );
    expect(listed.text).toContain('remind “Lever”, on their devices; next');
    const ids_ = [...listed.text.matchAll(/id ([0-9a-f-]{36})$/gm)].map((m) => m[1]!);
    for (const routine of ids_)
      await call(ada, 'schedule', { space: 'Moi', routine, remove: true });
    const skill = /- Bilan: Le vendredi\. \[Travail\] \(id ([0-9a-f-]{36})\)/.exec(
      (await call(ada, 'find')).text,
    )![1]!;
    await call(ada, 'schedule', {
      space: 'Moi',
      when: { kind: 'daily', hour: 8 },
      what: { kind: 'skill', skill },
    });
    const following = await call(ada, 'schedule', { space: 'Moi' });
    expect(following.text).toContain(`follow the skill ${skill}, by chat`);
    const id = /id ([0-9a-f-]{36})$/m.exec(following.text)![1]!;
    expect(
      (await call(ada, 'schedule', { space: 'Moi', when: { kind: 'daily', hour: 25 } })).text,
    ).toContain('Refused: invalid_change {"path":"ops.0.routine.when.hour"}');

    // When it has run, the next map starts with it, once.
    await withSystem(db, (c) =>
      c.query("update routines set next_run_at = now() - interval '1 minute'"),
    );
    await runDue(db, { mailer: { send: async () => {} }, publicUrl: PUBLIC });
    const map = await call(ada, 'find');
    expect(
      map.text.startsWith(
        '# From the person’s routines (tell them this first)\n[Moi] C’est l’heure de la compétence « Bilan »',
      ),
    ).toBe(true);
    expect((await call(ada, 'find')).text).not.toContain('From the person’s routines');

    // Pause, then remove.
    expect(
      (await call(ada, 'schedule', { space: 'Moi', routine: id, values: { paused: true } })).text,
    ).toMatch(/^Applied/);
    expect((await call(ada, 'schedule', { space: 'Moi' })).text).toContain('; paused');
    expect((await call(ada, 'schedule', { space: 'Moi', routine: id, remove: true })).text).toMatch(
      /^Applied/,
    );
    expect((await call(ada, 'schedule', { space: 'Moi' })).text).toContain('No routine in Moi');
  });

  it('limits an assistant app by app, never beyond its general access (spec 016, C8)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Gemini');
    const map = await call(ada, 'find', { space: 'Moi' });
    const appId = /App Maison \(id ([0-9a-f-]{36})\)/.exec(map.text)![1]!;
    const typeId = /Collection Facture .*?id ([0-9a-f-]{36})/.exec(map.text)![1]!;
    const listed = (await (
      await app.request('/v1/assistants', { headers: console_('ada') })
    ).json()) as Json;
    const grant = listed.assistants.find((a: Json) => a.name === 'Gemini');
    expect(grant.rights).toEqual({});
    const set = (rights: unknown) =>
      json(`/v1/assistants/${grant.id}`, { rights }, console_('ada'));
    expect((await set({ [appId]: 'admin' })).status).toBe(400);
    expect((await set({ [appId]: 'read' })).status).toBe(200);
    expect((await call(ada, 'find', { space: 'Moi' })).text).toContain('you may: read');
    const refused = await call(ada, 'remember', {
      space: 'Moi',
      ops: [{ op: 'entry.create', type: typeId, values: { title: 'Gaz' } }],
    });
    expect(refused.text).toContain('Gemini may only read there');
    // Notes stay with the general access.
    expect((await call(ada, 'remember', { space: 'Moi', note: 'idée' })).text).toMatch(/^Applied/);
    // « Propose » is no longer a right (spec 039, C5).
    expect((await set({ [appId]: 'propose' })).status).toBe(400);
    await set({ [appId]: 'none' });
    expect((await call(ada, 'find', { space: 'Moi' })).text).not.toContain('Collection Facture');
    expect((await call(ada, 'count', { space: 'Moi', type: 'Facture' })).error).toBe(true);
    // A collection on its own gets its own right, like an app (spec 021, C7).
    const notesId = /Quick notes land in the collection Notes \(id ([0-9a-f-]{36})\)/.exec(
      map.text,
    )![1]!;
    await set({ [appId]: 'none', [notesId]: 'read' });
    expect((await call(ada, 'remember', { space: 'Moi', note: 'encore' })).text).toContain(
      'Gemini may only read there',
    );
    await set({ [notesId]: 'none' });
    expect((await call(ada, 'find', { space: 'Moi' })).text).not.toContain('- Collection Notes');
    await set({});
  });

  it('lets an assistant read quick notes in full and sort them by moving them (spec 021, C8)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    const kept = await call(ada, 'remember', {
      space: 'Moi',
      note: 'Facture gaz de décembre, 64,10 EUR, à payer avant le 10 janvier',
    });
    expect(kept.text).toMatch(/^Applied/);
    // The map says where quick notes land and how to sort them.
    const map = await call(ada, 'find', { space: 'Moi' });
    expect(map.text).toMatch(
      /Quick notes land in the collection Notes \(id [0-9a-f-]{36}\): \d+ there now/,
    );
    expect(map.text).toContain('entry.move');
    const facture = /Collection Facture .*?id ([0-9a-f-]{36})/.exec(map.text)![1]!;
    // Reading the collection gives each entry's id and its whole text.
    const notes = await call(ada, 'find', { space: 'Moi', type: 'Notes' });
    expect(notes.text).toContain(
      'Texte (text): Facture gaz de décembre, 64,10 EUR, à payer avant le 10 janvier',
    );
    const id = /- entry ([0-9a-f-]{36}) · [^\n]*\n {2}Texte \(text\): Facture gaz/.exec(
      notes.text,
    )![1]!;
    // Sorting it: one move with the values the assistant read, same id, undoable.
    const moved = await call(ada, 'remember', {
      space: 'Moi',
      said: 'range mes notes',
      ops: [
        {
          op: 'entry.move',
          entry: id,
          type: facture,
          values: { title: 'Gaz décembre', amount: { amount: '64.10', currency: 'EUR' } },
          provenance: { amount: { how: 'read', from: 'note' } },
        },
      ],
    });
    expect(moved.text).toMatch(/^Applied/);
    const shown = await call(ada, 'show', { space: 'Moi', entry: id });
    expect(shown.text).toContain('Gaz décembre · Maison · Facture');
    expect(shown.text).toContain('Montant (amount): 64.10 EUR [read: note]');
    expect((await call(ada, 'find', { space: 'Moi', type: 'Notes' })).text).not.toContain(id);
  });

  it('says what others share with the person, in the map and beside a search (spec 086, P11)', async () => {
    const { access_token: ada } = await connect('ada', 'edit', 'Claude');
    expect((await call(ada, 'find', {})).text).not.toContain('Shared with them');
    shared = [{ id: 'share-1', kind: 'app', name: 'Atelier', from: 'Pia', right: 'read' }];
    for (const args of [{}, { query: 'introuvable' }, { query: 'introuvable', space: 'all' }]) {
      const said = (await call(ada, 'find', args)).text;
      expect(said).toContain('- "Atelier" (app, from "Pia", they may only read), share share-1');
      expect(said.split('Shared with them').length).toBe(2);
    }
    shared = [];
  });
});
