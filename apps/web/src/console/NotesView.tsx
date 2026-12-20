import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { canPropose, type Entry } from './api.ts';
import { useConsole } from './context.tsx';
import { formatDay, titleOf } from './format.ts';
import { PageHead } from './Shell.tsx';
import * as m from '@/paraglide/messages.js';

/** Notes: what was kept without a type, waiting to be filed. */
export function NotesView({ notes }: Readonly<{ notes: Entry[] }>) {
  const { space } = useConsole();
  return (
    <>
      <PageHead title={m.nav_notes()} sub={m.notes_sub()}>
        {canPropose(space.role) ? (
          <Link className="btn sm pri" to="." search={{ add: 'note' }}>
            <Icon name="i-plus" />
            {m.note_new()}
          </Link>
        ) : null}
      </PageHead>
      <div className="pb">
        {notes.length ? (
          <section className="blk" style={{ maxWidth: 640 }}>
            {notes.map((note) => (
              <Link key={note.id} className="it click" to="." search={{ e: note.id }}>
                <span className="lead-ic">
                  <Icon name="i-note" />
                </span>
                <span className="body">
                  <b>{titleOf(note)}</b>
                  <small>{formatDay(note.createdAt)}</small>
                </span>
                <span className="end">
                  <Icon name="i-chev" />
                </span>
              </Link>
            ))}
          </section>
        ) : (
          <div className="empty">{m.notes_empty()}</div>
        )}
      </div>
    </>
  );
}
