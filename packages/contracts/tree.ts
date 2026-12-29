import { z } from 'zod';
import type { TableField } from './table.ts';

/**
 * A tree (spec 045): entries of one collection, each held by the one its link points to. A link that
 * would close a loop is cut on reading, so that nothing is ever lost from the screen.
 */
export const TreeSettings = z.object({
  /** The collection whose entries hold one another. */
  type: z.uuid(),
  /** Its link to the entry that holds it. */
  link: z.string().min(1).max(60),
});
export type TreeSettings = z.infer<typeof TreeSettings>;

/** The links that can hold a tree: to a single entry of the same collection. */
export const treeLinks = <F extends TableField>(type: { id: string; fields: F[] }): F[] =>
  type.fields.filter((f) => f.kind === 'link' && !f.multiple && f.target === type.id);

/** What is wrong with a tree's link, or null. */
export function treeProblem(
  t: TreeSettings,
  type: { id: string; fields: TableField[] },
): { code: 'unknown_field' | 'tree_link'; field: string } | null {
  if (!type.fields.some((f) => f.key === t.link)) return { code: 'unknown_field', field: t.link };
  return treeLinks(type).some((f) => f.key === t.link)
    ? null
    : { code: 'tree_link', field: t.link };
}

export interface Branch<E> {
  entry: E;
  children: Branch<E>[];
}
interface Leaf {
  id: string;
  values: Record<string, unknown>;
}
const heldBy = (e: Leaf, link: string) => {
  const v = e.values[link];
  return typeof v === 'string' && v
    ? v
    : Array.isArray(v) && typeof v[0] === 'string'
      ? v[0]
      : null;
};

/** The entries as branches, in the order given. One held by nothing that is here starts a branch. */
export function treeOf<E extends Leaf>(entries: E[], link: string): Branch<E>[] {
  const all = new Map(entries.map((entry) => [entry.id, { entry, children: [] as Branch<E>[] }]));
  const holder = new Map<string, string>();
  for (const e of entries) {
    const above = heldBy(e, link);
    if (!above || !all.has(above)) continue;
    // Going up from the holder, this entry must not come back.
    let up: string | undefined = above;
    while (up && up !== e.id) up = holder.get(up);
    if (up !== e.id) holder.set(e.id, above);
  }
  const roots: Branch<E>[] = [];
  for (const e of entries) {
    const above = holder.get(e.id);
    (above ? all.get(above)!.children : roots).push(all.get(e.id)!);
  }
  return roots;
}

/** The entries kept, with those that hold them, so that a filter never tears a branch off. */
export function withHolders<E extends Leaf>(kept: E[], all: E[], link: string): E[] {
  const byId = new Map(all.map((e) => [e.id, e]));
  const ids = new Set(kept.map((e) => e.id));
  for (const e of kept)
    for (let up = heldBy(e, link); up && !ids.has(up) && byId.has(up);) {
      ids.add(up);
      up = heldBy(byId.get(up)!, link);
    }
  return all.filter((e) => ids.has(e.id));
}

/** Whether an entry may be held by another: not by itself, nor by what it holds. */
export function canHold(entries: Leaf[], link: string, id: string, above: string): boolean {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const seen = new Set<string>();
  for (let up: string | null = above; up && !seen.has(up);) {
    if (up === id) return false;
    seen.add(up);
    const e = byId.get(up);
    up = e ? heldBy(e, link) : null;
  }
  return true;
}

/** Every branch from the top down, with its depth. */
export function branchLines<E>(
  tree: Branch<E>[],
  open: (branch: Branch<E>, depth: number) => boolean = () => true,
  depth = 0,
): { branch: Branch<E>; depth: number }[] {
  return tree.flatMap((branch) => [
    { branch, depth },
    ...(open(branch, depth) ? branchLines(branch.children, open, depth + 1) : []),
  ]);
}
