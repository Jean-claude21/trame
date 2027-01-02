import { useEffect, useState, type FormEvent } from 'react';
import { BRANDS, Icon } from '@trame/design';
import * as m from '@/paraglide/messages.js';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import type { Follow, FollowWay } from './follows.ts';
import type { Source } from '@/shared/data/sources.ts';

interface Look {
  items: { id: string; values: Record<string, unknown> }[];
}
const WAYS: [FollowWay, () => string, () => string][] = [
  ['follow', m.follows_way_follow, m.follows_way_follow_hint],
  ['reference', m.follows_way_reference, m.follows_way_reference_hint],
  ['copy', m.follows_way_copy, m.follows_way_copy_hint],
];

/** Links a place of a tool: which tool, which place, what Trame does with it. */
export function FollowForm({ onDone }: Readonly<{ onDone: (made?: Follow) => Promise<void> }>) {
  const { space, toast } = useConsole();
  const [sources, setSources] = useState<Source[] | null>(null);
  const [tool, setTool] = useState('');
  const [places, setPlaces] = useState<{ id: string; name: string }[] | null>(null);
  const [place, setPlace] = useState('');
  const [look, setLook] = useState<Look | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [way, setWay] = useState<FollowWay>('follow');
  const [sends, setSends] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const source = sources?.find((s) => s.id === tool);

  useEffect(() => {
    call<{ sources: Source[] }>('GET', '/v1/me/sources').then(
      (r) => {
        // Those opened on a page of their own are linked from it.
        const here = r.sources.filter((s) => !s.signsIn);
        setSources(here);
        setTool((t) => t || (here.find((s) => s.open) ?? here[0])?.id || '');
      },
      (e: unknown) => setProblem(failure(e)),
    );
  }, [version]);
  const open = source?.open ?? false;
  useEffect(() => {
    setPlaces(null);
    setPlace('');
    setProblem(null);
    if (!open) return;
    let here = true;
    call<{ places: { id: string; name: string }[] }>('GET', `/v1/me/sources/${tool}/places`).then(
      (r) => {
        if (!here) return;
        setPlaces(r.places);
        setPlace(r.places[0]?.id ?? '');
      },
      (e: unknown) => here && setProblem(failure(e)),
    );
    return () => {
      here = false;
    };
  }, [tool, open]);
  useEffect(() => {
    setLook(null);
    if (!place) return;
    let here = true;
    call<Look>('GET', `/v1/me/sources/${tool}/look?place=${encodeURIComponent(place)}`).then(
      (r) => here && setLook(r),
      (e: unknown) => here && setProblem(failure(e)),
    );
    return () => {
      here = false;
    };
  }, [tool, place]);

  async function forget(id: string) {
    try {
      await call('DELETE', `/v1/me/sources/${id}/key`);
      setVersion((v) => v + 1);
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  async function start(event: FormEvent) {
    event.preventDefault();
    if (!source || !place) return;
    setBusy(true);
    try {
      const made = await call<Follow>('POST', '/v1/me/follows', {
        space: space.id,
        tool,
        place,
        way,
        sends: way === 'follow' && source.receives && sends,
        ...(name.trim() ? { name: name.trim() } : {}),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      toast(m.follows_started({ name: name.trim() || made.placeName, tool: source.name }));
      await onDone(made);
    } catch (error) {
      toast(failure(error), { refused: true });
      setBusy(false);
    }
  }
  if (!sources)
    return problem ? (
      <p className="err">{problem}</p>
    ) : (
      <p className="muted">{m.calendar_listing()}</p>
    );
  const names = look?.items.slice(0, 3).map((i) => String(i.values.title ?? '')) ?? [];
  return (
    <form className="form linkf follow-new" onSubmit={(e) => void start(e)}>
      <fieldset className="tools">
        <legend>{m.follows_tool()}</legend>
        {sources.map((s) => (
          <label key={s.id}>
            <input
              type="radio"
              name="follow-tool"
              checked={tool === s.id}
              onChange={() => setTool(s.id)}
            />
            <Icon name={BRANDS[s.id]?.icon ?? 'i-plug'} />
            <span>{s.name}</span>
          </label>
        ))}
      </fieldset>
      {!source ? null : !source.open && !source.keyAt ? (
        <p>{m.follows_closed({ tool: source.name })}</p>
      ) : !source.open ? (
        <KeyField source={source} onOpen={() => setVersion((v) => v + 1)} />
      ) : problem ? (
        <p className="err" role="alert">
          {problem}
        </p>
      ) : !places ? (
        <p className="muted" role="status">
          {m.follows_reading({ tool: source.name })}
        </p>
      ) : !places.length ? (
        <p>{m.follows_places_none({ tool: source.name })}</p>
      ) : (
        <>
          <label className="field">
            <span>{m.follows_place()}</span>
            <select className="finp" value={place} onChange={(e) => setPlace(e.target.value)}>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <small role="status">
              {!look
                ? m.follows_reading({ tool: source.name })
                : look.items.length
                  ? m.follows_look({
                      count: look.items.length,
                      names: `${names.join(', ')}${look.items.length > 3 ? '…' : ''}`,
                    })
                  : m.follows_look_none()}
            </small>
          </label>
          <fieldset className="ways">
            <legend>{m.follows_way()}</legend>
            {WAYS.map(([id, label, hint]) => (
              <label key={id}>
                <input
                  type="radio"
                  name="follow-way"
                  checked={way === id}
                  onChange={() => setWay(id)}
                />
                <span>
                  {label()}
                  <small>{hint()}</small>
                </span>
              </label>
            ))}
          </fieldset>
          {way === 'follow' && source.receives ? (
            <label className="check">
              <input type="checkbox" checked={sends} onChange={(e) => setSends(e.target.checked)} />
              <span>
                {m.follows_sends({ tool: source.name })}
                <small>{m.follows_sends_hint()}</small>
              </span>
            </label>
          ) : null}
          <label className="field">
            <span>{m.follows_name()}</span>
            <input
              className="finp"
              value={name}
              maxLength={60}
              placeholder={places.find((p) => p.id === place)?.name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        </>
      )}
      <div className="acts">
        {source?.open && place && !problem ? (
          <button className="btn sm pri" type="submit" disabled={busy || !look}>
            {busy ? m.sync_starting() : m.follows_start()}
          </button>
        ) : null}
        <button className="btn sm ghost" type="button" onClick={() => void onDone()}>
          {m.cancel()}
        </button>
        {source?.open && source.keyAt ? (
          <button className="btn sm ghost" type="button" onClick={() => void forget(source.id)}>
            {m.follows_key_forget()}
          </button>
        ) : null}
      </div>
    </form>
  );
}

/** A key the person makes in the tool: where to make it, and a place to paste it. */
function KeyField({ source, onOpen }: Readonly<{ source: Source; onOpen: () => void }>) {
  const [key, setKey] = useState('');
  const [wrong, setWrong] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    setWrong(null);
    try {
      await call('PUT', `/v1/me/sources/${source.id}/key`, { key });
      onOpen();
    } catch (error) {
      setWrong(failure(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="follow-key">
      <label className="field">
        <span>{m.follows_key({ tool: source.name })}</span>
        <input
          className="finp"
          type="password"
          autoComplete="off"
          value={key}
          aria-invalid={wrong ? true : undefined}
          onChange={(e) => setKey(e.target.value)}
        />
        {wrong ? (
          <small className="err" role="alert">
            {wrong}
          </small>
        ) : (
          <small>{m.follows_key_hint({ tool: source.name })}</small>
        )}
      </label>
      {source.id === 'notion' ? <p>{m.follows_key_notion()}</p> : null}
      <div className="acts">
        <button
          className="btn sm"
          type="button"
          disabled={busy || key.trim().length < 8}
          onClick={() => void save()}
        >
          {m.follows_key_save()}
        </button>
        <a className="btn sm ghost" href={source.keyAt!} target="_blank" rel="noreferrer">
          {m.follows_key_open()}
        </a>
      </div>
    </div>
  );
}
