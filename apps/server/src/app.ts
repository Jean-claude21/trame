import { Hono } from 'hono';
import type { DatabaseHealthResponse, HealthResponse } from '@trame/contracts';
import { toErrorBody } from '@trame/platform';

export interface AppDependencies {
  /** Present when a database is configured; `/health` never calls it. */
  pingDatabase?: () => Promise<boolean>;
  /** Each feature's routes, mounted at the root. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each feature declares its own context.
  features?: Hono<any>[];
  /** Told of every unexpected error (status 500 and above), to keep it grouped. Never awaited. */
  onUnexpected?: (error: unknown, route: string) => void;
  /** The deployed commit, shown by `/health` so a deployment can be checked. */
  version?: string;
  /** Where `/download/windows` leads: one address for the console and the public page. */
  windowsApp?: string;
}

/** The HTTP surface. Features add their routes through `features`. */
export function createApp(deps: AppDependencies = {}): Hono {
  const app = new Hono();

  app.get('/health', (c) =>
    c.json<HealthResponse>({ status: 'ok', ...(deps.version ? { version: deps.version } : {}) }),
  );

  app.get('/health/db', async (c) => {
    if (!deps.pingDatabase) return c.json<DatabaseHealthResponse>({ status: 'unconfigured' }, 503);
    const ok = await deps.pingDatabase();
    return c.json<DatabaseHealthResponse>({ status: ok ? 'ok' : 'down' }, ok ? 200 : 503);
  });

  const { windowsApp } = deps;
  if (windowsApp) app.get('/download/windows', (c) => c.redirect(windowsApp));

  for (const feature of deps.features ?? []) app.route('/', feature);

  app.notFound((c) => c.json({ error: { code: 'not_found' } }, 404));
  app.onError((error, c) => {
    const { status, body } = toErrorBody(error);
    if (status >= 500) deps.onUnexpected?.(error, c.req.routePath || c.req.path);
    return c.json(body, status as 400);
  });

  return app;
}
