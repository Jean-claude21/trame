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

describe.skipIf(!adminUrl)('a routine by several ways at once (spec 079)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const outbox: OutgoingMail[] = [];
  const seen: { title: string; body: string }[] = [];
  const phoned: string[] = [];
  let asked = 0;
  /** Ways that do not work at the moment. */
  const down = new Set<string>();
  const deps: RoutineDeps = {
    notify: async (_, notice) =>
      down.has('device') ? 'no_device' : (seen.push(notice), 'sent' as const),
    say: async (_, text) => !down.has('messenger') && (phoned.push(text), true),
    ask: async () => (asked++, { text: 'Trois offres intéressantes.', talk: 't1' }),
    mailer: {
      send: async (m: OutgoingMail) => {
        if (down.has('email')) throw new Error('down');
        outbox.push(m);
      },
    },
    publicUrl: PUBLIC,
  };
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  let space = '';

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

  const ALL = ['device', 'messenger', 'email'];
  const daily = { when: { kind: 'daily', hour: 7, minute: 30 }, timeZone: 'Europe/Paris' };
  const remind = (text: string, where?: unknown, more = {}) =>
    change({
      ops: [
        {
          op: 'routine.create',
          routine: { ...daily, what: { kind: 'remind', text }, where, ...more },
        },
      ],
    });
  const routines = async () =>
    (await json(await call('GET', `/v1/spaces/${space}/routines`, undefined, 'ada')))
      .routines as Json[];
  const at = new Date('2027-01-19T06:30:30Z');
  /** Everything is due now, and nothing was sent before. */
  const wake = async () => {
    outbox.length = seen.length = phoned.length = 0;
    await withSystem(db, (c) => c.query('update routines set next_run_at = $1', [at]));
    await runDue(db, deps, at);
  };
  const clear = async () => {
    down.clear();
    for (const r of await routines())
      await change({ ops: [{ op: 'routine.delete', routine: r.id }] });
  };

  it('W1 W2: each way receives it once; one that fails is told, all of them is a failure', async () => {
    await remind('Arroser', ALL);
    await wake();
    expect([seen.length, phoned.length, outbox.length]).toEqual([1, 1, 1]);
    expect((await routines())[0]).toMatchObject({ lastState: 'sent', lastDetail: null });
    down.add('messenger');
    await wake();
    expect([seen.length, phoned.length, outbox.length]).toEqual([1, 0, 1]);
    expect((await routines())[0]).toMatchObject({
      lastState: 'sent',
      lastDetail: 'messenger_not_linked',
    });
    down.add('device').add('email');
    await wake();
    expect((await routines())[0]).toMatchObject({
      lastState: 'failed',
      lastDetail: 'delivery_failed',
    });
    await clear();
  });

  it('W3: the same choice is written the same; changing it is undone', async () => {
    await remind('Arroser', 'email');
    const [made] = await routines();
    expect(made!.where).toBe('email');
    const set = async (where: unknown) =>
      json(await change({ ops: [{ op: 'routine.update', routine: made!.id, values: { where } }] }));
    const moved = await set(['messenger', 'email', 'messenger']);
    expect((await routines())[0]!.where).toEqual(['email', 'messenger']);
    // A version before this one reads the first way.
    expect(
      await withSystem(db, async (c) => (await c.query('select channel from routines')).rows),
    ).toEqual([{ channel: 'email' }]);
    await call('POST', `/v1/spaces/${space}/changes/${moved.id}/undo`, {}, 'ada');
    expect((await routines())[0]!.where).toBe('email');
    await set(['device']);
    expect((await routines())[0]!.where).toBe('device');
    // Taken away then brought back, it keeps all its ways.
    await set(ALL);
    const gone = await json(await change({ ops: [{ op: 'routine.delete', routine: made!.id }] }));
    await call('POST', `/v1/spaces/${space}/changes/${gone.id}/undo`, {}, 'ada');
    expect((await routines())[0]!.where).toEqual(['email', 'device', 'messenger']);
    await clear();
  });

  it('W4: the chat and the space stand alone, and no way at all is refused', async () => {
    for (const where of [[], ['email', 'chat'], ['email', 'space'], ['chat'], ['pigeon']])
      expect((await remind('Arroser', where)).status).toBe(400);
    const tidy = await change({
      ops: [
        {
          op: 'routine.create',
          routine: { ...daily, what: { kind: 'tidy' }, where: ['space', 'email'] },
        },
      ],
    });
    expect(tidy.status).toBe(400);
    expect(await routines()).toEqual([]);
  });

  it('W5: moments go by each of their ways, once', async () => {
    const once = (where?: unknown) => ({
      when: { kind: 'moments', moments: [{ at: '2030-02-01T09:00', ...(where ? { where } : {}) }] },
    });
    await remind('Contrôle technique', ['device', 'email'], once());
    await remind('Passeport', 'email', once(['messenger', 'device']));
    outbox.length = seen.length = phoned.length = 0;
    await runDue(db, deps, new Date('2030-02-01T08:00:00Z'));
    expect(seen.map((x) => x.title).sort()).toEqual(['Contrôle technique', 'Passeport']);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]!.text).toContain('Contrôle technique');
    expect(phoned.join()).toContain('Passeport');
    await clear();
  });

  it('W6: the morning goes by each way, with the reminders of that way', async () => {
    await change({
      ops: [
        {
          op: 'routine.create',
          routine: { ...daily, what: { kind: 'morning' }, where: ['device', 'messenger'] },
        },
      ],
    });
    await remind('Arroser', ['device', 'email']);
    await remind('Poubelles', 'messenger');
    await wake();
    // On the phone and the devices, one message; by e-mail, where no morning goes, the reminder alone.
    expect([seen.length, phoned.length, outbox.length]).toEqual([1, 1, 1]);
    const device = `${seen[0]!.title}\n${seen[0]!.body}`;
    expect(device).toContain('Arroser');
    expect(device).not.toContain('Poubelles');
    expect(phoned[0]).toContain('Poubelles');
    expect(phoned[0]).not.toContain('Arroser');
    expect(outbox[0]!.text).toContain('Arroser');
    await clear();
  });

  it('W7: work asked of Trame is done once, and its answer goes everywhere', async () => {
    await change({
      ops: [
        {
          op: 'routine.create',
          routine: { ...daily, what: { kind: 'ask', text: 'Cherche des offres' }, where: ALL },
        },
      ],
    });
    asked = 0;
    down.add('device');
    await wake();
    expect(asked).toBe(1);
    expect([seen.length, phoned.length, outbox.length]).toEqual([0, 1, 1]);
    expect(outbox[0]!.text).toContain('Trois offres intéressantes.');
    expect((await routines())[0]).toMatchObject({ lastState: 'sent', lastDetail: 'no_device' });
    await clear();
  });
});
