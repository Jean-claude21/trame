import { AppError, withSystem, type Database, type Vault } from '@trame/platform';
import { accountById, type Account } from '@trame/accounts';
import { listEntries, submitChange, type Entry } from '@trame/entries';
import { requireRole } from '@trame/spaces';
import { readStructure, type Type } from '@trame/structure';
import { doubtsOf, joinable, type Doubt } from './proofs.ts';
import {
  fitDate,
  merge,
  same,
  type Asker,
  type Detail,
  type Followed,
  type Item,
  type Translation,
  type Value,
  type Values,
  type Way,
} from './domain.ts';
import { entryIdFor } from './ids.ts';
import { openDoor } from './doors.ts';

/** The most originals one list follows. */
const MAX_ORIGINALS = 2000;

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
const WAITING = 'waiting:';

export const toolOf = (deps: SyncDeps, id: string): Followed => {
  const tool = deps.tools.find((t) => t.id === id);
  if (!tool) throw new AppError('follow_tool_unknown', 404);
  return tool;
};

const running = new Map<string, Promise<void>>();
const again = new Set<string>();
/** One run at a time per follow; asked again meanwhile, it runs once more. */
export function runFollow(deps: SyncDeps, id: string, asker?: Asker): Promise<void> {
  const now = running.get(id);
  if (now) {
    again.add(id);
    return now;
  }
  const run = (async () => {
    do {
      again.delete(id);
      await once(deps, id, asker);
    } while (again.has(id));
  })().finally(() => running.delete(id));
  running.set(id, run);
  return run;
}

async function once(deps: SyncDeps, id: string, asker?: Asker): Promise<void> {
  const row = await withSystem(
    deps.db,
    async (c) =>
      (
        await c.query<Follow>(
          `select ${FOLLOW} from follows where id = $1 and stopped_at is null`,
          [id],
        )
      ).rows[0],
  );
  if (!row || (row.way === 'copy' && row.lastAt)) return;
  let problem: string | null;
  try {
    problem = await pass(deps, row, asker);
  } catch (error) {
    problem = problemOf(error);
    // It allows no more for now: nothing is wrong, the next hour tries again.
    if (problem === 'follow_busy') return;
    deps.onError?.(error);
  }
  await withSystem(deps.db, (c) =>
    c.query(
      `update follows set problem = $2,
         problem_at = case when $2::text is null then null else coalesce(problem_at, now()) end,
         last_at = case when $2::text is null then now() else last_at end where id = $1`,
      [id, problem],
    ),
  );
}

/** Why a run did not go through, in a word the screens know. */
export function problemOf(error: unknown): string {
  if (error instanceof AppError) return error.code;
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 401) return 'follow_closed';
  if (status === 403) return 'follow_not_allowed';
  if (status === 404 || status === 410) return 'follow_place_gone';
  if (status === 429) return 'follow_busy';
  return 'follow_unreachable';
}

/** Dates as the list's fields can hold them: a day only, or without an end. */
const fitted = (values: Values, type: Type, fields: Record<string, string>): Values =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => {
      const field = type.fields.find((f) => f.key === fields[key]);
      return [key, field?.kind === 'date' ? fitDate(value, field) : value];
    }),
  );

const LINK = 'link';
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
const inDetails = (entry: Entry, pairs: [string, string][]): Values =>
  Object.fromEntries(
    pairs.map(([key, field]) => {
      const value = entry.values[field] ?? null;
      const amount = (value as { amount?: unknown } | null)?.amount;
      return [key, (amount === undefined ? value : Number(amount)) as Value];
    }),
  );

/** Everything a run works on. */
interface Pass {
  deps: SyncDeps;
  row: Follow;
  account: Account;
  type: Type;
  way: Translation;
  access: string;
  details: Detail[];
  pairs: [string, string][];
  entries: Map<string, Entry>;
  known: Map<string, Original>;
  now: number;
}

/** Reads what changed on both sides, then writes each change on the other. */
async function pass(deps: SyncDeps, row: Follow, asker?: Asker): Promise<string | null> {
  const { db } = deps;
  const tool = toolOf(deps, row.tool);
  const account = await accountById(db, row.accountId);
  if (!account) return 'forbidden';
  await requireRole(db, account.id, row.spaceId, 'apply');
  const structure = await readStructure(db, account, row.spaceId);
  const type = structure.types.find((t) => t.id === row.typeId);
  if (!type) return 'sync_field_gone';
  const access = await tool.access(account.id);
  const way = tool.translation;
  const now = (deps.now ?? Date.now)();
  const details = (await detailsOf(tool, access, row.place, account.locale)).filter(
    (d) => row.fields[d.key],
  );
  // A field removed here, or a detail removed there, is simply not followed any more.
  const pairs = details.flatMap((d): [string, string][] => {
    const field = type.fields.find((f) => f.key === row.fields[d.key]);
    return field ? [[d.key, field.key]] : [];
  });
  if (!pairs.some(([key]) => key === 'title')) return 'sync_field_gone';
  if (way.clears?.some((key) => !pairs.some(([k]) => k === key))) return 'sync_field_gone';
  const list = async () =>
    new Map(
      (await listEntries(db, account, row.spaceId, { type: type.id, limit: 5000 })).map((e) => [
        e.id,
        e,
      ]),
    );
  const known = new Map(
    (
      await withSystem(db, (c) =>
        c.query<Original>(`select ${ORIGINAL} from originals where follow_id = $1`, [row.id]),
      )
    ).rows.map((o) => [o.entryId, o]),
  );
  const at: Pass = {
    deps,
    row,
    account,
    type,
    way,
    access,
    details,
    pairs,
    entries: await list(),
    known,
    now,
  };
  const read = await way.changes(access, {
    place: row.place,
    cursor: row.cursor,
    details,
    timeZone: row.timeZone,
    now,
    known: new Map(
      [...known.values()]
        .filter((o) => o.state === 'live' && !o.item.startsWith(WAITING))
        .map((o) => [o.item, o.seen]),
    ),
    since: row.since,
    asker,
  });
  const items = read.items.map((i) => ({
    ...i,
    values: {
      ...fitted(i.values, type, row.fields),
      ...(row.fields[LINK] && i.link ? { [LINK]: i.link } : {}),
    },
  }));
  await widen(at, items);
  const refused = await bring(at, items, read.whole);
  at.entries = await list();
  const unsent = row.sends && way.write ? await send(at, way.write) : 0;
  // Only now: cut before the end, or with something refused, the next run reads the same again.
  if (!refused)
    await withSystem(db, (c) =>
      c.query('update follows set cursor = $2 where id = $1', [row.id, read.cursor]),
    );
  if (row.way === 'follow') await openDoor(deps, row, way, access, now);
  return refused || unsent ? 'sync_some_refused' : null;
}

/** A choice added there since is added to the list's own, before the entries that use it. */
async function widen(at: Pass, items: Item[]): Promise<void> {
  const more = new Map<string, Set<string>>();
  for (const [key, name] of at.pairs) {
    const field = at.type.fields.find((f) => f.key === name);
    if (field?.kind !== 'choice') continue;
    for (const value of items.flatMap((i) => (i.gone ? [] : (i.values[key] ?? []))))
      if (typeof value === 'string' && value && !field.options.includes(value))
        more.set(name, (more.get(name) ?? new Set()).add(value));
  }
  if (!more.size) return;
  const fields = at.type.fields.map((f) =>
    f.kind === 'choice' && more.has(f.key)
      ? { ...f, options: [...f.options, ...more.get(f.key)!].slice(0, 60) }
      : f,
  );
  await submitChange(at.deps.db, at.account, at.row.spaceId, {
    via: 'sync',
    said: at.row.placeName,
    ops: [{ op: 'type.update', type: at.type.id, values: { fields } }],
  });
  at.type = { ...at.type, fields };
}

async function save(at: Pass, o: Original): Promise<void> {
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
async function forget(at: Pass, o: Original): Promise<void> {
  at.known.delete(o.entryId);
  await withSystem(at.deps.db, (c) =>
    c.query('delete from originals where follow_id = $1 and entry_id = $2', [at.row.id, o.entryId]),
  );
}

interface Step {
  ops: Record<string, unknown>[];
  entry: string;
  done: (now: Entry | undefined) => Promise<void>;
}

/** From the tool to Trame: Changes like any other, undoable. Says how many were refused. */
async function bring(at: Pass, items: Item[], whole: boolean): Promise<number> {
  const { row, entries, known, pairs } = at;
  const byItem = new Map([...known.values()].map((o) => [o.item, o]));
  const steps: Step[] = [];
  const before = new Map([...known.values()].map((o) => [o.entryId, JSON.stringify(o)]));
  const agree = (o: Original, entry: Entry, keys: string[]): Original => {
    const now = inDetails(entry, pairs);
    const here = { ...o.here };
    const there = { ...o.there };
    for (const key of keys) {
      here[key] = now[key] ?? null;
      there[key] = o.seen[key] ?? null;
    }
    return { ...o, here, there, version: entry.version };
  };
  const all = pairs.map(([key]) => key);
  const fresh = (item: Item, entryId: string, born: Original['born']): Original => ({
    entryId,
    item: item.id,
    link: item.link,
    born,
    state: 'live',
    here: {},
    there: {},
    seen: item.values,
    clashes: [],
    version: 0,
  });

  const how = at.way.meets;
  const doubts = how ? await doubtsOf(at.deps.db, row.id) : new Map<string, Doubt>();
  const join = how ? await joinable(at.deps.db, { row, how, entries, pairs, inDetails }) : null;
  /** One entry for two proofs: the tool decides what it knows best and fills what is empty. */
  const joined = (item: Item, entry: Entry, before?: Original): Step => {
    const now = inDetails(entry, pairs);
    const o = fresh(item, entry.id, 'here');
    const filled = Object.fromEntries(
      pairs.flatMap(([key]) => {
        const there = item.values[key] ?? null;
        const takes = how!.decides.includes(key) || same(now[key], null);
        return takes && !same(there, null) && !same(there, now[key]) ? [[key, there]] : [];
      }),
    );
    const changed = valuesOf(filled, at);
    return {
      ops: [
        ...(before ? [{ op: 'entry.delete', entry: before.entryId }] : []),
        ...(Object.keys(filled).length
          ? [{ op: 'entry.update', entry: entry.id, values: changed }]
          : []),
      ],
      entry: entry.id,
      done: async (written) => {
        if (!written) return;
        if (before) await forget(at, before);
        const was = Object.keys(changed).map((field) => [
          field,
          { was: entry.values[field] ?? null, made: written.values[field] ?? null },
        ]);
        await save(at, {
          ...agree(o, written, all),
          before: Object.fromEntries(was) as NonNullable<Original['before']>,
        });
      },
    };
  };
  // What waited for a word, or got one, is looked at again even when the tool says nothing of it now.
  const said = new Set(items.map((i) => i.id));
  for (const d of doubts.values())
    if (!said.has(d.item) && !byItem.has(d.item))
      items.push({ id: d.item, values: d.seen, link: d.link, gone: false });

  let room = MAX_ORIGINALS - known.size;
  for (const item of items) {
    const o = byItem.get(item.id);
    if (o) {
      const next: Original = {
        ...o,
        link: item.link ?? o.link,
        seen: { ...o.seen, ...item.values },
        state: o.state === 'left' ? 'left' : item.gone ? 'gone' : 'live',
      };
      known.set(o.entryId, next);
      byItem.set(item.id, next);
      continue;
    }
    if (item.gone) continue;
    // Written by Trame and cut before its name was noted: it is the same one.
    const mine =
      (item.entry && !known.has(item.entry) ? entries.get(item.entry) : undefined) ??
      [...known.values()]
        .filter((k) => k.item.startsWith(WAITING) && same(k.here.title, item.values.title))
        .map((k) => entries.get(k.entryId))[0];
    if (mine) {
      const o = agree(fresh(item, mine.id, 'here'), mine, all);
      byItem.set(item.id, o);
      await save(at, o);
      continue;
    }
    if (!row.brings || item.passing || item.entry || room <= 0) continue;
    const doubt = doubts.get(item.id);
    const found = join?.find(item, doubt?.answer);
    if (found && 'sure' in found) {
      const entry = entries.get(found.sure.entry)!;
      join!.take(entry.id);
      steps.push(joined(item, entry));
      continue;
    }
    if (found) {
      await join!.ask(item, found.ask, doubt);
      continue;
    }
    room--;
    // Said to be another one, it may have been here under the first name and gone to the trash.
    const id = entryIdFor(row.id, doubt?.answer === 'new' ? `${item.id} apart` : item.id);
    const o2 = fresh(item, id, 'there');
    const there = entries.get(id);
    if (there) {
      await save(at, agree(o2, there, all));
      continue;
    }
    steps.push({
      ops: [
        {
          op: 'entry.create',
          id,
          type: at.type.id,
          values: valuesOf(item.values, at),
        },
      ],
      entry: id,
      done: (entry) => (entry ? save(at, agree(o2, entry, all)) : Promise.resolve()),
    });
  }
  if (whole) {
    const there = new Set(items.map((i) => i.id));
    for (const o of known.values())
      if (o.state === 'live' && !o.item.startsWith(WAITING) && !there.has(o.item))
        known.set(o.entryId, { ...o, state: 'gone' });
  }

  const gone = new Set<string>();
  // Noted by hand after the tool said it: the person's own entry stays, the untouched copy leaves.
  if (join)
    for (const o of [...known.values()]) {
      const copy = entries.get(o.entryId);
      const doubt = doubts.get(o.item);
      if (o.born !== 'there' || o.state !== 'live' || !copy || copy.version !== o.version) continue;
      if (doubt?.answer === 'new') continue;
      const item: Item = { id: o.item, values: o.seen, link: o.link, gone: false };
      const found = join.find(item, doubt?.answer);
      if (found && 'sure' in found) {
        join.take(found.sure.entry);
        gone.add(o.entryId);
        steps.push(joined(item, entries.get(found.sure.entry)!, o));
      } else if (found) await join.ask(item, found.ask, doubt);
      else if (doubt && !doubt.answer) await join.drop(o.item);
    }
  for (const o of [...known.values()]) {
    if (o.item.startsWith(WAITING) || gone.has(o.entryId)) continue;
    const entry = entries.get(o.entryId);
    if (!entry) continue;
    if (o.state === 'left') o.state = 'live';
    if (o.state === 'gone') {
      const step = goneStep(at, o, entry);
      if (step) steps.push(step);
      else await save(at, o);
      continue;
    }
    const now = inDetails(entry, pairs);
    const { toHere, clashes, settled } = merge(o, now, o.seen, all);
    const next = { ...o, clashes };
    if (!toHere.length) {
      const end = settled.length ? { ...agree(next, entry, settled), version: o.version } : next;
      if (JSON.stringify(end) !== before.get(o.entryId)) await save(at, end);
      continue;
    }
    // Worked on before this write, it stays worked on after.
    const untouched = entry.version === o.version;
    steps.push({
      ops: [
        {
          op: 'entry.update',
          entry: entry.id,
          values: valuesOf(Object.fromEntries(toHere.map((k) => [k, o.seen[k] ?? null])), at),
        },
      ],
      entry: entry.id,
      done: async (written) => {
        if (!written) return;
        const agreed = agree(next, written, [...toHere, ...settled]);
        await save(at, { ...agreed, version: untouched ? written.version : o.version });
      },
    });
  }
  return submit(at, steps);
}

/** Gone there. Untouched, the copy goes to the trash; worked on or born here, it stays. */
function goneStep(at: Pass, o: Original, entry: Entry): Step | null {
  const clears = at.way.clears?.map((k) => at.type.fields.find((f) => f.key === at.row.fields[k])!);
  if (o.born === 'there' && entry.version === o.version)
    return {
      ops: [{ op: 'entry.delete', entry: entry.id }],
      entry: entry.id,
      done: () => (clears ? forget(at, o) : save(at, o)),
    };
  if (!clears) return null;
  // Given another date since, it is written there again.
  if (!same(inDetails(entry, at.pairs)[at.way.clears![0]!], o.here[at.way.clears![0]!]))
    return null;
  if (clears.some((f) => f.required)) return null;
  return {
    ops: [
      {
        op: 'entry.update',
        entry: entry.id,
        values: Object.fromEntries(clears.map((f) => [f.key, null])),
      },
    ],
    entry: entry.id,
    done: () => forget(at, o),
  };
}

/** The longest texts a field holds. */
const SHORT = 500;
const LONG = 20_000;
const valuesOf = (values: Values, { pairs, type, details }: Pass) => {
  const fieldOf = new Map(pairs);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    const field = fieldOf.get(key);
    // An empty text, or no choice at all, is no value here.
    const none = typeof value === 'string' ? !value.trim() : Array.isArray(value) && !value.length;
    const long = type.fields.some((f) => f.key === field && f.kind === 'text' && f.long);
    const money = type.fields.find((f) => f.key === field && f.kind === 'money');
    const unit = details.find((d) => d.key === key)?.settings?.currency;
    const fit =
      typeof value === 'string'
        ? value.slice(0, long ? LONG : SHORT)
        : money && typeof value === 'number'
          ? { amount: value.toFixed(2), ...(unit ? { currency: unit } : {}) }
          : value;
    if (field) out[field] = key === 'title' ? (none || !value ? '…' : fit) : none ? null : fit;
  }
  return out;
};

async function submit(at: Pass, steps: Step[]): Promise<number> {
  const { db } = at.deps;
  let refused = 0;
  const go = async (batch: Step[]) => {
    await submitChange(db, at.account, at.row.spaceId, {
      via: at.row.tool === 'calendar' ? 'calendar' : 'sync',
      said: at.row.placeName,
      ops: batch.flatMap((s) => s.ops),
    });
    const now = new Map(
      (await listEntries(db, at.account, at.row.spaceId, { type: at.type.id, limit: 5000 })).map(
        (e) => [e.id, e],
      ),
    );
    for (const s of batch) await s.done(now.get(s.entry));
  };
  for (let i = 0; i < steps.length; i += 50) {
    const batch = steps.slice(i, i + 50);
    try {
      await go(batch);
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      // One of them does not fit: the others still go.
      for (const s of batch)
        await go([s]).catch((e: unknown) => {
          if (!(e instanceof AppError)) throw e;
          at.deps.onError?.(e);
          refused++;
        });
    }
  }
  return refused;
}

/** From Trame to the tool. Says how many it refused. */
async function send(at: Pass, write: NonNullable<Translation['write']>): Promise<number> {
  const { row, entries, known, pairs, way, access, now } = at;
  const writes = new Set(at.details.filter((d) => !d.reads).map((d) => d.key));
  const holds = (values: Values, is: boolean) => way.holds?.(values, is, now) ?? true;
  for (const o of [...known.values()]) {
    if (entries.has(o.entryId)) continue;
    // Trame takes back only what it wrote itself, and only where the tool is made for it.
    if (way.remove && o.born === 'here' && o.state === 'live' && !o.item.startsWith(WAITING)) {
      await way.remove(access, row.place, o.item);
      await forget(at, o);
    } else if (o.item.startsWith(WAITING)) await forget(at, o);
    else if (o.state === 'live') await save(at, { ...o, state: 'left', clashes: [] });
  }
  let refused = 0;
  for (const entry of entries.values()) {
    const o = known.get(entry.id);
    const here = inDetails(entry, pairs);
    const waiting = o?.item.startsWith(WAITING) ?? false;
    const back = o?.state === 'gone' && way.clears !== undefined;
    if (o && o.state !== 'live' && !back) continue;
    const is = o !== undefined && !waiting && !back;
    if (is && !holds(here, true)) {
      if (way.remove && o.born === 'here') await way.remove(access, row.place, o.item);
      await forget(at, o);
      continue;
    }
    const keys = is
      ? merge(o, here, o.seen, [...writes]).toThere
      : [...writes].filter((k) => k in here);
    if (!keys.length) continue;
    if (is && !keys.some((k) => !same(here[k], o.there[k]))) {
      // Said otherwise here, it is what the tool already holds.
      const agreed = { ...o.here, ...Object.fromEntries(keys.map((k) => [k, here[k] ?? null])) };
      await save(at, { ...o, here: agreed });
      continue;
    }
    if (!is && (!holds(here, false) || (!o && known.size >= MAX_ORIGINALS))) continue;
    const name = waiting || back || !o ? null : o.item;
    const blank: Original = {
      entryId: entry.id,
      item: `${WAITING}${entry.id}`,
      link: null,
      born: 'here',
      state: 'live',
      here,
      there: {},
      seen: {},
      clashes: [],
      version: entry.version,
    };
    if (!is && !back) await save(at, blank);
    try {
      const made = await write(access, {
        follow: row.id,
        place: row.place,
        item: back ? o!.item : name,
        entry: entry.id,
        values: here,
        changed: keys,
        details: at.details,
        timeZone: row.timeZone,
        url: `${at.deps.publicUrl}/s/${row.spaceId}?e=${entry.id}`,
      });
      const written = { ...made, values: fitted(made.values, at.type, row.fields) };
      const was = is ? o : blank;
      await save(at, {
        ...was,
        item: written.id,
        link: written.link ?? was.link,
        state: 'live',
        here: { ...was.here, ...Object.fromEntries(keys.map((k) => [k, here[k] ?? null])) },
        there: {
          ...(is ? was.there : written.values),
          // A box the tool unticked at once (a task that repeats) is its answer, read at the next run.
          ...Object.fromEntries(
            keys.map((k) => [
              k,
              typeof here[k] === 'boolean' ? here[k] : (written.values[k] ?? null),
            ]),
          ),
        },
        seen: { ...was.seen, ...written.values },
      });
    } catch (error) {
      const status = (error as { status?: unknown }).status;
      // This one only: the tool refuses what it says. Anything else stops the run.
      if (status !== 400 && status !== 422) throw error;
      at.deps.onError?.(error);
      refused++;
    }
  }
  return refused;
}
