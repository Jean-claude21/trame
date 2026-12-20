// Composition root: reads the configuration, wires adapters to ports, starts the server.
// It is the only file outside packages/adapters/ allowed to name a provider.
import { serve } from '@hono/node-server';
import { accountsRoutes } from '@trame/accounts';
import { devMailer } from '@trame/adapter-dev-mailer';
import { resendMailer } from '@trame/adapter-resend';
import { spacesRoutes } from '@trame/spaces';
import { structureRoutes } from '@trame/structure';
import { entriesRoutes, submitChange } from '@trame/entries';
import { agentsRoutes } from '@trame/agents';
import { filesRoutes, type Originals } from '@trame/files';
import { connectorRoutes } from '@trame/connector';
import { dataRoutes } from '@trame/data';
import { routinesRoutes, startRoutineClock } from '@trame/routines';
import { googleDrive } from '@trame/adapter-google-drive';
import { localFiles } from '@trame/adapter-local-files';
import { extractText, getDocumentProxy } from 'unpdf';
import {
  bypassesRowLevelSecurity,
  createDatabase,
  createVault,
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

// Originals: each person's Google Drive when Trame's OAuth client is set; a local folder in
// development; in production without it, dropping a file is refused.
const readPdf = async (bytes: Uint8Array) =>
  (await extractText(await getDocumentProxy(bytes), { mergePages: true })).text;
const originals: Originals =
  config.TRAME_DRIVE_CLIENT_ID && config.TRAME_DRIVE_CLIENT_SECRET && config.TRAME_SECRETS_KEY
    ? {
        kind: 'drive',
        drive: googleDrive({
          clientId: config.TRAME_DRIVE_CLIENT_ID,
          clientSecret: config.TRAME_DRIVE_CLIENT_SECRET,
          redirectUri: `${config.TRAME_PUBLIC_URL}/auth/drive/callback`,
        }),
        vault: createVault(config.TRAME_SECRETS_KEY),
        pdf: readPdf,
      }
    : config.NODE_ENV === 'production'
      ? { kind: 'none' }
      : { kind: 'local', local: localFiles(config.TRAME_FILES_DIR), pdf: readPdf };
if (originals.kind === 'none') log.warn('Drive is not configured: dropping files is refused');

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
      agentsRoutes({
        db,
        submit: (account, space, input) =>
          submitChange(db, account, space, input, { internal: true }),
      }),
      filesRoutes({ db, originals, publicUrl: config.TRAME_PUBLIC_URL }),
      dataRoutes({ db, originals }),
      routinesRoutes({ db, deps: { mailer, publicUrl: config.TRAME_PUBLIC_URL } }),
      connectorRoutes({
        deps: { db, originals, publicUrl: config.TRAME_PUBLIC_URL },
        publicUrl: config.TRAME_PUBLIC_URL,
      }),
    ]
  : [];
if (!db) log.warn('DATABASE_URL is not set: only /health answers');

// Routines: a clock on the hour that wakes the database only when one is due (REGLES §2).
if (db)
  await startRoutineClock(
    db,
    { mailer, publicUrl: config.TRAME_PUBLIC_URL },
    { onError: (error) => log.error('routines failed', { error }) },
  );

const app = createApp({
  ...(config.APP_VERSION ? { version: config.APP_VERSION } : {}),
  ...(db ? { pingDatabase: () => pingDatabase(db) } : {}),
  features,
  onUnexpected: (error, route) => log.error('unexpected error', { route, error }),
});

serve({ fetch: app.fetch, port: config.PORT, hostname: '0.0.0.0' }, ({ port }) => {
  log.info('trame server listening', { port });
});
