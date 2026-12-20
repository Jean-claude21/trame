// Composition root: reads the configuration, wires adapters to ports, starts the server.
// It is the only file outside packages/adapters/ allowed to name a provider.
import { serve } from '@hono/node-server';
import {
  bypassesRowLevelSecurity,
  createDatabase,
  createLogger,
  loadConfig,
  pingDatabase,
} from '@trame/platform';
import { createApp } from './app.ts';

const config = loadConfig(process.env);
const log = createLogger(config.LOG_LEVEL);
const db = config.DATABASE_URL
  ? createDatabase(config.DATABASE_URL, (error) => log.warn('database idle error', { error }))
  : undefined;

// Row level security only protects spaces from each other if the server's role obeys it.
if (db && (await bypassesRowLevelSecurity(db))) {
  if (config.NODE_ENV === 'production') {
    log.error('the database role bypasses row level security; refusing to start');
    process.exit(1);
  }
  log.warn('the database role bypasses row level security (allowed outside production)');
}

const app = createApp({
  ...(db ? { pingDatabase: () => pingDatabase(db) } : {}),
  onUnexpected: (error, route) => log.error('unexpected error', { route, error }),
});

serve({ fetch: app.fetch, port: config.PORT, hostname: '0.0.0.0' }, ({ port }) => {
  log.info('trame server listening', { port });
});
