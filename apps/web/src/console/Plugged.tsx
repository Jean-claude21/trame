import { Link } from '@tanstack/react-router';
import { assistantLogo, Icon } from '@trame/design';
import type { Agent, Routine } from './api.ts';
import { useConsole } from './context.tsx';
import * as m from '@/paraglide/messages.js';

export interface PluggedAssistant {
  id: string;
  name: string;
  paused: boolean;
}

/**
 * What works for the person right now (audit 028): the AIs plugged in, the routines on, the agents
 * on. Each part opens its own settings tab; nothing plugged says how to plug.
 */
export function Plugged({
  assistants,
  routines,
  agents,
}: Readonly<{ assistants: PluggedAssistant[]; routines: Routine[]; agents: Agent[] }>) {
  const { space } = useConsole();
  const ais = assistants.filter((a) => !a.paused);
  const on = routines.filter((r) => !r.paused).length;
  const keys = agents.filter((a) => !a.paused).length;
  const to = (tab: 'ai' | 'routines') => ({
    to: '/s/$space/settings' as const,
    params: { space: space.id },
    search: { tab },
  });
  return (
    <p className="plugged">
      <span className="plugged-k">{m.plugged_title()}</span>
      {ais.length ? (
        ais.map((a) => (
          <Link key={a.id} className="plugged-i" {...to('ai')}>
            <Icon name={assistantLogo(a.name)} />
            {a.name}
          </Link>
        ))
      ) : (
        <Link className="plugged-i warn" {...to('ai')}>
          {m.plugged_no_ai()}
        </Link>
      )}
      <Link className="plugged-i" {...to('routines')}>
        <Icon name="i-repeat" />
        {m.plugged_routines({ count: on })}
      </Link>
      <Link className="plugged-i" {...to('ai')}>
        <Icon name="i-bot" />
        {m.plugged_agents({ count: keys })}
      </Link>
    </p>
  );
}
