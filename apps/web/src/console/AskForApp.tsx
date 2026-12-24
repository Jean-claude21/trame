import { useState } from 'react';
import { Icon } from '@trame/design';
import { useConsole } from './context.tsx';
import { useTalk } from './talk.ts';
import * as m from '@/paraglide/messages.js';

/** Sentences to say, to one's assistant or to Trame: an app is asked for, not filled in (spec 059). */
const IDEAS = [
  [m.idea_a, m.idea_a_say],
  [m.idea_b, m.idea_b_say],
  [m.idea_c, m.idea_c_say],
  [m.idea_d, m.idea_d_say],
] as const;

export function AskForApp() {
  const talk = useTalk();
  const { toast } = useConsole();
  const [chosen, setChosen] = useState(0);
  const say = IDEAS[chosen]![1]();
  async function copy() {
    await navigator.clipboard.writeText(say).catch(() => null);
    toast(m.idea_copied());
  }
  return (
    <div className="askapp">
      <div className="askapp-pick" role="radiogroup" aria-label={m.idea_choose()}>
        {IDEAS.map(([name], i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={i === chosen}
            className={i === chosen ? 'btn sm on' : 'btn sm'}
            onClick={() => setChosen(i)}
          >
            {name()}
          </button>
        ))}
      </div>
      <p className="askapp-say">{m.idea_quote({ text: say })}</p>
      <div className="acts">
        {talk.available ? (
          <button
            className="btn sm pri"
            type="button"
            onClick={() => {
              talk.setOpen(true);
              void talk.send(say);
            }}
          >
            {m.idea_ask()}
          </button>
        ) : null}
        <button className="btn sm" type="button" onClick={() => void copy()}>
          <Icon name="i-copy" />
          {m.idea_copy()}
        </button>
      </div>
    </div>
  );
}
