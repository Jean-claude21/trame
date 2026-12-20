import { Hono } from 'hono';
import { AppError, type Database } from '@trame/platform';
import { requireSession, type Account, type AccountEnv } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { listAgents, newKey, readWake, rotateKey } from './application.ts';

/** Submits a Change through the single pipe, agent operations allowed (given by the server). */
export type SubmitInternal = (
  account: Account,
  spaceId: string,
  input: { ops: unknown[]; said?: string },
) => Promise<{ id: string; state: string; effects: { kind: string; id?: string }[] }>;

/**
 * Settings › IA et agents (spec 016). Giving a key, changing rights or a pause and removing an agent
 * are Changes; only a new key is not (it is never undone). `GET /v1/agent/wakes/:id` lets an agent
 * read what a routine asked, with its own key.
 */
export function agentsRoutes(options: { db: Database; submit: SubmitInternal }): Hono<AccountEnv> {
  const { db, submit } = options;
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.get('/v1/spaces/:id/agents', member, async (c) =>
    c.json({ agents: await listAgents(db, c.get('account'), c.req.param('id')) }),
  );

  app.post('/v1/spaces/:id/agents', member, async (c) => {
    const account = c.get('account');
    const space = c.req.param('id');
    await requireRole(db, account.id, space, 'apply');
    const body = await c.req.json().catch(() => ({}));
    const key = newKey();
    const change = await submit(account, space, {
      ops: [{ op: 'agent.create', agent: body, keyHash: key.hash, keyTail: key.tail }],
    });
    const id = change.effects.find((e) => e.kind === 'agent.created')?.id;
    return c.json({ id, key: key.key, change: change.id }, 201);
  });

  app.post('/v1/spaces/:id/agents/:agent', member, async (c) => {
    const account = c.get('account');
    const space = c.req.param('id');
    await requireRole(db, account.id, space, 'apply');
    const body = await c.req.json().catch(() => ({}));
    const change = await submit(account, space, {
      ops: [{ op: 'agent.update', agent: c.req.param('agent'), values: body }],
    });
    return c.json({ change: change.id });
  });

  app.post('/v1/spaces/:id/agents/:agent/revoke', member, async (c) => {
    const account = c.get('account');
    const space = c.req.param('id');
    await requireRole(db, account.id, space, 'apply');
    const change = await submit(account, space, {
      ops: [{ op: 'agent.revoke', agent: c.req.param('agent') }],
    });
    return c.json({ change: change.id });
  });

  app.post('/v1/spaces/:id/agents/:agent/key', member, async (c) =>
    c.json(await rotateKey(db, c.get('account'), c.req.param('id'), c.req.param('agent'))),
  );

  app.get('/v1/agent/wakes/:wake', async (c) => {
    const key = (c.req.header('authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!key) throw new AppError('unauthorized', 401);
    return c.json(await readWake(db, key, c.req.param('wake')));
  });

  return app;
}
