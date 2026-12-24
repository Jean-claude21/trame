import { createHash } from 'node:crypto';
import { AppError, withAccount, type Database } from '@trame/platform';
import { accountById, type Account } from '@trame/accounts';
import { needPlusIn } from '@trame/plans';
import { listPeople, requireRole } from '@trame/spaces';
import { openShelf, type Originals } from '@trame/files';
import { safeName, TEXTS, type Field, type Locale } from './domain.ts';
import { entrySheets, skillSheets, type Sheet } from './sheets.ts';

const README = 'readme';
/** Sheets written at the same time: the Drive refuses more than a few at once. */
const AT_ONCE = 4;

export interface CopyDeps {
  db: Database;
  originals: Originals;
  publicUrl: string;
}
export interface Copied {
  written: number;
  removed: number;
  /** What could not be written in the time given: the next run goes on from there. */
  left: number;
}

const hashOf = (sheet: Sheet) => createHash('sha256').update(sheet.text).digest('hex');

/** Every sheet of the space, as this person reads it. */
async function sheetsOf(deps: CopyDeps, account: Account, spaceId: string) {
  const { db, publicUrl } = deps;
  const locale: Locale = account.locale === 'en' ? 'en' : 'fr';
  const t = TEXTS[locale];
  const held = await withAccount(db, account.id, async (c) => {
    const q = <T extends object>(sql: string) => c.query<T>(sql, [spaceId]).then((r) => r.rows);
    return {
      space: (await q<{ name: string }>('select name from spaces where id = $1'))[0]!,
      apps: await q<{ id: string; name: string }>(
        'select id, name from apps where space_id = $1 order by position, created_at, id',
      ),
      types: await q<{ id: string; appId: string | null; name: string; fields: Field[] }>(
        'select id, app_id as "appId", name, fields from types where space_id = $1 order by created_at, id',
      ),
      skills: await q<{ id: string; name: string; description: string; body: string }>(
        'select id, name, description, body from skills where space_id = $1 order by lower(name)',
      ),
      entries: await q<{
        id: string;
        typeId: string;
        values: Record<string, unknown>;
        createdAt: Date;
        updatedAt: Date;
      }>(
        `select id, type_id as "typeId", values, created_at as "createdAt", updated_at as "updatedAt"
         from entries where space_id = $1 and deleted_at is null order by created_at, id`,
      ),
      files: await q<{ id: string; name: string; link: string }>(
        'select id, name, link from files where space_id = $1 and forgotten_at is null',
      ),
    };
  });
  const people = new Map((await listPeople(db, spaceId)).map((p) => [p.id, p.name]));
  // Originals are already in someone's Drive: a sheet leads there instead of keeping a second one.
  const files = new Map(held.files.map((f) => [f.id, { name: f.name, url: f.link }]));
  const root = ['Trame', t.copy, safeName(held.space.name, 'Trame')];
  const readme: Sheet = {
    id: README,
    path: [],
    name: 'README.md',
    text: t.copyReadme(held.space.name, `${publicUrl}/s/${spaceId}`),
  };
  return [
    readme,
    ...entrySheets(held, people, locale, (id) => files.get(id)),
    ...skillSheets(held.skills, locale),
  ].map((sheet) => ({ ...sheet, path: [...root, ...sheet.path] }));
}

/** Two copies of one space at once would write its new sheets twice. */
const running = new Set<string>();

/**
 * Brings the copy up to date: what is new or changed is written, what is gone goes to the Drive's bin,
 * the rest is not touched. Stops when the time given is over; what was written stays known.
 */
export async function copySpace(
  deps: CopyDeps,
  ask: { accountId: string; spaceId: string },
  within = 45_000,
): Promise<Copied> {
  const { db, originals } = deps;
  const { accountId, spaceId } = ask;
  const account = await accountById(db, accountId);
  if (!account) throw new AppError('forbidden', 403);
  await requireRole(db, accountId, spaceId, 'read');
  await withAccount(db, accountId, (c) => needPlusIn(c, accountId));
  const key = `${spaceId}:${accountId}`;
  if (running.has(key)) throw new AppError('copy_running', 409);
  running.add(key);
  try {
    const until = Date.now() + within;
    const shelf = await openShelf(db, originals, accountId);
    const sheets = await sheetsOf(deps, account, spaceId);
    const known = new Map(
      (
        await withAccount(db, accountId, (c) =>
          c.query<{ sheet: string; ref: string; place: string; hash: string }>(
            'select sheet, ref, place, hash from drive_copies where space_id = $1 and account_id = $2',
            [spaceId, accountId],
          ),
        )
      ).rows.map((row) => [row.sheet, row]),
    );
    const there = new Set(sheets.map((s) => s.id));
    const gone = [...known.values()].filter((row) => !there.has(row.sheet));
    const toWrite = sheets.filter((s) => {
      const had = known.get(s.id);
      return had?.hash !== hashOf(s) || had.place !== [...s.path, s.name].join('/');
    });
    const copied: Copied = { written: 0, removed: 0, left: 0 };
    // The bin first: a sheet that takes the name of another one gone must not go with it.
    for (const row of gone) {
      if (Date.now() > until) break;
      await shelf.remove(row.ref);
      await withAccount(db, accountId, (c) =>
        c.query('delete from drive_copies where space_id = $1 and account_id = $2 and sheet = $3', [
          spaceId,
          accountId,
          row.sheet,
        ]),
      );
      copied.removed += 1;
    }
    let next = 0;
    let failed: unknown;
    await Promise.all(
      Array.from({ length: AT_ONCE }, async () => {
        while (next < toWrite.length && !failed && Date.now() < until) {
          const sheet = toWrite[next++]!;
          try {
            const ref = await shelf.write(known.get(sheet.id)?.ref ?? null, sheet);
            await withAccount(db, accountId, (c) =>
              c.query(
                `insert into drive_copies (space_id, account_id, sheet, ref, place, hash)
                 values ($1, $2, $3, $4, $5, $6)
                 on conflict (space_id, account_id, sheet) do update
                   set ref = excluded.ref, place = excluded.place, hash = excluded.hash`,
                [
                  spaceId,
                  accountId,
                  sheet.id,
                  ref,
                  [...sheet.path, sheet.name].join('/'),
                  hashOf(sheet),
                ],
              ),
            );
            copied.written += 1;
          } catch (error) {
            failed = error;
          }
        }
      }),
    );
    if (failed) throw failed;
    copied.left = toWrite.length - copied.written + (gone.length - copied.removed);
    return copied;
  } finally {
    running.delete(key);
  }
}
