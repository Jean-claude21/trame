import { useRef, useEffect, useState, useCallback, useLayoutEffect, type FormEvent } from 'react';
import { Icon } from '@trame/design';
import { useConsole } from '@/shared/data/context.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import { NoteBar, NoteButton } from './VoiceNote.tsx';
import { useSheet, ServicesList } from '@/features/connections/index.ts';
import { useGiving, GivingRow, GiveButton } from './Giving.tsx';
import * as m from '@/paraglide/messages.js';
import { Bird } from './Turn.tsx';

/** The services, from the conversation: the list of the settings, one click from the field (spec 082). */
function ServicesPanel({ onClose }: Readonly<{ onClose: () => void }>) {
  const talk = useTalk();
  const { space } = useConsole();
  const sheet = useSheet();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
    const close = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);
  return (
    <>
      <div className="menu-catch" onClick={onClose} />
      <div
        className="talk-srv"
        role="dialog"
        aria-label={m.talk_services()}
        tabIndex={-1}
        ref={box}
      >
        <ServicesList
          // Back from a sign-in elsewhere, this very conversation is open again.
          back={() => `/s/${space.id}/talk${talk.id ? `?t=${talk.id}` : ''}`}
          onAdd={() => {
            onClose();
            sheet('tool');
          }}
        />
      </div>
    </>
  );
}

export function Field() {
  const talk = useTalk();
  const [text, setText] = useState('');
  const [services, setServices] = useState(false);
  const closeServices = useCallback(() => setServices(false), []);
  const field = useRef<HTMLTextAreaElement>(null);
  const busy = talk.work !== null && !talk.call;
  const { onPaste } = useGiving();
  // A file still being read holds the message back; one that failed does not go.
  const reading = talk.giving.some((g) => !g.file && !g.error);
  const full = Boolean(text.trim()) || talk.giving.some((g) => g.file);
  useEffect(() => {
    // On a phone the keyboard would hide what is shown.
    if (matchMedia('(pointer:fine)').matches) field.current?.focus();
  }, []);
  useEffect(() => {
    if (!talk.draft) return;
    setText(talk.draft.text);
    field.current?.focus();
  }, [talk.draft]);
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);
  async function send(e?: FormEvent) {
    e?.preventDefault();
    const words = text.trim();
    if (!full || reading || busy) return;
    setText('');
    // Refused before an answer: the words come back in the field.
    if (!(await talk.send(words))) setText((now) => now || words);
  }
  if (talk.note)
    return (
      <div className="tfield">
        <GivingRow />
        <NoteBar />
      </div>
    );
  return (
    <>
      {services ? <ServicesPanel onClose={closeServices} /> : null}
      <form className="tfield" onSubmit={(e) => void send(e)}>
        <GivingRow />
        <Bird mood="rest" />
        <GiveButton />
        <button
          type="button"
          className="iconbtn give"
          aria-label={m.talk_services_title()}
          title={m.talk_services_title()}
          aria-expanded={services}
          onClick={() => setServices(!services)}
        >
          <Icon name="i-plug" />
        </button>
        <textarea
          onPaste={onPaste}
          ref={field}
          rows={1}
          maxLength={8000}
          value={text}
          disabled={talk.available === false}
          aria-label={m.talk_title()}
          placeholder={talk.call ? m.voice_field() : m.talk_field()}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) void send(e);
          }}
        />
        {busy || text.trim() || reading ? null : <NoteButton />}
        {busy ? (
          <button className="btn" type="button" onClick={talk.stop}>
            {m.talk_stop()}
          </button>
        ) : (
          <>
            {talk.voice && !talk.call && !text.trim() && !talk.giving.length ? (
              <>
                <button
                  className="iconbtn speak"
                  type="button"
                  aria-label={m.voice_start_title()}
                  title={m.voice_start_title()}
                  onClick={() => void talk.startCall()}
                >
                  <Icon name="i-call" />
                </button>
                <button
                  className="iconbtn speak"
                  type="button"
                  aria-label={m.call_video_long()}
                  title={m.call_video_long()}
                  onClick={() => void talk.startCall(true)}
                >
                  <Icon name="i-video" />
                </button>
              </>
            ) : null}
            <button
              className="iconbtn"
              type="submit"
              aria-label={m.talk_send()}
              title={m.talk_send()}
              disabled={!full || reading}
            >
              <Icon name="i-back" />
            </button>
          </>
        )}
      </form>
    </>
  );
}
