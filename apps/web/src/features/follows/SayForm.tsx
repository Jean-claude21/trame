import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import * as m from '@/paraglide/messages.js';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import type { Sort } from './follows.ts';

/** Says what a line of a tool is, for it and for all those alike (spec 135). */
export function SayForm({
  tool,
  like,
  name,
  sorts,
  sort,
  said,
  onSaid,
  onCancel,
}: Readonly<{
  tool: string;
  like: string;
  /** As it shows now. */
  name: string;
  sorts: Sort[];
  sort?: string | undefined;
  /** What the person had said before. */
  said?: { name: string | null; sort: string | null } | undefined;
  onSaid: () => void;
  onCancel?: () => void;
}>) {
  const { toast, refresh } = useConsole();
  const id = useId();
  const [called, setCalled] = useState(name);
  const [is, setIs] = useState(sort ?? '');
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  // Opened by a touch on its line: all of it must be seen, above the bar at the foot.
  const opened = Boolean(onCancel);
  useEffect(() => {
    if (opened) form.current?.scrollIntoView({ block: 'nearest' });
  }, [opened]);
  async function keep(word: { name: string | null; sort: string | null }) {
    setBusy(true);
    try {
      await call('PUT', `/v1/me/sources/${tool}/said`, { like, ...word });
      toast(word.name || word.sort ? m.say_said() : m.say_undone());
      await refresh();
      onSaid();
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const typed = called.trim();
    // Left as it was, the name stays the tool's own.
    void keep({ name: typed && typed !== name ? typed : (said?.name ?? null), sort: is || null });
  }
  return (
    <form className="say" ref={form} onSubmit={submit}>
      <label className="field">
        <span>{m.say_name()}</span>
        <input
          className="finp"
          value={called}
          maxLength={200}
          onChange={(e) => setCalled(e.target.value)}
        />
      </label>
      <fieldset className="ways">
        <legend>{m.say_sort()}</legend>
        {sorts.map((s) => (
          <label key={s.id}>
            <input
              type="radio"
              name={`${id}-sort`}
              checked={is === s.id}
              onChange={() => setIs(s.id)}
            />
            <span>{s.name}</span>
          </label>
        ))}
      </fieldset>
      <p className="muted">{m.say_hint()}</p>
      <div className="acts">
        <button className="btn sm pri" type="submit" disabled={busy || !is}>
          {m.save()}
        </button>
        {onCancel ? (
          <button className="btn sm ghost" type="button" onClick={onCancel}>
            {m.cancel()}
          </button>
        ) : null}
        {said ? (
          <button
            className="btn sm ghost"
            type="button"
            disabled={busy}
            onClick={() => void keep({ name: null, sort: null })}
          >
            {m.say_back()}
          </button>
        ) : null}
      </div>
    </form>
  );
}
