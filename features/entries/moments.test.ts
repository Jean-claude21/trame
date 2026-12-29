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
import { ACCOUNTS_MIGRATIONS, accountsRoutes, type OutgoingMail } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS, structureRoutes } from '@trame/structure';
import { ROUTINES_MIGRATIONS, routinesRoutes, runDue } from '@trame/routines';
import { ENTRIES_MIGRATIONS, entriesRoutes } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('moments: several reminders for one thing (spec 047)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const outbox: OutgoingMail[] = [];
  const pushed: string[] = [];
  const deps = {
    mailer: { send: async (m: OutgoingMail) => void outbox.push(m) },
    publicUrl: PUBLIC,
    notify: async () => {
      pushed.push('device');
      return 'sent' as const;
    },
  };
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  let space = '';
  let projectType = '';
  let visit = '';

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
    const made = await json(
      await change({
        ops: [
          { op: 'app.create', app: { name: 'Projets' } },
          {
            op: 'type.create',
            appOp: 0,
            type: {
              name: 'Projet',
              fields: [
                { key: 'title', label: 'Titre', kind: 'text' },
                { key: 'due', label: 'Échéance', kind: 'date', time: true },
              ],
            },
          },
          {
            op: 'entry.create',
            type: null,
            typeOp: 1,
            values: { title: 'Toiture', due: '2027-03-10T10:00' },
          },
          {
            op: 'entry.create',
            type: null,
            typeOp: 1,
            values: { title: 'Peinture', due: '2026-12-22' },
          },
          { op: 'entry.create', type: null, values: { text: 'appeler le plombier' } },
        ],
      }),
    );
    if (!made.effects) throw new Error(JSON.stringify(made));
    projectType = made.effects[1].id;
    visit = made.effects[2].id;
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
  const routines = async (who = 'ada') =>
    (await json(await call('GET', `/v1/spaces/${space}/routines`, undefined, who)))
      .routines as Json[];

  const zone = 'Europe/Paris';
  const one = async () => (await routines()).at(-1)!;
  const add = async (when: Json, more: Json = {}) =>
    change({
      ops: [
        {
          op: 'routine.create',
          routine: {
            when: { kind: 'moments', ...when },
            what: { kind: 'remind', text: 'Penser au dossier' },
            where: 'email',
            timeZone: zone,
            ...more,
          },
        },
      ],
    });
  const set = async (values: Json) =>
    json(await change({ ops: [{ op: 'entry.update', entry: visit, values }] }));
  const clear = async () => {
    for (const r of await routines())
      await change({ ops: [{ op: 'routine.delete', routine: r.id }] });
    outbox.length = 0;
    pushed.length = 0;
  };
  const at = (r: Json) => r.nextRunAt?.slice(0, 16);

  it('C1 C8: a single reminder goes once, then is over; one already past is refused', async () => {
    expect((await add({ moments: [{ at: '2027-02-01T09:00' }] })).status).toBe(201);
    expect(at(await one())).toBe('2027-02-01T08:00');
    expect(await runDue(db, deps, new Date('2027-02-01T08:00:00Z'))).toBe(1);
    expect(outbox).toHaveLength(1);
    expect(await one()).toMatchObject({ nextRunAt: null, lastState: 'sent', paused: false });
    const late = await add({ moments: [{ at: '2020-02-01T09:00' }] });
    expect(late.status).toBe(400);
    expect((await json(late)).error.code).toBe('moment_past');
    // A time before a date needs to know whose date.
    expect((await add({ moments: [{ before: 1, unit: 'hour' }] })).status).toBe(400);
    expect(
      (await add({ entry: visit, field: 'title', moments: [{ before: 1, unit: 'hour' }] })).status,
    ).toBe(400);
    await clear();
  });

  it('C2 C3 C4: several moments, each its way; they follow the date, the bin and the undo', async () => {
    const made = await add({
      entry: visit,
      field: 'due',
      moments: [
        { before: 1, unit: 'week' },
        { before: 1, unit: 'day', time: '18:00' },
        { before: 1, unit: 'hour', where: 'device' },
      ],
    });
    expect(made.status).toBe(201);
    expect(at(await one())).toBe('2027-03-03T09:00');
    // The date moves: the reminder is not the same any more, without touching it.
    const moved = await set({ due: '2027-03-17T10:00' });
    expect(at(await one())).toBe('2027-03-10T09:00');
    await call('POST', `/v1/spaces/${space}/changes/${moved.id}/undo`, {}, 'ada');
    expect(at(await one())).toBe('2027-03-03T09:00');
    await set({ due: null });
    expect((await one()).nextRunAt).toBeNull();
    await set({ due: '2027-03-10T10:00' });
    // Deleted, it is silent; brought back, it speaks again.
    const gone = await json(await change({ ops: [{ op: 'entry.delete', entry: visit }] }));
    expect((await one()).nextRunAt).toBeNull();
    await call('POST', `/v1/spaces/${space}/changes/${gone.id}/undo`, {}, 'ada');
    expect(at(await one())).toBe('2027-03-03T09:00');

    for (const now of ['2027-03-03T09:00:00Z', '2027-03-09T17:00:00Z', '2027-03-10T08:00:00Z'])
      expect(await runDue(db, deps, new Date(now))).toBe(1);
    expect(outbox).toHaveLength(2);
    expect(outbox[0]!.text).toContain('Toiture');
    expect(outbox[0]!.text).toContain(`?e=${visit}`);
    expect(pushed).toHaveLength(1);
    expect((await one()).nextRunAt).toBeNull();
    await clear();
  });

  it('C5 C6: later adds a moment, done stops the rest, both undone; insisting ends with done', async () => {
    await add({
      entry: visit,
      field: 'due',
      moments: [{ before: 0, unit: 'minute' }],
      again: { every: 1, unit: 'day' },
    });
    await runDue(db, deps, new Date('2027-03-10T09:00:00Z'));
    expect(at(await one())).toBe('2027-03-11T09:00');
    await runDue(db, deps, new Date('2027-03-11T09:00:00Z'));
    expect(at(await one())).toBe('2027-03-12T09:00');
    expect(outbox).toHaveLength(2);
    const r = await one();
    const later = await json(
      await change({
        ops: [
          {
            op: 'routine.update',
            routine: r.id,
            values: {
              when: { ...r.when, moments: [...r.when.moments, { at: '2027-02-20T09:00' }] },
            },
          },
        ],
      }),
    );
    expect(at(await one())).toBe('2027-02-20T08:00');
    await call('POST', `/v1/spaces/${space}/changes/${later.id}/undo`, {}, 'ada');
    expect((await one()).when.moments).toHaveLength(1);
    const done = await json(
      await change({ ops: [{ op: 'routine.update', routine: r.id, values: { paused: true } }] }),
    );
    expect((await one()).nextRunAt).toBeNull();
    await call('POST', `/v1/spaces/${space}/changes/${done.id}/undo`, {}, 'ada');
    expect((await one()).nextRunAt).not.toBeNull();
    await clear();
  });

  it('C7: a collection gives the same moments to all its entries, the new ones included', async () => {
    await add({ type: projectType, field: 'due', moments: [{ before: 1, unit: 'hour' }] });
    expect(at(await one())).toBe('2027-03-10T08:00');
    await change({
      ops: [
        {
          op: 'entry.create',
          type: projectType,
          values: { title: 'Chaudière', due: '2027-02-02' },
        },
        {
          op: 'entry.create',
          type: projectType,
          values: { title: 'Fenêtres', due: '2027-02-02T09:00' },
        },
      ],
    });
    // Without an hour, a day starts at nine: both speak in one message.
    expect(at(await one())).toBe('2027-02-02T07:00');
    await runDue(db, deps, new Date('2027-02-02T07:00:00Z'));
    expect(outbox).toHaveLength(1);
    expect(outbox[0]!.text).toContain('Chaudière');
    expect(outbox[0]!.text).toContain('Fenêtres');
    expect(at(await one())).toBe('2027-03-10T08:00');
    await clear();
  });
});
