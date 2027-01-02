import { z } from 'zod';

/** Every variable the server reads. `.env.example` documents each one. */
/** An empty value (as in .env.example) means "not configured". */
const optional = z.preprocess((v) => (v === '' ? undefined : v), z.string().min(1).optional());

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  DATABASE_URL: optional,
  // The role that owns the tables, for migrations only; the server runs as DATABASE_URL.
  DATABASE_OWNER_URL: optional,
  // The folder of the nightly copies of the database (spec 090); without it, none is made.
  TRAME_COPIES_DIR: optional,
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  // The deployed commit (Coolify passes it at build); `/health` shows it.
  APP_VERSION: optional,
  // The console's public address: identity providers and links in e-mails come back there.
  TRAME_PUBLIC_URL: z.url().default('http://localhost:3000'),
  /** Where the Windows installer is kept; a trial installation has its own (spec 077). */
  TRAME_WINDOWS_APP: optional,
  // 32 random bytes in base64: seals the tokens of connected services (the vault).
  TRAME_SECRETS_KEY: optional,
  // The former one while it is replaced: see `pnpm --filter @trame/server reseal` (spec 109).
  TRAME_SECRETS_KEY_FORMER: optional,
  // What signs the notifications; left out, it comes from the key above. Set it to the former one when that
  // one is replaced, or every device has to allow them again.
  TRAME_PUSH_KEY: optional,
  // The machines where people's browsers run (spec 109): without the key, Trame holds none.
  TRAME_MACHINES_KEY: optional,
  TRAME_MACHINES_TEMPLATE: optional,
  // The image of their computers (spec 113).
  TRAME_COMPUTER_TEMPLATE: optional,
  TRAME_MACHINES_REGION: optional,
  /** What an hour of a machine awake costs, in dollars. */
  TRAME_MACHINES_HOURLY: z.coerce.number().min(0).max(10).default(0.0155),
  // Sends the e-mails (password reset); without it, development keeps them in a local outbox.
  TRAME_MAIL_KEY: optional,
  // The person's Drive (spec 008): an OAuth client of Trame's own. Unset outside production,
  // originals go to a local folder instead.
  TRAME_DRIVE_CLIENT_ID: optional,
  TRAME_DRIVE_CLIENT_SECRET: optional,
  TRAME_FILES_DIR: z.string().default('.files'),
  // Bank accounts, read only (spec 130): the application registered for them, and its private key.
  TRAME_BANK_APP: optional,
  /** The key in PEM, or the same in base64 on one line. */
  TRAME_BANK_KEY: optional,
  // Telegram bot (spec 015): without it, the messenger door says it is not connected here.
  TRAME_TELEGRAM_TOKEN: optional,
  // The store that sells Plus (spec 064). Without it nobody is limited and nothing is sold here.
  TRAME_STORE_KEY: optional,
  // The signing secrets of its events, comma-separated while one replaces the other.
  TRAME_STORE_SECRETS: optional,
  // Its product for each offer; an offer without one is not shown.
  TRAME_STORE_PLUS_MONTH: optional,
  TRAME_STORE_PLUS_YEAR: optional,
  TRAME_STORE_MINUTES: optional,
  TRAME_STORE_SERVICES: optional,
  /** Trame's own services (spec 093): where the workshop answers, and what it asks to let in. */
  WORKSHOP_URL: optional,
  WORKSHOP_TOKEN: optional,
  /** Trame's own key to the catalogue, for who has none. */
  TRAME_CATALOGUE_KEY: optional,
  /** What a call's cost is multiplied by to make its price. */
  TRAME_SERVICES_MARGIN: z.coerce.number().min(1).max(20).default(1),
  // Trame's own AI (spec 049): without the key, the conversation says it is not open here.
  TRAME_AI_KEY: optional,
  TRAME_AI_MODEL: z.string().default('gpt-6-luna'),
  /** For what is hard, or what the first could not answer; « none »: the same does all. */
  TRAME_AI_STRONG_MODEL: z.string().default('gpt-6.1-terra'),
  /** Euros counted for one dollar of AI, in the credit of each person. */
  TRAME_AI_RATE: z.coerce.number().min(0.1).max(20).default(1),
  // The spoken conversation (spec 051): without the key, only writing is offered.
  TRAME_VOICE_KEY: optional,
  TRAME_VOICE_MODEL: z.string().default('gemini-4-live'),
  // Speaks when the first one is at its provider's ceiling.
  TRAME_VOICE_SPARE: z.string().default('gemini-live-1'),
  TRAME_VOICE_NAME: z.string().default('Kore'),
  // Writes out the recorded messages, with the same key (spec 062).
  TRAME_EAR_MODEL: z.string().default('gemini-transcribe-1'),
  // Says an answer aloud, with the same key and voice (spec 082).
  TRAME_MOUTH_MODEL: z.string().default('gemini-3.8-flash-tts'),
  // Dollars one person may use in a day, writing and voice.
  TRAME_AI_DAILY: z.coerce.number().positive().default(0.25),
  TRAME_MAIL_FROM: z.string().default('Trame <trame@mail.kete.digital>'),
  // Comma-separated e-mail addresses that get the admin role at sign-in.
  TRAME_ADMINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((login) => login.trim())
        .filter(Boolean),
    ),
  // "1" offers the local sign-in; the server ignores it in production.
  TRAME_DEV_SIGN_IN: z.enum(['0', '1']).default('0'),
});

export type Config = Readonly<z.infer<typeof Env>>;

export class ConfigError extends Error {
  constructor(readonly variables: readonly string[]) {
    // Names only: a value may be a secret and must never reach a log.
    super(`Invalid environment variables: ${variables.join(', ')}`);
    this.name = 'ConfigError';
  }
}

/** Reads and checks the environment once, at start. Fails with the names of bad variables. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const parsed = Env.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError([...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))]);
  }
  return Object.freeze(parsed.data);
}
