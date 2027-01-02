import type { Entry } from '@trame/entries';
import { same, type Item, type Value } from './domain.ts';
import type { Pass } from './kept.ts';
import { words } from './meet.ts';

/** The most names asked at once; the rest waits for the next run. */
const MOST = 120;
const nameKey = (name: unknown) => words(name).join(' ');
const first = (v: unknown): Value => (Array.isArray(v) ? (v[0] ?? null) : (v as Value)) ?? null;

/**
 * Details the tool cannot say, such as a category: what the person filed under the same name decides;
 * the AI reads only the names never seen in this list. Never asked twice for the same item, and never
 * against what an entry already says.
 */
export async function guess(at: Pass, items: Item[], waiting: Set<string>): Promise<void> {
  for (const detail of at.details.filter((d) => d.guessed)) {
    const fieldKey = at.pairs.find(([key]) => key === detail.key)?.[1];
    const field = at.type.fields.find((f) => f.key === fieldKey);
    if (field?.kind !== 'choice') continue;
    const byItem = new Map([...at.known.values()].map((o) => [o.item, o]));
    const open = items.filter((i) => {
      if (i.gone || i.unclear || waiting.has(i.id) || !nameKey(i.values.title)) return false;
      const o = byItem.get(i.id);
      if (!o) return true;
      const entry = at.entries.get(o.entryId);
      return !(detail.key in o.seen) && !!entry && same(first(entry.values[field.key]), null);
    });
    if (!open.length) continue;
    const taught = taughtBy(at, detail.key, field.key);
    const put = (i: Item, option: string | null) =>
      (i.values = {
        ...i.values,
        [detail.key]: option === null ? null : field.multiple ? [option] : option,
      });
    const unknown = new Map<string, Item[]>();
    for (const i of open) {
      const key = nameKey(i.values.title);
      const known = taught.get(key);
      if (known && field.options.includes(known)) put(i, known);
      else unknown.set(key, [...(unknown.get(key) ?? []), i]);
    }
    const names = [...unknown.values()].slice(0, MOST).map((all) => String(all[0]!.values.title));
    if (!names.length || !at.deps.guess) continue;
    const told = await at.deps
      .guess(at.account, { label: field.label, options: field.options, names })
      .catch((error: unknown) => {
        // Without it, everything enters all the same.
        at.deps.onError?.(error);
        return null;
      });
    if (!told) continue;
    for (const name of names) {
      const option = told[name];
      for (const i of unknown.get(nameKey(name))!)
        put(i, option && field.options.includes(option) ? option : null);
    }
  }
}

/** For each name in the list, its latest filing; one made or changed by the person comes first. */
function taughtBy(at: Pass, detail: string, field: string): Map<string, string> {
  const own = (e: Entry) => {
    const o = at.known.get(e.id);
    return !o || !same(first(e.values[field]), first(o.seen[detail]));
  };
  const filed = [...at.entries.values()]
    .filter((e) => typeof first(e.values[field]) === 'string')
    .map((e) => ({ e, own: own(e) }))
    .sort((a, b) => Number(a.own) - Number(b.own) || +a.e.updatedAt - +b.e.updatedAt);
  const out = new Map<string, string>();
  for (const { e } of filed)
    // Under the name given here, and under the one it has there.
    for (const name of [e.values.title, at.known.get(e.id)?.seen.title])
      if (nameKey(name)) out.set(nameKey(name), first(e.values[field]) as string);
  return out;
}
