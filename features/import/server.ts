import { Hono } from 'hono';
import { AppError, type Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import type { Originals } from '@trame/files';
import { MAX_IMPORT_BYTES } from './domain.ts';
import { previewImport, runImport } from './application.ts';

export interface ImportRoutesOptions {
  db: Database;
  originals: Originals;
}

/**
 * A Jarvis export into a space: `POST /v1/spaces/:id/import` with the `.zip` as `file`
 * (multipart). With `?preview=1`, says what would be created and writes nothing.
 */
export function importRoutes(options: ImportRoutesOptions): Hono<AccountEnv> {
  const { db, originals } = options;
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.post('/v1/spaces/:id/import', member, async (c) => {
    const length = Number(c.req.header('content-length') ?? 0);
    if (length > MAX_IMPORT_BYTES + 64 * 1024)
      throw new AppError('import_too_large', 413, { max: MAX_IMPORT_BYTES });
    const form = await c.req.formData().catch(() => null);
    const file = form?.get('file');
    if (!form || !(file instanceof File)) throw new AppError('import_unreadable', 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const account = c.get('account');
    const space = c.req.param('id');
    if (c.req.query('preview') === '1')
      return c.json(await previewImport(db, account, space, bytes));
    return c.json(await runImport(db, originals, account, space, bytes), 201);
  });

  return app;
}
