import { useEffect, useRef } from 'react';
import { Icon } from '@trame/design';
import type { Side } from '@trame/adapter-voice/browser';
import { errorText } from '@/account/errors.ts';
import { useTalk } from './talk.ts';
import * as m from '@/paraglide/messages.js';

/** In the hand, one shows what is in front; at a desk, the only camera looks at the person. */
const firstSide = (): Side => (matchMedia('(pointer: coarse)').matches ? 'back' : 'front');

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
      onClick={() => see(on ? null : firstSide())}
    >
      <Icon name="i-camera" />
    </button>
  );
}

/** What the camera sees, as Trame sees it, with a photo and the other camera one touch away. */
export function EyesView() {
  const { call, see, snap, giving } = useTalk();
  const video = useRef<HTMLVideoElement>(null);
  const eyes = call?.eyes ?? null;
  const stream = eyes && eyes !== 'opening' ? eyes.stream : null;
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);
  if (!call || !eyes) return null;
  const open = eyes === 'opening' ? null : eyes;
  const reading = giving.some((g) => !g.file && !g.error);
  return (
    <div className={`eyes${call.muted ? ' off' : ''}`}>
      {open ? (
        <video
          ref={video}
          className={open.side === 'front' ? 'front' : undefined}
          autoPlay
          muted
          playsInline
          aria-label={m.eyes_picture()}
        />
      ) : null}
      <small role="status">
        {open ? (call.muted ? m.eyes_paused() : m.eyes_on()) : m.eyes_opening()}
      </small>
      {open ? (
        <div>
          <button className="btn pri" type="button" disabled={reading} onClick={snap}>
            {reading ? m.eyes_reading() : m.eyes_photo()}
          </button>
          {open.turns ? (
            <button
              className="btn"
              type="button"
              aria-label={m.eyes_turn()}
              title={m.eyes_turn()}
              onClick={() => see(open.side === 'front' ? 'back' : 'front')}
            >
              <Icon name="i-refresh" />
            </button>
          ) : null}
        </div>
      ) : null}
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
