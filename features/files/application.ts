import { createHash } from 'node:crypto';
import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Scoped,
  type Vault,
} from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import {
  cleanName,
  folderPath,
  isPdf,
  isTextual,
  keptText,
  MAX_FILE_BYTES,
  type FileVersion,
} from './domain.ts';
import type { DriveClient, LocalStore, OfficeReader, PdfReader } from './ports.ts';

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

export interface FileRow {
  id: string;
  name: string;
  mime: string;
  size: number;
  sha256: string;
  store: 'drive' | 'local';
  link: string;
  path: string;
  createdAt: string;
  updatedAt: string;
  ownerId: string | null;
  missingSince: string | null;
  versions: FileVersion[];
  uses: number;
}

export interface FileUse {
  entry: string;
  typeId: string;
  key: string;
  role: string;
  values: Record<string, unknown>;
}

const FILE_COLUMNS = `id, name, mime, size::int as size, sha256, store, link, path,
  created_at as "createdAt", updated_at as "updatedAt", owner_id as "ownerId",
  missing_since as "missingSince", versions`;

/** Entries (live) whose file fields reference this file. */
const USES_SQL = `select e.id as entry, e.type_id as "typeId", kv.key, coalesce(item ->> 'role', '') as role, e.values
  from entries e, jsonb_each(e.values) kv, jsonb_array_elements(
    case when jsonb_typeof(kv.value) = 'array' then kv.value else '[]'::jsonb end) item
  where e.space_id = $1 and e.deleted_at is null and item ->> 'file' = $2::text`;

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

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
async function putOriginal(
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

async function getOriginal(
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

// ---------------------------------------------------------------- dropping a file

/** The words of a file, or nothing when it has none of its own (a photo, a scan). */
export async function wordsOf(
  readers: Readers,
  name: string,
  mime: string,
  bytes: Uint8Array,
): Promise<string> {
  try {
    if (isTextual(mime, name)) return keptText(new TextDecoder('utf-8').decode(bytes));
    if (isPdf(mime, name) && readers.pdf)
      // A copy: the PDF reader may take over (detach) the buffer it is given, and the original
      // must still be stored whole afterwards.
      return keptText(await readers.pdf(bytes.slice()));
    return keptText(readers.office?.(bytes, name, mime) ?? '');
  } catch {
    // An unreadable file is still kept: only its text is missing.
  }
  return '';
}

/** A few stray characters are what a scan gives: nothing was read. */
export const hasWords = (text: string) => text.trim().length >= 20;

/**
 * Keeps what was read by sight in a file that has no words of its own (spec 071): it is read once,
 * and found by search from then on. Words it already has are never replaced.
 */
export async function keepWords(
  db: Database,
  account: Account,
  spaceId: string,
  fileId: string,
  words: string,
): Promise<void> {
  await requireRole(db, account.id, spaceId, 'read');
  const text = keptText(words);
  if (!hasWords(text)) return;
  await withSystem(db, (c) =>
    c.query(
      `update files set text = $3 where id = $1 and space_id = $2 and forgotten_at is null
         and length(trim(text)) < 20`,
      [fileId, spaceId, text],
    ),
  );
}

export type UploadResult =
  | { upload: string; name: string; size: number; sha256: string }
  | { duplicate: string; name: string };

/**
 * Stores the original in the dropper's Drive, at My Drive › Trame › <App>, then waits for the
 * Change (`file.add`) that makes it a file of the space. The same content already in the space is
 * not stored again: its file is given back.
 */
export async function dropFile(
  db: Database,
  originals: Originals,
  account: Account,
  spaceId: string,
  input: {
    name: string;
    mime: string;
    bytes: Uint8Array;
    appId?: string | null;
    /** What was already read in it, for a photo or a scan that has no words of its own. */
    words?: string;
  },
): Promise<UploadResult> {
  await requireRole(db, account.id, spaceId, 'propose');
  if (input.bytes.byteLength > MAX_FILE_BYTES)
    throw new AppError('file_too_large', 413, { max: MAX_FILE_BYTES });
  if (input.bytes.byteLength === 0) throw new AppError('file_empty', 400);
  const name = cleanName(input.name);
  const mime = (input.mime || 'application/octet-stream').split(';')[0]!.trim().toLowerCase();
  const fingerprint = sha256(input.bytes);
  const known = await withAccount(db, account.id, async (c) => {
    const twin = (
      await c.query<{ id: string; name: string }>(
        'select id, name from files where space_id = $1 and sha256 = $2 and forgotten_at is null',
        [spaceId, fingerprint],
      )
    ).rows[0];
    const app = input.appId
      ? (
          await c.query<{ name: string }>('select name from apps where id = $1 and space_id = $2', [
            input.appId,
            spaceId,
          ])
        ).rows[0]
      : undefined;
    return { twin, app };
  });
  if (known.twin) return { duplicate: known.twin.id, name: known.twin.name };
  const path = folderPath(known.app?.name ?? null);
  const own = await wordsOf(originals.kind === 'none' ? {} : originals, name, mime, input.bytes);
  const text = hasWords(own) || !input.words ? own : keptText(input.words);
  const stored = await putOriginal(db, originals, account.id, {
    path,
    name,
    mime,
    bytes: input.bytes,
  });
  const id = await withSystem(db, async (c) => {
    const row = (
      await c.query<{ id: string }>(
        `insert into uploads (space_id, account_id, name, mime, size, sha256, store, ref, link, path, text)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) returning id`,
        [
          spaceId,
          account.id,
          name,
          mime,
          input.bytes.byteLength,
          fingerprint,
          stored.store,
          stored.ref,
          stored.link,
          path.join(' › '),
          text,
        ],
      )
    ).rows[0]!;
    await recordJournal(c, {
      accountId: account.id,
      actor: account.email,
      kind: 'file.dropped',
      subject: row.id,
      data: { space: spaceId, size: input.bytes.byteLength },
    });
    return row.id;
  });
  return { upload: id, name, size: input.bytes.byteLength, sha256: fingerprint };
}

// ---------------------------------------------------------------- what the pipe calls

interface UploadRow {
  account_id: string;
  name: string;
  mime: string;
  size: number;
  sha256: string;
  store: string;
  ref: string;
  link: string;
  path: string;
  text: string;
}

async function takeUpload(c: Scoped, spaceId: string, uploadId: string): Promise<UploadRow> {
  const row = (
    await c.query<UploadRow>(
      `update uploads set used_at = now() where id = $1 and space_id = $2 and used_at is null
       returning account_id, name, mime, size::int as size, sha256, store, ref, link, path, text`,
      [uploadId, spaceId],
    )
  ).rows[0];
  if (!row) throw new AppError('upload_not_found', 404);
  return row;
}

async function twinOf(c: Scoped, spaceId: string, sha: string, except?: string) {
  return (
    await c.query<{ id: string }>(
      'select id from files where space_id = $1 and sha256 = $2 and forgotten_at is null and id is distinct from $3',
      [spaceId, sha, except ?? null],
    )
  ).rows[0];
}

/** The same original held for another space, by whoever dropped it: nothing is stored twice (spec 085). */
export async function holdElsewhere(
  db: Database,
  account: Account,
  uploadId: string,
  toSpace: string,
): Promise<string | null> {
  await requireRole(db, account.id, toSpace, 'propose');
  return withSystem(db, async (c) => {
    const twin = await c.query(
      `select 1 from files f join uploads u on u.sha256 = f.sha256
       where u.id = $1 and f.space_id = $2 and f.forgotten_at is null`,
      [uploadId, toSpace],
    );
    if (twin.rowCount) return null;
    const held = await c.query<{ id: string }>(
      `insert into uploads (space_id, account_id, name, mime, size, sha256, store, ref, link, path, text)
       select $3, account_id, name, mime, size, sha256, store, ref, link, path, text
       from uploads where id = $1 and account_id = $2 returning id`,
      [uploadId, account.id, toSpace],
    );
    return held.rows[0]?.id ?? null;
  });
}

/** `file.add`: the held upload becomes a file of the space. */
export async function addFileIn(c: Scoped, spaceId: string, uploadId: string): Promise<string> {
  const up = await takeUpload(c, spaceId, uploadId);
  const twin = await twinOf(c, spaceId, up.sha256);
  if (twin) throw new AppError('file_duplicate', 409, { file: twin.id });
  return (
    await c.query<{ id: string }>(
      `insert into files (space_id, owner_id, name, mime, size, sha256, store, ref, link, path, text)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) returning id`,
      [
        spaceId,
        up.account_id,
        up.name,
        up.mime,
        up.size,
        up.sha256,
        up.store,
        up.ref,
        up.link,
        up.path,
        up.text,
      ],
    )
  ).rows[0]!.id;
}

/** The columns a version replaces, kept whole in a Change so an undo can put them back. */
export interface FileState {
  owner_id: string | null;
  name: string;
  mime: string;
  size: number;
  sha256: string;
  store: string;
  ref: string;
  link: string;
  path: string;
  text: string;
  versions: FileVersion[];
}
const STATE_COLUMNS =
  'owner_id, name, mime, size::int as size, sha256, store, ref, link, path, text, versions';

async function liveFile(c: Scoped, spaceId: string, fileId: string, lock = false) {
  const row = (
    await c.query<FileState & { updated_at: string }>(
      `select ${STATE_COLUMNS}, updated_at from files where id = $1 and space_id = $2 and forgotten_at is null${lock ? ' for update' : ''}`,
      [fileId, spaceId],
    )
  ).rows[0];
  if (!row) throw new AppError('file_not_found', 404);
  return row;
}

async function setState(c: Scoped, fileId: string, s: FileState) {
  await c.query(
    `update files set owner_id = $2, name = $3, mime = $4, size = $5, sha256 = $6, store = $7, ref = $8,
     link = $9, path = $10, text = $11, versions = $12, missing_since = null, updated_at = now() where id = $1`,
    [
      fileId,
      s.owner_id,
      s.name,
      s.mime,
      s.size,
      s.sha256,
      s.store,
      s.ref,
      s.link,
      s.path,
      s.text,
      JSON.stringify(s.versions),
    ],
  );
}

/** `file.version`: a new original replaces the current one, which joins the versions. */
export async function versionFileIn(
  c: Scoped,
  spaceId: string,
  fileId: string,
  uploadId: string,
): Promise<{ before: FileState; after: FileState }> {
  const current = await liveFile(c, spaceId, fileId, true);
  const up = await takeUpload(c, spaceId, uploadId);
  const twin = await twinOf(c, spaceId, up.sha256, fileId);
  if (twin) throw new AppError('file_duplicate', 409, { file: twin.id });
  const { updated_at, ...before } = current;
  const after: FileState = {
    owner_id: up.account_id,
    name: up.name,
    mime: up.mime,
    size: up.size,
    sha256: up.sha256,
    store: up.store,
    ref: up.ref,
    link: up.link,
    path: up.path,
    text: up.text,
    versions: [
      { name: before.name, size: before.size, sha256: before.sha256, at: updated_at },
      ...before.versions,
    ],
  };
  await setState(c, fileId, after);
  return { before, after };
}

/** Puts a file back as an undo found it; refuses when it changed since. */
export async function restoreFileStateIn(
  c: Scoped,
  spaceId: string,
  fileId: string,
  expected: FileState,
  back: FileState,
): Promise<void> {
  const now = await liveFile(c, spaceId, fileId, true);
  if (now.sha256 !== expected.sha256) throw new AppError('undo_conflict', 409, { file: fileId });
  await setState(c, fileId, back);
}

export async function fileUsesIn(c: Scoped, spaceId: string, fileId: string): Promise<FileUse[]> {
  return (await c.query<FileUse>(USES_SQL, [spaceId, fileId])).rows;
}

/** `file.forget`: Trame lets the file go (the original stays in the Drive). Refused while used. */
export async function forgetFileIn(c: Scoped, spaceId: string, fileId: string): Promise<void> {
  await liveFile(c, spaceId, fileId, true);
  const uses = await fileUsesIn(c, spaceId, fileId);
  if (uses.length) throw new AppError('file_in_use', 409, { count: uses.length });
  await c.query('update files set forgotten_at = now(), updated_at = now() where id = $1', [
    fileId,
  ]);
}

/** Undo of `file.forget`. */
export async function unforgetFileIn(c: Scoped, spaceId: string, fileId: string): Promise<void> {
  const row = (
    await c.query<{ sha256: string }>(
      'select sha256 from files where id = $1 and space_id = $2 and forgotten_at is not null for update',
      [fileId, spaceId],
    )
  ).rows[0];
  if (!row) throw new AppError('undo_conflict', 409, { file: fileId });
  if (await twinOf(c, spaceId, row.sha256, fileId))
    throw new AppError('undo_conflict', 409, { file: fileId });
  await c.query('update files set forgotten_at = null, updated_at = now() where id = $1', [fileId]);
}

/** Which of these ids are live files of the space (for entry values). */
export async function liveFilesIn(c: Scoped, spaceId: string, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await c.query<{ id: string }>(
    'select id from files where space_id = $1 and id = any($2) and forgotten_at is null',
    [spaceId, ids],
  );
  return new Set(rows.rows.map((r) => r.id));
}

// ---------------------------------------------------------------- reading

export async function listFiles(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<FileRow[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const files = await c.query<Omit<FileRow, 'uses'>>(
      `select ${FILE_COLUMNS} from files where space_id = $1 and forgotten_at is null order by created_at desc, id`,
      [spaceId],
    );
    const uses = await c.query<{ file: string; n: string }>(
      `select item ->> 'file' as file, count(distinct e.id) as n
       from entries e, jsonb_each(e.values) kv, jsonb_array_elements(
         case when jsonb_typeof(kv.value) = 'array' then kv.value else '[]'::jsonb end) item
       where e.space_id = $1 and e.deleted_at is null and item ? 'file' group by 1`,
      [spaceId],
    );
    const count = new Map(uses.rows.map((u) => [u.file, Number(u.n)]));
    return files.rows.map((f) => ({ ...f, uses: count.get(f.id) ?? 0 }));
  });
}

export async function readFile(
  db: Database,
  account: Account,
  spaceId: string,
  fileId: string,
): Promise<{ file: FileRow; text: string; usedBy: FileUse[] }> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const file = (
      await c.query<Omit<FileRow, 'uses'> & { text: string }>(
        `select ${FILE_COLUMNS}, text from files where id = $1 and space_id = $2 and forgotten_at is null`,
        [fileId, spaceId],
      )
    ).rows[0];
    if (!file) throw new AppError('file_not_found', 404);
    const usedBy = await fileUsesIn(c, spaceId, fileId);
    const { text, ...rest } = file;
    return { file: { ...rest, uses: new Set(usedBy.map((u) => u.entry)).size }, text, usedBy };
  });
}

/**
 * The original's bytes, fetched from its owner's Drive. Gone from the Drive (deleted, moved out
 * of reach): the file is marked missing and the entries keep their reference.
 */
export async function fileContent(
  db: Database,
  originals: Originals,
  account: Account,
  spaceId: string,
  fileId: string,
): Promise<{ bytes: Uint8Array; mime: string; name: string }> {
  await requireRole(db, account.id, spaceId, 'read');
  const file = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<{
          store: string;
          ref: string;
          ownerId: string | null;
          mime: string;
          name: string;
        }>(
          'select store, ref, owner_id as "ownerId", mime, name from files where id = $1 and space_id = $2 and forgotten_at is null',
          [fileId, spaceId],
        )
      ).rows[0],
  );
  if (!file) throw new AppError('file_not_found', 404);
  const bytes = await getOriginal(db, originals, file);
  await withSystem(db, (c) =>
    c.query(
      bytes
        ? 'update files set missing_since = null where id = $1 and missing_since is not null'
        : 'update files set missing_since = coalesce(missing_since, now()) where id = $1',
      [fileId],
    ),
  );
  if (!bytes) throw new AppError('file_missing', 404);
  return { bytes, mime: file.mime, name: file.name };
}

/** The names of held uploads of a space, to write them into the Change that files them. */
export async function uploadNamesIn(
  c: Scoped,
  spaceId: string,
  ids: string[],
): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const rows = (
    await c.query<{ id: string; name: string }>(
      'select id, name from uploads where space_id = $1 and id = any($2::uuid[])',
      [spaceId, ids],
    )
  ).rows;
  return new Map(rows.map((r) => [r.id, r.name]));
}

/** The names of files of a space, to write them into the Change that removes them. */
export async function fileNamesIn(
  c: Scoped,
  spaceId: string,
  ids: string[],
): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const rows = (
    await c.query<{ id: string; name: string }>(
      'select id, name from files where space_id = $1 and id = any($2::uuid[])',
      [spaceId, ids],
    )
  ).rows;
  return new Map(rows.map((r) => [r.id, r.name]));
}

/** A file found by search (spec 010): its name, where it is, and the read text around the word. */
export interface FileHit {
  id: string;
  name: string;
  mime: string;
  path: string;
  snippet: string;
  store: 'drive' | 'local';
  link: string;
  ownerId: string | null;
}

/**
 * Where a file opens, written as a link. Its owner goes straight to their Drive, which knows them; anyone
 * else goes through Trame, which checks what they may read.
 */
export function fileLink(
  base: string,
  account: string,
  spaceId: string,
  file: Pick<FileRow, 'id' | 'name' | 'store' | 'link' | 'ownerId'>,
): string {
  const own = file.store === 'drive' && file.link && file.ownerId === account;
  const name = file.name.replace(/[\\[\]]/g, '\\$&');
  return `[${name}](${own ? file.link : `${base}/s/${spaceId}?f=${file.id}`})`;
}

/**
 * Live files whose name or read text holds every word (already folded, see `trame_fold`). Names
 * found first; the snippet is the read text around the first word, when it is there.
 */
export async function searchFilesIn(
  c: Scoped,
  spaceId: string,
  words: string[],
  limit = 8,
): Promise<FileHit[]> {
  if (!words.length) return [];
  const rows = await c.query<FileHit>(
    `with hay as (
       select id, name, mime, path, store, link, owner_id, text, created_at, trame_fold(name) as n, trame_fold(text) as t
       from files where space_id = $1 and forgotten_at is null)
     select id, name, mime, path, store, link, owner_id as "ownerId",
       case when strpos(t, ($2::text[])[1]) > 0
         then substr(text, greatest(1, strpos(t, ($2::text[])[1]) - 60), 160) else '' end as snippet
     from hay
     where (select bool_and(strpos(n || ' ' || t, w) > 0) from unnest($2::text[]) w)
     order by (select bool_and(strpos(n, w) > 0) from unnest($2::text[]) w) desc, created_at desc, id
     limit $3`,
    [spaceId, words, limit],
  );
  return rows.rows.map((r) => ({ ...r, snippet: r.snippet.replace(/\s+/g, ' ').trim() }));
}
