import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { MeResponse } from '@trame/contracts';
import { AppError, type Database, type Logger } from '@trame/platform';
import { resolveSession } from './application.ts';
import { ARRIVAL_MINUTES, SESSION_COOKIE, SESSION_DAYS, type Account } from './domain.ts';
import {
  arrive,
  finishArrival,
  identityOf,
  joinIdentity,
  leaveIdentity,
  readArrival,
} from './identity.ts';
import type { Identity } from './ports.ts';

const FLOW = 'trame_identity';
const ARRIVAL = 'trame_arrival';

/** What the browser keeps while the person is at Google: the proof it is the same one. */
interface Flow {
  state: string;
  verifier: string;
  invite?: string | undefined;
  next?: string | undefined;
  /** The settings page to go back to, when the account joins a Google account. */
  join?: string | undefined;
}

const short = (value: string | undefined) => (value && value.length <= 200 ? value : undefined);
const settingsPath = (value: string | undefined) =>
  value && /^\/s\/[0-9a-f-]{36}\/settings(\?tab=[a-z]+)?$/.test(value) ? value : undefined;

function readFlow(raw: string | undefined): Flow | null {
  try {
    const flow = JSON.parse(raw ?? '') as Flow;
    return flow.state && flow.verifier ? flow : null;
  } catch {
    return null;
  }
}

/** « Continue with Google »: start, come back, take the last step; join or leave from the settings. */
export function identityRoutes(
  options: Readonly<{
    db: Database;
    identity: Identity | null;
    admins: readonly string[];
    publicUrl: string;
    log: Logger;
    me: (account: Account) => MeResponse;
  }>,
): Hono {
  const { db, identity, admins, publicUrl, log, me } = options;
  const app = new Hono();
  const cookie = {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax' as const,
    secure: publicUrl.startsWith('https://'),
  };
  const session = { ...cookie, maxAge: SESSION_DAYS * 24 * 60 * 60 };

  app.get('/auth/ways', (c) => c.json({ identity: Boolean(identity) }));

  app.get('/auth/identity/start', (c) => {
    if (!identity) return c.redirect(`${publicUrl}/sign-in`);
    const flow: Flow = {
      state: randomBytes(24).toString('base64url'),
      verifier: randomBytes(48).toString('base64url'),
      invite: short(c.req.query('invite')),
      next: short(c.req.query('next')),
      join: settingsPath(c.req.query('join')),
    };
    setCookie(c, FLOW, JSON.stringify(flow), { ...cookie, maxAge: 10 * 60 });
    return c.redirect(identity.authUrl(flow.state, flow.verifier));
  });

  app.get(`/auth/${identity?.id ?? 'none'}/callback`, async (c) => {
    const flow = readFlow(getCookie(c, FLOW));
    deleteCookie(c, FLOW, { path: '/' });
    const back = (said: string) => {
      const to = new URL(flow?.join ?? '/sign-in', publicUrl);
      to.searchParams.set('identity', said);
      if (!flow?.join && flow?.invite) to.searchParams.set('invite', flow.invite);
      if (!flow?.join && flow?.next) to.searchParams.set('next', flow.next);
      return c.redirect(to.toString());
    };
    const code = c.req.query('code');
    if (!identity || !flow || c.req.query('state') !== flow.state) return back('failed');
    if (!code) return back('refused');
    try {
      const person = await identity.person(code, flow.verifier);
      if (flow.join) {
        const token = getCookie(c, SESSION_COOKIE);
        const account = token ? await resolveSession(db, token) : null;
        if (!account) return back('failed');
        await joinIdentity(db, account, person);
        return back('joined');
      }
      const arrival = await arrive(db, person, { admins });
      if (arrival.kind === 'in') setCookie(c, SESSION_COOKIE, arrival.token, session);
      else setCookie(c, ARRIVAL, arrival.token, { ...cookie, maxAge: ARRIVAL_MINUTES * 60 });
      const to = new URL('/arrive', publicUrl);
      if (flow.invite) to.searchParams.set('invite', flow.invite);
      if (flow.next) to.searchParams.set('next', flow.next);
      return c.redirect(to.toString());
    } catch (error) {
      if (error instanceof AppError)
        return back(error.code === 'identity_taken' ? 'taken' : 'failed');
      log.error('identity sign-in failed', { error });
      return back('failed');
    }
  });

  app.get('/auth/identity/arrival', async (c) => {
    const token = getCookie(c, ARRIVAL);
    const waiting = token ? await readArrival(db, token) : null;
    if (!waiting) throw new AppError('identity_expired', 404);
    return c.json(waiting);
  });

  app.post('/auth/identity/finish', async (c) => {
    const token = getCookie(c, ARRIVAL);
    if (!token) throw new AppError('identity_expired', 400);
    const input = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
    const entered = await finishArrival(db, token, input, { admins });
    deleteCookie(c, ARRIVAL, { path: '/' });
    setCookie(c, SESSION_COOKIE, entered.token, session);
    return c.json<MeResponse>(me(entered.account));
  });

  const mine = async (token: string | undefined) => {
    const account = token ? await resolveSession(db, token) : null;
    if (!account) throw new AppError('unauthenticated', 401);
    return account;
  };
  app.get('/v1/me/identity', async (c) => {
    const account = await mine(getCookie(c, SESSION_COOKIE));
    return c.json({ ready: Boolean(identity), email: await identityOf(db, account.id) });
  });
  app.delete('/v1/me/identity', async (c) => {
    await leaveIdentity(db, await mine(getCookie(c, SESSION_COOKIE)));
    return c.body(null, 204);
  });

  return app;
}
