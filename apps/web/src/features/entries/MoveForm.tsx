import { useState } from 'react';
import { canApply, type Entry, type Type } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { EntryForm } from './EntryForm.tsx';
import { carried } from '@/features/fields/index.ts';
import { TypeOptions } from '@/shared/ui/TypeOptions.tsx';
import * as m from '@/paraglide/messages.js';

/**
 * « Déplacer vers… » (spec 021): another collection, and the entry's values in its fields, kept
 * where the key and kind match. One Change `entry.move`: same entry, same id, undoable.
 */
export function MoveForm({
  entry,
  from,
  onDone,
  onCancel,
}: Readonly<{ entry: Entry; from: Type; onDone: () => void; onCancel: () => void }>) {
  const { space, structure, submit } = useConsole();
  const choices = structure.types.filter((t) => t.id !== from.id);
  const [typeId, setTypeId] = useState(choices[0]?.id ?? '');
  const to = choices.find((t) => t.id === typeId);
  const where = (t: Type) => {
    const app = structure.apps.find((a) => a.id === t.appId);
    return app ? `${app.name} · ${t.name}` : t.name;
  };
  if (!to)
    return (
      <div className="range">
        <p className="muted">{m.entry_move_nowhere()}</p>
        <div className="acts">
          <button className="btn sm ghost" type="button" onClick={onCancel}>
            {m.close()}
          </button>
        </div>
      </div>
    );
  async function move(values: Record<string, unknown>) {
    const kept = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null));
    const change = await submit(
      { ops: [{ op: 'entry.move', entry: entry.id, type: to!.id, values: kept }] },
      m.toast_entry_moved({ where: where(to!) }),
    );
    if (change) onDone();
  }
  return (
    <div className="range">
      <label className="field">
        <span>{m.entry_move_to()}</span>
        <select className="finp" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
          <TypeOptions structure={structure} types={choices} />
        </select>
      </label>
      <EntryForm
        key={to.id}
        fields={to.fields}
        initial={{}}
        seed={carried(from.fields, to.fields, entry.values)}
        submitLabel={canApply(space.role) ? m.entry_move_submit() : m.propose_submit()}
        onSubmit={move}
        onCancel={onCancel}
      />
    </div>
  );
}
