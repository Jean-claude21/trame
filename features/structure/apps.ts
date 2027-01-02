import { randomUUID } from 'node:crypto';
import { type Scoped, AppError, type Database, withSystem } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { hueFor } from '@trame/contracts';
import { requireRole } from '@trame/spaces';
import { AppInput } from './domain.ts';
import { type App, parseOrThrow, journal, type View, VIEW_COLUMNS } from './application.ts';
import { restoreViewIn } from './views.ts';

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
    hueFor(
      app.name,
      (
        await c.query<{ hue: number }>('select hue from apps where space_id = $1', [spaceId])
      ).rows.map((a) => a.hue),
      app.icon,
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
