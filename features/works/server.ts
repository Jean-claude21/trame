import { Hono } from 'hono';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { decideWork, listWorks, startWork, watchWork, readWork } from './application.ts';
import type { WorksDeps } from './kept.ts';

/** The person's works (`/v1/me/works`), and a new one in a space. */
export function worksRoutes(deps: WorksDeps): Hono<AccountEnv> {
  const { db } = deps;
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.post('/v1/spaces/:id{[0-9a-f-]{36}}/works', member, async (c) =>
    c.json(
      await startWork(
        deps,
        c.get('account'),
        c.req.param('id'),
        await c.req.json().catch(() => null),
      ),
      201,
    ),
  );
  app.get('/v1/me/works', member, async (c) => {
    const space = c.req.query('space');
    return c.json({
      works: await listWorks(db, c.get('account'), {
        open: c.req.query('open') === '1',
        ...(space && /^[0-9a-f-]{36}$/.test(space) ? { spaceId: space } : {}),
      }),
    });
  });
  // With `since`, the answer comes when the work moves: one question, not one a second.
  app.get('/v1/me/works/:work{[0-9a-f-]{36}}', member, async (c) => {
    const since = c.req.query('since');
    const id = c.req.param('work');
    return c.json(
      since === undefined
        ? await readWork(db, c.get('account'), id)
        : await watchWork(db, c.get('account'), id, Number(since)),
    );
  });
  app.post('/v1/me/works/:work{[0-9a-f-]{36}}/decide', member, async (c) =>
    c.json(
      await decideWork(
        deps,
        c.get('account'),
        c.req.param('work'),
        await c.req.json().catch(() => null),
      ),
    ),
  );
  return app;
}
