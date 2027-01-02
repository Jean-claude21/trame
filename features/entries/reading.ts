import { type Scoped, type Database, withAccount, AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import type { Field as StructureField } from '@trame/structure';
import { type FileHit, searchFilesIn } from '@trame/files';
import { type Values, searchWords } from './domain.ts';
import {
  nameOf,
  type Entry,
  type EntryRow,
  ENTRY_COLUMNS,
  toEntry,
  idsOf,
  type Change,
  type ChangeRow,
  CHANGE_COLUMNS,
  toChange,
} from './kept.ts';
import { withComputed, MAX_WATCHED } from './impact.ts';

/** The entries whose links point to this one (spec 029), by collection and link field. */
export interface LinkedHere {
  typeId: string;
  field: string;
  /** The newest ones, with their values: a sheet ticks them and shows their dates (spec 041). */
  entries: { id: string; title: string; values: Values }[];
  /** How many there are in all. */
  total: number;
}

/** The most linked entries a sheet reads per collection. */
const MAX_LINKED = 200;

async function linkedHereIn(
  c: Scoped,
  spaceId: string,
  entry: { id: string; typeId: string },
): Promise<LinkedHere[]> {
  const types = (
    await c.query<{ id: string; fields: StructureField[] }>(
      'select id, fields from types where space_id = $1',
      [spaceId],
    )
  ).rows;
  const out: LinkedHere[] = [];
  for (const type of types)
    for (const field of type.fields) {
      // A link field that points here, or a long text that names this entry (spec 036).
      const named = field.kind === 'text' && field.long;
      if (!named && (field.kind !== 'link' || field.target !== entry.typeId)) continue;
      const rows = (
        await c.query<{ id: string; values: Values; total: number }>(
          `select id, values, count(*) over ()::int as total from entries
           where space_id = $1 and type_id = $2 and deleted_at is null
           and ${
             named
               ? "strpos(lower(values ->> $3), '(trame:' || $4 || ')') > 0"
               : '(values -> $3 = to_jsonb($4::text) or values -> $3 @> jsonb_build_array($4::text))'
           }
           order by created_at desc, id limit ${MAX_LINKED}`,
          [spaceId, type.id, field.key, entry.id],
        )
      ).rows;
      if (rows.length)
        out.push({
          typeId: type.id,
          field: field.key,
          entries: rows.map((r) => ({ id: r.id, title: nameOf(r), values: r.values })),
          total: rows[0]!.total,
        });
    }
  return out;
}

/** The most entries one read gives; a screen that gets as many says there may be more. */
export const MAX_ENTRIES = 5000;

/** The entries of a collection that are in the trash: their names cannot be given again. */
export async function trashedIn(
  db: Database,
  account: Account,
  spaceId: string,
  type: string,
): Promise<Set<string>> {
  await requireRole(db, account.id, spaceId, 'read');
  const rows = await withAccount(db, account.id, (c) =>
    c.query<{ id: string }>(
      'select id from entries where space_id = $1 and type_id = $2 and deleted_at is not null',
      [spaceId, type],
    ),
  );
  return new Set(rows.rows.map((r) => r.id));
}

/** Live entries of a collection, or all, newest first. */
export async function listEntries(
  db: Database,
  account: Account,
  spaceId: string,
  options: { type?: string; limit?: number } = {},
): Promise<Entry[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const rows = await c.query<EntryRow>(
      `select ${ENTRY_COLUMNS} from entries where space_id = $1 and deleted_at is null
       and ($2::uuid is null or type_id = $2)
       order by created_at desc, id limit $3`,
      [spaceId, options.type ?? null, Math.min(options.limit ?? 100, MAX_ENTRIES)],
    );
    return withComputed(c, spaceId, rows.rows.map(toEntry));
  });
}

/** The entries these ones link to, whole and computed: their names, and what a filter may read. */
export async function linkedEntries(
  db: Database,
  account: Account,
  spaceId: string,
  entries: Pick<Entry, 'typeId' | 'values'>[],
): Promise<Entry[]> {
  if (!entries.length) return [];
  return withAccount(db, account.id, async (c) => {
    const types = await c.query<{ id: string; fields: StructureField[] }>(
      'select id, fields from types where space_id = $1',
      [spaceId],
    );
    const links = new Map(
      types.rows.map((t) => [t.id, t.fields.filter((f) => f.kind === 'link').map((f) => f.key)]),
    );
    const ids = new Set(
      entries.flatMap((e) => (links.get(e.typeId) ?? []).flatMap((key) => idsOf(e.values[key]))),
    );
    if (!ids.size) return [];
    const rows = await c.query<EntryRow>(
      `select ${ENTRY_COLUMNS} from entries
       where id = any($1::uuid[]) and space_id = $2 and deleted_at is null`,
      [[...ids], spaceId],
    );
    return withComputed(c, spaceId, rows.rows.map(toEntry));
  });
}

/** These entries as they are now, computed values included; those gone are left out. */
export async function entriesNow(
  db: Database,
  account: Account,
  spaceId: string,
  ids: string[],
): Promise<Entry[]> {
  await requireRole(db, account.id, spaceId, 'read');
  if (!ids.length) return [];
  return withAccount(db, account.id, async (c) => {
    const rows = await c.query<EntryRow>(
      `select ${ENTRY_COLUMNS} from entries
       where id = any($1::uuid[]) and space_id = $2 and deleted_at is null`,
      [ids, spaceId],
    );
    return withComputed(c, spaceId, rows.rows.map(toEntry));
  });
}

/**
 * An id written by an AI, sometimes copied with a wrong character: the one entry of the
 * space that shares its beginning or its end; null when none or several do.
 */
export async function nearEntry(
  db: Database,
  account: Account,
  spaceId: string,
  id: string,
): Promise<string | null> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const near = await c.query<{ id: string }>(
      `select id from entries where space_id = $1 and deleted_at is null
         and (id::text = $2 or left(id::text, 8) = left($2, 8) or right(id::text, 12) = right($2, 12))
       order by id::text = $2 desc limit 2`,
      [spaceId, id.toLowerCase()],
    );
    const [first] = near.rows;
    return first && (near.rows.length === 1 || first.id === id.toLowerCase()) ? first.id : null;
  });
}

/** The entries of a collection that bear exactly these names, whatever the case. */
export async function entriesNamed(
  db: Database,
  account: Account,
  spaceId: string,
  typeId: string,
  names: string[],
): Promise<{ id: string; name: string }[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const found = await c.query<{ id: string; name: string }>(
      `select id, lower(btrim(values->>'title')) as name from entries
       where space_id = $1 and type_id = $2 and deleted_at is null
         and lower(btrim(values->>'title')) = any($3::text[]) limit 200`,
      [spaceId, typeId, names.map((n) => n.trim().toLowerCase())],
    );
    return found.rows;
  });
}

/** What makes a total false or silent, read from the entries (spec 070): the map tells it. */
export interface Gaps {
  /** Entries of `type` that fill none of `links`, though totals count on them. */
  loose: { type: string; links: string[]; count: number }[];
  /** Totals without a result: amounts of several currencies and no rate. */
  mixed: { type: string; field: string }[];
}

export async function gapsOf(db: Database, account: Account, spaceId: string): Promise<Gaps> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const types = (
      await c.query<{ id: string; fields: StructureField[] }>(
        'select id, fields from types where space_id = $1 order by created_at',
        [spaceId],
      )
    ).rows;
    const loose: Gaps['loose'] = [];
    const mixed: Gaps['mixed'] = [];
    for (const target of types) {
      const sums = target.fields.filter((f) => f.kind === 'rollup' && f.op === 'sum');
      const feeds = new Map<string, Set<string>>();
      for (const f of target.fields)
        if (f.kind === 'rollup' && f.from.type && !f.from.via)
          feeds.set(f.from.type, (feeds.get(f.from.type) ?? new Set()).add(f.from.link));
      for (const [type, links] of feeds) {
        const count = (
          await c.query<{ n: number }>(
            `select count(*)::int as n from entries where space_id = $1 and type_id = $2
               and deleted_at is null and not exists (select 1 from unnest($3::text[]) k
                 where coalesce(values -> k, 'null') not in ('null', '""', '[]'))`,
            [spaceId, type, [...links]],
          )
        ).rows[0]!.n;
        if (count) loose.push({ type, links: [...links], count });
      }
      if (!sums.length) continue;
      const rows = await c.query<EntryRow>(
        `select ${ENTRY_COLUMNS} from entries where space_id = $1 and type_id = $2
           and deleted_at is null order by created_at desc limit ${MAX_WATCHED}`,
        [spaceId, target.id],
      );
      const read = await withComputed(c, spaceId, rows.rows.map(toEntry));
      for (const f of sums)
        if (read.some((e) => e.values[f.key] === undefined))
          mixed.push({ type: target.id, field: f.key });
    }
    return { loose, mixed };
  });
}

/** Live entries per collection, exactly (spec 031): the map shows them, the connector tells them. */
export async function countEntries(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<Record<string, number>> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const rows = await c.query<{ type: string; n: number }>(
      `select type_id as type, count(*)::int as n from entries
       where space_id = $1 and deleted_at is null group by 1`,
      [spaceId],
    );
    return Object.fromEntries(rows.rows.map((r) => [r.type, r.n]));
  });
}

/** One entry and its history: every Change that touched it, newest first. */
export async function readEntry(
  db: Database,
  account: Account,
  spaceId: string,
  entryId: string,
): Promise<{
  entry: Entry;
  deleted: boolean;
  history: Change[];
  linkedHere: LinkedHere[];
  /** What its own links point to, by name (spec 121). */
  linked: { id: string; title: string }[];
}> {
  await requireRole(db, account.id, spaceId, 'read');
  const read = await withAccount(db, account.id, async (c) => {
    const row = (
      await c.query<EntryRow>(
        `select ${ENTRY_COLUMNS} from entries where id = $1 and space_id = $2`,
        [entryId, spaceId],
      )
    ).rows[0];
    if (!row) throw new AppError('entry_not_found', 404);
    const history = await c.query<ChangeRow>(
      `select ${CHANGE_COLUMNS} from changes where space_id = $1 and effects @> $2::jsonb order by created_at desc, id`,
      [spaceId, JSON.stringify([{ id: entryId }])],
    );
    const [entry] = await withComputed(c, spaceId, [toEntry(row)]);
    return {
      entry: entry!,
      deleted: row.deleted_at != null,
      history: history.rows.map(toChange),
      linkedHere: await linkedHereIn(c, spaceId, entry!),
    };
  });
  const linked = await linkedEntries(db, account, spaceId, [read.entry]);
  return { ...read, linked: linked.map((e) => ({ id: e.id, title: nameOf(e) })) };
}

/** What search found in a space (spec 010). */
export interface SearchResult {
  entries: Entry[];
  files: FileHit[];
}

/**
 * Search by words in a space: every word must be found, accents and case ignored. Entries (their
 * text values and their collection's name) and files (name and read text). Entries
 * whose title holds the words come first, then the most recently changed.
 */
export async function search(
  db: Database,
  account: Account,
  spaceId: string,
  query: string,
): Promise<SearchResult> {
  await requireRole(db, account.id, spaceId, 'read');
  const words = searchWords(query);
  if (!words.length) return { entries: [], files: [] };
  return withAccount(db, account.id, async (c) => {
    const rows = await c.query<EntryRow>(
      `with hay as (
         select e.*, trame_fold(coalesce(e.values ->> 'title', '')) as title_f,
           trame_fold(jsonb_path_query_array(e.values, 'strict $.** ? (@.type() == "string")')::text
             || ' ' || coalesce(t.name, '')) as hay_f
         from entries e join types t on t.id = e.type_id
         where e.space_id = $1 and e.deleted_at is null)
       select ${ENTRY_COLUMNS} from hay
       where (select bool_and(strpos(hay_f, w) > 0) from unnest($2::text[]) w)
       order by (select bool_and(strpos(title_f, w) > 0) from unnest($2::text[]) w) desc,
         updated_at desc
       limit 20`,
      [spaceId, words],
    );
    return {
      entries: await withComputed(c, spaceId, rows.rows.map(toEntry)),
      files: await searchFilesIn(c, spaceId, words),
    };
  });
}
