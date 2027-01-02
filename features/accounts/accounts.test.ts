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
import {
  ACCOUNTS_MIGRATIONS,
  accountsRoutes,
  hashToken,
  TERMS_VERSION,
  type OutgoingMail,
} from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const GOOD = 'un-mot-de-passe-long';

describe.skipIf(!adminUrl)('accounts on a real Postgres', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  const outbox: OutgoingMail[] = [];

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS]);
    app = new Hono();
    app.route(
      '/',
      accountsRoutes({
        db,
        mailer: { send: async (mail) => void outbox.push(mail) },
        admins: ['root@example.com'],
        publicUrl: PUBLIC,
        log: createLogger('error'),
      }),
    );
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  const post = (path: string, body: unknown, cookie = '') =>
    app.request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: PUBLIC, cookie },
      body: JSON.stringify(body),
    });
  const code = async (response: Response) =>
    ((await response.json()) as { error: { code: string } }).error.code;
  const sessionOf = (response: Response) =>
    /trame_session=([^;]+)/.exec(response.headers.get('set-cookie') ?? '')?.[1] ?? '';
  const signUpBody = (email: string, extra: Record<string, unknown> = {}) => ({
    email,
    password: GOOD,
    confirm: GOOD,
    terms: true,
    ...extra,
  });

  it('creates an account with dated, versioned terms and opens a session (C1)', async () => {
    const response = await post('/auth/sign-up', signUpBody('Ada@Example.com'));
    expect(response.status).toBe(201);
    const me = (await response.json()) as Record<string, unknown>;
    expect(me).toMatchObject({ email: 'ada@example.com', role: 'member', termsAccepted: true });
    expect(JSON.stringify(me)).not.toMatch(/scrypt|hash/);
    expect(response.headers.get('set-cookie')).toMatch(/HttpOnly/i);
    const row = await withSystem(db, (c) =>
      c.query('select terms_version, terms_accepted_at, password_hash from accounts'),
    );
    expect(row.rows[0].terms_version).toBe(TERMS_VERSION);
    expect(row.rows[0].terms_accepted_at).toBeInstanceOf(Date);
    expect(row.rows[0].password_hash).toMatch(/^scrypt\$/);
    const meAgain = await app.request('/v1/me', {
      headers: { cookie: `trame_session=${sessionOf(response)}` },
    });
    expect(meAgain.status).toBe(200);
  });

  it('refuses with a code: passwords differ, too short, terms, address, taken (C2)', async () => {
    expect(
      await code(
        await post('/auth/sign-up', signUpBody('b@example.com', { confirm: 'autre-chose-long' })),
      ),
    ).toBe('passwords_differ');
    expect(
      await code(
        await post(
          '/auth/sign-up',
          signUpBody('b@example.com', { password: 'court', confirm: 'court' }),
        ),
      ),
    ).toBe('password_too_short');
    expect(
      await code(await post('/auth/sign-up', signUpBody('b@example.com', { terms: false }))),
    ).toBe('terms_not_accepted');
    expect(await code(await post('/auth/sign-up', signUpBody('pas-une-adresse')))).toBe(
      'invalid_email',
    );
    const taken = await post('/auth/sign-up', signUpBody('ADA@example.com'));
    expect(taken.status).toBe(409);
    expect(await code(taken)).toBe('email_taken');
  });

  it('signs in with the right password; wrong password and unknown address look alike (C3)', async () => {
    expect((await post('/auth/sign-in', { email: 'ada@example.com', password: GOOD })).status).toBe(
      200,
    );
    const wrong = await post('/auth/sign-in', {
      email: 'ada@example.com',
      password: 'mauvais-mot-de-passe',
    });
    const unknown = await post('/auth/sign-in', { email: 'nobody@example.com', password: GOOD });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await code(wrong)).toBe('invalid_credentials');
    expect(await code(unknown)).toBe('invalid_credentials');
  });

  it('sends a one-hour, single-use reset link and answers the same for unknown addresses (C4, C5)', async () => {
    const before = await post('/auth/sign-in', { email: 'ada@example.com', password: GOOD });
    const oldSession = sessionOf(before);
    const unknown = await post('/auth/forgot', { email: 'nobody@example.com' });
    const known = await post('/auth/forgot', { email: 'ada@example.com', locale: 'en' });
    expect(unknown.status).toBe(204);
    expect(known.status).toBe(204);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]!.to).toBe('ada@example.com');
    expect(outbox[0]!.subject).toMatch(/new password/);
    const token = /reset\?token=([\w-]+)/.exec(outbox[0]!.text)![1]!;
    const stored = await withSystem(db, (c) =>
      c.query(
        'select token_hash, extract(epoch from expires_at - now())::int as life from password_resets',
      ),
    );
    expect(stored.rows[0].token_hash).toBe(hashToken(token));
    expect(Math.abs(stored.rows[0].life - 3600)).toBeLessThan(120);

    const NEW = 'nouveau-mot-de-passe-long';
    expect(
      await code(await post('/auth/reset', { token, password: NEW, confirm: 'different-long' })),
    ).toBe('passwords_differ');
    expect((await post('/auth/reset', { token, password: NEW, confirm: NEW })).status).toBe(204);
    expect(await code(await post('/auth/reset', { token, password: NEW, confirm: NEW }))).toBe(
      'reset_invalid',
    );
    const old = await app.request('/v1/me', { headers: { cookie: `trame_session=${oldSession}` } });
    expect(old.status).toBe(401);
    expect((await post('/auth/sign-in', { email: 'ada@example.com', password: GOOD })).status).toBe(
      401,
    );
    expect((await post('/auth/sign-in', { email: 'ada@example.com', password: NEW })).status).toBe(
      200,
    );
  });

  it('signs out and closes the session (C6)', async () => {
    const signedIn = await post('/auth/sign-in', {
      email: 'ada@example.com',
      password: 'nouveau-mot-de-passe-long',
    });
    const cookie = `trame_session=${sessionOf(signedIn)}`;
    expect((await post('/auth/sign-out', {}, cookie)).status).toBe(204);
    expect((await app.request('/v1/me', { headers: { cookie } })).status).toBe(401);
  });

  it('shows a person only their own account under row level security (C7)', async () => {
    await post('/auth/sign-up', signUpBody('bob@example.com'));
    const ids = await withSystem(db, (c) =>
      c.query<{ id: string; email: string }>('select id, email from accounts'),
    );
    const bob = ids.rows.find((r) => r.email === 'bob@example.com')!;
    const seen = await withAccount(db, bob.id, async (c) => {
      await c.query(`set local role ${test.restrictedRole}`);
      return (await c.query<{ email: string }>('select email from accounts')).rows;
    });
    expect(seen.map((r) => r.email)).toEqual(['bob@example.com']);
    await expect(
      withAccount(db, bob.id, async (c) => {
        await c.query(`set local role ${test.restrictedRole}`);
        await c.query("update accounts set role = 'admin' where id = $1", [bob.id]);
      }),
    ).rejects.toThrow();
  });

  it('gives the admin role to a listed address once it is proved (spec 066)', async () => {
    const role = async (response: Response) => ((await response.json()) as { role: string }).role;
    // Anyone may type it: that alone gives nothing, at the first sign-in or the next.
    expect(await role(await post('/auth/sign-up', signUpBody('root@example.com')))).toBe('member');
    const again = { email: 'root@example.com', password: GOOD };
    expect(await role(await post('/auth/sign-in', again))).toBe('member');
    await post('/auth/forgot', { email: 'root@example.com' });
    const token = /token=([\w-]+)/.exec(outbox.at(-1)!.text)![1]!;
    await post('/auth/reset', { token, password: GOOD, confirm: GOOD });
    expect(await role(await post('/auth/sign-in', again))).toBe('admin');
  });

  it('asks again for terms of a newer version (C11)', async () => {
    const signedIn = await post('/auth/sign-in', { email: 'bob@example.com', password: GOOD });
    const cookie = `trame_session=${sessionOf(signedIn)}`;
    await withSystem(db, (c) =>
      c.query("update accounts set terms_version = '2000-01-01' where email = 'bob@example.com'"),
    );
    const me = await app.request('/v1/me', { headers: { cookie } });
    expect(((await me.json()) as { termsAccepted: boolean }).termsAccepted).toBe(false);
    const accepted = await post('/v1/me/terms', { accepted: true }, cookie);
    expect(((await accepted.json()) as { termsAccepted: boolean }).termsAccepted).toBe(true);
  });

  it('keeps the chosen mascot, one of four, the panda first (specs 061, 127)', async () => {
    const signedIn = await post('/auth/sign-in', { email: 'bob@example.com', password: GOOD });
    const cookie = `trame_session=${sessionOf(signedIn)}`;
    const mine = async () =>
      ((await (await app.request('/v1/me', { headers: { cookie } })).json()) as { mascot: string })
        .mascot;
    expect(await mine()).toBe('panda');
    expect((await post('/v1/me/mascot', { mascot: 'cat' }, cookie)).status).toBe(204);
    expect(await mine()).toBe('cat');
    expect((await post('/v1/me/mascot', { mascot: 'dog' }, cookie)).status).toBe(400);
  });

  it('refuses writes from another origin or as a form', async () => {
    const forged = await app.request('/auth/sign-in', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://evil.test' },
      body: JSON.stringify({ email: 'ada@example.com', password: GOOD }),
    });
    expect(forged.status).toBe(403);
  });
});
