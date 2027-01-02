import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon, Mascot } from '@trame/design';
import { useGiving, useFace, Beside } from '@/features/talk/index.ts';
import { call } from '@/shared/data/api.ts';
import { canApply, type Change } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { OpenElsewhere } from '@/shared/data/open.ts';
import { Strand } from '@/shared/ui/Strand.tsx';
import { type Shown, useTalk, drawings, lastDrawn } from '@/shared/data/talk.ts';
import type { ToolCall } from '@/shared/data/tools.ts';
import { Drawing, shapeOf, visualName } from '@/features/drawings/index.ts';
import * as m from '@/paraglide/messages.js';
import { onAsked, openTrame, isDesk } from '@/shared/data/desk.ts';
import { Rest } from './Rest.tsx';
import { Frame, Grip } from './Frame.tsx';
import { Say, Type, InCall } from './Say.tsx';

/** The space the companion was last in, kept on this device. */
export const SPACE_KEY = 'trame.companion.space';
const HOUR = 3_600_000;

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
