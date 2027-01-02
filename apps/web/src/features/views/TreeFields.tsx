import { treeLinks, treeProblem, type TreeSettings } from '@trame/contracts';
import type { Field, Structure, Type } from '@/shared/data/shapes.ts';
import { keyFrom } from '@/shared/words/views.ts';
import * as m from '@/paraglide/messages.js';

/** What holds a tree while it is set up: « link:type:field », or « new:type », whose link Trame adds. */
export function startTree(types: Type[], saved?: TreeSettings): string {
  const kept = types.find((t) => t.id === saved?.type);
  if (saved && kept && !treeProblem(saved, kept)) return `link:${saved.type}:${saved.link}`;
  for (const type of types) {
    const link = treeLinks(type)[0];
    if (link) return `link:${type.id}:${link.key}`;
  }
  return `new:${types[0]?.id ?? ''}`;
}

/** The field to add first when there is none, and the settings the view keeps. */
export function treePlan(
  draft: string,
  structure: Structure,
): { ops: object[]; settings: TreeSettings } {
  const [how, id, link] = draft.split(':') as [string, string, string?];
  if (how === 'link') return { ops: [], settings: { type: id, link: link! } };
  const type = structure.types.find((t) => t.id === id)!;
  const key = keyFrom(m.tree_field(), new Set(type.fields.map((f) => f.key)));
  const field = { key, label: m.tree_field(), kind: 'link', target: id };
  return {
    ops: [{ op: 'type.update', type: id, values: { fields: [...type.fields, field] } }],
    settings: { type: id, link: key },
  };
}

export function TreeFields({
  draft,
  types,
  onChange,
}: Readonly<{ draft: string; types: Type[]; onChange: (draft: string) => void }>) {
  return (
    <label className="field">
      <span>{m.tree_what()}</span>
      <select className="finp" value={draft} onChange={(e) => onChange(e.target.value)}>
        {types.flatMap((type) => {
          const links = treeLinks<Field>(type);
          return links.length
            ? links.map((f) => (
                <option key={`${type.id}:${f.key}`} value={`link:${type.id}:${f.key}`}>
                  {m.tree_existing({ name: type.name, field: f.label })}
                </option>
              ))
            : [
                <option key={type.id} value={`new:${type.id}`}>
                  {m.tree_new({ name: type.name })}
                </option>,
              ];
        })}
      </select>
    </label>
  );
}
