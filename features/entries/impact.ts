import { stepStart, rollupWhereProblem, whereEntries } from '@trame/contracts';
import type { Scoped } from '@trame/platform';
import {
  type Field as StructureField,
  isComputed,
  type Cv,
  rollup,
  cvOf,
  computeEntry,
} from '@trame/structure';
import { type Values, COMPUTED_HOW } from './domain.ts';
import {
  idsOf,
  type Impact,
  type EntryRow,
  ENTRY_COLUMNS,
  toEntry,
  stable,
  nameOf,
  type Entry,
} from './kept.ts';

/**
 * Whether a total of this entry reads that one: it points here, or to the same thing as here, and is
 * of the same period when one is asked (spec 070).
 */
function reached(
  from: Extract<StructureField, { kind: 'rollup' }>['from'],
  here: { id: string; values: Values },
  there: Values,
): boolean {
  const wanted = from.via ? idsOf(here.values[from.via]) : [here.id];
  if (!idsOf(there[from.link]).some((id) => wanted.includes(id))) return false;
  if (!from.during) return true;
  const { field, by, span } = from.during;
  const [theirs, ours] = [there[field], here.values[by]];
  return (
    typeof theirs === 'string' &&
    typeof ours === 'string' &&
    stepStart(theirs.slice(0, 10), span) === stepStart(ours.slice(0, 10), span)
  );
}
/** The most values one answer tells: beyond, it is a mass of entries, not an effect to read. */
const MAX_IMPACT = 8;
/** The most entries of one collection looked at when a total reads it without a direct link. */
export const MAX_WATCHED = 200;

const UUIDS = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;

/**
 * What a write changes elsewhere: the computed values of the entries it reaches, read before and
 * after `work`, nothing stored. `touched` is all that says what the write is about: its operations or
 * its effects, whose ids are those of the entries written and of those they point to.
 */
export async function withImpact<T>(
  c: Scoped,
  spaceId: string,
  touched: unknown[],
  work: () => Promise<T>,
): Promise<{ done: T; impact: Impact[] }> {
  const types = (
    await c.query<{ id: string; fields: StructureField[] }>(
      'select id, fields from types where space_id = $1',
      [spaceId],
    )
  ).rows;
  const counting = types.filter((t) => t.fields.some((f) => f.kind === 'rollup'));
  if (!counting.length) return { done: await work(), impact: [] };
  const said = new Set(JSON.stringify(touched).match(UUIDS) ?? []);
  const written = (
    await c.query<EntryRow>(
      `select ${ENTRY_COLUMNS} from entries where space_id = $1 and id = any($2::uuid[])`,
      [spaceId, [...said]],
    )
  ).rows;
  // An entry moved or deleted leaves the totals of what it pointed to.
  for (const row of written)
    for (const id of JSON.stringify(row.values).match(UUIDS) ?? []) said.add(id);
  const sources = new Set([...said, ...written.map((r) => r.type_id)]);
  // A total that follows a thing and a period has no link to say which entries: all are looked at.
  const watching = counting
    .filter((t) =>
      t.fields.some(
        (f) =>
          f.kind === 'rollup' &&
          f.from.via &&
          f.from.type !== undefined &&
          sources.has(f.from.type),
      ),
    )
    .map((t) => t.id);
  const read = async () =>
    withComputed(
      c,
      spaceId,
      (
        await c.query<EntryRow>(
          `select ${ENTRY_COLUMNS} from entries
           where space_id = $1 and deleted_at is null and (id = any($2::uuid[]) and type_id = any($3::uuid[])
             or id in (select id from entries where space_id = $1 and type_id = any($4::uuid[])
                       and deleted_at is null order by created_at desc limit ${MAX_WATCHED}))`,
          [spaceId, [...said], counting.map((t) => t.id), watching],
        )
      ).rows.map(toEntry),
    );
  const before = new Map((await read()).map((e) => [e.id, e]));
  const done = await work();
  const impact: Impact[] = [];
  if (before.size) {
    for (const now of await read()) {
      const was = before.get(now.id);
      if (!was) continue;
      const fields = types.find((t) => t.id === now.typeId)?.fields ?? [];
      const moved = fields.filter(
        (f) => isComputed(f) && stable(was.values[f.key]) !== stable(now.values[f.key]),
      );
      // A step on the way to a formula says nothing more than the formula.
      const last = moved.filter(
        (f) =>
          !moved.some(
            (g) => g.kind === 'formula' && g !== f && new RegExp(`\\b${f.key}\\b`).test(g.expr),
          ),
      );
      const told = last.some((f) => !counts(f)) ? last.filter((f) => !counts(f)) : last;
      for (const f of told)
        impact.push({
          entry: now.id,
          title: nameOf(now),
          typeId: now.typeId,
          field: f.key,
          before: was.values[f.key] ?? null,
          after: now.values[f.key] ?? null,
        });
    }
  }
  return { done, impact: impact.slice(0, MAX_IMPACT) };
}

const counts = (f: StructureField) => f.kind === 'rollup' && (f.op === 'count' || f.op === 'share');

/**
 * Adds each entry's computed values (spec 029): rollups over the entries its links point to or
 * that point to it, then formulas. Marked `computed`; nothing is written.
 */
export async function withComputed(c: Scoped, spaceId: string, entries: Entry[]): Promise<Entry[]> {
  if (!entries.length) return entries;
  const types = (
    await c.query<{ id: string; fields: StructureField[] }>(
      'select id, fields from types where space_id = $1',
      [spaceId],
    )
  ).rows;
  const fieldsOf = new Map(types.map((t) => [t.id, t.fields]));
  if (!entries.some((e) => fieldsOf.get(e.typeId)?.some(isComputed))) return entries;
  const forward = new Set<string>();
  const inverse = new Set<string>();
  for (const e of entries)
    for (const f of fieldsOf.get(e.typeId) ?? []) {
      if (f.kind !== 'rollup') continue;
      if (f.from.type) inverse.add(f.from.type);
      else for (const id of idsOf(e.values[f.from.link])) forward.add(id);
    }
  type Row = { id: string; type_id: string; values: Values };
  const linked = new Map<string, Row>();
  if (forward.size)
    for (const row of (
      await c.query<Row>(
        'select id, type_id, values from entries where id = any($1::uuid[]) and space_id = $2 and deleted_at is null',
        [[...forward], spaceId],
      )
    ).rows)
      linked.set(row.id, row);
  const pointing = new Map<string, Row[]>();
  if (inverse.size)
    for (const row of (
      await c.query<Row>(
        'select id, type_id, values from entries where space_id = $1 and type_id = any($2::uuid[]) and deleted_at is null',
        [spaceId, [...inverse]],
      )
    ).rows)
      pointing.set(row.type_id, [...(pointing.get(row.type_id) ?? []), row]);
  const today = new Date().toISOString().slice(0, 10);
  return entries.map((e) => {
    const fields = fieldsOf.get(e.typeId) ?? [];
    if (!fields.some(isComputed)) return e;
    const rollups: Record<string, Cv | undefined> = {};
    for (const f of fields) {
      if (f.kind !== 'rollup') continue;
      let rows: Row[];
      let sourceFields: StructureField[];
      if (f.from.type) {
        rows = (pointing.get(f.from.type) ?? []).filter((r) => reached(f.from, e, r.values));
        sourceFields = fieldsOf.get(f.from.type) ?? [];
      } else {
        rows = idsOf(e.values[f.from.link]).flatMap((id) => {
          const row = linked.get(id);
          return row ? [row] : [];
        });
        const link = fields.find((x) => x.key === f.from.link);
        sourceFields = link?.kind === 'link' ? (fieldsOf.get(link.target) ?? []) : [];
      }
      const all = rows.length;
      if (f.where?.rules.length) {
        // A condition that lost its field gives no value: counting everything would be false.
        if (rollupWhereProblem(sourceFields, f.where)) continue;
        rows = whereEntries(rows, sourceFields, f.where, today);
      }
      const of = sourceFields.find((x) => x.key === f.of);
      rollups[f.key] = rollup(
        f.op,
        rows.map((r) => (of ? cvOf(of, r.values[of.key]) : undefined)),
        of?.kind === 'money'
          ? { kind: 'money', currency: of.currency, rates: f.rates }
          : { kind: 'number' },
        all,
      );
    }
    const computed = computeEntry(fields, e.values, rollups, today);
    const provenance = { ...e.provenance };
    for (const key of Object.keys(computed)) provenance[key] = { how: COMPUTED_HOW };
    return { ...e, values: { ...e.values, ...computed } as Values, provenance };
  });
}
