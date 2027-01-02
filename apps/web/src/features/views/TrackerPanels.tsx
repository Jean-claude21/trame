import { useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import type { Entry, Type } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { formatNumber, titleOf } from '@/shared/words/format.ts';
import { needsForm } from '@/shared/words/views.ts';
import { atNoon } from '@/shared/words/time.ts';

export const label = (day: string, options: Intl.DateTimeFormatOptions) =>
  atNoon(day).toLocaleDateString(getLocale() === 'fr' ? 'fr-FR' : 'en-GB', options);

/** A number to write, and what was already done that day. */
export function TickPanel({
  title,
  unit,
  asks,
  entries,
  amountOf,
  onTick,
  onUntick,
  onOpen,
  onClose,
}: Readonly<{
  title: string;
  unit: string | undefined;
  asks: boolean;
  entries: Entry[];
  amountOf: (e: Entry) => unknown;
  onTick: (n?: number) => void;
  onUntick: (id: string) => void;
  onOpen: (id: string) => void;
  onClose: () => void;
}>) {
  const [text, setText] = useState('');
  const n = Number(text.replace(',', '.'));
  const sound = !text.trim() || Number.isFinite(n);
  const send = (event: FormEvent) => {
    event.preventDefault();
    if (sound) onTick(text.trim() ? n : undefined);
  };
  return (
    <section className="tk-p" aria-label={title}>
      <div className="ch-picked-h">
        <b>{title}</b>
        <button className="iconbtn" type="button" aria-label={m.close()} onClick={onClose}>
          <Icon name="i-x" />
        </button>
      </div>
      {entries.map((e) => {
        const value = amountOf(e);
        return (
          <div className="tk-e" key={e.id}>
            <span>
              {typeof value === 'number' ? (
                <b className="num">
                  {formatNumber(value)} {unit}
                </b>
              ) : (
                titleOf(e)
              )}
            </span>
            <button className="btn sm ghost" type="button" onClick={() => onOpen(e.id)}>
              {m.track_open_entry()}
            </button>
            <button className="btn sm ghost" type="button" onClick={() => onUntick(e.id)}>
              {m.track_untick()}
            </button>
          </div>
        );
      })}
      <form onSubmit={send}>
        {asks ? (
          <label>
            <span>{m.track_how_much()}</span>
            <input
              className="finp"
              inputMode="decimal"
              autoFocus
              value={text}
              aria-invalid={!sound}
              onChange={(e) => setText(e.target.value)}
            />
            {unit ? <span className="muted">{unit}</span> : null}
          </label>
        ) : null}
        <button className="btn sm pri" type="submit" disabled={!sound}>
          <Icon name="i-check" />
          {entries.length ? m.track_again() : m.track_done()}
        </button>
      </form>
    </section>
  );
}

export function AddRow({ type }: Readonly<{ type: Type }>) {
  const { submit } = useConsole();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  if (needsForm(type))
    return (
      <Link
        className="btn sm ghost tk-add"
        to="."
        search={(p: Record<string, unknown>) => ({ ...p, add: type.id, e: undefined })}
      >
        <Icon name="i-plus" />
        {m.track_add({ type: type.name })}
      </Link>
    );
  return (
    <form
      className="tk-add"
      onSubmit={async (event) => {
        event.preventDefault();
        const title = name.trim();
        if (!title) return;
        setBusy(true);
        const change = await submit(
          { ops: [{ op: 'entry.create', type: type.id, values: { title } }] },
          m.linked_added({ title }),
        );
        setBusy(false);
        if (change) setName('');
      }}
    >
      <Icon name="i-plus" />
      <input
        value={name}
        maxLength={200}
        readOnly={busy}
        aria-label={m.track_add({ type: type.name })}
        placeholder={m.track_add({ type: type.name })}
        enterKeyHint="done"
        onChange={(e) => setName(e.target.value)}
      />
      {name.trim() ? (
        <button className="btn sm" type="submit" disabled={busy}>
          {m.add()}
        </button>
      ) : null}
    </form>
  );
}
