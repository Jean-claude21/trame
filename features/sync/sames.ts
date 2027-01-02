import { withAccount, AppError, withSystem } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { listEntries, submitChange } from '@trame/entries';
import { requireRole } from '@trame/spaces';
import { Field, readStructure } from '@trame/structure';
import { type Value, SameInput } from './domain.ts';
import type { SyncDeps, Original } from './kept.ts';
import { runFollow } from './engine.ts';
import { nameOf, own } from './follows.ts';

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
