import { Hono } from 'hono';
import type { Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { addDevice, listDevices, removeDevice, tryDevice } from './application.ts';
import type { Push } from './domain.ts';

/** Settings › Account › Devices (spec 038): the browsers that receive the person's reminders. */
export function devicesRoutes(options: { db: Database; push: Push | null }): Hono<AccountEnv> {
  const { db, push } = options;
  const app = new Hono<AccountEnv>();
  const signedIn = requireSession(db, { terms: true });

  app.get('/v1/devices', signedIn, async (c) =>
    c.json({
      publicKey: push?.publicKey ?? null,
      devices: await listDevices(db, c.get('account')),
    }),
  );
  app.post('/v1/devices', signedIn, async (c) =>
    c.json(await addDevice(db, push, c.get('account'), await c.req.json().catch(() => null)), 201),
  );
  app.delete('/v1/devices/:id', signedIn, async (c) => {
    await removeDevice(db, c.get('account'), c.req.param('id'));
    return c.json({ ok: true });
  });
  app.post('/v1/devices/:id/try', signedIn, async (c) =>
    c.json({ state: await tryDevice(db, push, c.get('account'), c.req.param('id')) }),
  );
  return app;
}
