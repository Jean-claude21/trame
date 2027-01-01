import { typesOfApp, type Visual } from '@trame/contracts';
import { exampleCell } from './topics.ts';
import type { Field, Structure, Type, View } from '@trame/structure';

export type Drawn = Extract<Visual, { kind: 'structure' }>;
type Mark = 'new' | 'changed' | 'gone';
type Raw = Record<string, unknown>;

type Held = Pick<Type, 'id' | 'name' | 'description'> & { fields: Field[] };

const cut = (words: string, max: number) =>
  words.length > max ? `${words.slice(0, max - 1)}…` : words;

/** A field as it is drawn: what it holds, and what it points to by name. */
function drawnField(
  f: Field,
  of: Held,
  types: Held[],
  mark?: Mark,
): Drawn['collections'][0]['fields'][0] {
  const byId = (id: string | undefined) => types.find((t) => t.id === id);
  const base = {
    label: f.label,
    kind: f.kind,
    ...(f.required || f.key === 'title' ? { required: true } : {}),
    ...(mark ? { mark } : {}),
  };
  switch (f.kind) {
    case 'choice':
      return { ...base, options: f.options, ...(f.multiple ? { multiple: true } : {}) };
    case 'link':
      return { ...base, to: byId(f.target)?.name ?? '', ...(f.multiple ? { multiple: true } : {}) };
    case 'rollup': {
      const link = of.fields.find((x) => x.key === f.from.link);
      const source = byId(f.from.type ?? (link?.kind === 'link' ? link.target : undefined));
      const read = source?.fields.find((x) => x.key === f.of)?.label;
      return { ...base, to: source?.name ?? '', op: f.op, ...(read ? { detail: read } : {}) };
    }
    case 'formula':
      return { ...base, detail: cut(f.expr, 240) };
    case 'money':
      return { ...base, detail: f.currency };
    case 'number':
      return { ...base, ...(f.unit ? { detail: f.unit } : {}) };
    default:
      return base;
  }
}

const drawnType = (
  t: Held,
  types: Held[],
  mark?: Mark,
  marks: (key: string) => Mark | undefined = () => undefined,
  gone: Field[] = [],
): Drawn['collections'][0] => ({
  name: t.name,
  ...(t.description ? { note: cut(t.description, 240) } : {}),
  ...(mark ? { mark } : {}),
  fields: [
    ...t.fields.map((f) => drawnField(f, t, types, marks(f.key))),
    ...gone.map((f) => drawnField(f, t, types, 'gone')),
  ],
});

/** What an app, one collection or the whole space holds, as it is now. */
export function drawnOf(
  structure: Structure,
  of: { app?: string; type?: string } = {},
): Drawn | null {
  const said = (x: { id: string; name: string }, id: string) =>
    x.id === id || x.name.toLowerCase() === id.trim().toLowerCase();
  const app = of.app ? structure.apps.find((a) => said(a, of.app!)) : undefined;
  const type = of.type ? structure.types.find((t) => said(t, of.type!)) : undefined;
  if ((of.app && !app) || (of.type && !type)) return null;
  const types = type
    ? [type]
    : (app ? typesOfApp(app.id, structure.types, structure.views) : structure.types).slice(0, 24);
  if (!types.length) return null;
  const views = structure.views.filter((v) =>
    app ? v.appId === app.id : type ? v.typeId === type.id : false,
  );
  return {
    kind: 'structure',
    held: true,
    ...(app || type ? { title: (app ?? type)!.name } : {}),
    collections: types.map((t) => drawnType(t, structure.types)),
    ...(views.length
      ? { views: views.slice(0, 40).map((v) => ({ name: v.name, kind: v.kind })) }
      : {}),
  };
}

/** What a Change on the structure would leave, each part it touches marked. */
export function drawnChange(structure: Structure, ops: Raw[]): Drawn | null {
  const before = new Map<string, Held>(structure.types.map((t) => [t.id, t]));
  const after = new Map(before);
  const touched = new Set<string>();
  const views: NonNullable<Drawn['views']> = [];
  const names: string[] = [];
  const examples = new Map<string, Raw[]>();
  const holders = new Set<string>();
  for (const op of ops) {
    const values = op.values as Partial<Type & View> | undefined;
    if (op.op === 'app.create') names.push((op.app as { name: string }).name);
    if (op.op === 'type.create' && typeof op.id === 'string') {
      const type = op.type as Type;
      after.set(op.id, { ...type, id: op.id, description: type.description ?? '' });
      touched.add(op.id);
      if (Array.isArray(op.examples)) examples.set(op.id, op.examples as Raw[]);
      if (type.appId) holders.add(type.appId);
    }
    if (op.op === 'type.update') {
      const was = after.get(String(op.type));
      if (!was) continue;
      after.set(was.id, {
        ...was,
        ...(values?.name ? { name: values.name } : {}),
        ...(values?.description !== undefined ? { description: values.description } : {}),
        ...(values?.fields ? { fields: values.fields } : {}),
      });
      touched.add(was.id);
    }
    if (op.op === 'view.create') {
      const view = op.view as View;
      views.push({ name: view.name, kind: view.kind, mark: 'new' });
    }
    if (op.op === 'view.update' || op.op === 'view.delete') {
      const view = structure.views.find((v) => v.id === op.view);
      if (view)
        views.push({
          name: values?.name ?? view.name,
          kind: values?.kind ?? view.kind,
          mark: op.op === 'view.delete' ? 'gone' : 'changed',
        });
    }
  }
  if (!touched.size) return null;
  const all = [...after.values()];
  const same = (a: Field, b: Field) => JSON.stringify(a) === JSON.stringify(b);
  const app = structure.apps.find((a) => holders.size === 1 && holders.has(a.id));
  const title = names[0] ?? app?.name;
  return {
    kind: 'structure',
    ...(title ? { title } : {}),
    collections: [...touched].slice(0, 24).map((id) => {
      const now = after.get(id)!;
      const was = before.get(id);
      const rows = examples.get(id);
      if (!was)
        return {
          ...drawnType(now, all, 'new'),
          ...(rows?.length
            ? { examples: rows.map((row) => now.fields.map((f) => exampleCell(f, row[f.key]))) }
            : {}),
        };
      const old = new Map(was.fields.map((f) => [f.key, f]));
      const keys = new Set(now.fields.map((f) => f.key));
      return drawnType(
        now,
        all,
        'changed',
        (key) => {
          const f = old.get(key);
          return !f
            ? 'new'
            : same(
                  f,
                  now.fields.find((x) => x.key === key)!,
                )
              ? undefined
              : 'changed';
        },
        was.fields.filter((f) => !keys.has(f.key)),
      );
    }),
    ...(views.length ? { views: views.slice(0, 40) } : {}),
  };
}

/** The same in words, for an assistant without our drawings: it can show it in its own way. */
export const drawnLines = (d: Drawn): string[] => [
  ...d.collections.flatMap((c) => [
    `- ${c.name}${c.mark ? ` (${c.mark})` : ''}`,
    ...c.fields.map(
      (f) =>
        `  · ${f.label}: ${f.kind}${f.op ? ` ${f.op}` : ''}${f.to ? ` → ${f.to}${f.multiple ? ' (several)' : ''}` : ''}${f.options?.length ? ` [${f.options.join(', ')}]` : ''}${f.detail ? ` (${f.detail})` : ''}${f.mark && c.mark !== 'new' ? ` (${f.mark})` : ''}`,
    ),
    ...(c.examples ?? []).map(
      (row) => `  · example, not written: ${row.filter(Boolean).join(' · ')}`,
    ),
  ]),
  ...(d.views ?? []).map((v) => `- view ${v.name}: ${v.kind}${v.mark ? ` (${v.mark})` : ''}`),
];
