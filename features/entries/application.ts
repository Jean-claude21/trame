import { checkAppsIn } from '@trame/plans';
import {
  entryName,
  fillTemplate,
  rollupWhereProblem,
  stepStart,
  whereEntries,
} from '@trame/contracts';
import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Scoped,
} from '@trame/platform';
import type { z } from 'zod';
import { accountIn, type Account } from '@trame/accounts';
import { can, memberRoleIn, peopleIn, requireRole } from '@trame/spaces';
import {
  createAppIn,
  deleteAppIn,
  restoreAppIn,
  type RemovedApp,
  copyTypeIn,
  createTypeIn,
  deleteTypeIn,
  restoreTypeIn,
  typeIn,
  updateAppIn,
  updateTypeIn,
  type Type,
  createViewIn,
  createSkillIn,
  deleteSkillIn,
  restoreSkillIn,
  skillIn,
  updateSkillIn,
  type Skill,
  deleteViewIn,
  restoreViewIn,
  updateViewIn,
  viewIn,
  type View,
  computeEntry,
  cvOf,
  isComputed,
  rollup,
  type Cv,
  type Field as StructureField,
} from '@trame/structure';
import {
  byService,
  isPressed,
  type RoutineState,
  createRoutineIn,
  deleteRoutineIn,
  restoreRoutineIn,
  replanMomentsIn,
  routineIn,
  routineState,
  updateRoutineIn,
  type Routine,
} from '@trame/routines';
import { accessState, createKeyIn, keyIn, updateKeyIn } from '@trame/access';
import {
  addFileIn,
  fileUsesIn,
  fileNamesIn,
  forgetFileIn,
  liveFilesIn,
  restoreFileStateIn,
  searchFilesIn,
  unforgetFileIn,
  uploadNamesIn,
  versionFileIn,
  type FileHit,
  type FileState,
} from '@trame/files';
import { ChangeInput, type Operation } from './operations.ts';
import {
  COMPUTED_HOW,
  fileTargets,
  linkTargets,
  mergeProvenance,
  confirmProvenance,
  mergeValues,
  namePeople,
  personTargets,
  prunedTemplates,
  templateProblem,
  searchWords,
  CHANGE_SOURCES,
  type ChangeSource,
  uniqueKey,
  withDefaults,
  type ChangeState,
  type Effect,
  type Provenance,
  type Values,
} from './domain.ts';

export interface Change {
  id: string;
  state: ChangeState;
  createdAt: Date;
  actor: string;
  access: string | null;
  via: string;
  said: string;
  ops: Operation[];
  effects: Effect[];
  decidedAt: Date | null;
  undoneAt: Date | null;
  /** What it changed elsewhere, told by the write itself and never kept (spec 070). */
  impact?: Impact[];
}

export interface Entry {
  id: string;
  typeId: string;
  values: Values;
  /** A computed value (spec 029) is marked `computed`; the others say where they come from. */
  provenance: Record<
    string,
    Provenance | { how: typeof COMPUTED_HOW; from?: undefined; quote?: undefined }
  >;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}

type ChangeRow = {
  id: string;
  state: ChangeState;
  created_at: Date;
  actor: string;
  access: string | null;
  via: string;
  said: string;
  ops: Operation[];
  effects: Effect[];
  decided_at: Date | null;
  undone_at: Date | null;
};
const CHANGE_COLUMNS =
  'id, state, created_at, actor, access, via, said, ops, effects, decided_at, undone_at';
const toChange = (r: ChangeRow): Change => ({
  id: r.id,
  state: r.state,
  createdAt: r.created_at,
  actor: r.actor,
  access: r.access,
  via: r.via,
  said: r.said,
  ops: r.ops,
  effects: r.effects,
  decidedAt: r.decided_at,
  undoneAt: r.undone_at,
});

type EntryRow = {
  id: string;
  type_id: string;
  values: Values;
  provenance: Record<string, Provenance>;
  created_at: Date;
  updated_at: Date;
  version: number;
  deleted_at?: Date | null;
};
const ENTRY_COLUMNS =
  'id, type_id, values, provenance, created_at, updated_at, version, deleted_at';
const toEntry = (r: EntryRow): Entry => ({
  id: r.id,
  typeId: r.type_id,
  values: r.values,
  provenance: r.provenance,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  version: r.version,
});

/** JSON with sorted keys: two values compare equal whatever order the database gave the keys. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${stable((value as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

async function journal(
  c: Scoped,
  account: Account,
  kind: string,
  change: string,
  data: Record<string, unknown>,
) {
  await recordJournal(c, {
    accountId: account.id,
    actor: account.email,
    kind,
    subject: change,
    data,
  });
}

async function checkEntryValues(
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
async function checkNewlyUnique(c: Scoped, before: Type, after: Type) {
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

async function typeOf(c: Scoped, spaceId: string, typeId: string | undefined): Promise<Type> {
  if (!typeId) throw new AppError('invalid_change', 400, { key: 'type' });
  const type = await typeIn(c, spaceId, typeId);
  if (!type) throw new AppError('type_not_found', 404);
  return type;
}

function merged(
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
async function withPeople(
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
async function applyOps(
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
const followDates = (c: Scoped, spaceId: string, effects: Effect[]) =>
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

const changed = (what: string, id: string) => new AppError('changed_since', 409, { what, id });

async function undoEffect(
  c: Scoped,
  account: Account,
  spaceId: string,
  effect: Effect,
): Promise<void> {
  switch (effect.kind) {
    case 'entry.created':
    case 'entry.updated':
    case 'entry.deleted': {
      const row = (
        await c.query<EntryRow>(
          `select ${ENTRY_COLUMNS} from entries where id = $1 and space_id = $2 for update`,
          [effect.id, spaceId],
        )
      ).rows[0];
      // The entry must be as this Change left it: same content, and live unless it deleted it.
      const expected = effect.kind === 'entry.deleted' ? effect.before : effect.after;
      const live = row?.deleted_at == null;
      if (
        !row ||
        live !== (effect.kind !== 'entry.deleted') ||
        stable({ values: row.values, provenance: row.provenance }) !== stable(expected)
      ) {
        throw changed('entry', effect.id);
      }
      if (effect.kind === 'entry.created') {
        await c.query(
          'update entries set deleted_at = now(), version = version + 1, updated_at = now() where id = $1',
          [effect.id],
        );
      } else if (effect.kind === 'entry.deleted') {
        await c.query(
          'update entries set deleted_at = null, version = version + 1, updated_at = now() where id = $1',
          [effect.id],
        );
      } else {
        await c.query(
          'update entries set values = $2, provenance = $3, version = version + 1, updated_at = now() where id = $1',
          [effect.id, effect.before.values, effect.before.provenance],
        );
      }
      return;
    }
    case 'entry.moved': {
      const row = (
        await c.query<EntryRow>(
          `select ${ENTRY_COLUMNS} from entries where id = $1 and space_id = $2 for update`,
          [effect.id, spaceId],
        )
      ).rows[0];
      if (
        !row ||
        row.deleted_at != null ||
        row.type_id !== effect.to ||
        stable({ values: row.values, provenance: row.provenance }) !== stable(effect.after)
      )
        throw changed('entry', effect.id);
      await c.query(
        'update entries set type_id = $2, values = $3, provenance = $4, version = version + 1, updated_at = now() where id = $1',
        [effect.id, effect.from, effect.before.values, effect.before.provenance],
      );
      return;
    }
    case 'app.created': {
      const used = await c.query(
        'select 1 from types where app_id = $1 union all select 1 from views where app_id = $1 limit 1',
        [effect.id],
      );
      if (used.rowCount) throw changed('app', effect.id);
      await c.query('delete from apps where id = $1 and space_id = $2', [effect.id, spaceId]);
      await recordJournal(c, {
        accountId: account.id,
        actor: account.email,
        kind: 'structure.app_deleted',
        subject: effect.id,
        data: { space: spaceId },
      });
      return;
    }
    case 'app.updated': {
      const now = (
        await c.query(
          'select id, name, description, hue, icon from apps where id = $1 for update',
          [effect.id],
        )
      ).rows[0];
      // A change kept from before topics had a picture says nothing of it.
      const was = { icon: null, ...(effect.after as object) };
      if (!now || stable(now) !== stable(was)) throw changed('app', effect.id);
      const before = effect.before as {
        name: string;
        description: string;
        hue: number;
        icon?: string | null;
      };
      await c.query(
        'update apps set name = $2, description = $3, hue = $4, icon = $5 where id = $1',
        [effect.id, before.name, before.description, before.hue, before.icon ?? null],
      );
      return;
    }
    case 'app.deleted': {
      const was = effect.before as RemovedApp;
      const there = await c.query('select 1 from apps where id = $1', [effect.id]);
      if (there.rowCount) throw changed('app', effect.id);
      await restoreAppIn(c, account, spaceId, was);
      return;
    }
    case 'type.created': {
      const live = await c.query(
        'select 1 from entries where type_id = $1 and deleted_at is null limit 1',
        [effect.id],
      );
      if (live.rowCount) throw changed('type', effect.id);
      await deleteTypeIn(c, account, spaceId, effect.id);
      return;
    }
    case 'type.aliased':
    case 'type.updated': {
      const now = await typeIn(c, spaceId, effect.id);
      // A change made before the rules went away (specs 033, 034) still carries them; one made
      // before templates (spec 037) has none.
      const after = {
        ...(effect.after as Type),
        templates: (effect.after as Partial<Type>).templates ?? [],
        rules: undefined,
      };
      if (!now || stable(now) !== stable(after)) throw changed('type', effect.id);
      await restoreTypeIn(c, account, spaceId, effect.before as Type);
      return;
    }
    case 'view.created':
      await deleteViewIn(c, account, spaceId, effect.id).catch(() => {
        throw changed('view', effect.id);
      });
      return;
    case 'view.updated': {
      const now = await viewIn(c, spaceId, effect.id);
      if (!now || stable(now) !== stable(currentView(effect.after as View)))
        throw changed('view', effect.id);
      const before = currentView(effect.before as View);
      const back = {
        name: before.name,
        kind: before.kind,
        filter: before.filter ?? {},
        tables: before.tables,
        mode: before.mode,
        layout: before.layout,
        pinned: before.pinned ?? false,
      };
      await updateViewIn(c, account, spaceId, effect.id, back, true);
      return;
    }
    case 'view.deleted': {
      if (await viewIn(c, spaceId, effect.id)) throw changed('view', effect.id);
      await restoreViewIn(c, account, spaceId, currentView(effect.before as View));
      return;
    }
    case 'skill.created':
      await deleteSkillIn(c, account, spaceId, effect.id).catch(() => {
        throw changed('skill', effect.id);
      });
      return;
    case 'skill.updated': {
      const now = await skillIn(c, spaceId, effect.id);
      const after = effect.after as Skill;
      if (!now || now.updatedAt !== after.updatedAt) throw changed('skill', effect.id);
      const before = effect.before as Skill;
      await updateSkillIn(c, account, spaceId, effect.id, {
        name: before.name,
        description: before.description,
        body: before.body,
        category: before.category ?? '',
      });
      return;
    }
    case 'skill.deleted': {
      if (await skillIn(c, spaceId, effect.id)) throw changed('skill', effect.id);
      await restoreSkillIn(c, account, spaceId, effect.before as Skill);
      return;
    }
    case 'routine.created': {
      const now = await routineIn(c, spaceId, effect.id);
      if (!now || stable(routineState(now)) !== stable(effect.after))
        throw changed('routine', effect.id);
      await deleteRoutineIn(c, account, spaceId, effect.id);
      return;
    }
    case 'routine.updated': {
      const now = await routineIn(c, spaceId, effect.id);
      if (!now || stable(routineState(now)) !== stable(effect.after))
        throw changed('routine', effect.id);
      await updateRoutineIn(c, account, spaceId, effect.id, effect.before);
      return;
    }
    case 'routine.deleted': {
      if (await routineIn(c, spaceId, effect.id)) throw changed('routine', effect.id);
      await restoreRoutineIn(c, account, spaceId, effect.before as Routine);
      return;
    }
    case 'access.created': {
      const now = await keyIn(c, spaceId, effect.id);
      if (!now || stable(accessState(now)) !== stable(effect.after))
        throw changed('access', effect.id);
      await updateKeyIn(c, account, spaceId, effect.id, {}, true);
      return;
    }
    case 'access.updated': {
      const now = await keyIn(c, spaceId, effect.id);
      if (!now || stable(accessState(now)) !== stable(effect.after))
        throw changed('access', effect.id);
      const { revoked, ...values } = effect.before as { revoked: boolean } & Record<
        string,
        unknown
      >;
      await updateKeyIn(c, account, spaceId, effect.id, values, revoked);
      return;
    }
    case 'file.added': {
      // Entries changed later still use it: undo those first.
      if ((await fileUsesIn(c, spaceId, effect.id)).length) throw changed('file', effect.id);
      await forgetFileIn(c, spaceId, effect.id).catch(() => {
        throw changed('file', effect.id);
      });
      return;
    }
    case 'file.versioned':
      await restoreFileStateIn(
        c,
        spaceId,
        effect.id,
        effect.after as FileState,
        effect.before as FileState,
      ).catch(() => {
        throw changed('file', effect.id);
      });
      return;
    case 'file.forgotten':
      await unforgetFileIn(c, spaceId, effect.id).catch(() => {
        throw changed('file', effect.id);
      });
      return;
  }
}

async function lockedChange(
  c: Scoped,
  spaceId: string,
  changeId: string,
): Promise<ChangeRow & { account_id: string | null }> {
  const row = (
    await c.query<ChangeRow & { account_id: string | null }>(
      `select ${CHANGE_COLUMNS}, account_id from changes where id = $1 and space_id = $2 for update`,
      [changeId, spaceId],
    )
  ).rows[0];
  if (!row) throw new AppError('change_not_found', 404);
  return row;
}

/** Told once a write is kept, with its space and who wrote (spec 050: the agenda follows). */
type Follower = (space: string, accountId: string) => void;
const listeners = new Set<Follower>();
export function onWrite(then: Follower): () => void {
  listeners.add(then);
  return () => listeners.delete(then);
}
function told(change: Change, space: string, accountId: string): Change {
  if (change.state !== 'proposed') for (const tell of listeners) tell(space, accountId);
  return change;
}

/**
 * The single pipe: every write of a space. With the right to apply, the batch applies now (unless
 * a proposal is asked); with the right to propose, it is checked in full, then waits for approval.
 */
export async function submitChange(
  db: Database,
  account: Account,
  spaceId: string,
  input: unknown,
  /** `guest`: not a member, and already checked to write only the part shared with them (spec 086). */
  options: { internal?: boolean; guest?: boolean; unit?: string | undefined } = {},
): Promise<Change> {
  const role = options.guest ? 'edit' : await requireRole(db, account.id, spaceId, 'propose');
  const parsed = ChangeInput.safeParse(input);
  if (!parsed.success) {
    throw new AppError('invalid_change', 400, {
      path: parsed.error.issues[0]?.path.map(String).join('.') ?? '',
    });
  }
  const change = parsed.data;
  // Keys are given from their own routes, which make them (spec 016).
  const accessOp = change.ops.findIndex((op) => op.op.startsWith('access.'));
  if (accessOp >= 0 && !options.internal)
    throw new AppError('invalid_change', 400, { path: `ops.${accessOp}.op` });
  if (accessOp >= 0 && !can(role, 'apply')) throw new AppError('forbidden', 403);
  // What will use the person's services by itself waits for their own yes, whoever writes it (spec 092).
  const applyNow =
    can(role, 'apply') &&
    !change.propose &&
    (change.via === 'console' || !(await usesServices(db, spaceId, change.ops)));
  return told(
    await withSystem(db, async (c) => {
      const made = await writeChange(c, account, spaceId, change, applyNow);
      // The step of a work that wrote it (spec 104).
      if (options.unit)
        await c.query('update changes set unit_id = $2 where id = $1', [made.id, options.unit]);
      return made;
    }),
    spaceId,
    account.id,
  );
}

/** Whether an operation sets, or changes, a routine that uses the person's services. */
async function usesServices(db: Database, spaceId: string, ops: Operation[]): Promise<boolean> {
  // One made of rules does nothing when made: it is its start that waits for a yes (spec 104). A button
  // works as soon as it is there (spec 111).
  const acts = (what: { kind: string }) => byService(what) && what.kind !== 'rule';
  const button = ({ when, what, paused }: RoutineState) =>
    what.kind === 'rule' && isPressed(when) && !paused;
  if (
    ops.some((op) => op.op === 'routine.create' && (acts(op.routine.what) || button(op.routine as RoutineState))) // prettier-ignore
  )
    return true;
  const changed = ops.flatMap((op) =>
    // Stopping one is never held back.
    op.op === 'routine.update' && Object.keys(op.values).some((key) => key !== 'paused')
      ? [op.routine]
      : [],
  );
  const started = ops.flatMap((op) =>
    op.op === 'routine.update' && op.values.paused !== true ? [op.routine] : [],
  );
  if (!changed.length && !started.length) return false;
  if (ops.some((op) => op.op === 'routine.update' && op.values.what && acts(op.values.what)))
    return true;
  const rows = await withSystem(db, (c) =>
    c.query(
      `select 1 from routines where space_id = $1
         and ((id = any($2::uuid[]) and action->>'kind' in ('bring', 'act'))
           or (id = any($3::uuid[]) and action->>'kind' = 'rule'))`,
      [spaceId, changed, started],
    ),
  );
  return Boolean(rows.rowCount);
}

/** Holds the space's writes until the transaction ends: one Change at a time. */
export const lockChanges = (c: Scoped, spaceId: string) =>
  c.query('select pg_advisory_xact_lock(hashtext($1))', [`changes:${spaceId}`]);

/**
 * What a routine writes (spec 037): one entry from a template, by the person it belongs to, through
 * the same pipe, inside the routine's own transaction so it is written once.
 */
export async function createByRoutineIn(
  c: Scoped,
  ask: { accountId: string; spaceId: string; type: string; template: string; today: string },
): Promise<void> {
  const account = await accountIn(c, ask.accountId);
  const role = account && (await memberRoleIn(c, account.id, ask.spaceId));
  if (!account || !role || !can(role, 'apply')) throw new AppError('forbidden', 403);
  const { type, template, today } = ask;
  const change = ChangeInput.parse({
    via: 'routine',
    ops: [{ op: 'entry.create', type, template, today, values: {} }],
  });
  // Whoever follows waits a moment, long after this transaction ends.
  told(await writeChange(c, account, ask.spaceId, change, true), ask.spaceId, account.id);
}

/** Writes a checked Change inside the caller's transaction: applied, or kept as a proposal. */
async function writeChange(
  c: Scoped,
  account: Account,
  spaceId: string,
  change: z.output<typeof ChangeInput>,
  applyNow: boolean,
): Promise<Change> {
  await lockChanges(c, spaceId);
  // A file op carries the upload's name: the proposal and the history say which file it is.
  const names = await uploadNamesIn(
    c,
    spaceId,
    change.ops.flatMap((op) =>
      op.op === 'file.add' || op.op === 'file.version' ? [op.upload] : [],
    ),
  );
  const gone = await fileNamesIn(
    c,
    spaceId,
    change.ops.flatMap((op) => (op.op === 'file.forget' ? [op.file] : [])),
  );
  for (const op of change.ops) {
    const name =
      op.op === 'file.add' || op.op === 'file.version'
        ? names.get(op.upload)
        : op.op === 'file.forget'
          ? gone.get(op.file)
          : undefined;
    if (op.op === 'file.add' || op.op === 'file.version' || op.op === 'file.forget') {
      if (name) op.name = name;
      else delete op.name;
    }
  }
  const id = (
    await c.query<{ id: string }>(
      `insert into changes (space_id, state, account_id, actor, access, via, said, ops)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
      [
        spaceId,
        applyNow ? 'applied' : 'proposed',
        account.id,
        account.name ?? account.email,
        change.access ?? null,
        change.via,
        change.said,
        JSON.stringify(change.ops),
      ],
    )
  ).rows[0]!.id;
  let impact: Impact[] = [];
  if (applyNow) {
    const { done: effects, impact: elsewhere } = await withImpact(c, spaceId, change.ops, () =>
      applyOps(c, account, spaceId, id, change.ops),
    );
    impact = elsewhere;
    await c.query(
      'update changes set effects = $2, decided_by = $3, decided_at = now() where id = $1',
      [id, JSON.stringify(effects), account.id],
    );
  } else {
    // A proposal is checked in full now, then nothing of it is kept until it is accepted.
    await c.query('savepoint proposal');
    await applyOps(c, account, spaceId, id, change.ops);
    await c.query('rollback to savepoint proposal');
  }
  await journal(c, account, applyNow ? 'change.applied' : 'change.proposed', id, {
    space: spaceId,
    ops: change.ops.length,
    via: change.via,
    ...(change.access ? { access: change.access } : {}),
  });
  const row = (
    await c.query<ChangeRow>(`select ${CHANGE_COLUMNS} from changes where id = $1`, [id])
  ).rows[0]!;
  return { ...toChange(row), impact };
}

/** Accepts a proposal: checked again against the space as it is now, then applied. */
export async function acceptChange(
  db: Database,
  account: Account,
  spaceId: string,
  changeId: string,
): Promise<Change> {
  await requireRole(db, account.id, spaceId, 'apply');
  const change = await withSystem(db, async (c) => {
    await lockChanges(c, spaceId);
    const row = await lockedChange(c, spaceId, changeId);
    if (row.state !== 'proposed') throw new AppError('change_not_proposed', 409);
    const { done: effects, impact } = await withImpact(c, spaceId, row.ops, () =>
      applyOps(c, account, spaceId, changeId, row.ops),
    );
    const updated = (
      await c.query<ChangeRow>(
        `update changes set state = 'applied', effects = $2, decided_by = $3, decided_at = now() where id = $1 returning ${CHANGE_COLUMNS}`,
        [changeId, JSON.stringify(effects), account.id],
      )
    ).rows[0]!;
    await journal(c, account, 'change.accepted', changeId, { space: spaceId });
    return { ...toChange(updated), impact };
  });
  return told(change, spaceId, account.id);
}

/** Refuses a proposal: someone who can apply, or its author withdrawing it. */
export async function refuseChange(
  db: Database,
  account: Account,
  spaceId: string,
  changeId: string,
): Promise<Change> {
  const role = await requireRole(db, account.id, spaceId, 'read');
  return withSystem(db, async (c) => {
    const row = await lockedChange(c, spaceId, changeId);
    if (!can(role, 'apply') && row.account_id !== account.id) throw new AppError('forbidden', 403);
    if (row.state !== 'proposed') throw new AppError('change_not_proposed', 409);
    const updated = (
      await c.query<ChangeRow>(
        `update changes set state = 'refused', decided_by = $2, decided_at = now() where id = $1 returning ${CHANGE_COLUMNS}`,
        [changeId, account.id],
      )
    ).rows[0]!;
    await journal(c, account, 'change.refused', changeId, { space: spaceId });
    return toChange(updated);
  });
}

/** Undoes an applied Change in full, last operation first; refused when something changed since. */
export async function undoChange(
  db: Database,
  account: Account,
  spaceId: string,
  changeId: string,
): Promise<Change> {
  await requireRole(db, account.id, spaceId, 'apply');
  const change = await withSystem(db, async (c) => {
    await lockChanges(c, spaceId);
    const row = await lockedChange(c, spaceId, changeId);
    if (row.state !== 'applied') throw new AppError('change_not_applied', 409);
    const { impact } = await withImpact(c, spaceId, row.effects, async () => {
      for (const effect of [...row.effects].reverse())
        await undoEffect(c, account, spaceId, effect);
    });
    await followDates(c, spaceId, row.effects);
    const updated = (
      await c.query<ChangeRow>(
        `update changes set state = 'undone', undone_by = $2, undone_at = now() where id = $1 returning ${CHANGE_COLUMNS}`,
        [changeId, account.id],
      )
    ).rows[0]!;
    await journal(c, account, 'change.undone', changeId, { space: spaceId });
    return { ...toChange(updated), impact };
  });
  return told(change, spaceId, account.id);
}

/** The Changes of a space, newest first: proposed ones are « À valider », all are the history. */
export async function listChanges(
  db: Database,
  account: Account,
  spaceId: string,
  options: {
    state?: ChangeState;
    limit?: number;
    /** Whose Changes (spec 011): the person, other members, accesses, routines. */
    who?: ChangeSource;
    /** Only Changes that touched this app, its types or their entries. */
    app?: string;
    /** Only what one access wrote for this person, by the name it signs with. */
    by?: string;
    /** Only Changes made before this time (« Voir plus »). */
    before?: string;
  } = {},
): Promise<Change[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const rows = await c.query<ChangeRow>(
      `select ${CHANGE_COLUMNS} from changes ch where space_id = $1 and ($2::text is null or state = $2)
       and ($4::timestamptz is null or created_at < $4)
       and (case $5::text
         when 'me' then account_id = $6 and access is null and via = 'console'
         when 'members' then account_id is distinct from $6 and access is null and via = 'console'
         when 'ai' then access is not null or via in ('chat', 'api')
         when 'routines' then via in ('routine', 'messenger', 'calendar')
         else true end)
       and ($7::uuid is null or exists (
         select 1 from jsonb_array_elements(ch.effects) ef
         where ef ->> 'id' = $7::text
           or ef ->> 'id' in (select id::text from types where app_id = $7)
           or ef ->> 'id' in (select e.id::text from entries e join types t on t.id = e.type_id
                              where t.app_id = $7)))
       and ($8::text is null or access = $8 and account_id = $6)
       order by created_at desc, id limit $3`,
      [
        spaceId,
        options.state ?? null,
        Math.min(options.limit ?? 50, 200),
        options.before ?? null,
        options.who ?? null,
        account.id,
        options.app ?? null,
        options.by ?? null,
      ],
    );
    return rows.rows.map(toChange);
  });
}

export interface DeletedEntry {
  id: string;
  title: string;
  typeId: string;
  type: string;
  deletedAt: Date;
  /** The Change that removed it: undoing it brings the entry back. */
  change: string | null;
}
/** What was removed and can come back, the latest first (spec 081). */
export async function listDeleted(
  db: Database,
  account: Account,
  spaceId: string,
  before?: string,
): Promise<DeletedEntry[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<DeletedEntry>(
          `select e.id, coalesce(e.values ->> 'title', '') as title, e.type_id as "typeId", t.name as type,
             e.deleted_at as "deletedAt", (
               select ch.id from changes ch where ch.space_id = $1 and ch.state = 'applied'
                 and ch.effects @> jsonb_build_array(jsonb_build_object('kind', 'entry.deleted', 'id', e.id))
               order by ch.created_at desc limit 1) as change
           from entries e join types t on t.id = e.type_id
           where e.space_id = $1 and e.deleted_at is not null
             and ($2::timestamptz is null or e.deleted_at < $2)
           order by e.deleted_at desc, e.id limit 50`,
          [spaceId, before ?? null],
        )
      ).rows,
  );
}

/** Which kinds of Changes a space has, to show only the history filters that find something. */
export async function changeSources(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<ChangeSource[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const row = (
      await c.query<Record<ChangeSource, boolean>>(
        `select bool_or(account_id = $2 and access is null and via = 'console') as me,
           bool_or(account_id is distinct from $2 and access is null and via = 'console') as members,
           bool_or(access is not null or via in ('chat', 'api')) as ai,
           bool_or(via in ('routine', 'messenger', 'calendar')) as routines
         from changes where space_id = $1`,
        [spaceId, account.id],
      )
    ).rows[0]!;
    return CHANGE_SOURCES.filter((k) => row[k]);
  });
}

/** A link value as a list of ids. */
const idsOf = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : Array.isArray(value) ? (value as string[]) : [];

/** A view kept by an older change, as views are now (specs 033, 034): undoing it still works. */
function currentView(view: View): View {
  const dated = (view.kind as string) === 'deadline';
  return {
    ...view,
    tables: view.tables ?? {},
    mode: dated ? 'list' : (view.mode ?? null),
    layout: view.layout ?? {},
    kind: dated ? 'calendar' : view.kind,
  };
}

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

/** A computed value of an entry that a write changed without touching the entry (spec 070). */
export interface Impact {
  entry: string;
  title: string;
  typeId: string;
  /** The key of the computed field. */
  field: string;
  before: Values[string] | null;
  after: Values[string] | null;
}
/** The most values one answer tells: beyond, it is a mass of entries, not an effect to read. */
const MAX_IMPACT = 8;
/** The most entries of one collection looked at when a total reads it without a direct link. */
const MAX_WATCHED = 200;

const UUIDS = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;

/**
 * What a write changes elsewhere: the computed values of the entries it reaches, read before and
 * after `work`, nothing stored. `touched` is all that says what the write is about: its operations or
 * its effects, whose ids are those of the entries written and of those they point to.
 */
async function withImpact<T>(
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
async function withComputed(c: Scoped, spaceId: string, entries: Entry[]): Promise<Entry[]> {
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

/** The entries whose links point to this one (spec 029), by collection and link field. */
export interface LinkedHere {
  typeId: string;
  field: string;
  /** The newest ones, with their values: a sheet ticks them and shows their dates (spec 041). */
  entries: { id: string; title: string; values: Values }[];
  /** How many there are in all. */
  total: number;
}

/** The most linked entries a sheet reads per collection. */
const MAX_LINKED = 200;

async function linkedHereIn(
  c: Scoped,
  spaceId: string,
  entry: { id: string; typeId: string },
): Promise<LinkedHere[]> {
  const types = (
    await c.query<{ id: string; fields: StructureField[] }>(
      'select id, fields from types where space_id = $1',
      [spaceId],
    )
  ).rows;
  const out: LinkedHere[] = [];
  for (const type of types)
    for (const field of type.fields) {
      // A link field that points here, or a long text that names this entry (spec 036).
      const named = field.kind === 'text' && field.long;
      if (!named && (field.kind !== 'link' || field.target !== entry.typeId)) continue;
      const rows = (
        await c.query<{ id: string; values: Values; total: number }>(
          `select id, values, count(*) over ()::int as total from entries
           where space_id = $1 and type_id = $2 and deleted_at is null
           and ${
             named
               ? "strpos(lower(values ->> $3), '(trame:' || $4 || ')') > 0"
               : '(values -> $3 = to_jsonb($4::text) or values -> $3 @> jsonb_build_array($4::text))'
           }
           order by created_at desc, id limit ${MAX_LINKED}`,
          [spaceId, type.id, field.key, entry.id],
        )
      ).rows;
      if (rows.length)
        out.push({
          typeId: type.id,
          field: field.key,
          entries: rows.map((r) => ({ id: r.id, title: nameOf(r), values: r.values })),
          total: rows[0]!.total,
        });
    }
  return out;
}

/** The most entries one read gives; a screen that gets as many says there may be more. */
export const MAX_ENTRIES = 5000;

/** Live entries of a collection, or all, newest first. */
export async function listEntries(
  db: Database,
  account: Account,
  spaceId: string,
  options: { type?: string; limit?: number } = {},
): Promise<Entry[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const rows = await c.query<EntryRow>(
      `select ${ENTRY_COLUMNS} from entries where space_id = $1 and deleted_at is null
       and ($2::uuid is null or type_id = $2)
       order by created_at desc, id limit $3`,
      [spaceId, options.type ?? null, Math.min(options.limit ?? 100, MAX_ENTRIES)],
    );
    return withComputed(c, spaceId, rows.rows.map(toEntry));
  });
}

/** The entries these ones link to, whole and computed: their names, and what a filter may read. */
export async function linkedEntries(
  db: Database,
  account: Account,
  spaceId: string,
  entries: Pick<Entry, 'typeId' | 'values'>[],
): Promise<Entry[]> {
  if (!entries.length) return [];
  return withAccount(db, account.id, async (c) => {
    const types = await c.query<{ id: string; fields: StructureField[] }>(
      'select id, fields from types where space_id = $1',
      [spaceId],
    );
    const links = new Map(
      types.rows.map((t) => [t.id, t.fields.filter((f) => f.kind === 'link').map((f) => f.key)]),
    );
    const ids = new Set(
      entries.flatMap((e) => (links.get(e.typeId) ?? []).flatMap((key) => idsOf(e.values[key]))),
    );
    if (!ids.size) return [];
    const rows = await c.query<EntryRow>(
      `select ${ENTRY_COLUMNS} from entries
       where id = any($1::uuid[]) and space_id = $2 and deleted_at is null`,
      [[...ids], spaceId],
    );
    return withComputed(c, spaceId, rows.rows.map(toEntry));
  });
}

/** These entries as they are now, computed values included; those gone are left out. */
export async function entriesNow(
  db: Database,
  account: Account,
  spaceId: string,
  ids: string[],
): Promise<Entry[]> {
  await requireRole(db, account.id, spaceId, 'read');
  if (!ids.length) return [];
  return withAccount(db, account.id, async (c) => {
    const rows = await c.query<EntryRow>(
      `select ${ENTRY_COLUMNS} from entries
       where id = any($1::uuid[]) and space_id = $2 and deleted_at is null`,
      [ids, spaceId],
    );
    return withComputed(c, spaceId, rows.rows.map(toEntry));
  });
}

/**
 * An id written by an AI, sometimes copied with a wrong character: the one entry of the
 * space that shares its beginning or its end; null when none or several do.
 */
export async function nearEntry(
  db: Database,
  account: Account,
  spaceId: string,
  id: string,
): Promise<string | null> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const near = await c.query<{ id: string }>(
      `select id from entries where space_id = $1 and deleted_at is null
         and (id::text = $2 or left(id::text, 8) = left($2, 8) or right(id::text, 12) = right($2, 12))
       order by id::text = $2 desc limit 2`,
      [spaceId, id.toLowerCase()],
    );
    const [first] = near.rows;
    return first && (near.rows.length === 1 || first.id === id.toLowerCase()) ? first.id : null;
  });
}

/** The entries of a collection that bear exactly these names, whatever the case. */
export async function entriesNamed(
  db: Database,
  account: Account,
  spaceId: string,
  typeId: string,
  names: string[],
): Promise<{ id: string; name: string }[]> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const found = await c.query<{ id: string; name: string }>(
      `select id, lower(btrim(values->>'title')) as name from entries
       where space_id = $1 and type_id = $2 and deleted_at is null
         and lower(btrim(values->>'title')) = any($3::text[]) limit 200`,
      [spaceId, typeId, names.map((n) => n.trim().toLowerCase())],
    );
    return found.rows;
  });
}

/** What an entry is called where it is linked: its title, else its first words. */
export const nameOf = (entry: Pick<Entry, 'values'>): string => entryName(entry.values);

/** What makes a total false or silent, read from the entries (spec 070): the map tells it. */
export interface Gaps {
  /** Entries of `type` that fill none of `links`, though totals count on them. */
  loose: { type: string; links: string[]; count: number }[];
  /** Totals without a result: amounts of several currencies and no rate. */
  mixed: { type: string; field: string }[];
}

export async function gapsOf(db: Database, account: Account, spaceId: string): Promise<Gaps> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const types = (
      await c.query<{ id: string; fields: StructureField[] }>(
        'select id, fields from types where space_id = $1 order by created_at',
        [spaceId],
      )
    ).rows;
    const loose: Gaps['loose'] = [];
    const mixed: Gaps['mixed'] = [];
    for (const target of types) {
      const sums = target.fields.filter((f) => f.kind === 'rollup' && f.op === 'sum');
      const feeds = new Map<string, Set<string>>();
      for (const f of target.fields)
        if (f.kind === 'rollup' && f.from.type && !f.from.via)
          feeds.set(f.from.type, (feeds.get(f.from.type) ?? new Set()).add(f.from.link));
      for (const [type, links] of feeds) {
        const count = (
          await c.query<{ n: number }>(
            `select count(*)::int as n from entries where space_id = $1 and type_id = $2
               and deleted_at is null and not exists (select 1 from unnest($3::text[]) k
                 where coalesce(values -> k, 'null') not in ('null', '""', '[]'))`,
            [spaceId, type, [...links]],
          )
        ).rows[0]!.n;
        if (count) loose.push({ type, links: [...links], count });
      }
      if (!sums.length) continue;
      const rows = await c.query<EntryRow>(
        `select ${ENTRY_COLUMNS} from entries where space_id = $1 and type_id = $2
           and deleted_at is null order by created_at desc limit ${MAX_WATCHED}`,
        [spaceId, target.id],
      );
      const read = await withComputed(c, spaceId, rows.rows.map(toEntry));
      for (const f of sums)
        if (read.some((e) => e.values[f.key] === undefined))
          mixed.push({ type: target.id, field: f.key });
    }
    return { loose, mixed };
  });
}

/** Live entries per collection, exactly (spec 031): the map shows them, the connector tells them. */
export async function countEntries(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<Record<string, number>> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const rows = await c.query<{ type: string; n: number }>(
      `select type_id as type, count(*)::int as n from entries
       where space_id = $1 and deleted_at is null group by 1`,
      [spaceId],
    );
    return Object.fromEntries(rows.rows.map((r) => [r.type, r.n]));
  });
}

/** One entry and its history: every Change that touched it, newest first. */
export async function readEntry(
  db: Database,
  account: Account,
  spaceId: string,
  entryId: string,
): Promise<{
  entry: Entry;
  deleted: boolean;
  history: Change[];
  linkedHere: LinkedHere[];
  /** What its own links point to, by name (spec 121). */
  linked: { id: string; title: string }[];
}> {
  await requireRole(db, account.id, spaceId, 'read');
  const read = await withAccount(db, account.id, async (c) => {
    const row = (
      await c.query<EntryRow>(
        `select ${ENTRY_COLUMNS} from entries where id = $1 and space_id = $2`,
        [entryId, spaceId],
      )
    ).rows[0];
    if (!row) throw new AppError('entry_not_found', 404);
    const history = await c.query<ChangeRow>(
      `select ${CHANGE_COLUMNS} from changes where space_id = $1 and effects @> $2::jsonb order by created_at desc, id`,
      [spaceId, JSON.stringify([{ id: entryId }])],
    );
    const [entry] = await withComputed(c, spaceId, [toEntry(row)]);
    return {
      entry: entry!,
      deleted: row.deleted_at != null,
      history: history.rows.map(toChange),
      linkedHere: await linkedHereIn(c, spaceId, entry!),
    };
  });
  const linked = await linkedEntries(db, account, spaceId, [read.entry]);
  return { ...read, linked: linked.map((e) => ({ id: e.id, title: nameOf(e) })) };
}

/** What search found in a space (spec 010). */
export interface SearchResult {
  entries: Entry[];
  files: FileHit[];
}

/**
 * Search by words in a space: every word must be found, accents and case ignored. Entries (their
 * text values and their collection's name) and files (name and read text). Entries
 * whose title holds the words come first, then the most recently changed.
 */
export async function search(
  db: Database,
  account: Account,
  spaceId: string,
  query: string,
): Promise<SearchResult> {
  await requireRole(db, account.id, spaceId, 'read');
  const words = searchWords(query);
  if (!words.length) return { entries: [], files: [] };
  return withAccount(db, account.id, async (c) => {
    const rows = await c.query<EntryRow>(
      `with hay as (
         select e.*, trame_fold(coalesce(e.values ->> 'title', '')) as title_f,
           trame_fold(jsonb_path_query_array(e.values, 'strict $.** ? (@.type() == "string")')::text
             || ' ' || coalesce(t.name, '')) as hay_f
         from entries e join types t on t.id = e.type_id
         where e.space_id = $1 and e.deleted_at is null)
       select ${ENTRY_COLUMNS} from hay
       where (select bool_and(strpos(hay_f, w) > 0) from unnest($2::text[]) w)
       order by (select bool_and(strpos(title_f, w) > 0) from unnest($2::text[]) w) desc,
         updated_at desc
       limit 20`,
      [spaceId, words],
    );
    return {
      entries: await withComputed(c, spaceId, rows.rows.map(toEntry)),
      files: await searchFilesIn(c, spaceId, words),
    };
  });
}
