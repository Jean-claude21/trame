import { useEffect, useRef } from 'react';
import { BRANDS, Icon } from '@trame/design';
import type { OuterEvent } from './Calendar.tsx';
import * as m from '@/paraglide/messages.js';

const ANSWER = {
  yes: m.event_guest_yes,
  no: m.event_guest_no,
  maybe: m.event_guest_maybe,
  waiting: m.event_guest_waiting,
};

/** An event of the person's own calendar (spec 084): when, where, with whom, and the way in. */
export function EventWindow({
  event: e,
  title,
  when,
  onClose,
}: Readonly<{ event: OuterEvent; title: string; when: string; onClose: () => void }>) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!box.current?.open) box.current?.showModal();
  }, []);
  return (
    <dialog
      ref={box}
      className="ev-win"
      aria-label={title}
      onClose={onClose}
      onClick={(c) => c.target === box.current && box.current.close()}
    >
      <div className="ev-in">
        <header>
          <div>
            <b>{title}</b>
            <p>{when}</p>
          </div>
          <button
            className="iconbtn"
            type="button"
            aria-label={m.close()}
            onClick={() => box.current?.close()}
          >
            <Icon name="i-x" />
          </button>
        </header>
        {e.place || e.guests?.length ? (
          <dl>
            {e.place ? (
              <div>
                <dt>{m.event_place()}</dt>
                <dd>{e.place}</dd>
              </div>
            ) : null}
            {e.guests?.length ? (
              <div>
                <dt>{m.event_guests()}</dt>
                <dd>
                  <ul>
                    {e.guests.map((g) => (
                      <li key={g.email}>
                        <span>{g.name || g.email}</span>
                        <small>{ANSWER[g.answer]()}</small>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            ) : null}
          </dl>
        ) : null}
        <footer>
          {e.link ? (
            <a className="btn" href={e.link} target="_blank" rel="noreferrer">
              <Icon name={BRANDS.calendar!.icon} />
              {m.event_open({ name: m.calendar_brand() })}
            </a>
          ) : null}
          {e.meet ? (
            <a className="btn pri" href={e.meet} target="_blank" rel="noreferrer">
              {m.event_join()}
            </a>
          ) : null}
        </footer>
      </div>
    </dialog>
  );
}
