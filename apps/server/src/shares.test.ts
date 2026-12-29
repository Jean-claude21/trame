import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Hono } from 'hono';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createLogger,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountsRoutes } from '@trame/accounts';
import { SPACES_MIGRATIONS, spacesRoutes } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS, structureRoutes } from '@trame/structure';
import { ENTRIES_MIGRATIONS, entriesRoutes, submitChange } from '@trame/entries';
import { FILES_MIGRATIONS, filesRoutes, type LocalStore } from '@trame/files';
import { ROUTINES_MIGRATIONS, routinesRoutes } from '@trame/routines';
import { ACCESS_MIGRATIONS, accessRoutes } from '@trame/access';
import { PREVIEWS_MIGRATIONS, previewsRoutes } from '@trame/previews';
import { SHARES_MIGRATIONS, sharesRoutes } from '@trame/shares';
import { createApp } from './app.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('a part of a space, shared (spec 086)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let space = '';
  const mails: { to: string; subject: string; text: string }[] = [];
  const pages: string[] = [];
  const kept = new Map<string, Uint8Array>();
  const local: LocalStore = {
    put: async ({ name, bytes }) => {
      const ref = `${name}-${kept.size}`;
      kept.set(ref, bytes);
      return { ref, link: '' };
    },
    get: async (ref) => kept.get(ref) ?? null,
  };
  const id: Record<string, string> = {};
  const who: Record<string, string> = {};

  const raw = (as: string, method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { 'content-type': 'application/json', origin: PUBLIC, cookie: who[as] ?? '' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const ask = async (as: string, method: string, path: string, body?: unknown) => {
    const r = await raw(as, method, path, body);
    const text = await r.text();
    return { status: r.status, text, body: (text ? JSON.parse(text) : {}) as Json };
  };
  const change = async (ops: unknown[], as = 'ada') => {
    const r = await ask(as, 'POST', `/v1/spaces/${space}/changes`, { ops });
    expect(r.status, r.text).toBe(201);
    return r.body;
  };
  const make = async (type: string, values: Json) =>
    (await change([{ op: 'entry.create', type, values }])).effects[0].id as string;
  const signUp = async (name: string) => {
    const r = await app.request('/auth/sign-up', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: PUBLIC },
      body: JSON.stringify({
        email: `${name}@example.com`,
        password: PASSWORD,
        confirm: PASSWORD,
        terms: true,
        locale: 'fr',
      }),
    });
    who[name] = `trame_session=${/trame_session=([^;]+)/.exec(r.headers.get('set-cookie')!)![1]}`;
  };
  const tokenOf = (text: string) => /shared\?token=([\w-]+)/.exec(text)![1]!;
  /** Shares, then opens it as the person invited. */
  const share = async (input: Json, as = 'ben') => {
    const made = await ask('ada', 'POST', `/v1/spaces/${space}/shares`, {
      email: `${as}@example.com`,
      ...input,
    });
    expect(made.status, made.text).toBe(201);
    const opened = await ask(as, 'POST', '/v1/shares/accept', {
      token: tokenOf(mails.at(-1)!.text),
    });
    expect(opened.status, opened.text).toBe(200);
    return made.body.id as string;
  };
  const read = async (s: string, as = 'ben') => (await ask(as, 'GET', `/v1/shared/${s}`)).body;
  const titles = (part: Json) => (part.entries as Json[]).map((e) => e.values.title).sort();
  const remove = (s: string) => ask('ada', 'DELETE', `/v1/spaces/${space}/shares/${s}`);

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      FILES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
      ACCESS_MIGRATIONS,
      SHARES_MIGRATIONS,
      PREVIEWS_MIGRATIONS,
    ]);
    const mailer = { send: async (m: (typeof mails)[number]) => void mails.push(m) };
    const originals = { kind: 'local' as const, local };
    const page = async (address: string) => {
      pages.push(address);
      if (address.includes('refuses')) throw new Error('no');
      return {
        address,
        html: '<title>Own</title><meta property="og:title" content="L&#39;atelier &amp; co"><meta content="/une.png" property="og:image">',
      };
    };
    const picture = async (address: string) =>
      address === 'https://shop.example/une.png'
        ? { bytes: new Uint8Array([1, 2]), mime: 'image/png' }
        : null;
    app = createApp({
      features: [
        accountsRoutes({ db, mailer, admins: [], publicUrl: PUBLIC, log: createLogger('error') }),
        spacesRoutes({ db, mailer, publicUrl: PUBLIC }),
        structureRoutes({ db }),
        entriesRoutes({ db }),
        accessRoutes({ db, submit: (a, s, i) => submitChange(db, a, s, i, { internal: true }) }),
        filesRoutes({ db, originals, publicUrl: PUBLIC }),
        routinesRoutes({ db, deps: { mailer, publicUrl: PUBLIC } }),
        sharesRoutes({ db, mailer, originals, picture, publicUrl: PUBLIC }),
        previewsRoutes({ db, page, picture }),
      ],
    });
    for (const name of ['ada', 'ben', 'cleo']) await signUp(name);
    // The personal space: nobody else can ever be a member of it.
    space = (await ask('ada', 'GET', '/v1/spaces')).body.spaces[0].id;
    id.app = randomUUID();
    id.people = randomUUID();
    id.costs = randomUUID();
    id.diary = randomUUID();
    await change([
      { op: 'app.create', id: id.app, app: { name: 'Maison' } },
      {
        op: 'type.create',
        id: id.people,
        type: {
          name: 'Artisans',
          fields: [
            { key: 'title', label: 'Nom', kind: 'text' },
            { key: 'phone', label: 'Téléphone privé', kind: 'text' },
          ],
        },
      },
      {
        op: 'type.create',
        id: id.costs,
        type: {
          appId: id.app,
          name: 'Dépenses',
          fields: [
            { key: 'title', label: 'Quoi', kind: 'text' },
            { key: 'amount', label: 'Montant', kind: 'number' },
            { key: 'due', label: 'Échéance', kind: 'date' },
            { key: 'pro', label: 'Pro', kind: 'checkbox' },
            { key: 'secret', label: 'Note cachée', kind: 'text', long: true },
            { key: 'by', label: 'Artisan', kind: 'link', target: id.people, multiple: false },
            { key: 'proof', label: 'Reçu', kind: 'file' },
            { key: 'hidden_file', label: 'Autre pièce', kind: 'file' },
            { key: 'twice', label: 'Double', kind: 'formula', expr: 'amount * 2' },
          ],
        },
      },
      {
        op: 'type.create',
        id: id.diary,
        type: { name: 'Journal', fields: [{ key: 'title', label: 'Titre', kind: 'text' }] },
      },
      {
        op: 'view.create',
        view: {
          appId: id.app,
          name: 'Pro',
          kind: 'table',
          tables: {
            [id.costs]: {
              columns: ['amount', 'by', 'twice'],
              where: { match: 'all', rules: [{ field: 'pro', op: 'checked' }] },
            },
          },
        },
      },
    ]);
    const shape = (await ask('ada', 'GET', `/v1/spaces/${space}/structure`)).body;
    id.view = shape.views.find((v: Json) => v.name === 'Pro').id;
    id.lea = await make(id.people, { title: 'Léa Plombier', phone: '0600000000' });
    id.pro = await make(id.costs, {
      title: 'Chaudière',
      amount: 100,
      pro: true,
      secret: 'CONFIDENTIEL',
      by: id.lea,
    });
    id.home = await make(id.costs, { title: 'Cadeau', amount: 30, secret: 'SURPRISE' });
    id.day = await make(id.diary, { title: 'Très intime' });
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('P7: a link opens for the invited address alone, and only once it is theirs', async () => {
    const made = await ask('ada', 'POST', `/v1/spaces/${space}/shares`, {
      kind: 'app',
      target: id.app,
      email: 'Ben@example.com',
      right: 'read',
    });
    expect(made.status, made.text).toBe(201);
    expect(made.body).toMatchObject({ state: 'pending', name: 'Maison', mailed: true });
    expect(mails.at(-1)!.to).toBe('ben@example.com');
    expect(mails.at(-1)!.text).not.toContain('CONFIDENTIEL');
    const token = tokenOf(mails.at(-1)!.text);
    expect((await ask('', 'POST', '/v1/shares/read', { token })).body).toMatchObject({
      name: 'Maison',
      email: 'ben@example.com',
      state: 'pending',
    });
    const s = made.body.id as string;
    expect((await ask('ben', 'GET', `/v1/shared/${s}`)).status).toBe(404);
    expect((await ask('', 'POST', '/v1/shares/accept', { token })).status).toBe(401);
    expect((await ask('cleo', 'POST', '/v1/shares/accept', { token })).body.error.code).toBe(
      'share_other_email',
    );
    expect((await ask('ben', 'POST', '/v1/shares/accept', { token })).body).toEqual({ share: s });
    expect((await ask('ben', 'GET', '/v1/shared')).body.shared).toMatchObject([
      { id: s, name: 'Maison', right: 'read' },
    ]);
    // The same part to the same person is one share, changed rather than doubled.
    const again = await ask('ada', 'POST', `/v1/spaces/${space}/shares`, {
      kind: 'app',
      target: id.app,
      email: 'ben@example.com',
    });
    expect(again.body.error.code).toBe('already_shared');
    expect((await remove(s)).status).toBe(204);
    expect((await ask('ben', 'GET', `/v1/shared/${s}`)).status).toBe(404);
    expect((await ask('ben', 'GET', '/v1/shared')).body.shared).toEqual([]);
    expect((await ask('ben', 'POST', '/v1/shares/accept', { token })).status).toBe(404);
  });

  it('P7: a link too old opens nothing; a new one does', async () => {
    const made = await ask('ada', 'POST', `/v1/spaces/${space}/shares`, {
      kind: 'entry',
      target: id.pro,
      email: 'ben@example.com',
    });
    const token = tokenOf(mails.at(-1)!.text);
    await withSystem(db, (c) =>
      c.query("update shares set expires_at = now() - interval '1 minute' where id = $1", [
        made.body.id,
      ]),
    );
    expect((await ask('ben', 'POST', '/v1/shares/accept', { token })).body.error.code).toBe(
      'share_invalid',
    );
    const { link } = (
      await ask('ada', 'POST', `/v1/spaces/${space}/shares/${made.body.id}/link`, {})
    ).body;
    expect((await ask('ben', 'POST', '/v1/shares/accept', { token: tokenOf(link) })).status).toBe(
      200,
    );
    await remove(made.body.id);
  });

  it('P1, P2, P3: a view shows what it keeps, its columns, and nothing of the rest', async () => {
    const preview = (
      await ask('ada', 'POST', `/v1/spaces/${space}/shares/preview`, {
        kind: 'view',
        target: id.view,
      })
    ).body;
    expect(preview).toMatchObject({ name: 'Pro', entries: 1 });
    expect(preview.types[0].fields.filter((f: Json) => f.shown).map((f: Json) => f.key)).toEqual([
      'title',
      'amount',
      'by',
      'twice',
    ]);
    const s = await share({ kind: 'view', target: id.view });
    const got = await ask('ben', 'GET', `/v1/shared/${s}`);
    expect(titles(got.body)).toEqual(['Chaudière']);
    expect(got.body.entries[0].values).toEqual({
      title: 'Chaudière',
      amount: 100,
      by: id.lea,
      twice: 200,
    });
    expect(got.body.names[id.lea!]).toBe('Léa Plombier');
    // Neither a hidden field, its name, the condition, the formula, nor what is around.
    for (const never of [
      'CONFIDENTIEL',
      'SURPRISE',
      'Cadeau',
      'Note cachée',
      'secret',
      '0600000000',
      'Téléphone',
      'Journal',
      'intime',
      '"pro"',
      'amount * 2',
      'ada@example.com"}',
      'hidden_file',
      space,
    ])
      expect(got.text).not.toContain(never);
    await change([{ op: 'entry.update', entry: id.pro, values: { pro: false } }]);
    expect(titles(await read(s))).toEqual([]);
    await change([{ op: 'entry.update', entry: id.pro, values: { pro: true } }]);
    expect(titles(await read(s))).toEqual(['Chaudière']);
    await remove(s);
  });

  it('P1, P4: an app, a collection, an entry; what is added later stays home', async () => {
    const whole = await share({ kind: 'app', target: id.app });
    const alone = await share({ kind: 'type', target: id.diary });
    const one = await share({
      kind: 'entry',
      target: id.home,
      fields: { [id.costs!]: ['amount'] },
    });
    expect(titles(await read(whole))).toEqual(['Cadeau', 'Chaudière']);
    expect((await read(whole)).structure.views.map((v: Json) => v.name)).toEqual(['Pro']);
    expect(titles(await read(alone))).toEqual(['Très intime']);
    expect((await read(one)).entries.map((e: Json) => e.values)).toEqual([
      { title: 'Cadeau', amount: 30 },
    ]);
    const type = (await ask('ada', 'GET', `/v1/spaces/${space}/structure`)).body.types.find(
      (t: Json) => t.id === id.costs,
    );
    const later = randomUUID();
    await change([
      {
        op: 'type.update',
        type: id.costs,
        values: {
          fields: [...type.fields, { key: 'later', label: 'Ajouté après', kind: 'text' }],
        },
      },
      {
        op: 'type.create',
        id: later,
        type: {
          appId: id.app,
          name: 'Nouvelle collection',
          fields: [{ key: 'title', label: 'Titre', kind: 'text' }],
        },
      },
      {
        op: 'view.create',
        view: {
          appId: id.app,
          name: 'Cachée',
          kind: 'table',
          tables: {
            [id.costs!]: {
              where: { match: 'all', rules: [{ field: 'later', op: 'is', value: 'x' }] },
            },
          },
        },
      },
    ]);
    await change([{ op: 'entry.update', entry: id.home, values: { later: 'APRES' } }]);
    const got = await ask('ben', 'GET', `/v1/shared/${whole}`);
    for (const never of ['APRES', 'Ajouté après', 'later', 'Nouvelle collection', 'Cachée'])
      expect(got.text).not.toContain(never);
    // A card of a dashboard that reads what is not shown goes alone; the others stay (spec 088).
    const figure = (key: string) => ({
      chart: { type: id.costs, form: 'figure', measure: { op: 'count' } },
      name: key,
      size: 's',
    });
    await change([
      {
        op: 'view.create',
        view: {
          appId: id.app,
          name: 'Bord',
          kind: 'overview',
          layout: {
            blocks: [
              figure('Combien'),
              {
                list: { type: id.costs, order: 'latest', columns: ['later'] },
                name: 'SECRETE',
                size: 'm',
              },
            ],
          },
        },
      },
    ]);
    const board = await ask('ben', 'GET', `/v1/shared/${whole}`);
    expect(board.text).not.toContain('SECRETE');
    expect(board.body.structure.views.find((v: Json) => v.name === 'Bord').layout.blocks).toEqual([
      figure('Combien'),
    ]);
    // Chosen, it shows; taken back, it no longer does.
    const seen = async (keys: string[]) => {
      await ask('ada', 'PATCH', `/v1/spaces/${space}/shares/${whole}`, {
        fields: { [id.costs!]: keys },
      });
      return (await ask('ben', 'GET', `/v1/shared/${whole}`)).text;
    };
    expect(await seen(['amount', 'later'])).toContain('APRES');
    expect(await seen(['amount'])).not.toContain('APRES');
    for (const s of [whole, alone, one]) await remove(s);
  });

  it('P5: every address of the space, and the shares of others, answer nothing', async () => {
    const s = await share({ kind: 'app', target: id.app, right: 'edit' });
    const routes = [
      ...new Set(
        app.routes
          .filter((r) => r.path.startsWith('/v1/spaces/:id') && r.method !== 'ALL')
          .map((r) => `${r.method} ${r.path}`),
      ),
    ];
    expect(routes.length).toBeGreaterThan(30);
    for (const route of routes) {
      const [method, path] = route.split(' ') as [string, string];
      const real = path
        .replace(':id', space)
        .replace(/:share(\{[^}]*\}\})?/, s)
        .replace(/:entry(\{[^}]*\}\})?/, id.pro!)
        .replace(/:type(\{[^}]*\}\})?/, id.costs!)
        .replace(/:\w+(\{.*?\}\}?)?/g, id.app!);
      const r = await ask('ben', method, real, method === 'GET' ? undefined : {});
      expect(r.status, `${route} answered ${r.status} ${r.text.slice(0, 200)}`).toBeGreaterThan(
        399,
      );
      for (const never of ['Chaudière', 'Maison', 'CONFIDENTIEL'])
        expect(r.text).not.toContain(never);
    }
    for (const [method, path] of [
      ['GET', `/v1/shared/${s}`],
      ['POST', `/v1/shared/${s}/changes`],
      ['DELETE', `/v1/shared/${s}`],
      ['GET', `/v1/shared/${s}/files/${id.app}/content`],
    ] as const)
      expect((await ask('cleo', method, path, method === 'POST' ? {} : undefined)).status).toBe(
        404,
      );
    expect((await ask('ben', 'GET', '/v1/spaces')).text).not.toContain(space);
    await remove(s);
  });

  it('P6: reading writes nothing; adding and correcting stay inside, named, and undoable', async () => {
    const reader = await share({ kind: 'view', target: id.view, right: 'read' });
    const write = (s: string, ops: unknown[]) =>
      ask('ben', 'POST', `/v1/shared/${s}/changes`, { ops });
    const correct = (values: Json, entry = id.pro) => [{ op: 'entry.update', entry, values }];
    expect((await write(reader, correct({ amount: 1 }))).status).toBe(403);
    await ask('ada', 'PATCH', `/v1/spaces/${space}/shares/${reader}`, { right: 'edit' });
    const done = await write(reader, correct({ amount: 120 }));
    expect(done.status, done.text).toBe(201);
    expect((await read(reader)).entries[0].values.amount).toBe(120);
    const last = (await ask('ada', 'GET', `/v1/spaces/${space}/changes`)).body.changes[0];
    expect(last.actor).toContain('ben');
    expect(
      (await ask('ada', 'POST', `/v1/spaces/${space}/changes/${last.id}/undo`, {})).status,
    ).toBeLessThan(300);
    expect((await read(reader)).entries[0].values.amount).toBe(100);

    // Outside the part, or beyond the right: refused, and nothing is written.
    const before = (await ask('ada', 'GET', `/v1/spaces/${space}/changes`)).body.changes.length;
    for (const ops of [
      correct({ amount: 1 }, id.home),
      correct({ secret: 'lu ?' }),
      correct({ by: id.day }),
      correct({ twice: 4 }),
      [{ op: 'entry.delete', entry: id.pro }],
      [{ op: 'type.delete', type: id.costs }],
      [{ op: 'app.update', app: id.app, values: { name: 'Pris' } }],
      [{ op: 'entry.create', type: id.diary, values: { title: 'Intrus' } }],
      [{ op: 'entry.create', values: { title: 'Nulle part' } }],
    ]) {
      const r = await write(reader, ops);
      expect(r.status, JSON.stringify(ops)).toBeGreaterThan(399);
      expect(r.text).not.toMatch(/CONFIDENTIEL|Cadeau|Journal|"details"/);
    }
    expect((await ask('ada', 'GET', `/v1/spaces/${space}/changes`)).body.changes).toHaveLength(
      before,
    );
    // Added where the view would not show it: taken back rather than lost from their sight.
    const lost = await write(reader, [
      { op: 'entry.create', type: id.costs, values: { title: 'Perdue', amount: 1 } },
    ]);
    expect(lost.body.error.code).toBe('shared_outside');
    expect(
      (await ask('ada', 'GET', `/v1/spaces/${space}/entries?type=${id.costs}`)).text,
    ).not.toContain('Perdue');

    const whole = await share({ kind: 'type', target: id.costs, right: 'edit' });
    expect((await read(whole)).adds).toEqual([id.costs]);
    const added = await write(whole, [
      {
        op: 'entry.create',
        type: id.costs,
        values: { title: 'Peinture', amount: 50, secret: null, proof: null },
      },
    ]);
    expect(added.status, added.text).toBe(201);
    expect(titles(await read(whole))).toContain('Peinture');
    await remove(reader);
    await remove(whole);
  });

  it('P8: a shown file opens; another file of the space does not', async () => {
    const drop = async (name: string) => {
      const form = new FormData();
      form.set('file', new File([`contenu ${name}`], name, { type: 'text/plain' }));
      const r = await app.request(`/v1/spaces/${space}/uploads`, {
        method: 'POST',
        headers: { origin: PUBLIC, cookie: who.ada!, 'x-trame-upload': '1' },
        body: form,
      });
      const upload = ((await r.json()) as Json).upload as string;
      return (await change([{ op: 'file.add', upload }])).effects[0].id as string;
    };
    const [shown, other] = [await drop('recu.txt'), await drop('prive.txt')];
    await change([
      { op: 'entry.update', entry: id.pro, values: { proof: [shown], hidden_file: [other] } },
    ]);
    const s = await share({
      kind: 'entry',
      target: id.pro,
      fields: { [id.costs!]: ['amount', 'proof'] },
    });
    const got = await ask('ben', 'GET', `/v1/shared/${s}`);
    expect(got.body.files.map((f: Json) => f.name)).toEqual(['recu.txt']);
    expect(got.text).not.toContain('prive.txt');
    const bytes = await raw('ben', 'GET', `/v1/shared/${s}/files/${shown}/content`);
    expect(await bytes.text()).toBe('contenu recu.txt');
    expect((await raw('ben', 'GET', `/v1/shared/${s}/files/${other}/content`)).status).toBe(404);
    await remove(s);
  });

  it('P7: gone with the entry, back when it comes back, and left by the guest', async () => {
    const s = await share({ kind: 'entry', target: id.home });
    const gone = await change([{ op: 'entry.delete', entry: id.home }]);
    expect((await ask('ben', 'GET', `/v1/shared/${s}`)).status).toBe(404);
    expect((await ask('ben', 'GET', '/v1/shared')).body.shared).toEqual([]);
    expect((await ask('ada', 'GET', `/v1/spaces/${space}/shares`)).body.shares[0].name).toBeNull();
    await ask('ada', 'POST', `/v1/spaces/${space}/changes/${gone.id}/undo`, {});
    expect(titles(await read(s))).toEqual(['Cadeau']);
    expect((await ask('ben', 'DELETE', `/v1/shared/${s}`)).status).toBe(204);
    expect((await ask('ada', 'GET', `/v1/spaces/${space}/shares`)).body.shares).toEqual([]);
  });

  it('P3: a filter that no longer reads closes the view, never opens it wider', async () => {
    const s = await share({ kind: 'view', target: id.view });
    expect(titles(await read(s))).toEqual(['Chaudière']);
    const type = (await ask('ada', 'GET', `/v1/spaces/${space}/structure`)).body.types.find(
      (t: Json) => t.id === id.costs,
    );
    const fields = (type.fields as Json[]).filter((f) => f.key !== 'pro');
    const cut = await change([{ op: 'type.update', type: id.costs, values: { fields } }]);
    expect(cut.state).toBe('applied');
    const after = (await ask('ada', 'GET', `/v1/spaces/${space}/structure`)).body.types.find(
      (t: Json) => t.id === id.costs,
    );
    expect(after.fields.some((f: Json) => f.key === 'pro')).toBe(false);
    expect(titles(await read(s))).toEqual([]);
    await remove(s);
  });

  it('087 A7, A8, A9: a link is read once, kept bare when refused, and shown to a guest only if its field is', async () => {
    const type = randomUUID();
    await change([
      {
        op: 'type.create',
        id: type,
        type: {
          name: 'Liens',
          fields: [
            { key: 'title', label: 'Nom', kind: 'text' },
            { key: 'site', label: 'Site', kind: 'text', format: 'url' },
          ],
        },
      },
    ]);
    const addresses = ['shop.example/a', 'https://refuses.example', 'not an address'];
    await make(type, { title: 'Un', site: addresses[0] });
    const at = `/v1/spaces/${space}/previews`;
    const got = await ask('ada', 'POST', at, { addresses });
    expect(got.body.previews).toMatchObject([
      { address: 'shop.example/a', title: "L'atelier & co", site: 'shop.example' },
      { address: 'https://refuses.example', title: '', site: 'refuses.example', picture: null },
    ]);
    await ask('ada', 'POST', at, { addresses });
    expect(pages).toEqual(['https://shop.example/a', 'https://refuses.example/']);
    await ask('ada', 'POST', at, { addresses: ['shop.example/a'], again: true });
    expect(pages).toHaveLength(3);
    const { picture } = got.body.previews[0];
    const image = await raw('ada', 'GET', `${at}/${picture}/picture`);
    expect([image.status, image.headers.get('content-type')]).toEqual([200, 'image/png']);
    // Someone else has no door to them.
    expect((await ask('ben', 'POST', at, { addresses })).status).toBe(404);
    expect((await raw('ben', 'GET', `${at}/${picture}/picture`)).status).toBe(404);
    const seen = await share({ kind: 'type', target: type });
    const guest = `/v1/shared/${seen}/previews`;
    expect((await ask('ben', 'POST', guest, { addresses })).body.previews).toHaveLength(1);
    expect((await raw('ben', 'GET', `${guest}/${picture}/picture`)).status).toBe(200);
    await ask('ada', 'PATCH', `/v1/spaces/${space}/shares/${seen}`, {
      fields: { [type]: ['title'] },
    });
    expect((await ask('ben', 'POST', guest, { addresses })).body.previews).toEqual([]);
    expect((await raw('ben', 'GET', `${guest}/${picture}/picture`)).status).toBe(404);
    expect(pages).toHaveLength(3);
    await remove(seen);
  });

  it('only an owner shares, never with a member; what one could share stops with the role', async () => {
    const team = (await ask('ada', 'POST', '/v1/spaces', { name: 'Atelier' })).body.id as string;
    const made = await ask('ada', 'POST', `/v1/spaces/${team}/changes`, {
      ops: [
        {
          op: 'type.create',
          type: { name: 'Carnet', fields: [{ key: 'title', label: 'Titre', kind: 'text' }] },
        },
      ],
    });
    expect(made.status, made.text).toBe(201);
    const part = { kind: 'type', target: made.body.effects[0].id };
    await ask('ada', 'POST', `/v1/spaces/${team}/invitations`, {
      email: 'cleo@example.com',
      role: 'edit',
    });
    const token = /invite\?token=([\w-]+)/.exec(mails.at(-1)!.text)![1];
    await ask('cleo', 'POST', '/v1/invitations/accept', { token });
    const to = (as: string, email: string) =>
      ask(as, 'POST', `/v1/spaces/${team}/shares`, { ...part, email });
    expect((await to('cleo', 'ben@example.com')).status).toBe(403);
    expect((await to('ada', 'cleo@example.com')).body.error.code).toBe('already_member');
    expect((await to('ada', 'pas une adresse')).body.error.code).toBe('invalid_email');
    // Cleo becomes an owner, shares, then is one no longer.
    const members = (await ask('ada', 'GET', `/v1/spaces/${team}/members`)).body.members as Json[];
    const cleo = members.find((m) => m.email === 'cleo@example.com')!.accountId;
    const role = (r: string) =>
      ask('ada', 'PUT', `/v1/spaces/${team}/members/${cleo}`, { role: r });
    expect((await role('owner')).status).toBe(204);
    const shared = await to('cleo', 'ben@example.com');
    expect(shared.status, shared.text).toBe(201);
    await ask('ben', 'POST', '/v1/shares/accept', { token: tokenOf(mails.at(-1)!.text) });
    expect((await ask('ben', 'GET', `/v1/shared/${shared.body.id}`)).status).toBe(200);
    expect((await role('read')).status).toBe(204);
    expect((await ask('ben', 'GET', `/v1/shared/${shared.body.id}`)).status).toBe(404);
  });
});
