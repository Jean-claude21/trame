import { Hono } from 'hono';
import type { Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { changeHabit, dropHabit, keepHabit, listHabits } from './habits.ts';
import { findLooks, forgetLook, keepLook, type Pictures } from './looks.ts';
import { previewType } from './types.ts';
import { readStructure } from './application.ts';

/**
 * `GET /v1/spaces/:id/structure`: the map. `POST /v1/spaces/:id/types/check`: the guard's answer
 * for a would-be type, without writing. Writes open with the single pipe (spec 005).
 */
export function structureRoutes(options: {
  db: Database;
  /** What names the words do not know look like; absent without an AI (spec 136). */
  pictures?: Pictures | undefined;
}): Hono<AccountEnv> {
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

  // How names look (spec 136): for everyone in the space, by who may shape it.
  const said = (c: { req: { json: () => Promise<unknown> } }) => c.req.json().catch(() => ({}));
  app.post('/v1/spaces/:id/looks/find', member, async (c) =>
    c.json(await findLooks(db, options.pictures, c.get('account'), c.req.param('id'))),
  );
  app.put('/v1/spaces/:id/looks', member, async (c) =>
    c.json(await keepLook(db, c.get('account'), c.req.param('id'), await said(c))),
  );
  app.delete('/v1/spaces/:id/looks', member, async (c) =>
    c.json(await forgetLook(db, c.get('account'), c.req.param('id'), await said(c))),
  );

  return app;
}
