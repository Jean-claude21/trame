import { randomBytes } from 'node:crypto';
import { AppError, recordJournal, withSystem, type Database } from '@trame/platform';
import {
  accountIn,
  hashPassword,
  hashToken,
  openSession,
  roleNow,
  signIn,
  type AccountsOptions,
} from './application.ts';
import { ARRIVAL_MINUTES, LOCALES, TERMS_VERSION, type Account } from './domain.ts';
import type { OutsidePerson } from './ports.ts';

/** What an arrival leads to: a session, or a step the person must still take. */
export type Arrival =
  | { kind: 'in'; token: string }
  /** `known`: an account has this address already, so its password is asked once. */
  | { kind: 'waits'; token: string; known: boolean };

/**
 * Someone comes back from Google. A Google account already joined to an account opens it. Any other
 * waits: an address alone never opens an existing account, whose creator may be someone else.
 */
export async function arrive(
  db: Database,
  person: OutsidePerson,
  options: AccountsOptions,
): Promise<Arrival> {
  if (!person.verified) throw new AppError('identity_unverified', 403);
  const now = options.now ?? new Date();
  const email = person.email.toLowerCase();
  return withSystem(db, async (c) => {
    const found = await c.query<{ account_id: string }>(
      'select account_id from identities where sub = $1',
      [person.sub],
    );
    const id = found.rows[0]?.account_id;
    if (id) {
      const account = (await accountIn(c, id))!;
      await roleNow(c, account, options.admins);
      const token = await openSession(c, id, now);
      await recordJournal(c, {
        accountId: id,
        actor: account.email,
        kind: 'account.signed_in',
        subject: 'identity',
      });
      return { kind: 'in', token };
    }
    const token = randomBytes(32).toString('base64url');
    await c.query('delete from identity_arrivals where expires_at < $1 or sub = $2', [
      now,
      person.sub,
    ]);
    await c.query(
      `insert into identity_arrivals (token_hash, sub, email, name, expires_at)
       values ($1, $2, $3, $4, $5)`,
      [
        hashToken(token),
        person.sub,
        email,
        person.name?.trim().slice(0, 80) || null,
        new Date(now.getTime() + ARRIVAL_MINUTES * 60_000),
      ],
    );
    const known = await c.query('select 1 from accounts where lower(email) = $1', [email]);
    return { kind: 'waits', token, known: Boolean(known.rowCount) };
  });
}

/** Who waits behind a token, for the screen; null when it is spent or too old. */
export async function readArrival(
  db: Database,
  token: string,
  now: Date = new Date(),
): Promise<{ email: string; name: string | null; known: boolean } | null> {
  return withSystem(db, async (c) => {
    const rows = await c.query<{ email: string; name: string | null; known: boolean }>(
      `select g.email, g.name, exists (select 1 from accounts a where lower(a.email) = g.email) as known
       from identity_arrivals g where g.token_hash = $1 and g.expires_at > $2`,
      [hashToken(token), now],
    );
    return rows.rows[0] ?? null;
  });
}

/**
 * The last step: a new person accepts the terms, and the account is created; someone who has an
 * account gives its password once, and the two are joined.
 */
export async function finishArrival(
  db: Database,
  token: string,
  input: Record<string, unknown>,
  options: AccountsOptions,
): Promise<{ token: string; account: Account }> {
  const now = options.now ?? new Date();
  const waiting = await readArrival(db, token, now);
  if (!waiting) throw new AppError('identity_expired', 400);
  if (waiting.known) {
    const entered = await signIn(
      db,
      { email: waiting.email, password: String(input.password ?? '') },
      options,
    );
    await withSystem(db, async (c) => {
      const sub = await spend(c, token, now);
      await join(c, sub, entered.account, waiting.email);
    });
    return entered;
  }
  if (input.terms !== true) throw new AppError('terms_not_accepted', 400);
  const locale = LOCALES.find((l) => l === input.locale) ?? 'fr';
  // No password was chosen: one nobody knows stands there until « forgot password » sets another.
  const passwordHash = await hashPassword(randomBytes(32).toString('base64url'));
  return withSystem(db, async (c) => {
    const sub = await spend(c, token, now);
    const made = await c.query<{ id: string }>(
      `insert into accounts (email, password_hash, name, role, locale, terms_version, terms_accepted_at)
       values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing returning id`,
      [waiting.email, passwordHash, waiting.name, 'member', locale, TERMS_VERSION, now],
    );
    if (!made.rows[0]) throw new AppError('email_taken', 409);
    const account = (await accountIn(c, made.rows[0].id))!;
    await recordJournal(c, {
      accountId: account.id,
      actor: account.email,
      kind: 'account.created',
      subject: TERMS_VERSION,
    });
    await join(c, sub, account, waiting.email);
    const role = await roleNow(c, account, options.admins);
    return { token: await openSession(c, account.id, now), account: { ...account, role } };
  });
}

type Scope = Parameters<Parameters<typeof withSystem>[1]>[0];

async function spend(c: Scope, token: string, now: Date): Promise<string> {
  const gone = await c.query<{ sub: string }>(
    'delete from identity_arrivals where token_hash = $1 and expires_at > $2 returning sub',
    [hashToken(token), now],
  );
  if (!gone.rows[0]) throw new AppError('identity_expired', 400);
  return gone.rows[0].sub;
}

async function join(c: Scope, sub: string, account: Account, email: string): Promise<void> {
  const joined = await c.query(
    `insert into identities (sub, account_id, email) values ($1, $2, $3) on conflict do nothing`,
    [sub, account.id, email],
  );
  if (!joined.rowCount) throw new AppError('identity_taken', 409);
  await c.query(
    `update accounts set email_proved_at = coalesce(email_proved_at, now())
     where id = $1 and lower(email) = lower($2)`,
    [account.id, email],
  );
  await recordJournal(c, {
    accountId: account.id,
    actor: account.email,
    kind: 'account.identity_joined',
    subject: email,
  });
}

/** From the settings, signed in: this Google account opens this account from now on. */
export async function joinIdentity(
  db: Database,
  account: Account,
  person: OutsidePerson,
): Promise<void> {
  if (!person.verified) throw new AppError('identity_unverified', 403);
  await withSystem(db, async (c) => {
    const mine = await c.query<{ sub: string }>(
      'select sub from identities where account_id = $1',
      [account.id],
    );
    if (mine.rows[0]?.sub === person.sub) return;
    if (mine.rows[0]) await c.query('delete from identities where account_id = $1', [account.id]);
    await join(c, person.sub, account, person.email.toLowerCase());
  });
}

/** The address of the Google account that opens this account, or null. */
export async function identityOf(db: Database, accountId: string): Promise<string | null> {
  return withSystem(db, async (c) => {
    const rows = await c.query<{ email: string }>(
      'select email from identities where account_id = $1',
      [accountId],
    );
    return rows.rows[0]?.email ?? null;
  });
}

/** Google no longer opens this account; the e-mail and a password still do. */
export async function leaveIdentity(db: Database, account: Account): Promise<void> {
  await withSystem(db, async (c) => {
    const gone = await c.query('delete from identities where account_id = $1', [account.id]);
    if (gone.rowCount)
      await recordJournal(c, {
        accountId: account.id,
        actor: account.email,
        kind: 'account.identity_left',
      });
  });
}
