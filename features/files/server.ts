import { Hono, type Context } from 'hono';
import { AppError, type Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import {
  driveCallback,
  driveConnectUrl,
  driveDisconnect,
  driveFolder,
  driveStatus,
  type Originals,
} from './drive.ts';
import { dropFile } from './upload.ts';
import { fileContent, listFiles, readFile } from './application.ts';
import { MAX_FILE_BYTES, rangeOf, showsInline } from './domain.ts';

export interface FilesRoutesOptions {
  db: Database;
  originals: Originals;
  publicUrl: string;
}

/**
 * The person's Drive (`/v1/me/drive`, `/auth/drive/callback`), dropping an original
 * (`POST /v1/spaces/:id/uploads`, then the Change `file.add`), and reading files and their bytes.
 */
export function filesRoutes(options: FilesRoutesOptions): Hono<AccountEnv> {
  const { db, originals, publicUrl } = options;
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.get('/v1/me/drive', member, async (c) =>
    c.json(await driveStatus(db, originals, c.get('account'))),
  );

  // Asked apart: the Drive answers slower than Trame, and may not answer.
  app.get('/v1/me/drive/folder', member, async (c) =>
    c.json({ url: await driveFolder(db, originals, c.get('account')).catch(() => null) }),
  );

  app.post('/v1/me/drive/connect', member, async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { back?: unknown };
    const back = typeof body.back === 'string' ? body.back : '/';
    return c.json({ url: driveConnectUrl(originals, c.get('account'), back) });
  });

  app.delete('/v1/me/drive', member, async (c) => {
    await driveDisconnect(db, originals, c.get('account'));
    return c.body(null, 204);
  });

  // Google sends the person back here; any failure returns them with a word to show.
  app.get('/auth/drive/callback', member, async (c) => {
    const code = c.req.query('code');
    const state = c.req.query('state');
    if (!code || !state) return c.redirect(`${publicUrl}/?drive=refused`);
    try {
      const { back } = await driveCallback(db, originals, c.get('account'), code, state);
      return c.redirect(`${publicUrl}${back}${back.includes('?') ? '&' : '?'}drive=connected`);
    } catch {
      return c.redirect(`${publicUrl}/?drive=failed`);
    }
  });

  app.post('/v1/spaces/:id/uploads', member, async (c) => {
    const length = Number(c.req.header('content-length') ?? 0);
    if (length > MAX_FILE_BYTES + 64 * 1024)
      throw new AppError('file_too_large', 413, { max: MAX_FILE_BYTES });
    const form = await c.req.formData().catch(() => null);
    const file = form?.get('file');
    if (!form || !(file instanceof File)) throw new AppError('invalid_upload', 400);
    const appId = form.get('app');
    return c.json(
      await dropFile(db, originals, c.get('account'), c.req.param('id'), {
        name: file.name,
        mime: file.type,
        bytes: new Uint8Array(await file.arrayBuffer()),
        appId: typeof appId === 'string' && appId ? appId : null,
      }),
      201,
    );
  });

  app.get('/v1/spaces/:id/files', member, async (c) =>
    c.json({ files: await listFiles(db, c.get('account'), c.req.param('id')) }),
  );

  app.get('/v1/spaces/:id/files/:file', member, async (c) =>
    c.json(await readFile(db, c.get('account'), c.req.param('id'), c.req.param('file'))),
  );

  app.get('/v1/spaces/:id/files/:file/content', member, async (c) => {
    return sendFile(
      c,
      await fileContent(db, originals, c.get('account'), c.req.param('id'), c.req.param('file')),
    );
  });

  return app;
}

/** A file's bytes to a browser: shown when that is safe, else downloaded. */
export function sendFile(
  c: Context,
  { bytes, mime, name }: { bytes: Uint8Array; mime: string; name: string },
): Response {
  const inline = showsInline(mime) && c.req.query('download') === undefined;
  const range = rangeOf(c.req.header('range'), bytes.length);
  if (range === undefined) return c.body(null, 416, { 'content-range': `bytes */${bytes.length}` });
  const part = range ? bytes.subarray(range.from, range.to + 1) : bytes;
  return c.body(part as Uint8Array<ArrayBuffer>, range ? 206 : 200, {
    'accept-ranges': 'bytes',
    ...(range ? { 'content-range': `bytes ${range.from}-${range.to}/${bytes.length}` } : {}),
    'content-type': inline ? mime : 'application/octet-stream',
    'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name)}`,
    'x-content-type-options': 'nosniff',
    // The browser's PDF viewer does not open in a sandbox; nothing else needs to run.
    'content-security-policy': `default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'${mime === 'application/pdf' ? '' : '; sandbox'}`,
    'cache-control': 'private, max-age=300',
  });
}
