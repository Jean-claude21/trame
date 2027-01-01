import { Hono } from 'hono';
import type { Database } from '@trame/platform';
import { requireAdmin, requireSession, type AccountEnv, type Mailer } from '@trame/accounts';
import { meetNeed, noteNeed, openNeeds } from './application.ts';

/** What nothing could do: noted by the person, seen and met by the platform's administrators. */
export function abilitiesRoutes(deps: {
  db: Database;
  mailer: Mailer;
  publicUrl: string;
  admins: readonly string[];
}): Hono<AccountEnv> {
  const { db, admins } = deps;
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });
  const admin = requireAdmin(db, admins);

  app.post('/v1/me/needs', member, async (c) => {
    await noteNeed(db, c.get('account'), await c.req.json().catch(() => null));
    return c.json({ noted: true }, 201);
  });
  app.get('/v1/admin/needs', admin, async (c) => c.json({ needs: await openNeeds(db) }));
  app.post('/v1/admin/needs/met', admin, async (c) =>
    c.json({ told: await meetNeed(deps, await c.req.json().catch(() => null)) }),
  );
  return app;
}
