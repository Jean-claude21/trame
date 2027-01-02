import { type Scoped, AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { peopleIn } from '@trame/spaces';
import { type Type, typeIn } from '@trame/structure';
import { liveFilesIn } from '@trame/files';
import {
  type Values,
  personTargets,
  linkTargets,
  fileTargets,
  uniqueKey,
  mergeValues,
  namePeople,
} from './domain.ts';

export async function checkEntryValues(
  c: Scoped,
  spaceId: string,
  type: Type,
  values: Values,
  /** The entry changed, and the keys written: what it held before is not checked again. */
  edit?: { except: string; keys: string[] },
) {
  const written = edit
    ? Object.fromEntries(Object.entries(values).filter(([k]) => edit.keys.includes(k)))
    : values;
  const people = personTargets(type.fields, written);
  if (people.length) {
    const members = new Set((await peopleIn(c, spaceId)).map((p) => p.id));
    for (const { key, ids } of people)
      if (!ids.every((id) => members.has(id)))
        throw new AppError('value_person_invalid', 400, {
          key,
          label: type.fields.find((f) => f.key === key)?.label,
        });
  }
  for (const link of linkTargets(type.fields, written)) {
    const found = await c.query<{ n: string }>(
      'select count(*) as n from entries where id = any($1) and space_id = $2 and type_id = $3 and deleted_at is null',
      [link.ids, spaceId, link.target],
    );
    if (Number(found.rows[0]!.n) !== link.ids.length)
      throw new AppError('value_link_invalid', 400, { key: link.key });
  }
  if (edit) await checkNoLoop(c, spaceId, type, written, edit.except);
  const files = [...new Set(fileTargets(type.fields, written))];
  if (files.length && (await liveFilesIn(c, spaceId, files)).size !== files.length)
    throw new AppError('value_file_invalid', 400);
  for (const field of type.fields) {
    if (field.kind !== 'text' || !field.unique || typeof values[field.key] !== 'string') continue;
    const twin = await c.query(
      `select 1 from entries where space_id = $1 and type_id = $2 and deleted_at is null
       and id is distinct from $3 and lower(trim(values ->> $4)) = $5 limit 1`,
      [spaceId, type.id, edit?.except ?? null, field.key, uniqueKey(values[field.key] as string)],
    );
    if (twin.rowCount)
      throw new AppError('value_not_unique', 409, { key: field.key, label: field.label });
  }
}

/**
 * In a tree (spec 045), an entry is held neither by itself nor by what it holds. Other links may turn
 * back on themselves: two people may be friends.
 */
async function checkNoLoop(c: Scoped, spaceId: string, type: Type, written: Values, id: string) {
  for (const field of type.fields) {
    const above = written[field.key];
    if (field.kind !== 'link' || field.target !== type.id || typeof above !== 'string') continue;
    const loop = await c.query(
      `with recursive up as (
         select $4::text as id
         union
         select e.values ->> $3 from up join entries e on e.id::text = up.id and e.space_id = $1
          where e.values ->> $3 is not null
       )
       select 1 from up where id = $5 and exists (
         select 1 from views where space_id = $1 and layout -> 'tree' ->> 'type' = $2
           and layout -> 'tree' ->> 'link' = $3)`,
      [spaceId, type.id, field.key, above, id],
    );
    if (loop.rowCount)
      throw new AppError('value_link_loop', 400, { key: field.key, label: field.label });
  }
}

/** A field made unique must not hold the same value twice already (spec 035): it says which. */
export async function checkNewlyUnique(c: Scoped, before: Type, after: Type) {
  const unique = (type: Type, key: string) =>
    type.fields.some((f) => f.key === key && f.kind === 'text' && f.unique);
  for (const field of after.fields) {
    if (!unique(after, field.key) || unique(before, field.key)) continue;
    const twin = await c.query<{ value: string }>(
      `select min(values ->> $2) as value from entries where type_id = $1 and deleted_at is null
       and jsonb_typeof(values -> $2) = 'string'
       group by lower(trim(values ->> $2)) having count(*) > 1 limit 1`,
      [after.id, field.key],
    );
    if (twin.rows[0])
      throw new AppError('field_has_twins', 409, {
        key: field.key,
        label: field.label,
        value: twin.rows[0].value.slice(0, 80),
      });
  }
}

export async function typeOf(
  c: Scoped,
  spaceId: string,
  typeId: string | undefined,
): Promise<Type> {
  if (!typeId) throw new AppError('invalid_change', 400, { key: 'type' });
  const type = await typeIn(c, spaceId, typeId);
  if (!type) throw new AppError('type_not_found', 404);
  return type;
}

export function merged(
  type: Type,
  current: Values,
  patch: Record<string, unknown>,
  creating = false,
): Values {
  const result = mergeValues(type.fields, current, patch, creating);
  if ('problem' in result)
    throw new AppError(`value_${result.problem.code}`, 400, {
      ...result.problem,
      label: type.fields.find((f) => f.key === result.problem.key)?.label,
    });
  return result.values;
}

/** The person fields of a write, with « me » and e-mails turned into members. */
export async function withPeople(
  c: Scoped,
  account: Account,
  spaceId: string,
  type: Type,
  values: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  return personTargets(type.fields, values).length
    ? namePeople(type.fields, values, await peopleIn(c, spaceId), account.id)
    : values;
}
