import type { App } from '@/shared/data/shapes.ts';

import { type Finding } from '@trame/contracts';

import type { Type } from '@/shared/data/shapes.ts';

import * as m from '@/paraglide/messages.js';

/** A point worth a look, said in words. */
export function findingText(
  f: Finding,
  { apps, types }: Readonly<{ apps: App[]; types: Type[] }>,
): { title: string; body: string } {
  const typeOf = (id: string) => types.find((t) => t.id === id);
  const appName = (id: string) => apps.find((a) => a.id === id)?.name ?? '';
  const fieldLabel = (type: string, key: string) =>
    typeOf(type)?.fields.find((f) => f.key === key)?.label ?? key;
  const name = (id: string) => typeOf(id)?.name ?? '';
  const names = (ids: string[]) => ids.map(name).join(', ');
  switch (f.code) {
    case 'loose':
      return {
        title: m.map_f_loose_t({ type: name(f.types[0]), count: f.count }),
        body: m.map_f_loose_b({
          fields: f.links.map((l) => fieldLabel(f.types[0], l)).join(', '),
        }),
      };
    case 'mixed':
      return {
        title: m.map_f_mixed_t({ field: fieldLabel(f.types[0], f.field) }),
        body: m.map_f_mixed_b({ type: name(f.types[0]) }),
      };
    case 'belongs':
      return {
        title: m.map_f_belongs_t({ type: name(f.types[0]), app: appName(f.app) }),
        body: m.map_f_belongs_b({ app: appName(f.app) }),
      };
    case 'rollup':
      return {
        title: m.map_f_rollup_t({ type: name(f.types[0]) }),
        body: m.map_f_rollup_b({
          from: name(f.types[1]),
          field: fieldLabel(f.types[1], f.of),
          link: fieldLabel(f.types[1], f.link),
        }),
      };
    case 'deadline':
      return {
        title: m.map_f_deadline_t({ field: fieldLabel(f.types[0], f.field) }),
        body: m.map_f_deadline_b({ type: name(f.types[0]) }),
      };
    case 'hub':
      return { title: m.map_f_hub_t({ types: names(f.types) }), body: m.map_f_hub_b() };
    case 'empty':
      return {
        title: m.map_f_empty_t({ count: f.types.length, all: types.length }),
        body: m.map_f_empty_b({ types: names(f.types) }),
      };
    case 'idle':
      return { title: m.map_f_idle_t(), body: m.map_f_idle_b() };
  }
}
