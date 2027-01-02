import { randomUUID } from 'node:crypto';
import { AppError, withAccount, withSystem } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { listEntries, submitChange } from '@trame/entries';
import { requireRole } from '@trame/spaces';
import { Field, readStructure } from '@trame/structure';
import {
  FollowInput,
  keyFor,
  REFERENCE,
  SettleInput,
  SameInput,
  StopInput,
  type Asker,
  type Followed,
  type Detail,
  type Item,
  type Opened,
  type Place,
  type Value,
  type Way,
} from './domain.ts';
import { closeDoor } from './doors.ts';
import { fits } from './fit.ts';
import { sealKey } from './keys.ts';
import {
  detailsOf,
  FOLLOW,
  ORIGINAL,
  problemOf,
  runFollow,
  toolOf,
  type Follow,
  type Original,
  type SyncDeps,
} from './engine.ts';

/** A follow as its person sees it. */
export interface FollowSeen {
  id: string;
  spaceId: string;
  typeId: string;
  tool: string;
  toolName: string;
  placeName: string;
  way: Way;
  sends: boolean;
  lastAt: string | null;
  problem: string | null;
  problemAt: string | null;
  /** How many details wait for the person's choice. */
  toSettle: number;
  /** How many things may already be there, and wait for the person's word. */
  toSay: number;
}
export interface Clash {
  follow: string;
  entry: string;
  title: string;
  tool: string;
  detail: string;
  label: string;
  here: Value;
  there: Value;
}

const own = async (deps: SyncDeps, account: Account, id: string): Promise<Follow> => {
  const row = await withAccount(
    deps.db,
    account.id,
    async (c) =>
      (
        await c.query<Follow>(
          `select ${FOLLOW} from follows where id = $1 and account_id = $2 and stopped_at is null`,
          [id, account.id],
        )
      ).rows[0],
  );
  if (!row) throw new AppError('sync_not_found', 404);
  return row;
};

/** What a person follows; the tools with a screen of their own are left to it. */
export async function listFollows(
  deps: SyncDeps,
  account: Account,
  tool?: string,
): Promise<FollowSeen[]> {
  const rows = await withAccount(deps.db, account.id, (c) =>
    c.query<Follow & { toSettle: number; toSay: number }>(
      `select ${FOLLOW}, (select coalesce(sum(cardinality(o.clashes)), 0)::int from originals o
         where o.follow_id = follows.id and o.state = 'live') as "toSettle",
         (select count(*)::int from doubts d where d.follow_id = follows.id and d.answer is null) as "toSay"
       from follows where account_id = $1 and stopped_at is null order by created_at`,
      [account.id],
    ),
  );
  return rows.rows.flatMap((f) => {
    const known = deps.tools.find((t) => t.id === f.tool);
    if (tool ? f.tool !== tool : known?.own) return [];
    return [
      {
        id: f.id,
        spaceId: f.spaceId,
        typeId: f.typeId,
        tool: f.tool,
        toolName: known ? called(known, account) : f.tool,
        placeName: f.placeName,
        way: f.way,
        sends: f.sends,
        lastAt: f.lastAt?.toISOString() ?? null,
        problem: f.problem,
        problemAt: f.problemAt?.toISOString() ?? null,
        toSettle: f.toSettle,
        toSay: f.toSay,
      },
    ];
  });
}

/** The tools that can be followed, and whether this person's access is open. */
/** A tool's name in the words of this person. */
const called = (t: Followed, account: Account) =>
  (account.locale === 'en' ? t.english : undefined) ?? t.name;
const nameOf = (deps: SyncDeps, account: Account, id: string) => {
  const tool = deps.tools.find((t) => t.id === id);
  return tool ? called(tool, account) : id;
};

export async function listSources(deps: SyncDeps, account: Account) {
  return Promise.all(
    deps.tools
      .filter((t) => !t.own)
      .map(async (t) => ({
        id: t.id,
        name: called(t, account),
        open: await t.access(account.id).then(
          () => true,
          () => false,
        ),
        keyAt: t.keyAt ?? null,
        /** Opened on its own page, and what it already opened. */
        signsIn: Boolean(t.signIn),
        opened: t.signIn
          ? await t.access(account.id).then(t.signIn.opened, (): Opened[] => [])
          : [],
        dated: t.dated ?? false,
        /** Whether it can receive what changes here. */
        receives: Boolean(t.translation.write),
      })),
  );
}

/** A failure of the tool in a word the screens know, never the tool's own. */
const said = async <T>(ask: Promise<T>): Promise<T> => {
  try {
    return await ask;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(problemOf(error), 502);
  }
};

export async function placesOf(
  deps: SyncDeps,
  account: Account,
  id: string,
  asker?: Asker,
): Promise<Place[]> {
  const tool = toolOf(deps, id);
  return said(
    (async () => tool.translation.places(await tool.access(account.id), asker, account.locale))(),
  );
}

/** A look: what the place holds now, read there and kept nowhere. */
export async function lookAt(
  deps: SyncDeps,
  account: Account,
  id: string,
  place: string,
  asker?: Asker,
): Promise<{ details: Detail[]; items: Omit<Item, 'gone'>[] }> {
  const tool = toolOf(deps, id);
  return said(
    (async () => {
      const access = await tool.access(account.id);
      const details = await tool.translation.details(access, place, account.locale);
      const { items } = await tool.translation.changes(access, {
        place,
        cursor: null,
        details,
        timeZone: 'UTC',
        now: (deps.now ?? Date.now)(),
        known: new Map(),
        look: true,
        asker,
      });
      return {
        details,
        items: items
          .filter((i) => !i.gone)
          .slice(0, 200)
          .map(({ id: item, values, link }) => ({ id: item, values, link })),
      };
    })(),
  );
}

/** Keeps the key a person made in a tool, once it has opened it. */
export async function keepKey(
  deps: SyncDeps,
  account: Account,
  id: string,
  key: unknown,
): Promise<void> {
  const tool = toolOf(deps, id);
  if (!tool.keyAt || !deps.vault) throw new AppError('follow_tool_unknown', 404);
  if (typeof key !== 'string' || key.trim().length < 8 || key.length > 500)
    throw new AppError('follow_key_wrong', 400);
  await tool.translation.places(key.trim()).catch((error: unknown) => {
    const code = problemOf(error);
    throw new AppError(code === 'follow_unreachable' ? code : 'follow_key_wrong', 400);
  });
  await sealKey(deps, account.id, id, key.trim());
}
export async function dropKey(deps: SyncDeps, account: Account, id: string): Promise<void> {
  await withSystem(deps.db, (c) =>
    c.query('delete from follow_keys where account_id = $1 and tool = $2', [account.id, id]),
  );
}
/** The list's fields that hold these details: as said, else by the same name and kind. */
function pairUp(details: Detail[], fields: Field[], given?: Record<string, string>) {
  const pairs: Record<string, string> = {};
  const taken = new Set<string>();
  for (const d of details) {
    const free = (f: Field) => fits(d, f) && !taken.has(f.key);
    const field = given
      ? fields.find((f) => f.key === given[d.key] && free(f))
      : d.key === 'title'
        ? fields.find((f) => f.key === 'title')
        : fields.find((f) => free(f) && f.label.toLowerCase() === d.label.toLowerCase());
    if (!field) {
      if (given?.[d.key]) throw new AppError('invalid_sync', 400, { detail: d.key });
      continue;
    }
    taken.add(field.key);
    pairs[d.key] = field.key;
  }
  return pairs;
}

/** The place's name, told apart by its tool when a list already has it. */
function freeName(place: string, tool: string, taken: string[]): string {
  const used = new Set(taken.map((t) => t.toLowerCase()));
  const wanted = [place.slice(0, 60), `${place.slice(0, 40)}, ${tool}`.slice(0, 60)];
  for (let n = 2; n < 50; n++) wanted.push(`${place.slice(0, 35)}, ${tool} ${n}`.slice(0, 60));
  return wanted.find((w) => w.trim() && !used.has(w.toLowerCase())) ?? wanted[0]!;
}

/** From now on, a place of a tool and a list go together, in the way chosen. */
export async function startFollow(
  deps: SyncDeps,
  account: Account,
  input: unknown,
  asker?: Asker,
): Promise<FollowSeen> {
  const parsed = FollowInput.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_sync', 400, { path: parsed.error.issues[0]?.path.join('.') });
  const ask = parsed.data;
  const tool = toolOf(deps, ask.tool);
  if (tool.own) throw new AppError('follow_tool_unknown', 404);
  await requireRole(deps.db, account.id, ask.space, 'apply');
  const { place, details } = await said(
    (async () => {
      const access = await tool.access(account.id);
      const all = (await tool.translation.places(access, asker, account.locale)).flatMap((p) => [
        p,
        ...(p.parts ?? []),
      ]);
      const found = all.find((p) => p.id === ask.place);
      if (!found) throw new AppError('follow_place_gone', 404);
      const whole = await detailsOf(tool, access, found.id, account.locale);
      return { place: found, details: ask.way === 'reference' ? REFERENCE(whole) : whole };
    })(),
  );
  const structure = await readStructure(deps.db, account, ask.space);
  let typeId = ask.type;
  let fields: Record<string, string>;
  if (typeId) {
    const type = structure.types.find((t) => t.id === typeId);
    if (!type) throw new AppError('invalid_sync', 400, { path: 'type' });
    fields = pairUp(details, type.fields, ask.fields);
    if (!fields.title) throw new AppError('invalid_sync', 400, { path: 'fields' });
  } else {
    typeId = randomUUID();
    const taken = new Set<string>(['title']);
    fields = {};
    const made = details.map((d) => {
      const key = d.key === 'title' ? 'title' : keyFor(d.label, taken);
      fields[d.key] = key;
      return Field.parse({ ...d.settings, key, label: d.label.slice(0, 60), kind: d.kind });
    });
    const name =
      ask.name ??
      freeName(
        place.name,
        called(tool, account),
        structure.types.flatMap((t) => [t.name, ...t.aliases]),
      );
    await submitChange(deps.db, account, ask.space, {
      via: 'sync',
      said: `${called(tool, account)} · ${place.name}`,
      ops: [
        { op: 'app.create', app: { name } },
        {
          op: 'type.create',
          id: typeId,
          appOp: 0,
          type: { name, fields: made },
          decision: { keepBoth: called(tool, account) },
        },
      ],
    });
  }
  const id = await keep(deps, account, {
    space: ask.space,
    type: typeId,
    tool: tool.id,
    place,
    way: ask.way,
    sends: ask.way === 'follow' && ask.sends && Boolean(tool.translation.write),
    brings: true,
    fields,
    timeZone: ask.timeZone,
    since: ask.since,
  });
  if (!id) throw new AppError('sync_exists', 409);
  await runFollow(deps, id, asker);
  return (await listFollows(deps, account)).find((f) => f.id === id)!;
}

/** Writes a follow; one stopped before starts again with what it knew. Null when it already runs. */
export async function keep(
  deps: SyncDeps,
  account: Account,
  f: {
    space: string;
    type: string;
    tool: string;
    place: Place;
    way: Way;
    sends: boolean;
    brings: boolean;
    fields: Record<string, string>;
    timeZone: string;
    since?: string | undefined;
  },
): Promise<string | null> {
  const row = await withSystem(
    deps.db,
    async (c) =>
      (
        await c.query<{ id: string }>(
          `insert into follows
             (account_id, space_id, type_id, tool, place, place_name, way, sends, brings, fields, time_zone, since)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           on conflict (account_id, type_id, tool, place) do update set
             place_name = excluded.place_name, way = excluded.way, sends = excluded.sends,
             brings = excluded.brings, fields = excluded.fields, time_zone = excluded.time_zone, since = excluded.since,
             stopped_at = null, cursor = null, last_at = null, problem = null, problem_at = null
           where follows.stopped_at is not null returning id`,
          [
            account.id,
            f.space,
            f.type,
            f.tool,
            f.place.id,
            f.place.name,
            f.way,
            f.sends,
            f.brings,
            JSON.stringify(f.fields),
            f.timeZone,
            f.since ?? null,
          ],
        )
      ).rows[0],
  );
  return row?.id ?? null;
}

/** They stop going together. What was copied stays, or goes to the trash unless it was worked on. */
export async function stopFollow(
  deps: SyncDeps,
  account: Account,
  id: string,
  input: unknown = {},
): Promise<{ trashed: number; kept: number }> {
  const parsed = StopInput.safeParse(input ?? {});
  if (!parsed.success) throw new AppError('invalid_sync', 400);
  const row = await own(deps, account, id);
  const originals = await originalsOf(deps, id);
  const entries = await listEntries(deps.db, account, row.spaceId, {
    type: row.typeId,
    limit: 5000,
  });
  const copies = entries.flatMap((e) => {
    const o = originals.find((one) => one.entryId === e.id && one.born === 'there');
    return o ? [{ id: e.id, untouched: o.version === e.version }] : [];
  });
  const trash = parsed.data.copies === 'trash' ? copies.filter((c) => c.untouched) : [];
  if (trash.length) await requireRole(deps.db, account.id, row.spaceId, 'apply');
  await withSystem(deps.db, (c) =>
    c.query(
      `update follows set stopped_at = now(), channel = null, channel_resource = null,
         channel_expires = null where id = $1`,
      [id],
    ),
  );
  await closeDoor(deps, row);
  for (let i = 0; i < trash.length; i += 100)
    await submitChange(deps.db, account, row.spaceId, {
      via: 'sync',
      said: row.placeName,
      ops: trash.slice(i, i + 100).map((c) => ({ op: 'entry.delete', entry: c.id })),
    });
  // In the trash, they are not known any more: following again brings them back.
  if (trash.length)
    await withSystem(deps.db, (c) =>
      c.query('delete from originals where follow_id = $1 and entry_id = any($2)', [
        id,
        trash.map((t) => t.id),
      ]),
    );
  return { trashed: trash.length, kept: copies.length - trash.length };
}

const originalsOf = async (deps: SyncDeps, id: string): Promise<Original[]> =>
  (
    await withSystem(deps.db, (c) =>
      c.query<Original>(`select ${ORIGINAL} from originals where follow_id = $1`, [id]),
    )
  ).rows;

/** The details changed on both sides, with both versions: the person's to choose. */
export async function listClashes(deps: SyncDeps, account: Account): Promise<Clash[]> {
  const rows = await withAccount(deps.db, account.id, (c) =>
    c.query<
      Original & {
        followId: string;
        spaceId: string;
        typeId: string;
        tool: string;
        fields: Record<string, string>;
      }
    >(
      `select o.entry_id as "entryId", o.seen, o.clashes, f.id as "followId", f.space_id as "spaceId",
         f.type_id as "typeId", f.tool, f.fields
       from originals o join follows f on f.id = o.follow_id
       where f.account_id = $1 and f.stopped_at is null and o.state = 'live' and cardinality(o.clashes) > 0
       limit 200`,
      [account.id],
    ),
  );
  const out: Clash[] = [];
  for (const type of new Set(rows.rows.map((r) => r.typeId))) {
    const mine = rows.rows.filter((r) => r.typeId === type);
    const space = mine[0]!.spaceId;
    try {
      const fields =
        (await readStructure(deps.db, account, space)).types.find((t) => t.id === type)?.fields ??
        [];
      const entries = await listEntries(deps.db, account, space, { type, limit: 5000 });
      for (const r of mine) {
        const entry = entries.find((e) => e.id === r.entryId);
        if (!entry) continue;
        for (const detail of r.clashes) {
          const field = fields.find((f) => f.key === r.fields[detail]);
          if (!field) continue;
          out.push({
            follow: r.followId,
            entry: r.entryId,
            title: String(entry.values.title ?? ''),
            tool: nameOf(deps, account, r.tool),
            detail,
            label: field.label,
            here: (entry.values[field.key] ?? null) as Value,
            there: r.seen[detail] ?? null,
          });
        }
      }
    } catch (error) {
      // No longer a member of that space: nothing of it is shown.
      if (!(error instanceof AppError)) throw error;
    }
  }
  return out;
}

/** The person chose one version: the other side takes it at the next run, which is now. */
export async function settle(
  deps: SyncDeps,
  account: Account,
  id: string,
  input: unknown,
): Promise<void> {
  const parsed = SettleInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_sync', 400);
  const { entry, detail, keep: side } = parsed.data;
  const row = await own(deps, account, id);
  await requireRole(deps.db, account.id, row.spaceId, 'apply');
  const o = (await originalsOf(deps, id)).find((one) => one.entryId === entry);
  const now = (
    await listEntries(deps.db, account, row.spaceId, { type: row.typeId, limit: 5000 })
  ).find((e) => e.id === entry);
  const field = row.fields[detail];
  if (!o || !now || !field || !o.clashes.includes(detail)) throw new AppError('sync_settled', 409);
  const agreed =
    side === 'here'
      ? { column: 'there', value: o.seen[detail] ?? null }
      : { column: 'here', value: now.values[field] ?? null };
  await withSystem(deps.db, (c) =>
    c.query(
      `update originals set ${agreed.column} = ${agreed.column} || $3::jsonb,
         clashes = array_remove(clashes, $4) where follow_id = $1 and entry_id = $2`,
      [id, entry, JSON.stringify({ [detail]: agreed.value }), detail],
    ),
  );
  await runFollow(deps, id);
}

/** Where an entry comes from: its tool, its address there, and whether it still is there. */
export async function originOf(deps: SyncDeps, account: Account, entry: string) {
  const rows = await withAccount(deps.db, account.id, (c) =>
    c.query<{
      follow: string;
      tool: string;
      link: string | null;
      state: string;
      place: string;
      born: string;
    }>(
      `select f.id as follow, o.born, f.tool, o.link, o.state, f.place_name as place
       from originals o join follows f on f.id = o.follow_id
       where o.entry_id = $1 and f.account_id = $2 and f.stopped_at is null`,
      [entry, account.id],
    ),
  );
  return rows.rows.map((r) => ({
    tool: r.tool,
    name: nameOf(deps, account, r.tool),
    place: r.place,
    link: r.link,
    gone: r.state === 'gone',
    follow: r.follow,
    /** Two proofs joined in one entry: it can be taken apart. */
    joined:
      r.born === 'here' && Boolean(deps.tools.find((t) => t.id === r.tool)?.translation.meets),
  }));
}

/** One of this person's follows, brought up to date now. */
export async function runMine(
  deps: SyncDeps,
  account: Account,
  id: string,
  asker?: Asker,
): Promise<void> {
  await own(deps, account, id);
  await runFollow(deps, id, asker);
}

/** Something there that may be an entry already here. */
interface Said {
  label: string;
  value: Value;
  /** The currency of an amount. */
  unit?: string;
}
export interface Same {
  follow: string;
  source: string;
  tool: string;
  item: string;
  /** What the tool says of it, under the names of the list's fields. */
  there: Said[];
  entries: { id: string; title: string; values: Said[] }[];
}

const unitOf = (f: Field) => (f.kind === 'money' ? { unit: f.currency } : {});
/** What waits for « the same one » or « another »: both sides, side by side. */
export async function listSames(deps: SyncDeps, account: Account): Promise<Same[]> {
  const rows = (
    await withAccount(deps.db, account.id, (c) =>
      c.query<{
        item: string;
        seen: Record<string, Value>;
        entries: string[];
        follow: string;
        space: string;
        type: string;
        tool: string;
        fields: Record<string, string>;
      }>(
        `select d.item, d.seen, d.entries, f.id as follow, f.space_id as space, f.type_id as type,
           f.tool, f.fields
         from doubts d join follows f on f.id = d.follow_id
         where f.account_id = $1 and f.stopped_at is null and d.answer is null
         order by d.created_at limit 100`,
        [account.id],
      ),
    )
  ).rows;
  const out: Same[] = [];
  for (const typeId of new Set(rows.map((r) => r.type))) {
    const mine = rows.filter((r) => r.type === typeId);
    try {
      const space = mine[0]!.space;
      const type = (await readStructure(deps.db, account, space)).types.find(
        (t) => t.id === typeId,
      );
      if (!type) continue;
      const entries = await listEntries(deps.db, account, space, { type: typeId, limit: 5000 });
      for (const r of mine) {
        const shown = Object.entries(r.fields).flatMap(([key, field]) => {
          const f = type.fields.find((x) => x.key === field);
          return f && r.seen[key] != null && r.seen[key] !== '' ? [{ key, f }] : [];
        });
        // Its name first, whatever order the pairs were given in.
        shown.sort((a, b) => Number(b.key === 'title') - Number(a.key === 'title'));
        const here = entries.filter((e) => r.entries.includes(e.id));
        if (!here.length) continue;
        out.push({
          follow: r.follow,
          source: r.tool,
          tool: nameOf(deps, account, r.tool),
          item: r.item,
          there: shown.map(({ key, f }) => ({ label: f.label, value: r.seen[key]!, ...unitOf(f) })),
          entries: here.map((e) => ({
            id: e.id,
            title: String(e.values.title ?? ''),
            values: shown.map(({ f }) => {
              const value = e.values[f.key] ?? null;
              const amount = (value as { amount?: unknown } | null)?.amount;
              return {
                label: f.label,
                value: (amount === undefined ? value : Number(amount)) as Value,
                ...unitOf(f),
              };
            }),
          })),
        });
      }
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
    }
  }
  return out;
}

/** The same one, or another: applied at once, and never asked again. */
export async function saySame(
  deps: SyncDeps,
  account: Account,
  id: string,
  input: unknown,
): Promise<void> {
  const parsed = SameInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_sync', 400);
  const { item, answer } = parsed.data;
  const row = await own(deps, account, id);
  await requireRole(deps.db, account.id, row.spaceId, 'apply');
  const done = await withSystem(deps.db, (c) =>
    c.query(
      `update doubts set answer = $3 where follow_id = $1 and item = $2 and answer is null
         and ($3 = 'new' or $3::text = any(entries::text[]))`,
      [id, item, answer],
    ),
  );
  if (!done.rowCount) throw new AppError('sync_settled', 409);
  await runFollow(deps, id);
}

/** Two things joined by mistake: the tool's own gets its entry, and they are never joined again. */
export async function partOne(
  deps: SyncDeps,
  account: Account,
  id: string,
  entry: string,
): Promise<void> {
  const row = await own(deps, account, id);
  await requireRole(deps.db, account.id, row.spaceId, 'apply');
  const done = await withSystem(deps.db, async (c) => {
    const gone = await c.query<Pick<Original, 'item' | 'link' | 'seen' | 'before'>>(
      `delete from originals where follow_id = $1 and entry_id::text = $2 and born = 'here'
       returning item, link, seen, before`,
      [id, entry],
    );
    const o = gone.rows[0];
    if (!o) return null;
    await c.query(
      `insert into doubts (follow_id, item, link, seen, answer) values ($1, $2, $3, $4, 'new')
       on conflict (follow_id, item) do update set answer = 'new', seen = excluded.seen`,
      [id, o.item, o.link, JSON.stringify(o.seen)],
    );
    return o;
  });
  if (!done) throw new AppError('sync_settled', 409);
  // What joining had changed comes back, unless the person wrote something else since.
  const now = (
    await listEntries(deps.db, account, row.spaceId, { type: row.typeId, limit: 5000 })
  ).find((e) => e.id === entry);
  const back = Object.entries(done.before ?? {}).filter(
    ([field, { made }]) =>
      now && JSON.stringify(now.values[field] ?? null) === JSON.stringify(made),
  );
  if (back.length)
    await submitChange(deps.db, account, row.spaceId, {
      via: 'sync',
      said: row.placeName,
      ops: [
        {
          op: 'entry.update',
          entry,
          values: Object.fromEntries(back.map(([field, { was }]) => [field, was])),
        },
      ],
    });
  await runFollow(deps, id);
}
