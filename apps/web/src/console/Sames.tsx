import { useEffect, useState } from 'react';
import * as m from '@/paraglide/messages.js';
import { call } from './api.ts';
import { said } from './Clashes.tsx';
import { failure, useConsole } from './context.tsx';
import type { Same } from './follows.ts';

/** « The same one? »: both sides, and one gesture; it is never asked again (spec 130). */
export function Sames({ onSaid }: Readonly<{ onSaid: () => void }>) {
  const { toast, refresh } = useConsole();
  const [sames, setSames] = useState<Same[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    call<{ sames: Same[] }>('GET', '/v1/me/follows/sames').then(
      (r) => setSames(r.sames),
      () => undefined,
    );
  }, []);
  if (!sames.length) return null;
  async function say(s: Same, answer: string) {
    setBusy(true);
    try {
      await call('POST', `/v1/me/follows/${s.follow}/same`, { item: s.item, answer });
      toast(answer === 'new' ? m.same_said_new() : m.same_said());
      await refresh();
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
      onSaid();
    }
  }
  return (
    <section className="clashes sames" aria-label={m.same_title()}>
      <h3>{m.same_title()}</h3>
      <p>{m.same_lead()}</p>
      <ul>
        {sames.map((s) => (
          <li key={`${s.follow} ${s.item}`}>
            <b>{s.there.map((v) => said(v.value)).join(' · ')}</b>
            <div className="clash">
              {s.entries.map((e) => (
                <button key={e.id} type="button" disabled={busy} onClick={() => void say(s, e.id)}>
                  <small>{m.follows_here()}</small>
                  <span>{e.title}</span>
                  <span>
                    {e.values
                      .filter((v) => v.value !== e.title)
                      .map((v) => said(v.value))
                      .join(' · ')}
                  </span>
                  <em>{m.same_yes()}</em>
                </button>
              ))}
              <button type="button" disabled={busy} onClick={() => void say(s, 'new')}>
                <small>{m.same_none()}</small>
                <span>{m.same_none_hint()}</span>
                <em>{m.same_new()}</em>
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
