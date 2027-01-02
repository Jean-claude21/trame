import { useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { canApply, canPropose, type App, type Type } from '@/shared/data/shapes.ts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { ModelDrawing, type ModelShown } from './ModelDrawing.tsx';
import { formatDay } from '@/shared/words/format.ts';
import * as m from '@/paraglide/messages.js';

type Preview = ModelShown & { left: { kind: 'field' | 'view' | 'routine'; name: string }[] };
interface Given {
  id: string;
  appId: string;
  link: string;
  createdAt: string;
  taken: number;
}

/** What is done with a whole topic (spec 111): its buttons, giving it as a model, removing it. */
export function TopicCare({ app, types }: Readonly<{ app: App; types: Type[] }>) {
  const { space } = useConsole();
  return (
    <div className="topic">
      <TopicButtons types={types} />
      {space.role === 'owner' ? <TopicModel app={app} /> : null}
      {canPropose(space.role) ? <TopicRemove app={app} types={types} /> : null}
    </div>
  );
}

function TopicButtons({ types }: Readonly<{ types: Type[] }>) {
  const { space, revision } = useConsole();
  const [routines, setRoutines] = useState<Routine[]>([]);
  useEffect(() => {
    let here = true;
    void call<{ routines: Routine[] }>('GET', `/v1/spaces/${space.id}/routines`)
      .then((r) => here && setRoutines(r.routines))
      .catch(() => null);
    return () => {
      here = false;
    };
  }, [space.id, revision]);
  const mine = routines.flatMap((r) => {
    if (r.when.kind !== 'event' || r.when.on !== 'press' || r.what.kind !== 'rule') return [];
    const { type: id } = r.when;
    const type = types.find((t) => t.id === id);
    return type ? [{ id: r.id, name: r.what.name, type: type.name, paused: r.paused }] : [];
  });
  return (
    <section>
      <h2>{m.buttons_title()}</h2>
      {mine.length ? (
        <>
          <ul className="topic-l">
            {mine.map((b) => (
              <li key={b.id}>
                <b>{b.name}</b>
                <span className="muted">
                  {b.paused ? m.button_off_on({ type: b.type }) : m.button_on({ type: b.type })}
                </span>
              </li>
            ))}
          </ul>
          <Link
            className="lk"
            to="/s/$space/settings"
            params={{ space: space.id }}
            search={{ tab: 'routines' }}
          >
            {m.buttons_set()}
          </Link>{' '}
          {/* prettier-ignore */}
        </>
      ) : (
        <p>{m.buttons_none()}</p>
      )}
    </section>
  );
}

function TopicModel({ app }: Readonly<{ app: App }>) {
  const { space, toast } = useConsole();
  const [seen, setSeen] = useState<Preview | null>(null);
  const [given, setGiven] = useState<Given[]>([]);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let here = true;
    void call<{ models: Given[] }>('GET', `/v1/spaces/${space.id}/models`)
      .then((r) => here && setGiven(r.models.filter((x) => x.appId === app.id)))
      .catch(() => null);
    return () => {
      here = false;
    };
  }, [space.id, app.id, version]);
  const during = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toast(failure(error), { refused: true });
    } finally {
      setBusy(false);
    }
  };
  const copy = async (link: string) => {
    const done = await navigator.clipboard.writeText(link).then(
      () => true,
      () => false,
    );
    if (done) toast(m.model_copied());
  };
  const path = `/v1/spaces/${space.id}/apps/${app.id}/model`;
  return (
    <section>
      <h2>{m.model_title()}</h2>
      <p>{m.model_says()}</p>
      {given.length ? (
        <ul className="topic-l">
          {given.map((g) => (
            <li key={g.id}>
              <a className="lk" href={g.link} target="_blank" rel="noreferrer">
                {m.model_link_of({ day: formatDay(g.createdAt.slice(0, 10)) })}
              </a>
              {g.taken ? <span className="muted">{m.model_taken({ count: g.taken })}</span> : null}
              <button className="btn sm" type="button" onClick={() => void copy(g.link)}>
                <Icon name="i-copy" />
                {m.model_copy()}
              </button>
              <button
                className="btn sm ghost"
                type="button"
                disabled={busy}
                onClick={() =>
                  void during(async () => {
                    await call('DELETE', `/v1/models/${g.id}`);
                    setVersion((v) => v + 1);
                    toast(m.model_stopped());
                  })
                }
              >
                {m.model_stop()}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {seen ? (
        <>
          <ModelDrawing model={seen} />
          <p>{m.model_never()}</p>
          {seen.left.length ? (
            <p>{m.model_left({ names: seen.left.map((l) => l.name).join(', ') })}</p>
          ) : null}
          <div className="acts">
            <button
              className="btn sm pri"
              type="button"
              disabled={busy}
              onClick={() =>
                void during(async () => {
                  const made = await call<Given>('POST', path);
                  setSeen(null);
                  setVersion((v) => v + 1);
                  await copy(made.link);
                })
              }
            >
              {m.model_make()}
            </button>
            <button className="btn sm ghost" type="button" onClick={() => setSeen(null)}>
              {m.cancel()}
            </button>
          </div>
        </>
      ) : (
        <button
          className="btn sm"
          type="button"
          disabled={busy}
          onClick={() => void during(async () => setSeen(await call<Preview>('GET', path)))}
        >
          {m.model_see()}
        </button>
      )}
    </section>
  );
}

function TopicRemove({ app, types }: Readonly<{ app: App; types: Type[] }>) {
  const { space, structure, submit } = useConsole();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const own = types.filter((t) => t.appId === app.id);
  const views = structure.views.filter((v) => v.appId === app.id).length;
  async function remove() {
    const change = await submit(
      { ops: [{ op: 'app.delete', app: app.id }] },
      m.toast_app_removed({ name: app.name }),
    );
    setAsking(false);
    if (change?.state === 'applied')
      await navigate({ to: '/s/$space/apps', params: { space: space.id } });
  }
  return (
    <section>
      <h2>{m.app_remove()}</h2>
      {asking ? (
        <div role="status">
          <p>{m.app_remove_goes({ name: app.name, count: views })}</p>
          <p>
            {own.length
              ? m.app_remove_stays({ names: own.map((t) => t.name).join(', ') })
              : m.app_remove_empty()}
          </p>
          <div className="acts">
            <button className="btn sm danger" type="button" onClick={() => void remove()}>
              {canApply(space.role) ? m.app_remove() : m.propose_submit()}
            </button>
            <button className="btn sm ghost" type="button" onClick={() => setAsking(false)}>
              {m.cancel()}
            </button>
          </div>
        </div>
      ) : (
        <>
          <p>{m.app_remove_says()}</p>
          <button className="btn sm ghost danger" type="button" onClick={() => setAsking(true)}>
            {m.app_remove()}
          </button>
        </>
      )}
    </section>
  );
}
