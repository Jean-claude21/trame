import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { AppError, toErrorBody } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { MAX_FILE_BYTES } from '@trame/files';
import { doAloud, keepHeard, openCall } from './calls.ts';
import { forgetTalk, listTalks, nameCalls, nameTalk, readTalk, seeTalk } from './talks.ts';
import { hearNote, sayAloud } from './alone.ts';
import { talk } from './application.ts';
import { callsOf, usageOf } from './money.ts';
import type { AssistantDeps } from './turn.ts';
import { callSettingsOf, setCallSettings } from './call-settings.ts';
import { MAX_HEARD_BYTES } from './domain.ts';
import { giveFile, openPicture, renderFile } from './give.ts';
import { chooseOwnAi, forgetOwnAi, listOwnModels, readOwnAi } from './own.ts';

/** Trame's own AI (`/v1/spaces/:space/talk`), told as it comes, and the conversations kept. */
export function assistantRoutes(
  deps: AssistantDeps,
  options: { onError?: (error: unknown) => void } = {},
): Hono<AccountEnv> {
  const { db } = deps;
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.get('/v1/me/assistant', member, async (c) => {
    const { id } = c.get('account');
    const [used, calls, { mine }] = await Promise.all([
      usageOf(db, id),
      callsOf(deps, id),
      readOwnAi(deps, c.get('account')),
    ]);
    return c.json({
      available: Boolean(deps.brain ?? mine),
      own: Boolean(mine),
      voice: Boolean(deps.voice),
      notes: Boolean(deps.ear && deps.mouth),
      used: Math.min(1, mine ? mine.spent / mine.limit : used.limited / deps.dailyLimit),
      calls,
    });
  });
  // How their calls go (spec 129).
  app.get('/v1/me/calls', member, async (c) => c.json(await callSettingsOf(db, c.get('account'))));
  app.put('/v1/me/calls', member, async (c) =>
    c.json(await setCallSettings(db, c.get('account'), await c.req.json().catch(() => null))),
  );
  // The person's own AI, with their own key (spec 089).
  app.get('/v1/me/ai', member, async (c) => c.json(await readOwnAi(deps, c.get('account'))));
  app.get('/v1/me/ai/:maker/models', member, async (c) =>
    c.json({ models: await listOwnModels(deps, c.req.param('maker')) }),
  );
  app.put('/v1/me/ai', member, async (c) =>
    c.json(await chooseOwnAi(deps, c.get('account'), await c.req.json().catch(() => ({})))),
  );
  app.delete('/v1/me/ai', member, async (c) => {
    await forgetOwnAi(deps, c.get('account'));
    return c.body(null, 204);
  });
  app.get('/v1/spaces/:space{[0-9a-f-]{36}}/talks', member, async (c) =>
    c.json({
      talks: await listTalks(db, c.get('account'), c.req.param('space'), c.req.query('q') ?? ''),
    }),
  );
  // The calls still without a name get theirs; said how many, the list is read again.
  app.post('/v1/spaces/:space{[0-9a-f-]{36}}/talks/names', member, async (c) =>
    c.json({ named: await nameCalls(deps, c.get('account'), c.req.param('space')) }),
  );
  app.patch('/v1/me/talks/:id{[0-9a-f-]{36}}', member, async (c) =>
    c.json(
      await nameTalk(db, c.get('account'), c.req.param('id'), await c.req.json().catch(() => ({}))),
    ),
  );
  app.get('/v1/me/talks/:id{[0-9a-f-]{36}}', member, async (c) => {
    const messages = await readTalk(db, c.get('account'), c.req.param('id'));
    const title = await seeTalk(db, c.get('account'), c.req.param('id'));
    return c.json({ title, messages });
  });
  app.delete('/v1/me/talks/:id{[0-9a-f-]{36}}', member, async (c) => {
    await forgetTalk(db, c.get('account'), c.req.param('id'));
    return c.body(null, 204);
  });

  // A file given to read: its bytes stay in memory an hour, nothing is filed.
  app.post('/v1/spaces/:space{[0-9a-f-]{36}}/talk/files', member, async (c) => {
    if (Number(c.req.header('content-length') ?? 0) > MAX_FILE_BYTES + 64 * 1024)
      throw new AppError('file_too_large', 413, { max: MAX_FILE_BYTES });
    const file = (await c.req.formData().catch(() => null))?.get('file');
    if (!(file instanceof File)) throw new AppError('invalid_upload', 400);
    return c.json(
      await giveFile(deps, c.get('account'), c.req.param('space'), {
        name: file.name,
        mime: file.type,
        bytes: new Uint8Array(await file.arrayBuffer()),
      }),
    );
  });
  // A recorded message becomes words (spec 082); the recording is kept nowhere.
  app.post('/v1/me/talks/listen', member, async (c) => {
    if (!deps.ear) throw new AppError('voice_unavailable', 409);
    if (Number(c.req.header('content-length') ?? 0) > MAX_HEARD_BYTES + 64 * 1024)
      throw new AppError('file_too_large', 413, { max: MAX_HEARD_BYTES });
    const file = (await c.req.formData().catch(() => null))?.get('file');
    if (!(file instanceof File) || !file.type.startsWith('audio/'))
      throw new AppError('invalid_upload', 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    try {
      return c.json({
        text: (await hearNote(deps, c.get('account').id, { bytes, mime: file.type })) ?? '',
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      options.onError?.(error);
      throw new AppError('voice_failed', 502);
    }
  });
  app.post('/v1/me/talks/say', member, async (c) =>
    c.body(
      await sayAloud(
        deps,
        c.get('account'),
        await c.req.json().catch(() => ({})),
        c.req.raw.signal,
      ),
      200,
      {
        'content-type': 'audio/l16;rate=24000',
        'cache-control': 'no-store',
        'x-accel-buffering': 'no',
      },
    ),
  );
  app.post('/v1/spaces/:space{[0-9a-f-]{36}}/talk/render', member, async (c) => {
    const { bytes, mime, name } = await renderFile(
      deps,
      c.get('account'),
      c.req.param('space'),
      await c.req.json().catch(() => ({})),
    );
    return c.body(bytes as Uint8Array<ArrayBuffer>, 200, {
      'content-type': mime,
      'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
    });
  });
  // An outside picture, through Trame: the site it comes from never sees the person.
  app.get('/v1/me/pictures', member, async (c) => {
    const { bytes, mime } = await openPicture(deps, c.get('account'), c.req.query('of') ?? '');
    return c.body(bytes as Uint8Array<ArrayBuffer>, 200, {
      'content-type': mime,
      'content-disposition': 'inline',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
      'cache-control': 'private, max-age=86400',
    });
  });

  app.post('/v1/spaces/:space{[0-9a-f-]{36}}/talk/call', member, async (c) =>
    c.json(
      await openCall(
        deps,
        c.get('account'),
        c.req.param('space'),
        await c.req.json().catch(() => ({})),
      ),
    ),
  );
  app.post('/v1/spaces/:space{[0-9a-f-]{36}}/talk/do', member, async (c) =>
    c.json(
      await doAloud(
        deps,
        c.get('account'),
        c.req.param('space'),
        await c.req.json().catch(() => ({})),
      ),
    ),
  );
  app.post('/v1/me/talks/:id{[0-9a-f-]{36}}/heard', member, async (c) =>
    c.json(
      await keepHeard(
        deps,
        c.get('account'),
        c.req.param('id'),
        await c.req.json().catch(() => ({})),
      ),
    ),
  );
  app.post('/v1/spaces/:space{[0-9a-f-]{36}}/talk', member, async (c) => {
    if (!deps.brain && !deps.own) throw new AppError('assistant_unavailable', 409);
    const body: unknown = await c.req.json().catch(() => ({}));
    const account = c.get('account');
    const space = c.req.param('space');
    c.header('x-accel-buffering', 'no');
    return streamSSE(c, async (stream) => {
      const stop = new AbortController();
      stream.onAbort(() => stop.abort());
      // Written one after the other, whatever the pace of what is told.
      let line = Promise.resolve();
      const tell = (event: unknown) => {
        line = line.then(() => stream.writeSSE({ data: JSON.stringify(event) })).catch(() => {});
      };
      try {
        await talk(deps, account, space, body, tell, stop.signal);
        tell({ type: 'end' });
      } catch (error) {
        if (!stop.signal.aborted) {
          if (!(error instanceof AppError)) options.onError?.(error);
          const { body: said } = toErrorBody(error);
          tell({
            type: 'error',
            code: error instanceof AppError ? said.error.code : 'assistant_failed',
          });
        }
      }
      await line;
    });
  });

  return app;
}
