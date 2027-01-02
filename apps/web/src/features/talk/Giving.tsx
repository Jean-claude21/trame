import { useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { Icon } from '@trame/design';
import { errorText } from '@/account/errors.ts';
import type { GivenFile } from '@/shared/data/shapes.ts';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

/** Files dropped anywhere on the conversation, or pasted in its field (spec 055). */
export function useGiving() {
  const talk = useTalk();
  const [over, setOver] = useState(false);
  const has = (e: DragEvent) => e.dataTransfer.types.includes('Files');
  const can = talk.available !== false;
  return {
    over,
    drop: {
      onDragOver: (e: DragEvent) => {
        if (!can || !has(e)) return;
        e.preventDefault();
        setOver(true);
      },
      onDragLeave: (e: DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      },
      onDrop: (e: DragEvent) => {
        if (!can || !has(e)) return;
        e.preventDefault();
        setOver(false);
        talk.give([...e.dataTransfer.files]);
      },
    },
    onPaste: (e: ClipboardEvent) => {
      const files = [...e.clipboardData.files];
      // A copied table comes with its picture: its words are what was meant.
      if (!can || !files.length || e.clipboardData.getData('text/plain').trim()) return;
      e.preventDefault();
      talk.give(files);
    },
  };
}

export function GiveButton({ onGiven }: Readonly<{ onGiven?: () => void }>) {
  const talk = useTalk();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        className="iconbtn give"
        aria-label={m.give_file()}
        title={m.give_file_title()}
        disabled={talk.available === false}
        onClick={() => input.current?.click()}
      >
        <Icon name="i-clip" />
      </button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          talk.give([...(e.target.files ?? [])]);
          if (e.target.files?.length) onGiven?.();
          e.target.value = '';
        }}
      />
    </>
  );
}

/** What waits beside the words: being read, ready, or refused with its reason. */
export function GivingRow() {
  const talk = useTalk();
  if (!talk.giving.length) return null;
  return (
    <ul className="giving" aria-live="polite">
      {talk.giving.map((g) => (
        <li key={g.key} className={g.error ? 'bad' : g.file ? '' : 'reading'}>
          <Face file={g.file} />
          <span>
            <b>{g.name}</b>
            <small>
              {g.error
                ? errorText(g.error)
                : !g.file
                  ? m.give_reading()
                  : g.file.text
                    ? m.give_ready()
                    : m.give_unreadable()}
            </small>
          </span>
          <button
            type="button"
            className="iconbtn"
            aria-label={m.give_remove({ name: g.name })}
            title={m.give_remove({ name: g.name })}
            onClick={() => talk.ungive(g.key)}
          >
            <Icon name="i-x" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Face({ file }: Readonly<{ file: GivenFile | undefined }>) {
  const { preview } = useTalk();
  const seen = file && preview(file.id);
  return seen ? (
    <img src={seen} alt="" />
  ) : (
    <Icon name={file?.mime.startsWith('image/') ? 'i-photo' : 'i-file'} />
  );
}

/** A file in what the person said. */
export function Gave({ file }: Readonly<{ file: GivenFile }>) {
  return (
    <span className="gave">
      <Face file={file} />
      {file.name}
    </span>
  );
}
