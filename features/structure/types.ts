import { randomUUID } from 'node:crypto';
import { type Scoped, AppError, type Database, withSystem } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { type KnownType, type GuardResult, guardType } from './domain-guard.ts';
import { Field, fieldsProblem, TypeInput, copiedFields, kindChangeAllowed } from './domain.ts';
import { type Type, typesOf, parseOrThrow, type TypeRow, toType, journal } from './application.ts';

/** What the person decided when the guard said `close`. */
export type CloseDecision = { use: string } | { keepBoth: string };

export type CreateTypeResult = { created: Type } | { aliased: Type };

const known = (types: Type[]): KnownType[] =>
  types.map((t) => ({ id: t.id, name: t.name, aliases: t.aliases, fields: t.fields }));

async function checkFields(c: Scoped, spaceId: string, fields: Field[], self?: string) {
  const types = await typesOf(c, spaceId);
  const ids = new Set(types.map((t) => t.id));
  if (self) ids.add(self);
  // Rollups read the fields of other collections (spec 029).
  const others = new Map(types.map((t) => [t.id, t.fields]));
  const problem = fieldsProblem(fields, ids, others, self);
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
async function insertType(
  c: Scoped,
  spaceId: string,
  id: string,
  type: Pick<Type, 'appId' | 'name' | 'aliases' | 'description' | 'fields' | 'templates'>,
  keptReason: string | null,
): Promise<TypeRow> {
  return (
    await c.query<TypeRow>(
      `insert into types (id, space_id, app_id, name, aliases, description, fields, templates, kept_reason)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id, app_id, name, aliases, description, fields, kept_reason, templates`,
      [
        id,
        spaceId,
        type.appId,
        type.name,
        type.aliases,
        type.description,
        JSON.stringify(type.fields),
        JSON.stringify(type.templates),
        keptReason,
      ],
    )
  ).rows[0]!;
}

/**
 * Makes a collection like another one (spec 037): its fields and templates under a new name, never
 * its entries. The person asked for a copy, so the guard only refuses a name already taken.
 */
export async function copyTypeIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  typeId: string,
  name: string,
): Promise<Type> {
  await c.query('select pg_advisory_xact_lock(hashtext($1))', [`types:${spaceId}`]);
  const types = await typesOf(c, spaceId);
  const source = types.find((t) => t.id === typeId);
  if (!source) throw new AppError('type_not_found', 404);
  const guard = guardType({ name, fields: [] }, known(types));
  if (guard.verdict === 'taken')
    throw new AppError('type_taken', 409, {
      typeId: guard.type.id,
      type: guard.type.name,
      name: guard.name,
    });
  const id = randomUUID();
  const fields = copiedFields(
    source.fields,
    source.id,
    id,
    new Set(types.map((t) => t.id)),
    new Map(types.map((t) => [t.id, t.fields])),
  );
  const copy = { ...source, name, aliases: [], fields };
  const created = toType(await insertType(c, spaceId, id, copy, source.name));
  await journal(c, account, 'structure.type_created', id, {
    space: spaceId,
    after: created,
    copyOf: typeId,
  });
  return created;
}

export async function createTypeIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  input: unknown,
  decision?: CloseDecision,
  id: string = randomUUID(),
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
    await checkFields(c, spaceId, type.fields, id);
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
            'update types set aliases = $2, updated_at = now() where id = $1 returning id, app_id, name, aliases, description, fields, kept_reason, templates',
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
    const row = await insertType(c, spaceId, id, type, kept);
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
  {
    await c.query('select pg_advisory_xact_lock(hashtext($1))', [`types:${spaceId}`]);
    const types = await typesOf(c, spaceId);
    const before = types.find((t) => t.id === typeId);
    if (!before) throw new AppError('type_not_found', 404);
    // What the change leaves out stays as it is: name, fields, app, other names, description, rules.
    const kept = {
      name: before.name,
      fields: before.fields,
      appId: before.appId,
      aliases: before.aliases,
      description: before.description,
      templates: before.templates,
    };
    const next = parseOrThrow(
      TypeInput,
      { ...kept, ...(typeof input === 'object' && input ? input : {}) },
      'invalid_type',
    );
    if (next.appId) {
      const app = await c.query('select 1 from apps where id = $1 and space_id = $2', [
        next.appId,
        spaceId,
      ]);
      if (!app.rowCount) throw new AppError('app_not_found', 404);
    }
    await checkFields(c, spaceId, next.fields, typeId);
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
        `update types set name = $2, aliases = $3, description = $4, app_id = $5, fields = $6, templates = $7, updated_at = now()
         where id = $1 returning id, app_id, name, aliases, description, fields, kept_reason, templates`,
        [
          typeId,
          next.name,
          next.aliases,
          next.description,
          next.appId,
          JSON.stringify(next.fields),
          JSON.stringify(next.templates),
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
      'delete from types where id = $1 and space_id = $2 returning id, app_id, name, aliases, description, fields, kept_reason, templates',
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
    `update types set name = $3, aliases = $4, description = $5, app_id = $6, fields = $7, kept_reason = $8, templates = $9, updated_at = now()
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
      // A change made before templates existed has none.
      JSON.stringify(type.templates ?? []),
    ],
  );
  await journal(c, account, 'structure.type_restored', type.id, { space: spaceId, after: type });
}

/** Reads one type of a space inside a caller's transaction, or null. */
export async function typeIn(c: Scoped, spaceId: string, typeId: string): Promise<Type | null> {
  const row = (
    await c.query<TypeRow>(
      'select id, app_id, name, aliases, description, fields, kept_reason, templates from types where id = $1 and space_id = $2',
      [typeId, spaceId],
    )
  ).rows[0];
  return row ? toType(row) : null;
}
