import { Hono } from 'hono';
import type { Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { previewType, readStructure } from './application.ts';

/**
 * `GET /v1/spaces/:id/structure`: the map. `POST /v1/spaces/:id/types/check`: the guard's answer
 * for a would-be type, without writing. Writes open with the single pipe (spec 005).
 */
export function structureRoutes(options: { db: Database }): Hono<AccountEnv> {
  const { db } = options;
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.get('/v1/spaces/:id/structure', member, async (c) =>
    c.json(await readStructure(db, c.get('account'), c.req.param('id'))),
  );

  app.post('/v1/spaces/:id/types/check', member, async (c) => {
    const body = await c.req.json().catch(() => ({}));
    return c.json(await previewType(db, c.get('account'), c.req.param('id'), body));
  });

  return app;
}
