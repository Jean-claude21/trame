import type { Change, Field, Type, Effect, Value } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { formatTime, formatValue, typeById, whoOf } from '@/shared/words/format.ts';
import * as m from '@/paraglide/messages.js';

const fieldsOf = (type: Type | null): Field[] => type?.fields ?? [];

/**
 * What the entry was before it was sorted (audit 028): the first move of its history keeps the
 * collection it came from and its values then, so the person sees their own words beside what
 * was understood, who sorted it and when. Nothing shows for an entry never moved.
 */
export function EntryOrigin({ history }: Readonly<{ history: Change[] }>) {
  const { structure, viewer } = useConsole();
  const moves = history.filter(
    (h) => h.state === 'applied' && h.effects.some((e) => e.kind === 'entry.moved'),
  );
  const first = moves.at(-1);
  const effect = first?.effects.find((e) => e.kind === 'entry.moved') as
    (Effect & { from?: string; before?: { values?: Record<string, unknown> } }) | undefined;
  if (!first || !effect) return null;
  const from = typeById(structure, effect.from ?? null);
  const values = effect.before?.values ?? {};
  const lines = fieldsOf(from)
    .map((f) => ({ f, text: formatValue(f, values[f.key] as Value | undefined, structure.people) }))
    .filter((l) => l.text);
  return (
    <section className="came" aria-label={m.origin_title()}>
      <div className="origin-h">
        <b>{m.origin_title()}</b>
        <small>{from ? m.origin_in({ name: from.name }) : null}</small>
      </div>
      {lines.map(({ f, text }) => (
        <p key={f.key}>
          {lines.length > 1 ? <span className="muted">{f.label} : </span> : null}
          {text}
        </p>
      ))}
      <small className="muted">
        {m.origin_sorted({ who: whoOf(first, viewer), when: formatTime(first.createdAt) })}
        {first.said ? ` · « ${first.said} »` : ''}
      </small>
    </section>
  );
}
