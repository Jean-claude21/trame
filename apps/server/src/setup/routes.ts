import type { setupOutside } from './outside.ts';
// Composition root: reads the configuration, wires adapters to ports, starts the server.
// It is the only file outside packages/adapters/ allowed to name a provider.
import { Hono } from 'hono';
import { accountsRoutes, type Mailer } from '@trame/accounts';
import { spacesRoutes } from '@trame/spaces';
import { previewsRoutes } from '@trame/previews';
import { sharesRoutes } from '@trame/shares';
import { readyRoutes } from '@trame/ready';
import { structureRoutes } from '@trame/structure';
import { entriesRoutes, submitChange } from '@trame/entries';
import { accessRoutes } from '@trame/access';
import { fileContent, filesRoutes, keepWords, readFile } from '@trame/files';
import {
  calendarDisconnect,
  calendarEvents,
  calendarRoutes,
  mirroredEvents,
} from '@trame/calendar';
import { closeAll, syncRoutes, type startSync, type SyncDeps } from '@trame/sync';
import { connectorRoutes, type ConnectorDeps } from '@trame/connector';
import { spendingFor, plansRoutes, type Store } from '@trame/plans';
import { administrationRoutes } from '@trame/administration';
import { copiesState } from '@trame/copies';
import { dataRoutes } from '@trame/data';
import { routinesRoutes, tidiedAt, type RoutineDeps } from '@trame/routines';
import { servicesRoutes, type ServicesDeps } from '@trame/services';
import { mailRoutes } from '@trame/mail';
import { findServers, gmailWay, standardWay } from '@trame/adapter-mailbox';
import { abilitiesRoutes, inventory } from '@trame/abilities';
import { dayRoutes } from '@trame/day';
import { skillsRoutes } from '@trame/skills';
import { rulesRoutes, type RulesDeps } from '@trame/rules';
import { worksRoutes, type WorksDeps } from '@trame/works';
import {
  partsIn,
  pictureNames,
  readRights,
  startLearning,
  understandingRoutes,
} from '@trame/understanding';
import { answerTouched, ideasRoutes, type IdeasDeps } from '@trame/ideas';
import {
  assistantRoutes,
  hearNote,
  lookAlone,
  readAlone,
  type AssistantDeps,
} from '@trame/assistant';
import { toolsRoutes } from '@trame/tools';
import { pageOpener } from '@trame/adapter-mcp-client';
import { messengerRoutes } from '@trame/messenger';
import { readUpdate, SECRET_HEADER, WEBHOOK_PATH, webhookSecret } from '@trame/adapter-telegram';
import { devicesRoutes } from '@trame/devices';
import { browserRoutes, eraseBrowser, type BrowserDeps } from '@trame/browser';
import { computerRoutes, eraseComputer, type ComputerDeps } from '@trame/computer';
import { linkedRoutes } from '@trame/linked';
import { linkedDeps } from '../linked.ts';
import type { Config, Database, Logger } from '@trame/platform';

export interface Parts extends Outside {
  config: Config;
  log: Logger;
  db: Database;
  mailer: Mailer;
  picture: NonNullable<AssistantDeps['picture']>;
  connector: ConnectorDeps;
  syncDeps: SyncDeps;
  syncing: ReturnType<typeof startSync> | null;
  store: Store | null;
  /** Where the nightly copies are, when they are made. */
  copied: string | null;
  assistant: AssistantDeps | null;
  browser: BrowserDeps | null;
  computer: ComputerDeps | null;
  works: WorksDeps;
  rulesDeps: RulesDeps;
  services: ServicesDeps;
  ideas: IdeasDeps | null;
  learning: ReturnType<typeof startLearning> | null;
  routineDeps: RoutineDeps;
}
type Outside = Awaited<ReturnType<typeof setupOutside>>;

/** Every door of the server, each need with what it works with. */
export function setupRoutes(parts: Parts) {
  const {
    config,
    log,
    db,
    mailer,
    identity,
    originals,
    picture,
    connector,
    syncDeps,
    syncing,
    calendar,
    store,
    copied,
    messenger,
    localBot,
    push,
    googleClient,
    tools,
    assistant,
    browser,
    computer,
    works,
    rulesDeps,
    services,
    ideas,
    learning,
    routineDeps,
  } = parts;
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

  return [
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
    structureRoutes({
      db,
      // What names look like, when no word says it; kept away with the same switch as their lists.
      pictures: assistant?.brain
        ? async (account, names) =>
            (await readRights(db, account)).alone
              ? pictureNames((ask) => readAlone(assistant, ask), account, names)
              : null
        : undefined,
    }),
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
      copies: async () => (copied ? copiesState(copied) : null),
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
    understandingRoutes({
      db,
      wrote: learning?.wrote,
      parts: assistant?.brain
        ? async (account, space, file) => {
            // Its own words when it has some; a photo or a scan is looked at.
            const { text } = await readFile(db, account, space, file);
            let words: string | null = text;
            if (text.trim().length < 20) {
              const original = await fileContent(db, originals, account, space, file);
              words = (await connector.see?.(account, original)) ?? null;
              if (words) await keepWords(db, account, space, file, words);
            }
            return partsIn((ask) => readAlone(assistant, ask), account, words ?? '');
          }
        : undefined,
    }),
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
  ];
}
