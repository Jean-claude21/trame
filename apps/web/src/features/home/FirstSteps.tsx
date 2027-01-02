import { useEffect, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { useConsole } from '@/shared/data/context.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

/** One step: its number, then its check. */
export function Step({
  done,
  n,
  title,
  hint,
  children,
}: Readonly<{ done: boolean; n: number; title: string; hint: string; children: ReactNode }>) {
  return (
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
        children
      )}
    </div>
  );
}

/** Puts an example in the conversation, for the person to change and send; else opens the capture. */
export function Say({ text, main }: Readonly<{ text: string; main?: boolean }>) {
  const talk = useTalk();
  return (
    <button
      className={main ? 'btn sm pri' : 'btn sm'}
      type="button"
      onClick={() => {
        if (!talk.available) return void window.dispatchEvent(new Event('trame:palette'));
        talk.setOpen(true);
        talk.write(text);
      }}
    >
      {talk.available ? m.first_try() : m.welcome_jot()}
    </button>
  );
}

export function PlugAssistant() {
  const { space } = useConsole();
  return (
    <Link
      className="btn sm"
      to="/s/$space/settings"
      params={{ space: space.id }}
      search={{ tab: 'access' }}
    >
      {m.welcome_connect()}
    </Link>
  );
}

const LATER = 'trame.first.later';

/** What is left of the first steps once an app exists, until done or set aside (spec 078). */
export function FirstSteps({
  kept,
  reminder,
  assistant,
}: Readonly<{ kept: boolean; reminder: boolean; assistant: boolean }>) {
  const { space, viewer } = useConsole();
  const [later, setLater] = useState(true);
  const mark = `${LATER}.${viewer.id}`;
  useEffect(() => setLater(localStorage.getItem(mark) === '1'), [mark]);
  const done = [kept, reminder, assistant].filter(Boolean).length;
  if (space.kind !== 'personal' || later || done === 3) return null;
  return (
    <>
      <div className="sec-h first-h">
        <h3>{m.first_title()}</h3>
        <span className="n">{m.first_count({ done })}</span>
        <button
          className="iconbtn"
          type="button"
          aria-label={m.first_close()}
          title={m.first_close()}
          onClick={() => {
            localStorage.setItem(mark, '1');
            setLater(true);
          }}
        >
          <Icon name="i-x" />
        </button>
      </div>
      <section className="blk wsteps first">
        <Step done={kept} n={1} title={m.welcome_step_note()} hint={m.welcome_step_note_hint()}>
          <Say text={m.first_note_say()} main />
        </Step>
        <Step done={reminder} n={2} title={m.first_reminder()} hint={m.first_reminder_hint()}>
          <Say text={m.first_reminder_say()} />
        </Step>
        <Step done={assistant} n={3} title={m.welcome_step_ai()} hint={m.welcome_step_ai_hint()}>
          <PlugAssistant />
        </Step>
      </section>
    </>
  );
}
