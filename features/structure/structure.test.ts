import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createLogger,
  PLATFORM_MIGRATIONS,
  readJournal,
  runMigrations,
  toErrorBody,
  withAccount,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountsRoutes, type Account } from '@trame/accounts';
import { SPACES_MIGRATIONS, createSpace, ensurePersonalSpace } from '@trame/spaces';
import {
  STRUCTURE_MIGRATIONS,
  createApp,
  createType,
  readStructure,
  structureRoutes,
  updateType,
  type Type,
} from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';
const title = { key: 'title', label: 'Titre', kind: 'text' };

describe.skipIf(!adminUrl)('structure on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const people: Record<string, { account: Account; cookie: string }> = {};
  let space = '';
  let expense: Type;

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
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
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    for (const name of ['ada', 'bob', 'eve']) {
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
      const id = ((await r.json()) as { id: string }).id;
      const account: Account = {
        id,
        email: `${name}@example.com`,
        name: null,
        role: 'member',
        locale: 'fr',
        mascot: 'weaver',
        faces: true,
        photo: null,
        termsVersion: '',
        termsAcceptedAt: new Date(),
      };
      people[name] = {
        account,
        cookie: `trame_session=${/trame_session=([^;]+)/.exec(r.headers.get('set-cookie')!)![1]}`,
      };
    }
    space = (await createSpace(db, people.ada!.account, 'Maison')).id;
    // Bob reads the space; Eve is not a member.
    await withSystem(db, (c) =>
      c.query("insert into members (space_id, account_id, role) values ($1, $2, 'read')", [
        space,
        people.bob!.account.id,
      ]),
    );
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  const ada = () => people.ada!.account;
  const code = async (p: Promise<unknown>) =>
    p.then(
      () => 'ok',
      (e: { code: string }) => e.code,
    );

  it('groups types in an app, or leaves them outside (C1, C2)', async () => {
    const finances = await createApp(db, ada(), space, { name: 'Finances', hue: 150 });
    const made = await createType(db, ada(), space, {
      name: 'Dépense',
      appId: finances.id,
      fields: [
        title,
        { key: 'amount', label: 'Montant', kind: 'money' },
        { key: 'date', label: 'Date', kind: 'date' },
        { key: 'cat', label: 'Catégorie', kind: 'choice', options: ['Logement', 'Courses'] },
      ],
    });
    expect('created' in made).toBe(true);
    expense = (made as { created: Type }).created;
    expect(expense.fields.find((f) => f.key === 'amount')).toMatchObject({ currency: 'EUR' });
    const loose = await createType(db, ada(), space, { name: 'Idée', fields: [title] });
    expect((loose as { created: Type }).created.appId).toBeNull();
  });

  it('checks fields and keeps the title (C2, C3)', async () => {
    expect(
      await code(
        createType(db, ada(), space, {
          name: 'Note',
          fields: [{ key: 'body', label: 'Texte', kind: 'text' }],
        }),
      ),
    ).toBe('field_title_missing');
    const personal = await ensurePersonalSpace(db, ada());
    const elsewhere = (await createType(db, ada(), personal, {
      name: 'Contact',
      fields: [title],
    })) as { created: Type };
    expect(
      await code(
        createType(db, ada(), space, {
          name: 'Lien',
          fields: [
            title,
            { key: 'to', label: 'Contact', kind: 'link', target: elsewhere.created.id },
          ],
        }),
      ),
    ).toBe('field_link_outside_space');
    expect(
      await code(
        createType(db, ada(), space, {
          name: 'Trou',
          fields: [title, { key: 'x', label: 'X', kind: 'formula' }],
        }),
      ),
    ).toBe('invalid_type');
    const without = {
      name: 'Dépense',
      appId: expense.appId,
      fields: expense.fields.filter((f) => f.key !== 'title'),
    };
    expect(await code(updateType(db, ada(), space, expense.id, without))).toBe(
      'field_title_missing',
    );
  });

  it('allows only compatible kind changes (C4)', async () => {
    const asNumber = {
      name: 'Dépense',
      appId: expense.appId,
      fields: expense.fields.map((f) =>
        f.key === 'amount' ? { key: 'amount', label: 'Montant', kind: 'number' } : f,
      ),
    };
    expect((await updateType(db, ada(), space, expense.id, asNumber)).fields[1]!.kind).toBe(
      'number',
    );
    const asText = {
      ...asNumber,
      fields: asNumber.fields.map((f) =>
        f.key === 'date' ? { key: 'date', label: 'Date', kind: 'text' } : f,
      ),
    };
    expect(await code(updateType(db, ada(), space, expense.id, asText))).toBe(
      'kind_change_refused',
    );
    expense = await updateType(db, ada(), space, expense.id, {
      name: 'Dépense',
      appId: expense.appId,
      fields: expense.fields,
    });
  });

  it('refuses a taken name with the existing type (C5)', async () => {
    const error = await createType(db, ada(), space, { name: 'depenses', fields: [title] }).catch(
      (e: { code: string; details: Record<string, unknown> }) => e,
    );
    expect(error).toMatchObject({
      code: 'type_taken',
      details: { typeId: expense.id, type: 'Dépense' },
    });
  });

  it('says close and waits for a decision: use the existing type, or keep both with a reason (C6, C7)', async () => {
    const achat = {
      name: 'Achat',
      fields: [
        title,
        { key: 'm', label: 'Montant', kind: 'money' },
        { key: 'd', label: 'Date', kind: 'date' },
        { key: 'c', label: 'Catégorie', kind: 'choice', options: ['A'] },
      ],
    };
    const close = await createType(db, ada(), space, achat).catch(
      (e: { code: string; details: Record<string, unknown> }) => e,
    );
    expect(close).toMatchObject({
      code: 'type_close',
      details: { typeId: expense.id, reason: 'fields' },
    });
    const used = await createType(db, ada(), space, achat, { use: expense.id });
    expect((used as { aliased: Type }).aliased.aliases).toContain('Achat');
    expect(await code(createType(db, ada(), space, { name: 'achats', fields: [title] }))).toBe(
      'type_taken',
    );
    const near = { name: 'Dépence', fields: [title] };
    expect(await code(createType(db, ada(), space, near, { keepBoth: '  ' }))).toBe(
      'reason_required',
    );
    const kept = (await createType(db, ada(), space, near, {
      keepBoth: 'Fautes voulues pour un test',
    })) as { created: Type };
    expect(kept.created.keptReason).toBe('Fautes voulues pour un test');
  });

  it('lets members read and only editors write; RLS hides other spaces (C8)', async () => {
    const bob = people.bob!.account;
    expect((await readStructure(db, bob, space)).types.length).toBeGreaterThan(0);
    expect(await code(createType(db, bob, space, { name: 'Bob', fields: [title] }))).toBe(
      'forbidden',
    );
    expect(await code(readStructure(db, people.eve!.account, space))).toBe('space_not_found');
    const seen = await withAccount(db, people.eve!.account.id, async (c) => {
      await c.query(`set local role ${test.restrictedRole}`);
      return (await c.query('select id from types')).rowCount;
    });
    expect(seen).toBe(0);
    await expect(
      withAccount(db, ada().id, async (c) => {
        await c.query(`set local role ${test.restrictedRole}`);
        await c.query("insert into types (space_id, name, fields) values ($1, 'X', '[]')", [space]);
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it('gives the map with apps, types, fields and every taken name (C9)', async () => {
    const r = await app.request(`/v1/spaces/${space}/structure`, {
      headers: { cookie: people.bob!.cookie },
    });
    expect(r.status).toBe(200);
    const map = (await r.json()) as {
      apps: { name: string }[];
      types: { name: string }[];
      names: { name: string }[];
    };
    expect(map.apps.map((a) => a.name)).toEqual(['Finances']);
    expect(map.names.map((n) => n.name)).toEqual(
      expect.arrayContaining(['Dépense', 'Achat', 'Idée', 'Dépence']),
    );
    const check = await app.request(`/v1/spaces/${space}/types/check`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: PUBLIC, cookie: people.bob!.cookie },
      body: JSON.stringify({ name: 'Idées', fields: [title] }),
    });
    expect(await check.json()).toMatchObject({ verdict: 'taken' });
    const outsider = await app.request(`/v1/spaces/${space}/structure`, {
      headers: { cookie: people.eve!.cookie },
    });
    expect(outsider.status).toBe(404);
  });

  it('journals every gesture with before and after (C10)', async () => {
    const lines = await withSystem(db, (c) => readJournal(c, 200));
    const kinds = lines.map((l) => l.kind);
    for (const kind of [
      'structure.app_created',
      'structure.type_created',
      'structure.type_updated',
      'structure.type_aliased',
    ])
      expect(kinds).toContain(kind);
    const updated = lines.find((l) => l.kind === 'structure.type_updated')!;
    expect(updated.data).toHaveProperty('before');
    expect(updated.data).toHaveProperty('after');
  });
});
