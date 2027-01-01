import { Hono } from 'hono';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { answerThing, dayHands, myDay, startDay, type DayDeps } from './application.ts';

/** The person's day across their spaces: read, answered, begun. */
export function dayRoutes(deps: DayDeps): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const member = requireSession(deps.db, { terms: true });

  app.get('/v1/me/day', member, async (c) =>
    c.json(await myDay(deps, c.get('account'), c.req.query())),
  );
  app.post('/v1/me/day/hands', member, async (c) =>
    c.json({
      hands: await dayHands(deps, c.get('account'), await c.req.json().catch(() => null)),
    }),
  );
  app.post('/v1/me/day/start', member, async (c) =>
    c.json(await startDay(deps, c.get('account'), await c.req.json().catch(() => null)), 201),
  );
  app.post('/v1/me/day/:entry{[0-9a-f-]{36}}', member, async (c) =>
    c.json(
      await answerThing(
        deps.db,
        c.get('account'),
        c.req.param('entry'),
        await c.req.json().catch(() => null),
      ),
    ),
  );
  return app;
}
