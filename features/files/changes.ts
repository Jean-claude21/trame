import { type Scoped, AppError } from '@trame/platform';
import type { FileVersion } from './domain.ts';
import { fileUsesIn } from './application.ts';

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
