import { Hono } from 'hono';
import type { Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { listSpaces } from '@trame/spaces';
import { answerMeaning, listMeanings, readRights, setRights } from './application.ts';

/** What Trame understood: whether it reads by itself, each meaning, and the person's word on it. */
export function understandingRoutes({
  db,
  wrote,
}: {
  db: Database;
  /** Something may now be read: learned a little later. */
  wrote?: ((spaceId: string, accountId: string) => void) | undefined;
}): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.get('/v1/me/understanding', member, async (c) =>
    c.json(await readRights(db, c.get('account'))),
  );
  app.put('/v1/me/understanding', member, async (c) => {
    const account = c.get('account');
    const rights = await setRights(db, account, await c.req.json().catch(() => null));
    // Allowed again: every space of theirs is read, without waiting for a write.
    if (rights.alone)
      for (const space of await listSpaces(db, account)) wrote?.(space.id, account.id);
    return c.json(rights);
  });
  app.get('/v1/spaces/:id{[0-9a-f-]{36}}/meanings', member, async (c) =>
    c.json({ meanings: await listMeanings(db, c.get('account'), c.req.param('id')) }),
  );
  app.put('/v1/spaces/:id{[0-9a-f-]{36}}/meanings/:type{[0-9a-f-]{36}}', member, async (c) => {
    const { id, type } = c.req.param();
    const account = c.get('account');
    await answerMeaning(db, account, id, type, await c.req.json().catch(() => null));
    wrote?.(id, account.id);
    return c.json({ meanings: await listMeanings(db, account, id) });
  });
  return app;
}
