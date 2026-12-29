import { createHash } from 'node:crypto';
import type { Account } from '@trame/accounts';
import { AppError, withSystem, type Database } from '@trame/platform';
import { requireRole } from '@trame/spaces';
import { DAY_LIMIT, fullAddress, pageCard, PreviewsInput, type Preview } from './domain.ts';
import type { OpenPage } from './ports.ts';

const hashOf = (address: string) => createHash('sha256').update(address).digest('hex').slice(0, 40);

interface Row extends Omit<Preview, 'address' | 'picture'> {
  hash: string;
  picture: string | null;
}

/** The previews already read of these addresses. The caller has checked who asks. */
export async function knownPreviews(
  db: Database,
  spaceId: string,
  addresses: string[],
): Promise<Preview[]> {
  const asked = addresses.flatMap((address) => {
    const full = fullAddress(address);
    return full ? [{ address, hash: hashOf(full) }] : [];
  });
  if (!asked.length) return [];
  const rows = await withSystem(db, (c) =>
    c.query<Row>(
      `select address_hash as hash, title, description, site, picture from link_previews
       where space_id = $1 and address_hash = any($2)`,
      [spaceId, asked.map((a) => a.hash)],
    ),
  );
  return asked.flatMap(({ address, hash }) => {
    const row = rows.rows.find((r) => r.hash === hash);
    if (!row) return [];
    const { title, description, site } = row;
    return [{ address, title, description, site, picture: row.picture ? hash : null }];
  });
}

/** The previews of a member's addresses: those kept, and the others read now, once. */
export async function readPreviews(
  db: Database,
  open: OpenPage,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<Preview[]> {
  await requireRole(db, account.id, spaceId, 'read');
  const parsed = PreviewsInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_previews', 400);
  const { addresses, again } = parsed.data;
  const kept = again ? [] : await knownPreviews(db, spaceId, addresses);
  const missing = [
    ...new Set(
      addresses
        .filter((a) => !kept.some((k) => k.address === a))
        .flatMap((a) => fullAddress(a) ?? []),
    ),
  ];
  if (!missing.length) return kept;
  const today = await withSystem(db, async (c) => {
    const row = await c.query<{ n: string }>(
      `select count(*) as n from link_previews
       where space_id = $1 and fetched_at > now() - interval '1 day'`,
      [spaceId],
    );
    return Number(row.rows[0]!.n);
  });
  if (today >= DAY_LIMIT) return knownPreviews(db, spaceId, addresses);
  // Outside any transaction: a slow site holds no connection.
  const read = await Promise.all(
    missing.map(async (address) => {
      const page = await open(address).catch(() => null);
      return {
        address,
        // A page that gives nothing keeps its site: it is not asked again at each visit.
        card: pageCard(page?.html ?? '', page?.address ?? address),
        got: Boolean(page),
      };
    }),
  );
  await withSystem(db, async (c) => {
    for (const { address, card, got } of read)
      await c.query(
        `insert into link_previews (space_id, address_hash, address, title, description, site, picture)
         values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (space_id, address_hash) do update set fetched_at = now()
           ${got ? ', title = excluded.title, description = excluded.description, site = excluded.site, picture = excluded.picture' : ''}`,
        [spaceId, hashOf(address), address, card.title, card.description, card.site, card.picture],
      );
  });
  return knownPreviews(db, spaceId, addresses);
}

/** Where the picture of a preview is. The caller has checked who asks. */
export async function previewPicture(db: Database, spaceId: string, hash: string): Promise<string> {
  const row = await withSystem(db, (c) =>
    c.query<{ picture: string | null }>(
      'select picture from link_previews where space_id = $1 and address_hash = $2',
      [spaceId, hash],
    ),
  );
  const picture = row.rows[0]?.picture;
  if (!picture) throw new AppError('preview_not_found', 404);
  return picture;
}
