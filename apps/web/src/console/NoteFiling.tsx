import { useState, type FormEvent } from 'react';
import { Icon } from '@trame/design';
import type { Entry, Type } from './api.ts';
import { useConsole } from './context.tsx';
import * as m from '@/paraglide/messages.js';

/** The note's first line, as a title to start from. */
export function titleFrom(text: string): string {
  const line = text.split('\n').find((l) => l.trim()) ?? '';
  return line.trim().slice(0, 80);
}

/** The first amount written in the note (« 12,40 », « 850 € »), to start from. */
export function amountFrom(text: string): string {
  // Digits grouped by spaces (« 1 250 »), then an optional decimal part, then a currency or cents.
  const number = String.raw`(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[.,](\d{1,2}))?`;
  const found =
    new RegExp(`${number}\\s*(?:€|eur\\b|euros?\\b)`, 'i').exec(text) ??
    new RegExp(String.raw`(\d+)[.,](\d{2})\b`).exec(text);
  if (!found) return '';
  const whole = found[1]!.replace(/[ \u00a0\u202f]/g, '');
  return found[2] ? `${whole}.${found[2]}` : whole;
}

/**
 * « Ranger moi-même » (mockup `rangeForm`): app · type, a title from the note, an amount when the
 * type has one. One Change `note.file`: the note becomes the entry, same id, undoable.
 */
export function NoteFiling({
  note,
  onDone,
  onCancel,
}: Readonly<{ note: Entry; onDone?: () => void; onCancel: () => void }>) {
  const { structure, submit } = useConsole();
  const text = typeof note.values.text === 'string' ? note.values.text : '';
  const choices = structure.types.map((type) => ({
    type,
    app: structure.apps.find((a) => a.id === type.appId),
  }));
  const [typeId, setTypeId] = useState(choices[0]?.type.id ?? '');
  const [title, setTitle] = useState(titleFrom(text));
  const [amount, setAmount] = useState(amountFrom(text));
  const choice = choices.find((c) => c.type.id === typeId);
  const money = moneyField(choice?.type);

  if (!choices.length) {
    return (
      <div className="range">
        <p className="muted">{m.note_file_no_type()}</p>
        <div className="acts">
          <button className="btn sm ghost" type="button" onClick={onCancel}>
            {m.close()}
          </button>
        </div>
      </div>
    );
  }

  async function file(event: FormEvent) {
    event.preventDefault();
    if (!choice || !title.trim()) return;
    const values: Record<string, unknown> = { title: title.trim() };
    if (money && amount.trim())
      values[money.key] = { amount: amount.trim().replace(',', '.'), currency: money.currency };
    const where = choice.app ? `${choice.app.name} · ${choice.type.name}` : choice.type.name;
    const change = await submit(
      { ops: [{ op: 'note.file', note: note.id, type: choice.type.id, values }] },
      m.toast_note_filed({ where }),
    );
    if (change) onDone?.();
  }

  return (
    <form className="form range" onSubmit={file}>
      <label className="field">
        <span>{m.note_file_in()}</span>
        <select className="finp" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
          {choices.map(({ type, app }) => (
            <option key={type.id} value={type.id}>
              {app ? `${app.name} · ${type.name}` : type.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{m.field_title()}</span>
        <input
          className="finp"
          required
          maxLength={200}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      {money ? (
        <label className="field">
          <span>
            {money.label} ({money.currency})
          </span>
          <input
            className="finp num"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
      ) : null}
      <div className="acts">
        <button className="btn sm pri" type="submit">
          <Icon name="i-check" />
          {m.note_file()}
        </button>
        <button className="btn sm ghost" type="button" onClick={onCancel}>
          {m.cancel()}
        </button>
      </div>
    </form>
  );
}

function moneyField(type: Type | undefined) {
  const field = type?.fields.find((f) => f.kind === 'money');
  return field?.kind === 'money' ? field : undefined;
}
