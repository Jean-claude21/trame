import { useState, type FormEvent } from 'react';
import type { Visual } from '@trame/contracts';
import type { Field } from '@/shared/data/shapes.ts';
import { FieldInput } from '@/features/fields/index.ts';
import { formatDateShown } from '@/shared/words/format.ts';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

type Asked = Extract<Visual, { kind: 'question' }>;
const asField = (f: Asked['fields'][0]) =>
  ({
    ...f,
    options: f.options ?? [],
    currency: '€',
    long: false,
    multiple: f.multiple ?? false,
  }) as unknown as Field;

const said = (f: Asked['fields'][0], value: unknown): string =>
  f.kind === 'checkbox'
    ? value === true
      ? m.talk_yes()
      : m.talk_no()
    : Array.isArray(value)
      ? value.join(', ')
      : f.kind === 'date' && value
        ? formatDateShown(String(value), 'long')
        : `${String(value ?? '').trim()}${f.kind === 'money' && value ? ' €' : ''}`;

/** What Trame needs, answered by touch or in writing: the answer is the person's next words. */
export function Question({ d }: Readonly<{ d: Asked }>) {
  const talk = useTalk();
  const [values, setValues] = useState<Record<string, unknown>>({});
  const busy = talk.work !== null && !talk.call;
  const answer = async (words: string) => {
    const asked = talk.on;
    talk.look(null);
    if (!(await talk.send(words))) talk.look(asked);
  };
  const only = d.fields.length === 1 ? d.fields[0]! : null;
  if (only?.kind === 'choice' && !only.multiple)
    return (
      <div className="ask-b" role="group" aria-label={d.title ?? only.label}>
        {(only.options ?? []).map((o) => (
          <button
            key={o}
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void answer(o)}
          >
            {o}
          </button>
        ))}
      </div>
    );
  const lines = d.fields.flatMap((f) => {
    const words = f.kind === 'checkbox' || values[f.key] ? said(f, values[f.key]) : '';
    return words ? [`${f.label} : ${words}`] : [];
  });
  const missing = d.fields.some(
    (f) => f.required && f.kind !== 'checkbox' && !said(f, values[f.key]),
  );
  return (
    <form
      className="ask-f"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void answer(lines.join('\n'));
      }}
    >
      {d.fields.map((f) => (
        <label key={f.key} className="field">
          <span>{f.label}</span>
          {f.long && f.kind === 'text' ? (
            <textarea
              className="finp"
              rows={4}
              value={(values[f.key] as string) ?? ''}
              onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
            />
          ) : (
            <FieldInput
              field={asField(f)}
              value={values[f.key]}
              onChange={(v) => setValues((was) => ({ ...was, [f.key]: v }))}
            />
          )}
        </label>
      ))}
      <button className="btn pri" type="submit" disabled={busy || missing || !lines.length}>
        {m.talk_answer()}
      </button>
    </form>
  );
}
