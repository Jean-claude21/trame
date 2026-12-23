import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { AppError, toErrorBody } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import {
  doAloud,
  forgetTalk,
  keepHeard,
  openCall,
  listTalks,
  readTalk,
  seeTalk,
  talk,
  usageOf,
  type AssistantDeps,
} from './application.ts';

/** Trame's own AI (`/v1/spaces/:space/talk`), told as it comes, and the conversations kept. */
export function assistantRoutes(
  deps: AssistantDeps,
  options: { onError?: (error: unknown) => void } = {},
): Hono<AccountEnv> {
  const { db } = deps;
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.get('/v1/me/assistant', member, async (c) => {
    const used = await usageOf(db, c.get('account').id);
    return c.json({
      available: Boolean(deps.brain),
      voice: Boolean(deps.voice),
      used: Math.min(1, used.cost / deps.dailyLimit),
    });
  });
  app.get('/v1/spaces/:space{[0-9a-f-]{36}}/talks', member, async (c) =>
    c.json({ talks: await listTalks(db, c.get('account'), c.req.param('space')) }),
  );
  app.get('/v1/me/talks/:id{[0-9a-f-]{36}}', member, async (c) => {
    const messages = await readTalk(db, c.get('account'), c.req.param('id'));
    await seeTalk(db, c.get('account'), c.req.param('id'));
    return c.json({ messages });
  });
  app.delete('/v1/me/talks/:id{[0-9a-f-]{36}}', member, async (c) => {
    await forgetTalk(db, c.get('account'), c.req.param('id'));
    return c.body(null, 204);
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
    if (!deps.brain) throw new AppError('assistant_unavailable', 409);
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
