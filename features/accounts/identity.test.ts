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
import { ACCOUNTS_MIGRATIONS, accountsRoutes, localIdentity } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const GOOD = 'un-mot-de-passe-long';

/** A browser: it keeps the cookies it is given. */
function browser(app: Hono) {
  const jar = new Map<string, string>();
  const go = async (path: string, init: RequestInit = {}) => {
    const response = await app.request(path, {
      ...init,
      headers: {
        'content-type': 'application/json',
        cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
      },
    });
    for (const line of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(line)!;
      if (/max-age=0/i.test(line)) jar.delete(name!);
      else jar.set(name!, value!);
    }
    return response;
  };
  const post = (path: string, body: unknown) =>
    go(path, { method: 'POST', body: JSON.stringify(body) });
  /** Leaves for Google and comes back as `who`; gives the page the person lands on. */
  const identity = async (who: string, query = '', tamper = '') => {
    const left = await go(`/auth/identity/start${query}`);
    const state = new URL(left.headers.get('location')!).searchParams.get('state')! + tamper;
    const back = await go(`/auth/local/callback?code=${who}&state=${state}`);
    return back.headers.get('location')!.replace(PUBLIC, '');
  };
  return { go, post, identity, jar };
}

describe.skipIf(!adminUrl)('continue with an outside identity (spec 060)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;

  const build = (identity = true) => {
    const made = new Hono();
    made.route(
      '/',
      accountsRoutes({
        db,
        mailer: { send: async () => {} },
        identity: identity ? localIdentity({ callbackUrl: `${PUBLIC}/auth/local/callback` }) : null,
        admins: [],
        publicUrl: PUBLIC,
        log: createLogger('error'),
      }),
    );
    made.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    return made;
  };
  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS]);
    app = build();
  }, 30_000);
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  const me = async (b: ReturnType<typeof browser>) =>
    (await (await b.go('/v1/me')).json()) as { email?: string; name?: string };

  it('creates an account only once the terms are accepted, then opens it at once (C2, C3)', async () => {
    const ada = browser(app);
    expect(await ada.identity('ada')).toBe('/arrive');
    expect((await me(ada)).email).toBeUndefined();
    expect(await (await ada.go('/auth/identity/arrival')).json()).toEqual({
      email: 'ada@example.com',
      name: 'Ada',
      known: false,
    });
    expect((await ada.post('/auth/identity/finish', {})).status).toBe(400);
    expect((await ada.post('/auth/identity/finish', { terms: true, locale: 'en' })).status).toBe(
      200,
    );
    expect(await me(ada)).toMatchObject({ email: 'ada@example.com', name: 'Ada', locale: 'en' });
    // Spent: the same arrival opens nothing twice.
    expect((await ada.post('/auth/identity/finish', { terms: true })).status).toBe(400);
    const terms = await withSystem(db, (c) =>
      c.query("select terms_accepted_at from accounts where email = 'ada@example.com'"),
    );
    expect(terms.rows[0]).toBeTruthy();

    const later = browser(app);
    await later.identity('ada');
    expect((await me(later)).email).toBe('ada@example.com');
  });

  it('never opens an existing account by its address alone (C4)', async () => {
    const owner = browser(app);
    await owner.post('/auth/sign-up', {
      email: 'bob@example.com',
      password: GOOD,
      confirm: GOOD,
      terms: true,
    });
    const back = browser(app);
    await back.identity('bob');
    expect((await me(back)).email).toBeUndefined();
    expect((await back.post('/auth/identity/finish', { terms: true })).status).toBe(401);
    expect((await back.post('/auth/identity/finish', { password: 'autre-mot-long' })).status).toBe(
      401,
    );
    expect((await back.post('/auth/identity/finish', { password: GOOD })).status).toBe(200);
    expect((await me(back)).email).toBe('bob@example.com');
    const next = browser(app);
    await next.identity('bob');
    expect((await me(next)).email).toBe('bob@example.com');
  });

  it('refuses another state, an unverified address and a trip that did not start here (C5)', async () => {
    const eve = browser(app);
    expect(await eve.identity('eve', '', 'x')).toBe('/sign-in?identity=failed');
    expect(await eve.identity('unverified-eve')).toBe('/sign-in?identity=failed');
    const cold = await eve.go('/auth/local/callback?code=ada&state=');
    expect(cold.headers.get('location')).toBe(`${PUBLIC}/sign-in?identity=failed`);
    await eve.go('/auth/identity/start');
    const closed = await eve.go(
      `/auth/local/callback?error=access_denied&state=${JSON.parse(decodeURIComponent(eve.jar.get('trame_identity')!)).state}`,
    );
    expect(closed.headers.get('location')).toBe(`${PUBLIC}/sign-in?identity=refused`);
    expect((await me(eve)).email).toBeUndefined();
  });

  it('keeps the invitation and the assistant that were waiting (C6)', async () => {
    const zoe = browser(app);
    expect(await zoe.identity('zoe', '?invite=abc')).toBe('/arrive?invite=abc');
  });

  it('joins and leaves from the settings, one identity for one account (C7)', async () => {
    const eva = browser(app);
    await eva.post('/auth/sign-up', {
      email: 'eva@example.com',
      password: GOOD,
      confirm: GOOD,
      terms: true,
    });
    const settings = '/s/00000000-0000-4000-8000-000000000000/settings?tab=account';
    const join = `?join=${encodeURIComponent(settings)}`;
    expect(await eva.identity('ada', join)).toBe(`${settings}&identity=taken`);
    expect(await eva.identity('eva.perso', join)).toBe(`${settings}&identity=joined`);
    expect(await (await eva.go('/v1/me/identity')).json()).toEqual({
      ready: true,
      email: 'eva.perso@example.com',
    });
    const phone = browser(app);
    await phone.identity('eva.perso');
    expect((await me(phone)).email).toBe('eva@example.com');
    expect((await eva.go('/v1/me/identity', { method: 'DELETE' })).status).toBe(204);
    const gone = browser(app);
    await gone.identity('eva.perso');
    expect((await me(gone)).email).toBeUndefined();
    // Only a settings page may be asked back.
    expect(await eva.identity('x', `?join=${encodeURIComponent('https://evil.test')}`)).toBe(
      '/arrive',
    );
  });

  it('says it is absent where no client is set (C8)', async () => {
    const without = browser(build(false));
    expect(await (await without.go('/auth/ways')).json()).toEqual({ identity: false });
  });
});
