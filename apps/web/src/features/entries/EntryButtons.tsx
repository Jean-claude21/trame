import { useEffect, useState } from 'react';
import { call } from '@/shared/data/api.ts';
import type { Type } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { WorkCard } from '@/features/works/index.ts';
import * as m from '@/paraglide/messages.js';

interface EntryButton {
  id: string;
  name: string;
}

/** What the person does with one press on this entry (spec 111), then the work it began. */
export function EntryButtons({
  id,
  type,
  onDone,
}: Readonly<{ id: string; type: Type | null; onDone: () => void }>) {
  const { space, revision, toast } = useConsole();
  const [buttons, setButtons] = useState<EntryButton[]>([]);
  const [pressing, setPressing] = useState('');
  const [work, setWork] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => setWork(null), [id]);
  useEffect(() => {
    let here = true;
    // Without them, the entry still reads and changes as before.
    void call<{ buttons: EntryButton[] }>('GET', `/v1/spaces/${space.id}/entries/${id}/buttons`)
      .then((r) => here && setButtons(r.buttons))
      .catch(() => here && setButtons([]));
    return () => {
      here = false;
    };
  }, [space.id, id, type?.id, revision, version]);

  async function press(button: EntryButton) {
    setPressing(button.id);
    try {
      const begun = await call<{ work: string }>(
        'POST',
        `/v1/spaces/${space.id}/routines/${button.id}/press`,
        { entry: id },
      );
      setWork(begun.work);
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setPressing('');
      setVersion((v) => v + 1);
    }
  }
  if (!buttons.length && !work) return null;
  return (
    <section className="presses" aria-label={m.buttons_title()}>
      {buttons.length ? (
        <div className="presses-b">
          {buttons.map((b) => (
            <button
              key={b.id}
              type="button"
              className="btn sm"
              disabled={Boolean(pressing)}
              aria-busy={pressing === b.id}
              onClick={() => void press(b)}
            >
              {b.name}
            </button>
          ))}
        </div>
      ) : null}
      {work ? (
        <WorkCard
          key={work}
          id={work}
          onOver={() => {
            setVersion((v) => v + 1);
            onDone();
          }}
        />
      ) : null}
    </section>
  );
}
