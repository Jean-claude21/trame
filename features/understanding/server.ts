import { Hono } from 'hono';
import { AppError, type Database } from '@trame/platform';
import { requireSession, type Account, type AccountEnv } from '@trame/accounts';
import { listSpaces } from '@trame/spaces';
import type { Part } from './parting.ts';
import { answerMeaning, listMeanings, readRights, setRights } from './application.ts';

/** What Trame understood: whether it reads by itself, each meaning, and the person's word on it. */
export function understandingRoutes({
  db,
  wrote,
  parts,
}: {
  db: Database;
  /** The lines of a receipt, read in a file of the space; absent without an AI. */
  parts?: ((account: Account, spaceId: string, fileId: string) => Promise<Part[]>) | undefined;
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
  // Read and given back: the person's own gesture writes them (spec 140).
  app.post('/v1/spaces/:id{[0-9a-f-]{36}}/files/:file{[0-9a-f-]{36}}/parts', member, async (c) => {
    if (!parts) throw new AppError('assistant_unavailable', 409);
    const { id, file } = c.req.param();
    // Right after a photo is added, nobody asked: their switch decides.
    if (c.req.query('alone') && !(await readRights(db, c.get('account'))).alone)
      return c.json({ parts: [] });
    return c.json({ parts: await parts(c.get('account'), id, file) });
  });
  return app;
}
