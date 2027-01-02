import type { readOffice } from '@trame/adapter-office';
// Composition root: reads the configuration, wires adapters to ports, starts the server.
// It is the only file outside packages/adapters/ allowed to name a provider.
import { localIdentity } from '@trame/accounts';
import { driveEmail, type Originals } from '@trame/files';
import { calendarEmail, localCalendar, type Calendar } from '@trame/calendar';
import { googleCalendar } from '@trame/adapter-google-calendar';
import { joinFiles } from '@trame/services';
import { mailboxDoor } from '@trame/adapter-mailbox';
import { HOUSE, HOUSE_NAME, type Tools } from '@trame/tools';
import { DoorError, isInside, toolDoor } from '@trame/adapter-mcp-client';
import { TOOL_PRESETS } from '@trame/adapter-tool-presets';
import { type Messenger } from '@trame/messenger';
import { telegramBot, WEBHOOK_PATH } from '@trame/adapter-telegram';
import { webPush } from '@trame/adapter-web-push';
import { googleDrive } from '@trame/adapter-google-drive';
import { googleSignIn } from '@trame/adapter-google-sign-in';
import { localFiles } from '@trame/adapter-local-files';
import type { Config, Database, Logger, Vault } from '@trame/platform';

/** Everything that answers from outside: files, calendar, messenger, devices, connected tools, sign-in. */
export async function setupOutside({
  config,
  log,
  db,
  readers,
  sealing,
}: Readonly<{
  config: Config;
  log: Logger;
  db: Database | undefined;
  readers: { pdf: (bytes: Uint8Array) => Promise<string>; office: typeof readOffice };
  sealing: (key: string) => Vault;
}>) {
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
  return { originals, calendar, messenger, localBot, push, googleClient, tools, identity };
}
