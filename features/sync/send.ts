import { type Translation, type Values, merge, same } from './domain.ts';
import {
  type Pass,
  WAITING,
  forget,
  save,
  inDetails,
  MAX_ORIGINALS,
  type Original,
  fitted,
} from './kept.ts';

/** From Trame to the tool. Says how many it refused. */
export async function send(at: Pass, write: NonNullable<Translation['write']>): Promise<number> {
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
