import { type Database, type Vault, AppError, withSystem } from '@trame/platform';
import type { Account } from '@trame/accounts';
import type { Entry } from '@trame/entries';
import type { Type } from '@trame/structure';
import {
  type Followed,
  type Detail,
  type Way,
  type Values,
  fitDate,
  type Value,
  type Translation,
} from './domain.ts';

/** The most originals one list follows. */
export const MAX_ORIGINALS = 2000;

export interface SyncDeps {
  db: Database;
  tools: Followed[];
  vault: Vault | null;
  publicUrl: string;
  /** Says which field of a list takes what a place brings, when the rules cannot tell. */
  fit?: (
    account: Account,
    ask: { type: Type; details: Detail[]; taken: string[] },
  ) => Promise<Record<string, string>>;
  /** Says under which option each name goes, for the names this list has never seen. */
  guess?: (
    account: Account,
    ask: { label: string; options: string[]; names: string[] },
  ) => Promise<Record<string, string>>;
  now?: (() => number) | undefined;
  onError?: ((error: unknown) => void) | undefined;
}

export interface Follow {
  id: string;
  accountId: string;
  spaceId: string;
  typeId: string;
  tool: string;
  place: string;
  placeName: string;
  way: Way;
  sends: boolean;
  brings: boolean;
  fields: Record<string, string>;
  timeZone: string;
  since: string | null;
  cursor: string | null;
  channel: string | null;
  channelResource: string | null;
  channelExpires: Date | null;
  lastAt: Date | null;
  problem: string | null;
  problemAt: Date | null;
}
export const FOLLOW = `id, account_id as "accountId", space_id as "spaceId", type_id as "typeId", tool,
  place, place_name as "placeName", way, sends, brings, fields, time_zone as "timeZone",
  since::text as since, cursor,
  channel, channel_resource as "channelResource", channel_expires as "channelExpires",
  last_at as "lastAt", problem, problem_at as "problemAt"`;

export interface Original {
  entryId: string;
  item: string;
  link: string | null;
  born: 'here' | 'there';
  state: 'live' | 'gone' | 'left';
  here: Values;
  there: Values;
  seen: Values;
  clashes: string[];
  version: number;
  /** What joining changed here, field by field: kept from the day it was joined. */
  before?: Record<string, { was: unknown; made: unknown }>;
}
export const ORIGINAL = `entry_id as "entryId", item, link, born, state, here, there, seen, clashes, version`;

/** Being written there: its real name is not known yet. */
export const WAITING = 'waiting:';

export const toolOf = (deps: SyncDeps, id: string): Followed => {
  const tool = deps.tools.find((t) => t.id === id);
  if (!tool) throw new AppError('follow_tool_unknown', 404);
  return tool;
};

/** Dates as the list's fields can hold them: a day only, or without an end. */
export const fitted = (values: Values, type: Type, fields: Record<string, string>): Values =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => {
      const field = type.fields.find((f) => f.key === fields[key]);
      return [key, field?.kind === 'date' ? fitDate(value, field) : value];
    }),
  );

export const LINK = 'link';
const LINK_LABEL = { fr: 'Lien', en: 'Link' };
/** The details of a place, its address in the tool among them. */
export async function detailsOf(
  tool: Followed,
  access: string,
  place: string,
  locale: 'fr' | 'en',
): Promise<Detail[]> {
  const details = await tool.translation.details(access, place, locale);
  if (tool.own || tool.linkless || details.some((d) => d.key === LINK)) return details;
  const label = LINK_LABEL[locale];
  return [...details, { key: LINK, label, kind: 'text', settings: { format: 'url' }, reads: true }];
}

/** What an entry says, in the tool's own details. */
export const inDetails = (entry: Entry, pairs: [string, string][]): Values =>
  Object.fromEntries(
    pairs.map(([key, field]) => {
      const value = entry.values[field] ?? null;
      const amount = (value as { amount?: unknown } | null)?.amount;
      return [key, (amount === undefined ? value : Number(amount)) as Value];
    }),
  );

/** Everything a run works on. */
export interface Pass {
  deps: SyncDeps;
  row: Follow;
  account: Account;
  type: Type;
  way: Translation;
  access: string;
  details: Detail[];
  pairs: [string, string][];
  entries: Map<string, Entry>;
  /** In the trash under the name sync gave them. */
  trashed: Set<string>;
  known: Map<string, Original>;
  now: number;
}

export async function save(at: Pass, o: Original): Promise<void> {
  at.known.set(o.entryId, o);
  await withSystem(at.deps.db, (c) =>
    c.query(
      `insert into originals
         (follow_id, entry_id, item, link, born, state, here, there, seen, clashes, version, before)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       on conflict (follow_id, entry_id) do update set item = excluded.item, link = excluded.link,
         born = excluded.born, state = excluded.state, here = excluded.here, there = excluded.there,
         seen = excluded.seen, clashes = excluded.clashes, version = excluded.version`,
      [
        at.row.id,
        o.entryId,
        o.item,
        o.link,
        o.born,
        o.state,
        JSON.stringify(o.here),
        JSON.stringify(o.there),
        JSON.stringify(o.seen),
        o.clashes,
        o.version,
        o.before ? JSON.stringify(o.before) : null,
      ],
    ),
  );
}
export async function forget(at: Pass, o: Original): Promise<void> {
  at.known.delete(o.entryId);
  await withSystem(at.deps.db, (c) =>
    c.query('delete from originals where follow_id = $1 and entry_id = $2', [at.row.id, o.entryId]),
  );
}
