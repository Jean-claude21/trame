import { Hono } from 'hono';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { decideHeld, heldFor, tryRule, type RulesDeps } from './application.ts';

/** Trying a rule, and answering what it holds (spec 104). Making and changing one goes through a Change. */
export function rulesRoutes(deps: RulesDeps): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const member = requireSession(deps.db, { terms: true });
  app.get('/v1/me/held', member, async (c) =>
    c.json({ held: await heldFor(deps.db, c.get('account'), c.req.query('space')) }),
  );
  app.post('/v1/spaces/:id/routines/:rid/try', member, async (c) =>
    c.json(await tryRule(deps, c.get('account'), c.req.param('id'), c.req.param('rid'))),
  );
  app.post('/v1/spaces/:id/routines/:rid/held', member, async (c) =>
    c.json(
      await decideHeld(
        deps,
        c.get('account'),
        c.req.param('id'),
        c.req.param('rid'),
        await c.req.json().catch(() => null),
      ),
    ),
  );
  return app;
}
