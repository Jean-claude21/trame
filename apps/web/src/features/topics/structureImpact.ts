import { type Entry, type Type, isComputed, isRequired } from '@/shared/data/shapes.ts';

import * as m from '@/paraglide/messages.js';
import { type Pending } from './StructureAbout.tsx';

/** What the waiting changes touch, one sentence each. */
export function impactOf(
  types: Type[],
  pending: Record<string, Pending[]>,
  entries: Entry[],
): string[] {
  const count = (typeId: string) => entries.filter((e) => e.typeId === typeId).length;
  const filled = (typeId: string, key: string) =>
    entries.filter((e) => e.typeId === typeId && e.values[key] !== undefined).length;
  return types.flatMap((t) =>
    (pending[t.id] ?? []).map((p) => {
      const n = count(t.id);
      if (p.op === 'add')
        return (isComputed(p.field) ? m.impact_add_computed : m.impact_add)({
          label: p.field.label,
          count: n,
          type: t.name,
        });
      const field = t.fields.find((f) => f.key === p.key);
      // Made required: how many entries have nothing there yet; they stay as they are.
      if (p.op === 'edit' && field && isRequired(p.field) && !isRequired(field))
        return m.impact_required({ label: p.field.label, count: n - filled(t.id, p.key) });
      if (p.op === 'edit')
        return field && field.label !== p.field.label
          ? m.impact_rename({ from: field.label, to: p.field.label, count: n })
          : m.impact_edit({ label: p.field.label, count: n });
      return m.impact_remove({ label: field?.label ?? p.key, count: filled(t.id, p.key) });
    }),
  );
}
