import { useEffect, useState } from 'react';
import { Icon } from '@trame/design';
import { ReceiveHere } from '@/shared/ui/Devices.tsx';
import { useDevices } from '@/shared/data/push.ts';
import * as m from '@/paraglide/messages.js';

const LATER = 'trame.remind.later';

/** While no device receives the reminders, the home offers this one, until it is set aside (spec 061). */
export function RemindHere() {
  const state = useDevices();
  const [later, setLater] = useState(true);
  useEffect(() => setLater(localStorage.getItem(LATER) === '1'), []);
  const useful = state.here === 'off' || state.here === 'install';
  if (later || !useful || state.devices.length) return null;
  return (
    <section className="remind">
      <Icon name="i-bell" />
      <div>
        <b>{m.remind_here_title()}</b>
        <small>{m.remind_lead()}</small>
        <ReceiveHere state={state} />
      </div>
      <button
        className="iconbtn"
        type="button"
        aria-label={m.remind_later()}
        title={m.remind_later()}
        onClick={() => {
          localStorage.setItem(LATER, '1');
          setLater(true);
        }}
      >
        <Icon name="i-x" />
      </button>
    </section>
  );
}
