import { AppError } from '@trame/platform';
import { type Entry, submitChange, listEntries } from '@trame/entries';
import { doubtsOf, type Doubt, joinable } from './proofs.ts';
import { type Item, same, merge, type Values } from './domain.ts';
import { entryIdFor } from './ids.ts';
import {
  type Pass,
  type Original,
  inDetails,
  forget,
  save,
  MAX_ORIGINALS,
  WAITING,
} from './kept.ts';

interface Step {
  ops: Record<string, unknown>[];
  entry: string;
  done: (now: Entry | undefined) => Promise<void>;
}

/** From the tool to Trame: Changes like any other, undoable. Says how many were refused. */
export async function bring(at: Pass, items: Item[], whole: boolean): Promise<number> {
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
    if (!said.has(d.item) && !byItem.has(d.item) && !d.alike)
      items.push({ id: d.item, values: d.seen, link: d.link, gone: false });

  let room = MAX_ORIGINALS - known.size;
  for (const item of items) {
    const o = byItem.get(item.id);
    const before = doubts.get(item.id);
    // Named since, or no longer for this list: the question has its answer.
    if (before?.alike && (!item.unclear || item.gone)) {
      await join?.drop(item.id);
      doubts.delete(item.id);
    } else if (o && item.unclear && !item.gone && !before?.answer)
      await join?.ask(item, [], before);
    if (o && o.state === 'gone' && o.born === 'there' && !item.gone && !entries.has(o.entryId)) {
      // It had left with its copy, and it is for this list again: it comes back as new.
      byItem.delete(item.id);
      await forget(at, o);
    } else if (o) {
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
    if (item.unclear && join && !doubt?.answer) {
      await join.ask(item, [], doubt);
      continue;
    }
    room--;
    // Said to be another one, it may have been here under the first name and gone to the trash.
    const id = freeId(at, doubt?.answer === 'new' ? `${item.id} apart` : item.id);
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
      if (doubt?.answer === 'new' || doubt?.alike) continue;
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
    const { toHere: moved, clashes, settled } = merge(o, now, o.seen, all);
    // Two proofs in one entry: what the tool does not decide stays as the person wrote it.
    const theirs = (k: string) =>
      Boolean(how) && o.born === 'here' && !how!.decides.includes(k) && !same(now[k], null);
    const toHere = moved.filter((k) => !theirs(k));
    settled.push(...moved.filter(theirs));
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

/** Its entry's name; one in the trash under that name leaves it there, and comes back under another. */
function freeId(at: Pass, item: string): string {
  for (let n = 1; ; n++) {
    const id = entryIdFor(at.row.id, n === 1 ? item : `${item} again ${n}`);
    if (!at.trashed.has(id)) return id;
  }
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
