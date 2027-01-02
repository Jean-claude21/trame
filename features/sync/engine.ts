import { withSystem, AppError } from '@trame/platform';
import { accountById } from '@trame/accounts';
import { listEntries, submitChange, trashedIn } from '@trame/entries';
import { requireRole } from '@trame/spaces';
import { readStructure } from '@trame/structure';
import type { Asker, Item } from './domain.ts';
import { openDoor } from './doors.ts';
import {
  type SyncDeps,
  type Follow,
  FOLLOW,
  toolOf,
  detailsOf,
  type Original,
  ORIGINAL,
  type Pass,
  WAITING,
  fitted,
  LINK,
} from './kept.ts';
import { bring } from './bring.ts';
import { guess } from './guess.ts';
import { doubtsOf } from './proofs.ts';
import { sayingsOf } from './sayings.ts';
import { send } from './send.ts';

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
    trashed: await trashedIn(db, account, row.spaceId, type.id),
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
    said: way.sorts ? await sayingsOf(db, account.id, tool.id) : undefined,
  });
  const items = read.items.map((i) => ({
    ...i,
    values: {
      ...fitted(i.values, type, row.fields),
      ...(row.fields[LINK] && i.link ? { [LINK]: i.link } : {}),
    },
  }));
  await widen(at, items);
  if (details.some((d) => d.guessed)) {
    const waiting = [...(await doubtsOf(db, row.id)).values()].filter((d) => !d.answer && !d.alike);
    await guess(at, items, new Set(waiting.map((d) => d.item)));
  }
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
