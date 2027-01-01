import { randomBytes } from 'node:crypto';
import { AppError, withAccount, withSystem, type Database } from '@trame/platform';
import type { Account } from './domain.ts';

/** What the console sends is a square of 256 px: far under this. */
export const PHOTO_MAX = 150 * 1024;

export interface Photo {
  mime: string;
  bytes: Buffer;
}

/** A picture is known by its first bytes, whatever it is called. */
export function pictureMime(bytes: Buffer): string | null {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return 'image/png';
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP')
    return 'image/webp';
  return null;
}

/** Keeps the person's photo, given in base64, in place of the one before; null removes it. */
export async function setPhoto(db: Database, account: Account, photo: unknown): Promise<void> {
  if (photo === null) {
    await withAccount(db, account.id, (c) =>
      c.query('delete from account_photos where account_id = $1', [account.id]),
    );
    return;
  }
  if (typeof photo !== 'string') throw new AppError('invalid_photo', 400);
  if (photo.length > (PHOTO_MAX * 4) / 3 + 4) throw new AppError('photo_too_big', 413);
  const bytes = Buffer.from(photo, 'base64');
  const mime = pictureMime(bytes);
  if (!mime) throw new AppError('invalid_photo', 400);
  await withAccount(db, account.id, (c) =>
    c.query(
      `insert into account_photos (account_id, mime, bytes, version) values ($1, $2, $3, $4)
       on conflict (account_id) do update
         set mime = excluded.mime, bytes = excluded.bytes, version = excluded.version, given_at = now()`,
      [account.id, mime, bytes, randomBytes(6).toString('hex')],
    ),
  );
}

/** A person's photo; the caller has checked who may see it. */
export async function photoOf(db: Database, accountId: string): Promise<Photo | null> {
  const found = await withSystem(db, (c) =>
    c.query<Photo>('select mime, bytes from account_photos where account_id = $1', [accountId]),
  );
  return found.rows[0] ?? null;
}

/** The faces of a shared space beside its name: each person's own choice. */
export async function setFaces(db: Database, account: Account, on: boolean): Promise<void> {
  await withAccount(db, account.id, (c) =>
    c.query('update accounts set faces = $2 where id = $1', [account.id, on]),
  );
}

/** The answer a photo is served with: kept by the browser alone, and read as nothing but a picture. */
export function photoResponse(photo: Photo | null): Response {
  if (!photo) throw new AppError('not_found', 404);
  return new Response(new Uint8Array(photo.bytes), {
    headers: {
      'content-type': photo.mime,
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
    },
  });
}
