import { useEffect, useRef, useState } from 'react';
import { Icon } from '@trame/design';
import * as m from '@/paraglide/messages.js';

/** Before something is unlinked: what stops, and what stays (spec 076). */
export function Sure({
  title,
  stops,
  stays,
  action,
  onYes,
  onClose,
}: Readonly<{
  title: string;
  stops: string[];
  stays: string[];
  action: string;
  onYes: () => Promise<void>;
  onClose: () => void;
}>) {
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', key);
    // The way out is under the hand first.
    box.current?.querySelector<HTMLElement>('.acts button:last-child')?.focus();
    return () => {
      window.removeEventListener('keydown', key);
      before?.focus?.();
    };
  }, []);
  return (
    <>
      <div className="scrim on" onClick={onClose} />
      <div
        className="modal on sure"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sure-title"
        ref={box}
      >
        <h2 id="sure-title">{title}</h2>
        <h3>{m.sure_stops()}</h3>
        <ul>
          {stops.map((s) => (
            <li key={s}>
              <Icon name="i-x" />
              {s}
            </li>
          ))}
        </ul>
        <h3>{m.sure_stays()}</h3>
        <ul className="stays">
          {stays.map((s) => (
            <li key={s}>
              <Icon name="i-check" />
              {s}
            </li>
          ))}
        </ul>
        <div className="acts">
          <button
            className="btn pri danger"
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void onYes().finally(() => setBusy(false));
            }}
          >
            {action}
          </button>
          <button className="btn" type="button" onClick={onClose}>
            {m.sure_keep()}
          </button>
        </div>
      </div>
    </>
  );
}
