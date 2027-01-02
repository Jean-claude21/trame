import { SheetHead, useClose } from '@/shared/ui/SheetHead.tsx';
import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { canApply, type Field, type Type, type Value } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { EntryForm } from './EntryForm.tsx';
import { defaultsOf } from '@/features/fields/index.ts';
import { filled } from './templates.tsx';
import { typeById } from '@/shared/words/format.ts';
import * as m from '@/paraglide/messages.js';

const fieldsOf = (type: Type | null): Field[] => type?.fields ?? [];

/** The add form of a collection (mockup `addForm`). */
export function AddSheet({ typeId, at }: Readonly<{ typeId: string; at?: string }>) {
  const { viewer, space, structure, submit } = useConsole();
  const close = useClose();
  const navigate = useNavigate();
  const type = typeById(structure, typeId);
  const [from, setFrom] = useState('');
  const template = type?.templates.find((t) => t.key === from);
  // Added from a calendar slot or a column of stages: that field starts there.
  const defaults = defaultsOf(fieldsOf(type), viewer.id);
  const start: Record<string, Value> = {
    ...defaults,
    ...(type && template ? filled(type, template, viewer.id) : {}),
  };
  const [atKey, ...rest] = (at ?? '').split('=');
  const atField = type?.fields.find((f) => f.key === atKey);
  const atValue = rest.join('=');
  if (atField?.kind === 'date' || (atField?.kind === 'choice' && atField.options.includes(atValue)))
    start[atField.key] = atValue;
  // Added from the entry it points to (spec 041).
  if (atField?.kind === 'link' && atValue)
    start[atField.key] = atField.multiple ? [atValue] : atValue;
  if (!type) return null;
  const fields = fieldsOf(type);
  async function create(patch: Record<string, unknown>) {
    const values: Record<string, unknown> = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => v !== null),
    );
    // A starting value the person cleared stays empty: the server would put it back otherwise.
    for (const key of Object.keys(defaults)) if (!(key in values)) values[key] = null;
    const change = await submit(
      { ops: [{ op: 'entry.create', type: type!.id, values }] },
      m.toast_entry_added(),
    );
    if (change?.state === 'applied') {
      const created = change.effects.find((e) => e.kind === 'entry.created');
      void navigate({
        to: '.',
        search: (prev: Record<string, unknown>) => ({
          ...prev,
          add: undefined,
          at: undefined,
          e: created?.id,
        }),
      });
    } else if (change) close();
  }
  return (
    <aside className="sheet on" aria-label={m.add_to({ type: type.name })}>
      <SheetHead title={m.add_to({ type: type.name })} />
      <div className="sh-b">
        <EntryForm
          key={`${typeId}:${from}`}
          fields={fields}
          initial={{}}
          seed={start}
          head={
            type.templates.length ? (
              <label className="field">
                <span>{m.template_start_from()}</span>
                <select className="finp" value={from} onChange={(e) => setFrom(e.target.value)}>
                  <option value="">{m.template_none()}</option>
                  {type.templates.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null
          }
          submitLabel={canApply(space.role) ? m.add() : m.propose_submit()}
          onSubmit={create}
          onCancel={close}
        />
      </div>
    </aside>
  );
}
