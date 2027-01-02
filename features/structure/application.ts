import { type Scoped, recordJournal, type Database, withAccount, AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import type { Looks, TopicIcon, TopicMark, ViewLayout } from '@trame/contracts';
import { type Person, requireRole, listPeople } from '@trame/spaces';
import { Field, type Template, type ViewKind, TITLE_KEY } from './domain.ts';
import type { ViewFilter, ViewTables, CalendarMode } from './domain-views.ts';

export interface App {
  id: string;
  name: string;
  description: string;
  hue: number;
  icon: TopicMark | null;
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
  /** What the space knows of how its names look, beyond their words (spec 136). */
  looks: Looks;
}

export type TypeRow = {
  id: string;
  app_id: string | null;
  name: string;
  aliases: string[];
  description: string;
  fields: Field[];
  kept_reason: string | null;
  templates: Template[];
};

export const toType = (row: TypeRow): Type => ({
  id: row.id,
  appId: row.app_id,
  name: row.name,
  aliases: row.aliases,
  description: row.description,
  fields: row.fields,
  keptReason: row.kept_reason,
  templates: row.templates,
});

export async function journal(
  c: Scoped,
  account: Account,
  kind: string,
  subject: string,
  data: Record<string, unknown>,
) {
  await recordJournal(c, { accountId: account.id, actor: account.email, kind, subject, data });
}

export async function typesOf(c: Scoped, spaceId: string): Promise<Type[]> {
  const result = await c.query<TypeRow>(
    'select id, app_id, name, aliases, description, fields, kept_reason, templates from types where space_id = $1 order by created_at, id',
    [spaceId],
  );
  return result.rows.map(toType);
}

export async function looksIn(c: Scoped, spaceId: string): Promise<Looks> {
  const { rows } = await c.query<{
    key: string;
    icons: TopicIcon[];
    hue: number | null;
    own: boolean;
  }>('select key, icons, hue, own from looks where space_id = $1', [spaceId]);
  return Object.fromEntries(rows.map(({ key, ...look }) => [key, look]));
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
    const looks = await looksIn(c, spaceId);
    return {
      apps: apps.rows,
      skills: skills.rows,
      types,
      views: views.rows,
      names: types.flatMap((t) => [t.name, ...t.aliases].map((name) => ({ name, typeId: t.id }))),
      people,
      looks,
    };
  });
}

export function parseOrThrow<T>(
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

export { TITLE_KEY };

export const VIEW_COLUMNS =
  'id, app_id as "appId", type_id as "typeId", name, kind, filter, tables, mode, layout, pinned';

export const SKILL_COLUMNS =
  'id, name, description, body, category, to_char(updated_at, \'YYYY-MM-DD"T"HH24:MI:SS"Z"\') as "updatedAt"';
