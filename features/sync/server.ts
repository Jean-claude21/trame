import { Hono } from 'hono';
import { requireSession, type AccountEnv } from '@trame/accounts';
import type { SyncDeps } from './engine.ts';
import {
  dropKey,
  keepKey,
  listClashes,
  listFollows,
  listSources,
  lookAt,
  originOf,
  placesOf,
  runMine,
  settle,
  startFollow,
  stopFollow,
} from './follows.ts';

/** What a person follows in their other tools (`/v1/me/follows`), and the tools themselves. */
export function syncRoutes(deps: SyncDeps, opened?: (type: string) => void): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const member = requireSession(deps.db, { terms: true });
  const body = (c: { req: { json: () => Promise<unknown> } }) => c.req.json().catch(() => ({}));

  app.get('/v1/me/sources', member, async (c) =>
    c.json({ sources: await listSources(deps, c.get('account')) }),
  );
  app.put('/v1/me/sources/:tool/key', member, async (c) => {
    const { key } = (await body(c)) as { key?: unknown };
    await keepKey(deps, c.get('account'), c.req.param('tool'), key);
    return c.body(null, 204);
  });
  app.delete('/v1/me/sources/:tool/key', member, async (c) => {
    await dropKey(deps, c.get('account'), c.req.param('tool'));
    return c.body(null, 204);
  });
  app.get('/v1/me/sources/:tool/places', member, async (c) =>
    c.json({ places: await placesOf(deps, c.get('account'), c.req.param('tool')) }),
  );
  app.get('/v1/me/sources/:tool/look', member, async (c) =>
    c.json(await lookAt(deps, c.get('account'), c.req.param('tool'), c.req.query('place') ?? '')),
  );

  app.get('/v1/me/follows', member, async (c) =>
    c.json({ follows: await listFollows(deps, c.get('account')) }),
  );
  app.post('/v1/me/follows', member, async (c) =>
    c.json(await startFollow(deps, c.get('account'), await body(c)), 201),
  );
  app.post('/v1/me/follows/:follow/run', member, async (c) => {
    await runMine(deps, c.get('account'), c.req.param('follow'));
    return c.json({ follows: await listFollows(deps, c.get('account')) });
  });
  app.delete('/v1/me/follows/:follow', member, async (c) =>
    c.json(await stopFollow(deps, c.get('account'), c.req.param('follow'), await body(c))),
  );
  app.get('/v1/me/follows/clashes', member, async (c) =>
    c.json({ clashes: await listClashes(deps, c.get('account')) }),
  );
  app.post('/v1/me/follows/:follow/settle', member, async (c) => {
    await settle(deps, c.get('account'), c.req.param('follow'), await body(c));
    return c.body(null, 204);
  });
  // A list was opened: what it follows is read again if it was not just now.
  app.post('/v1/me/follows/opened/:type', member, (c) => {
    opened?.(c.req.param('type'));
    return c.body(null, 204);
  });
  app.get('/v1/me/origins/:entry', member, async (c) =>
    c.json({ origins: await originOf(deps, c.get('account'), c.req.param('entry')) }),
  );
  return app;
}
