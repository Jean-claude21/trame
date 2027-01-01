import { Hono } from 'hono';
import { AppError } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import {
  changeRule,
  dropRule,
  judgeUse,
  learnRule,
  readLearnt,
  type SkillsDeps,
} from './application.ts';
import { Judged } from './domain.ts';

/** What was learnt on each skill: seen, corrected, removed; and the person's word on a work. */
export function skillsRoutes(deps: SkillsDeps): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const { db } = deps;
  const member = requireSession(db, { terms: true });
  const body = (c: { req: { json: () => Promise<unknown> } }) => c.req.json().catch(() => null);

  app.get('/v1/spaces/:id/learnt', member, async (c) =>
    c.json({ skills: await readLearnt(db, c.get('account'), c.req.param('id')) }),
  );
  app.post('/v1/spaces/:id/rules', member, async (c) =>
    c.json(await learnRule(deps, c.get('account'), c.req.param('id'), await body(c)), 201),
  );
  app.patch('/v1/spaces/:id/rules/:rule{[0-9a-f-]{36}}', member, async (c) =>
    c.json(
      await changeRule(db, c.get('account'), c.req.param('id'), c.req.param('rule'), await body(c)),
    ),
  );
  app.delete('/v1/spaces/:id/rules/:rule{[0-9a-f-]{36}}', member, async (c) => {
    await dropRule(db, c.get('account'), c.req.param('id'), c.req.param('rule'));
    return c.body(null, 204);
  });
  app.post('/v1/me/uses/:use{[0-9a-f-]{36}}', member, async (c) => {
    const parsed = Judged.safeParse(await body(c));
    if (!parsed.success) throw new AppError('invalid_judgement', 400);
    await judgeUse(db, c.get('account'), c.req.param('use'), parsed.data.right);
    return c.body(null, 204);
  });
  return app;
}
