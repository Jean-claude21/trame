import { useEffect, useState } from 'react';
import { Icon } from '@trame/design';
import { Strand } from '@/shared/ui/Strand.tsx';
import { NOTE_SECONDS, useTalk, wordsAlone } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

/** Starts a recorded message (spec 082): it is sent like a written one. */
export function NoteButton() {
  const talk = useTalk();
  if (!talk.notes || talk.call || talk.note) return null;
  return (
    <button
      type="button"
      className="iconbtn give rec"
      aria-label={m.note_start()}
      title={m.note_start()}
      disabled={talk.available === false}
      onClick={() => void talk.startNote()}
    >
      <Icon name="i-mic" />
    </button>
  );
}

/** The recording, in the place of the field: how long, that it hears, and the two ways out. */
export function NoteBar() {
  const { note, dropNote, sendNote } = useTalk();
  const [seconds, setSeconds] = useState(0);
  const on = note?.state === 'on';
  const since = note?.since ?? 0;
  useEffect(() => {
    setSeconds(0);
    if (!on) return;
    const t = setInterval(() => setSeconds(Math.floor((Date.now() - since) / 1000)), 250);
    return () => clearInterval(t);
  }, [on, since]);
  useEffect(() => {
    if (!note) return;
    const leave = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      dropNote();
    };
    window.addEventListener('keydown', leave, true);
    return () => window.removeEventListener('keydown', leave, true);
  }, [note, dropNote]);
  if (!note) return null;
  const words = {
    opening: m.note_opening,
    on: m.note_on,
    reading: m.note_reading,
    failed: m.note_failed,
  }[note.state]();
  return (
    <div className="notebar">
      <button
        type="button"
        className="iconbtn"
        aria-label={m.note_drop()}
        title={m.note_drop()}
        onClick={dropNote}
      >
        <Icon name="i-x" />
      </button>
      <span className="notebar-in">
        <span role="status">{words}</span>
        {on ? (
          <>
            <Strand who="person" level={note.level} />
            <span className={`num${NOTE_SECONDS - seconds < 30 ? ' near' : ''}`} aria-hidden="true">
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
            </span>
          </>
        ) : null}
      </span>
      {note.state === 'on' || note.state === 'failed' ? (
        <button type="button" className="btn pri" autoFocus onClick={() => void sendNote()}>
          {note.state === 'on' ? m.note_send() : m.note_again()}
        </button>
      ) : null}
    </div>
  );
}

/** An answer said aloud, and stopped. */
export function Listen({ text }: Readonly<{ text: string }>) {
  const { notes, call, saying, sayAloud, hush } = useTalk();
  if (!notes || call) return null;
  const words = wordsAlone(text);
  const mine = saying?.words === words ? saying.state : null;
  return (
    <button
      type="button"
      className="btn sm ghost take-ans"
      aria-pressed={mine !== null}
      onClick={() => (mine ? hush() : sayAloud(words))}
    >
      <Icon name={mine ? 'i-pause' : 'i-sound'} />
      {mine === 'opening' ? m.say_opening() : mine ? m.say_stop() : m.say_listen()}
    </button>
  );
}
