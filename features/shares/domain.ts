import { z } from 'zod';
import {
  type TopicMark,
  keptEntries,
  pruneSettings,
  tableProblem,
  viewKindsFor,
  whereEntries,
  type Linked,
  type TableSettings,
} from '@trame/contracts';

/** What can be shared: an app and its collections, a collection on its own, a view, an entry. */
export const PARTS = ['app', 'type', 'view', 'entry'] as const;
export type PartKind = (typeof PARTS)[number];
export const RIGHTS = ['read', 'edit'] as const;
export type ShareRight = (typeof RIGHTS)[number];
/** The fields shown, by collection. */
export type FieldsShown = Record<string, string[]>;

const Shown = z.record(z.uuid(), z.array(z.string().min(1).max(60)).max(200));
export const PartOf = z.object({ kind: z.enum(PARTS), target: z.uuid() });
export const ShareInput = PartOf.extend({
  email: z
    .string()
    .trim()
    .max(254)
    .pipe(z.email())
    .transform((value) => value.toLowerCase()),
  right: z.enum(RIGHTS).default('read'),
  /** Left out: a table's columns, or every field. */
  fields: Shown.optional(),
  timeZone: z.string().max(60).default('UTC'),
});
export const SharePatch = z.object({
  right: z.enum(RIGHTS).optional(),
  fields: Shown.optional(),
});

interface AField {
  key: string;
  label: string;
  kind: string;
  required?: boolean | undefined;
}
interface AType {
  id: string;
  appId: string | null;
  name: string;
  fields: AField[];
}
interface AView {
  id: string;
  appId: string | null;
  typeId: string | null;
  name: string;
  kind: string;
  filter: {
    types?: string[] | undefined;
    open?: boolean | undefined;
    unsure?: boolean | undefined;
    when?: 'past' | 'today' | 'week' | 'future' | undefined;
  };
  tables: Record<string, TableSettings>;
  layout: object;
}
interface AnEntry {
  id: string;
  typeId: string;
  values: Record<string, unknown>;
  provenance: Record<string, { how: string }>;
  createdAt: Date;
}
export interface Shape<T extends AType = AType, V extends AView = AView> {
  apps: { id: string; name: string; hue: number; icon: TopicMark | null }[];
  types: T[];
  views: V[];
}

const inApp = (shape: Shape, id: string) => shape.types.filter((t) => t.appId === id);

/** The collections a part shows, before its fields are chosen; empty when it is gone. */
export function typesOfPart<T extends AType, V extends AView>(
  shape: Shape<T, V>,
  part: { kind: PartKind; target: string },
  entryType?: string,
): T[] {
  const { types } = shape;
  if (part.kind === 'type') return types.filter((t) => t.id === part.target);
  if (part.kind === 'app') return inApp(shape, part.target) as T[];
  if (part.kind === 'entry') return types.filter((t) => t.id === entryType);
  const view = shape.views.find((v) => v.id === part.target);
  if (!view) return [];
  const own = view.appId
    ? (inApp(shape, view.appId) as T[])
    : view.typeId
      ? types.filter((t) => t.id === view.typeId)
      : types;
  return view.filter.types?.length ? own.filter((t) => view.filter.types!.includes(t.id)) : own;
}

/** What is shown when nobody chose: the fields a view shows, else every field. */
export function firstFields(types: AType[], view?: AView): FieldsShown {
  return Object.fromEntries(
    types.map((t) => {
      const columns = view?.tables[t.id]?.columns;
      const keys = t.fields.map((f) => f.key);
      return [t.id, columns ? keys.filter((k) => k === 'title' || columns.includes(k)) : keys];
    }),
  );
}

/** The choice as it can be kept: real fields only, and always the name one opens an entry by. */
export function goodFields(types: AType[], asked: FieldsShown): FieldsShown {
  return Object.fromEntries(
    types
      .filter((t) => asked[t.id])
      .map((t) => [
        t.id,
        t.fields.filter((f) => f.key === 'title' || asked[t.id]!.includes(f.key)).map((f) => f.key),
      ]),
  );
}

const COMPUTED = ['formula', 'rollup'];
/** What a computed field reads is not told: it may name fields that are not shown. */
function bare<F extends AField>(field: F): F {
  if (field.kind === 'formula') return { ...field, expr: '' };
  if (field.kind !== 'rollup') return field;
  const rest: Record<string, unknown> = Object.fromEntries(Object.entries(field));
  rest.from = { link: '' };
  for (const key of ['of', 'where', 'rates']) delete rest[key];
  return rest as unknown as F;
}

/** Whether a setting names something that is not shown. */
function names(value: unknown, hidden: Set<string>): boolean {
  if (typeof value === 'string') return hidden.has(value);
  if (Array.isArray(value)) return value.some((v) => names(v, hidden));
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.entries(value).some(([k, v]) => hidden.has(k) || names(v, hidden))
  );
}

/** A view as the guest gets it: nothing about what is not shown; null when it could not tell the truth. */
function shownView<V extends AView>(
  view: V,
  before: AType[],
  after: AType[],
  /** What it keeps was already sorted out by Trame. */
  kept: boolean,
): V | null {
  const tables: Record<string, TableSettings> = {};
  let whole = true;
  for (const type of after) {
    const asked = view.tables[type.id];
    if (!asked) continue;
    const { where, ...rest } = asked;
    // A condition on another collection, or on a field that is not shown, cannot be read there.
    const good = pruneSettings(type.fields, kept ? rest : asked);
    if (!kept && JSON.stringify(good.where) !== JSON.stringify(where)) whole = false;
    tables[type.id] = good;
  }
  const read = (kind: string) =>
    before.every((t) => {
      const mine = t.fields.filter((f) => f.kind === kind).length;
      const seen = after.find((a) => a.id === t.id)?.fields.filter((f) => f.kind === kind).length;
      return !after.some((a) => a.id === t.id) || mine === seen;
    });
  const { types, open, when, unsure } = view.filter;
  if (!kept && (unsure || (open && !read('checkbox')) || (when && !read('date')))) whole = false;
  if (!kept && !whole) return null;
  const hidden = new Set(
    before.flatMap((t) => {
      const shown = after.find((a) => a.id === t.id);
      return shown
        ? t.fields.filter((f) => !shown.fields.some((s) => s.key === f.key)).map((f) => f.key)
        : [t.id];
    }),
  );
  // The same key may be shown in one collection and not in another: the shown one wins.
  for (const t of after) for (const f of t.fields) hidden.delete(f.key);
  return {
    ...view,
    filter: kept
      ? {}
      : {
          ...(types ? { types: types.filter((id) => after.some((t) => t.id === id)) } : {}),
          ...(open ? { open } : {}),
          ...(when ? { when } : {}),
        },
    tables,
    layout: Object.fromEntries(
      Object.entries(view.layout).flatMap(([key, v]) =>
        // A card of a dashboard that reads what is not shown goes alone (spec 088).
        key === 'blocks'
          ? [[key, (v as unknown[]).filter((block) => !names(block, hidden))]]
          : names(v, hidden)
            ? []
            : [[key, v]],
      ),
    ),
  };
}

/** The structure a guest reads: these collections, these fields, the views that only need them. */
export function shownShape<T extends AType, V extends AView>(
  shape: Shape<T, V>,
  part: { kind: PartKind; target: string },
  shown: FieldsShown,
  entryType?: string,
): { app: Shape['apps'][number] | null; types: T[]; views: V[] } {
  const before = typesOfPart(shape, part, entryType);
  const types = before
    .filter((t) => shown[t.id])
    .map((t) => ({
      ...t,
      appId: part.kind === 'app' ? t.appId : null,
      aliases: [],
      description: '',
      keptReason: null,
      templates: [],
      fields: t.fields.filter((f) => shown[t.id]!.includes(f.key)).map(bare),
    }));
  const possible = viewKindsFor(types as never);
  const fits = (v: V) => (possible as string[]).includes(v.kind);
  const asked = shape.views.find((v) => v.id === part.target);
  const candidates =
    part.kind === 'view'
      ? asked
        ? [asked, ...blocksOf(shape, asked)]
        : []
      : part.kind === 'entry'
        ? []
        : shape.views.filter((v) =>
            part.kind === 'app'
              ? v.appId === part.target || types.some((t) => t.id === v.typeId)
              : v.typeId === part.target,
          );
  const views = candidates.flatMap((v) => {
    const good = shownView(v, before, types, part.kind === 'view' && v === asked);
    if (!good || !fits(good)) return [];
    return [part.kind === 'view' ? { ...good, appId: null, typeId: null } : good];
  });
  return {
    app: part.kind === 'app' ? (shape.apps.find((a) => a.id === part.target) ?? null) : null,
    types,
    views,
  };
}

/** The views a dashboard shows inside itself. */
function blocksOf<T extends AType, V extends AView>(shape: Shape<T, V>, view: V): V[] {
  const { blocks = [] } = view.layout as { blocks?: { view?: string }[] };
  return shape.views.filter((v) => v.id !== view.id && blocks.some((b) => b.view === v.id));
}

/** The entries of the part, read with the eyes and the day of who shares. */
export function entriesOfPart<E extends AnEntry>(
  entries: E[],
  types: AType[],
  part: { kind: PartKind; target: string },
  view: AView | undefined,
  today: string,
  linked: Linked,
): E[] {
  if (part.kind === 'entry') return entries.filter((e) => e.id === part.target);
  const mine = entries.filter((e) => types.some((t) => t.id === e.typeId));
  if (!view) return mine;
  const kept = keptEntries(mine, types as never, { ...view.filter, types: undefined }, today);
  return types.flatMap((t) => {
    const where = view.tables[t.id]?.where;
    // A condition that no longer reads (its field was removed) would be passed over, and the view
    // would open wider than what was shared: nothing shows until it is put right.
    if (where && tableProblem(t.fields as never, { where }, linked)) return [];
    return whereEntries(
      kept.filter((e) => e.typeId === t.id),
      t.fields as never,
      where,
      today,
      linked,
    );
  });
}

/** One entry with the values shown, and nothing of where they come from. */
export function shownEntry<E extends AnEntry>(entry: E, shown: FieldsShown): E {
  const keys = shown[entry.typeId] ?? [];
  return {
    ...entry,
    values: Object.fromEntries(Object.entries(entry.values).filter(([k]) => keys.includes(k))),
    provenance: {},
  };
}

/** Whether a guest may write this field: never a computed one, a file, a person, or a link outside. */
export const writable = (field: { kind: string; target?: string }, types: { id: string }[]) =>
  !COMPUTED.includes(field.kind) &&
  field.kind !== 'file' &&
  field.kind !== 'person' &&
  (field.kind !== 'link' || types.some((t) => t.id === field.target));

/** Whether a guest can add there: nothing asked for may be a field they cannot fill. */
export const canAddTo = (whole: AType, types: { id: string }[], shown: FieldsShown): boolean =>
  whole.fields.every(
    (f) =>
      !(f.required ?? f.key === 'title') ||
      ('default' in f && f.default !== undefined && f.kind !== 'person') ||
      (Boolean(shown[whole.id]?.includes(f.key)) && writable(f, types)),
  );

/** The day it is for who shares. */
export function dayIn(timeZone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
