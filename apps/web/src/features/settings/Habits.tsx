import { useEffect, useState } from 'react';
import { call, read } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { Icon } from '@trame/design';
import * as m from '@/paraglide/messages.js';

interface Habit {
  id: string;
  text: string;
}

/** Settings › Space: how the person likes their things filed there, learned or written (spec 072). */
export function Habits() {
  const { space, toast } = useConsole();
  const base = `/v1/spaces/${space.id}/habits`;
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let gone = false;
    read<{ habits: Habit[] }>(base)
      .then((r) => !gone && setHabits(r.habits))
      .catch((error: unknown) => !gone && toast(failure(error), { refused: true }));
    return () => {
      gone = true;
    };
  }, [base, toast]);

  async function act(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await work();
      setHabits((await read<{ habits: Habit[] }>(base)).habits);
      setOpen(null);
      toast(done);
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  const form = (habit: Habit | null) => (
    <form
      className="habit-edit"
      onSubmit={(e) => {
        e.preventDefault();
        const text = String(new FormData(e.currentTarget).get('text') ?? '').trim();
        if (!text) return;
        void act(
          () =>
            habit ? call('PATCH', `${base}/${habit.id}`, { text }) : call('POST', base, { text }),
          m.toast_saved(),
        );
      }}
    >
      <input
        className="finp"
        name="text"
        defaultValue={habit?.text ?? ''}
        maxLength={240}
        aria-label={m.habits_one()}
        placeholder={m.habits_example()}
        autoFocus
        onKeyDown={(e) => e.key === 'Escape' && setOpen(null)}
      />
      <button className="btn sm pri" type="submit" disabled={busy}>
        {m.save()}
      </button>
      <button className="btn sm ghost" type="button" onClick={() => setOpen(null)}>
        {m.cancel()}
      </button>
    </form>
  );

  return (
    <div className="tidy habits">
      <div className="tidy-h">
        <div>
          <b>{m.habits_title()}</b>
          <small>{m.habits_hint()}</small>
        </div>
      </div>
      {habits?.length ? (
        <ul>
          {habits.map((h) => (
            <li key={h.id}>
              {open === h.id ? (
                form(h)
              ) : (
                <>
                  <span>{h.text}</span>
                  <button
                    className="btn sm ghost icon"
                    type="button"
                    title={m.habits_edit({ text: h.text })}
                    aria-label={m.habits_edit({ text: h.text })}
                    onClick={() => setOpen(h.id)}
                  >
                    <Icon name="i-pen" />
                  </button>
                  <button
                    className="btn sm ghost"
                    type="button"
                    disabled={busy}
                    aria-label={m.habits_forget({ text: h.text })}
                    onClick={() =>
                      void act(() => call('DELETE', `${base}/${h.id}`), m.habits_gone())
                    }
                  >
                    {m.habits_drop()}
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : habits ? (
        <p className="muted">{m.habits_none()}</p>
      ) : null}
      {open === 'new' ? (
        form(null)
      ) : (
        <button className="btn sm" type="button" onClick={() => setOpen('new')}>
          <Icon name="i-plus" />
          {m.habits_add()}
        </button>
      )}
    </div>
  );
}
