import type { Condition } from '@trame/contracts';
import { Icon } from '@trame/design';
import type { Field } from '@/shared/data/shapes.ts';
import { ConditionRow, starting } from '@/features/views/index.ts';
import * as m from '@/paraglide/messages.js';

/** Told only of the rows that meet one condition, such as a price under an amount (spec 094). */
export function TellWhen({
  fields,
  value,
  onChange,
}: Readonly<{
  fields: Field[];
  value: Condition | null;
  onChange: (c: Condition | null) => void;
}>) {
  const first = fields.find((f) => f.kind === 'money' || f.kind === 'number') ?? fields[0];
  if (!first) return null;
  return (
    <div className="field" style={{ marginTop: 14 }}>
      <span>{m.setup_tell()}</span>
      {value ? (
        <ConditionRow
          own
          fields={fields}
          condition={value}
          onChange={onChange}
          onRemove={() => onChange(null)}
        />
      ) : (
        <div className="acts">
          <button className="btn sm" type="button" onClick={() => onChange(starting(first))}>
            <Icon name="i-plus" />
            {m.setup_tell_add()}
          </button>
        </div>
      )}
      <small className="muted">{m.setup_tell_hint()}</small>
    </div>
  );
}
