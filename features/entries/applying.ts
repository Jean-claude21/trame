import { checkAppsIn } from '@trame/plans';
import { fillTemplate } from '@trame/contracts';
import { type Scoped, AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import {
  type Field as StructureField,
  type Type,
  createAppIn,
  updateAppIn,
  deleteAppIn,
  typeIn,
  createTypeIn,
  updateTypeIn,
  copyTypeIn,
  createViewIn,
  updateViewIn,
  deleteViewIn,
  createSkillIn,
  updateSkillIn,
  deleteSkillIn,
} from '@trame/structure';
import {
  createRoutineIn,
  routineState,
  updateRoutineIn,
  deleteRoutineIn,
  replanMomentsIn,
} from '@trame/routines';
import { createKeyIn, accessState, updateKeyIn } from '@trame/access';
import { addFileIn, versionFileIn, forgetFileIn } from '@trame/files';
import type { Operation } from './operations.ts';
import {
  templateProblem,
  prunedTemplates,
  mergeProvenance,
  type Effect,
  uniqueKey,
  withDefaults,
  confirmProvenance,
} from './domain.ts';
import { type EntryRow, ENTRY_COLUMNS } from './kept.ts';
import { typeOf, withPeople, merged, checkEntryValues, checkNewlyUnique } from './values.ts';

/** The collection quick captures land in, or a clear refusal when the space names none. */
async function captureIn(c: Scoped, spaceId: string): Promise<string> {
  const row = await c.query<{ capture_type_id: string | null }>(
    'select capture_type_id from spaces where id = $1',
    [spaceId],
  );
  const id = row.rows[0]?.capture_type_id;
  if (!id) throw new AppError('capture_not_set', 409);
  return id;
}

/**
 * The templates a structure change leaves (spec 037): those it gives are checked, naming what is
 * wrong; those already there forget what the new fields no longer take.
 */
function templatesFor(
  fields: StructureField[],
  given: { name: string; values: Record<string, unknown> }[] | undefined,
  kept: Type['templates'],
) {
  for (const template of given ?? []) {
    const problem = templateProblem(fields, template.values);
    if (problem)
      throw new AppError('template_value', 400, {
        key: problem.key,
        label: fields.find((f) => f.key === problem.key)?.label ?? problem.key,
        template: template.name,
      });
  }
  return given ? {} : { templates: prunedTemplates(fields, kept) };
}

/** Writes new values over one entry: the effect an update, or a create that matched, leaves. */
async function updateRow(
  c: Scoped,
  account: Account,
  spaceId: string,
  row: EntryRow,
  given: Record<string, unknown>,
  provenanceIn: Parameters<typeof mergeProvenance>[2],
): Promise<Effect> {
  const type = await typeOf(c, spaceId, row.type_id);
  const patch = await withPeople(c, account, spaceId, type, given);
  const values = merged(type, row.values, patch);
  await checkEntryValues(c, spaceId, type, values, { except: row.id, keys: Object.keys(patch) });
  const provenance = mergeProvenance(row.provenance, patch, provenanceIn);
  await c.query(
    'update entries set values = $2, provenance = $3, version = version + 1, updated_at = now() where id = $1',
    [row.id, values, provenance],
  );
  return {
    kind: 'entry.updated',
    id: row.id,
    before: { values: row.values, provenance: row.provenance },
    after: { values, provenance },
  };
}

/**
 * The entry that already holds this value in a unique text field (spec 030), or null. The field
 * must be a unique text, and the value must be given: otherwise the write is refused.
 */
async function twinOf(
  c: Scoped,
  spaceId: string,
  type: Type,
  key: string,
  patch: Record<string, unknown>,
): Promise<EntryRow | null> {
  const field = type.fields.find((f) => f.key === key);
  if (!field || field.kind !== 'text' || !field.unique)
    throw new AppError('match_not_unique', 400, { key });
  const value = patch[key];
  if (typeof value !== 'string' || !value.trim())
    throw new AppError('match_value_missing', 400, { key });
  return (
    (
      await c.query<EntryRow>(
        `select ${ENTRY_COLUMNS} from entries where space_id = $1 and type_id = $2
         and deleted_at is null and lower(trim(values ->> $3)) = $4 limit 1 for update`,
        [spaceId, type.id, key, uniqueKey(value)],
      )
    ).rows[0] ?? null
  );
}

async function applyOp(
  c: Scoped,
  account: Account,
  spaceId: string,
  changeId: string,
  op: Operation,
): Promise<Effect> {
  switch (op.op) {
    case 'entry.create': {
      const type = await typeOf(c, spaceId, op.type ?? (await captureIn(c, spaceId)));
      const today = op.today ?? new Date().toISOString().slice(0, 10);
      const template = type.templates.find((t) => t.key === op.template);
      if (op.template !== undefined && !template)
        throw new AppError('template_not_found', 404, { template: op.template });
      const given = {
        ...(template
          ? fillTemplate(type.fields, template.values, { today, locale: account.locale })
          : {}),
        ...op.values,
      };
      const twin = op.match ? await twinOf(c, spaceId, type, op.match, given) : null;
      if (twin) return updateRow(c, account, spaceId, twin, op.values, op.provenance);
      const start = withDefaults(type.fields, given, today);
      const values = merged(type, {}, await withPeople(c, account, spaceId, type, start), true);
      await checkEntryValues(c, spaceId, type, values);
      // A value Trame started with, or a template gave, comes from nobody: it has no source.
      const provenance = mergeProvenance({}, op.values, op.provenance);
      const row = (
        await c.query<{ id: string }>(
          `insert into entries (id, space_id, type_id, values, provenance, created_by)
           values (coalesce($6::uuid, gen_random_uuid()), $1, $2, $3, $4, $5)
           on conflict (id) do nothing returning id`,
          [spaceId, type.id, values, provenance, changeId, op.id ?? null],
        )
      ).rows[0];
      if (!row) throw new AppError('invalid_change', 400, { path: 'id' });
      return { kind: 'entry.created', id: row.id, after: { values, provenance } };
    }
    case 'entry.update': {
      const row = (
        await c.query<EntryRow>(
          `select ${ENTRY_COLUMNS} from entries where id = $1 and space_id = $2 and deleted_at is null for update`,
          [op.entry, spaceId],
        )
      ).rows[0];
      if (!row) throw new AppError('entry_not_found', 404);
      return updateRow(c, account, spaceId, row, op.values, op.provenance);
    }
    case 'entry.confirm': {
      const row = (
        await c.query<EntryRow>(
          `select ${ENTRY_COLUMNS} from entries where id = $1 and space_id = $2 and deleted_at is null for update`,
          [op.entry, spaceId],
        )
      ).rows[0];
      if (!row) throw new AppError('entry_not_found', 404);
      const provenance = confirmProvenance(row.provenance, row.values, op.keys);
      if (!provenance) throw new AppError('nothing_to_confirm', 400, { keys: op.keys });
      await c.query(
        'update entries set provenance = $2, version = version + 1, updated_at = now() where id = $1',
        [row.id, provenance],
      );
      return {
        kind: 'entry.updated',
        id: row.id,
        before: { values: row.values, provenance: row.provenance },
        after: { values: row.values, provenance },
      };
    }
    case 'entry.delete': {
      const row = (
        await c.query<EntryRow>(
          `update entries set deleted_at = now(), version = version + 1, updated_at = now() where id = $1 and space_id = $2 and deleted_at is null returning ${ENTRY_COLUMNS}`,
          [op.entry, spaceId],
        )
      ).rows[0];
      if (!row) throw new AppError('entry_not_found', 404);
      return {
        kind: 'entry.deleted',
        id: op.entry,
        before: { values: row.values, provenance: row.provenance },
      };
    }
    case 'entry.move': {
      const row = (
        await c.query<EntryRow>(
          `select ${ENTRY_COLUMNS} from entries where id = $1 and space_id = $2 and deleted_at is null for update`,
          [op.entry, spaceId],
        )
      ).rows[0];
      if (!row) throw new AppError('entry_not_found', 404);
      const type = await typeOf(c, spaceId, op.type);
      if (type.id === row.type_id) throw new AppError('entry_same_collection', 409);
      const patch = await withPeople(c, account, spaceId, type, op.values);
      const values = merged(type, {}, patch, true);
      await checkEntryValues(c, spaceId, type, values, {
        except: row.id,
        keys: Object.keys(patch),
      });
      const provenance = mergeProvenance({}, op.values, op.provenance);
      await c.query(
        'update entries set type_id = $2, values = $3, provenance = $4, version = version + 1, updated_at = now() where id = $1',
        [row.id, type.id, values, provenance],
      );
      return {
        kind: 'entry.moved',
        id: row.id,
        from: row.type_id,
        to: type.id,
        before: { values: row.values, provenance: row.provenance },
        after: { values, provenance },
      };
    }
    case 'app.create':
      return {
        kind: 'app.created',
        id: (await createAppIn(c, account, spaceId, op.app, op.id)).id,
      };
    case 'app.update': {
      const { before, after } = await updateAppIn(c, account, spaceId, op.app, op.values);
      return { kind: 'app.updated', id: op.app, before, after };
    }
    case 'app.delete':
      return {
        kind: 'app.deleted',
        id: op.app,
        before: await deleteAppIn(c, account, spaceId, op.app),
      };
    case 'type.create': {
      const before =
        op.decision && 'use' in op.decision ? await typeIn(c, spaceId, op.decision.use) : null;
      templatesFor(op.type.fields, op.type.templates, []);
      const result = await createTypeIn(c, account, spaceId, op.type, op.decision, op.id);
      if ('aliased' in result)
        return { kind: 'type.aliased', id: result.aliased.id, before, after: result.aliased };
      return { kind: 'type.created', id: result.created.id };
    }
    case 'type.update': {
      const current = await typeOf(c, spaceId, op.type);
      const { before, after } = await updateTypeIn(c, account, spaceId, op.type, {
        ...op.values,
        ...templatesFor(op.values.fields ?? current.fields, op.values.templates, current.templates),
      });
      await checkNewlyUnique(c, before, after);
      return { kind: 'type.updated', id: op.type, before, after };
    }
    case 'type.copy':
      return {
        kind: 'type.created',
        id: (await copyTypeIn(c, account, spaceId, op.type, op.name)).id,
      };
    case 'view.create':
      return {
        kind: 'view.created',
        id: (await createViewIn(c, account, spaceId, op.view, op.id)).id,
      };
    case 'view.update': {
      const { before, after } = await updateViewIn(c, account, spaceId, op.view, op.values);
      return { kind: 'view.updated', id: op.view, before, after };
    }
    case 'view.delete':
      return {
        kind: 'view.deleted',
        id: op.view,
        before: await deleteViewIn(c, account, spaceId, op.view),
      };
    case 'skill.create':
      return { kind: 'skill.created', id: (await createSkillIn(c, account, spaceId, op.skill)).id };
    case 'skill.update': {
      const { before, after } = await updateSkillIn(c, account, spaceId, op.skill, op.values);
      return { kind: 'skill.updated', id: op.skill, before, after };
    }
    case 'skill.delete':
      return {
        kind: 'skill.deleted',
        id: op.skill,
        before: await deleteSkillIn(c, account, spaceId, op.skill),
      };
    case 'routine.create': {
      const author = (
        await c.query<{ account_id: string | null }>(
          'select account_id from changes where id = $1',
          [changeId],
        )
      ).rows[0]?.account_id;
      const routine = await createRoutineIn(c, account, spaceId, author ?? account.id, op.routine);
      return { kind: 'routine.created', id: routine.id, after: routineState(routine) };
    }
    case 'routine.update': {
      const { before, after } = await updateRoutineIn(c, account, spaceId, op.routine, op.values);
      return { kind: 'routine.updated', id: op.routine, before, after };
    }
    case 'routine.delete':
      return {
        kind: 'routine.deleted',
        id: op.routine,
        before: await deleteRoutineIn(c, account, spaceId, op.routine),
      };
    case 'access.create': {
      const key = await createKeyIn(c, account, spaceId, op.access, {
        hash: op.keyHash,
        tail: op.keyTail,
      });
      return { kind: 'access.created', id: key.id, after: accessState(key) };
    }
    case 'access.update':
    case 'access.revoke': {
      const { before, after } =
        op.op === 'access.revoke'
          ? await updateKeyIn(c, account, spaceId, op.access, {}, true)
          : await updateKeyIn(c, account, spaceId, op.access, op.values);
      return { kind: 'access.updated', id: op.access, before, after };
    }
    case 'file.add':
      return { kind: 'file.added', id: await addFileIn(c, spaceId, op.upload) };
    case 'file.version': {
      const { before, after } = await versionFileIn(c, spaceId, op.file, op.upload);
      return { kind: 'file.versioned', id: op.file, before, after };
    }
    case 'file.forget':
      await forgetFileIn(c, spaceId, op.file);
      return { kind: 'file.forgotten', id: op.file };
  }
}

/** Runs a batch in the caller's transaction; an error names the failing operation. */
export async function applyOps(
  c: Scoped,
  account: Account,
  spaceId: string,
  changeId: string,
  ops: Operation[],
): Promise<Effect[]> {
  const effects: Effect[] = [];
  for (const [index, op] of ops.entries()) {
    try {
      effects.push(await applyOp(c, account, spaceId, changeId, resolveEarlier(op, effects)));
    } catch (error) {
      if (error instanceof AppError)
        throw new AppError(error.code, error.status, { ...error.details, op: index });
      throw error;
    }
  }
  if (ops.some((op) => op.op === 'app.create')) await checkAppsIn(c, spaceId);
  await followDates(c, spaceId, effects);
  return effects;
}

/** Reminders that count from the dates of the entries touched are planned again (spec 047). */
export const followDates = (c: Scoped, spaceId: string, effects: Effect[]) =>
  replanMomentsIn(
    c,
    spaceId,
    effects.flatMap((e) => (e.kind.startsWith('entry.') ? [e.id] : [])),
    effects.flatMap((e) => (e.kind === 'entry.moved' ? [e.from, e.to] : [])),
  );

/** Replaces a reference to an earlier operation of the batch by the id it created. */
function resolveEarlier(op: Operation, effects: Effect[]): Operation {
  const created = (index: number, kinds: Effect['kind'][]) => {
    const effect = effects[index];
    if (!effect || !kinds.includes(effect.kind))
      throw new AppError('invalid_change', 400, { earlier: index });
    return effect.id;
  };
  if (op.op === 'type.create' && op.appOp !== undefined)
    return { ...op, type: { ...op.type, appId: created(op.appOp, ['app.created']) } };
  if (op.op === 'view.create' && op.appOp !== undefined)
    return { ...op, view: { ...op.view, appId: created(op.appOp, ['app.created']) } };
  const withFiles = (values: Record<string, unknown>) => filesFromEarlier(values, created);
  if (op.op === 'entry.create')
    return {
      ...op,
      values: withFiles(op.values),
      ...(op.typeOp !== undefined
        ? { type: created(op.typeOp, ['type.created', 'type.aliased']) }
        : {}),
    };
  if (op.op === 'entry.update') return { ...op, values: withFiles(op.values) };
  if (op.op === 'entry.move')
    return {
      ...op,
      values: withFiles(op.values),
      ...(op.typeOp !== undefined
        ? { type: created(op.typeOp, ['type.created', 'type.aliased']) }
        : {}),
    };
  return op;
}

/** In file fields, `{ fileOp: n, role }` names the file added by operation n of the batch. */
function filesFromEarlier(
  values: Record<string, unknown>,
  created: (index: number, kinds: Effect['kind'][]) => string,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    out[key] = Array.isArray(value)
      ? value.map((item: unknown) => {
          if (!item || typeof item !== 'object' || !('fileOp' in item)) return item;
          const { fileOp, ...rest } = item as { fileOp: unknown; role?: unknown };
          if (typeof fileOp !== 'number') throw new AppError('invalid_change', 400, { key });
          return { ...rest, file: created(fileOp, ['file.added']) };
        })
      : value;
  }
  return out;
}
