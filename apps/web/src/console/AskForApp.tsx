import { useId, useState } from 'react';
import { Icon } from '@trame/design';
import { useConsole } from './context.tsx';
import { useTalk } from './talk.ts';
import * as m from '@/paraglide/messages.js';

/** Sentences to begin from, each to be changed: a topic is asked for, not filled in (spec 059, 111). */
const IDEAS = [
  [m.idea_a, m.idea_a_say],
  [m.idea_b, m.idea_b_say],
  [m.idea_c, m.idea_c_say],
  [m.idea_d, m.idea_d_say],
] as const;

export function AskForApp() {
  const talk = useTalk();
  const { toast } = useConsole();
  const field = useId();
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
        if (!say) return;
        if (!talk.available) return void copy();
        talk.setOpen(true);
        void talk.send(say);
      }}
    >
      <label htmlFor={field}>{m.idea_ask_what()}</label>
      <textarea
        id={field}
        className="finp"
        rows={2}
        maxLength={1000}
        value={said}
        placeholder={m.idea_a_say()}
        onChange={(e) => setSaid(e.target.value)}
      />
      <div className="askapp-pick" role="group" aria-label={m.idea_choose()}>
        {IDEAS.map(([name, words], i) => (
          <button key={i} type="button" className="btn sm" onClick={() => setSaid(words())}>
            {name()}
          </button>
        ))}
      </div>
      <div className="acts">
        {talk.available ? (
          <button className="btn sm pri" type="submit" disabled={!say}>
            {m.idea_ask()}
          </button>
        ) : null}
        <button className="btn sm" type="button" disabled={!say} onClick={() => void copy()}>
          <Icon name="i-copy" />
          {m.idea_copy()}
        </button>
      </div>
    </form>
  );
}
