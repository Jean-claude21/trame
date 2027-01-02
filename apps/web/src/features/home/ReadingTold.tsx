import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call, read } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import * as m from '@/paraglide/messages.js';

/** Said once to each person, new or not: Trame reads their lists by itself, and how to limit it (spec 112). */
export function ReadingTold() {
  const { space, toast } = useConsole();
  const [told, setTold] = useState(true);
  useEffect(() => {
    let gone = false;
    read<{ told: boolean }>('/v1/me/understanding').then(
      (rights) => !gone && setTold(rights.told),
      // Not known: said the next time rather than wrongly now.
      () => undefined,
    );
    return () => {
      gone = true;
    };
  }, []);
  if (told) return null;
  return (
    <section className="remind told" aria-labelledby="reading-told">
      <Icon name="i-eye" />
      <div>
        <b id="reading-told">{m.meanings_told_title()}</b>
        <small>{m.meanings_told_lead()}</small>
        <div className="told-acts">
          <button
            className="btn sm pri"
            type="button"
            onClick={() => {
              setTold(true);
              call('PUT', '/v1/me/understanding', { alone: true }).catch((error: unknown) => {
                setTold(false);
                toast(failure(error), { refused: true });
              });
            }}
          >
            {m.meanings_told_go()}
          </button>
          <Link
            className="btn sm"
            to="/s/$space/settings"
            params={{ space: space.id }}
            search={{ tab: 'my-ai' }}
          >
            {m.meanings_told_less()}
          </Link>
        </div>
      </div>
    </section>
  );
}
