import { Hono } from 'hono';
import { requireSession, type Account, type AccountEnv } from '@trame/accounts';
import type { Database } from '@trame/platform';
import { offeredApps, takeReady } from './application.ts';

export function readyRoutes({ db }: { db: Database }): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });
  // In the language on screen, which may not be the account's.
  const shown = (asked: unknown, account: Account) =>
    asked === 'fr' || asked === 'en' ? asked : account.locale;
  app.get('/v1/ready', member, (c) =>
    c.json({ apps: offeredApps(shown(c.req.query('locale'), c.get('account'))) }),
  );
  app.post('/v1/spaces/:space/ready/:app', member, async (c) => {
    const said = (await c.req.json().catch(() => ({}))) as {
      timeZone?: unknown;
      locale?: unknown;
    };
    const { space, app: id } = c.req.param();
    const timeZone = typeof said.timeZone === 'string' ? said.timeZone : undefined;
    const account = c.get('account');
    const locale = shown(said.locale, account);
    return c.json(await takeReady(db, account, space, id, { timeZone, locale }), 201);
  });
  return app;
}
