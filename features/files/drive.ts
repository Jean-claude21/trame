import {
  type Vault,
  type Database,
  withAccount,
  AppError,
  withSystem,
  recordJournal,
} from '@trame/platform';
import type { Account } from '@trame/accounts';
import { folderPath } from './domain.ts';
import type { DriveClient, LocalStore, PdfReader, OfficeReader } from './ports.ts';

/**
 * Where originals go. `drive`: each person's own Drive (production). `local`: a folder on the
 * server, in development and tests. `none`: dropping is refused, with the way to connect.
 */
export type Originals =
  | ({
      kind: 'drive';
      drive: DriveClient;
      vault: Vault;
      /** Whether another link of this person rests on the same consent, given with that address. */
      shared?: (accountId: string, email: string) => Promise<boolean>;
    } & Readers)
  | ({ kind: 'local'; local: LocalStore } & Readers)
  | { kind: 'none' };

export interface Readers {
  pdf?: PdfReader;
  office?: OfficeReader;
}

// ---------------------------------------------------------------- the person's Drive

/** Short-lived access tokens, per account, kept in memory only. */
const access = new Map<string, { token: string; expiresAt: number }>();

const STATE_CONTEXT = 'drive-state';
const linkContext = (accountId: string) => `drive:${accountId}`;

export async function driveStatus(
  db: Database,
  originals: Originals,
  account: Account,
): Promise<{ store: Originals['kind']; connected: boolean; email: string }> {
  if (originals.kind !== 'drive')
    return { store: originals.kind, connected: originals.kind === 'local', email: '' };
  const row = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<{ email: string }>('select email from drive_links where account_id = $1', [
          account.id,
        ])
      ).rows[0],
  );
  return { store: 'drive', connected: Boolean(row), email: row?.email ?? '' };
}

/** Where to send the person to allow Trame in their Drive; the state proves who comes back. */
export function driveConnectUrl(originals: Originals, account: Account, back: string): string {
  if (originals.kind !== 'drive') throw new AppError('drive_unavailable', 409);
  const safeBack = back.startsWith('/') && !back.startsWith('//') ? back : '/';
  const state = originals.vault.seal(
    JSON.stringify({ a: account.id, e: Date.now() + 10 * 60 * 1000, b: safeBack }),
    STATE_CONTEXT,
  );
  return originals.drive.authUrl(state);
}

/** Google's answer: the code is exchanged and the refresh token sealed for this account. */
export async function driveCallback(
  db: Database,
  originals: Originals,
  account: Account,
  code: string,
  state: string,
): Promise<{ back: string }> {
  if (originals.kind !== 'drive') throw new AppError('drive_unavailable', 409);
  let claim: { a: string; e: number; b: string };
  try {
    claim = JSON.parse(originals.vault.open(state, STATE_CONTEXT)) as typeof claim;
  } catch {
    throw new AppError('drive_state_invalid', 400);
  }
  // Whoever comes back is whoever left: a link sent to someone else gives nothing.
  if (claim.e < Date.now() || claim.a !== account.id)
    throw new AppError('drive_state_invalid', 400);
  const tokens = await originals.drive.exchange(code);
  await withSystem(db, async (c) => {
    await c.query(
      `insert into drive_links (account_id, email, sealed) values ($1, $2, $3)
       on conflict (account_id) do update set email = excluded.email, sealed = excluded.sealed, created_at = now()`,
      [claim.a, tokens.email, originals.vault.seal(tokens.refreshToken, linkContext(claim.a))],
    );
    await recordJournal(c, {
      accountId: claim.a,
      actor: tokens.email,
      kind: 'drive.connected',
      subject: claim.a,
      data: {},
    });
  });
  access.set(claim.a, { token: tokens.accessToken, expiresAt: tokens.expiresAt });
  return { back: claim.b };
}

export async function driveDisconnect(
  db: Database,
  originals: Originals,
  account: Account,
): Promise<void> {
  if (originals.kind !== 'drive') return;
  const gone = await withSystem(db, async (c) => {
    const row = (
      await c.query<{ sealed: string; email: string }>(
        'delete from drive_links where account_id = $1 returning sealed, email',
        [account.id],
      )
    ).rows[0];
    await recordJournal(c, {
      accountId: account.id,
      actor: account.email,
      kind: 'drive.disconnected',
      subject: account.id,
      data: {},
    });
    return row;
  });
  access.delete(account.id);
  // The service withdraws everything Trame was given at once: what else rests on it would stop.
  if (gone && !(await originals.shared?.(account.id, gone.email)))
    await originals.drive
      .revoke(originals.vault.open(gone.sealed, linkContext(account.id)))
      .catch(() => undefined);
}

/** The address this person linked their Drive with, or null. */
export async function driveEmail(db: Database, accountId: string): Promise<string | null> {
  return withSystem(db, async (c) =>
    c
      .query<{ email: string }>('select email from drive_links where account_id = $1', [accountId])
      .then((r) => r.rows[0]?.email ?? null),
  );
}

/** Where Trame's folder opens in the person's Drive; null before the first file makes it. */
export async function driveFolder(
  db: Database,
  originals: Originals,
  account: Account,
): Promise<string | null> {
  if (originals.kind !== 'drive') return null;
  const token = await accessToken(db, originals, account.id);
  return token ? originals.drive.folderLink(token, folderPath(null)[0]!) : null;
}

async function accessToken(
  db: Database,
  originals: Extract<Originals, { kind: 'drive' }>,
  accountId: string,
): Promise<string | null> {
  const cached = access.get(accountId);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
  const row = await withSystem(
    db,
    async (c) =>
      (
        await c.query<{ sealed: string }>('select sealed from drive_links where account_id = $1', [
          accountId,
        ])
      ).rows[0],
  );
  if (!row) return null;
  try {
    const fresh = await originals.drive.refresh(
      originals.vault.open(row.sealed, linkContext(accountId)),
    );
    access.set(accountId, { token: fresh.accessToken, expiresAt: fresh.expiresAt });
    return fresh.accessToken;
  } catch {
    return null;
  }
}

/** Stores an original in the Drive of `accountId` (or the local folder). */
export async function putOriginal(
  db: Database,
  originals: Originals,
  accountId: string,
  input: { path: string[]; name: string; mime: string; bytes: Uint8Array },
): Promise<{ store: 'drive' | 'local'; ref: string; link: string }> {
  if (originals.kind === 'local') {
    const put = await originals.local.put({ account: accountId, ...input });
    return { store: 'local', ...put };
  }
  if (originals.kind === 'none') throw new AppError('drive_unavailable', 409);
  const token = await accessToken(db, originals, accountId);
  if (!token) throw new AppError('drive_not_connected', 409);
  const parent = await originals.drive.folder(token, input.path);
  const made = await originals.drive.upload(token, { parent, ...input });
  return { store: 'drive', ref: made.id, link: made.link };
}

export async function getOriginal(
  db: Database,
  originals: Originals,
  file: { store: string; ref: string; ownerId: string | null },
): Promise<Uint8Array | null> {
  if (file.store === 'local' && originals.kind === 'local') return originals.local.get(file.ref);
  if (file.store !== 'drive' || originals.kind !== 'drive' || !file.ownerId)
    throw new AppError('file_unreachable', 409);
  const token = await accessToken(db, originals, file.ownerId);
  if (!token) throw new AppError('file_unreachable', 409);
  return originals.drive.download(token, file.ref);
}

/** A place where Trame keeps files it writes itself, in the person's Drive (spec 063). */
export interface Shelf {
  /** Writes the file, over `ref` when it is still there; gives where it is now. */
  write(ref: string | null, file: { path: string[]; name: string; text: string }): Promise<string>;
  remove(ref: string): Promise<void>;
}

export async function openShelf(
  db: Database,
  originals: Originals,
  accountId: string,
): Promise<Shelf> {
  if (originals.kind === 'none') throw new AppError('drive_unavailable', 409);
  const mime = 'text/markdown';
  if (originals.kind === 'local') {
    const { local } = originals;
    if (!local.write) throw new AppError('drive_unavailable', 409);
    const write = local.write.bind(local);
    return {
      async write(ref, { path, name, text }) {
        const bytes = new TextEncoder().encode(text);
        const at = await write({ account: accountId, path, name, bytes });
        if (ref && ref !== at) await local.remove?.(ref);
        return at;
      },
      remove: async (ref) => local.remove?.(ref),
    };
  }
  const token = async () => {
    const found = await accessToken(db, originals, accountId);
    if (!found) throw new AppError('drive_not_connected', 409);
    return found;
  };
  await token();
  // Each folder is looked for once, and by one at a time: two would make it twice.
  const folders = new Map<string, Promise<string>>();
  let line: Promise<unknown> = Promise.resolve();
  const folder = (path: string[]) => {
    const key = path.join('/');
    const known = folders.get(key);
    if (known) return known;
    const found = line.then(async () => originals.drive.folder(await token(), path));
    line = found.catch(() => undefined);
    folders.set(key, found);
    return found;
  };
  return {
    async write(ref, { path, name, text }) {
      const parent = await folder(path);
      const file = { parent, name, mime, bytes: new TextEncoder().encode(text) };
      if (ref && (await originals.drive.rewrite(await token(), ref, file))) return ref;
      return (await originals.drive.upload(await token(), file)).id;
    },
    remove: async (ref) => originals.drive.bin(await token(), ref),
  };
}
