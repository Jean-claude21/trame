import { Link } from '@tanstack/react-router';
import { assistantLogo, Icon } from '@trame/design';
import type { Access } from '@/features/connections/index.ts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

/**
 * What works for the person right now (audit 028): the AIs plugged in, the routines on, the
 * programs with a key. Each part opens its own settings tab; nothing plugged says how to plug.
 */
export function Plugged({
  accesses,
  routines,
}: Readonly<{ accesses: Access[]; routines: Routine[] }>) {
  const { space } = useConsole();
  const { available, setOpen } = useTalk();
  const ais = accesses.filter((a) => a.kind === 'assistant' && !a.paused);
  const on = routines.filter((r) => !r.paused).length;
  const keys = accesses.filter((a) => a.kind === 'program' && !a.paused).length;
  const to = (tab: 'access' | 'routines') => ({
    to: '/s/$space/settings' as const,
    params: { space: space.id },
    search: { tab },
  });
  return (
    <p className="plugged">
      <span className="plugged-k">{m.plugged_title()}</span>
      {available ? (
        <button type="button" className="plugged-i" onClick={() => setOpen(true)}>
          <Icon name="m-trame" />
          {m.plugged_own()}
        </button>
      ) : null}
      {available || ais.length ? (
        ais.map((a) => (
          <Link key={a.id} className="plugged-i" {...to('access')}>
            <Icon name={assistantLogo(a.name)} />
            {a.name}
          </Link>
        ))
      ) : (
        <Link className="plugged-i warn" {...to('access')}>
          {m.plugged_no_ai()}
        </Link>
      )}
      <Link className="plugged-i" {...to('routines')}>
        <Icon name="i-repeat" />
        {m.plugged_routines({ count: on })}
      </Link>
      {keys ? (
        <Link className="plugged-i" {...to('access')}>
          <Icon name="i-code" />
          {m.plugged_programs({ count: keys })}
        </Link>
      ) : null}
    </p>
  );
}
