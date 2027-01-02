import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Icon } from '@trame/design';
import { isLocked, isRequired, type Field, type Value } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { FieldInput, toPatch, titleOfPage } from '@/features/fields/index.ts';
import { siteOf } from '@/shared/words/links.ts';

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
  const fields = every.filter((f) => !isLocked(f));
  const [draft, setDraft] = useState<Record<string, unknown>>({ ...initial, ...seed });
  const [busy, setBusy] = useState(false);
  const { space } = useConsole();
  // An address pasted in an entry without a name gives it the page's title, to keep or to change.
  const link = fields.find((f) => f.kind === 'text' && f.format === 'url');
  const pasted = link ? String(draft[link.key] ?? '') : '';
  const nameless = !relative && !space.shared && !String(draft.title ?? '').trim();
  useEffect(() => {
    if (!nameless || !siteOf(pasted)) return;
    let gone = false;
    const wait = setTimeout(() => {
      void titleOfPage(space, pasted).then((title) => {
        if (title && !gone) setDraft((d) => (String(d.title ?? '').trim() ? d : { ...d, title }));
      });
    }, 700);
    return () => {
      gone = true;
      clearTimeout(wait);
    };
  }, [space, pasted, nameless]);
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
