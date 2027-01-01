import { UNDERSTANDING_MIGRATIONS } from '@trame/understanding';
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
import { PLANS_MIGRATIONS } from '@trame/plans';
import { STRUCTURE_MIGRATIONS, structureRoutes } from '@trame/structure';
import { ROUTINES_MIGRATIONS, routinesRoutes, runDue, type RoutineDeps } from '@trame/routines';
import { ENTRIES_MIGRATIONS, entriesRoutes } from '@trame/entries';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('the message of the morning (spec 075)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const outbox: OutgoingMail[] = [];
  const seen: { title: string; body: string }[] = [];
  let events: { title: string; start: string; allDay: boolean }[] = [];
  const deps: RoutineDeps = {
    notify: async (_, notice) => (seen.push(notice), 'sent'),
    today: async () => events,
    mailer: { send: async (m: OutgoingMail) => void outbox.push(m) },
    publicUrl: PUBLIC,
  };
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  let space = '';
  let project = '';
  let bought = '';

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      UNDERSTANDING_MIGRATIONS,
      ROUTINES_MIGRATIONS,
      PLANS_MIGRATIONS,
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
                { key: 'due', label: 'Échéance', kind: 'date', deadline: true },
                { key: 'fini', label: 'Fini', kind: 'checkbox' },
              ],
            },
          },
          {
            op: 'type.create',
            appOp: 0,
            type: {
              name: 'Achat',
              fields: [
                { key: 'title', label: 'Titre', kind: 'text' },
                { key: 'day', label: 'Jour', kind: 'date' },
              ],
            },
          },
        ],
      }),
    );
    if (!made.effects) throw new Error(JSON.stringify(made));
    project = made.effects[1].id;
    bought = made.effects[2].id;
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

  const morning = {
    when: { kind: 'daily', hour: 7, minute: 30 },
    what: { kind: 'morning' },
    where: 'device',
    timeZone: 'Europe/Paris',
  };
  /** 7:30 in Paris on that winter day. */
  const at = (day: string) => new Date(`${day}T06:30:30Z`);
  const wake = (day: string) =>
    withSystem(db, (c) => c.query('update routines set next_run_at = $1', [at(day)]));
  const entry = (type: string, values: Json) =>
    change({ ops: [{ op: 'entry.create', type, values }] });

  it('M2 M4: one for each person, silent when there is nothing to say', async () => {
    expect((await change({ ops: [{ op: 'routine.create', routine: morning }] })).status).toBe(201);
    const again = await change({ ops: [{ op: 'routine.create', routine: morning }] });
    expect((await json(again)).error.code).toBe('routine_exists');
    const mine = await json(await call('GET', '/v1/me/morning', undefined, 'ada'));
    expect(mine.routine).toMatchObject({ what: { kind: 'morning' }, where: 'device' });
    expect((await json(await call('GET', '/v1/me/morning', undefined, 'leo'))).routine).toBeNull();
    // Something bought today happened; it is not something to do.
    await entry(bought, { title: 'Pain', day: '2027-01-19' });
    await wake('2027-01-19');
    expect(await runDue(db, deps, at('2027-01-19'))).toBe(1);
    expect(seen).toEqual([]);
    const after = await json(await call('GET', '/v1/me/morning', undefined, 'ada'));
    expect(after.routine).toMatchObject({ lastState: 'nothing' });
    expect(after.routine.nextRunAt).toBe('2027-01-20T06:30:00.000Z');
  });

  it('M1 M3: the calendar at the person’s hour, what is due or late, and the reminders of that minute', async () => {
    await entry(project, { title: 'Toiture', due: '2027-01-20' });
    await entry(project, { title: 'Peinture', due: '2027-01-17' });
    await entry(project, { title: 'Carrelage', due: '2027-01-18', fini: true });
    events = [
      { title: 'Dentiste', start: '2027-01-20T13:15:00Z', allDay: false },
      { title: 'Anniversaire de Léa', start: '2027-01-20', allDay: true },
    ];
    const remind = (text: string, where: string) =>
      change({
        ops: [
          {
            op: 'routine.create',
            routine: { ...morning, what: { kind: 'remind', text }, where },
          },
        ],
      });
    await remind('Arroser les tomates', 'device');
    await remind('Sortir les poubelles', 'email');
    await change(
      { ops: [{ op: 'entry.create', type: project, values: { title: 'Toit' } }] },
      'pia',
    );
    outbox.length = 0;
    await wake('2027-01-20');
    expect(await runDue(db, deps, at('2027-01-20'))).toBe(3);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.title).toBe('Mercredi 20 janvier : 6 choses');
    expect(seen[0]!.body.split('\n')).toEqual([
      '14:15 Dentiste',
      'Arroser les tomates',
      'Échéance : Toiture',
      'Toute la journée : Anniversaire de Léa',
      'En retard de 3 jours : Peinture',
      '1 proposition attend ton accord',
    ]);
    // Another way is another message: that one is sent as before.
    expect(outbox.map((x) => x.text).join()).toContain('Sortir les poubelles');
  });

  it('M5: the calendar down, the message goes; a space left is not in it', async () => {
    seen.length = 0;
    const down: RoutineDeps = {
      ...deps,
      today: async () => {
        throw new Error('down');
      },
    };
    await wake('2027-01-20');
    await runDue(db, down, at('2027-01-20'));
    expect(seen).toHaveLength(1);
    expect(seen[0]!.body).toContain('Toiture');
    expect(seen[0]!.body).not.toContain('Dentiste');
    seen.length = 0;
    await withSystem(db, (c) =>
      c.query('delete from members where space_id = $1 and account_id = $2', [space, ids.ada]),
    );
    await wake('2027-01-20');
    await runDue(db, deps, at('2027-01-20'));
    expect(seen).toEqual([]);
  });
});
