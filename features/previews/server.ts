import { Hono, type Context } from 'hono';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { AppError, type Database } from '@trame/platform';
import { requireRole } from '@trame/spaces';
import { previewPicture, readPreviews } from './application.ts';
import type { OpenPage, OpenPicture } from './ports.ts';

export interface PreviewsRoutesOptions {
  db: Database;
  page: OpenPage;
  picture: OpenPicture;
}

/** Sends a picture through Trame, so the screen never calls the site; its browser keeps it a month. */
export async function sendPicture(c: Context, open: OpenPicture, address: string) {
  const found = await open(address).catch(() => null);
  if (!found) throw new AppError('preview_not_found', 404);
  return c.body(found.bytes as Uint8Array<ArrayBuffer>, 200, {
    'content-type': found.mime,
    'cache-control': 'private, max-age=2592000',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; sandbox",
  });
}

export function previewsRoutes({ db, page, picture }: PreviewsRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });
  app.post('/v1/spaces/:id/previews', member, async (c) =>
    c.json({
      previews: await readPreviews(
        db,
        page,
        c.get('account'),
        c.req.param('id'),
        await c.req.json().catch(() => null),
      ),
    }),
  );
  app.get('/v1/spaces/:id/previews/:preview/picture', member, async (c) => {
    const { id, preview } = c.req.param();
    await requireRole(db, c.get('account').id, id, 'read');
    return sendPicture(c, picture, await previewPicture(db, id, preview));
  });
  return app;
}
