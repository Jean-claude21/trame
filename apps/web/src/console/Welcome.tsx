import { useEffect, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call, type Entry } from './api.ts';
import { useConsole } from './context.tsx';
import { titleOf } from './format.ts';
import * as m from '@/paraglide/messages.js';

/**
 * The first visit (mockup `V.welcome`): three steps until the personal space holds something.
 * Each step is checked from the real state: an assistant connected, the phone linked, a note.
 */
export function useWelcome(entries: Entry[]): boolean {
  const { space, structure } = useConsole();
  // Notes alone keep it (step 3 done); the first app or filed entry opens the usual home.
  return (
    space.kind === 'personal' &&
    structure.apps.length === 0 &&
    entries.every((e) => e.typeId === null)
  );
}

export function Welcome({ notes }: Readonly<{ notes: Entry[] }>) {
  const { viewer, space } = useConsole();
  const [ai, setAi] = useState(false);
  const [phone, setPhone] = useState(false);
  // Read again when the person comes back (from their AI or from Telegram): no polling.
  useEffect(() => {
    const look = () => {
      void call<{ assistants: unknown[] }>('GET', '/v1/assistants').then(
        (r) => setAi(r.assistants.length > 0),
        () => setAi(false),
      );
      void call<{ linked: boolean }>('GET', '/v1/messenger').then(
        (r) => setPhone(r.linked),
        () => setPhone(false),
      );
    };
    look();
    window.addEventListener('focus', look);
    return () => window.removeEventListener('focus', look);
  }, []);
  const settings = (
    <Link className="btn sm" to="/s/$space/settings" params={{ space: space.id }}>
      {m.welcome_go()}
    </Link>
  );
  const step = (done: boolean, n: number, title: string, hint: string, action: ReactNode) => (
    <div className={done ? 'wstep ok' : 'wstep'}>
      <span className="wn">{done ? <Icon name="i-check" /> : n}</span>
      <div className="body">
        <b>{title}</b>
        <small>{hint}</small>
      </div>
      {done ? (
        <span className="state ok">
          <i />
          {m.welcome_done()}
        </span>
      ) : (
        action
      )}
    </div>
  );
  return (
    <div className="pb">
      <div className="home">
        <h2 className="hello">
          {viewer.name ? m.welcome_hello_name({ name: viewer.name }) : m.welcome_hello()}
        </h2>
        <p className="lede">{m.welcome_steps_lead()}</p>
        <section className="blk wsteps">
          {step(
            ai,
            1,
            m.welcome_step_ai(),
            m.welcome_step_ai_hint(),
            <Link className="btn sm pri" to="/s/$space/settings" params={{ space: space.id }}>
              {m.welcome_connect()}
            </Link>,
          )}
          {step(phone, 2, m.welcome_step_phone(), m.welcome_step_phone_hint(), settings)}
          {step(
            notes.length > 0,
            3,
            m.welcome_step_note(),
            m.welcome_step_note_hint(),
            <button
              className="btn sm"
              type="button"
              onClick={() => window.dispatchEvent(new Event('trame:palette'))}
            >
              {m.welcome_jot()}
            </button>,
          )}
        </section>
        {notes.length ? (
          <>
            <div className="sec-h">
              <h3>{m.welcome_waiting()}</h3>
              <span className="n">{notes.length}</span>
            </div>
            <section className="blk">
              <div className="dc">
                <span className="av">
                  <Icon name="i-inbox" />
                </span>
                <div className="body">
                  <b>{m.home_notes({ count: notes.length })}</b>
                  <small>
                    {notes
                      .slice(0, 2)
                      .map((n) => `« ${titleOf(n)} »`)
                      .join(', ')}
                  </small>
                </div>
                <div className="acts">
                  <Link className="btn sm" to="/s/$space/notes" params={{ space: space.id }}>
                    {m.see()}
                  </Link>
                </div>
              </div>
            </section>
          </>
        ) : null}
        <p className="foot-line">{m.welcome_then()}</p>
      </div>
    </div>
  );
}
