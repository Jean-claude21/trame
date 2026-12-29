import { Hono } from 'hono';
import type { Database } from '@trame/platform';
import { requireSession, type Account, type AccountEnv } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { listKeys, newKey, rotateKey } from './application.ts';

/** Submits a Change through the single pipe, access operations allowed (given by the server). */
export type SubmitInternal = (
  account: Account,
  spaceId: string,
  input: { ops: unknown[]; said?: string },
) => Promise<{ id: string; state: string; effects: { kind: string; id?: string }[] }>;

/**
 * Settings › Access: the keys given to programs (specs 016, 039). Giving a key, changing rights or
 * a pause and removing one are Changes; only a new key is not (it is never undone).
 */
export function accessRoutes(options: { db: Database; submit: SubmitInternal }): Hono<AccountEnv> {
  const { db, submit } = options;
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.get('/v1/spaces/:id/keys', member, async (c) =>
    c.json({ keys: await listKeys(db, c.get('account'), c.req.param('id')) }),
  );

  app.post('/v1/spaces/:id/keys', member, async (c) => {
    const account = c.get('account');
    const space = c.req.param('id');
    await requireRole(db, account.id, space, 'apply');
    const body = await c.req.json().catch(() => ({}));
    const key = newKey();
    const change = await submit(account, space, {
      ops: [{ op: 'access.create', access: body, keyHash: key.hash, keyTail: key.tail }],
    });
    const id = change.effects.find((e) => e.kind === 'access.created')?.id;
    return c.json({ id, key: key.key, change: change.id }, 201);
  });

  app.post('/v1/spaces/:id/keys/:key', member, async (c) => {
    const account = c.get('account');
    const space = c.req.param('id');
    await requireRole(db, account.id, space, 'apply');
    const body = await c.req.json().catch(() => ({}));
    const change = await submit(account, space, {
      ops: [{ op: 'access.update', access: c.req.param('key'), values: body }],
    });
    return c.json({ change: change.id });
  });

  app.post('/v1/spaces/:id/keys/:key/revoke', member, async (c) => {
    const account = c.get('account');
    const space = c.req.param('id');
    await requireRole(db, account.id, space, 'apply');
    const change = await submit(account, space, {
      ops: [{ op: 'access.revoke', access: c.req.param('key') }],
    });
    return c.json({ change: change.id });
  });

  app.post('/v1/spaces/:id/keys/:key/key', member, async (c) =>
    c.json(await rotateKey(db, c.get('account'), c.req.param('id'), c.req.param('key'))),
  );

  return app;
}
