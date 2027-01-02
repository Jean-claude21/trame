import { Hono } from 'hono';
import type { Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { addTool, patchTool, refreshTool, removeTool } from './plugging.ts';
import { beginSignIn, connectTogether, finishSignIn } from './signing.ts';
import { callTool, decideCall, listCalls } from './calls.ts';
import { listTools, type Tools } from './application.ts';
import { HOUSE } from './house.ts';

export interface ToolsRoutesOptions {
  db: Database;
  tools: Tools;
  publicUrl: string;
}

/** The person's tools (`/v1/me/tools`), their calls (`/v1/me/tool-calls`) and the way back of a sign-in. */
export function toolsRoutes({ db, tools, publicUrl }: ToolsRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });
  const body = async (c: { req: { json: () => Promise<unknown> } }) =>
    ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;

  app.get('/v1/me/tools', member, async (c) =>
    c.json({
      tools: await listTools(db, c.get('account')),
      offered: tools.offered
        .filter((o) => o.address !== HOUSE)
        .map(({ carrier, ...o }) => ({
          ...o,
          ...(carrier ? { carries: carrier.action } : {}),
        })),
      available: Boolean(tools.vault),
    }),
  );
  app.post('/v1/me/tools', member, async (c) =>
    c.json(await addTool(db, tools, c.get('account'), await body(c)), 201),
  );
  app.post('/v1/me/tools/together', member, async (c) =>
    c.json(await connectTogether(db, tools, c.get('account'), await body(c))),
  );
  app.patch('/v1/me/tools/:id{[0-9a-f-]{36}}', member, async (c) =>
    c.json(await patchTool(db, tools, c.get('account'), c.req.param('id'), await body(c))),
  );
  app.delete('/v1/me/tools/:id{[0-9a-f-]{36}}', member, async (c) => {
    await removeTool(db, tools, c.get('account'), c.req.param('id'));
    return c.body(null, 204);
  });
  app.post('/v1/me/tools/:id{[0-9a-f-]{36}}/connect', member, async (c) => {
    const { back } = await body(c);
    return c.json(
      await beginSignIn(
        db,
        tools,
        c.get('account'),
        c.req.param('id'),
        typeof back === 'string' ? back : '/',
      ),
    );
  });
  app.post('/v1/me/tools/:id{[0-9a-f-]{36}}/refresh', member, async (c) =>
    c.json(await refreshTool(db, tools, c.get('account'), c.req.param('id'))),
  );
  app.post('/v1/me/tools/:id{[0-9a-f-]{36}}/call', member, async (c) =>
    c.json(
      await callTool(
        db,
        tools,
        c.get('account'),
        { ...(await body(c)), tool: c.req.param('id') },
        { via: 'console' },
      ),
    ),
  );

  app.get('/v1/me/tool-calls', member, async (c) => {
    const tool = c.req.query('tool');
    return c.json({
      calls: await listCalls(db, c.get('account'), {
        waiting: c.req.query('state') === 'waiting',
        ...(tool && /^[0-9a-f-]{36}$/.test(tool) ? { tool } : {}),
      }),
    });
  });
  app.post('/v1/me/tool-calls/:id{[0-9a-f-]{36}}/decide', member, async (c) => {
    const said = await body(c);
    return c.json(
      await decideCall(
        db,
        tools,
        c.get('account'),
        c.req.param('id'),
        said.accept === true,
        said.always === true,
      ),
    );
  });

  app.get('/auth/tools/callback', member, async (c) => {
    try {
      const { back, ok } = await finishSignIn(
        db,
        tools,
        c.get('account'),
        new URL(c.req.url).searchParams,
      );
      const mark = `tool=${ok ? 'connected' : 'failed'}`;
      return c.redirect(`${publicUrl}${back}${back.includes('?') ? '&' : '?'}${mark}`);
    } catch {
      return c.redirect(`${publicUrl}/?tool=failed`);
    }
  });

  return app;
}
