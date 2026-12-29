// Here rather than in plans: its limits are asked by spaces, which plans must not know.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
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
import { SPACES_MIGRATIONS, spacesRoutes } from './index.ts';
import {
  addMonths,
  callSeconds,
  callSpent,
  needPlusIn,
  planOf,
  PLANS_MIGRATIONS,
  plansRoutes,
  sellPlans,
  tellEnds,
  OFFER_IDS,
  type OfferId,
  type Store,
} from '@trame/plans';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';
const SECRET = 'good';
/** The stand-in store's products: the real one is tested in its adapter. */
const PRODUCTS: Record<string, OfferId> = {
  prd_month: 'plus_month',
  prd_year: 'plus_year',
  prd_min: 'minutes',
};
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)('plans: limits, payment and the end of a period (spec 064)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const outbox: OutgoingMail[] = [];
  const odd: string[] = [];
  const asked: Json[] = [];
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const mailer = { send: async (mail: OutgoingMail) => void outbox.push(mail) };

  const send = (method: string, path: string, body?: unknown, who?: string) =>
    app.request(path, {
      method,
      headers: {
        'content-type': 'application/json',
        origin: PUBLIC,
        cookie: who ? cookies[who]! : '',
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const json = async (r: Response | Promise<Response>) => (await (await r).json()) as Json;

  /** What the store sends when a sale is paid. */
  const pulse = (over: Json = {}, secret = SECRET) => {
    const body = JSON.stringify({
      event: 'successful.sale',
      sale: {
        id: 'sal_1',
        status: 'completed',
        amount: { value: 7, currency: 'EUR' },
        custom_metadata: null,
        ...over.sale,
      },
      product: { id: over.product ?? 'prd_month' },
      customer: { email: over.email ?? 'ada@example.com' },
    });
    return app.request('/v1/store/events', {
      method: 'POST',
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'x-signature': secret,
      },
      body,
    });
  };

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      PLANS_MIGRATIONS,
    ]);
    const store: Store = {
      offers: OFFER_IDS,
      checkout: async (input) => {
        if (input.phone === '0639980123') return { refused: 'phone' };
        if (input.phone === '0600000000') throw new Error('the store is down');
        asked.push(input);
        return 'https://store.test/pay';
      },
      read: (body, header) => {
        if (header('x-signature') !== SECRET) return 'forged';
        const { sale, product, customer } = JSON.parse(body) as Json;
        const offer = PRODUCTS[product.id];
        if (!offer) return null;
        const { value, currency } = sale.amount;
        const order = sale.custom_metadata?.order ?? null;
        return { id: sale.id, offer, order, email: customer.email, amount: `${value}`, currency };
      },
    };
    app = new Hono();
    app.route(
      '/',
      accountsRoutes({
        db,
        mailer,
        admins: ['boss@example.com'],
        publicUrl: PUBLIC,
        log: createLogger('error'),
      }),
    );
    app.route('/', spacesRoutes({ db, mailer, publicUrl: PUBLIC }));
    app.route(
      '/',
      plansRoutes({ db, store, mailer, publicUrl: PUBLIC, onOdd: (m) => void odd.push(m) }),
    );
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    for (const name of ['ada', 'bob', 'boss']) {
      const r = await send('POST', '/auth/sign-up', {
        email: `${name}@example.com`,
        password: PASSWORD,
        confirm: PASSWORD,
        terms: true,
        locale: 'fr',
      });
      cookies[name] =
        `trame_session=${/trame_session=([^;]+)/.exec(r.headers.get('set-cookie')!)![1]}`;
      ids[name] = ((await r.json()) as Json).id;
      await send('GET', '/v1/spaces', undefined, name);
    }
    sellPlans(true);
  });
  afterEach(() => void sellPlans(true));
  afterAll(async () => {
    sellPlans(false);
    await db?.end();
    await test?.drop();
  });

  it('keeps the free plan to its own space, and limits nothing where nothing is sold', async () => {
    const refused = await send('POST', '/v1/spaces', { name: 'Club' }, 'ada');
    expect(refused.status).toBe(402);
    expect(((await refused.json()) as Json).error.code).toBe('plan_spaces');
    await expect(withSystem(db, (c) => needPlusIn(c, ids.ada!))).rejects.toMatchObject({
      code: 'plan_plus',
    });
    expect(await callSeconds(db, ids.ada!, 0)).toBe(600);
    sellPlans(false);
    expect((await send('POST', '/v1/spaces', { name: 'Libre' }, 'bob')).status).toBe(201);
    expect(await callSeconds(db, ids.ada!, 0)).toBeNull();
  });

  it('opens the checkout with an order, and gives nothing before the payment', async () => {
    const space = (await json(send('GET', '/v1/spaces', undefined, 'ada'))).spaces[0].id;
    const buy = (over: Json = {}) =>
      send(
        'POST',
        '/v1/me/plan/checkout',
        {
          offer: 'plus_month',
          firstName: 'Ada',
          lastName: 'L',
          phone: '06 12 34 56 78',
          country: 'FR',
          space,
          ...over,
        },
        'ada',
      );
    expect(await json(buy())).toEqual({ url: 'https://store.test/pay' });
    expect(asked[0]).toMatchObject({
      offer: 'plus_month',
      email: 'ada@example.com',
      phone: '0612345678',
      country: 'FR',
      back: `${PUBLIC}/s/${space}/settings?tab=plan&paid=plus_month`,
    });
    expect((await buy({ phone: 'abc' })).status).toBe(400);
    const wrong = await buy({ phone: '06 39 98 01 23' });
    expect([wrong.status, (await wrong.json()) as Json]).toEqual([
      400,
      { error: { code: 'phone_refused' } },
    ]);
    const down = await buy({ phone: '06 00 00 00 00' });
    expect([down.status, (await down.json()) as Json]).toEqual([
      502,
      { error: { code: 'store_unreachable' } },
    ]);
    expect(odd.splice(0)).toEqual(['the store opened no payment']);
    expect((await planOf(db, ids.ada!)).plan).toBe('free');
  });

  it('refuses an event that is not signed by the store', async () => {
    expect((await pulse({}, 'wrong')).status).toBe(401);
    expect(odd).toEqual(['a store event without a good signature']);
    expect((await planOf(db, ids.ada!)).plan).toBe('free');
  });

  it('counts a sale once, for the order it answers, even sent twice at once', async () => {
    const sale = { custom_metadata: { order: asked[0]!.order } };
    // Another address at the store: the order says whose it is.
    const both = await Promise.all([
      json(pulse({ sale, email: 'other@example.com' })),
      json(pulse({ sale, email: 'other@example.com' })),
    ]);
    expect(both.map((b) => b.settled).sort()).toEqual(['known', 'paid']);
    const mine = await json(send('GET', '/v1/me/plan', undefined, 'ada'));
    expect(mine.plan).toBe('plus');
    expect(new Date(mine.until).getTime()).toBeLessThan(Date.now() + 32 * 86_400_000);
    expect(mine.purchases).toHaveLength(1);
    expect(outbox.filter((m) => m.subject.includes('paiement'))).toHaveLength(1);
  });

  it('extends from the end when paid early, by the address without an order', async () => {
    const before = (await planOf(db, ids.ada!)).until!;
    expect(await json(pulse({ sale: { id: 'sal_2' }, email: 'ADA@example.com' }))).toEqual({
      settled: 'paid',
    });
    expect((await planOf(db, ids.ada!)).until).toEqual(addMonths(before, 1));
    // A product that is not ours, and a buyer without an account.
    expect((await json(pulse({ product: 'prd_else', sale: { id: 'x' } }))).settled).toBeNull();
    expect((await json(pulse({ sale: { id: 'y' }, email: 'no@one.test' }))).settled).toBe('nobody');
    expect(odd).toContain('a sale for no account');
  });

  it('opens three spaces and five people with Plus, invitations included', async () => {
    const club = await json(send('POST', '/v1/spaces', { name: 'Club' }, 'ada'));
    expect((await send('POST', '/v1/spaces', { name: 'Foyer' }, 'ada')).status).toBe(201);
    expect((await send('POST', '/v1/spaces', { name: 'Quatre' }, 'ada')).status).toBe(402);
    const invite = (n: number) =>
      send(
        'POST',
        `/v1/spaces/${club.id}/invitations`,
        { email: `p${n}@example.com`, role: 'edit' },
        'ada',
      );
    for (const n of [1, 2, 3, 4]) expect((await invite(n)).status).toBe(201);
    expect((await json(invite(5))).error.code).toBe('plan_people');
    // The same person again replaces their invitation: it takes no more room.
    expect((await invite(4)).status).toBe(201);
  });

  it('uses the month first, then the minutes bought, which stay', async () => {
    await pulse({ sale: { id: 'sal_3' }, product: 'prd_min', email: 'bob@example.com' });
    expect(await callSeconds(db, ids.bob!, 0)).toBe(600 + 3600);
    await callSpent(db, ids.bob!, 0, 500);
    expect((await planOf(db, ids.bob!)).extraSeconds).toBe(3600);
    await callSpent(db, ids.bob!, 500, 400);
    expect((await planOf(db, ids.bob!)).extraSeconds).toBe(3300);
    // 900 used: what is left is what remains of those bought.
    expect(await callSeconds(db, ids.bob!, 900)).toBe(900 + 3300);
    expect((await planOf(db, ids.bob!)).plan).toBe('free');
  });

  it('tells the end once before and once after; nothing is taken away', async () => {
    const until = (await planOf(db, ids.ada!)).until!;
    const deps = { db, mailer, publicUrl: PUBLIC };
    outbox.length = 0;
    const days = (n: number) => new Date(until.getTime() + n * 86_400_000);
    expect(await tellEnds(deps, days(-10))).toBe(0);
    expect(await tellEnds(deps, days(-6))).toBe(1);
    expect(await tellEnds(deps, days(-5))).toBe(0);
    expect(await tellEnds(deps, days(1))).toBe(1);
    expect(await tellEnds(deps, days(2))).toBe(0);
    expect(outbox.map((m) => m.subject)).toEqual([
      expect.stringContaining('se termine'),
      expect.stringContaining('forfait gratuit'),
    ]);
    await withSystem(db, (c) =>
      c.query("update plans set paid_until = now() - interval '1 day' where account_id = $1", [
        ids.ada,
      ]),
    );
    const { spaces } = await json(send('GET', '/v1/spaces', undefined, 'ada'));
    expect(spaces).toHaveLength(3);
    const club = spaces.find((s: Json) => s.name === 'Club').id;
    const renamed = await send('PATCH', `/v1/spaces/${club}`, { name: 'Le club' }, 'ada');
    expect(renamed.status).toBe(204);
    const more = { email: 'z@example.com', role: 'read' };
    const refused = await send('POST', `/v1/spaces/${club}/invitations`, more, 'ada');
    expect(refused.status).toBe(402);
  });

  it('gives an administrator Plus without an end, and shows nobody the plan of another', async () => {
    // The role itself is earned in accounts (a listed address, proved).
    await withSystem(db, (c) =>
      c.query("update accounts set role = 'admin' where id = $1", [ids.boss]),
    );
    expect(await planOf(db, ids.boss!)).toEqual({ plan: 'plus', until: null, extraSeconds: 0 });
    expect((await json(send('GET', '/v1/me/plan', undefined, 'bob'))).purchases).toHaveLength(1);
    expect((await send('GET', '/v1/me/plan')).status).toBe(401);
  });
});
