import { withSystem, type Database } from '@trame/platform';
import type { Entry } from '@trame/entries';
import type { Item, Meets, Values } from './domain.ts';
import type { Follow } from './kept.ts';
import { meet, type Candidate } from './meet.ts';

/** Something there that may be an entry already here, and the person's word on it once given. */
export interface Doubt {
  item: string;
  link: string | null;
  seen: Values;
  entries: string[];
  answer: string | null;
  /** What those alike share, when the question is « what is this? ». */
  alike: string | null;
}

export const doubtsOf = async (db: Database, follow: string): Promise<Map<string, Doubt>> =>
  new Map(
    (
      await withSystem(db, (c) =>
        c.query<Doubt>(
          'select item, link, seen, entries, answer, alike from doubts where follow_id = $1',
          [follow],
        ),
      )
    ).rows.map((d) => [d.item, d]),
  );

/** The entries of a list that no place of this tool has claimed yet, and how one is found among them. */
export async function joinable(
  db: Database,
  ask: {
    row: Follow;
    how: Meets;
    entries: Map<string, Entry>;
    pairs: [string, string][];
    inDetails: (entry: Entry, pairs: [string, string][]) => Values;
  },
) {
  const { row, how, pairs } = ask;
  const claimed = new Set(
    (
      await withSystem(db, (c) =>
        c.query<{ id: string }>(
          `select o.entry_id as id from originals o join follows f on f.id = o.follow_id
           where f.type_id = $1 and f.tool = $2`,
          [row.typeId, row.tool],
        ),
      )
    ).rows.map((r) => r.id),
  );
  const free = new Map<string, Candidate>();
  // Without the figure or the day, nothing can be known for the same.
  if ([how.same, how.near.key].every((key) => pairs.some(([k]) => k === key)))
    for (const e of ask.entries.values())
      if (!claimed.has(e.id)) free.set(e.id, { entry: e.id, values: ask.inDetails(e, pairs) });
  return {
    find(item: Pick<Item, 'values'>, answer?: string | null) {
      if (answer === 'new') return null;
      const told = answer ? free.get(answer) : undefined;
      return told ? { sure: told } : meet(how, item, [...free.values()]);
    },
    take: (entry: string) => void free.delete(entry),
    async ask(item: Item, among: Candidate[], before?: Doubt): Promise<void> {
      const entries = among.map((c) => c.entry);
      const seen = entries.length ? item.values : { ...item.values, side: item.side ?? null };
      const now = JSON.stringify([entries, seen]);
      if (before && !before.answer && JSON.stringify([before.entries, before.seen]) === now) return;
      await withSystem(db, (c) =>
        c.query(
          `insert into doubts (follow_id, item, link, seen, entries, alike)
           values ($1, $2, $3, $4, $5, $6)
           on conflict (follow_id, item) do update set link = excluded.link, seen = excluded.seen,
             entries = excluded.entries, alike = excluded.alike, answer = null`,
          [
            row.id,
            item.id,
            item.link,
            JSON.stringify(seen),
            entries,
            entries.length ? null : (item.like ?? null),
          ],
        ),
      );
    },
    drop: (item: string) =>
      withSystem(db, (c) =>
        c.query('delete from doubts where follow_id = $1 and item = $2', [row.id, item]),
      ),
  };
}
