import { Hono } from 'hono';
import { AppError } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import {
  eraseBrowser,
  forgetSite,
  openView,
  patchSite,
  readBrowser,
  setHand,
  type BrowserDeps,
} from './application.ts';

/** The person's browser (`/v1/me/browser`): the live view, the hand, the sites signed in. */
export function browserRoutes(deps: BrowserDeps): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const member = requireSession(deps.db, { terms: true });

  app.get('/v1/me/browser', member, async (c) =>
    c.json(await readBrowser(deps.db, c.get('account'))),
  );
  app.post('/v1/me/browser/view', member, async (c) => {
    c.header('cache-control', 'no-store');
    return c.json(await openView(deps, c.get('account')));
  });
  app.post('/v1/me/browser/hand', member, async (c) => {
    const body = (await c.req.json().catch(() => null)) as { who?: unknown } | null;
    if (body?.who !== 'trame' && body?.who !== 'person') throw new AppError('invalid_hand', 400);
    return c.json(await setHand(deps, c.get('account'), body.who));
  });
  app.patch('/v1/me/browser/sites/:host', member, async (c) => {
    await patchSite(
      deps.db,
      c.get('account'),
      c.req.param('host'),
      await c.req.json().catch(() => null),
    );
    return c.body(null, 204);
  });
  app.delete('/v1/me/browser/sites/:host', member, async (c) => {
    await forgetSite(deps, c.get('account'), c.req.param('host'));
    return c.body(null, 204);
  });
  app.delete('/v1/me/browser', member, async (c) => {
    await eraseBrowser(deps, c.get('account').id);
    return c.body(null, 204);
  });
  return app;
}
