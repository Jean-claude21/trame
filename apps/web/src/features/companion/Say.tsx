import { useState, useEffect, useRef, useLayoutEffect, type FormEvent } from 'react';
import { Icon } from '@trame/design';
import {
  toTheEnd,
  Gave,
  Beside,
  Used,
  Working,
  useGiving,
  GivingRow,
  NoteBar,
  GiveButton,
  NoteButton,
} from '@/features/talk/index.ts';
import { errorText } from '@/account/errors.ts';
import { Placing } from '@/render/fences.tsx';
import { Markdown } from '@/render/Markdown.tsx';
import { useOpenEntry } from '@/shared/data/open.ts';
import { Strand } from '@/shared/ui/Strand.tsx';
import { useTalk, paperOf, wordsOf } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

export function InCall() {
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
export function Say({ recap }: Readonly<{ recap: boolean }>) {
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

export function Type({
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
