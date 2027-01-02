import { createHash } from 'node:crypto';
import { type Scoped, type Database, withAccount, AppError, withSystem } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import type { FileVersion } from './domain.ts';
import { type Originals, getOriginal } from './drive.ts';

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

export const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

export async function fileUsesIn(c: Scoped, spaceId: string, fileId: string): Promise<FileUse[]> {
  return (await c.query<FileUse>(USES_SQL, [spaceId, fileId])).rows;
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
