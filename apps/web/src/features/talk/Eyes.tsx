import { useEffect, useRef, useState } from 'react';
import { Icon } from '@trame/design';
import { errorText } from '@/account/errors.ts';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

/** Opens the camera of the call, or closes it (spec 129). */
export function EyesButton({ className }: Readonly<{ className: string }>) {
  const { call, see } = useTalk();
  if (!call) return null;
  const on = call.eyes !== null;
  const name = on ? m.eyes_close() : m.eyes_open();
  return (
    <button
      className={on ? `${className} seeing` : className}
      type="button"
      aria-pressed={on}
      aria-label={name}
      title={name}
      disabled={call.state === 'opening'}
      onClick={() => see(on ? null : call.first)}
    >
      <Icon name="i-video" />
    </button>
  );
}

/** The picture itself, as Trame gets it; facing the person, it is a mirror. */
function Picture() {
  const { call } = useTalk();
  const video = useRef<HTMLVideoElement>(null);
  const open = call?.eyes && call.eyes !== 'opening' ? call.eyes : null;
  const stream = open?.stream ?? null;
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);
  return open ? (
    <video
      ref={video}
      className={open.side === 'front' ? 'front' : undefined}
      autoPlay
      muted
      playsInline
      aria-label={m.eyes_picture()}
    />
  ) : null;
}

/** A phone in the hand does not go dark while it shows something. */
function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const hold = () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
      navigator.wakeLock.request('screen').then(
        (l) => (over ? void l.release() : (lock = l)),
        () => undefined,
      );
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', hold);
      void lock?.release();
    };
  }, []);
}

/** What the camera sees, with a photo, the other camera, the lamp and the zoom one touch away. */
export function EyesView() {
  const { call } = useTalk();
  return call?.eyes ? <Seeing /> : null;
}
function Seeing() {
  const talk = useTalk();
  const { see, snap, tune, giving } = talk;
  const call = talk.call!;
  const open = call.eyes && call.eyes !== 'opening' ? call.eyes : null;
  const reading = giving.some((g) => !g.file && !g.error);
  const [lit, setLit] = useState(false);
  const [near, setNear] = useState(1);
  useAwake();
  // Another camera starts as it is: dark, and as wide as it sees.
  useEffect(() => {
    setLit(false);
    setNear(1);
  }, [open?.stream]);
  const closer = open?.zoom ? (near * 2 <= open.zoom.max ? near * 2 : 1) : 1;
  return (
    <div className={`eyes${call.muted ? ' off' : ''}`}>
      <Picture />
      <small role="status">
        {open ? (call.muted ? m.eyes_paused() : m.eyes_on()) : m.eyes_opening()}
      </small>
      {open ? (
        <div>
          {open.zoom ? (
            <button
              className="btn"
              type="button"
              aria-label={m.eyes_zoom({ times: near })}
              title={m.eyes_zoom({ times: near })}
              onClick={() => void tune({ zoom: closer }).then((ok) => ok && setNear(closer))}
            >
              {m.eyes_times({ times: near })}
            </button>
          ) : null}
          {open.light ? (
            <button
              className={lit ? 'btn lit' : 'btn'}
              type="button"
              aria-pressed={lit}
              aria-label={m.eyes_light()}
              title={m.eyes_light()}
              onClick={() => void tune({ light: !lit }).then((ok) => ok && setLit(!lit))}
            >
              <Icon name="i-sun" />
            </button>
          ) : null}
          <button className="btn pri" type="button" disabled={reading} onClick={snap}>
            <Icon name="i-camera" />
            {reading ? m.eyes_reading() : m.eyes_photo()}
          </button>
          {open.next ? (
            <button
              className="btn"
              type="button"
              aria-label={m.eyes_turn()}
              title={m.eyes_turn()}
              onClick={() => see(open.next!.side, open.next!.camera)}
            >
              <Icon name="i-refresh" />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Elsewhere in Trame, the camera still shows: nothing is seen without the person knowing. */
export function EyesFloat({ onBack }: Readonly<{ onBack: () => void }>) {
  const { call, see } = useTalk();
  if (!call?.eyes) return null;
  return (
    <div className={`eyes float${call.muted ? ' off' : ''}`}>
      <Picture />
      <button type="button" aria-label={m.call_return()} title={m.call_return()} onClick={onBack} />
      <button
        className="iconbtn"
        type="button"
        aria-label={m.eyes_close()}
        title={m.eyes_close()}
        onClick={() => see(null)}
      >
        <Icon name="i-x" />
      </button>
    </div>
  );
}

/** What went wrong with the camera or a photo, while the call goes on. */
export function EyesError() {
  const { error, giving } = useTalk();
  const code = error ?? giving.find((g) => g.error)?.error;
  return code ? (
    <p className="err" role="alert">
      {errorText(code)}
    </p>
  ) : null;
}
