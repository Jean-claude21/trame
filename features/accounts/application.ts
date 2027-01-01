import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Scoped,
} from '@trame/platform';
import {
  ForgotInput,
  passwordProblem,
  ResetInput,
  resetExpiry,
  roleFor,
  sessionExpiry,
  SignInInput,
  SignUpInput,
  TERMS_VERSION,
  type Account,
  type Locale,
  type Mascot,
  type Role,
} from './domain.ts';
import { resetMail } from './mail.ts';
import type { Mailer } from './ports.ts';

interface AccountRow {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  locale: Locale;
  mascot: Mascot;
  faces: boolean;
  photo: string | null;
  terms_version: string;
  terms_accepted_at: Date;
}

const COLUMNS = 'id, email, name, role, locale, mascot, faces, terms_version, terms_accepted_at';
const PHOTO = '(select p.version from account_photos p where p.account_id = ';
const PREFIXED = `${COLUMNS.split(', ')
  .map((column) => `a.${column}`)
  .join(', ')}, ${PHOTO}a.id) as photo`;

function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    locale: row.locale,
    mascot: row.mascot,
    faces: row.faces,
    photo: row.photo ?? null,
    termsVersion: row.terms_version,
    termsAcceptedAt: row.terms_accepted_at,
  };
}

/** Only the hash of a session or reset token is stored. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(
      password,
      salt,
      SCRYPT.keylen,
      { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: 64 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key)),
    ),
  );
}

/** `scrypt$N$r$p$salt$key`, salt and key in base64. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return [
    'scrypt',
    SCRYPT.N,
    SCRYPT.r,
    SCRYPT.p,
    salt.toString('base64'),
    key.toString('base64'),
  ].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, , , , salt, key] = stored.split('$');
  if (kind !== 'scrypt' || !salt || !key) return false;
  const expected = Buffer.from(key, 'base64');
  const actual = await derive(password, Buffer.from(salt, 'base64'));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Compared against when the address is unknown, so both answers take the same time. */
const DECOY = hashPassword('decoy-password-never-matches');

export async function openSession(c: Scoped, accountId: string, now: Date): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  // Expired sessions go when someone signs in: no periodic job keeps the database awake.
  await c.query('delete from sessions where expires_at < $1', [now]);
  await c.query('insert into sessions (token_hash, account_id, expires_at) values ($1, $2, $3)', [
    hashToken(token),
    accountId,
    sessionExpiry(now),
  ]);
  return token;
}

export interface AccountsOptions {
  admins: readonly string[];
  now?: Date;
}

/** Creates the account with its dated acceptance of the terms, and opens a session. */
export async function signUp(
  db: Database,
  input: unknown,
  options: AccountsOptions,
): Promise<{ token: string; account: Account }> {
  const parsed = SignUpInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_email', 400);
  const form = parsed.data;
  const problem = passwordProblem(form.password, form.confirm);
  if (problem) throw new AppError(problem, 400);
  if (!form.terms) throw new AppError('terms_not_accepted', 400);
  const now = options.now ?? new Date();
  const passwordHash = await hashPassword(form.password);

  return withSystem(db, async (c) => {
    const taken = await c.query('select 1 from accounts where lower(email) = $1', [form.email]);
    if (taken.rowCount) throw new AppError('email_taken', 409);
    const row = (
      await c.query<AccountRow>(
        `insert into accounts (email, password_hash, role, locale, terms_version, terms_accepted_at)
         values ($1, $2, $3, $4, $5, $6) returning ${COLUMNS}`,
        [
          form.email,
          passwordHash,
          // Anyone can type an address: a listed one is an admin once it is proved (`roleNow`).
          'member',
          form.locale,
          TERMS_VERSION,
          now,
        ],
      )
    ).rows[0]!;
    const token = await openSession(c, row.id, now);
    await recordJournal(c, {
      accountId: row.id,
      actor: row.email,
      kind: 'account.created',
      subject: TERMS_VERSION,
    });
    return { token, account: toAccount(row) };
  });
}

/** Opens a session for the right password; an unknown address and a wrong password look alike. */
export async function signIn(
  db: Database,
  input: unknown,
  options: AccountsOptions,
): Promise<{ token: string; account: Account }> {
  const parsed = SignInInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_credentials', 401);
  const { email, password } = parsed.data;
  const now = options.now ?? new Date();
  const found = await withSystem(db, (c) =>
    c.query<AccountRow & { password_hash: string }>(
      `select ${PREFIXED}, a.password_hash from accounts a where lower(email) = $1`,
      [email],
    ),
  );
  const row = found.rows[0];
  const ok = await verifyPassword(password, row?.password_hash ?? (await DECOY));
  if (!row || !ok) throw new AppError('invalid_credentials', 401);

  return withSystem(db, async (c) => {
    const role = await roleNow(c, row, options.admins);
    const token = await openSession(c, row.id, now);
    await recordJournal(c, { accountId: row.id, actor: row.email, kind: 'account.signed_in' });
    return { token, account: toAccount({ ...row, role }) };
  });
}

/** The role at this sign-in, written if it changed: listed, and the address proved to be theirs. */
export async function roleNow(
  c: Scoped,
  account: Pick<Account, 'id' | 'email' | 'role'>,
  admins: readonly string[],
): Promise<Role> {
  const proved = await c.query(
    'select 1 from accounts where id = $1 and email_proved_at is not null',
    [account.id],
  );
  const role = proved.rowCount ? roleFor(account.email, admins) : 'member';
  if (role !== account.role)
    await c.query('update accounts set role = $2 where id = $1', [account.id, role]);
  return role;
}

/** An account by its id (the connector's bearer token names it), or null. */
export const accountById = (db: Database, id: string): Promise<Account | null> =>
  withSystem(db, (c) => accountIn(c, id));

/** `accountById` inside a caller's transaction. */
export async function accountIn(c: Scoped, id: string): Promise<Account | null> {
  const result = await c.query<AccountRow>(`select ${PREFIXED} from accounts a where a.id = $1`, [
    id,
  ]);
  const row = result.rows[0];
  return row ? toAccount(row) : null;
}

/** The account behind a session token, or null when unknown or expired. */
export async function resolveSession(
  db: Database,
  token: string,
  now: Date = new Date(),
): Promise<Account | null> {
  return withSystem(db, async (c) => {
    const result = await c.query<AccountRow>(
      `select ${PREFIXED} from sessions s join accounts a on a.id = s.account_id
       where s.token_hash = $1 and s.expires_at > $2`,
      [hashToken(token), now],
    );
    const row = result.rows[0];
    return row ? toAccount(row) : null;
  });
}

export async function signOut(db: Database, token: string): Promise<void> {
  await withSystem(db, (c) =>
    c.query('delete from sessions where token_hash = $1', [hashToken(token)]),
  );
}

/**
 * Sends a reset link when the address has an account. The caller answers the same either way, so
 * nobody learns from it whether an address is known.
 */
export async function requestReset(
  db: Database,
  mailer: Mailer,
  input: unknown,
  options: { publicUrl: string; now?: Date },
): Promise<void> {
  const parsed = ForgotInput.safeParse(input);
  if (!parsed.success) return;
  const { email, locale } = parsed.data;
  const now = options.now ?? new Date();
  const token = randomBytes(32).toString('base64url');
  const account = await withSystem(db, async (c) => {
    const found = await c.query<{ id: string; email: string }>(
      'select id, email from accounts where lower(email) = $1',
      [email],
    );
    const row = found.rows[0];
    if (!row) return null;
    // Old links go when a new one is asked: no periodic job.
    await c.query('delete from password_resets where account_id = $1 or expires_at < $2', [
      row.id,
      now,
    ]);
    await c.query(
      'insert into password_resets (token_hash, account_id, expires_at) values ($1, $2, $3)',
      [hashToken(token), row.id, resetExpiry(now)],
    );
    await recordJournal(c, {
      accountId: row.id,
      actor: row.email,
      kind: 'account.reset_requested',
    });
    return row;
  });
  if (!account) return;
  const link = `${options.publicUrl}/reset?token=${token}`;
  await mailer.send(resetMail(account.email, link, locale));
}

/** Sets the new password from a live link, closes every session, and spends the link. */
export async function resetPassword(
  db: Database,
  input: unknown,
  options: { now?: Date } = {},
): Promise<void> {
  const parsed = ResetInput.safeParse(input);
  if (!parsed.success) throw new AppError('reset_invalid', 400);
  const { token, password, confirm } = parsed.data;
  const problem = passwordProblem(password, confirm);
  if (problem) throw new AppError(problem, 400);
  const now = options.now ?? new Date();
  const passwordHash = await hashPassword(password);
  await withSystem(db, async (c) => {
    const found = await c.query<{ account_id: string; email: string }>(
      `select r.account_id, a.email from password_resets r join accounts a on a.id = r.account_id
       where r.token_hash = $1 and r.used_at is null and r.expires_at > $2 for update of r`,
      [hashToken(token), now],
    );
    const row = found.rows[0];
    if (!row) throw new AppError('reset_invalid', 400);
    await c.query('update password_resets set used_at = $2 where token_hash = $1', [
      hashToken(token),
      now,
    ]);
    // The link only went to that address: whoever opened it reads its mail.
    await c.query(
      `update accounts set password_hash = $2, email_proved_at = coalesce(email_proved_at, $3)
       where id = $1`,
      [row.account_id, passwordHash, now],
    );
    await c.query('delete from sessions where account_id = $1', [row.account_id]);
    await recordJournal(c, {
      accountId: row.account_id,
      actor: row.email,
      kind: 'account.password_reset',
    });
  });
}

/** Records, dated, that the person accepted the current terms; kept in the journal too. */
export async function acceptTerms(db: Database, account: Account): Promise<Account> {
  return withAccount(db, account.id, async (c: Scoped) => {
    const row = (
      await c.query<AccountRow>(
        `update accounts set terms_version = $2, terms_accepted_at = now() where id = $1 returning ${COLUMNS}`,
        [account.id, TERMS_VERSION],
      )
    ).rows[0]!;
    await recordJournal(c, {
      accountId: account.id,
      actor: account.email,
      kind: 'account.terms_accepted',
      subject: TERMS_VERSION,
    });
    return toAccount(row);
  });
}

/** The person's language, kept on the account so e-mails and the console follow it. */
/** The name the console shows (spec 011): 1 to 80 characters, or none. */
export async function setName(
  db: Database,
  account: Account,
  raw: unknown,
): Promise<string | null> {
  if (raw !== null && typeof raw !== 'string') throw new AppError('invalid_name', 400);
  const name = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  if (name.length > 80) throw new AppError('invalid_name', 400);
  await withAccount(db, account.id, (c) =>
    c.query('update accounts set name = $2 where id = $1', [account.id, name || null]),
  );
  return name || null;
}

export async function setMascot(db: Database, account: Account, mascot: Mascot): Promise<void> {
  await withAccount(db, account.id, (c) =>
    c.query('update accounts set mascot = $2 where id = $1', [account.id, mascot]),
  );
}

export async function setLocale(db: Database, account: Account, locale: Locale): Promise<void> {
  await withAccount(db, account.id, (c) =>
    c.query('update accounts set locale = $2 where id = $1', [account.id, locale]),
  );
}
