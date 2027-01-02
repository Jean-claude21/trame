import { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { Icon } from '@trame/design';
import { errorText } from '@/account/errors.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { CallView, CallEnd } from './Calling.tsx';
import { EyesView } from './Eyes.tsx';
import { useTalk, drawings } from '@/shared/data/talk.ts';
import { Drawing, shapeOf, visualName } from '@/features/drawings/index.ts';
import { useGiving } from './Giving.tsx';
import { Working } from './AtWork.tsx';
import { AsksBelow } from './AsksBelow.tsx';
import { AiNearEnd } from './AiToday.tsx';
import * as m from '@/paraglide/messages.js';
import { Head } from './TalkHead.tsx';
import { Field } from './TalkField.tsx';
import { Turn, Bird } from './Turn.tsx';

/**
 * The conversation (mockup « conversation ») : what is shown on top, the drawings kept, the words, the
 * field and the thread. Beside a page, on its own page or in the desktop window, by its own width.
 */
export function TalkView({ page = false }: Readonly<{ page?: boolean }>) {
  const talk = useTalk();
  const { structure } = useConsole();
  const all = drawings(talk.said);
  const shown = all.find((d) => d.id === talk.on);
  const giving = useGiving();
  // Aloud, the face first; the written conversation is one touch away, until the next call.
  const [words, setWords] = useState(false);
  const inCall = talk.call !== null;
  useEffect(() => setWords(false), [inCall]);
  const face = inCall ? !words : talk.recap !== null;
  if (face)
    return (
      <div className={`talk${page ? ' page' : ''}${giving.over ? ' over' : ''}`} {...giving.drop}>
        <Head page={page} />
        {inCall ? <CallView onWords={() => setWords(true)} /> : <CallEnd />}
      </div>
    );
  return (
    <div
      className={`talk${shown ? ' shows' : ''}${page ? ' page' : ''}${giving.over ? ' over' : ''}`}
      {...giving.drop}
    >
      <Head page={page} bar />
      <div className="talk-in">
        {shown ? (
          <div className="talk-see">
            <Drawing shown={shown} className="surface" onClose={() => talk.look(null)} />
            {all.length > 1 ? (
              <div className="trail">
                {all.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className={d.id === talk.on ? 'on' : ''}
                    aria-pressed={d.id === talk.on}
                    onClick={() => talk.look(d.id)}
                  >
                    <Icon name={shapeOf(d.visual).icon} />
                    <span>{visualName(d.visual, structure)}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="talk-say">
          <Words />
          <EyesView />
          <AiNearEnd />
          <Field />
        </div>
      </div>
    </div>
  );
}

/** What was said, the last words in sight. */
function Words() {
  const talk = useTalk();
  const box = useRef<HTMLDivElement>(null);
  // Follows the words as they come, unless the person went up to read.
  const follow = useRef(true);
  const asked = talk.said.filter((s) => s.who === 'person').length;
  useLayoutEffect(() => {
    follow.current = true;
  }, [asked]);
  useLayoutEffect(() => {
    if (follow.current && box.current) toTheEnd(box.current, talk.call !== null);
  }, [talk.said, talk.work, talk.error, talk.call]);
  // Opened large or closed, a drawing keeps its place in sight.
  const seen = useRef(talk.on);
  useLayoutEffect(() => {
    const id = talk.on ?? seen.current;
    seen.current = talk.on;
    if (id)
      box.current
        ?.querySelector(`[data-drawing="${CSS.escape(id)}"]`)
        ?.scrollIntoView({ block: 'nearest' });
  }, [talk.on]);
  return (
    <div
      className="words"
      ref={box}
      onScroll={(e) => {
        const el = e.currentTarget;
        const last = [...el.querySelectorAll<HTMLElement>('.me')].at(-1);
        follow.current =
          el.scrollHeight - el.scrollTop - el.clientHeight < 60 ||
          Boolean(last && Math.abs(last.offsetTop - el.offsetTop - 12 - el.scrollTop) < 4);
      }}
    >
      {talk.said.length ? null : <Start />}
      <div className="wlist" role="log" aria-live="polite" aria-busy={talk.work !== null}>
        {talk.said.map((s, i) => (
          <Turn key={i} said={s} at={i} coming={talk.work !== null && i === talk.said.length - 1} />
        ))}
      </div>
      {talk.work !== null ? (
        <p className="job" role="status">
          <Bird mood="think" />
          <Working work={talk.work} service={talk.service} />
        </p>
      ) : talk.call ? (
        <p className="job still" role="status">
          {talk.call.state === 'opening'
            ? m.voice_opening()
            : talk.call.muted
              ? m.voice_muted()
              : m.voice_listening()}
        </p>
      ) : null}
      {talk.error ? (
        <p className="err" role="alert">
          {errorText(talk.error)}
        </p>
      ) : null}
      <AsksBelow box={box} />
    </div>
  );
}

/**
 * To the last words, but never past what was asked: a long answer is read from its start. Aloud, one
 * follows what is being said.
 */
export function toTheEnd(box: HTMLElement, aloud: boolean) {
  const me = [...box.querySelectorAll<HTMLElement>('.me')].at(-1);
  const top = me ? me.offsetTop - box.offsetTop - 12 : Infinity;
  box.scrollTop = aloud ? box.scrollHeight : Math.min(box.scrollHeight, top);
}

/** Before the first word: what it is for, and three examples from this very space. */
function Start() {
  const talk = useTalk();
  const { structure } = useConsole();
  if (talk.available === false) return <p className="muted talk-none">{m.talk_unavailable()}</p>;
  const view = structure.views.find((v) => v.pinned) ?? structure.views[0];
  const tries = structure.apps.length
    ? [
        m.talk_try_space(),
        view ? m.talk_try_view({ name: view.name }) : null,
        m.talk_try_draw(),
      ].filter((t) => t !== null)
    : [m.talk_try_start(), m.talk_try_space()];
  return (
    <div className="talk-start">
      <Bird mood="joy" />
      <h1>{m.talk_start()}</h1>
      <p>{m.talk_empty()}</p>
      {tries.map((t) => (
        <button key={t} type="button" onClick={() => void talk.send(t)}>
          {t}
        </button>
      ))}
    </div>
  );
}
