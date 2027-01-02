import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { readShareLink } from '@/account/invitation.ts';
import { errorCode, postJson } from '@/account/viewer.ts';
import { errorText } from '@/account/errors.ts';
import type { Space } from '@/shared/data/shapes.ts';
import { silenceHere } from '@/shared/data/push.ts';
import { Entry, ErrorLine } from '@/account/Entry.tsx';
import * as m from '@/paraglide/messages.js';

export const Route = createFileRoute('/shared')({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === 'string' ? search.token : '',
  }),
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: ({ deps }) => readShareLink({ data: deps.token }),
  head: () => ({ meta: [{ title: `${m.shared_title()} · ${m.meta_title()}` }] }),
  component: SharedLinkPage,
});

/** Opens a share in the console: beside the person's own spaces. */
async function openShare(token: string): Promise<string | null> {
  const response = await postJson('/v1/shares/accept', { token });
  if (!response.ok) return errorText(await errorCode(response));
  const { share } = (await response.json()) as { share: string };
  const mine = await fetch('/v1/spaces', { credentials: 'same-origin' });
  const { spaces } = (await mine.json()) as { spaces: Space[] };
  const home = spaces.find((s) => s.kind === 'personal') ?? spaces[0];
  window.location.href = home ? `/s/${home.id}/shared/${share}` : '/';
  return null;
}

/** What a share's e-mail opens: who shares what, and the way in (spec 086). */
function SharedLinkPage() {
  const { token } = Route.useSearch();
  const info = Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sameAddress = viewer?.email.toLowerCase() === info?.email.toLowerCase();

  // Opened already, its own person goes back in with the same link.
  if (!info || info.state === 'expired' || (info.state === 'open' && viewer && !sameAddress))
    return (
      <Entry signedIn={Boolean(viewer)}>
        <h1>{m.shared_title()}</h1>
        <p className="lead">{m.shared_link_dead()}</p>
        <a className="btn lg full" href="/">
          {m.invite_home()}
        </a>
      </Entry>
    );
  const next = `next=${encodeURIComponent(`/shared?token=${token}`)}`;
  return (
    <Entry signedIn={Boolean(viewer)}>
      <h1>{info.name}</h1>
      <p className="lead">{m.shared_lead({ from: info.from, name: info.name })}</p>
      <div className="note invite-note">
        {info.right === 'edit' ? m.shared_you_edit() : m.shared_you_read()}
        <br />
        {m.shared_private()}
      </div>
      <p className="muted invite-to">{m.shared_sent_to({ email: info.email })}</p>
      <ErrorLine text={error} />
      {!viewer ? (
        <>
          <a className="btn pri lg full" href={`/sign-up?${next}`}>
            {m.shared_sign_up()}
          </a>
          <a className="btn lg full gap" href={`/sign-in?${next}`}>
            {m.shared_sign_in()}
          </a>
        </>
      ) : sameAddress ? (
        <button
          className="btn pri lg full"
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(await openShare(token));
            setBusy(false);
          }}
        >
          {m.shared_open()}
        </button>
      ) : (
        <>
          <p className="err" role="alert">
            {m.shared_other_account({ email: viewer.email, invited: info.email })}
          </p>
          <button
            className="btn pri lg full"
            type="button"
            onClick={async () => {
              await silenceHere();
              await postJson('/auth/sign-out', {});
              window.location.reload();
            }}
          >
            {m.invite_sign_out()}
          </button>
        </>
      )}
    </Entry>
  );
}
