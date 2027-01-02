import { withAccount, AppError, withSystem } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { listEntries } from '@trame/entries';
import { requireRole } from '@trame/spaces';
import { readStructure } from '@trame/structure';
import { type Value, SettleInput } from './domain.ts';
import type { SyncDeps, Original } from './kept.ts';
import { runFollow } from './engine.ts';
import { nameOf, own, originalsOf } from './follows.ts';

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
