import { useState } from 'react';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

export interface Idea {
  id: string;
  spaceId: string;
  title: string;
  why: string;
  proof: string;
  act: string;
  source: string;
  /** An aim: made at their yes, without a conversation. */
  aim: object | null;
}

/** What Trame proposes (spec 083): each with its fact and what a yes does, read before answering. */
export function Ideas({ ideas }: Readonly<{ ideas: Idea[] }>) {
  if (!ideas.length) return null;
  return (
    <>
      <div className="sec-h">
        <h3>{m.ideas_home()}</h3>
        <span className="n">{ideas.length}</span>
      </div>
      <section className="blk">
        {ideas.map((idea) => (
          <IdeaRow key={idea.id} idea={idea} />
        ))}
      </section>
    </>
  );
}

function IdeaRow({ idea }: Readonly<{ idea: Idea }>) {
  const { refresh, toast } = useConsole();
  const talk = useTalk();
  const [busy, setBusy] = useState(false);
  async function answer(said: 'yes' | 'later' | 'no') {
    setBusy(true);
    try {
      await call('POST', `/v1/me/ideas/${idea.id}/answer`, {
        answer: said,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (said === 'yes' && idea.aim) toast(m.idea_aim_done({ title: idea.title }));
      else if (said === 'yes') {
        talk.setOpen(true);
        void talk.send(m.idea_do({ title: idea.title, act: idea.act, proof: idea.proof }));
      } else toast(said === 'no' ? m.idea_no_done() : m.idea_later_done());
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  return (
    <article className="idea">
      <span className="av">
        <Icon name="i-bot" />
      </span>
      <div className="body">
        <b>{idea.title}</b>
        <p>{idea.why}</p>
        <dl>
          <div>
            <dt>{m.idea_proof()}</dt>
            <dd>
              {idea.proof}
              {idea.source ? <span className="muted"> · {idea.source}</span> : null}
            </dd>
          </div>
          <div>
            <dt>{m.idea_act()}</dt>
            <dd>{idea.act}</dd>
          </div>
        </dl>
        <div className="acts">
          <button
            className="btn sm pri"
            type="button"
            disabled={busy || !talk.available}
            onClick={() => void answer('yes')}
          >
            {m.idea_yes()}
          </button>
          <button
            className="btn sm"
            type="button"
            disabled={busy}
            onClick={() => void answer('later')}
          >
            {m.idea_later()}
          </button>
          <button
            className="btn sm ghost"
            type="button"
            disabled={busy}
            onClick={() => void answer('no')}
          >
            {m.idea_no()}
          </button>
        </div>
      </div>
    </article>
  );
}
