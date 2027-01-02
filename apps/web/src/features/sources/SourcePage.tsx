import { useCallback, useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { errorText } from '@/account/errors.ts';
import { call } from '@/shared/data/api.ts';
import { canApply } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { sourceName, type Source } from '@/shared/data/sources.ts';
import { Pin } from '@/shared/ui/Pin.tsx';
import { sourcePin, useToolPins } from '@/shared/ui/pins.ts';
import { forgetPlaces } from './TopicPlaces.tsx';
import { formatDate, formatMoney } from '@/shared/words/format.ts';
import { PageHead } from '@/shared/ui/PageHead.tsx';
import * as m from '@/paraglide/messages.js';
import { Enter } from './Enter.tsx';
import { Moves } from './Moves.tsx';
import { Opening } from './Opening.tsx';
import type { Place } from './places.ts';

/** What a tool opened on its own page holds: its places, the latest in each, and the way in (spec 130). */
export function SourcePage({
  tool,
  problem,
}: Readonly<{ tool: string; opened?: number; problem?: string }>) {
  const { space, toast } = useConsole();
  const [source, setSource] = useState<Source | null>(null);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [wrong, setWrong] = useState<string | null>(problem ? errorText(problem) : null);
  const [chosen, setChosen] = useState('');
  const [adding, setAdding] = useState(false);
  const [entering, setEntering] = useState(false);
  const [closing, setClosing] = useState('');
  const [version, setVersion] = useState(0);
  const pins = useToolPins();
  const key = sourcePin(tool);
  const again = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let here = true;
    forgetPlaces(tool);
    void (async () => {
      const { sources } = await call<{ sources: Source[] }>('GET', '/v1/me/sources');
      const mine = sources.find((s) => s.id === tool && s.signsIn) ?? null;
      if (!here) return;
      setSource(mine);
      if (!mine) return setWrong(errorText('follow_tool_unknown'));
      if (!mine.opened.length) return setPlaces([]);
      const r = await call<{ places: Place[] }>('GET', `/v1/me/sources/${tool}/places`);
      if (!here) return;
      setPlaces(r.places);
      setChosen((c) => (r.places.some((p) => p.id === c) ? c : (r.places[0]?.id ?? '')));
    })().catch((error: unknown) => {
      if (!here) return;
      setPlaces([]);
      setWrong(failure(error));
    });
    return () => {
      here = false;
    };
  }, [tool, version]);

  async function close(id: string) {
    try {
      await call('DELETE', `/v1/me/sources/${tool}/opened/${id}`);
      toast(m.source_closed());
      setClosing('');
      setPlaces(null);
      again();
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  const place = places?.find((p) => p.id === chosen);
  const first = source && !source.opened.length;
  return (
    <>
      <PageHead title={sourceName(tool)}>
        {source?.opened.length ? (
          <Pin on={pins.on(key)} name={source.name} onPin={() => pins.toggle(key)} />
        ) : null}
      </PageHead>
      <div className="pb source">
        <Link
          className="btn sm source-back"
          to="/s/$space/settings"
          params={{ space: space.id }}
          search={{ tab: 'services' }}
        >
          <Icon name="i-back" />
          {m.source_back()}
        </Link>
        {wrong ? (
          <p className="err" role="alert">
            {wrong}
          </p>
        ) : null}
        {!source && !wrong ? (
          <p className="muted" role="status">
            {m.source_reading()}
          </p>
        ) : null}
        {first ? (
          <>
            <p className="source-lead">{m.source_lead()}</p>
            <Opening tool={tool} />
          </>
        ) : null}
        {source?.opened.length ? (
          <>
            {!places ? (
              <p className="muted" role="status">
                {m.source_reading()}
              </p>
            ) : null}
            <div className="source-places" role="group" aria-label={m.source_places()}>
              {places?.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={p.id === chosen}
                  onClick={() => {
                    setChosen(p.id);
                    setEntering(false);
                  }}
                >
                  <span>{p.name}</span>
                  <b>
                    {p.figure
                      ? formatMoney({ amount: String(p.figure.value), currency: p.figure.unit })
                      : m.source_no_figure()}
                  </b>
                </button>
              ))}
            </div>
            {place && entering ? (
              <Enter source={source} place={place} onDone={() => setEntering(false)} />
            ) : place ? (
              <>
                <div className="sec-h">
                  <h3>{m.source_latest()}</h3>
                  <div className="sp" />
                  {canApply(space.role) ? (
                    <button className="btn pri" type="button" onClick={() => setEntering(true)}>
                      {m.source_enter()}
                    </button>
                  ) : null}
                </div>
                <Moves key={place.id} tool={tool} place={place} />
              </>
            ) : null}
            <div className="sec-h">
              <h3>{m.source_agreements()}</h3>
              <div className="sp" />
              {adding ? null : (
                <button className="btn sm" type="button" onClick={() => setAdding(true)}>
                  <Icon name="i-plus" />
                  {m.source_add()}
                </button>
              )}
            </div>
            <p className="muted source-note">{m.source_agreements_lead()}</p>
            <div className="srows">
              {source.opened.map((o) => (
                <div key={o.id} className="srow">
                  <div className="body">
                    <b>{o.name}</b>
                    <small>
                      {closing === o.id
                        ? m.source_close_sure({ name: o.name })
                        : o.until > new Date().toISOString().slice(0, 10)
                          ? m.source_until({ date: formatDate(o.until) })
                          : m.source_over()}
                    </small>
                  </div>
                  {closing === o.id ? (
                    <>
                      <button className="btn sm pri" type="button" onClick={() => void close(o.id)}>
                        {m.source_close()}
                      </button>
                      <button className="btn sm ghost" type="button" onClick={() => setClosing('')}>
                        {m.cancel()}
                      </button>
                    </>
                  ) : (
                    <>
                      <button className="btn sm" type="button" onClick={() => setAdding(true)}>
                        {m.source_renew()}
                      </button>
                      <button
                        className="btn sm ghost"
                        type="button"
                        onClick={() => setClosing(o.id)}
                      >
                        {m.source_close()}
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
            {adding ? <Opening tool={tool} onCancel={() => setAdding(false)} /> : null}
          </>
        ) : null}
      </div>
    </>
  );
}
