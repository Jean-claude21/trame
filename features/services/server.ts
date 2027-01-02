import { Hono } from 'hono';
import { z } from 'zod';
import { AppError } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { validTimeZone } from '@trame/routines';
import { tryService } from './trying.ts';
import type { ServicesDeps } from './sending.ts';

const Try = z.object({
  tool: z.string().min(1).max(60),
  action: z.string().min(1).max(200),
  input: z.record(z.string(), z.unknown()).default({}),
  name: z.string().trim().max(120).default(''),
  list: z.string().max(200).optional(),
  type: z.uuid().optional(),
  timeZone: z.string().max(60).refine(validTimeZone).default('Europe/Paris'),
});

/** `POST /v1/spaces/:id/services/try`: asks a service once and shows its rows; nothing is written. */
export function servicesRoutes(deps: ServicesDeps): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  app.post(
    '/v1/spaces/:id{[0-9a-f-]{36}}/services/try',
    requireSession(deps.db, { terms: true }),
    async (c) => {
      const parsed = Try.safeParse(await c.req.json().catch(() => ({})));
      if (!parsed.success)
        throw new AppError('invalid_try', 400, { path: parsed.error.issues[0]?.path.join('.') });
      return c.json(await tryService(deps, c.get('account'), c.req.param('id'), parsed.data));
    },
  );
  return app;
}
