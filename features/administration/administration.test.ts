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
import { ASSISTANT_MIGRATIONS } from '@trame/assistant';
import { ENTRIES_MIGRATIONS } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { PLANS_MIGRATIONS } from '@trame/plans';
import { SPACES_MIGRATIONS } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { likely } from './domain.ts';
import { administrationRoutes, SERVICES, type Overview, type Person } from './index.ts';

const url = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

describe('administration', () => {
  it('looks for what is typed, not for a pattern', () => {
    expect(likely(' A_b% ')).toBe('%a\\_b\\%%');
  });
});

describe.skipIf(!url)('administration (spec 066)', () => {
  let test: TestDatabase;
  let db: Database;
  const outbox: OutgoingMail[] = [];
  const admins = ['root@example.com'];
  const app = new Hono();
  const post = (path: string, body: unknown, cookie = '') =>
    app.request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: PUBLIC, cookie },
      body: JSON.stringify(body),
    });
  const get = (path: string, cookie = '') => app.request(path, { headers: { cookie } });
  const enter = async (path: string, email: string) =>
    (
      await post(path, { email, password: PASSWORD, confirm: PASSWORD, terms: true, locale: 'fr' })
    ).headers
      .get('set-cookie')!
      .split(';')[0]!;
  let root = '';
  let awa = '';
  const find = async (q: string) =>
    (await (await get(`/v1/admin/people?q=${encodeURIComponent(q)}`, root)).json()) as {
      total: number;
      people: Person[];
    };

  beforeAll(async () => {
    test = await createTestDatabase(url!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      FILES_MIGRATIONS,
      ASSISTANT_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      PLANS_MIGRATIONS,
    ]);
    const mailer = { send: async (mail: OutgoingMail) => void outbox.push(mail) };
    app.route(
      '/',
      accountsRoutes({ db, mailer, admins, publicUrl: PUBLIC, log: createLogger('error') }),
    );
    app.route(
      '/',
      administrationRoutes({
        db,
        admins,
        version: 'abc',
        services: Object.fromEntries(SERVICES.map((id) => [id, id === 'mail'])) as Record<
          (typeof SERVICES)[number],
          boolean
        >,
      }),
    );
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    awa = await enter('/auth/sign-up', 'awa@example.com');
    root = await enter('/auth/sign-up', 'root@example.com');
  }, 60_000);
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('is closed to a visitor, a member and an address nobody proved', async () => {
    expect((await get('/v1/admin/overview')).status).toBe(401);
    for (const cookie of [awa, root])
      for (const path of ['/v1/admin/overview', '/v1/admin/people'])
        expect((await get(path, cookie)).status).toBe(403);
    expect((await post('/v1/admin/people/x/plan', { act: 'stop' }, awa)).status).toBe(403);
    await post('/auth/forgot', { email: 'root@example.com' });
    const token = /token=([\w-]+)/.exec(outbox.at(-1)!.text)![1]!;
    await post('/auth/reset', { token, password: PASSWORD, confirm: PASSWORD });
    root = await enter('/auth/sign-in', 'root@example.com');
    expect((await get('/v1/admin/overview', root)).status).toBe(200);
  });

  it('says how long the first steps took, and nothing of what they hold (078 P4)', async () => {
    await withSystem(db, (c) =>
      c.query(
        `insert into journal (account_id, actor, kind, at, data)
         select id, email, k.kind, created_at + k.late, '{"secret":"x"}'::jsonb from accounts,
           (values ('change.applied', interval '3 minutes'), ('change.applied', interval '9 minutes'),
             ('routines.created', interval '2 hours')) k(kind, late)
         where email = 'awa@example.com'`,
      ),
    );
    const seen = await find('awa@');
    expect(seen.people[0]!.steps).toEqual({ kept: 3, reminder: 120, assistant: null });
    expect(JSON.stringify(seen)).not.toContain('secret');
  });

  it('counts people, spending and sales, and says what is connected', async () => {
    await withSystem(db, async (c) => {
      const { id } = (
        await c.query<{ id: string }>("select id from accounts where email = 'awa@example.com'")
      ).rows[0]!;
      await c.query(
        `insert into assistant_days (account_id, day, cost, call_seconds)
         values ($1, (now() at time zone 'utc')::date, 1500000, 90)`,
        [id],
      );
      await c.query(
        `insert into plan_orders (account_id, offer, sale, amount, currency, paid_at)
         values ($1, 'plus_month', 's1', '7', 'EUR', now()), (null, 'minutes', 's2', 'odd', 'EUR', now())`,
        [id],
      );
    });
    const seen = (await (await get('/v1/admin/overview', root)).json()) as Overview & {
      services: { id: string; on: boolean }[];
    };
    expect(seen.people).toEqual({ total: 2, fresh: 2, active: 0, plus: 0 });
    expect(seen.spent).toEqual({ today: 1500000, month: 1500000, callSeconds: 90 });
    expect(seen.sold).toEqual([{ currency: 'EUR', total: 7, sales: 2 }]);
    expect(seen.sales.map((s) => s.email).sort()).toEqual(['awa@example.com', null]);
    expect(seen.services.filter((s) => s.on).map((s) => s.id)).toEqual(['mail']);
  });

  it('offers a period and minutes, stops the period, and keeps a line of each', async () => {
    const id = (await find('AWA')).people[0]!.id;
    const act = (body: unknown, who = id) => post(`/v1/admin/people/${who}/plan`, body, root);
    expect((await act({ act: 'offer', months: 1 })).status).toBe(204);
    expect((await act({ act: 'minutes', minutes: 60 })).status).toBe(204);
    let person = (await find('awa')).people[0]!;
    expect(new Date(person.paidUntil!).getTime()).toBeGreaterThan(Date.now() + 27 * 864e5);
    expect(person).toMatchObject({ extraSeconds: 3600, callSeconds: 90, cost: 1500000 });
    expect((await act({ act: 'stop' })).status).toBe(204);
    person = (await find('awa')).people[0]!;
    expect(new Date(person.paidUntil!).getTime()).toBeLessThanOrEqual(Date.now() + 1000);
    expect(person.extraSeconds).toBe(3600);
    const lines = await withSystem(db, (c) =>
      c.query("select actor, kind from journal where kind like 'admin.%' order by id"),
    );
    expect(lines.rows).toEqual(
      ['offer', 'minutes', 'stop'].map((k) => ({
        actor: 'root@example.com',
        kind: `admin.plan_${k}`,
      })),
    );
    expect((await act({ act: 'offer', months: 99 })).status).toBe(400);
    expect((await act({ act: 'stop' }, 'nobody')).status).toBe(404);
  });

  it('shows how much, never what', async () => {
    const { total, people } = await find('_');
    expect({ total, people }).toEqual({ total: 0, people: [] });
    expect(Object.keys((await find('awa')).people[0]!).sort()).toEqual([
      'callSeconds',
      'changes',
      'cost',
      'createdAt',
      'email',
      'extraMicro',
      'extraSeconds',
      'id',
      'name',
      'paidUntil',
      'role',
      'signedInAt',
      'spaces',
      'steps',
    ]);
  });
});
