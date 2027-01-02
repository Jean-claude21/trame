import { useEffect, useState } from 'react';
import { Icon } from '@trame/design';
import { call, read } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import * as m from '@/paraglide/messages.js';

const ROLE = {
  aimed: m.meaning_aimed,
  done: m.meaning_done,
  dated: m.meaning_dated,
  measured: m.meaning_measured,
  kept: m.meaning_kept,
  person: m.meaning_person,
};
type Role = keyof typeof ROLE;
const ROLES = Object.keys(ROLE) as Role[];

interface Meaning {
  typeId: string;
  phrase: string;
  roles: Role[];
  state: 'guessed' | 'confirmed' | 'corrected' | 'private' | 'left_out';
}
/** What waits for their word comes first, what they left out last. */
const ORDER = ['private', 'guessed', 'corrected', 'confirmed', 'left_out'];

/** Settings › My AI: what Trame understood of this space, confirmed or put right (spec 101). */
export function Meanings() {
  const { space, structure, toast } = useConsole();
  const base = `/v1/spaces/${space.id}/meanings`;
  const [alone, setAlone] = useState<boolean | null>(null);
  const [all, setAll] = useState<Meaning[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let gone = false;
    Promise.all([
      read<{ alone: boolean }>('/v1/me/understanding'),
      read<{ meanings: Meaning[] }>(base),
    ])
      .then(([rights, found]) => {
        if (gone) return;
        setAlone(rights.alone);
        setAll(found.meanings);
      })
      .catch((error: unknown) => !gone && toast(failure(error), { refused: true }));
    return () => {
      gone = true;
    };
  }, [base, toast]);

  async function act(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await work();
      setAll((await read<{ meanings: Meaning[] }>(base)).meanings);
      setOpen(null);
      toast(done);
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  }
  const answer = (meaning: Meaning, body: object) =>
    act(() => call('PUT', `${base}/${meaning.typeId}`, body), m.toast_saved());
  const turn = (on: boolean) =>
    act(
      async () => {
        await call('PUT', '/v1/me/understanding', { alone: on });
        setAlone(on);
      },
      on ? m.meanings_on() : m.meanings_off(),
    );

  if (alone === null || !all) return null;
  const rows = all
    .flatMap((meaning) => {
      const name = structure.types.find((t) => t.id === meaning.typeId)?.name;
      return name ? [{ meaning, name }] : [];
    })
    .sort((a, b) => ORDER.indexOf(a.meaning.state) - ORDER.indexOf(b.meaning.state));

  return (
    <section className="blk tidy first meanings">
      <div className="tidy-h">
        <div>
          <b id="meanings">{m.meanings_title()}</b>
          <small>{m.meanings_hint()}</small>
        </div>
        <button
          className={`sw${alone ? '' : ' off'}`}
          type="button"
          role="switch"
          aria-checked={alone}
          aria-labelledby="meanings"
          disabled={busy}
          onClick={() => void turn(!alone)}
        />
      </div>
      {rows.length ? (
        <ul>
          {rows.map(({ meaning, name }) => (
            <li key={meaning.typeId}>
              <div className="mean">
                <b>{name}</b>
                {open === meaning.typeId ? (
                  <form
                    className="habit-edit"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const phrase = String(
                        new FormData(e.currentTarget).get('phrase') ?? '',
                      ).trim();
                      if (phrase && roles.length)
                        void answer(meaning, { answer: 'mine', phrase, roles });
                    }}
                  >
                    <input
                      className="finp"
                      name="phrase"
                      defaultValue={meaning.phrase}
                      maxLength={200}
                      required
                      aria-label={m.meanings_phrase({ name })}
                      placeholder={m.meanings_example()}
                      autoFocus
                      onKeyDown={(e) => e.key === 'Escape' && setOpen(null)}
                    />
                    <div className="mean-roles" role="group" aria-label={m.meanings_roles()}>
                      {ROLES.map((role) => (
                        <button
                          key={role}
                          className={`chip${roles.includes(role) ? ' on' : ''}`}
                          type="button"
                          aria-pressed={roles.includes(role)}
                          onClick={() =>
                            setRoles((now) =>
                              now.includes(role) ? now.filter((r) => r !== role) : [...now, role],
                            )
                          }
                        >
                          {ROLE[role]()}
                        </button>
                      ))}
                    </div>
                    <button
                      className="btn sm pri"
                      type="submit"
                      disabled={busy || roles.length === 0}
                    >
                      {m.save()}
                    </button>
                    <button className="btn sm ghost" type="button" onClick={() => setOpen(null)}>
                      {m.cancel()}
                    </button>
                  </form>
                ) : (
                  <p>
                    {meaning.state === 'private'
                      ? m.meanings_private()
                      : meaning.state === 'left_out'
                        ? m.meanings_left()
                        : meaning.phrase}
                  </p>
                )}
                {open !== meaning.typeId && meaning.phrase ? (
                  <small>{meaning.roles.map((role) => ROLE[role]()).join(' · ')}</small>
                ) : null}
              </div>
              {open === meaning.typeId ? null : (
                <div className="mean-acts">
                  {meaning.state === 'guessed' ? (
                    <button
                      className="btn sm"
                      type="button"
                      disabled={busy}
                      aria-label={m.meanings_right_of({ name })}
                      onClick={() => void answer(meaning, { answer: 'right' })}
                    >
                      {m.meanings_right()}
                    </button>
                  ) : null}
                  {meaning.state === 'private' || meaning.state === 'left_out' ? (
                    <button
                      className="btn sm"
                      type="button"
                      disabled={busy}
                      aria-label={m.meanings_read_of({ name })}
                      onClick={() => void answer(meaning, { answer: 'read' })}
                    >
                      {m.meanings_read()}
                    </button>
                  ) : (
                    <button
                      className="btn sm ghost icon"
                      type="button"
                      title={m.meanings_edit({ name })}
                      aria-label={m.meanings_edit({ name })}
                      onClick={() => {
                        setRoles(meaning.roles);
                        setOpen(meaning.typeId);
                      }}
                    >
                      <Icon name="i-pen" />
                    </button>
                  )}
                  {meaning.state === 'left_out' ? null : (
                    <button
                      className="btn sm ghost"
                      type="button"
                      disabled={busy}
                      aria-label={m.meanings_leave_of({ name })}
                      onClick={() => void answer(meaning, { answer: 'leave' })}
                    >
                      {m.meanings_leave()}
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{alone ? m.meanings_none() : m.meanings_none_off()}</p>
      )}
    </section>
  );
}
