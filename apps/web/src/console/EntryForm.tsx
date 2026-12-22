import { useState, type FormEvent, type ReactNode } from 'react';
import { Icon } from '@trame/design';
import { isComputed, isRequired, type Field, type Value } from './api.ts';
import { FieldInput, toPatch } from './FieldInput.tsx';
import * as m from '@/paraglide/messages.js';

/** The fields of an entry to fill in, and what is asked with them. */
export function EntryForm({
  fields: every,
  initial,
  seed,
  submitLabel,
  onSubmit,
  onCancel,
  head,
  relative = false,
}: Readonly<{
  fields: Field[];
  initial: Record<string, Value>;
  /** Values the form starts from that are not yet the entry's (a move). */
  seed?: Record<string, Value>;
  submitLabel: string;
  onSubmit: (patch: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
  /** Asked before the fields: a template to start from, a template's name. */
  head?: ReactNode;
  /** The values of a template: none is required, dates and people are said for later. */
  relative?: boolean;
}>) {
  // Computed values are Trame's, never typed (spec 029).
  const fields = every.filter((f) => !isComputed(f));
  const [draft, setDraft] = useState<Record<string, unknown>>({ ...initial, ...seed });
  const [busy, setBusy] = useState(false);
  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    await onSubmit(toPatch(fields, draft, initial));
    setBusy(false);
  }
  return (
    <form className="form" onSubmit={send}>
      {head}
      {fields
        .filter((f) => f.kind !== 'file')
        .map((f) => {
          // A label around several controls would press the first one: each names itself.
          const several =
            (f.kind === 'text' && f.long) ||
            (f.kind === 'person' && f.multiple) ||
            (f.kind === 'date' && relative);
          const Box = several ? 'div' : 'label';
          return (
            <Box className="field" key={f.key}>
              <span>
                {f.label}
                {isRequired(f) && !relative ? (
                  <small className="muted"> · {m.field_required()}</small>
                ) : null}
              </span>
              <FieldInput
                field={f}
                value={draft[f.key]}
                relative={relative}
                onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))}
              />
            </Box>
          );
        })}
      <div className="acts">
        <button className="btn sm pri" type="submit" disabled={busy}>
          <Icon name="i-check" />
          {submitLabel}
        </button>
        <button className="btn sm ghost" type="button" onClick={onCancel}>
          {m.cancel()}
        </button>
      </div>
    </form>
  );
}
