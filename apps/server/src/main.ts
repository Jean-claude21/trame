// Composition root: reads the configuration, wires adapters to ports, starts the server.
// With `setup/` and `syncing.ts`, the only place outside packages/adapters/ allowed to name a provider.
import { serve } from '@hono/node-server';
import { type Account } from '@trame/accounts';
import { devMailer } from '@trame/adapter-dev-mailer';
import { resendMailer } from '@trame/adapter-resend';
import { listShared } from '@trame/shares';
import { onWrite, createByRoutineIn, lockChanges } from '@trame/entries';
import { calendarEvents, mirroredEvents, calendarTool } from '@trame/calendar';
import { startSync } from '@trame/sync';
import { followedTools } from './syncing.ts';
import { askInside, type ConnectorDeps, type SeenFile } from '@trame/connector';
import {
  countDollarsAt,
  knowRoutinesBy,
  spendingFor,
  sellPlans,
  startPlanClock,
} from '@trame/plans';
import { alerting, createAlerts } from '@trame/administration';
import { startCopies } from '@trame/copies';
import { copySpace } from '@trame/data';
import {
  onlyOne,
  onRoutineEnded,
  costOfRoutine,
  startRoutineClock,
  tellByRoutine,
  type Answer,
  type RoutineDeps,
} from '@trame/routines';
import { serve as atService, type ServicesDeps } from '@trame/services';
import { onMail } from '@trame/mail';
import { myDay } from '@trame/day';
import { startRules, type Rules, type RulesDeps } from '@trame/rules';
import { startWork, startWorks, type WorksDeps } from '@trame/works';
import { fileNames, fitFields, startLearning } from '@trame/understanding';
import { seekIdeas, type IdeasDeps } from '@trame/ideas';
import {
  handsOf,
  judgeOf,
  wordsOf,
  lookAlone,
  readAlone,
  seeFile,
  tellWork,
  tidyAlone,
  weighOf,
  workAlone,
} from '@trame/assistant';
import { pictureOpener } from '@trame/adapter-mcp-client';
import { readOffice } from '@trame/adapter-office';
import { chatOf } from '@trame/messenger';
import { notify } from '@trame/devices';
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
import { setupAi } from './setup/ai.ts';
import { setupMachines } from './setup/machines.ts';
import { setupOutside } from './setup/outside.ts';
import { setupRoutes } from './setup/routes.ts';
import { setupSold } from './setup/sold.ts';

const config = loadConfig(process.env);
const written = createLogger(config.LOG_LEVEL);
// What breaks in production is also written to who runs it (spec 078), once e-mails can leave.
let alert: ReturnType<typeof createAlerts> | undefined;
const log = alerting(written, async (what, fields) => alert?.(what, fields));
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

if (config.NODE_ENV === 'production')
  alert = createAlerts({
    mailer,
    to: config.TRAME_ADMINS,
    publicUrl: config.TRAME_PUBLIC_URL,
    onUnsent: (error) => written.error('an alert did not leave', { error }),
  });

const readPdf = async (bytes: Uint8Array) =>
  (await extractText(await getDocumentProxy(bytes), { mergePages: true })).text;
const readers = { pdf: readPdf, office: readOffice };
const picture = pictureOpener({ local: config.NODE_ENV !== 'production' });
const sealing = (key: string) => createVault(key, config.TRAME_SECRETS_KEY_FORMER);
const outside = await setupOutside({ config, log, db, readers, sealing });
const { originals, calendar, messenger, push, googleClient, tools } = outside;

// A list and a place of a tool go together (spec 110): after each write, at an opening, on the hour, or
// when the service says so.
const syncVault = config.TRAME_SECRETS_KEY ? sealing(config.TRAME_SECRETS_KEY) : null;
/** A key kept on one line in the settings, or as it is in its file. */
const pemOf = (key?: string) =>
  key && !key.includes('-----') ? Buffer.from(key, 'base64').toString() : key;
const syncDeps = db
  ? {
      db,
      vault: syncVault,
      publicUrl: config.TRAME_PUBLIC_URL,
      tools: [
        ...calendarTool(db, calendar, 'Google Agenda'),
        ...followedTools(db, tools, syncVault, !googleClient && config.NODE_ENV !== 'production', {
          app: config.TRAME_BANK_APP,
          key: pemOf(config.TRAME_BANK_KEY),
        }),
      ],
      // Which field takes what, when the rules cannot tell; the person confirms it.
      fit: (account: Account, ask: Parameters<typeof fitFields>[2]) =>
        assistant?.brain
          ? fitFields((read) => readAlone(assistant, read), account, ask)
          : Promise.resolve({}),
      // Under which option a name goes, when this list has never seen it.
      guess: (account: Account, ask: Parameters<typeof fileNames>[2]) =>
        assistant?.brain
          ? fileNames((read) => readAlone(assistant, read), account, ask)
          : Promise.reject(new Error('no ai')),
      onError: (error: unknown) => log.error('sync failed', { error }),
    }
  : null;
const syncing = syncDeps ? startSync(syncDeps) : null;
if (syncing) onWrite(syncing.wrote);

const store = setupSold(config, db);
countDollarsAt(config.TRAME_AI_RATE);
knowRoutinesBy(costOfRoutine);
sellPlans(Boolean(store));

// What every assistant of the person speaks to; a photo or a scan is read by Trame's own AI.
const connector: ConnectorDeps = {
  db: db!,
  sharedWith: (account: Account) => listShared(db!, account),
  tools,
  // The routes of the console, asked from inside: `app` is made below, before anyone calls.
  ask: (...asked) => askInside(app, config.TRAME_PUBLIC_URL)(...asked),
  originals,
  publicUrl: config.TRAME_PUBLIC_URL,
  see: async (account: Account, file: SeenFile) =>
    assistant ? seeFile(assistant, account, file) : null,
  weigh: weighOf(() => assistant),
};

const assistant = db
  ? setupAi({ config, log, db, connector, tools, readers, picture, sealing })
  : null;

// What Trame proposes: its AI looks without touching anything, then does what the person agreed to.
const ideas: IdeasDeps | null = assistant?.brain
  ? {
      db: assistant.db,
      look: (work) => lookAlone(assistant, work),
      aims: async (account, timeZone) => {
        const today = new Date().toLocaleDateString('en-CA', { timeZone });
        return (await myDay({ db: assistant.db }, account, { today, timeZone })).aims.length;
      },
      work: (work) => workAlone(assistant, { ...work, also: ['shape', 'schedule'] }),
      zoneOf: async (account) => (await onlyOne(assistant.db, account, 'ideas'))?.timeZone ?? null,
    }
  : null;

// What each collection means to who wrote in it, learned a little after the write.
const learning = assistant?.brain
  ? startLearning({
      db: assistant.db,
      read: (ask) => spendingFor({ behind: true }, () => readAlone(assistant, ask)),
      onError: (error) => log.error('understanding failed', { error }),
    })
  : null;
if (learning) onWrite(learning.wrote);

const { browser, computer } = await setupMachines({ config, log, assistant, originals, sealing });

// Works in steps: each step with the person's own rights, its end told in the conversation it came from.
const works: WorksDeps | null = assistant
  ? {
      db: assistant.db,
      hands: handsOf(assistant),
      told: async (work, account) => {
        await tellWork(assistant, work, account);
        await rules?.worked(work, account);
      },
      onError: (error) => log.error('a work failed', { error }),
    }
  : null;
if (assistant && works)
  assistant.works = {
    start: (account, spaceId, input, talk) =>
      startWork(works, account, spaceId, input, { origin: 'chat', originId: talk }),
  };

// Routines made of rules: what happens wakes them, never a loop (spec 104).
let rules: Rules | null = null;
const rulesDeps: RulesDeps | null =
  db && works && assistant
    ? {
        db,
        works,
        publicUrl: config.TRAME_PUBLIC_URL,
        judge: judgeOf(assistant),
        tell: (routine, { locale }, said) =>
          tellByRoutine(db, routineDeps, routine, wordsOf(said, locale)),
        onError: (error) => log.error('a rule failed', { error }),
      }
    : null;

const services: ServicesDeps | null = db ? { db, tools, originals } : null;

const routineDeps: RoutineDeps = {
  mailer,
  publicUrl: config.TRAME_PUBLIC_URL,
  onError: (error) => log.error('a routine failed', { error }),
  entries: { lock: lockChanges, create: createByRoutineIn },
  // What Trame itself wrote in that calendar is already said from its entries.
  ...(db
    ? {
        today: async ({ accountId, day, timeZone }) => {
          const { events } = await calendarEvents(
            db,
            calendar,
            { id: accountId },
            {
              from: day,
              to: day,
              tz: timeZone,
            },
          );
          const ours = await mirroredEvents(db, accountId);
          return events.filter((e) => !ours.has(e.id));
        },
      }
    : {}),
  ...(assistant?.brain
    ? {
        ask: (work) => workAlone(assistant, work),
        tidy: (work) => tidyAlone(assistant, work),
        ideas: (work) => seekIdeas(ideas!, work),
      }
    : {}),
  ...(rulesDeps
    ? { rule: async (id) => rules?.hour(id) ?? { state: 'nothing' as const, detail: null } }
    : {}),
  ...(services ? { serve: (work) => atService(services, work) } : {}),
  // Ten minutes at night are enough for a large space; what is left waits for the next one.
  ...(db && originals.kind !== 'none'
    ? {
        copy: (ask) =>
          copySpace({ db, originals, publicUrl: config.TRAME_PUBLIC_URL }, ask, 10 * 60_000),
      }
    : {}),
  ...(db && push ? { notify: (accountId, notice) => notify(db, push, accountId, notice) } : {}),
  ...(db && messenger
    ? {
        say: async (accountId: string, text: string, answers?: Answer[]) => {
          const chat = await chatOf(db, accountId);
          if (!chat) return false;
          await messenger!.say(chat, text, answers);
          return true;
        },
      }
    : {}),
};

const copies = config.TRAME_COPIES_DIR;
const owner = config.DATABASE_OWNER_URL ?? config.DATABASE_URL;
const features =
  db && syncDeps && assistant && works && rulesDeps && services
    ? setupRoutes({
        ...outside,
        config,
        log,
        db,
        mailer,
        picture,
        connector,
        syncDeps,
        syncing,
        store,
        copied: copies && owner ? copies : null,
        assistant,
        browser,
        computer,
        works,
        rulesDeps,
        services,
        ideas,
        learning,
        routineDeps,
      })
    : [];
if (!db) log.warn('DATABASE_URL is not set: only /health answers');

if (rulesDeps) {
  rules = await startRules(rulesDeps);
  onWrite(rules.wrote);
  onMail(rules.mailed);
  onRoutineEnded(rules.ended);
}

// Routines: a clock on the hour that wakes the database only when one is due (REGLES §2).
if (db)
  await startRoutineClock(db, routineDeps, {
    onError: (error) => log.error('routines failed', { error }),
  });

// What a stop of the server left on its way goes on, or asks (spec 103): read once, here.
if (works) await startWorks(works);

if (db && store)
  startPlanClock({ db, mailer, publicUrl: config.TRAME_PUBLIC_URL }, (error) =>
    log.error('plans clock failed', { error }),
  );

// The whole database, copied each night to this server (spec 090).
if (copies && owner)
  startCopies(
    { dir: copies, url: owner },
    (name) => log.info('database copied', { name }),
    (error) => log.error('the database was not copied', { error }),
  );

const app = createApp({
  ...(config.APP_VERSION ? { version: config.APP_VERSION } : {}),
  ...(db ? { pingDatabase: () => pingDatabase(db) } : {}),
  features,
  windowsApp:
    config.TRAME_WINDOWS_APP ??
    'https://github.com/Jean-claude21/trame/releases/download/desktop-main/trame-windows.exe',
  onUnexpected: (error, route) => log.error('unexpected error', { route, error }),
});

serve({ fetch: app.fetch, port: config.PORT, hostname: '0.0.0.0' }, ({ port }) => {
  log.info('trame server listening', { port });
});
