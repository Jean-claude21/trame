import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Scoped,
} from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import {
  AppInput,
  Field,
  fieldsProblem,
  guardType,
  kindChangeAllowed,
  TITLE_KEY,
  TypeInput,
  type GuardResult,
  type KnownType,
} from './domain.ts';

export interface App {
  id: string;
  name: string;
  description: string;
  hue: number;
}

export interface Type {
  id: string;
  appId: string | null;
  name: string;
  aliases: string[];
  description: string;
  fields: Field[];
  keptReason: string | null;
}

export interface Structure {
  apps: App[];
  types: Type[];
  /** Every name and other name taken in the space, for the AI's own check of meaning. */
  names: { name: string; typeId: string }[];
}

type TypeRow = {
  id: string;
  app_id: string | null;
  name: string;
  aliases: string[];
  description: string;
  fields: Field[];
  kept_reason: string | null;
};

const toType = (row: TypeRow): Type => ({
  id: row.id,
  appId: row.app_id,
  name: row.name,
  aliases: row.aliases,
  description: row.description,
  fields: row.fields,
  keptReason: row.kept_reason,
});

async function journal(
  c: Scoped,
  account: Account,
  kind: string,
  subject: string,
  data: Record<string, unknown>,
) {
  await recordJournal(c, { accountId: account.id, actor: account.email, kind, subject, data });
}

async function typesOf(c: Scoped, spaceId: string): Promise<Type[]> {
  const result = await c.query<TypeRow>(
    'select id, app_id, name, aliases, description, fields, kept_reason from types where space_id = $1 order by created_at',
    [spaceId],
  );
  return result.rows.map(toType);
}

/** The map of a space: apps, types, fields and every taken name. Members only. */
export async function readStructure(
  db: Database,
  account: Account,
  spaceId: string,
): Promise<Structure> {
  await requireRole(db, account.id, spaceId, 'read');
  return withAccount(db, account.id, async (c) => {
    const apps = await c.query<App>(
      'select id, name, description, hue from apps where space_id = $1 order by position, created_at',
      [spaceId],
    );
    const types = await typesOf(c, spaceId);
    return {
      apps: apps.rows,
      types,
      names: types.flatMap((t) => [t.name, ...t.aliases].map((name) => ({ name, typeId: t.id }))),
    };
  });
}

function parseOrThrow<T>(
  schema: {
    safeParse(
      v: unknown,
    ):
      { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[] }[] } };
  },
  value: unknown,
  code: string,
): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new AppError(code, 400, {
      path: parsed.error.issues[0]?.path.map(String).join('.') ?? '',
    });
  }
  return parsed.data;
}

/** Creates an app inside a caller's transaction (the single pipe); the role is checked by the caller. */
export async function createAppIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<App> {
  const app = parseOrThrow(AppInput, input, 'invalid_app');
  const row = (
    await c.query<App>(
      `insert into apps (space_id, name, description, hue, position)
       values ($1, $2, $3, $4, (select count(*) from apps where space_id = $1)) returning id, name, description, hue`,
      [spaceId, app.name, app.description, app.hue],
    )
  ).rows[0]!;
  await journal(c, account, 'structure.app_created', row.id, { space: spaceId, after: row });
  return row;
}

export async function createApp(
  db: Database,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<App> {
  await requireRole(db, account.id, spaceId, 'apply');
  return withSystem(db, (c) => createAppIn(c, account, spaceId, input));
}

/** Changes an app inside a caller's transaction; returns before and after. */
export async function updateAppIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  appId: string,
  input: unknown,
): Promise<{ before: App; after: App }> {
  const app = parseOrThrow(AppInput, input, 'invalid_app');
  const before = await c.query<App>(
    'select id, name, description, hue from apps where id = $1 and space_id = $2 for update',
    [appId, spaceId],
  );
  if (!before.rows[0]) throw new AppError('app_not_found', 404);
  const after = (
    await c.query<App>(
      'update apps set name = $2, description = $3, hue = $4 where id = $1 returning id, name, description, hue',
      [appId, app.name, app.description, app.hue],
    )
  ).rows[0]!;
  await journal(c, account, 'structure.app_updated', appId, {
    space: spaceId,
    before: before.rows[0],
    after,
  });
  return { before: before.rows[0], after };
}

export async function updateApp(
  db: Database,
  account: Account,
  spaceId: string,
  appId: string,
  input: unknown,
) {
  await requireRole(db, account.id, spaceId, 'apply');
  await withSystem(db, (c) => updateAppIn(c, account, spaceId, appId, input));
}

/** What the person decided when the guard said `close`. */
export type CloseDecision = { use: string } | { keepBoth: string };

export type CreateTypeResult = { created: Type } | { aliased: Type };

const known = (types: Type[]): KnownType[] =>
  types.map((t) => ({ id: t.id, name: t.name, aliases: t.aliases, fields: t.fields }));

async function checkFields(c: Scoped, spaceId: string, fields: Field[], extra?: string) {
  const ids = new Set(
    (await c.query<{ id: string }>('select id from types where space_id = $1', [spaceId])).rows.map(
      (r) => r.id,
    ),
  );
  if (extra) ids.add(extra);
  const problem = fieldsProblem(fields, ids);
  if (problem) throw new AppError(`field_${problem.code}`, 400, { ...problem });
}

/** The guard's answer for a would-be type, without writing anything (the screen's preview). */
export async function previewType(
  db: Database,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<GuardResult> {
  await requireRole(db, account.id, spaceId, 'read');
  const type = parseOrThrow(TypeInput, input, 'invalid_type');
  const types = await withSystem(db, (c) => typesOf(c, spaceId));
  return guardType(type, known(types));
}

/**
 * Creates a type through the guard. A taken name is refused with the existing type; a close one
 * waits for the person's decision: use the existing type (the name becomes another name of it), or
 * keep both with a reason.
 */
export async function createType(
  db: Database,
  account: Account,
  spaceId: string,
  input: unknown,
  decision?: CloseDecision,
): Promise<CreateTypeResult> {
  await requireRole(db, account.id, spaceId, 'apply');
  return withSystem(db, (c) => createTypeIn(c, account, spaceId, input, decision));
}

/** `createType` inside a caller's transaction (the single pipe); the role is checked by the caller. */
export async function createTypeIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  input: unknown,
  decision?: CloseDecision,
): Promise<CreateTypeResult> {
  const type = parseOrThrow(TypeInput, input, 'invalid_type');
  {
    await c.query('select pg_advisory_xact_lock(hashtext($1))', [`types:${spaceId}`]);
    if (type.appId) {
      const app = await c.query('select 1 from apps where id = $1 and space_id = $2', [
        type.appId,
        spaceId,
      ]);
      if (!app.rowCount) throw new AppError('app_not_found', 404);
    }
    await checkFields(c, spaceId, type.fields);
    const types = await typesOf(c, spaceId);
    const guard = guardType(type, known(types));
    if (guard.verdict === 'taken') {
      throw new AppError('type_taken', 409, {
        typeId: guard.type.id,
        type: guard.type.name,
        name: guard.name,
      });
    }
    if (guard.verdict === 'close') {
      if (!decision) {
        throw new AppError('type_close', 409, {
          typeId: guard.type.id,
          type: guard.type.name,
          reason: guard.reason,
          detail: guard.detail,
        });
      }
      if ('use' in decision) {
        if (decision.use !== guard.type.id) throw new AppError('decision_mismatch', 400);
        const existing = types.find((t) => t.id === guard.type.id)!;
        const aliases = [...existing.aliases, type.name, ...type.aliases];
        const row = (
          await c.query<TypeRow>(
            'update types set aliases = $2, updated_at = now() where id = $1 returning id, app_id, name, aliases, description, fields, kept_reason',
            [existing.id, aliases],
          )
        ).rows[0]!;
        await journal(c, account, 'structure.type_aliased', existing.id, {
          space: spaceId,
          before: { aliases: existing.aliases },
          after: { aliases },
          asked: type.name,
        });
        return { aliased: toType(row) };
      }
      if (!decision.keepBoth.trim()) throw new AppError('reason_required', 400);
    }
    const kept =
      guard.verdict === 'close' && decision && 'keepBoth' in decision
        ? decision.keepBoth.trim()
        : null;
    const row = (
      await c.query<TypeRow>(
        `insert into types (space_id, app_id, name, aliases, description, fields, kept_reason)
         values ($1, $2, $3, $4, $5, $6, $7) returning id, app_id, name, aliases, description, fields, kept_reason`,
        [
          spaceId,
          type.appId,
          type.name,
          type.aliases,
          type.description,
          JSON.stringify(type.fields),
          kept,
        ],
      )
    ).rows[0]!;
    const created = toType(row);
    await journal(c, account, 'structure.type_created', created.id, {
      space: spaceId,
      after: created,
      ...(kept ? { keptNextTo: guard.verdict === 'close' ? guard.type.id : null } : {}),
    });
    return { created };
  }
}

/**
 * Changes a type: name, other names, description, app, fields. The title stays; a field changes
 * kind only to a compatible one; the guard checks the new names against the other types.
 */
export async function updateType(
  db: Database,
  account: Account,
  spaceId: string,
  typeId: string,
  input: unknown,
): Promise<Type> {
  await requireRole(db, account.id, spaceId, 'apply');
  return (await withSystem(db, (c) => updateTypeIn(c, account, spaceId, typeId, input))).after;
}

/** `updateType` inside a caller's transaction; returns before and after. */
export async function updateTypeIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  typeId: string,
  input: unknown,
): Promise<{ before: Type; after: Type }> {
  const next = parseOrThrow(TypeInput, input, 'invalid_type');
  {
    await c.query('select pg_advisory_xact_lock(hashtext($1))', [`types:${spaceId}`]);
    const types = await typesOf(c, spaceId);
    const before = types.find((t) => t.id === typeId);
    if (!before) throw new AppError('type_not_found', 404);
    if (next.appId) {
      const app = await c.query('select 1 from apps where id = $1 and space_id = $2', [
        next.appId,
        spaceId,
      ]);
      if (!app.rowCount) throw new AppError('app_not_found', 404);
    }
    await checkFields(c, spaceId, next.fields);
    for (const field of next.fields) {
      const old = before.fields.find((f) => f.key === field.key);
      if (old && !kindChangeAllowed(old.kind, field.kind)) {
        throw new AppError('kind_change_refused', 400, {
          key: field.key,
          from: old.kind,
          to: field.kind,
        });
      }
    }
    const guard = guardType(
      { name: next.name, aliases: next.aliases, fields: [] },
      known(types),
      typeId,
    );
    if (guard.verdict === 'taken') {
      throw new AppError('type_taken', 409, {
        typeId: guard.type.id,
        type: guard.type.name,
        name: guard.name,
      });
    }
    const row = (
      await c.query<TypeRow>(
        `update types set name = $2, aliases = $3, description = $4, app_id = $5, fields = $6, updated_at = now()
         where id = $1 returning id, app_id, name, aliases, description, fields, kept_reason`,
        [
          typeId,
          next.name,
          next.aliases,
          next.description,
          next.appId,
          JSON.stringify(next.fields),
        ],
      )
    ).rows[0]!;
    const after = toType(row);
    await journal(c, account, 'structure.type_updated', typeId, { space: spaceId, before, after });
    return { before, after };
  }
}

/** Deletes a type with no live entry inside a caller's transaction (undoing its creation). */
export async function deleteTypeIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  typeId: string,
): Promise<Type> {
  const row = (
    await c.query<TypeRow>(
      'delete from types where id = $1 and space_id = $2 returning id, app_id, name, aliases, description, fields, kept_reason',
      [typeId, spaceId],
    )
  ).rows[0];
  if (!row) throw new AppError('type_not_found', 404);
  await journal(c, account, 'structure.type_deleted', typeId, {
    space: spaceId,
    before: toType(row),
  });
  return toType(row);
}

/** Puts a type back exactly as it was (undoing a change), inside a caller's transaction. */
export async function restoreTypeIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  type: Type,
): Promise<void> {
  await c.query(
    `update types set name = $3, aliases = $4, description = $5, app_id = $6, fields = $7, kept_reason = $8, updated_at = now()
     where id = $1 and space_id = $2`,
    [
      type.id,
      spaceId,
      type.name,
      type.aliases,
      type.description,
      type.appId,
      JSON.stringify(type.fields),
      type.keptReason,
    ],
  );
  await journal(c, account, 'structure.type_restored', type.id, { space: spaceId, after: type });
}

/** Reads one type of a space inside a caller's transaction, or null. */
export async function typeIn(c: Scoped, spaceId: string, typeId: string): Promise<Type | null> {
  const row = (
    await c.query<TypeRow>(
      'select id, app_id, name, aliases, description, fields, kept_reason from types where id = $1 and space_id = $2',
      [typeId, spaceId],
    )
  ).rows[0];
  return row ? toType(row) : null;
}

export { TITLE_KEY };
