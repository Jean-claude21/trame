import { randomUUID } from 'node:crypto';
import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Scoped,
} from '@trame/platform';
import type { Account } from '@trame/accounts';
import {
  typesOfApp,
  cardProblem,
  cardType,
  chartProblem,
  isOwnCard,
  spanProblem,
  tableProblem,
  trackProblem,
  nextHue,
  treeProblem,
  type TopicIcon,
  type ViewLayout,
} from '@trame/contracts';
import { listPeople, requireRole, type Person } from '@trame/spaces';
import {
  AppInput,
  Field,
  fieldsProblem,
  copiedFields,
  guardType,
  kindChangeAllowed,
  TITLE_KEY,
  TypeInput,
  SkillInput,
  SkillPatch,
  ViewInput,
  viewKindsFor,
  type CalendarMode,
  type GuardResult,
  type KnownType,
  type Template,
  type ViewFilter,
  type ViewKind,
  type ViewTables,
} from './domain.ts';

export interface App {
  id: string;
  name: string;
  description: string;
  hue: number;
  icon: TopicIcon | null;
}

export interface Type {
  id: string;
  appId: string | null;
  name: string;
  aliases: string[];
  description: string;
  fields: Field[];
  keptReason: string | null;
  /** What an entry may start from (spec 037). */
  templates: Template[];
}

/** A view of an app's collections, or of one collection on its own (`typeId`). */
export interface View {
  id: string;
  appId: string | null;
  typeId: string | null;
  name: string;
  kind: ViewKind;
  filter: ViewFilter;
  /** How each collection is read, by its id (spec 033). */
  tables: ViewTables;
  /** How a calendar opens (spec 034). */
  mode: CalendarMode | null;
  /** What its layout needs besides: a chart's settings, a dashboard's blocks (spec 042). */
  layout: ViewLayout;
  pinned: boolean;
}

/** A skill of the space (spec 024). */
export interface Skill {
  id: string;
  name: string;
  description: string;
  body: string;
  category: string;
  updatedAt: string;
}

export interface Structure {
  apps: App[];
  skills: Skill[];
  types: Type[];
  views: View[];
  /** Every name and other name taken in the space, for the AI's own check of meaning. */
  names: { name: string; typeId: string }[];
  /** The members, for the fields that hold a person (spec 037). */
  people: Person[];
}

type TypeRow = {
  id: string;
  app_id: string | null;
  name: string;
  aliases: string[];
  description: string;
  fields: Field[];
  kept_reason: string | null;
  templates: Template[];
};

const toType = (row: TypeRow): Type => ({
  id: row.id,
  appId: row.app_id,
  name: row.name,
  aliases: row.aliases,
  description: row.description,
  fields: row.fields,
  keptReason: row.kept_reason,
  templates: row.templates,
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
    'select id, app_id, name, aliases, description, fields, kept_reason, templates from types where space_id = $1 order by created_at, id',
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
  const people = await listPeople(db, spaceId);
  return withAccount(db, account.id, async (c) => {
    const apps = await c.query<App>(
      'select id, name, description, hue, icon from apps where space_id = $1 order by position, created_at, id',
      [spaceId],
    );
    const types = await typesOf(c, spaceId);
    const views = await c.query<View>(
      `select ${VIEW_COLUMNS} from views where space_id = $1 order by position, created_at, id`,
      [spaceId],
    );
    const skills = await c.query<Skill>(
      `select ${SKILL_COLUMNS} from skills where space_id = $1 order by lower(name)`,
      [spaceId],
    );
    return {
      apps: apps.rows,
      skills: skills.rows,
      types,
      views: views.rows,
      names: types.flatMap((t) => [t.name, ...t.aliases].map((name) => ({ name, typeId: t.id }))),
      people,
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
  id: string = randomUUID(),
): Promise<App> {
  const app = parseOrThrow(AppInput, input, 'invalid_app');
  const hue =
    app.hue ??
    nextHue(
      (
        await c.query<{ hue: number }>('select hue from apps where space_id = $1', [spaceId])
      ).rows.map((a) => a.hue),
    );
  const row = (
    await c.query<App>(
      `insert into apps (space_id, name, description, hue, icon, id, position)
       values ($1, $2, $3, $4, $5, $6, (select count(*) from apps where space_id = $1)) returning id, name, description, hue, icon`,
      [spaceId, app.name, app.description, hue, app.icon, id],
    )
  ).rows[0]!;
  await journal(c, account, 'structure.app_created', row.id, { space: spaceId, after: row });
  return row;
}

/** What an app was, kept to put it back: its place, the collections it held, its own views. */
export interface RemovedApp {
  app: App;
  position: number;
  types: string[];
  views: (View & { position: number })[];
}

/**
 * Removes an app inside a caller's transaction (spec 111): its page and its views go. Its collections
 * stay, each on its own, with every entry: nothing the person wrote is lost.
 */
export async function deleteAppIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  appId: string,
): Promise<RemovedApp> {
  const found = (
    await c.query<App & { position: number }>(
      'select id, name, description, hue, icon, position from apps where id = $1 and space_id = $2 for update',
      [appId, spaceId],
    )
  ).rows[0];
  if (!found) throw new AppError('app_not_found', 404);
  const { position, ...app } = found;
  const types = await c.query<{ id: string }>(
    'select id from types where app_id = $1 order by created_at, id',
    [appId],
  );
  const views = await c.query<View & { position: number }>(
    `select ${VIEW_COLUMNS}, position from views where app_id = $1 order by position, id`,
    [appId],
  );
  await c.query('update types set app_id = null, updated_at = now() where app_id = $1', [appId]);
  await c.query('delete from apps where id = $1', [appId]);
  await journal(c, account, 'structure.app_deleted', appId, { space: spaceId, before: app });
  return { app, position, types: types.rows.map((t) => t.id), views: views.rows };
}

/** Puts a removed app back: a collection placed elsewhere since stays where it is. */
export async function restoreAppIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  was: RemovedApp,
): Promise<void> {
  const { app } = was;
  await c.query(
    `insert into apps (id, space_id, name, description, hue, icon, position) values ($1, $2, $3, $4, $5, $6, $7)`,
    [app.id, spaceId, app.name, app.description, app.hue, app.icon ?? null, was.position],
  );
  await c.query(
    `update types set app_id = $1, updated_at = now() where id = any($2::uuid[]) and space_id = $3 and app_id is null`,
    [app.id, was.types, spaceId],
  );
  for (const view of was.views) {
    await restoreViewIn(c, account, spaceId, view);
    await c.query('update views set position = $2 where id = $1', [view.id, view.position]);
  }
  await journal(c, account, 'structure.app_restored', app.id, { space: spaceId });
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
  const before = await c.query<App>(
    'select id, name, description, hue, icon from apps where id = $1 and space_id = $2 for update',
    [appId, spaceId],
  );
  if (!before.rows[0]) throw new AppError('app_not_found', 404);
  // What the change leaves out stays as it is.
  const { name, description, hue, icon } = before.rows[0];
  const kept = { name, description, hue, icon };
  const app = parseOrThrow(
    AppInput,
    { ...kept, ...(typeof input === 'object' && input ? input : {}) },
    'invalid_app',
  );
  const after = (
    await c.query<App>(
      'update apps set name = $2, description = $3, hue = $4, icon = $5 where id = $1 returning id, name, description, hue, icon',
      [appId, app.name, app.description, app.hue, app.icon],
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

export { TITLE_KEY };

const VIEW_COLUMNS =
  'id, app_id as "appId", type_id as "typeId", name, kind, filter, tables, mode, layout, pinned';

/** A view of the space, or null. */
export async function viewIn(c: Scoped, spaceId: string, viewId: string): Promise<View | null> {
  const row = await c.query<View>(
    `select ${VIEW_COLUMNS} from views where id = $1 and space_id = $2`,
    [viewId, spaceId],
  );
  return row.rows[0] ?? null;
}

type Scope = {
  appId: string | null;
  typeId: string | null;
  filter?: { types?: string[] | undefined };
};

/** The collections a view shows: its app's with those it names elsewhere, or its one collection. */
async function scopeTypes(c: Scoped, spaceId: string, scope: Scope): Promise<Type[]> {
  if (scope.appId && scope.typeId) throw new AppError('invalid_view', 400, { path: 'scope' });
  // Neither: the whole space, every collection.
  if (!scope.appId && !scope.typeId) return typesOf(c, spaceId);
  if (scope.appId) {
    const app = await c.query('select 1 from apps where id = $1 and space_id = $2', [
      scope.appId,
      spaceId,
    ]);
    if (!app.rowCount) throw new AppError('app_not_found', 404);
    const types = await typesOf(c, spaceId);
    const views = await c.query<View>(
      `select ${VIEW_COLUMNS} from views where app_id = $1 and space_id = $2`,
      [scope.appId, spaceId],
    );
    const asked = scope.filter?.types ?? [];
    if (asked.some((id) => !types.some((t) => t.id === id)))
      throw new AppError('type_not_found', 404);
    return typesOfApp(scope.appId, types, [
      ...views.rows,
      { appId: scope.appId, filter: { types: asked } },
    ]);
  }
  const type = (await typesOf(c, spaceId)).find((t) => t.id === scope.typeId);
  if (!type) throw new AppError('type_not_found', 404);
  return [type];
}

/** Checks that the layout fits the collections the view shows. */
async function checkViewKind(c: Scoped, spaceId: string, scope: Scope, kind: ViewKind) {
  if (!viewKindsFor(await scopeTypes(c, spaceId, scope)).includes(kind))
    throw new AppError('view_kind_unavailable', 400, { kind });
}

/** Checks that each collection's settings ask what its fields can give (spec 033). */
async function checkTables(c: Scoped, spaceId: string, scope: Scope, tables: ViewTables) {
  if (!Object.keys(tables).length) return;
  const types = await scopeTypes(c, spaceId, scope);
  const every = await typesOf(c, spaceId);
  const linked = { fields: (id: string) => every.find((t) => t.id === id)?.fields };
  for (const [id, settings] of Object.entries(tables)) {
    const type = types.find((t) => t.id === id);
    if (!type) throw new AppError('type_not_found', 404);
    const problem = tableProblem(type.fields, settings, linked);
    if (problem) throw new AppError('invalid_table', 400, { ...problem, type: id });
  }
}

/**
 * Checks what a layout needs (spec 042): a chart reads one of the view's collections and asks what its
 * fields can give; a tracker's log or rows are among them; a dashboard shows views of this space, never another dashboard.
 */
async function checkLayout(
  c: Scoped,
  spaceId: string,
  scope: Scope,
  kind: ViewKind,
  layout: ViewLayout,
) {
  if (kind === 'chart' && !layout.chart)
    throw new AppError('invalid_layout', 400, { code: 'chart_missing', field: 'chart' });
  if (layout.chart) {
    const type = (await scopeTypes(c, spaceId, scope)).find((t) => t.id === layout.chart!.type);
    if (!type) throw new AppError('type_not_found', 404);
    const problem = chartProblem(type.fields, layout.chart);
    if (problem) throw new AppError('invalid_layout', 400, { ...problem, type: type.id });
  }
  if (kind === 'tracker' && !layout.track)
    throw new AppError('invalid_layout', 400, { code: 'track_missing', field: 'track' });
  if (layout.track) {
    // The log is in the view's collections, or the rows it points to are.
    const mine = new Set((await scopeTypes(c, spaceId, scope)).map((t) => t.id));
    const every = await typesOf(c, spaceId);
    const log = every.find((t) => t.id === layout.track!.type);
    const link = log?.fields.find((f) => f.key === layout.track!.row);
    const rows = link?.kind === 'link' ? every.find((t) => t.id === link.target) : undefined;
    if (!log || !(mine.has(log.id) || (rows && mine.has(rows.id))))
      throw new AppError('type_not_found', 404);
    const problem = trackProblem(layout.track, log.fields, rows?.fields);
    if (problem) throw new AppError('invalid_layout', 400, { ...problem, type: log.id });
  }
  if (kind === 'tree' && !layout.tree)
    throw new AppError('invalid_layout', 400, { code: 'tree_missing', field: 'tree' });
  if (layout.tree) {
    const type = (await scopeTypes(c, spaceId, scope)).find((t) => t.id === layout.tree!.type);
    if (!type) throw new AppError('type_not_found', 404);
    const problem = treeProblem(layout.tree, type);
    if (problem) throw new AppError('invalid_layout', 400, { ...problem, type: type.id });
  }
  if (layout.spans) {
    const mine = await scopeTypes(c, spaceId, scope);
    for (const [id, span] of Object.entries(layout.spans)) {
      const type = mine.find((t) => t.id === id);
      if (!type) throw new AppError('type_not_found', 404);
      const problem = spanProblem(type.fields, span);
      if (problem) throw new AppError('invalid_layout', 400, { ...problem, type: id });
    }
  }
  const cards = (layout.blocks ?? []).filter(isOwnCard);
  if (cards.length) {
    const mine = await scopeTypes(c, spaceId, scope);
    for (const card of cards) {
      const type = mine.find((t) => t.id === cardType(card));
      if (!type) throw new AppError('type_not_found', 404);
      const problem = cardProblem(type.fields, card);
      if (problem) throw new AppError('invalid_layout', 400, { ...problem, type: type.id });
    }
  }
  const views = (layout.blocks ?? []).flatMap((b) => ('view' in b ? [b.view] : []));
  if (views.length) {
    const found = await c.query<{ id: string }>(
      `select id from views where space_id = $1 and id = any($2::uuid[]) and kind <> 'overview'`,
      [spaceId, views],
    );
    const missing = views.find((v) => !found.rows.some((r) => r.id === v));
    if (missing) throw new AppError('invalid_layout', 400, { code: 'block', field: missing });
  }
}

/** Saves a view of an app inside a caller's transaction (the single pipe). */
export async function createViewIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  input: unknown,
  id: string = randomUUID(),
): Promise<View> {
  const view = parseOrThrow(ViewInput, input, 'invalid_view');
  await checkViewKind(c, spaceId, view, view.kind);
  await checkTables(c, spaceId, view, view.tables);
  await checkLayout(c, spaceId, view, view.kind, view.layout);
  const row = (
    await c.query<View>(
      `insert into views (space_id, app_id, type_id, name, kind, filter, tables, pinned, mode, layout, id, position)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
         (select count(*) from views where space_id = $1 and app_id is not distinct from $2
            and type_id is not distinct from $3))
       returning ${VIEW_COLUMNS}`,
      [
        spaceId,
        view.appId,
        view.typeId,
        view.name,
        view.kind,
        view.filter,
        view.tables,
        view.pinned,
        view.mode,
        view.layout,
        id,
      ],
    )
  ).rows[0]!;
  await journal(c, account, 'structure.view_created', row.id, { space: spaceId, after: row });
  return row;
}

/**
 * Renames a view, changes its layout, filter, settings or pin; returns before and after. Undoing
 * (`exact`) puts back what was there, even for a field removed since.
 */
export async function updateViewIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  viewId: string,
  input: unknown,
  exact = false,
): Promise<{ before: View; after: View }> {
  const before = await viewIn(c, spaceId, viewId);
  if (!before) throw new AppError('view_not_found', 404);
  // What the change leaves out stays as it is.
  const given = (input as { tables?: unknown }).tables ?? (exact ? before.tables : {});
  const { layout } = input as { layout?: object };
  const next = parseOrThrow(
    ViewInput,
    {
      name: before.name,
      kind: before.kind,
      filter: before.filter,
      mode: before.mode,
      pinned: before.pinned,
      ...(input as object),
      tables: exact ? given : { ...before.tables, ...(given as object) },
      // Each layout keeps its own settings: changing a chart leaves the blocks as they were.
      layout: exact && layout ? layout : { ...before.layout, ...layout },
      appId: before.appId,
      typeId: before.typeId,
    },
    'invalid_view',
  );
  if (!exact) {
    // The collections it names are of this space.
    if (next.filter.types && next.appId) await scopeTypes(c, spaceId, next);
    if (next.kind !== before.kind) await checkViewKind(c, spaceId, next, next.kind);
    await checkTables(c, spaceId, next, given as ViewTables);
    if (layout || next.kind !== before.kind)
      await checkLayout(c, spaceId, next, next.kind, next.layout);
  }
  const after = (
    await c.query<View>(
      `update views set name = $2, kind = $3, filter = $4, tables = $5, pinned = $6, mode = $7, layout = $8
       where id = $1
       returning ${VIEW_COLUMNS}`,
      [viewId, next.name, next.kind, next.filter, next.tables, next.pinned, next.mode, next.layout],
    )
  ).rows[0]!;
  await journal(c, account, 'structure.view_updated', viewId, { space: spaceId, before, after });
  return { before, after };
}

/** Removes a view; the entries it showed are untouched. */
export async function deleteViewIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  viewId: string,
): Promise<View> {
  const row = (
    await c.query<View>(
      `delete from views where id = $1 and space_id = $2 returning ${VIEW_COLUMNS}`,
      [viewId, spaceId],
    )
  ).rows[0];
  if (!row) throw new AppError('view_not_found', 404);
  await journal(c, account, 'structure.view_deleted', viewId, { space: spaceId, before: row });
  return row;
}

/** Puts a removed view back with its id (undoing its removal); what it shows must still exist. */
export async function restoreViewIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  view: View,
): Promise<void> {
  const scope = { appId: view.appId ?? null, typeId: view.typeId ?? null };
  try {
    await scopeTypes(c, spaceId, scope);
  } catch {
    throw new AppError('changed_since', 409, {
      what: scope.appId ? 'app' : 'type',
      id: scope.appId ?? scope.typeId,
    });
  }
  await c.query(
    `insert into views (id, space_id, app_id, type_id, name, kind, filter, tables, pinned, mode, layout)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      view.id,
      spaceId,
      scope.appId,
      scope.typeId,
      view.name,
      view.kind,
      view.filter ?? {},
      view.tables ?? {},
      view.pinned ?? false,
      view.mode ?? null,
      view.layout ?? {},
    ],
  );
  await journal(c, account, 'structure.view_restored', view.id, { space: spaceId, after: view });
}

const SKILL_COLUMNS =
  'id, name, description, body, category, to_char(updated_at, \'YYYY-MM-DD"T"HH24:MI:SS"Z"\') as "updatedAt"';

/** One skill of a space, or null. */
export async function skillIn(c: Scoped, spaceId: string, id: string): Promise<Skill | null> {
  return (
    (
      await c.query<Skill>(`select ${SKILL_COLUMNS} from skills where id = $1 and space_id = $2`, [
        id,
        spaceId,
      ])
    ).rows[0] ?? null
  );
}

/** Saves a skill inside a caller's transaction (the single pipe). */
export async function createSkillIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<Skill> {
  const skill = parseOrThrow(SkillInput, input, 'invalid_skill');
  const row = (
    await c.query<Skill>(
      `insert into skills (space_id, name, description, body, category) values ($1, $2, $3, $4, $5)
       returning ${SKILL_COLUMNS}`,
      [spaceId, skill.name, skill.description, skill.body, skill.category],
    )
  ).rows[0]!;
  await journal(c, account, 'structure.skill_created', row.id, { space: spaceId });
  return row;
}

/** Changes what a skill's change names; returns before and after. */
export async function updateSkillIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  id: string,
  input: unknown,
): Promise<{ before: Skill; after: Skill }> {
  const before = await skillIn(c, spaceId, id);
  if (!before) throw new AppError('skill_not_found', 404);
  const patch = parseOrThrow(SkillPatch, input, 'invalid_skill');
  const after = (
    await c.query<Skill>(
      `update skills set name = $2, description = $3, body = $4, category = $5, updated_at = now() where id = $1
       returning ${SKILL_COLUMNS}`,
      [
        id,
        patch.name ?? before.name,
        patch.description ?? before.description,
        patch.body ?? before.body,
        patch.category ?? before.category,
      ],
    )
  ).rows[0]!;
  await journal(c, account, 'structure.skill_updated', id, { space: spaceId });
  return { before, after };
}

/** Removes a skill; a routine that points to it is refused at its next use. */
export async function deleteSkillIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  id: string,
): Promise<Skill> {
  const row = (
    await c.query<Skill>(
      `delete from skills where id = $1 and space_id = $2 returning ${SKILL_COLUMNS}`,
      [id, spaceId],
    )
  ).rows[0];
  if (!row) throw new AppError('skill_not_found', 404);
  await journal(c, account, 'structure.skill_deleted', id, { space: spaceId });
  return row;
}

/** Puts a removed skill back with its id (undoing its removal). */
export async function restoreSkillIn(
  c: Scoped,
  account: Account,
  spaceId: string,
  skill: Skill,
): Promise<void> {
  await c.query(
    `insert into skills (id, space_id, name, description, body, category)
     values ($1, $2, $3, $4, $5, $6)`,
    // One removed before spec 080 has no category in the journal.
    [skill.id, spaceId, skill.name, skill.description, skill.body, skill.category ?? ''],
  );
  await journal(c, account, 'structure.skill_restored', skill.id, { space: spaceId });
}
