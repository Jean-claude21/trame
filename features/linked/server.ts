import { Hono } from 'hono';
import type { Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { leaveLinked, listLinked, setLinked, type LinkedDeps } from './application.ts';

/** « Accounts » (`/v1/me/linked`): everything connected, paused or disconnected from one page. */
export function linkedRoutes(db: Database, deps: LinkedDeps): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.get('/v1/me/linked', member, async (c) => c.json(await listLinked(deps, c.get('account'))));
  app.patch('/v1/me/linked/:kind/:id', member, async (c) => {
    const body = await c.req.json().catch(() => null);
    await setLinked(deps, c.get('account'), c.req.param('kind'), c.req.param('id'), body);
    return c.body(null, 204);
  });
  app.delete('/v1/me/linked/:kind/:id', member, async (c) =>
    c.json(await leaveLinked(deps, c.get('account'), c.req.param('kind'), c.req.param('id'))),
  );
  return app;
}
