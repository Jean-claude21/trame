import type { DragEvent } from 'react';
import { doneOf, isDone } from '@trame/contracts';
import type { Entry, Field, Type } from '@/shared/data/shapes.ts';
import { formatDate, titleOf } from '@/shared/words/format.ts';
import * as m from '@/paraglide/messages.js';

type DateField = Extract<Field, { kind: 'date' }>;
/** Something left to do without a day, or whose day has gone by (spec 043). */
export interface ToPlace {
  entry: Entry;
  /** The date that receives the day: when it is done, rather than when it is due. */
  field: DateField;
  late: string | null;
}

/**
 * What is not done and has no day, then what is late first. Only collections that say when something is
 * done take part: a birthday is never late.
 */
export function placeable(entries: Entry[], types: Type[], today: string): ToPlace[] {
  const out: ToPlace[] = [];
  for (const type of types) {
    const done = doneOf(type.fields);
    const dates = type.fields.filter((f): f is DateField => f.kind === 'date');
    const field = dates.find((f) => !f.deadline) ?? dates[0];
    if (!done || !field) continue;
    for (const entry of entries) {
      if (entry.typeId !== type.id || isDone(done, entry.values)) continue;
      const value = entry.values[field.key];
      const last = typeof value === 'string' ? value.split('/').at(-1)!.slice(0, 10) : '';
      if (last && last >= today) continue;
      out.push({ entry, field, late: last || null });
    }
  }
  // The latest first; those without a day in the order they were written.
  return out.sort((a, b) =>
    a.late && b.late
      ? b.late.localeCompare(a.late)
      : Number(!a.late) - Number(!b.late) || a.entry.createdAt.localeCompare(b.entry.createdAt),
  );
}

const MOST = 50;

export function ToPlaceList({
  items,
  types,
  chosen,
  onChoose,
  onDrop,
}: Readonly<{
  items: ToPlace[];
  types: Type[];
  chosen: ToPlace | null;
  onChoose: (item: ToPlace) => void;
  onDrop: (event: DragEvent) => void;
}>) {
  return (
    <aside
      className="place"
      aria-label={m.place_title()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
    >
      <p className="muted">{items.length ? m.place_hint() : m.place_nothing()}</p>
      <ul>
        {items.slice(0, MOST).map((p) => (
          <li key={p.entry.id}>
            <button
              type="button"
              draggable
              className={chosen?.entry.id === p.entry.id ? 'on' : undefined}
              aria-pressed={chosen?.entry.id === p.entry.id}
              onDragStart={(e) =>
                e.dataTransfer.setData('text/x-trame-item', `place:${p.entry.id}`)
              }
              onClick={() => onChoose(p)}
            >
              <b>{titleOf(p.entry)}</b>
              <small className={p.late ? 'warnc' : undefined}>
                {p.late
                  ? m.place_late({ date: formatDate(p.late) })
                  : types.find((t) => t.id === p.entry.typeId)?.name}
              </small>
            </button>
          </li>
        ))}
      </ul>
      {items.length > MOST ? (
        <p className="muted">{m.place_more({ count: items.length - MOST })}</p>
      ) : null}
    </aside>
  );
}
