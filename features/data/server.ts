import { Hono } from 'hono';
import { deleteCookie } from 'hono/cookie';
import { AppError, type Database } from '@trame/platform';
import { requireSession, SESSION_COOKIE, type Account, type AccountEnv } from '@trame/accounts';
import type { Originals } from '@trame/files';
import { deleteAccount } from './application.ts';
import { ExportQuery } from './domain.ts';
import { exportArchive } from './export.ts';
import { copySpace } from './copy.ts';

export interface DataRoutesOptions {
  db: Database;
  originals: Originals;
  /** What the account holds elsewhere (its calendar), withdrawn before it is deleted. */
  leave?: (account: Account) => Promise<void>;
  /** The console's public address, for the copy's words. */
  publicUrl?: string;
}

/** The person's data as a whole: `GET /v1/me/export` (a `.zip`) and `DELETE /v1/me`. */
export function dataRoutes(options: DataRoutesOptions): Hono<AccountEnv> {
  const { db, originals, publicUrl = '' } = options;
  const app = new Hono<AccountEnv>();
  const signedIn = requireSession(db);

  app.get('/v1/me/export', signedIn, async (c) => {
    const choice = ExportQuery.safeParse(c.req.query());
    if (!choice.success) throw new AppError('invalid_request', 400);
    const { bytes, name } = await exportArchive(db, originals, c.get('account'), choice.data);
    return c.body(bytes as Uint8Array<ArrayBuffer>, 200, {
      'content-type': 'application/zip',
      'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'no-store',
    });
  });

  // One stretch of the copy: the console asks again while something is left.
  app.post('/v1/spaces/:space/copy', requireSession(db, { terms: true }), async (c) => {
    const accountId = c.get('account').id;
    return c.json(
      await copySpace(
        { db, originals, publicUrl },
        { accountId, spaceId: c.req.param('space') },
        20_000,
      ),
    );
  });

  app.delete('/v1/me', signedIn, async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { confirm?: unknown };
    const result = await deleteAccount(
      db,
      originals,
      c.get('account'),
      typeof body.confirm === 'string' ? body.confirm : '',
      options.leave,
    );
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.json(result);
  });

  return app;
}
