import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import type { InvitationResponse } from '@trame/contracts';
import { readInvitation } from '@/account/invitation.ts';
import { errorCode, postJson } from '@/account/viewer.ts';
import { errorText } from '@/account/errors.ts';
import { Entry, ErrorLine } from '@/account/Entry.tsx';
import { silenceHere } from '@/shared/data/push.ts';
import * as m from '@/paraglide/messages.js';

export const Route = createFileRoute('/invite')({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === 'string' ? search.token : '',
  }),
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: ({ deps }) => readInvitation({ data: deps.token }),
  head: () => ({ meta: [{ title: `${m.invite_title()} · ${m.meta_title()}` }] }),
  component: Invite,
});

const ROLE_TEXT: Record<InvitationResponse['role'], () => string> = {
  read: m.role_read_explained,
  propose: m.role_propose_explained,
  edit: m.role_edit_explained,
};

/** The mockup's invitation card: who invites, where, with which role; join, sign in, or decline. */
function Invite() {
  const { token } = Route.useSearch();
  const info = Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  const [declined, setDeclined] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!info || info.state !== 'pending' || declined) {
    const lead = declined
      ? m.invite_declined_lead()
      : info?.state === 'accepted'
        ? m.invite_used_lead()
        : m.invite_invalid_lead();
    return (
      <Entry signedIn={Boolean(viewer)}>
        <h1>{m.invite_title()}</h1>
        <p className="lead">{lead}</p>
        <a className="btn lg full" href="/">
          {m.invite_home()}
        </a>
      </Entry>
    );
  }

  const query = `invite=${encodeURIComponent(token)}`;
  const sameAddress = viewer?.email.toLowerCase() === info.email.toLowerCase();

  async function join() {
    const response = await postJson('/v1/invitations/accept', { token });
    if (response.ok)
      window.location.href = `/s/${((await response.json()) as { spaceId: string }).spaceId}`;
    else setError(errorText(await errorCode(response)));
  }
  async function signOut() {
    await silenceHere();
    await postJson('/auth/sign-out', {});
    window.location.reload();
  }
  async function decline() {
    const response = await postJson('/v1/invitations/decline', { token });
    if (response.ok) setDeclined(true);
    else setError(errorText(await errorCode(response)));
  }

  return (
    <Entry signedIn={Boolean(viewer)}>
      <h1>{m.invite_title()}</h1>
      <p className="lead">{m.invite_lead({ from: info.from, space: info.space })}</p>
      <div className="note invite-note">
        <b>{m.invite_your_role()}</b>
        <br />
        {ROLE_TEXT[info.role]()}
        <br />
        <br />
        {m.invite_private()}
      </div>
      <p className="muted invite-to">{m.invite_sent_to({ email: info.email })}</p>
      <ErrorLine text={error} />
      {viewer ? (
        sameAddress ? (
          <button className="btn pri lg full" type="button" onClick={join}>
            {m.invite_join()}
          </button>
        ) : (
          <>
            <p className="err" role="alert">
              {m.invite_other_account({ email: viewer.email, invited: info.email })}
            </p>
            <button className="btn pri lg full" type="button" onClick={signOut}>
              {m.invite_sign_out()}
            </button>
            <p className="muted invite-to invite-else">
              {m.invite_ask_again({ from: info.from, email: viewer.email })}
            </p>
            <a className="btn lg full" href="/">
              {m.invite_go_mine()}
            </a>
          </>
        )
      ) : (
        <>
          <a className="btn pri lg full" href={`/sign-up?${query}`}>
            {m.invite_sign_up()}
          </a>
          <a className="btn lg full gap" href={`/sign-in?${query}`}>
            {m.invite_sign_in()}
          </a>
        </>
      )}
      <button className="btn ghost lg full gap" type="button" onClick={decline}>
        {m.invite_decline()}
      </button>
    </Entry>
  );
}
