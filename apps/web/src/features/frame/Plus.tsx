import { useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { ApiError, dropFile } from '@/shared/data/api.ts';
import { canApply, canPropose } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { Drop } from '@/shared/ui/Drop.tsx';
import { quickValues, typeById } from '@/shared/words/format.ts';
import { allHolders, HolderMark } from '@/shared/words/holders.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

/** The phone's « + » (spec 073): a note, an entry, a file or a photo, from any screen. */
export function Plus() {
  const { space, structure, submit, toast } = useConsole();
  const talk = useTalk();
  const navigate = useNavigate();
  const [open, setOpen] = useState<'what' | 'note' | 'entry' | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const capture = typeById(structure, space.captureTypeId);
  const close = () => setOpen(null);

  async function note(text: string) {
    if (!capture || !text.trim()) return;
    setBusy(true);
    const kept = await submit(
      {
        ops: [{ op: 'entry.create', type: capture.id, values: quickValues(capture, text.trim()) }],
      },
      m.toast_note_kept(),
    );
    setBusy(false);
    if (kept) close();
  }
  async function file(given: File) {
    close();
    toast(m.plus_sending({ name: given.name }));
    try {
      const kept = await dropFile(space.id, given);
      if ('duplicate' in kept) toast(m.toast_file_known({ name: kept.name }));
      else
        await submit(
          { ops: [{ op: 'file.add', upload: kept.upload }] },
          m.toast_file_added({ name: kept.name }),
        );
    } catch (error) {
      // No Drive to keep it in: Trame reads it, and keeps what it says.
      if (error instanceof ApiError && error.code === 'drive_not_connected' && talk.available) {
        talk.setOpen(true);
        talk.give([given]);
        talk.write(m.plus_read_it());
        toast(m.plus_no_drive());
      } else toast(failure(error), { refused: true });
    }
  }
  if (!canPropose(space.role)) return <span className="plus" />;
  const holders = allHolders(structure);
  return (
    <>
      <button
        className="plus"
        type="button"
        aria-label={m.plus_add()}
        aria-haspopup="dialog"
        aria-expanded={open !== null}
        onClick={() => setOpen('what')}
      >
        <span>
          <Icon name="i-plus" />
        </span>
      </button>
      <input
        ref={input}
        type="file"
        hidden
        onChange={(e) => {
          const given = e.target.files?.[0];
          e.target.value = '';
          if (given) void file(given);
        }}
      />
      {open === 'what' ? (
        <Drop label={m.plus_add()} onClose={close}>
          {capture ? (
            <button className="opt" type="button" onClick={() => setOpen('note')}>
              <Icon name="i-note" />
              <span>
                <b>{m.plus_note()}</b>
                <small>{m.plus_note_hint({ name: capture.name })}</small>
              </span>
            </button>
          ) : null}
          <button className="opt" type="button" onClick={() => setOpen('entry')}>
            <Icon name="i-pen" />
            <span>
              <b>{m.plus_entry()}</b>
              <small>{m.plus_entry_hint()}</small>
            </span>
          </button>
          {canApply(space.role) ? (
            <button className="opt" type="button" onClick={() => input.current?.click()}>
              <Icon name="i-photo" />
              <span>
                <b>{m.plus_file()}</b>
                <small>{m.plus_file_hint()}</small>
              </span>
            </button>
          ) : null}
        </Drop>
      ) : null}
      {open === 'note' ? (
        <Drop key="note" label={m.plus_note()} onClose={close}>
          <form
            className="drop-note"
            onSubmit={(e) => {
              e.preventDefault();
              void note(String(new FormData(e.currentTarget).get('text') ?? ''));
            }}
          >
            <textarea
              className="finp"
              name="text"
              rows={4}
              maxLength={5000}
              required
              aria-label={m.plus_note()}
              placeholder={m.plus_note_write()}
            />
            <div className="acts">
              <button className="btn pri" type="submit" disabled={busy}>
                {m.save()}
              </button>
              <button className="btn ghost" type="button" onClick={close}>
                {m.cancel()}
              </button>
            </div>
          </form>
        </Drop>
      ) : null}
      {open === 'entry' ? (
        <Drop key="entry" label={m.plus_entry()} onClose={close}>
          <p className="drop-t">{m.plus_where()}</p>
          <div className="drop-l">
            {holders.map((holder) =>
              structure.types
                .filter((t) => (holder.app ? t.appId === holder.id : t.id === holder.id))
                .map((type) => (
                  <button
                    key={type.id}
                    className="opt"
                    type="button"
                    onClick={() => {
                      close();
                      void navigate({
                        to: holder.app ? '/s/$space/app/$app' : '/s/$space/c/$type',
                        params: { space: space.id, app: holder.id, type: holder.id },
                        search: { add: type.id },
                      } as never);
                    }}
                  >
                    <HolderMark holder={holder} />
                    <span>
                      <b>{type.name}</b>
                      {holder.app ? <small>{holder.name}</small> : null}
                    </span>
                  </button>
                )),
            )}
          </div>
        </Drop>
      ) : null}
    </>
  );
}

/** Calls Trame from any screen; while the line is open, it leads back to it (spec 073). */
export function CallButton({ video = false }: Readonly<{ video?: boolean }>) {
  const talk = useTalk();
  if (!talk.voice) return null;
  const on = talk.call !== null;
  // One way back is enough.
  if (on && video) return null;
  const label = on ? m.call_return() : video ? m.call_video_long() : m.call_start_long();
  return (
    <button
      className={`callb${on ? ' on' : ''}`}
      type="button"
      aria-label={label}
      title={label}
      onClick={() => {
        talk.setOpen(true);
        if (!on) void talk.startCall(video);
      }}
    >
      <Icon name={video ? 'i-video' : 'i-call'} />
    </button>
  );
}
