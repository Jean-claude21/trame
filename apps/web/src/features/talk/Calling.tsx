import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon, Mascot, type Mood } from '@trame/design';
import { errorText } from '@/account/errors.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { EyesButton, EyesError, EyesView } from './Eyes.tsx';
import { Drawing } from '@/features/drawings/index.ts';
import { drawings, paperOf, secondsLeft, useTalk, wordsOf, type Call } from '@/shared/data/talk.ts';
import { Working } from './AtWork.tsx';
import { Beside, Turn } from './TalkView.tsx';
import * as m from '@/paraglide/messages.js';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** What the face does, ten times a second: the mouth opens with the sound itself. */
export function useFace(call: Call | null, working: boolean): { mood: Mood; seconds: number } {
  const [now, setNow] = useState<{ mood: Mood; seconds: number }>({ mood: 'rest', seconds: 0 });
  useEffect(() => {
    if (!call) return;
    const read = () => {
      const who = call.who();
      const mood: Mood =
        call.state === 'opening' || (call.muted && who !== 'trame')
          ? 'rest'
          : who === 'trame'
            ? call.level() > 0.12
              ? 'speak'
              : 'quiet'
            : working
              ? 'think'
              : 'listen';
      const seconds = Math.floor((Date.now() - call.since) / 1000);
      setNow((was) => (was.mood === mood && was.seconds === seconds ? was : { mood, seconds }));
    };
    read();
    const t = setInterval(read, 100);
    return () => clearInterval(t);
  }, [call, working]);
  return call ? now : { mood: working ? 'think' : 'rest', seconds: 0 };
}

/** « 8 min restantes », or what was used when nothing caps the calls. */
export function minutesText(calls: ReturnType<typeof useTalk>['calls'], during = 0): string {
  const left = secondsLeft(calls);
  if (left === null)
    return calls.seconds ? m.call_used({ minutes: Math.ceil(calls.seconds / 60) }) : m.call_first();
  const now = Math.max(0, left - during);
  return now > 0 ? m.call_left({ minutes: Math.ceil(now / 60) }) : m.call_none_left();
}

/** The last sentences of what is being said: the whole of it is in the conversation. */
export function lastWords(text: string, most = 180): string {
  const sentences = text.trim().match(/[^.!?…]+[.!?…]*\s*/g) ?? [];
  let kept = '';
  for (const s of sentences.reverse()) {
    if (kept && (kept + s).length > most) break;
    kept = s + kept;
  }
  return kept.trim();
}

/** The call (spec 061): the face, what it says, what it shows, and the way out. */
export function CallView({ onWords }: Readonly<{ onWords: () => void }>) {
  const talk = useTalk();
  const { viewer } = useConsole();
  const c = talk.call!;
  const { mood, seconds } = useFace(c, talk.work !== null);
  const shown = drawings(talk.said).find((d) => d.id === talk.on);
  const last = talk.said.at(-1);
  // What the chat answered on the call stays in front of them until something else does.
  const paper = shown ? undefined : paperOf(talk.said, c);
  const sees = Boolean(shown ?? paper ?? c.eyes);
  const heard = last === paper ? talk.said.filter((s) => s.spoken).at(-1) : last;
  const words = heard ? wordsOf(heard) : '';
  const left = secondsLeft(talk.calls);
  const state =
    talk.work !== null ? (
      <Working work={talk.work} service={talk.service} />
    ) : c.state === 'opening' ? (
      m.voice_opening()
    ) : c.muted ? (
      m.voice_muted()
    ) : (
      m.voice_listening()
    );
  return (
    <div className={`callv${sees ? ' shows' : ''}${c.eyes && !shown && !paper ? ' sees' : ''}`}>
      <div className="callv-top">
        <Mascot kind={viewer.mascot} mood={mood} />
        <div className="callv-say" role="log" aria-live="polite">
          {heard && words ? (
            <p className={heard.who}>{lastWords(words, sees ? 110 : 180)}</p>
          ) : null}
          <small role="status">
            {state} · <span className="num">{clock(seconds)}</span>
          </small>
        </div>
      </div>
      {last?.who === 'trame' && last !== paper
        ? last.shown
            .filter((s) => s.kind !== 'visual' && s.kind !== 'used')
            .slice(-2)
            .map((s) => <Beside key={`${s.kind}-${s.id}`} shown={s} />)
        : null}
      {shown ? <Drawing shown={shown} className="surface" onClose={() => talk.look(null)} /> : null}
      {paper ? (
        <div className="surface paper" role="region" aria-label={m.call_paper()} tabIndex={0}>
          <Turn said={paper} at={talk.said.indexOf(paper)} coming={false} whole />
        </div>
      ) : null}
      <EyesView />
      <EyesError />
      {left !== null && left - seconds < 120 ? (
        <p className="callv-left">{minutesText(talk.calls, seconds)}</p>
      ) : null}
      <div className="callv-acts">
        <button
          className={c.muted ? 'btn lg off' : 'btn lg'}
          type="button"
          aria-pressed={c.muted}
          aria-label={c.muted ? m.voice_unmute() : m.voice_mute()}
          title={c.muted ? m.voice_unmute() : m.voice_mute()}
          disabled={c.state === 'opening'}
          onClick={() => talk.mute(!c.muted)}
        >
          <Icon name={c.muted ? 'i-micoff' : 'i-mic'} />
        </button>
        <EyesButton className="btn lg" />
        <button
          className="btn lg"
          type="button"
          aria-label={m.call_words()}
          title={m.call_words()}
          onClick={onWords}
        >
          <Icon name="i-pen" />
        </button>
        <button className="btn lg hang" type="button" onClick={talk.hangUp}>
          <Icon name="i-call" />
          {m.voice_end()}
        </button>
      </div>
    </div>
  );
}

/** After the call: what was done, each with its way back. */
export function CallEnd() {
  const talk = useTalk();
  const { viewer, space } = useConsole();
  const recap = talk.recap!;
  const minutes = Math.floor(recap.seconds / 60);
  return (
    <div className="callv ended">
      <div className="callv-top">
        <Mascot kind={viewer.mascot} mood="joy" />
        <div className="callv-say">
          <p className="trame">{recap.done.length ? m.call_done() : m.call_done_none()}</p>
          <small>
            {minutes ? m.call_lasted({ minutes }) : m.call_lasted_short()} ·{' '}
            {minutesText(talk.calls)}
          </small>
        </div>
      </div>
      {talk.error ? (
        <p className="err" role="alert">
          {errorText(talk.error)}
        </p>
      ) : null}
      <div className="callv-did">
        {recap.done.map((s) => (
          <Beside key={`${s.kind}-${s.id}`} shown={s} />
        ))}
      </div>
      <div className="callv-acts">
        <button className="btn lg" type="button" onClick={talk.closeRecap}>
          {m.call_words()}
        </button>
        <Link
          className="btn lg one"
          to="/s/$space/settings"
          params={{ space: space.id }}
          search={{ tab: 'my-ai' }}
          aria-label={m.calls_title()}
          title={m.calls_title()}
          onClick={() => {
            talk.closeRecap();
            talk.setOpen(false);
          }}
        >
          <Icon name="i-gear" />
        </Link>
        <button
          className="btn lg pri"
          type="button"
          onClick={() => {
            talk.closeRecap();
            talk.setOpen(false);
          }}
        >
          {m.call_close()}
        </button>
      </div>
    </div>
  );
}

/** On a phone, the home starts with it: one button, and how much is left (spec 061). */
export function CallCard() {
  const talk = useTalk();
  const { viewer } = useConsole();
  if (!talk.voice) return null;
  const left = secondsLeft(talk.calls);
  return (
    <section className="callcard">
      <Mascot kind={viewer.mascot} mood={left === 0 ? 'rest' : 'listen'} />
      <div>
        <b>{m.call_title()}</b>
        <small>{minutesText(talk.calls)}</small>
      </div>
      <div className="callcard-acts">
        {[false, true].map((video) => (
          <button
            key={String(video)}
            className={video ? 'btn lg' : 'btn pri lg'}
            type="button"
            disabled={left === 0}
            onClick={() => {
              talk.setOpen(true);
              void talk.startCall(video);
            }}
          >
            <Icon name={video ? 'i-video' : 'i-call'} />
            {video ? m.call_video() : m.call_start()}
          </button>
        ))}
      </div>
    </section>
  );
}
