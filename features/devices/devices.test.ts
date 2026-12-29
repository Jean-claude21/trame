import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createLogger,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withAccount,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountsRoutes } from '@trame/accounts';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, entriesRoutes } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { ROUTINES_MIGRATIONS, routinesRoutes, runDue, type RoutineDeps } from '@trame/routines';
import { DEVICES_MIGRATIONS, devicesRoutes, notify, type Push } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('devices: reminders where the person is (spec 038)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: RoutineDeps;
  let space: string;
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const sent: { endpoint: string; notice: Json }[] = [];
  const answers: Record<string, 'sent' | 'gone' | 'failed'> = {};
  const mails: string[] = [];
  const push: Push = {
    publicKey: 'KEY',
    accepts: (t) => t.endpoint.startsWith('https://push.test/'),
    send: async (target, text) => {
      const answer = answers[target.endpoint] ?? 'sent';
      if (answer === 'sent') sent.push({ endpoint: target.endpoint, notice: JSON.parse(text) });
      return answer;
    },
  };

  const req = (method: string, path: string, who: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { 'content-type': 'application/json', cookie: cookies[who]!, origin: PUBLIC },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const add = (who: string, name: string) =>
    req('POST', '/v1/devices', who, {
      endpoint: `https://push.test/${name}`,
      p256dh: 'p',
      auth: 'a',
      label: name,
    });
  const devices = async (who: string) =>
    ((await (await req('GET', '/v1/devices', who)).json()) as Json).devices as Json[];
  const change = (body: unknown) => req('POST', `/v1/spaces/${space}/changes`, 'ada', body);
  const routine = async (what: Json, when: Json = { kind: 'daily', hour: 7 }) => {
    const r = await change({
      ops: [{ op: 'routine.create', routine: { when, what, where: 'device' } }],
    });
    const body = (await r.json()) as Json;
    if (r.status >= 300) throw new Error(JSON.stringify(body));
    return body.effects[0].id as string;
  };
  const run = async (id: string) =>
    (await (await req('POST', `/v1/spaces/${space}/routines/${id}/run`, 'ada')).json()) as Json;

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
      DEVICES_MIGRATIONS,
    ]);
    const mailer = { send: async (mail: { subject: string }) => void mails.push(mail.subject) };
    deps = {
      mailer,
      publicUrl: PUBLIC,
      notify: (accountId, notice) => notify(db, push, accountId, notice),
    };
    app = new Hono();
    app.route(
      '/',
      accountsRoutes({ db, mailer, admins: [], publicUrl: PUBLIC, log: createLogger('error') }),
    );
    app.route('/', entriesRoutes({ db }));
    app.route('/', routinesRoutes({ db, deps }));
    app.route('/', devicesRoutes({ db, push }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    for (const name of ['ada', 'pia']) {
      const r = await app.request('/auth/sign-up', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: PUBLIC },
        body: JSON.stringify({
          email: `${name}@example.com`,
          password: PASSWORD,
          confirm: PASSWORD,
          terms: true,
          locale: name === 'ada' ? 'fr' : 'en',
        }),
      });
      cookies[name] =
        `trame_session=${/trame_session=([^;]+)/.exec(r.headers.get('set-cookie')!)![1]}`;
      ids[name] = ((await r.json()) as Json).id;
    }
    space = await withSystem(db, async (c) => {
      const id = (
        await c.query(
          "insert into spaces (name, kind, created_by) values ('Moi', 'personal', $1) returning id",
          [ids.ada],
        )
      ).rows[0].id as string;
      await c.query('insert into members (space_id, account_id, role) values ($1, $2, $3)', [
        id,
        ids.ada,
        'owner',
      ]);
      return id;
    });
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('C2 C7: a browser registers once, is seen by its person only, and gets a trial', async () => {
    expect((await add('ada', 'phone')).status).toBe(201);
    expect((await add('ada', 'phone')).status).toBe(201);
    expect(await devices('ada')).toMatchObject([{ label: 'phone', lastSentAt: null }]);
    expect(await devices('pia')).toEqual([]);
    const rows = (who: string) =>
      withAccount(db, ids[who]!, async (c) => {
        await c.query(`set local role ${test.restrictedRole}`);
        return (await c.query('select id from devices')).rowCount;
      });
    expect([await rows('ada'), await rows('pia')]).toEqual([1, 0]);
    // An address that is not a browser's push service is never called.
    const made = await req('POST', '/v1/devices', 'ada', {
      endpoint: 'https://10.0.0.1/x',
      p256dh: 'p',
      auth: 'a',
      label: 'x',
    });
    expect(((await made.json()) as Json).error.code).toBe('device_unsupported');

    const [phone] = await devices('ada');
    expect(await (await req('POST', `/v1/devices/${phone!.id}/try`, 'ada')).json()).toEqual({
      state: 'sent',
    });
    expect(sent.at(-1)!.notice).toMatchObject({ body: 'Tes rappels arriveront ici.', path: '/' });
    expect((await devices('ada'))[0]!.lastSentAt).not.toBeNull();
    // Someone else's device is neither tried nor removed.
    expect(await (await req('POST', `/v1/devices/${phone!.id}/try`, 'pia')).json()).toEqual({
      state: 'no_device',
    });
    expect((await req('DELETE', `/v1/devices/${phone!.id}`, 'pia')).status).toBe(404);
    // The same browser, used by Pia now: it is hers, and no longer rings for Ada.
    await add('pia', 'phone');
    expect(await devices('ada')).toEqual([]);
    await add('ada', 'phone');
    expect(await devices('pia')).toEqual([]);
  });

  it('C1 C4: a routine reaches every device at its hour, its words first', async () => {
    await add('ada', 'desk');
    const id = await routine({ kind: 'remind', text: 'Arroser' });
    await withSystem(db, (c) =>
      c.query("update routines set next_run_at = now() - interval '1 minute'"),
    );
    sent.length = 0;
    expect(await runDue(db, deps)).toBe(1);
    expect(sent.map((s) => s.endpoint).sort()).toEqual([
      'https://push.test/desk',
      'https://push.test/phone',
    ]);
    expect(sent[0]!.notice).toEqual({ title: 'Arroser', body: 'Moi', path: `/s/${space}` });
    expect(await runDue(db, deps)).toBe(0);
    expect(mails).toEqual([]);

    // C5: one is gone: it leaves the list, the other still rings.
    answers['https://push.test/desk'] = 'gone';
    expect(await run(id)).toEqual({ state: 'sent', detail: null });
    expect((await devices('ada')).map((d) => d.label)).toEqual(['phone']);
    // The service does not answer: a failure, and the device stays.
    answers['https://push.test/phone'] = 'failed';
    expect(await run(id)).toEqual({ state: 'failed', detail: 'delivery_failed' });
    expect(await devices('ada')).toHaveLength(1);
    answers['https://push.test/phone'] = 'gone';
    expect(await run(id)).toEqual({ state: 'failed', detail: 'no_device' });
    expect(await devices('ada')).toEqual([]);
    delete answers['https://push.test/phone'];
  });

  it('C6 C8: a removed device rings no more; a reminder cannot wait in the chat', async () => {
    await add('ada', 'phone');
    const [phone] = await devices('ada');
    expect((await req('DELETE', `/v1/devices/${phone!.id}`, 'ada')).status).toBe(200);
    expect(await devices('ada')).toEqual([]);
    const refused = await change({
      ops: [
        {
          op: 'routine.create',
          routine: {
            when: { kind: 'daily', hour: 7 },
            what: { kind: 'remind', text: 'x' },
            where: 'chat',
          },
        },
      ],
    });
    expect(((await refused.json()) as Json).error.code).toBe('reminder_in_chat');
  });

  it('says so when this installation cannot send', async () => {
    const bare = new Hono().route('/', devicesRoutes({ db, push: null }));
    const seen = await bare.request('/v1/devices', { headers: { cookie: cookies.ada! } });
    expect(await seen.json()).toEqual({ publicKey: null, devices: [] });
  });
});
