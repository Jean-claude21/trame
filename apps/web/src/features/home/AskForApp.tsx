import { useId, useRef, useState } from 'react';
import { Icon, Mascot, type Mood } from '@trame/design';
import { useConsole } from '@/shared/data/context.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

/** Sentences to begin from, each to be changed: a topic is asked for, not filled in (spec 059, 111). */
const IDEAS = [
  [m.idea_a, m.idea_a_say, 't-briefcase', 'peach'],
  [m.idea_b, m.idea_b_say, 't-heart', 'butter'],
  [m.idea_c, m.idea_c_say, 't-book', 'lav'],
  [m.idea_d, m.idea_d_say, 't-car', 'sky'],
] as const;

/** The page that begins a topic: the mascot, the question, the field and what others start with. */
export function AskForApp({ hello, mood }: Readonly<{ hello?: string; mood: Mood }>) {
  const talk = useTalk();
  const { toast, viewer } = useConsole();
  const field = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const [said, setSaid] = useState('');
  const say = said.trim();
  async function copy() {
    await navigator.clipboard.writeText(say).catch(() => null);
    toast(m.idea_copied());
  }
  return (
    <form
      className="askapp"
      onSubmit={(e) => {
        e.preventDefault();
        if (!say) return area.current?.focus();
        if (!talk.available) return void copy();
        talk.setOpen(true);
        void talk.send(say);
      }}
    >
      <Mascot kind={viewer.mascot} mood={mood} />
      <h1>
        {hello ? <span>{hello}</span> : null}
        <label htmlFor={field}>{hello ? m.idea_ask_first() : m.idea_ask_what()}</label>
      </h1>
      <div className="askapp-f">
        <textarea
          id={field}
          ref={area}
          rows={1}
          maxLength={1000}
          value={said}
          placeholder={m.idea_ask_how()}
          onChange={(e) => setSaid(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }}
        />
        {talk.available ? (
          <button className="dock-go" type="submit" aria-label={m.idea_ask()} title={m.idea_ask()}>
            <Icon name="i-back" />
          </button>
        ) : null}
      </div>
      <div className="askapp-pick" role="group" aria-label={m.idea_choose()}>
        {IDEAS.map(([name, words, icon, tint], i) => (
          <button
            key={i}
            type="button"
            onClick={() => {
              setSaid(words());
              area.current?.focus();
            }}
          >
            <i style={{ background: `var(--${tint})` }}>
              <Icon name={icon} />
            </i>
            {name()}
          </button>
        ))}
      </div>
      {say ? (
        <button className="btn sm ghost" type="button" onClick={() => void copy()}>
          <Icon name="i-copy" />
          {m.idea_copy()}
        </button>
      ) : null}
    </form>
  );
}
