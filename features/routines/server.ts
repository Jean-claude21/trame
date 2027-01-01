import { Hono } from 'hono';
import type { Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { runRoutineNow } from './running.ts';
import { listRoutines, onlyOne } from './saved.ts';
import type { RoutineDeps } from './speaking.ts';

/**
 * `GET /v1/spaces/:id/routines`: the routines of a space. `POST .../routines/:rid/run`: runs one
 * now (« Essayer maintenant »). Creating, changing and removing go through a Change (spec 014).
 */
export function routinesRoutes(options: { db: Database; deps: RoutineDeps }): Hono<AccountEnv> {
  const { db, deps } = options;
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.get('/v1/spaces/:id/routines', member, async (c) =>
    c.json({ routines: await listRoutines(db, c.get('account'), c.req.param('id')) }),
  );

  // The person's one message of the morning, whichever space holds it (spec 075).
  app.get('/v1/me/morning', member, async (c) =>
    c.json({ routine: await onlyOne(db, c.get('account'), 'morning') }),
  );
  // The one that looks for what to propose (spec 083).
  app.get('/v1/me/ideas/routine', member, async (c) =>
    c.json({ routine: await onlyOne(db, c.get('account'), 'ideas') }),
  );

  app.post('/v1/spaces/:id/routines/:rid/run', member, async (c) =>
    c.json(await runRoutineNow(db, deps, c.get('account'), c.req.param('id'), c.req.param('rid'))),
  );

  return app;
}
