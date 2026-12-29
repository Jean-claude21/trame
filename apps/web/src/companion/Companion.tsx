import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon, Mascot, type Mood } from '@trame/design';
import { useFace } from '@/console/Calling.tsx';
import { errorText } from '@/account/errors.ts';
import { call, canApply, type Change } from '@/console/api.ts';
import { useConsole } from '@/console/context.tsx';
import { Placing } from '@/render/fences.tsx';
import { Markdown } from '@/render/Markdown.tsx';
import { OpenElsewhere, useOpenEntry } from '@/console/open.ts';
import { Strand } from '@/console/Strand.tsx';
import { drawings, lastDrawn, paperOf, useTalk, wordsOf, type Shown } from '@/console/talk.ts';
import { NoteBar, NoteButton } from '@/console/VoiceNote.tsx';
import { Beside, toTheEnd } from '@/console/TalkView.tsx';
import { Used, Working } from '@/console/AtWork.tsx';
import type { ToolCall } from '@/console/tools.ts';
import { shapeOf, visualName } from '@/console/VisualBlock.tsx';
import { Drawing } from '@/console/Drawing.tsx';
import { Gave, GiveButton, GivingRow, useGiving } from '@/console/Giving.tsx';
import * as m from '@/paraglide/messages.js';
import { drag, fit, isDesk, onAsked, onSide, openTrame } from './desk.ts';

/** The space the companion was last in, kept on this device. */
export const SPACE_KEY = 'trame.companion.space';
const HOUR = 3_600_000;

/** The frame every state shares: it takes the window's size, and its links open in Trame. */
export function Frame({
  state,
  children,
  ...drop
}: Readonly<{ state: string; children: ReactNode } & HTMLAttributes<HTMLElement>>) {
  const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    document.documentElement.classList.add('companion');
    document.documentElement.classList.toggle('desk', isDesk());
    if (!isDesk()) return;
    // The window is as small as this box: only the screen tells how far it may grow.
    document.documentElement.style.setProperty('--screen', `${screen.availHeight}px`);
    const el = box.current!;
    const tell = () => void fit(el.offsetWidth, el.offsetHeight);
    const watch = new ResizeObserver(tell);
    watch.observe(el);
    tell();
    const side = onSide();
    return () => {
      watch.disconnect();
      side();
    };
  }, []);
  const outside = (e: MouseEvent) => {
    const link = (e.target as Element).closest('a[href]');
    if (!link) return;
    e.preventDefault();
    e.stopPropagation();
    openTrame(link.getAttribute('href')!);
  };
  return (
    <main className="comp" data-state={state} ref={box} onClickCapture={outside} {...drop}>
      {children}
    </main>
  );
}

/** Held by its thread, the window moves. */
export const Mark = () => (
  <span className="mark" aria-hidden="true">
    <svg>
      <use href="#m-trame" />
    </svg>
  </span>
);

interface Waiting {
  shown: Shown[];
  talks: { id: string; title: string }[];
}

/**
 * Trame beside the work (validated mockup « conversation ») : a pill at rest, the conversation and what
 * it is about when called, what waits on return. It is not the console in a small window.
 */
export function Companion() {
  const talk = useTalk();
  const giving = useGiving();
  const { space, spaces, structure, revision, viewer } = useConsole();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [waiting, setWaiting] = useState<Waiting>({ shown: [], talks: [] });
  const face = useFace(talk.call, talk.work !== null);
  const recap = talk.recap?.done.length ? talk.recap.done : null;
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => localStorage.setItem(SPACE_KEY, space.id), [space.id]);

  const look = useCallback(async () => {
    const [changes, calls, talks] = await Promise.all([
      canApply(space.role)
        ? call<{ changes: Change[] }>('GET', `/v1/spaces/${space.id}/changes?state=proposed`)
        : { changes: [] },
      call<{ calls: ToolCall[] }>('GET', '/v1/me/tool-calls?state=waiting'),
      call<{ talks: { id: string; title: string; unread: boolean }[] }>(
        'GET',
        `/v1/spaces/${space.id}/talks`,
      ),
    ]);
    setWaiting({
      shown: [
        ...calls.calls.map((c): Shown => ({ kind: 'call', id: c.id })),
        ...changes.changes.map((c): Shown => ({ kind: 'change', id: c.id, state: 'proposed' })),
      ].slice(0, 20),
      talks: talks.talks.filter((t) => t.unread),
    });
  }, [space.id, space.role]);
  // On opening, after a gesture, and once an hour on the hour: nothing keeps the base awake.
  useEffect(() => {
    void look().catch(() => undefined);
  }, [look, open, revision]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(
        () => {
          void look().catch(() => undefined);
          next();
        },
        HOUR - (Date.now() % HOUR),
      );
    };
    next();
    return () => clearTimeout(timer);
  }, [look]);

  const speak = () => {
    setOpen(true);
    if (talk.call) return;
    if (talk.voice) void talk.startCall();
    else field.current?.focus();
  };
  const write = () => {
    setOpen(true);
    // The field appears with the panel.
    requestAnimationFrame(() => field.current?.focus());
  };
  const rest = () => {
    talk.closeRecap();
    setOpen(false);
  };
  const asked = useRef({ speak, write });
  asked.current = { speak, write };
  useEffect(
    () => onAsked((a) => (a === 'talk' ? asked.current.speak() : asked.current.write())),
    [],
  );

  const inCall = talk.call !== null;
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      // Never hangs up by accident.
      if (e.key === 'Escape' && !talk.call) rest();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [talk.call]);

  const all = drawings(talk.said);
  // No room to draw inside the words: what is drawn stands above them.
  const shown = recap ? undefined : (all.find((d) => d.id === talk.on) ?? lastDrawn(talk.said));
  const count = waiting.shown.length + waiting.talks.length;
  const back = !recap && !talk.said.length && !inCall && count > 0;
  const surface = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (surface.current) surface.current.scrollTop = 0;
  }, [talk.on, recap]);

  if (!open)
    return (
      <Rest
        mood={recap && !inCall ? 'joy' : face.mood}
        count={count + (recap ? 1 : 0)}
        onOpen={write}
        onTalk={speak}
      />
    );

  return (
    <OpenElsewhere.Provider value={(id) => openTrame(`/s/${space.id}?e=${id}`)}>
      <Frame
        state={back ? 'back' : 'open'}
        {...giving.drop}
        {...(giving.over ? { 'data-over': '' } : {})}
      >
        {shown && !recap ? (
          <Drawing shown={shown} className="comp-see" />
        ) : recap || back ? (
          <div
            className="comp-see"
            ref={surface}
            role="region"
            aria-label={m.talk_shown()}
            tabIndex={0}
          >
            {recap ? (
              <div className="comp-in" key="recap">
                <h3>{m.comp_recap()}</h3>
                <div className="comp-rows">
                  {recap.map((s) => (
                    <Beside key={`${s.kind}-${s.id}`} shown={s} />
                  ))}
                </div>
              </div>
            ) : (
              <div className="comp-in" key="back">
                <h3>{m.comp_back()}</h3>
                <div className="comp-rows">
                  {waiting.talks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="did"
                      onClick={() => void talk.load(t.id).catch(() => undefined)}
                    >
                      <Icon name="i-note" />
                      <span>
                        {t.title}
                        <small>{m.comp_wrote()}</small>
                      </span>
                      <span className="btn sm ghost">{m.comp_read()}</span>
                    </button>
                  ))}
                  {waiting.shown.map((s) => (
                    <Beside key={`${s.kind}-${s.id}`} shown={s} />
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
        {all.length > 1 && !recap ? (
          <div className="trail">
            {all.map((d) => (
              <button
                key={d.id}
                type="button"
                className={d.id === shown?.id ? 'on' : ''}
                aria-pressed={d.id === shown?.id}
                onClick={() => talk.look(d.id)}
              >
                <Icon name={shapeOf(d.visual).icon} />
                <span>{visualName(d.visual, structure)}</span>
              </button>
            ))}
          </div>
        ) : null}
        <Say recap={recap !== null} />
        <Type field={field} onSent={talk.closeRecap} />
        <div className="comp-pill">
          <Mascot
            kind={viewer.mascot}
            mood={recap && !inCall ? 'joy' : face.mood}
            className={inCall && !shown ? 'grown' : ''}
          />
          {inCall ? <InCall /> : <Strand who={talk.work === null ? null : 'trame'} />}
          {inCall ? null : (
            <>
              {spaces.length > 1 ? (
                <select
                  className="comp-space"
                  aria-label={m.comp_space()}
                  value={space.id}
                  onChange={(e) =>
                    void navigate({ to: '/companion/$space', params: { space: e.target.value } })
                  }
                >
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : null}
              {talk.said.length ? (
                <button
                  className="iconbtn"
                  type="button"
                  aria-label={m.talk_new()}
                  title={m.talk_new()}
                  onClick={talk.start}
                >
                  <Icon name="i-plus" />
                </button>
              ) : null}
              <button
                className="iconbtn"
                type="button"
                aria-label={m.comp_open_trame()}
                title={m.comp_open_trame()}
                onClick={() => openTrame(`/s/${space.id}${talk.id ? `/talk?t=${talk.id}` : ''}`)}
              >
                <Icon name="i-expand" />
              </button>
              {talk.voice ? (
                <button
                  className="iconbtn speak"
                  type="button"
                  aria-label={m.comp_talk()}
                  title={m.comp_talk_keys()}
                  onClick={speak}
                >
                  <Icon name="i-call" />
                </button>
              ) : null}
              <button
                className="iconbtn less"
                type="button"
                aria-label={m.comp_rest()}
                title={m.comp_rest()}
                onClick={rest}
              >
                <Icon name="i-chev" />
              </button>
            </>
          )}
          {inCall ? (
            <button
              className="iconbtn less"
              type="button"
              aria-label={m.comp_rest()}
              title={m.comp_rest()}
              onClick={() => setOpen(false)}
            >
              <Icon name="i-chev" />
            </button>
          ) : null}
          {isDesk() ? <Grip /> : null}
        </div>
      </Frame>
    </OpenElsewhere.Provider>
  );
}

/** How long the two gestures stay once the mouse has left, in milliseconds. */
const LINGER = 280;

/**
 * At rest (spec 074): the mascot alone. It is held to be moved and pressed to open; beside it, when one
 * comes near, talking and writing, or hanging up while a call goes on.
 */
function Rest({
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

/** Six dots to hold the open window by. */
const Grip = () => (
  <span className="comp-grip" aria-hidden="true" title={m.comp_move()} onMouseDown={drag} />
);

function InCall() {
  const { call: c, mute, hangUp } = useTalk();
  const [now, setNow] = useState({ s: 0, who: null as 'person' | 'trame' | null });
  useEffect(() => {
    if (!c) return;
    const t = setInterval(
      () => setNow({ s: Math.floor((Date.now() - c.since) / 1000), who: c.who() }),
      120,
    );
    return () => clearInterval(t);
  }, [c]);
  if (!c) return null;
  return (
    <>
      <Strand who={now.who} level={c.level} />
      <span className="num call-t" aria-hidden="true">
        {Math.floor(now.s / 60)}:{String(now.s % 60).padStart(2, '0')}
      </span>
      <button
        className={`iconbtn${c.muted ? ' off' : ''}`}
        type="button"
        aria-pressed={c.muted}
        aria-label={c.muted ? m.voice_unmute() : m.voice_mute()}
        title={c.muted ? m.voice_unmute() : m.voice_mute()}
        disabled={c.state === 'opening'}
        onClick={() => mute(!c.muted)}
      >
        <Icon name={c.muted ? 'i-micoff' : 'i-mic'} />
      </button>
      <button
        className="iconbtn hang"
        type="button"
        aria-label={m.voice_end()}
        title={m.voice_end()}
        onClick={hangUp}
      >
        <Icon name="i-call" />
      </button>
    </>
  );
}

/** The last words of each, as one hears them: the whole conversation is in Trame. */
function Say({ recap }: Readonly<{ recap: boolean }>) {
  const talk = useTalk();
  const box = useRef<HTMLDivElement>(null);
  const last = talk.said.at(-1);
  const me = last?.who === 'person' ? last : talk.said.filter((s) => s.who === 'person').at(-1);
  const it = last?.who === 'trame' ? last : undefined;
  const paper = paperOf(talk.said, talk.call);
  // The voice's few words first, then what it put on the screen, read from its start.
  const said = [it === paper ? undefined : it, paper].flatMap((s) => (s ? [wordsOf(s)] : []));
  const page = paper ? talk.said.indexOf(paper) : -1;
  useLayoutEffect(() => {
    if (box.current && page < 0) toTheEnd(box.current, talk.call !== null);
  }, [talk.said, talk.call, page]);
  useLayoutEffect(() => {
    if (box.current && page >= 0) box.current.scrollTop = 0;
  }, [page]);
  const open = useOpenEntry();
  const state = talk.call
    ? talk.call.state === 'opening'
      ? m.voice_opening()
      : talk.call.muted
        ? m.voice_muted()
        : m.voice_listening()
    : null;
  return (
    <div className={paper ? 'comp-say reads' : 'comp-say'} ref={box} role="log" aria-live="polite">
      {me ? (
        <div className="me">
          {me.shown.map((s) => (s.kind === 'file' ? <Gave key={s.id} file={s} /> : null))}
          {me.text}
        </div>
      ) : null}
      {said.filter(Boolean).map((words, i) => (
        <div className="it" key={i}>
          {/* What it draws stands above, larger. */}
          <Placing.Provider value={() => null}>
            <Markdown text={words} onEntry={open} />
          </Placing.Provider>
        </div>
      ))}
      {recap
        ? null
        : it?.shown
            .filter((s) => s.kind !== 'visual' && s.kind !== 'used')
            .map((s) => <Beside key={`${s.kind}-${s.id}`} shown={s} />)}
      {recap || !it ? null : <Used shown={it.shown} />}
      {talk.work !== null ? (
        <p className="job" role="status">
          <i aria-hidden="true" />
          <Working work={talk.work} service={talk.service} />
        </p>
      ) : state && !it ? (
        <p className="hear" role="status">
          {state}
        </p>
      ) : !last ? (
        <p className="hear">{talk.available === false ? m.talk_unavailable() : m.comp_hello()}</p>
      ) : null}
      {talk.error ? (
        <p className="err" role="alert">
          {errorText(talk.error)}
        </p>
      ) : null}
    </div>
  );
}

function Type({
  field,
  onSent,
}: Readonly<{ field: React.RefObject<HTMLInputElement | null>; onSent: () => void }>) {
  const talk = useTalk();
  const [text, setText] = useState('');
  const busy = talk.work !== null && !talk.call;
  const { onPaste } = useGiving();
  const reading = talk.giving.some((g) => !g.file && !g.error);
  const full = Boolean(text.trim()) || talk.giving.some((g) => g.file);
  useEffect(() => {
    if (!talk.draft) return;
    setText(talk.draft.text);
    field.current?.focus();
  }, [talk.draft, field]);
  async function send(e: FormEvent) {
    e.preventDefault();
    const words = text.trim();
    if (!full || reading || busy) return;
    setText('');
    onSent();
    if (!(await talk.send(words))) setText((now) => now || words);
  }
  if (talk.note)
    return (
      <div className="comp-type">
        <GivingRow />
        <NoteBar />
      </div>
    );
  return (
    <form className="comp-type" onSubmit={(e) => void send(e)}>
      <GivingRow />
      <GiveButton />
      <input
        onPaste={onPaste}
        ref={field}
        value={text}
        maxLength={8000}
        disabled={talk.available === false}
        aria-label={m.comp_write()}
        placeholder={talk.call ? m.voice_field() : m.talk_field()}
        onChange={(e) => setText(e.target.value)}
      />
      {busy ? (
        <button className="btn sm" type="button" onClick={talk.stop}>
          {m.talk_stop()}
        </button>
      ) : full ? (
        <button
          className="iconbtn"
          type="submit"
          aria-label={m.talk_send()}
          title={m.talk_send()}
          disabled={reading}
        >
          <Icon name="i-back" />
        </button>
      ) : reading ? null : (
        <NoteButton />
      )}
    </form>
  );
}
