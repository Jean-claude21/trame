import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { readModelLink } from '@/account/invitation.ts';
import { canPropose, type Change, type Space } from '@/shared/data/shapes.ts';
import { call, read } from '@/shared/data/api.ts';
import { failure } from '@/shared/data/context.tsx';
import { ModelDrawing } from '@/features/topics/index.ts';
import { Entry, ErrorLine } from '@/account/Entry.tsx';
import * as m from '@/paraglide/messages.js';

/** What the link of a model opens (spec 111): what it makes, for anyone, then the way to add it. */
export const Route = createFileRoute('/model/$model')({
  loader: async ({ params, context }) => ({
    model: await readModelLink({ data: params.model }),
    spaces: context.viewer?.termsAccepted
      ? (await read<{ spaces: Space[] }>('/v1/spaces')).spaces.filter((s) => canPropose(s.role))
      : [],
  }),
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.model?.name ?? m.model_page()} · ${m.meta_title()}` },
      // Given to those who have the link, not to the whole web.
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: ModelPage,
});

function ModelPage() {
  const { model: id } = Route.useParams();
  const { model, spaces } = Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  const [space, setSpace] = useState(spaces[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [waits, setWaits] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!model)
    return (
      <Entry signedIn={Boolean(viewer)}>
        <h1>{m.model_page()}</h1>
        <p className="lead">{m.model_gone()}</p>
        <a className="btn lg full" href="/">
          {m.invite_home()}
        </a>
      </Entry>
    );
  async function add() {
    setBusy(true);
    setError(null);
    try {
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      const change = await call<Change>('POST', `/v1/spaces/${space}/models/${id}`, { timeZone });
      const app = change.effects.find((e) => e.kind === 'app.created')?.id;
      if (change.state === 'applied' && app) window.location.href = `/s/${space}/app/${app}`;
      else setWaits(true);
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  }
  const next = `next=${encodeURIComponent(`/model/${id}`)}`;
  return (
    <Entry wide signedIn={Boolean(viewer)}>
      <h1>{model.name}</h1>
      <p className="lead">{model.description || m.model_lead()}</p>
      <ModelDrawing model={model} />
      <p className="muted">{m.model_add_says()}</p>
      <ErrorLine text={error} />
      {waits ? (
        <p className="note" role="status">
          {m.toast_proposed()}
        </p>
      ) : viewer && !viewer.termsAccepted ? (
        <a className="btn pri lg full" href="/welcome">
          {m.model_finish()}
        </a>
      ) : viewer ? (
        <>
          {spaces.length > 1 ? (
            <label className="field">
              <span>{m.model_where()}</span>
              <select className="finp" value={space} onChange={(e) => setSpace(e.target.value)}>
                {spaces.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <button
            className="btn pri lg full"
            type="button"
            disabled={busy || !space}
            onClick={() => void add()}
          >
            {m.model_add()}
          </button>
        </>
      ) : (
        <>
          <a className="btn pri lg full" href={`/sign-up?${next}`}>
            {m.shared_sign_up()}
          </a>
          <a className="btn lg full gap" href={`/sign-in?${next}`}>
            {m.shared_sign_in()}
          </a>
        </>
      )}
    </Entry>
  );
}
