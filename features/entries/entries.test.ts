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
import { ACCOUNTS_MIGRATIONS, accountsRoutes } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS, structureRoutes } from '@trame/structure';
import { ENTRIES_MIGRATIONS, entriesRoutes } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('the single pipe on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  let space = '';
  let expenseType = '';
  let contactType = '';

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      ENTRIES_MIGRATIONS,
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
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    for (const name of ['ada', 'pia', 'leo', 'eve']) {
      const r = await call('POST', '/auth/sign-up', {
        email: `${name}@example.com`,
        password: PASSWORD,
        confirm: PASSWORD,
        terms: true,
        locale: 'fr',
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
  const change = (body: unknown, who = 'ada') =>
    call('POST', `/v1/spaces/${space}/changes`, body, who);
  const json = async (r: Response) => (await r.json()) as Json;
  const entries = async (type: string, who = 'ada') =>
    (await json(await call('GET', `/v1/spaces/${space}/entries?type=${type}`, undefined, who)))
      .entries as Json[];
  const title = { key: 'title', label: 'Titre', kind: 'text' };
  /** The space's collection for quick captures (« Notes » at first, spec 021). */
  const capture = async () =>
    withSystem(db, async (c) => {
      const r = await c.query<{ id: string }>(
        'select capture_type_id as id from spaces where id = $1',
        [space],
      );
      return r.rows[0]!.id;
    });

  it('writes structure and entries in one batch through the pipe (C1, C4)', async () => {
    const r = await change({
      said: 'crée-moi un suivi des dépenses',
      via: 'chat',
      agent: 'Claude',
      ops: [
        { op: 'app.create', app: { name: 'Finances' } },
        {
          op: 'type.create',
          appOp: 0,
          type: {
            name: 'Dépense',
            fields: [
              title,
              { key: 'amount', label: 'Montant', kind: 'money' },
              { key: 'date', label: 'Date', kind: 'date' },
              { key: 'state', label: 'État', kind: 'choice', options: ['À payer', 'Payée'] },
            ],
          },
        },
        { op: 'type.create', type: { name: 'Contact', fields: [{ ...title, unique: true }] } },
      ],
    });
    expect(r.status).toBe(201);
    const made = await json(r);
    expect(made).toMatchObject({
      state: 'applied',
      via: 'chat',
      agent: 'Claude',
      said: 'crée-moi un suivi des dépenses',
      actor: 'ada@example.com',
    });
    expenseType = made.effects[1].id;
    contactType = made.effects[2].id;
    const note = await json(
      await change({
        ops: [{ op: 'entry.create', type: null, values: { text: 'Appeler le plombier' } }],
      }),
    );
    expect(note.state).toBe('applied');
    expect((await entries(await capture()))[0]!.values).toEqual({ text: 'Appeler le plombier' });
  });

  it('lets an operation use what an earlier one of the same Change created (C1)', async () => {
    const r = await change({
      ops: [
        { op: 'app.create', app: { name: 'Identité' } },
        { op: 'type.create', appOp: 0, type: { name: 'Pièce', fields: [title] } },
        { op: 'entry.create', type: null, typeOp: 1, values: { title: 'Passeport' } },
      ],
    });
    expect(r.status).toBe(201);
    const made = await json(r);
    const structure = await json(
      await call('GET', `/v1/spaces/${space}/structure`, undefined, 'ada'),
    );
    const papier = (structure.types as Json[]).find((t) => t.id === made.effects[1].id)!;
    expect(papier.appId).toBe(made.effects[0].id);
    expect((structure.types as Json[]).find((t) => t.id === expenseType)!.appId).toBeTruthy();
    expect((await entries(made.effects[1].id))[0]!.values).toEqual({ title: 'Passeport' });
    const wrong = await change({
      ops: [
        { op: 'app.create', app: { name: 'Santé' } },
        { op: 'entry.create', type: null, typeOp: 0, values: { title: 'x' } },
      ],
    });
    expect(wrong.status).toBe(400);
    expect(await json(wrong)).toEqual({
      error: { code: 'invalid_change', details: { earlier: 0, op: 1 } },
    });
    expect(
      (
        (await json(await call('GET', `/v1/spaces/${space}/structure`, undefined, 'ada')))
          .apps as Json[]
      ).some((a) => a.name === 'Santé'),
    ).toBe(false);
  });

  it('checks values by kind, links in the space, unique texts; a failing op stops the whole batch (C2, C4)', async () => {
    const bad = await json(
      await change({
        ops: [
          {
            op: 'entry.create',
            type: expenseType,
            values: { title: 'Pharmacie', amount: '23,40', date: '2026-12-20' },
          },
          { op: 'entry.create', type: expenseType, values: { title: 'Bus', amount: '1.999' } },
        ],
      }),
    );
    expect(bad.error).toEqual({
      code: 'value_bad_value',
      details: { code: 'bad_value', key: 'amount', kind: 'money', op: 1 },
    });
    expect(await entries(expenseType)).toHaveLength(0);
    expect(
      (
        await json(
          await change({
            ops: [
              { op: 'entry.create', type: expenseType, values: { title: 'X', state: 'Peut-être' } },
            ],
          }),
        )
      ).error.code,
    ).toBe('value_bad_value');
    expect(
      (
        await json(
          await change({
            ops: [{ op: 'entry.create', type: expenseType, values: { title: 'X', nope: 1 } }],
          }),
        )
      ).error.code,
    ).toBe('value_unknown_field');
    const ok = await json(
      await change({
        ops: [
          {
            op: 'entry.create',
            type: expenseType,
            values: { title: 'Pharmacie', amount: '23,40', date: '2026-12-20', state: 'Payée' },
          },
        ],
      }),
    );
    expect(ok.state).toBe('applied');
    expect((await entries(expenseType))[0]!.values.amount).toEqual({
      amount: '23.40',
      currency: 'EUR',
    });
    await change({ ops: [{ op: 'entry.create', type: contactType, values: { title: 'Sofia' } }] });
    expect(
      (
        await json(
          await change({
            ops: [{ op: 'entry.create', type: contactType, values: { title: ' sofia ' } }],
          }),
        )
      ).error.code,
    ).toBe('value_not_unique');
    // A link field to Contact: only an entry of that type in this space.
    const withLink = await json(
      await change({
        ops: [
          {
            op: 'type.update',
            type: expenseType,
            values: {
              name: 'Dépense',
              fields: [
                title,
                { key: 'amount', label: 'Montant', kind: 'money' },
                { key: 'date', label: 'Date', kind: 'date' },
                { key: 'state', label: 'État', kind: 'choice', options: ['À payer', 'Payée'] },
                { key: 'who', label: 'Pour', kind: 'link', target: contactType },
              ],
            },
          },
        ],
      }),
    );
    expect(withLink.state).toBe('applied');
    const sofia = (await entries(contactType))[0]!.id;
    const pharmacy = (await entries(expenseType))[0]!.id;
    expect(
      (
        await json(
          await change({
            ops: [{ op: 'entry.update', entry: pharmacy, values: { who: pharmacy } }],
          }),
        )
      ).error.code,
    ).toBe('value_link_invalid');
    expect(
      (
        await json(
          await change({ ops: [{ op: 'entry.update', entry: pharmacy, values: { who: sofia } }] }),
        )
      ).state,
    ).toBe('applied');
  });

  it('keeps provenance per value (C3)', async () => {
    const r = await json(
      await change({
        via: 'chat',
        ops: [
          {
            op: 'entry.create',
            type: expenseType,
            values: { title: 'Loyer', amount: 820, date: '2026-12-05' },
            provenance: {
              amount: { how: 'read', from: 'releve-decembre', quote: 'LOYER 820,00' },
              date: { how: 'deduced' },
            },
          },
        ],
      }),
    );
    const entry = (
      await json(
        await call('GET', `/v1/spaces/${space}/entries/${r.effects[0].id}`, undefined, 'ada'),
      )
    ).entry;
    expect(entry.provenance).toEqual({
      title: { how: 'said' },
      amount: { how: 'read', from: 'releve-decembre', quote: 'LOYER 820,00' },
      date: { how: 'deduced' },
    });
  });

  it('applies for editors, waits for those who propose, refuses readers (C5)', async () => {
    const proposed = await json(
      await change(
        { ops: [{ op: 'entry.create', type: null, values: { text: 'Idée de Pia' } }] },
        'pia',
      ),
    );
    expect(proposed.state).toBe('proposed');
    expect((await entries(await capture())).map((e) => e.values.text)).not.toContain('Idée de Pia');
    const invalid = await json(
      await change(
        {
          ops: [
            {
              op: 'entry.create',
              type: expenseType,
              values: { title: 'Sans date', date: '31/12' },
            },
          ],
        },
        'pia',
      ),
    );
    expect(invalid.error.code).toBe('value_bad_value');
    expect(
      (
        await json(
          await change({ ops: [{ op: 'entry.create', type: null, values: { text: 'x' } }] }, 'leo'),
        )
      ).error.code,
    ).toBe('forbidden');
    expect(
      (
        await json(
          await change({
            propose: true,
            ops: [{ op: 'entry.create', type: null, values: { text: 'À relire' } }],
          }),
        )
      ).state,
    ).toBe('proposed');
    expect(
      (
        await call(
          'POST',
          `/v1/spaces/${space}/changes`,
          { ops: [{ op: 'entry.create', type: null, values: { text: 'x' } }] },
          'eve',
        )
      ).status,
    ).toBe(404);
  });

  it('accepts or refuses a proposal, checked again on acceptance (C6)', async () => {
    const waiting = (
      await json(await call('GET', `/v1/spaces/${space}/changes?state=proposed`, undefined, 'ada'))
    ).changes as Json[];
    expect(waiting).toHaveLength(2);
    const pia = waiting.find((c) => c.actor === 'pia@example.com')!;
    const mine = waiting.find((c) => c.actor === 'ada@example.com')!;
    expect(
      (await json(await call('POST', `/v1/spaces/${space}/changes/${pia.id}/accept`, {}, 'pia')))
        .error.code,
    ).toBe('forbidden');
    const accepted = await json(
      await call('POST', `/v1/spaces/${space}/changes/${pia.id}/accept`, {}, 'ada'),
    );
    expect(accepted.state).toBe('applied');
    expect((await entries(await capture())).map((e) => e.values.text)).toContain('Idée de Pia');
    expect(
      (await json(await call('POST', `/v1/spaces/${space}/changes/${pia.id}/accept`, {}, 'ada')))
        .error.code,
    ).toBe('change_not_proposed');
    expect(
      (await json(await call('POST', `/v1/spaces/${space}/changes/${mine.id}/refuse`, {}, 'ada')))
        .state,
    ).toBe('refused');

    // A proposal that no longer fits the space when it is accepted is refused, nothing applied.
    const sofia = (await entries(contactType))[0]!.id;
    const late = await json(
      await change(
        { ops: [{ op: 'entry.update', entry: sofia, values: { title: 'Sofia M.' } }] },
        'pia',
      ),
    );
    await change({ ops: [{ op: 'entry.delete', entry: sofia }] });
    expect(
      (await json(await call('POST', `/v1/spaces/${space}/changes/${late.id}/accept`, {}, 'ada')))
        .error,
    ).toMatchObject({ code: 'entry_not_found', details: { op: 0 } });
  });

  it('undoes a whole Change, last operation first; refuses when something changed since (C7)', async () => {
    const batch = await json(
      await change({
        said: 'mes papiers',
        ops: [
          {
            op: 'type.create',
            type: {
              name: 'Papier',
              fields: [title, { key: 'exp', label: 'Expire le', kind: 'date', deadline: true }],
            },
          },
        ],
      }),
    );
    const paper = batch.effects[0].id;
    const two = await json(
      await change({
        ops: [
          { op: 'entry.create', type: paper, values: { title: 'Passeport', exp: '2031-03-12' } },
          { op: 'entry.create', type: paper, values: { title: 'Carte d’identité' } },
        ],
      }),
    );
    const passport = two.effects[0].id;
    // The type cannot go while its entries live.
    expect(
      (await json(await call('POST', `/v1/spaces/${space}/changes/${batch.id}/undo`, {}, 'ada')))
        .error,
    ).toMatchObject({ code: 'changed_since', details: { what: 'type', id: paper } });
    const edit = await json(
      await change({
        ops: [{ op: 'entry.update', entry: passport, values: { exp: '2031-03-13' } }],
      }),
    );
    expect(
      (await json(await call('POST', `/v1/spaces/${space}/changes/${two.id}/undo`, {}, 'ada')))
        .error,
    ).toMatchObject({ code: 'changed_since', details: { what: 'entry', id: passport } });
    expect(
      (await json(await call('POST', `/v1/spaces/${space}/changes/${edit.id}/undo`, {}, 'ada')))
        .state,
    ).toBe('undone');
    expect(
      (await json(await call('GET', `/v1/spaces/${space}/entries/${passport}`, undefined, 'ada')))
        .entry.values.exp,
    ).toBe('2031-03-12');
    expect(
      (await json(await call('POST', `/v1/spaces/${space}/changes/${two.id}/undo`, {}, 'ada')))
        .state,
    ).toBe('undone');
    expect(await entries(paper)).toHaveLength(0);
    expect(
      (await json(await call('POST', `/v1/spaces/${space}/changes/${batch.id}/undo`, {}, 'ada')))
        .state,
    ).toBe('undone');
    const map = await json(await call('GET', `/v1/spaces/${space}/structure`, undefined, 'ada'));
    expect(map.types.map((t: Json) => t.name)).not.toContain('Papier');
    expect(
      (await json(await call('POST', `/v1/spaces/${space}/changes/${batch.id}/undo`, {}, 'ada')))
        .error.code,
    ).toBe('change_not_applied');
    expect(
      (await json(await call('POST', `/v1/spaces/${space}/changes/${batch.id}/undo`, {}, 'pia')))
        .error.code,
    ).toBe('forbidden');
  });

  it('undoes a deletion and a structure change (C7)', async () => {
    const note = (await entries(await capture())).find(
      (e) => e.values.text === 'Appeler le plombier',
    )!;
    const gone = await json(await change({ ops: [{ op: 'entry.delete', entry: note.id }] }));
    expect((await entries(await capture())).map((e) => e.id)).not.toContain(note.id);
    await call('POST', `/v1/spaces/${space}/changes/${gone.id}/undo`, {}, 'ada');
    expect((await entries(await capture())).map((e) => e.id)).toContain(note.id);
    const renamed = await json(
      await change({
        ops: [
          {
            op: 'type.update',
            type: contactType,
            values: {
              name: 'Personne',
              aliases: ['Contact'],
              fields: [{ ...title, unique: true }],
            },
          },
        ],
      }),
    );
    await call('POST', `/v1/spaces/${space}/changes/${renamed.id}/undo`, {}, 'ada');
    const map = await json(await call('GET', `/v1/spaces/${space}/structure`, undefined, 'ada'));
    expect(map.types.find((t: Json) => t.id === contactType)).toMatchObject({
      name: 'Contact',
      aliases: [],
    });
  });

  it('signs every Change: who, through what, why, when, state (C8) and shows an entry with its history (C9)', async () => {
    const all = (
      await json(await call('GET', `/v1/spaces/${space}/changes?limit=200`, undefined, 'leo'))
    ).changes as Json[];
    expect(new Set(all.map((c) => c.state))).toEqual(
      new Set(['applied', 'proposed', 'refused', 'undone']),
    );
    const first = all.at(-1)!;
    expect(first).toMatchObject({
      actor: 'ada@example.com',
      agent: 'Claude',
      via: 'chat',
      said: 'crée-moi un suivi des dépenses',
    });
    expect(first.createdAt).toBeTruthy();
    const pharmacy = (await entries(expenseType, 'leo')).find(
      (e) => e.values.title === 'Pharmacie',
    )!;
    const detail = await json(
      await call('GET', `/v1/spaces/${space}/entries/${pharmacy.id}`, undefined, 'leo'),
    );
    expect(
      detail.history.map((c: Json) => c.effects.find((e: Json) => e.id === pharmacy.id).kind),
    ).toEqual(['entry.updated', 'entry.created']);
    expect(detail.history[0].effects[0].before.values).not.toHaveProperty('who');
  });

  it('hides entries and Changes from non-members under row level security (C10)', async () => {
    expect((await call('GET', `/v1/spaces/${space}/entries`, undefined, 'eve')).status).toBe(404);
    const seen = await withAccount(db, ids.eve!, async (c) => {
      await c.query(`set local role ${test.restrictedRole}`);
      return [
        (await c.query('select 1 from entries')).rowCount,
        (await c.query('select 1 from changes')).rowCount,
      ];
    });
    expect(seen).toEqual([0, 0]);
    await expect(
      withAccount(db, ids.ada!, async (c) => {
        await c.query(`set local role ${test.restrictedRole}`);
        await c.query("insert into entries (space_id, values) values ($1, '{}')", [space]);
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it('saves views and type rules through the pipe, each undoable (spec 007)', async () => {
    const structure = async () =>
      json(await call('GET', `/v1/spaces/${space}/structure`, undefined, 'ada'));
    const before = await structure();
    const finances = (before.apps as Json[]).find((a) => a.name === 'Finances')!.id as string;
    const expense = (before.types as Json[]).find((t) => t.id === expenseType)!;
    expect(expense.rules).toEqual({ sum: false, stages: false });

    const ruled = await json(
      await change({
        ops: [
          {
            op: 'type.update',
            type: expenseType,
            values: {
              name: expense.name,
              appId: finances,
              fields: expense.fields,
              rules: { sum: true, stages: true },
            },
          },
          { op: 'view.create', view: { appId: finances, name: 'Étapes', kind: 'kanban' } },
        ],
      }),
    );
    expect(ruled.state).toBe('applied');
    const view = ruled.effects[1].id as string;
    let now = await structure();
    expect((now.types as Json[]).find((t) => t.id === expenseType)!.rules).toEqual({
      sum: true,
      stages: true,
    });
    expect(now.views).toContainEqual({
      id: view,
      appId: finances,
      typeId: null,
      filter: {},
      pinned: false,
      name: 'Étapes',
      kind: 'kanban',
    });

    // A layout the app's fields cannot show, and a rule without its field, are refused.
    const gallery = await change({
      ops: [{ op: 'view.create', view: { appId: finances, name: 'Galerie', kind: 'gallery' } }],
    });
    expect(await json(gallery)).toEqual({
      error: { code: 'view_kind_unavailable', details: { kind: 'gallery', op: 0 } },
    });
    const contact = (now.types as Json[]).find((t) => t.id === contactType)!;
    const noStage = await change({
      ops: [
        {
          op: 'type.update',
          type: contactType,
          values: {
            name: contact.name,
            fields: contact.fields,
            rules: { sum: false, stages: true },
          },
        },
      ],
    });
    expect((await json(noStage)).error).toMatchObject({
      code: 'rule_needs_field',
      details: { rule: 'stages' },
    });

    // Rename, then undo; delete, then undo: the view comes back with its id.
    const renamed = await json(
      await change({
        ops: [{ op: 'view.update', view, values: { name: 'Pipeline', kind: 'kanban' } }],
      }),
    );
    expect(
      (await call('POST', `/v1/spaces/${space}/changes/${renamed.id}/undo`, undefined, 'ada'))
        .status,
    ).toBe(200);
    const removed = await json(await change({ ops: [{ op: 'view.delete', view }] }));
    expect((await structure()).views.some((v: Json) => v.id === view)).toBe(false);
    expect(
      (await call('POST', `/v1/spaces/${space}/changes/${removed.id}/undo`, undefined, 'ada'))
        .status,
    ).toBe(200);
    now = await structure();
    expect(now.views).toContainEqual({
      id: view,
      appId: finances,
      typeId: null,
      filter: {},
      pinned: false,
      name: 'Étapes',
      kind: 'kanban',
    });

    // Undoing the first Change removes the view and turns the rules off again.
    expect(
      (await call('POST', `/v1/spaces/${space}/changes/${ruled.id}/undo`, undefined, 'ada')).status,
    ).toBe(200);
    now = await structure();
    expect(now.views.some((v: Json) => v.id === view)).toBe(false);
    expect((now.types as Json[]).find((t) => t.id === expenseType)!.rules).toEqual({
      sum: false,
      stages: false,
    });
    // An update that leaves out the app and rules keeps them (the screen and the AI send only what changes).
    const fields = expense.fields;
    const first = await json(
      await change({
        ops: [
          {
            op: 'type.update',
            type: expenseType,
            values: {
              name: expense.name,
              appId: finances,
              fields,
              rules: { sum: true, stages: false },
            },
          },
        ],
      }),
    );
    expect(first.state).toBe('applied');
    await change({
      ops: [{ op: 'type.update', type: expenseType, values: { name: expense.name, fields } }],
    });
    const kept = ((await structure()).types as Json[]).find((t) => t.id === expenseType)!;
    expect([kept.appId, kept.rules]).toEqual([finances, { sum: true, stages: false }]);
    await change({
      ops: [
        { op: 'app.update', app: finances, values: { hue: 120 } },
        { op: 'app.update', app: finances, values: { name: 'Argent' } },
      ],
    });
    expect(((await structure()).apps as Json[]).find((a) => a.id === finances)).toMatchObject({
      name: 'Argent',
      hue: 120,
    });
  });

  it('moves an entry to another collection in place, undoable, also to a new one (specs 009, 021)', async () => {
    const note = (
      await json(
        await change({
          via: 'chat',
          ops: [{ op: 'entry.create', type: null, values: { text: 'pharmacie 12,40 hier' } }],
        }),
      )
    ).effects[0].id as string;
    const notes = async () => (await entries(await capture())).map((e) => e.id);
    expect(await notes()).toContain(note);
    const notesId = await capture();

    const filed = await json(
      await change({
        ops: [
          {
            op: 'entry.move',
            entry: note,
            type: expenseType,
            values: { title: 'Pharmacie', amount: { amount: '12.40', currency: 'EUR' } },
          },
        ],
      }),
    );
    expect(filed.state).toBe('applied');
    expect(filed.effects[0]).toMatchObject({
      kind: 'entry.moved',
      id: note,
      from: notesId,
      to: expenseType,
    });
    expect(await notes()).not.toContain(note);
    const one = await json(
      await call('GET', `/v1/spaces/${space}/entries/${note}`, undefined, 'ada'),
    );
    expect(one.entry).toMatchObject({ typeId: expenseType, values: { title: 'Pharmacie' } });
    // Same id: the history keeps the note's creation and its filing.
    expect(one.history).toHaveLength(2);

    const again = await json(
      await change({
        ops: [{ op: 'entry.move', entry: note, type: expenseType, values: { title: 'X' } }],
      }),
    );
    expect(again.error).toMatchObject({ code: 'entry_same_collection', details: { op: 0 } });

    expect(
      (await call('POST', `/v1/spaces/${space}/changes/${filed.id}/undo`, undefined, 'ada')).status,
    ).toBe(200);
    expect(await notes()).toContain(note);
    // The collection's required values, as when created.
    const noTitle = await json(
      await change({ ops: [{ op: 'entry.move', entry: note, type: expenseType, values: {} }] }),
    );
    expect(noTitle.error.code).toBe('value_required');
    const back = await json(
      await call('GET', `/v1/spaces/${space}/entries/${note}`, undefined, 'ada'),
    );
    expect(back.entry).toMatchObject({
      typeId: notesId,
      values: { text: 'pharmacie 12,40 hier' },
    });

    // A proposer proposes; filing under a type made in the same Change.
    const proposed = await json(
      await change(
        {
          ops: [
            { op: 'type.create', type: { name: 'Achat santé', fields: [title] } },
            { op: 'entry.move', entry: note, typeOp: 0, values: { title: 'Pharmacie' } },
          ],
        },
        'pia',
      ),
    );
    expect(proposed.state).toBe('proposed');
    expect(await notes()).toContain(note);
    const accepted = await json(
      await call('POST', `/v1/spaces/${space}/changes/${proposed.id}/accept`, undefined, 'ada'),
    );
    expect(accepted.state).toBe('applied');
    expect(await notes()).not.toContain(note);
    expect(accepted.effects[1]).toMatchObject({ kind: 'entry.moved', to: accepted.effects[0].id });
  });

  it('journals every state of a Change (C11)', async () => {
    const kinds = (await withSystem(db, (c) => readJournal(c, 500))).map((l) => l.kind);
    for (const kind of [
      'change.proposed',
      'change.applied',
      'change.accepted',
      'change.refused',
      'change.undone',
    ])
      expect(kinds).toContain(kind);
  });
});
