import { randomUUID } from 'node:crypto';
import { AppError, withAccount, withSystem, type Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { listEntries, submitChange } from '@trame/entries';
import { requireRole } from '@trame/spaces';
import { Field, readStructure } from '@trame/structure';
import {
  FollowInput,
  keyFor,
  REFERENCE,
  SettleInput,
  StopInput,
  type Detail,
  type Item,
  type Place,
  type Value,
  type Way,
} from './domain.ts';
import { closeDoor } from './doors.ts';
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

const keyContext = (account: string, tool: string) => `follow-key:${account}:${tool}`;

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
    c.query<Follow & { toSettle: number }>(
      `select ${FOLLOW}, (select coalesce(sum(cardinality(o.clashes)), 0)::int from originals o
         where o.follow_id = follows.id and o.state = 'live') as "toSettle"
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
        toolName: known?.name ?? f.tool,
        placeName: f.placeName,
        way: f.way,
        sends: f.sends,
        lastAt: f.lastAt?.toISOString() ?? null,
        problem: f.problem,
        problemAt: f.problemAt?.toISOString() ?? null,
        toSettle: f.toSettle,
      },
    ];
  });
}

/** The tools that can be followed, and whether this person's access is open. */
export async function listSources(deps: SyncDeps, account: Account) {
  return Promise.all(
    deps.tools
      .filter((t) => !t.own)
      .map(async (t) => ({
        id: t.id,
        name: t.name,
        open: await t.access(account.id).then(
          () => true,
          () => false,
        ),
        keyAt: t.keyAt ?? null,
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

export async function placesOf(deps: SyncDeps, account: Account, id: string): Promise<Place[]> {
  const tool = toolOf(deps, id);
  return said((async () => tool.translation.places(await tool.access(account.id)))());
}

/** A look: what the place holds now, read there and kept nowhere. */
export async function lookAt(
  deps: SyncDeps,
  account: Account,
  id: string,
  place: string,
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
  const sealed = deps.vault.seal(key.trim(), keyContext(account.id, id));
  await withSystem(deps.db, (c) =>
    c.query(
      `insert into follow_keys (account_id, tool, sealed) values ($1, $2, $3)
       on conflict (account_id, tool) do update set sealed = excluded.sealed`,
      [account.id, id, sealed],
    ),
  );
}
export async function dropKey(deps: SyncDeps, account: Account, id: string): Promise<void> {
  await withSystem(deps.db, (c) =>
    c.query('delete from follow_keys where account_id = $1 and tool = $2', [account.id, id]),
  );
}
/** The way in of a tool opened with the person's key. */
export const byKey =
  (db: Database, vault: SyncDeps['vault'], tool: string) =>
  async (accountId: string): Promise<string> => {
    const row = await withSystem(
      db,
      async (c) =>
        (
          await c.query<{ sealed: string }>(
            'select sealed from follow_keys where account_id = $1 and tool = $2',
            [accountId, tool],
          )
        ).rows[0],
    );
    if (!row || !vault) throw new AppError('follow_closed', 409);
    return vault.open(row.sealed, keyContext(accountId, tool));
  };

/** The list's fields that hold these details: as said, else by the same name and kind. */
function pairUp(details: Detail[], fields: Field[], given?: Record<string, string>) {
  const pairs: Record<string, string> = {};
  const taken = new Set<string>();
  for (const d of details) {
    const fits = (f: Field) => f.kind === d.kind && !taken.has(f.key);
    const field = given
      ? fields.find((f) => f.key === given[d.key] && fits(f))
      : d.key === 'title'
        ? fields.find((f) => f.key === 'title')
        : fields.find((f) => fits(f) && f.label.toLowerCase() === d.label.toLowerCase());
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
      const found = (await tool.translation.places(access)).find((p) => p.id === ask.place);
      if (!found) throw new AppError('follow_place_gone', 404);
      const all = await detailsOf(tool, access, found.id, account.locale);
      return { place: found, details: ask.way === 'reference' ? REFERENCE(all) : all };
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
        tool.name,
        structure.types.flatMap((t) => [t.name, ...t.aliases]),
      );
    await submitChange(deps.db, account, ask.space, {
      via: 'sync',
      said: `${tool.name} · ${place.name}`,
      ops: [
        { op: 'app.create', app: { name } },
        {
          op: 'type.create',
          id: typeId,
          appOp: 0,
          type: { name, fields: made },
          decision: { keepBoth: tool.name },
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
  });
  if (!id) throw new AppError('sync_exists', 409);
  await runFollow(deps, id);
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
  },
): Promise<string | null> {
  const row = await withSystem(
    deps.db,
    async (c) =>
      (
        await c.query<{ id: string }>(
          `insert into follows
             (account_id, space_id, type_id, tool, place, place_name, way, sends, brings, fields, time_zone)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           on conflict (account_id, type_id, tool, place) do update set
             place_name = excluded.place_name, way = excluded.way, sends = excluded.sends,
             brings = excluded.brings, fields = excluded.fields, time_zone = excluded.time_zone,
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
            tool: deps.tools.find((t) => t.id === r.tool)?.name ?? r.tool,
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
    c.query<{ tool: string; link: string | null; state: string; place: string }>(
      `select f.tool, o.link, o.state, f.place_name as place
       from originals o join follows f on f.id = o.follow_id
       where o.entry_id = $1 and f.account_id = $2 and f.stopped_at is null`,
      [entry, account.id],
    ),
  );
  return rows.rows.map((r) => ({
    tool: r.tool,
    name: deps.tools.find((t) => t.id === r.tool)?.name ?? r.tool,
    place: r.place,
    link: r.link,
    gone: r.state === 'gone',
  }));
}

/** One of this person's follows, brought up to date now. */
export async function runMine(deps: SyncDeps, account: Account, id: string): Promise<void> {
  await own(deps, account, id);
  await runFollow(deps, id);
}
