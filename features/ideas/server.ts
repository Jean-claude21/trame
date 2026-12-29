import { Hono } from 'hono';
import type { Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { addIdea, answerIdea, listIdeas } from './application.ts';

/** The person's ideas: those waiting, one more from another of their AIs, their word on one. */
export function ideasRoutes({ db }: { db: Database }): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });
  const body = async (c: { req: { json: () => Promise<unknown> } }) =>
    ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;

  app.get('/v1/me/ideas', member, async (c) =>
    c.json({ ideas: await listIdeas(db, c.get('account'), c.req.query('state') === 'all') }),
  );
  app.post('/v1/spaces/:id{[0-9a-f-]{36}}/ideas', member, async (c) =>
    c.json(await addIdea(db, c.get('account'), c.req.param('id'), await body(c)), 201),
  );
  app.post('/v1/me/ideas/:id{[0-9a-f-]{36}}/answer', member, async (c) =>
    c.json(await answerIdea(db, c.get('account'), c.req.param('id'), (await body(c)).answer)),
  );
  return app;
}
