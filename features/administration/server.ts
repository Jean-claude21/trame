import { Hono } from 'hono';
import { requireAdmin, type AccountEnv } from '@trame/accounts';
import type { Database } from '@trame/platform';
import { changePlan, overview, people } from './application.ts';
import { SERVICES, type Service } from './domain.ts';

export interface AdministrationRoutesOptions {
  db: Database;
  admins: readonly string[];
  services: Record<Service, boolean>;
  version: string | null;
}

export function administrationRoutes(options: AdministrationRoutesOptions): Hono<AccountEnv> {
  const { db, admins, services, version } = options;
  const app = new Hono<AccountEnv>();
  const admin = requireAdmin(db, admins);

  app.get('/v1/admin/overview', admin, async (c) =>
    c.json({
      ...(await overview(db)),
      version,
      services: SERVICES.map((id) => ({ id, on: services[id] })),
    }),
  );
  app.get('/v1/admin/people', admin, async (c) => c.json(await people(db, c.req.query('q'))));
  app.post('/v1/admin/people/:id/plan', admin, async (c) => {
    await changePlan(db, c.get('account'), c.req.param('id'), await c.req.json().catch(() => ({})));
    return c.body(null, 204);
  });
  return app;
}
