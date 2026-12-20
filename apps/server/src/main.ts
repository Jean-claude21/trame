// Composition root: reads the configuration, wires adapters to ports, starts the server.
// It is the only file outside packages/adapters/ allowed to name a provider.
import { serve } from '@hono/node-server';
import { accountsRoutes } from '@trame/accounts';
import { devMailer } from '@trame/adapter-dev-mailer';
import { resendMailer } from '@trame/adapter-resend';
import { spacesRoutes } from '@trame/spaces';
import { structureRoutes } from '@trame/structure';
import { entriesRoutes } from '@trame/entries';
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

// E-mails: Resend when its key is set; otherwise a local outbox that logs the link (never in production).
if (!config.TRAME_MAIL_KEY && config.NODE_ENV === 'production') {
  log.error('TRAME_MAIL_KEY is not set: reset e-mails cannot be sent; refusing to start');
  process.exit(1);
}
const mailer = config.TRAME_MAIL_KEY
  ? resendMailer({ apiKey: config.TRAME_MAIL_KEY, from: config.TRAME_MAIL_FROM })
  : devMailer((mail) =>
      log.info('e-mail kept in the local outbox', { to: mail.to, text: mail.text }),
    );

const features = db
  ? [
      accountsRoutes({
        db,
        mailer,
        admins: config.TRAME_ADMINS,
        publicUrl: config.TRAME_PUBLIC_URL,
        log,
      }),
      spacesRoutes({ db, mailer, publicUrl: config.TRAME_PUBLIC_URL }),
      structureRoutes({ db }),
      entriesRoutes({ db }),
    ]
  : [];
if (!db) log.warn('DATABASE_URL is not set: only /health answers');

const app = createApp({
  ...(db ? { pingDatabase: () => pingDatabase(db) } : {}),
  features,
  onUnexpected: (error, route) => log.error('unexpected error', { route, error }),
});

serve({ fetch: app.fetch, port: config.PORT, hostname: '0.0.0.0' }, ({ port }) => {
  log.info('trame server listening', { port });
});
