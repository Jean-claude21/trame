import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { canPropose, type Entry } from './api.ts';
import { useConsole } from './context.tsx';
import { formatDay, formatTime } from './format.ts';
import { NoteFiling } from './NoteFiling.tsx';
import { PageHead } from './Shell.tsx';
import * as m from '@/paraglide/messages.js';

/** Notes (mockup sheet `notes`): kept as said, waiting to be filed or discarded. */
export function NotesView({ notes }: Readonly<{ notes: Entry[] }>) {
  const { space, submit } = useConsole();
  const [filing, setFiling] = useState<string | null>(null);
  const writes = canPropose(space.role);
  const discard = (note: Entry) =>
    void submit({ ops: [{ op: 'entry.delete', entry: note.id }] }, m.toast_note_discarded());
  return (
    <>
      <PageHead title={m.nav_notes()} sub={m.notes_sub()}>
        {writes ? (
          <Link className="btn sm pri" to="." search={{ add: 'note' }}>
            <Icon name="i-plus" />
            {m.note_new()}
          </Link>
        ) : null}
      </PageHead>
      <div className="pb">
        {notes.length ? (
          <div style={{ maxWidth: 640 }}>
            <p className="dim" style={{ margin: '0 0 14px' }}>
              {m.notes_waiting({ count: notes.length })}
            </p>
            {notes.map((note) => (
              <article className="nt" key={note.id} aria-label={m.note_label()}>
                <div className="nt-h">
                  <Icon name="i-note" />
                  <Link to="." search={{ e: note.id }}>
                    <b>
                      {formatDay(note.createdAt)} · {formatTime(note.createdAt)}
                    </b>
                  </Link>
                </div>
                <div className="quote">
                  {typeof note.values.text === 'string' ? note.values.text : ''}
                </div>
                {writes ? (
                  filing === note.id ? (
                    <NoteFiling note={note} onCancel={() => setFiling(null)} />
                  ) : (
                    <div className="acts">
                      <button className="btn sm" type="button" onClick={() => setFiling(note.id)}>
                        <Icon name="i-pen" />
                        {m.note_file_myself()}
                      </button>
                      <button className="btn sm ghost" type="button" onClick={() => discard(note)}>
                        {m.note_discard()}
                      </button>
                    </div>
                  )
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <div className="empty">{m.notes_empty()}</div>
        )}
      </div>
    </>
  );
}
