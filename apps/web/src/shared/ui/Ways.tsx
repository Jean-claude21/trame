import { useEffect, useId, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { call } from '@/shared/data/api.ts';
import type { Way } from '@/shared/data/routineShapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { ReceiveHere } from './Devices.tsx';
import { useDevices } from '@/shared/data/push.ts';
import { WAYS } from '@/shared/words/routines.ts';
import * as m from '@/paraglide/messages.js';

export const WAY: Record<Way, () => string> = {
  device: m.routine_where_device,
  messenger: m.routine_where_messenger,
  email: m.routine_where_email,
};

/**
 * Where something arrives (spec 079): one box for each way, ticked alone or together. The last one stays,
 * unless `silent` says what nothing ticked means. A way that is not ready says so, and how to make it.
 */
export function Ways({
  label,
  ways,
  onChange,
  disabled = false,
  silent,
}: Readonly<{
  label: string;
  ways: Way[];
  onChange: (ways: Way[]) => void;
  disabled?: boolean;
  silent?: string;
}>) {
  const id = useId();
  return (
    <div className="field ways">
      <span id={id}>{label}</span>
      <span className="choices" role="group" aria-labelledby={id}>
        {WAYS.map((way) => {
          const on = ways.includes(way);
          return (
            <label className="check" key={way}>
              <input
                type="checkbox"
                checked={on}
                disabled={disabled || (on && ways.length === 1 && !silent)}
                onChange={() => onChange(WAYS.filter((w) => (w === way ? !on : ways.includes(w))))}
              />
              {WAY[way]()}
            </label>
          );
        })}
      </span>
      {silent && !ways.length ? <small className="muted">{silent}</small> : null}
      {ways.includes('device') ? <Arrives /> : null}
      {ways.includes('messenger') ? <Linked /> : null}
    </div>
  );
}

/** Where « on my devices » leads today: their names, and this one when it is not among them. */
function Arrives() {
  const state = useDevices();
  if (state.here === 'checking') return null;
  return (
    <div className="dev-in">
      <p className="muted">
        {state.devices.length
          ? m.devices_arrive({ names: state.devices.map((d) => d.label).join(', ') })
          : m.devices_none()}
      </p>
      <ReceiveHere state={state} />
    </div>
  );
}

/** Said only when Telegram is not linked yet: the messages would reach nobody that way. */
function Linked() {
  const { space } = useConsole();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let here = true;
    call<{ linked: boolean }>('GET', '/v1/messenger')
      .then((s) => here && setMissing(!s.linked))
      .catch(() => undefined);
    return () => {
      here = false;
    };
  }, []);
  if (!missing) return null;
  return (
    <div className="dev-in">
      <p className="muted">{m.ways_messenger_missing()}</p>
      <Link
        className="btn sm"
        to="/s/$space/settings"
        params={{ space: space.id }}
        search={{ tab: 'services' }}
      >
        {m.ways_messenger_link()}
      </Link>
    </div>
  );
}
