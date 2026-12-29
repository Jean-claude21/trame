import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@trame/platform';
import { DailyLimit, Rights, USED_TODAY, type Right } from '@trame/access';

/**
 * OAuth 2.1 for the person's assistant (spec 012): dynamic registration, authorization code with
 * PKCE (S256), one-hour access tokens and rotating refresh tokens. Everything secret is kept hashed.
 */
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const secret = (prefix: string) => `${prefix}${randomBytes(32).toString('base64url')}`;
const ACCESS_SECONDS = 3600;
const CODE_SECONDS = 600;
const REFRESH_DAYS = 30;

/** What a connected assistant may do (D-012); never beyond the person's role in a space. */
export const ACCESSES = ['edit', 'read'] as const;
export type Access = (typeof ACCESSES)[number];
const isAccess = (v: unknown): v is Access => ACCESSES.includes(v as Access);

export const Registration = z.object({
  client_name: z.string().trim().min(1).max(120).default('Assistant'),
  redirect_uris: z
    .array(
      z
        .string()
        .url()
        .refine(
          (u) => u.startsWith('https://') || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u),
          {
            message: 'https or local only',
          },
        ),
    )
    .min(1)
    .max(10),
});

export async function registerClient(
  db: Database,
  input: unknown,
): Promise<{ client_id: string; client_name: string; redirect_uris: string[] }> {
  const parsed = Registration.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_client_metadata', 400);
  const id = secret('trame-client-').slice(0, 40);
  await withSystem(db, (c) =>
    c.query('insert into oauth_clients (id, name, redirect_uris) values ($1, $2, $3)', [
      id,
      parsed.data.client_name,
      parsed.data.redirect_uris,
    ]),
  );
  return {
    client_id: id,
    client_name: parsed.data.client_name,
    redirect_uris: parsed.data.redirect_uris,
  };
}

export const AuthorizeQuery = z.object({
  response_type: z.literal('code'),
  client_id: z.string().min(1),
  redirect_uri: z.string().url(),
  code_challenge: z.string().min(43).max(128),
  code_challenge_method: z.literal('S256'),
  state: z.string().max(500).optional(),
});

/** Checks an authorization request and keeps it for the person's consent; returns its id. */
export async function startAuthorization(db: Database, query: unknown): Promise<string> {
  const parsed = AuthorizeQuery.safeParse(query);
  if (!parsed.success) throw new AppError('invalid_request', 400);
  const q = parsed.data;
  const client = await withSystem(db, async (c) => {
    const found = await c.query<{ redirect_uris: string[] }>(
      'select redirect_uris from oauth_clients where id = $1',
      [q.client_id],
    );
    return found.rows[0];
  });
  // An unknown client or a return address it did not register: never redirected anywhere.
  if (!client || !client.redirect_uris.includes(q.redirect_uri))
    throw new AppError('invalid_client', 400);
  return withSystem(db, async (c) => {
    const made = await c.query<{ id: string }>(
      `insert into oauth_requests (client_id, redirect_uri, code_challenge, state)
       values ($1, $2, $3, $4) returning id`,
      [q.client_id, q.redirect_uri, q.code_challenge, q.state ?? null],
    );
    return made.rows[0]!.id;
  });
}

interface RequestRow {
  id: string;
  client_id: string;
  client_name: string;
  redirect_uri: string;
  code_challenge: string;
  state: string | null;
}

async function pendingRequest(db: Database, id: string): Promise<RequestRow> {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new AppError('not_found', 404);
  const row = await withSystem(db, async (c) => {
    const found = await c.query<RequestRow>(
      `select r.id, r.client_id, c.name as client_name, r.redirect_uri, r.code_challenge, r.state
       from oauth_requests r join oauth_clients c on c.id = r.client_id
       where r.id = $1 and r.created_at > now() - interval '10 minutes'`,
      [id],
    );
    return found.rows[0];
  });
  if (!row) throw new AppError('not_found', 404);
  return row;
}

/** What the consent screen shows: the assistant's name and where it will go back. */
export async function describeRequest(db: Database, id: string) {
  const row = await pendingRequest(db, id);
  return { clientName: row.client_name, redirectHost: new URL(row.redirect_uri).host };
}

/**
 * The person's answer on the consent screen. Yes: a grant and a one-use code; no: `access_denied`.
 * Returns where the browser goes back.
 */
export async function answerRequest(
  db: Database,
  person: { id: string; email: string },
  id: string,
  approve: boolean,
  access: unknown = 'edit',
): Promise<string> {
  if (approve && !isAccess(access)) throw new AppError('invalid_access', 400);
  const row = await pendingRequest(db, id);
  await withSystem(db, (c) => c.query('delete from oauth_requests where id = $1', [id]));
  const back = new URL(row.redirect_uri);
  if (row.state) back.searchParams.set('state', row.state);
  if (!approve) {
    back.searchParams.set('error', 'access_denied');
    return back.toString();
  }
  const code = secret('trame-code-');
  await withAccount(db, person.id, async (c) => {
    const grant = await c.query<{ id: string }>(
      'insert into oauth_grants (client_id, account_id, access) values ($1, $2, $3) returning id',
      [row.client_id, person.id, access],
    );
    await c.query(
      `insert into oauth_codes (code_hash, grant_id, account_id, redirect_uri, code_challenge, expires_at)
       values ($1, $2, $3, $4, $5, now() + make_interval(secs => $6))`,
      [
        hash(code),
        grant.rows[0]!.id,
        person.id,
        row.redirect_uri,
        row.code_challenge,
        CODE_SECONDS,
      ],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.email,
      kind: 'assistant.connected',
      subject: row.client_name.slice(0, 80),
    });
  });
  back.searchParams.set('code', code);
  return back.toString();
}

export interface Tokens {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
}

async function issue(db: Database, grantId: string, accountId: string): Promise<Tokens> {
  const access = secret('trame-at-');
  const refresh = secret('trame-rt-');
  await withSystem(db, async (c) => {
    await c.query(
      `insert into oauth_tokens (token_hash, grant_id, account_id, expires_at)
       values ($1, $2, $3, now() + make_interval(secs => $4))`,
      [hash(access), grantId, accountId, ACCESS_SECONDS],
    );
    // Rotating: the previous refresh token stops working now.
    await c.query('update oauth_grants set refresh_hash = $2, last_used_at = now() where id = $1', [
      grantId,
      hash(refresh),
    ]);
  });
  return {
    access_token: access,
    token_type: 'Bearer',
    expires_in: ACCESS_SECONDS,
    refresh_token: refresh,
  };
}

const pkce = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

/** The token endpoint: an authorization code (with its verifier), or a refresh token. */
export async function exchange(db: Database, form: Record<string, string>): Promise<Tokens> {
  if (form.grant_type === 'authorization_code') {
    const code = form.code ?? '';
    const row = await withSystem(db, async (c) => {
      // Used at most once, whatever the outcome.
      const found = await c.query<{
        grant_id: string;
        account_id: string;
        redirect_uri: string;
        code_challenge: string;
        client_id: string;
        valid: boolean;
      }>(
        `update oauth_codes o set used_at = now()
         from oauth_grants g
         where o.code_hash = $1 and o.used_at is null and g.id = o.grant_id
         returning o.grant_id, o.account_id, o.redirect_uri, o.code_challenge, g.client_id,
           (o.expires_at > now() and g.revoked_at is null) as valid`,
        [hash(code)],
      );
      return found.rows[0];
    });
    if (
      !row ||
      !row.valid ||
      row.client_id !== form.client_id ||
      row.redirect_uri !== form.redirect_uri ||
      !form.code_verifier ||
      pkce(form.code_verifier) !== row.code_challenge
    ) {
      throw new AppError('invalid_grant', 400);
    }
    return issue(db, row.grant_id, row.account_id);
  }
  if (form.grant_type === 'refresh_token') {
    const row = await withSystem(db, async (c) => {
      const found = await c.query<{ id: string; account_id: string; client_id: string }>(
        `select id, account_id, client_id from oauth_grants
         where refresh_hash = $1 and revoked_at is null and created_at > now() - make_interval(days => $2)`,
        [hash(form.refresh_token ?? ''), REFRESH_DAYS],
      );
      return found.rows[0];
    });
    if (!row || row.client_id !== form.client_id) throw new AppError('invalid_grant', 400);
    return issue(db, row.id, row.account_id);
  }
  throw new AppError('unsupported_grant_type', 400);
}

/** The assistant behind an access token and the person it acts for; `null` when it opens nothing. */
export async function assistantOf(
  db: Database,
  token: string,
): Promise<{
  id: string;
  email: string;
  client: string;
  access: Access;
  rights: Record<string, Right>;
  verify: boolean;
  /** It may use the outside tools the person connected. */
  outside: boolean;
  paused: boolean;
  dailyLimit: number | null;
  grant: string;
} | null> {
  if (!token.startsWith('trame-at-')) return null;
  return withSystem(db, async (c) => {
    const found = await c.query<{
      id: string;
      email: string;
      client: string;
      access: Access;
      rights: Record<string, Right>;
      verify: boolean;
      outside: boolean;
      paused: boolean;
      dailyLimit: number | null;
      grant: string;
    }>(
      `select a.id, a.email, cl.name as client, g.access, g.rights, g.verify, g.outside,
         g.paused_at is not null as paused, g.daily_limit as "dailyLimit", g.id as grant
       from oauth_tokens t
       join oauth_grants g on g.id = t.grant_id and g.revoked_at is null
       join oauth_clients cl on cl.id = g.client_id
       join accounts a on a.id = t.account_id
       where t.token_hash = $1 and t.expires_at > now()`,
      [hash(token)],
    );
    const row = found.rows[0];
    if (!row) return null;
    // Last use, written at most every five minutes.
    await c.query(
      `update oauth_grants set last_used_at = now()
       where id = $1 and (last_used_at is null or last_used_at < now() - interval '5 minutes')`,
      [row.grant],
    );
    return row;
  });
}

export interface ConnectedAssistant {
  id: string;
  name: string;
  connectedAt: Date;
  lastUsedAt: Date | null;
  access: Access;
  rights: Record<string, Right>;
  verify: boolean;
  /** It may use the outside tools the person connected. */
  outside: boolean;
  dailyLimit: number | null;
  usedToday: number;
  paused: boolean;
}

export async function connectedAssistants(
  db: Database,
  accountId: string,
): Promise<ConnectedAssistant[]> {
  // As Trame itself: a client belongs to nobody, so its name is out of an account's reach.
  return withSystem(db, async (c) => {
    const found = await c.query<{
      id: string;
      name: string;
      created_at: Date;
      last_used_at: Date | null;
      access: Access;
      rights: Record<string, Right>;
      verify: boolean;
      outside: boolean;
      daily_limit: number | null;
      used_today: number;
      paused_at: Date | null;
    }>(
      `select g.id, c.name, g.created_at, g.last_used_at, g.access, g.rights, g.verify, g.outside,
         g.daily_limit, ${USED_TODAY} as used_today, g.paused_at from oauth_grants g
       join oauth_clients c on c.id = g.client_id
       where g.account_id = $1 and g.revoked_at is null order by g.created_at desc`,
      [accountId],
    );
    return found.rows.map((r) => ({
      id: r.id,
      name: r.name,
      connectedAt: r.created_at,
      lastUsedAt: r.last_used_at,
      access: r.access,
      rights: r.rights,
      verify: r.verify,
      outside: r.outside,
      dailyLimit: r.daily_limit,
      usedToday: r.used_today,
      paused: r.paused_at !== null,
    }));
  });
}

/** Disconnects an assistant: its tokens stop working at once. */
export async function revokeAssistant(
  db: Database,
  person: { id: string; email: string },
  grantId: string,
): Promise<void> {
  if (!/^[0-9a-f-]{36}$/.test(grantId)) throw new AppError('not_found', 404);
  await withAccount(db, person.id, async (c) => {
    const done = await c.query(
      'update oauth_grants set revoked_at = now(), refresh_hash = null where id = $1 and account_id = $2 and revoked_at is null',
      [grantId, person.id],
    );
    if (!done.rowCount) throw new AppError('not_found', 404);
    await c.query('delete from oauth_tokens where grant_id = $1', [grantId]);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.email,
      kind: 'assistant.disconnected',
      subject: grantId,
    });
  });
}

const AssistantPatch = z
  .object({
    access: z.enum(ACCESSES),
    rights: Rights,
    verify: z.boolean(),
    outside: z.boolean(),
    dailyLimit: DailyLimit,
    paused: z.boolean(),
  })
  .partial();

/** Changes what a connected assistant may do, or pauses it (its calls are refused, saying so). */
export async function setAssistant(
  db: Database,
  person: { id: string; email: string },
  grantId: string,
  input: unknown,
): Promise<void> {
  if (!/^[0-9a-f-]{36}$/.test(grantId)) throw new AppError('not_found', 404);
  const parsed = AssistantPatch.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_access', 400, {
      path: parsed.error.issues[0]?.path.map(String).join('.') ?? '',
    });
  const { access, rights, verify, outside, dailyLimit, paused } = parsed.data;
  await withAccount(db, person.id, async (c) => {
    const done = await c.query(
      `update oauth_grants set
         access = coalesce($3, access),
         rights = coalesce($4::jsonb, rights),
         verify = coalesce($5, verify),
         outside = coalesce($9, outside),
         daily_limit = case when $6 then $7 else daily_limit end,
         paused_at = case when $8::boolean is null then paused_at
                          when $8 then coalesce(paused_at, now()) else null end
       where id = $1 and account_id = $2 and revoked_at is null`,
      [
        grantId,
        person.id,
        access ?? null,
        rights ? JSON.stringify(rights) : null,
        verify ?? null,
        dailyLimit !== undefined,
        dailyLimit ?? null,
        paused ?? null,
        outside ?? null,
      ],
    );
    if (!done.rowCount) throw new AppError('not_found', 404);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.email,
      kind: 'assistant.changed',
      subject: grantId,
    });
  });
}
