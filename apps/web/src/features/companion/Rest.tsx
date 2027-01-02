import { useState, useRef, useEffect } from 'react';
import { type Mood, Icon, Mascot } from '@trame/design';
import { useConsole } from '@/shared/data/context.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';
import { isDesk, drag } from '@/shared/data/desk.ts';
import { Frame } from './Frame.tsx';

/** How long the two gestures stay once the mouse has left, in milliseconds. */
const LINGER = 280;

/**
 * At rest (spec 074): the mascot alone. It is held to be moved and pressed to open; beside it, when one
 * comes near, talking and writing, or hanging up while a call goes on.
 */
export function Rest({
  mood,
  count,
  onOpen,
  onTalk,
}: Readonly<{ mood: Mood; count: number; onOpen: () => void; onTalk: () => void }>) {
  const talk = useTalk();
  const { viewer } = useConsole();
  const [near, setNear] = useState(false);
  const leaving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const from = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  const come = () => {
    clearTimeout(leaving.current);
    setNear(true);
  };
  const leave = () => {
    clearTimeout(leaving.current);
    leaving.current = setTimeout(() => setNear(false), LINGER);
  };
  useEffect(() => () => clearTimeout(leaving.current), []);
  return (
    <Frame
      state={near ? 'near' : 'rest'}
      onMouseEnter={come}
      onMouseLeave={leave}
      onFocus={come}
      onBlur={leave}
    >
      <div className="comp-pill">
        {near ? (
          talk.call ? (
            <button
              className="iconbtn hang"
              type="button"
              aria-label={m.voice_end()}
              title={m.voice_end()}
              onClick={talk.hangUp}
            >
              <Icon name="i-call" />
            </button>
          ) : (
            <>
              {talk.voice ? (
                <button
                  className="iconbtn speak"
                  type="button"
                  aria-label={m.comp_talk()}
                  title={m.comp_talk_keys()}
                  onClick={onTalk}
                >
                  <Icon name="i-call" />
                </button>
              ) : null}
              <button
                className="iconbtn"
                type="button"
                aria-label={m.comp_write()}
                title={m.comp_write()}
                onClick={onOpen}
              >
                <Icon name="i-pen" />
              </button>
            </>
          )
        ) : null}
        <button
          className="comp-face"
          type="button"
          aria-label={count ? `${m.comp_open()}, ${m.comp_waiting({ count })}` : m.comp_open()}
          title={isDesk() ? m.comp_open_or_move() : m.comp_open()}
          onMouseDown={(e) => {
            if (e.button) return;
            from.current = { x: e.screenX, y: e.screenY };
            moved.current = false;
          }}
          onMouseMove={(e) => {
            const at = from.current;
            if (!at || !e.buttons || !isDesk()) return;
            // A hand is never quite still: under four pixels it is a click.
            if (Math.hypot(e.screenX - at.x, e.screenY - at.y) < 4) return;
            from.current = null;
            moved.current = true;
            drag();
          }}
          onClick={() => {
            const held = moved.current;
            moved.current = false;
            if (!held) onOpen();
          }}
        >
          {talk.call ? <Ring /> : null}
          <Mascot kind={viewer.mascot} mood={mood} />
          {count ? <span className="comp-n">{count > 9 ? '9+' : count}</span> : null}
        </button>
      </div>
    </Frame>
  );
}

/** Around the mascot during a call, it follows the voice, read at each frame. */
function Ring() {
  const { call: c } = useTalk();
  const ring = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!c) return;
    let frame = 0;
    let size = 0;
    const draw = () => {
      size += ((c.who() ? 0.35 + Math.min(1, c.level()) : 0) - size) * 0.2;
      ring.current?.style.setProperty('--loud', size.toFixed(3));
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [c]);
  return <span className="comp-ring" data-who={c?.muted ? 'muted' : 'on'} ref={ring} />;
}
