import { useEffect, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call, type Entry } from './api.ts';
import { useConsole } from './context.tsx';
import { CallCard } from './Calling.tsx';
import { AskForApp } from './AskForApp.tsx';
import { titleOf, typeById } from './format.ts';
import { holderOfType, HolderLink } from './holders.tsx';
import * as m from '@/paraglide/messages.js';

/**
 * The first visit (mockup `V.welcome`): four steps until the personal space holds something.
 * Each step is checked from the real state: an assistant connected, the phone linked, a quick note;
 * the first app opens the usual home.
 */
export function useWelcome(entries: Entry[]): boolean {
  const { space, structure } = useConsole();
  // Quick notes alone keep it (their step done); the first other collection opens the usual home.
  return (
    space.kind === 'personal' &&
    structure.types.every((t) => t.id === space.captureTypeId) &&
    entries.every((e) => e.typeId === space.captureTypeId)
  );
}

export function Welcome({ notes, children }: Readonly<{ notes: Entry[]; children?: ReactNode }>) {
  const { viewer, space, structure } = useConsole();
  const capture = typeById(structure, space.captureTypeId);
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
        <CallCard />
        {children}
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
          <div className="wstep tall">
            <span className="wn">2</span>
            <div className="body">
              <b>{m.welcome_step_app()}</b>
              <small>{m.welcome_step_app_hint()}</small>
              <AskForApp />
            </div>
          </div>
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
          {step(phone, 4, m.welcome_step_phone(), m.welcome_step_phone_hint(), settings)}
        </section>
        {notes.length && capture ? (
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
                  <b>{m.home_capture({ count: notes.length, name: capture.name })}</b>
                  <small>
                    {notes
                      .slice(0, 2)
                      .map((n) => `« ${titleOf(n)} »`)
                      .join(', ')}
                  </small>
                </div>
                <div className="acts">
                  <HolderLink
                    className="btn sm"
                    space={space.id}
                    holder={holderOfType(structure, capture)}
                  >
                    {m.see()}
                  </HolderLink>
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
