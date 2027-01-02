import { useEffect, useState } from 'react';
import { call } from '@/shared/data/api.ts';
import type { Entry } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { FieldInput } from '@/features/fields/index.ts';
import { titleOf } from '@/shared/words/format.ts';
import * as m from '@/paraglide/messages.js';

/** The entry that changes once the action is done. */
export function After({
  value,
  onChange,
}: Readonly<{
  value: { entry: string; values: Record<string, unknown> } | null;
  onChange: (v: { entry: string; values: Record<string, unknown> } | null) => void;
}>) {
  const { space, structure } = useConsole();
  const [typeId, setType] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [key, setKey] = useState('');
  const type = structure.types.find((t) => t.id === typeId);
  useEffect(() => {
    if (!typeId) return;
    let here = true;
    call<{ entries: Entry[] }>(
      'GET',
      `/v1/spaces/${space.id}/entries?type=${typeId}&limit=500`,
    ).then(
      (r) => here && setEntries(r.entries),
      () => here && setEntries([]),
    );
    return () => {
      here = false;
    };
  }, [typeId, space.id]);
  const fields =
    type?.fields.filter((f) => ['choice', 'checkbox', 'date', 'text', 'number'].includes(f.kind)) ??
    [];
  const field = fields.find((f) => f.key === key);
  return (
    <>
      <label className="field">
        <span>{m.setup_after()}</span>
        <select
          className="finp"
          value={typeId}
          onChange={(e) => {
            setType(e.target.value);
            setKey('');
            onChange(null);
          }}
        >
          <option value="">{m.setup_after_none()}</option>
          {structure.types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      {type ? (
        <div className="setup-2">
          <label className="field">
            <span>{m.setup_after_entry()}</span>
            <select
              className="finp"
              value={value?.entry ?? ''}
              onChange={(e) => onChange({ entry: e.target.value, values: value?.values ?? {} })}
            >
              <option value="" />
              {entries.map((x) => (
                <option key={x.id} value={x.id}>
                  {titleOf(x)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{m.setup_after_field()}</span>
            <select
              className="finp"
              value={key}
              onChange={(e) => {
                setKey(e.target.value);
                onChange({ entry: value?.entry ?? '', values: {} });
              }}
            >
              <option value="" />
              {fields.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
      {field ? (
        <div className="field">
          <span>{m.setup_after_value()}</span>
          <FieldInput
            field={field}
            value={value?.values[field.key]}
            onChange={(v) =>
              onChange({
                entry: value?.entry ?? '',
                values: v === '' || v == null ? {} : { [field.key]: v },
              })
            }
            plain
          />
        </div>
      ) : null}
    </>
  );
}
