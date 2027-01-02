import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { useTalk, type Shown } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

/** Under an answer made with a skill: what its check still found wrong, and the person's word (spec 108). */
export function Followed({ use }: Readonly<{ use: Extract<Shown, { kind: 'followed' }> }>) {
  const { space, toast } = useConsole();
  const talk = useTalk();
  const [state, setState] = useState(use.state ?? 'given');
  async function judge(right: boolean) {
    const before = state;
    setState(right ? 'accepted' : 'corrected');
    try {
      await call('POST', `/v1/me/uses/${use.id}`, { right });
      if (!right) talk.write(m.followed_fix_start());
    } catch (error) {
      setState(before);
      toast(failure(error), { refused: true });
    }
  }
  return (
    <div className="followed">
      {use.faults.length ? (
        <div className="followed-wrong">
          <b>{m.followed_wrong()}</b>
          <ul>
            {use.faults.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="followed-row">
        <Link to="/s/$space/skills" params={{ space: space.id }} search={{ k: use.skill }}>
          <Icon name="i-book" />
          {use.name}
        </Link>
        {state === 'given' ? (
          <>
            <button className="btn sm" type="button" onClick={() => void judge(true)}>
              <Icon name="i-check" />
              {m.followed_right()}
            </button>
            <button className="btn sm ghost" type="button" onClick={() => void judge(false)}>
              <Icon name="i-pen" />
              {m.followed_fix()}
            </button>
          </>
        ) : (
          <small role="status">
            {state === 'accepted' ? m.followed_noted() : m.followed_tell()}
          </small>
        )}
      </div>
    </div>
  );
}
