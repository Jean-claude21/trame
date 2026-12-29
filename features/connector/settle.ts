import type { Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import type { Structure } from '@trame/structure';
import { linkedOps } from './whole.ts';
import { entriesNamed, entriesNow, nearEntry } from '@trame/entries';

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * What an assistant wrote as a person says it (spec 069), put right from what the space holds, only when
 * it can mean one thing: a link by the name of its entry, an id copied with a wrong character, a note
 * « moved » where it already is, moments before a date the entry has only one of.
 */
export async function settledOps(
  db: Database,
  account: Account,
  spaceId: string,
  structure: Structure,
  said: unknown[],
  reads: (typeId: string) => boolean,
): Promise<unknown[]> {
  type Shape = Pick<Structure['types'][number], 'id' | 'fields'>;
  // A collection as the list leaves it: made here, or given fields here.
  const shaped = new Map<string, Shape>(structure.types.map((t) => [t.id, t]));
  for (const op of said) {
    if (!isRaw(op)) continue;
    const id = op.op === 'type.create' ? op.id : op.op === 'type.update' ? op.type : undefined;
    const of = op.op === 'type.create' ? op.type : op.values;
    if (typeof id === 'string' && isRaw(of) && Array.isArray(of.fields))
      shaped.set(id, { id, fields: of.fields.filter(isRaw) as unknown as Shape['fields'] });
  }
  const typeOf = (id: unknown) => shaped.get(String(id));
  const made = new Set(said.flatMap((o) => (isRaw(o) && typeof o.id === 'string' ? [o.id] : [])));
  const near = async (id: unknown) =>
    typeof id === 'string' && ID.test(id) && !made.has(id)
      ? ((await nearEntry(db, account, spaceId, id)) ?? id)
      : id;
  // The ids first: the others of the list name what they move.
  const ops = linkedOps(
    structure.types,
    await Promise.all(
      said.map(async (op) =>
        isRaw(op) && (op.op === 'entry.move' || op.op === 'entry.update')
          ? { ...op, entry: await near(op.entry) }
          : op,
      ),
    ),
  );
  for (const op of ops) if (isRaw(op) && typeof op.id === 'string') made.add(op.id);
  const held = async (id: unknown) =>
    typeof id === 'string' && ID.test(id)
      ? (await entriesNow(db, account, spaceId, [id]))[0]
      : undefined;

  const linked = async (typeId: unknown, values: unknown): Promise<unknown> => {
    const type = typeOf(typeId);
    if (!type || !isRaw(values)) return values;
    const out: Raw = { ...values };
    for (const field of type.fields) {
      const said = out[field.key];
      if (field.kind !== 'link' || said == null) continue;
      // A collection made by this list holds nothing to be named yet.
      if (!structure.types.some((t) => t.id === field.target) || !reads(field.target)) continue;
      const one = async (v: unknown): Promise<unknown> => {
        if (typeof v !== 'string' || !v.trim()) return v;
        if (ID.test(v)) return near(v);
        const found = await entriesNamed(db, account, spaceId, field.target, [v]);
        return found.length === 1 ? found[0]!.id : v;
      };
      out[field.key] = Array.isArray(said) ? await Promise.all(said.map(one)) : await one(said);
    }
    return out;
  };

  /** A template says a link by its name as an entry does. */
  const shapes = async (id: unknown, of: unknown): Promise<unknown> =>
    isRaw(of) && Array.isArray(of.templates)
      ? {
          ...of,
          templates: await Promise.all(
            of.templates.map(async (t: unknown) =>
              isRaw(t) ? { ...t, values: await linked(id, t.values) } : t,
            ),
          ),
        }
      : of;

  const planned = async (routine: unknown): Promise<unknown> => {
    if (!isRaw(routine) || !isRaw(routine.when) || routine.when.kind !== 'moments') return routine;
    const { type, ...rest } = routine.when;
    const when: Raw = rest.entry ? rest : { ...rest, ...(type === undefined ? {} : { type }) };
    if (when.entry) when.entry = await near(when.entry);
    const counts =
      Array.isArray(when.moments) && when.moments.some((m) => isRaw(m) && 'before' in m);
    if (counts && !when.field) {
      const entry = await held(when.entry);
      const dates = (typeOf(entry?.typeId ?? when.type)?.fields ?? []).filter(
        (f) => f.kind === 'date' && (!entry || entry.values[f.key]),
      );
      if (dates.length === 1) when.field = dates[0]!.key;
    }
    return { ...routine, when };
  };

  const out: unknown[] = [];
  for (const op of ops) {
    if (!isRaw(op)) out.push(op);
    else if (op.op === 'routine.create') out.push({ ...op, routine: await planned(op.routine) });
    else if (op.op === 'type.create') out.push({ ...op, type: await shapes(op.id, op.type) });
    else if (op.op === 'type.update')
      out.push({
        ...op,
        ...(op.values === undefined ? {} : { values: await shapes(op.type, op.values) }),
      });
    else if (op.op === 'entry.create')
      out.push({ ...op, values: await linked(op.type, op.values) });
    else if (op.op === 'entry.update' || op.op === 'entry.move') {
      const { entry } = op;
      const now = await held(entry);
      const { type, ...rest } = op;
      const stays = op.op === 'entry.move' && now?.typeId === type;
      const values = await linked(op.op === 'entry.move' ? type : now?.typeId, op.values);
      out.push({
        ...rest,
        ...(stays ? { op: 'entry.update' } : type === undefined ? {} : { type }),
        entry,
        ...(op.values === undefined ? {} : { values }),
      });
    } else out.push(op);
  }
  return out;
}
