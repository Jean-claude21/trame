import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import type { Follow } from '@/features/follows/index.ts';
import type { Source } from '@/shared/data/sources.ts';
import * as m from '@/paraglide/messages.js';
import type { Place } from './places.ts';

interface Fit {
  details: { key: string; label: string; could: string[]; guessed: boolean }[];
  fields: Record<string, string>;
  missing: string[];
}
const monthStart = () => `${new Date().toLocaleDateString('sv-SE').slice(0, 7)}-01`;

/** What enters, since when, in which list, and which field takes what: proposed, then confirmed. */
export function Enter({
  source,
  place,
  onDone,
}: Readonly<{ source: Source; place: Place; onDone: () => void }>) {
  const { space, structure, toast, refresh } = useConsole();
  const navigate = useNavigate();
  const ways = [...(place.parts ?? []), { id: place.id, name: m.source_part_all() }];
  const [part, setPart] = useState(ways[0]!.id);
  const [since, setSince] = useState(monthStart);
  const [list, setList] = useState('');
  const [name, setName] = useState('');
  const [fit, setFit] = useState<Fit | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [wrong, setWrong] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const type = structure.types.find((t) => t.id === list);

  useEffect(() => {
    setFit(null);
    setWrong(null);
    if (!list) return;
    let here = true;
    call<Fit>('POST', `/v1/me/sources/${source.id}/fit`, {
      space: space.id,
      place: part,
      type: list,
    }).then(
      (r) => {
        if (!here) return;
        setFit(r);
        setFields(r.fields);
      },
      (error: unknown) => here && setWrong(failure(error)),
    );
    return () => {
      here = false;
    };
  }, [list, part, source.id, space.id]);

  const nameOf = (key: string) => type?.fields.find((f) => f.key === key)?.label ?? key;
  // Said missing by the server, unless the person has just filled it.
  const taken = Object.values(fields).map(nameOf);
  const places = fit?.details.filter((d) => d.could.length) ?? [];
  const without = fit?.details.filter((d) => !d.could.length).map((d) => d.label) ?? [];
  const guessed = fit?.details.find((d) => d.guessed && fields[d.key]);
  const missing = fit?.missing.filter((label) => !taken.includes(label)) ?? [];
  async function start(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setWrong(null);
    try {
      const made = await call<Follow>('POST', '/v1/me/follows', {
        space: space.id,
        tool: source.id,
        place: part,
        way: 'follow',
        sends: false,
        ...(source.dated ? { since } : {}),
        ...(list ? { type: list, fields } : name.trim() ? { name: name.trim() } : {}),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      toast(m.source_entered());
      await refresh();
      void navigate({
        to: '/s/$space/c/$type',
        params: { space: space.id, type: made.typeId },
      });
    } catch (error) {
      setWrong(failure(error));
      setBusy(false);
    }
  }
  return (
    <form className="form source-enter" onSubmit={(e) => void start(e)}>
      <h3>{m.source_enter()}</h3>
      {ways.length > 1 ? (
        <fieldset className="ways">
          <legend>{m.source_what()}</legend>
          {ways.map((w) => (
            <label key={w.id}>
              <input
                type="radio"
                name="source-part"
                checked={part === w.id}
                onChange={() => setPart(w.id)}
              />
              <span>{w.name.replace(`${place.name}, `, '')}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      <div className="source-two">
        {source.dated ? (
          <label className="field">
            <span>{m.source_since()}</span>
            <input
              className="finp"
              type="date"
              required
              value={since}
              max={new Date().toLocaleDateString('sv-SE')}
              onChange={(e) => setSince(e.target.value)}
            />
          </label>
        ) : null}
        <label className="field">
          <span>{m.source_list()}</span>
          <select className="finp" value={list} onChange={(e) => setList(e.target.value)}>
            <option value="">{m.source_list_new()}</option>
            {structure.types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!list ? (
        <label className="field">
          <span>{m.follows_name()}</span>
          <input
            className="finp"
            value={name}
            maxLength={60}
            placeholder={place.name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      ) : !fit && !wrong ? (
        <p className="muted" role="status">
          {m.source_fitting()}
        </p>
      ) : fit ? (
        <fieldset className="source-fit">
          <legend>{m.source_fit({ name: type?.name ?? '' })}</legend>
          <p className="muted">{m.source_fit_lead()}</p>
          {places.map((d) => (
            <label key={d.key}>
              <span>{d.label}</span>
              <select
                className="finp"
                value={fields[d.key] ?? ''}
                disabled={d.key === 'title'}
                onChange={(e) =>
                  setFields((was) => {
                    const next = Object.fromEntries(
                      // A field takes one detail: the last choice wins.
                      Object.entries(was).filter(([k, v]) => k !== d.key && v !== e.target.value),
                    );
                    return e.target.value ? { ...next, [d.key]: e.target.value } : next;
                  })
                }
              >
                <option value="">{m.source_fit_none()}</option>
                {d.could.map((k) => (
                  <option key={k} value={k}>
                    {nameOf(k)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {guessed ? (
            <p className="muted">{m.source_guess_hint({ field: nameOf(fields[guessed.key]!) })}</p>
          ) : null}
          {without.length ? (
            <p className="muted">{m.source_without({ details: without.join(', ') })}</p>
          ) : null}
          {missing.length ? (
            <p className="err" role="alert">
              {m.source_missing({ fields: missing.join(', ') })}
            </p>
          ) : null}
          <p className="muted">{m.source_same_hint()}</p>
        </fieldset>
      ) : null}
      {wrong ? (
        <p className="err" role="alert">
          {wrong}
        </p>
      ) : null}
      <div className="acts">
        <button
          className="btn pri"
          type="submit"
          disabled={busy || (list !== '' && (!fit || missing.length > 0))}
        >
          {busy ? m.source_entering() : m.source_start()}
        </button>
        <button className="btn ghost" type="button" onClick={onDone}>
          {m.cancel()}
        </button>
      </div>
    </form>
  );
}
