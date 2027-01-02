import { randomUUID } from 'node:crypto';
import { type Scoped, AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import {
  typesOfApp,
  tableProblem,
  type ViewLayout,
  chartProblem,
  trackProblem,
  treeProblem,
  spanProblem,
  isOwnCard,
  cardType,
  cardProblem,
} from '@trame/contracts';
import { type ViewKind, viewKindsFor } from './domain.ts';
import { type ViewTables, ViewInput } from './domain-views.ts';
import {
  type View,
  VIEW_COLUMNS,
  type Type,
  typesOf,
  parseOrThrow,
  journal,
} from './application.ts';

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
