import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { MeResponse } from '@trame/contracts';
import { AppError, type Database, type Logger } from '@trame/platform';
import {
  acceptTerms,
  requestReset,
  resetPassword,
  resolveSession,
  setLocale,
  setMascot,
  setName,
  signIn,
  signOut,
  signUp,
} from './application.ts';
import { photoOf, photoResponse, setFaces, setPhoto } from './photo.ts';
import {
  LOCALES,
  MASCOTS,
  needsTerms,
  roleFor,
  SESSION_COOKIE,
  SESSION_DAYS,
  type Account,
  type Locale,
  type Mascot,
} from './domain.ts';
import { identityRoutes } from './identity-routes.ts';
import type { Identity, Mailer } from './ports.ts';

export interface AccountsRoutesOptions {
  db: Database;
  mailer: Mailer;
  /** « Continue with Google »; null when this installation has no Google client. */
  identity?: Identity | null;
  admins: readonly string[];
  /** The console's public address: reset links point there, and writes must come from it. */
  publicUrl: string;
  log: Logger;
}

export type AccountEnv = { Variables: { account: Account } };
type Env = AccountEnv;

/** The header a file drop carries: a cross-site form cannot set it without a preflight. */
export const UPLOAD_HEADER = 'x-trame-upload';

/**
 * A write with the session cookie must come from the console itself: JSON only (a cross-site form
 * cannot send it without a preflight) and, when the browser says where it comes from, our origin.
 * A file drop (multipart) needs `x-trame-upload` and an origin that is ours, always.
 */
export function sameOrigin(publicUrl: string): MiddlewareHandler {
  const origin = new URL(publicUrl).origin;
  return async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      const from = c.req.header('origin');
      const type = c.req.header('content-type') ?? '';
      const json = type.startsWith('application/json');
      const upload =
        type.startsWith('multipart/form-data') &&
        c.req.header(UPLOAD_HEADER) === '1' &&
        from === origin;
      if (!(json || upload) || (from && from !== origin)) throw new AppError('forbidden', 403);
    }
    await next();
  };
}

/**
 * Who a request made inside the server acts for (spec 081): Trame's own tools ask the console's routes
 * in the person's place. A symbol of `env`, which nothing coming from the network can set.
 */
export const ACTING: unique symbol = Symbol('acting');

/**
 * Lets a route through only with a live session; with `terms`, only once the person accepted the
 * current terms. Puts the account in the context. Other features use it for their own routes.
 */
export function requireSession(
  db: Database,
  options: { terms?: boolean } = {},
): MiddlewareHandler<Env> {
  return async (c, next) => {
    const inside = (c.env as { [ACTING]?: Account } | undefined)?.[ACTING];
    const token = inside ? null : getCookie(c, SESSION_COOKIE);
    const account = inside ?? (token ? await resolveSession(db, token) : null);
    if (!account) throw new AppError('unauthenticated', 401);
    if (options.terms && needsTerms(account)) throw new AppError('terms_not_accepted', 403);
    c.set('account', account);
    await next();
  };
}

/** For the platform's own administrators: still listed today, whatever the last sign-in wrote. */
export function requireAdmin(db: Database, admins: readonly string[]): MiddlewareHandler<Env> {
  const signedIn = requireSession(db, { terms: true });
  return (c, next) =>
    signedIn(c, async () => {
      const account = c.get('account');
      if (account.role !== 'admin' || roleFor(account.email, admins) !== 'admin')
        throw new AppError('forbidden', 403);
      await next();
    });
}

async function body(c: Context): Promise<Record<string, unknown>> {
  return (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
}

export function accountsRoutes(options: AccountsRoutesOptions): Hono<Env> {
  const { db, mailer, admins, publicUrl, log } = options;
  const app = new Hono<Env>();
  const cookie = {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax' as const,
    secure: publicUrl.startsWith('https://'),
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
  const requireAccount = requireSession(db);

  app.use('/auth/*', sameOrigin(publicUrl));
  app.use('/v1/*', sameOrigin(publicUrl));

  app.route(
    '/',
    identityRoutes({ db, identity: options.identity ?? null, admins, publicUrl, log, me: toMe }),
  );

  app.post('/auth/sign-up', async (c) => {
    const { token, account } = await signUp(db, await body(c), { admins });
    setCookie(c, SESSION_COOKIE, token, cookie);
    return c.json<MeResponse>(toMe(account), 201);
  });

  app.post('/auth/sign-in', async (c) => {
    const { token, account } = await signIn(db, await body(c), { admins });
    setCookie(c, SESSION_COOKIE, token, cookie);
    return c.json<MeResponse>(toMe(account));
  });

  app.post('/auth/sign-out', async (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) await signOut(db, token);
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.body(null, 204);
  });

  // Always the same answer: nobody learns whether an address has an account.
  app.post('/auth/forgot', async (c) => {
    try {
      await requestReset(db, mailer, await body(c), { publicUrl });
    } catch (error) {
      log.error('reset e-mail not sent', { error });
    }
    return c.body(null, 204);
  });

  app.post('/auth/reset', async (c) => {
    await resetPassword(db, await body(c));
    return c.body(null, 204);
  });

  app.get('/v1/me', requireAccount, (c) => c.json<MeResponse>(toMe(c.get('account'))));

  app.post('/v1/me/terms', requireAccount, async (c) => {
    if ((await body(c)).accepted !== true) throw new AppError('terms_not_accepted', 400);
    return c.json<MeResponse>(toMe(await acceptTerms(db, c.get('account'))));
  });

  app.post('/v1/me/name', requireAccount, async (c) => {
    const account = c.get('account');
    const name = await setName(db, account, (await body(c)).name);
    return c.json<MeResponse>(toMe({ ...account, name }));
  });

  app.post('/v1/me/locale', requireAccount, async (c) => {
    const locale = (await body(c)).locale;
    if (!LOCALES.includes(locale as Locale)) throw new AppError('invalid_locale', 400);
    await setLocale(db, c.get('account'), locale as Locale);
    return c.body(null, 204);
  });

  app.post('/v1/me/mascot', requireAccount, async (c) => {
    const mascot = (await body(c)).mascot;
    if (!MASCOTS.includes(mascot as Mascot)) throw new AppError('invalid_mascot', 400);
    await setMascot(db, c.get('account'), mascot as Mascot);
    return c.body(null, 204);
  });

  app.get('/v1/me/photo', requireAccount, async (c) =>
    photoResponse(await photoOf(db, c.get('account').id)),
  );

  app.post('/v1/me/photo', requireAccount, async (c) => {
    await setPhoto(db, c.get('account'), (await body(c)).photo);
    return c.body(null, 204);
  });

  app.post('/v1/me/faces', requireAccount, async (c) => {
    const { on } = await body(c);
    if (typeof on !== 'boolean') throw new AppError('invalid_value', 400);
    await setFaces(db, c.get('account'), on);
    return c.body(null, 204);
  });

  return app;
}

function toMe(account: Account): MeResponse {
  return {
    id: account.id,
    email: account.email,
    name: account.name,
    role: account.role,
    locale: account.locale,
    mascot: account.mascot,
    faces: account.faces,
    photo: account.photo,
    termsAccepted: !needsTerms(account),
    termsAcceptedAt: account.termsAcceptedAt.toISOString(),
  };
}
