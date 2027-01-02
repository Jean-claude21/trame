import { Icon } from '@trame/design';
import { type Type } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';

import { type FieldDraft, draftReady } from './draft.ts';
import { FieldSettings } from './FieldSettings.tsx';
import { KindSelect } from './KindSelect.tsx';

import * as m from '@/paraglide/messages.js';

/** A field being written: its name, its kind, its settings. */
export function NewField({
  draft,
  type,
  fields,
  onChange,
  onAdd,
}: Readonly<{
  draft: FieldDraft;
  type: Type;
  fields: Type['fields'];
  onChange: (draft: FieldDraft | null) => void;
  onAdd: () => void;
}>) {
  const { structure } = useConsole();
  return (
    <>
      <div className="fr2 new">
        <Icon name="i-plus" />
        <input
          className="finp"
          autoFocus
          value={draft.label}
          placeholder={m.field_name()}
          aria-label={m.field_name()}
          onChange={(e) => onChange({ ...draft, label: e.target.value })}
        />
        <KindSelect draft={draft} computed onChange={(patch) => onChange({ ...draft, ...patch })} />
        <button className="btn sm" type="button" disabled={!draftReady(draft)} onClick={onAdd}>
          {m.add()}
        </button>
        <button
          className="iconbtn"
          type="button"
          aria-label={m.close()}
          onClick={() => onChange(null)}
        >
          <Icon name="i-x" />
        </button>
      </div>
      <div className="fmenu">
        <FieldSettings
          draft={draft}
          structure={structure}
          fields={fields}
          self={type.id}
          onChange={(patch) => onChange({ ...draft, ...patch })}
        />
      </div>
    </>
  );
}
