// Composition root: reads the configuration, wires adapters to ports, starts the server.
// It is the only file outside packages/adapters/ allowed to name a provider.
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { accountsRoutes, localIdentity, type Account } from '@trame/accounts';
import { devMailer } from '@trame/adapter-dev-mailer';
import { resendMailer } from '@trame/adapter-resend';
import { spacesRoutes } from '@trame/spaces';
import { previewsRoutes } from '@trame/previews';
import { listShared, sharesRoutes } from '@trame/shares';
import { readyRoutes } from '@trame/ready';
import { structureRoutes } from '@trame/structure';
import {
  onWrite,
  createByRoutineIn,
  entriesRoutes,
  lockChanges,
  submitChange,
} from '@trame/entries';
import { accessRoutes } from '@trame/access';
import { driveEmail, fileContent, filesRoutes, type Originals } from '@trame/files';
import {
  calendarDisconnect,
  calendarEmail,
  calendarEvents,
  calendarRoutes,
  localCalendar,
  mirroredEvents,
  calendarTool,
  type Calendar,
} from '@trame/calendar';
import { closeAll, startSync, syncRoutes } from '@trame/sync';
import { followedTools } from './syncing.ts';
import { googleCalendar } from '@trame/adapter-google-calendar';
import { askInside, connectorRoutes, type ConnectorDeps, type SeenFile } from '@trame/connector';
import {
  countDollarsAt,
  knowRoutinesBy,
  spendingFor,
  callSeconds,
  callSpent,
  localStore,
  plansRoutes,
  sellPlans,
  serviceMeter,
  startPlanClock,
  type OfferId,
  type Store,
} from '@trame/plans';
import { catalogueClient } from '@trame/adapter-catalogue';
import { chariowStore } from '@trame/adapter-chariow';
import { administrationRoutes, alerting, createAlerts } from '@trame/administration';
import { copiesState, startCopies } from '@trame/copies';
import { copySpace, dataRoutes } from '@trame/data';
import {
  onlyOne,
  routinesRoutes,
  onRoutineEnded,
  costOfRoutine,
  startRoutineClock,
  tellByRoutine,
  tidiedAt,
  type Answer,
  type RoutineDeps,
} from '@trame/routines';
import { joinFiles, serve as atService, servicesRoutes, type ServicesDeps } from '@trame/services';
import { onMail, mailRoutes } from '@trame/mail';
import { findServers, gmailWay, mailboxDoor, standardWay } from '@trame/adapter-mailbox';
import { abilitiesRoutes, inventory } from '@trame/abilities';
import { dayRoutes, myDay } from '@trame/day';
import { skillsRoutes } from '@trame/skills';
import { rulesRoutes, startRules, type Rules, type RulesDeps } from '@trame/rules';
import { startWork, startWorks, worksRoutes, type WorksDeps } from '@trame/works';
import { fitFields, startLearning, understandingRoutes } from '@trame/understanding';
import { answerTouched, ideasRoutes, seekIdeas, type IdeasDeps } from '@trame/ideas';
import {
  checkLimit,
  spend,
  assistantRoutes,
  givenFile,
  handsOf,
  judgeOf,
  wordsOf,
  hearNote,
  lookAlone,
  readAlone,
  seeFile,
  tellRun,
  tellWork,
  tidyAlone,
  weighOf,
  workAlone,
  type AssistantDeps,
} from '@trame/assistant';
import { voiceNotes, voiceTickets, voiceWords } from '@trame/adapter-voice';
import { OPENAI } from '@trame/adapter-openai';
import { CLAUDE } from '@trame/adapter-anthropic';
import { GEMINI } from '@trame/adapter-gemini';
import { anyService, ROUTERS, routed } from '@trame/adapter-routers';
import { HOUSE, HOUSE_NAME, openHouse, toolsRoutes, type Tools } from '@trame/tools';
import {
  DoorError,
  guardedFetch,
  isInside,
  pageOpener,
  pictureOpener,
  toolDoor,
} from '@trame/adapter-mcp-client';
import { readOffice, writeOffice } from '@trame/adapter-office';
import { TOOL_PRESETS } from '@trame/adapter-tool-presets';
import { chatOf, messengerRoutes, type Messenger } from '@trame/messenger';
import {
  readUpdate,
  SECRET_HEADER,
  telegramBot,
  WEBHOOK_PATH,
  webhookSecret,
} from '@trame/adapter-telegram';
import { webPush } from '@trame/adapter-web-push';
import { workshopClient } from '@trame/adapter-workshop';
import { devicesRoutes, notify } from '@trame/devices';
import { googleDrive } from '@trame/adapter-google-drive';
import { googleSignIn } from '@trame/adapter-google-sign-in';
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
import { machines } from '@trame/adapter-machines';
import { writePass } from '@trame/remote-browser';
import {
  browse,
  browserRoutes,
  eraseBrowser,
  letGo,
  startSweep,
  type BrowserDeps,
} from '@trame/browser';
import {
  compute,
  computerRoutes,
  eraseComputer,
  startRuns,
  takeFile,
  type ComputerDeps,
} from '@trame/computer';
import { linkedRoutes } from '@trame/linked';
import { createApp } from './app.ts';
import { linkedDeps } from './linked.ts';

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

// Originals: each person's Google Drive when Trame's OAuth client is set; a local folder in
// development; in production without it, dropping a file is refused.
const readPdf = async (bytes: Uint8Array) =>
  (await extractText(await getDocumentProxy(bytes), { mergePages: true })).text;
const readers = { pdf: readPdf, office: readOffice };
const picture = pictureOpener({ local: config.NODE_ENV !== 'production' });
const sealing = (key: string) => createVault(key, config.TRAME_SECRETS_KEY_FORMER);
const originals: Originals =
  config.TRAME_DRIVE_CLIENT_ID && config.TRAME_DRIVE_CLIENT_SECRET && config.TRAME_SECRETS_KEY
    ? {
        kind: 'drive',
        drive: googleDrive({
          clientId: config.TRAME_DRIVE_CLIENT_ID,
          clientSecret: config.TRAME_DRIVE_CLIENT_SECRET,
          redirectUri: `${config.TRAME_PUBLIC_URL}/auth/drive/callback`,
        }),
        vault: sealing(config.TRAME_SECRETS_KEY),
        // The same OAuth client for both: withdrawing one consent would withdraw the other.
        shared: async (id, email) => Boolean(db) && (await calendarEmail(db!, id)) === email,
        ...readers,
      }
    : config.NODE_ENV === 'production'
      ? { kind: 'none' }
      : { kind: 'local', local: localFiles(config.TRAME_FILES_DIR), ...readers };
if (originals.kind === 'none') log.warn('Drive is not configured: dropping files is refused');

// Calendar: each person's Google Calendar, with the same OAuth client as the Drive; a
// local sample calendar in development; in production without the client, it says unavailable.
const calendar: Calendar =
  config.TRAME_DRIVE_CLIENT_ID && config.TRAME_DRIVE_CLIENT_SECRET && config.TRAME_SECRETS_KEY
    ? {
        kind: 'linked',
        client: googleCalendar({
          clientId: config.TRAME_DRIVE_CLIENT_ID,
          clientSecret: config.TRAME_DRIVE_CLIENT_SECRET,
          redirectUri: `${config.TRAME_PUBLIC_URL}/auth/calendar/callback`,
        }),
        vault: sealing(config.TRAME_SECRETS_KEY),
        shared: async (id, email) => Boolean(db) && (await driveEmail(db!, id)) === email,
      }
    : config.NODE_ENV !== 'production' && config.TRAME_SECRETS_KEY
      ? {
          kind: 'linked',
          client: localCalendar({
            callbackUrl: `${config.TRAME_PUBLIC_URL}/auth/calendar/callback`,
          }),
          vault: sealing(config.TRAME_SECRETS_KEY),
        }
      : { kind: 'none' };
// Messenger: the Telegram bot when its token is set. Telegram calls the webhook (never polling, the
// database sleeps); it is (re)registered at start when the public address is https.
let messenger: Messenger | null = null;
if (config.TRAME_TELEGRAM_TOKEN) {
  const bot = telegramBot({ token: config.TRAME_TELEGRAM_TOKEN });
  try {
    const name = await bot.name();
    messenger = {
      name,
      say: bot.say,
      settle: bot.settle,
      working: bot.working,
      download: bot.download,
    };
    if (config.TRAME_PUBLIC_URL.startsWith('https://'))
      await bot.listen(`${config.TRAME_PUBLIC_URL}${WEBHOOK_PATH}`);
    else log.warn('the public address is not https: Telegram cannot call the webhook');
  } catch (error) {
    log.error('the Telegram bot does not answer: messenger off', { error });
  }
}
// Development without a bot: a local stand-in that logs what the bot would say, so the whole door
// can be tried by posting to the webhook with the secret `local` (never in production).
const localBot = !config.TRAME_TELEGRAM_TOKEN && config.NODE_ENV !== 'production';
if (localBot)
  messenger = {
    name: 'trame_local_bot',
    say: async (chat, text, answers) => log.info('the bot would say', { chat, text, answers }),
    download: async () => new TextEncoder().encode('local file'),
  };
// Notifications on the person's devices: the browsers' own push services, no account to open. The
// sending key comes from the master secret; without one, the console says it is not available.
const push = config.TRAME_SECRETS_KEY
  ? webPush({
      masterKey: config.TRAME_PUSH_KEY ?? config.TRAME_SECRETS_KEY,
      subject: config.TRAME_PUBLIC_URL.startsWith('https://')
        ? config.TRAME_PUBLIC_URL
        : 'mailto:contact@kete.digital',
    })
  : null;
// Tools: the services each person connects. Those offered by name come from the presets; the one that
// needs Trame's own OAuth client is offered as not ready without it.
const googleClient =
  config.TRAME_DRIVE_CLIENT_ID && config.TRAME_DRIVE_CLIENT_SECRET
    ? { id: config.TRAME_DRIVE_CLIENT_ID, secret: config.TRAME_DRIVE_CLIENT_SECRET }
    : null;
const door = toolDoor({
  redirectUri: `${config.TRAME_PUBLIC_URL}/auth/tools/callback`,
  siteUrl: config.TRAME_PUBLIC_URL,
  clients: googleClient
    ? TOOL_PRESETS.filter((p) => p.client === 'google').map((p) => ({
        address: p.address,
        ...googleClient,
        tokenAt: 'https://oauth2.googleapis.com/token',
        ...(p.scope ? { scope: p.scope } : {}),
      }))
    : [],
  local: config.NODE_ENV !== 'production',
});
// A mailbox is a tool reached by the two open standards of mail (spec 095).
const mailbox = mailboxDoor({
  isInside,
  refuse: (reason, said) => new DoorError(reason, said, said),
  local: config.NODE_ENV !== 'production',
});
const tools: Tools = {
  door: {
    ...door,
    actions: ({ kind, ...link }) =>
      kind === 'mail' ? mailbox.actions(link) : door.actions({ ...link, kind }),
    call: ({ kind, ...link }, action, input) =>
      kind === 'mail'
        ? mailbox.call(link, action, input)
        : door.call({ ...link, kind }, action, input),
  },
  ...(db
    ? { fill: (account, spaceId, input) => joinFiles({ db, originals }, account, spaceId, input) }
    : {}),
  vault: config.TRAME_SECRETS_KEY ? sealing(config.TRAME_SECRETS_KEY) : null,
  offered: [
    ...TOOL_PRESETS.map(({ id, name, covers, address, auth, keyAt, client, carrier }) => ({
      id,
      name,
      covers,
      address,
      auth,
      ...(keyAt ? { keyAt } : {}),
      ...(carrier ? { carrier } : {}),
      ...(client ? { account: client } : {}),
      ready: !client || Boolean(googleClient),
    })),
    {
      id: 'trame',
      name: HOUSE_NAME,
      covers:
        'following a value on a public web page (a price, a stock) and bringing what a site publishes, without any account',
      address: HOUSE,
      auth: 'none',
      ready: true,
    },
  ],
};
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
      onError: (error: unknown) => log.error('sync failed', { error }),
    }
  : null;
const syncing = syncDeps ? startSync(syncDeps) : null;
if (syncing) onWrite(syncing.wrote);

// Trame's own services (spec 093): the workshop, and the catalogue with Trame's own key when there is
// one. Every account has them as a tool; what they cost is taken from its credit.
const workshop = config.WORKSHOP_URL
  ? workshopClient({ url: config.WORKSHOP_URL, token: config.WORKSHOP_TOKEN })
  : null;
const catalogue = config.TRAME_CATALOGUE_KEY
  ? catalogueClient({ key: config.TRAME_CATALOGUE_KEY })
  : null;
openHouse(
  workshop || catalogue
    ? {
        actions: async () => [
          ...((await workshop?.actions()) ?? []),
          ...(catalogue?.actions() ?? []),
        ],
        call: async (action, input, key) =>
          action.startsWith('catalog_')
            ? (catalogue?.call(action, input) ?? { text: 'unreachable', failed: true })
            : (workshop?.call(action, input, key) ?? { text: 'unreachable', failed: true }),
        meter: serviceMeter(db!, { margin: config.TRAME_SERVICES_MARGIN }),
      }
    : null,
);

// Plus (spec 064): sold by Chariow when its key, its secret and a product are set; paid for nothing in
// development. Production without a store has no limits, since nobody could lift them.
const products: Partial<Record<OfferId, string>> = {
  ...(config.TRAME_STORE_PLUS_MONTH ? { plus_month: config.TRAME_STORE_PLUS_MONTH } : {}),
  ...(config.TRAME_STORE_PLUS_YEAR ? { plus_year: config.TRAME_STORE_PLUS_YEAR } : {}),
  ...(config.TRAME_STORE_MINUTES ? { minutes: config.TRAME_STORE_MINUTES } : {}),
  ...(config.TRAME_STORE_SERVICES ? { services: config.TRAME_STORE_SERVICES } : {}),
};
const store: Store | null =
  config.TRAME_STORE_KEY && config.TRAME_STORE_SECRETS && products.plus_month
    ? chariowStore<OfferId>({
        apiKey: config.TRAME_STORE_KEY,
        secrets: config.TRAME_STORE_SECRETS.split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        products,
      })
    : config.NODE_ENV === 'production'
      ? null
      : localStore(config.TRAME_PUBLIC_URL);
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

// Trame's own AI: the model behind it, and what one person may use in a day. Prices are dollars per
// million tokens; what is read twice may cost less, so the day's count is never under the truth.
const strongModel = (Array.isArray(OPENAI.models) ? OPENAI.models : []).find(
  (x) => x.id === config.TRAME_AI_STRONG_MODEL,
);
const assistant: AssistantDeps | null = db
  ? {
      db,
      brain: config.TRAME_AI_KEY
        ? OPENAI.brain(config.TRAME_AI_KEY, {
            id: config.TRAME_AI_MODEL,
            input: 0.1,
            output: 0.5,
          })
        : null,
      strong:
        strongModel && config.TRAME_AI_KEY ? OPENAI.brain(config.TRAME_AI_KEY, strongModel) : null,
      own: config.TRAME_SECRETS_KEY
        ? {
            vault: sealing(config.TRAME_SECRETS_KEY),
            makers: [
              OPENAI,
              CLAUDE,
              GEMINI,
              ...ROUTERS.map((r) => routed(r)),
              anyService({ fetch: guardedFetch() }),
            ],
          }
        : null,
      voice: config.TRAME_VOICE_KEY
        ? voiceTickets({
            apiKey: config.TRAME_VOICE_KEY,
            models: [config.TRAME_VOICE_MODEL, config.TRAME_VOICE_SPARE],
            voice: config.TRAME_VOICE_NAME,
            price: { heard: 0.005, spoken: 0.018 },
            // Read on 02/01/2027: the main voice sees for less, the spare one keeps what it read for less.
            each: [config.TRAME_VOICE_MODEL, config.TRAME_VOICE_SPARE].map((name) =>
              name === 'gemini-live-1' ? { seen: 0.015, kept: 0.05 } : { seen: 0.002, kept: 1 },
            ),
            again: { text: 0.75, audio: 3, image: 1 },
          })
        : null,
      mouth: config.TRAME_VOICE_KEY
        ? voiceWords({
            apiKey: config.TRAME_VOICE_KEY,
            model: config.TRAME_MOUTH_MODEL,
            voice: config.TRAME_VOICE_NAME,
            // The price of 2027: today's is half of it.
            price: 18,
          })
        : null,
      ear: config.TRAME_VOICE_KEY
        ? voiceNotes({
            apiKey: config.TRAME_VOICE_KEY,
            model: config.TRAME_EAR_MODEL,
            price: { input: 1.25, output: 7.5 },
          })
        : null,
      readers,
      office: writeOffice,
      picture,
      onError: (error) => log.error('assistant: a part failed', { error }),
      onRefused: (refusal) => log.info('assistant: refused', { ...refusal }),
      // What people say is never logged: only on a developer’s own machine, to follow the AI.
      ...(config.NODE_ENV === 'development' && config.LOG_LEVEL === 'debug'
        ? {
            onTool: (name: string, args: Record<string, unknown>, answer: string) =>
              log.debug('assistant gesture', { name, args, answer }),
          }
        : {}),
      connector,
      tools,
      callSeconds: (accountId, used) => callSeconds(db, accountId, used),
      callSpent: (accountId, before, seconds) => callSpent(db, accountId, before, seconds),
      dailyLimit: Math.round(config.TRAME_AI_DAILY * 1_000_000),
    }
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

// The browser held for each person (spec 109): a provider's machines; in development, this computer's Chrome.
async function browserMachines(): Promise<BrowserDeps['machines'] | null> {
  if (config.TRAME_MACHINES_KEY)
    return machines({
      key: config.TRAME_MACHINES_KEY,
      template: config.TRAME_MACHINES_TEMPLATE,
      region: config.TRAME_MACHINES_REGION,
    });
  if (config.NODE_ENV === 'production') return null;
  const { localChrome, localMachines } = await import('@trame/adapter-local-machines');
  const executable = localChrome();
  return executable
    ? localMachines({ dir: `${config.TRAME_FILES_DIR}/browsers`, executable, local: true })
    : null;
}
const held = assistant && config.TRAME_SECRETS_KEY ? await browserMachines() : null;
const browser: BrowserDeps | null =
  assistant && held && config.TRAME_SECRETS_KEY
    ? {
        db: assistant.db,
        machines: held,
        vault: sealing(config.TRAME_SECRETS_KEY),
        hourly: Math.round(config.TRAME_MACHINES_HOURLY * 1_000_000),
        check: (accountId) => checkLimit(assistant, accountId),
        spend: (accountId, cost) => spend(assistant.db, accountId, cost),
        pass: writePass,
        onError: (error) => log.error('a browser failed', { error }),
      }
    : null;
if (assistant && browser) {
  assistant.browse = (account, input, who) => browse(browser, account, input, who);
  assistant.letGo = (account, by, waits) => letGo(browser.db, account, by, waits);
  startSweep(browser);
}

// The computer of each person (spec 113): apart from their browser, it runs programs and keeps no sign-in.
async function computerMachines(): Promise<ComputerDeps['machines'] | null> {
  if (config.TRAME_MACHINES_KEY)
    return machines({
      key: config.TRAME_MACHINES_KEY,
      name: 'trame-computer',
      template: config.TRAME_COMPUTER_TEMPLATE,
      region: config.TRAME_MACHINES_REGION,
      disk: 10,
    });
  if (config.NODE_ENV === 'production') return null;
  const { localComputers, localPython } = await import('@trame/adapter-local-machines');
  const python = localPython();
  return python ? localComputers({ dir: `${config.TRAME_FILES_DIR}/computers`, python }) : null;
}
const programs = assistant && config.TRAME_SECRETS_KEY ? await computerMachines() : null;
const computer: ComputerDeps | null =
  assistant && programs && config.TRAME_SECRETS_KEY
    ? {
        db: assistant.db,
        machines: programs,
        vault: sealing(config.TRAME_SECRETS_KEY),
        hourly: Math.round(config.TRAME_MACHINES_HOURLY * 1_000_000),
        publicUrl: config.TRAME_PUBLIC_URL,
        check: (accountId) => checkLimit(assistant, accountId),
        spend: (accountId, cost) => spend(assistant.db, accountId, cost),
        file: async (account, spaceId, id) =>
          givenFile(account, id) ??
          (await fileContent(assistant.db, originals, account, spaceId, id)),
        told: (run, talk, account) => tellRun(assistant, run, talk, account),
        onError: (error) => log.error('a computer failed', { error }),
      }
    : null;
if (assistant && computer) {
  assistant.computer = {
    run: (account, input, where) => compute(computer, account, input, where),
    file: (account, id) => takeFile(computer, account, id),
  };
  await startRuns(computer);
}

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

// What this installation has connected, for the public page: it names a door only when it works
// here (no database access, the answer is known at start).
const capabilities = new Hono().get('/v1/capabilities', (ctx) =>
  ctx.json({
    messenger: Boolean(messenger),
    files: originals.kind !== 'none',
    calendar: calendar.kind !== 'none',
    offers: store?.offers ?? [],
    address: config.TRAME_PUBLIC_URL,
  }),
);

// « Continue with Google », with the same OAuth client; a local stand-in in development.
const identity = googleClient
  ? googleSignIn({
      clientId: googleClient.id,
      clientSecret: googleClient.secret,
      redirectUri: `${config.TRAME_PUBLIC_URL}/auth/google/callback`,
    })
  : config.NODE_ENV === 'production'
    ? null
    : localIdentity({ callbackUrl: `${config.TRAME_PUBLIC_URL}/auth/local/callback` });

const features = db
  ? [
      capabilities,
      accountsRoutes({
        db,
        mailer,
        identity,
        admins: config.TRAME_ADMINS,
        publicUrl: config.TRAME_PUBLIC_URL,
        log,
      }),
      spacesRoutes({ db, mailer, publicUrl: config.TRAME_PUBLIC_URL }),
      sharesRoutes({ db, mailer, originals, picture, publicUrl: config.TRAME_PUBLIC_URL }),
      previewsRoutes({
        db,
        picture,
        page: pageOpener({ local: config.NODE_ENV !== 'production' }),
      }),
      structureRoutes({ db }),
      readyRoutes({ db, publicUrl: config.TRAME_PUBLIC_URL }),
      skillsRoutes({ db, weigh: connector.weigh }),
      entriesRoutes({ db }),
      accessRoutes({
        db,
        submit: (account, space, input) =>
          submitChange(db, account, space, input, { internal: true }),
      }),
      filesRoutes({ db, originals, publicUrl: config.TRAME_PUBLIC_URL }),
      syncRoutes(syncDeps!, syncing?.opened),
      calendarRoutes({
        db,
        calendar,
        publicUrl: config.TRAME_PUBLIC_URL,
        onError: (error) => log.error('calendar sync failed', { error }),
      }),
      plansRoutes({
        db,
        store,
        mailer,
        publicUrl: config.TRAME_PUBLIC_URL,
        onOdd: (message, details) => log.error(message, details),
      }),
      administrationRoutes({
        db,
        admins: config.TRAME_ADMINS,
        version: config.APP_VERSION ?? null,
        copies: async () => (copies && owner ? copiesState(copies) : null),
        // What is connected here: a stand-in of development is not.
        services: {
          files: originals.kind === 'drive',
          calendar: Boolean(googleClient) && calendar.kind !== 'none',
          identity: Boolean(googleClient),
          messenger: Boolean(config.TRAME_TELEGRAM_TOKEN),
          assistant: Boolean(config.TRAME_AI_KEY),
          voice: Boolean(config.TRAME_VOICE_KEY),
          mail: Boolean(config.TRAME_MAIL_KEY),
          push: Boolean(push),
          store: Boolean(store && !store.local),
        },
      }),
      dataRoutes({
        db,
        originals,
        publicUrl: config.TRAME_PUBLIC_URL,
        leave: async (account) => {
          await calendarDisconnect(db, calendar, account);
          // Their banks are closed there too.
          if (syncDeps) await closeAll(syncDeps, account.id);
          // Their machine goes with them, and every sign-in it kept.
          if (browser) await eraseBrowser(browser, account.id);
          if (computer) await eraseComputer(computer, account.id, true);
        },
      }),
      routinesRoutes({ db, deps: routineDeps }),
      ...(browser ? [browserRoutes(browser)] : []),
      ...(computer ? [computerRoutes(computer)] : []),
      linkedRoutes(
        db,
        linkedDeps({
          db,
          tools,
          calendar,
          originals,
          messenger,
          assistant,
          browser,
          names: { calendar: 'Google Calendar', files: 'Google Drive', messenger: 'Telegram' },
          onError: (error) => log.error('a connected account was not read', { error }),
        }),
      ),
      devicesRoutes({ db, push }),
      ideasRoutes({ db }),
      abilitiesRoutes({
        db,
        mailer,
        publicUrl: config.TRAME_PUBLIC_URL,
        admins: config.TRAME_ADMINS,
      }),
      understandingRoutes({ db, wrote: learning?.wrote }),
      dayRoutes({
        db,
        events: async ({ accountId, day, timeZone }) => {
          const range = { from: day, to: day, tz: timeZone };
          const { state, events } = await calendarEvents(db, calendar, { id: accountId }, range);
          if (state !== 'connected') return null;
          const ours = await mirroredEvents(db, accountId);
          return events.filter((e) => !ours.has(e.id));
        },
        ...(assistant?.brain
          ? {
              read: (ask) => readAlone(assistant, ask),
              abilities: async (account) =>
                (await inventory(db, account, tools.offered))
                  .filter((a) => a.way === 'ready' && a.consent !== 'no')
                  .slice(0, 80)
                  .map((a) => ({ name: a.name, does: a.description })),
            }
          : {}),
      }),
      worksRoutes(works!),
      rulesRoutes(rulesDeps!),
      servicesRoutes(services!),
      mailRoutes({
        db,
        tools,
        originals,
        ways: [gmailWay, standardWay],
        look: assistant?.brain
          ? (work) => spendingFor({ behind: true }, () => lookAlone(assistant, work))
          : null,
        findServers,
      }),
      toolsRoutes({ db, tools, publicUrl: config.TRAME_PUBLIC_URL }),
      assistantRoutes(assistant!, { onError: (error) => log.error('assistant failed', { error }) }),
      messengerRoutes({
        db,
        originals,
        messenger,
        secret: config.TRAME_TELEGRAM_TOKEN
          ? webhookSecret(config.TRAME_TELEGRAM_TOKEN)
          : localBot
            ? 'local'
            : null,
        read: readUpdate,
        hook: { path: WEBHOOK_PATH, header: SECRET_HEADER },
        ...(assistant?.ear
          ? { hear: (accountId, sound) => hearNote(assistant, accountId, sound) }
          : {}),
        tidiedAt: (spaceId) => tidiedAt(db, spaceId),
        ...(ideas ? { touched: (accountId, data) => answerTouched(ideas, accountId, data) } : {}),
        onError: (error) => log.error('messenger failed', { error }),
      }),
      connectorRoutes({
        deps: connector,
        publicUrl: config.TRAME_PUBLIC_URL,
      }),
    ]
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
const copies = config.TRAME_COPIES_DIR;
const owner = config.DATABASE_OWNER_URL ?? config.DATABASE_URL;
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
