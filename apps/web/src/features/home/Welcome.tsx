import { useEffect, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import type { Entry } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { CallCard } from '@/features/talk/index.ts';
import { AskForApp } from './AskForApp.tsx';
import { PlugAssistant, Say, Step } from './FirstSteps.tsx';
import { titleOf, typeById } from '@/shared/words/format.ts';
import { holderOfType, HolderLink } from '@/shared/words/holders.tsx';
import * as m from '@/paraglide/messages.js';

/**
 * The first visit (mockup `V.welcome`, order of spec 078): the first topic, asked for in one's own
 * words, then four steps until the personal space holds something.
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

export function Welcome({
  notes,
  reminder,
  children,
}: Readonly<{ notes: Entry[]; reminder: boolean; children?: ReactNode }>) {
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
  return (
    <div className="pb">
      <div className="home first-day">
        <AskForApp
          mood="joy"
          hello={viewer.name ? m.welcome_hello_name({ name: viewer.name }) : m.welcome_hello()}
        />
        <CallCard />
        {children}
        <div className="sec-h">
          <h3>{m.welcome_next()}</h3>
        </div>
        <p className="lede">{m.welcome_steps_lead()}</p>
        <section className="blk wsteps">
          <Step
            done={notes.length > 0}
            n={1}
            title={m.welcome_step_note()}
            hint={m.welcome_step_note_hint()}
          >
            <Say text={m.first_note_say()} main />
          </Step>
          <Step done={reminder} n={2} title={m.first_reminder()} hint={m.first_reminder_hint()}>
            <Say text={m.first_reminder_say()} />
          </Step>
          <Step done={ai} n={3} title={m.welcome_step_ai()} hint={m.welcome_step_ai_hint()}>
            <PlugAssistant />
          </Step>
          <Step
            done={phone}
            n={4}
            title={m.welcome_step_phone()}
            hint={m.welcome_step_phone_hint()}
          >
            <Link
              className="btn sm"
              to="/s/$space/settings"
              params={{ space: space.id }}
              search={{ tab: 'services' }}
            >
              {m.welcome_go()}
            </Link>
          </Step>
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
