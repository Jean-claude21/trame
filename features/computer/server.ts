import { Hono } from 'hono';
import { AppError } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import {
  heardFrom,
  madeFor,
  readRun,
  stopRun,
  takeFile,
  type ComputerDeps,
} from './application.ts';
import { boxOf, eraseComputer } from './box.ts';

/** The person's computer (`/v1/me/computer`): its runs, their files; and its own word at the end of one. */
export function computerRoutes(deps: ComputerDeps): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const member = requireSession(deps.db, { terms: true });

  app.get('/v1/me/computer', member, async (c) => {
    const box = await boxOf(deps.db, c.get('account').id);
    return c.json({ made: Boolean(box), usedAt: box?.usedAt ?? null });
  });
  app.delete('/v1/me/computer', member, async (c) => {
    await eraseComputer(deps, c.get('account').id);
    return c.body(null, 204);
  });
  app.get('/v1/me/computer/works/:id{[0-9a-f-]{36}}', member, async (c) =>
    c.json({ runs: await madeFor(deps.db, c.get('account'), c.req.param('id')) }),
  );
  app.get('/v1/me/computer/runs/:id{[0-9a-f-]{36}}', member, async (c) => {
    const since = c.req.query('since');
    return c.json(
      await readRun(
        deps.db,
        c.get('account'),
        c.req.param('id'),
        since === undefined ? undefined : Number(since),
      ),
    );
  });
  app.post('/v1/me/computer/runs/:id{[0-9a-f-]{36}}/stop', member, async (c) =>
    c.json(await stopRun(deps, c.get('account'), c.req.param('id'))),
  );
  app.get('/v1/me/computer/files/:id{[0-9a-f-]{36}}', member, async (c) => {
    const file = await takeFile(deps, c.get('account'), c.req.param('id'));
    if (!file) throw new AppError('file_not_found', 404);
    return c.body(file.bytes as Uint8Array<ArrayBuffer>, 200, {
      'content-type': file.mime,
      'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
      'cache-control': 'no-store',
    });
  });
  // The computer itself: nothing is read from it here, and the base is not asked.
  app.post('/v1/computer/told/:id{[0-9a-f-]{36}}', (c) =>
    c.body(null, heardFrom(c.req.param('id'), c.req.query('pass') ?? '') ? 204 : 404),
  );
  return app;
}
