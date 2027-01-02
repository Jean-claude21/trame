import { type Database, withSystem, AppError, withAccount, recordJournal } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { isTextual, keptText, isPdf, MAX_FILE_BYTES, cleanName, folderPath } from './domain.ts';
import { type Readers, type Originals, putOriginal } from './drive.ts';
import { sha256 } from './application.ts';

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
