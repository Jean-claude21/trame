import { Hono } from 'hono';
import type { Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { changeHabit, dropHabit, keepHabit, listHabits } from './habits.ts';
import { previewType } from './types.ts';
import { readStructure } from './application.ts';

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

  // How the person likes things filed there (spec 072): theirs alone.
  const text = async (c: { req: { json: () => Promise<unknown> } }) =>
    ((await c.req.json().catch(() => ({}))) as { text?: unknown }).text;
  app.get('/v1/spaces/:id/habits', member, async (c) =>
    c.json({ habits: await listHabits(db, c.get('account'), c.req.param('id')) }),
  );
  app.post('/v1/spaces/:id/habits', member, async (c) =>
    c.json(await keepHabit(db, c.get('account'), c.req.param('id'), await text(c)), 201),
  );
  app.patch('/v1/spaces/:id/habits/:habit', member, async (c) =>
    c.json(
      await changeHabit(
        db,
        c.get('account'),
        c.req.param('id'),
        c.req.param('habit'),
        await text(c),
      ),
    ),
  );
  app.delete('/v1/spaces/:id/habits/:habit', member, async (c) => {
    await dropHabit(db, c.get('account'), c.req.param('id'), c.req.param('habit'));
    return c.body(null, 204);
  });

  return app;
}
