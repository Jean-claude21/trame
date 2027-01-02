import { type MapDoors } from './mapParts.tsx';

import { Link } from '@tanstack/react-router';
import { assistantLogo, BRANDS, Icon } from '@trame/design';

import { useConsole } from '@/shared/data/context.tsx';

import * as m from '@/paraglide/messages.js';

/** What reads and writes the space from outside, and whether it is open. */
export function MapDoorList({ doors }: Readonly<{ doors: MapDoors }>) {
  const { space } = useConsole();
  return (
    <div className="mdoors">
      {doors.accesses.length ? (
        doors.accesses.map((a) => (
          <Link
            key={a.id}
            className={`door${a.paused ? ' off' : ''}`}
            to="/s/$space/settings"
            params={{ space: space.id }}
            search={{ tab: 'access' }}
          >
            <Icon name={a.kind === 'assistant' ? assistantLogo(a.name) : 'i-code'} />
            {a.name}
            <small>{a.paused ? m.map_door_paused() : m.map_door_on()}</small>
          </Link>
        ))
      ) : (
        <Link
          className="door off"
          to="/s/$space/settings"
          params={{ space: space.id }}
          search={{ tab: 'access' }}
        >
          <Icon name="i-bot" />
          {m.plugged_no_ai()}
        </Link>
      )}
      {(
        [
          ['drive', doors.drive],
          ['calendar', doors.calendar],
          ['messenger', doors.messenger],
        ] as const
      )
        .filter(([, state]) => state !== null)
        .map(([brand, state]) => (
          <Link
            key={brand}
            className={`door${state ? '' : ' off'}`}
            to="/s/$space/settings"
            params={{ space: space.id }}
            search={{ tab: 'services' }}
          >
            <Icon name={BRANDS[brand]!.icon} />
            {BRANDS[brand]!.name}
            <small>{state ? m.map_door_on() : m.map_door_off()}</small>
          </Link>
        ))}
    </div>
  );
}
