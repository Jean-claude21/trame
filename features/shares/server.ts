import { Hono, type Context } from 'hono';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { sendFile, type Originals } from '@trame/files';
import type { Database } from '@trame/platform';
import { sendPicture, type OpenPicture } from '@trame/previews';
import type { SpacesMailer } from '@trame/spaces';
import {
  acceptShare,
  changeShare,
  createShare,
  linkShare,
  listShared,
  listShares,
  previewShare,
  removeShare,
  shareInfo,
} from './application.ts';
import { readShared, sharedFile, sharedPicture, sharedPreviews, writeShared } from './reading.ts';

export interface SharesRoutesOptions {
  db: Database;
  mailer: SpacesMailer;
  originals: Originals;
  picture: OpenPicture;
  /** The console's public address: the links point there. */
  publicUrl: string;
}

const body = async (c: Context) =>
  (await c.req.json().catch(() => ({}))) as Record<string, unknown>;

/** `/v1/spaces/:id/shares` for who shares; `/v1/shared` is the only door of who receives. */
export function sharesRoutes(options: SharesRoutesOptions): Hono<AccountEnv> {
  const { db, mailer, originals, picture } = options;
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.get('/v1/spaces/:id/shares', member, async (c) =>
    c.json({ shares: await listShares(db, c.get('account'), c.req.param('id')) }),
  );
  app.post('/v1/spaces/:id/shares/preview', member, async (c) =>
    c.json(await previewShare(db, c.get('account'), c.req.param('id'), await body(c))),
  );
  app.post('/v1/spaces/:id/shares', member, async (c) =>
    c.json(
      await createShare(db, mailer, c.get('account'), c.req.param('id'), await body(c), options),
      201,
    ),
  );
  app.patch('/v1/spaces/:id/shares/:share', member, async (c) =>
    c.json(
      await changeShare(
        db,
        c.get('account'),
        c.req.param('id'),
        c.req.param('share'),
        await body(c),
      ),
    ),
  );
  app.post('/v1/spaces/:id/shares/:share/link', member, async (c) =>
    c.json(await linkShare(db, c.get('account'), c.req.param('id'), c.req.param('share'), options)),
  );
  app.delete('/v1/spaces/:id/shares/:share', member, async (c) => {
    await removeShare(db, c.get('account'), { spaceId: c.req.param('id') }, c.req.param('share'));
    return c.body(null, 204);
  });

  // The page a link opens reads it before anyone signs in; the link is the proof.
  app.post('/v1/shares/read', async (c) =>
    c.json(await shareInfo(db, String((await body(c)).token ?? ''))),
  );
  app.post('/v1/shares/accept', member, async (c) =>
    c.json(await acceptShare(db, c.get('account'), String((await body(c)).token ?? ''))),
  );

  app.get('/v1/shared', member, async (c) =>
    c.json({ shared: await listShared(db, c.get('account')) }),
  );
  app.get('/v1/shared/:share', member, async (c) =>
    c.json(await readShared(db, c.get('account'), c.req.param('share'))),
  );
  app.post('/v1/shared/:share/changes', member, async (c) =>
    c.json(await writeShared(db, c.get('account'), c.req.param('share'), await body(c)), 201),
  );
  app.get('/v1/shared/:share/files/:file/content', member, async (c) =>
    sendFile(
      c,
      await sharedFile(db, originals, c.get('account'), c.req.param('share'), c.req.param('file')),
    ),
  );
  // The same shape as the space's own door; what a guest asks for is not read, only what is shown.
  app.post('/v1/shared/:share/previews', member, async (c) =>
    c.json({
      previews: (await sharedPreviews(db, c.get('account'), c.req.param('share'))).previews,
    }),
  );
  app.get('/v1/shared/:share/previews/:preview/picture', member, async (c) =>
    sendPicture(
      c,
      picture,
      await sharedPicture(db, c.get('account'), c.req.param('share'), c.req.param('preview')),
    ),
  );
  app.delete('/v1/shared/:share', member, async (c) => {
    await removeShare(db, c.get('account'), 'mine', c.req.param('share'));
    return c.body(null, 204);
  });
  return app;
}
