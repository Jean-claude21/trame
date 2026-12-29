import { timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import type { Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import type { Originals } from '@trame/files';
import {
  messengerStatus,
  newLinkCode,
  receive,
  setMessengerSpace,
  unlinkMessenger,
  type ReceiveDeps,
} from './application.ts';
import type { Incoming, Messenger } from './domain.ts';

export interface MessengerRoutesOptions {
  db: Database;
  originals: Originals;
  /** The bot, or null when no token is set on this installation. */
  messenger: Messenger | null;
  /** The secret the messenger sends back with each call, and where it calls (from the adapter). */
  secret: string | null;
  hook: { path: string; header: string };
  /** Reads Telegram's update body (the adapter's `readUpdate`). */
  read: (body: unknown) => Incoming | null;
  hear?: ReceiveDeps['hear'];
  tidiedAt?: ReceiveDeps['tidiedAt'];
  touched?: ReceiveDeps['touched'];
  onError?: (error: unknown) => void;
}

const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Settings › Services › Telegram (spec 015) and the bot's webhook. */
export function messengerRoutes(options: MessengerRoutesOptions): Hono<AccountEnv> {
  const { db, messenger } = options;
  const app = new Hono<AccountEnv>();
  const signedIn = requireSession(db, { terms: true });

  app.get('/v1/messenger', signedIn, async (c) =>
    c.json(await messengerStatus(db, messenger, c.get('account'))),
  );
  app.post('/v1/messenger/code', signedIn, async (c) =>
    c.json(await newLinkCode(db, messenger, c.get('account')), 201),
  );
  app.post('/v1/messenger', signedIn, async (c) => {
    await setMessengerSpace(db, c.get('account'), await c.req.json().catch(() => ({})));
    return c.json(await messengerStatus(db, messenger, c.get('account')));
  });
  app.delete('/v1/messenger', signedIn, async (c) => {
    await unlinkMessenger(db, c.get('account'));
    return c.json(await messengerStatus(db, messenger, c.get('account')));
  });

  app.post(options.hook.path, async (c) => {
    const given = c.req.header(options.hook.header) ?? '';
    if (!messenger || !options.secret || !same(given, options.secret))
      return c.json({ error: { code: 'unauthorized' } }, 401);
    const incoming = options.read(await c.req.json().catch(() => null));
    if (incoming) {
      try {
        const { originals, hear, tidiedAt, touched, onError } = options;
        await receive(
          {
            db,
            messenger,
            originals,
            onError,
            ...(hear ? { hear } : {}),
            ...(tidiedAt ? { tidiedAt } : {}),
            ...(touched ? { touched } : {}),
          },
          incoming,
        );
      } catch (error) {
        options.onError?.(error);
      }
    }
    // Always 200 once checked: Telegram would retry a failure for hours.
    return c.json({ ok: true });
  });

  return app;
}
