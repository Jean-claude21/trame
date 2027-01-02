import { useState, type FormEvent } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { readWaysIn } from '@/account/identity.ts';
import { requireVisitor } from '@/account/guards.ts';
import { joinAfterEntry, readInvitation, safeNext } from '@/account/invitation.ts';
import { errorCode, postJson } from '@/account/viewer.ts';
import { errorText } from '@/account/errors.ts';
import { EmailField, Entry, ErrorLine, IdentityEntry, PasswordField } from '@/account/Entry.tsx';
import { KeptTrial } from '@/landing/trial/index.ts';
import * as m from '@/paraglide/messages.js';

export const Route = createFileRoute('/sign-in')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { invite?: string; deleted?: boolean; next?: string; identity?: string } => ({
    ...(safeNext(search.next) ? { next: safeNext(search.next) } : {}),
    ...(typeof search.identity === 'string' ? { identity: search.identity } : {}),
    ...(typeof search.invite === 'string' && search.invite ? { invite: search.invite } : {}),
    ...(search.deleted === 1 || search.deleted === '1' || search.deleted === true
      ? { deleted: true }
      : {}),
  }),
  beforeLoad: ({ context }) => requireVisitor(context.viewer),
  loaderDeps: ({ search }) => ({ invite: search.invite ?? '' }),
  loader: async ({ deps }) => {
    const [invitation, ways] = await Promise.all([
      readInvitation({ data: deps.invite }),
      readWaysIn(),
    ]);
    return { invitation, ways };
  },
  head: () => ({ meta: [{ title: `${m.signin_title()} · ${m.meta_title()}` }] }),
  component: SignIn,
});

function SignIn() {
  const { invite = '', deleted, next, identity } = Route.useSearch();
  const { invitation, ways } = Route.useLoaderData();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const response = await postJson('/auth/sign-in', { email, password });
    if (response.ok) {
      await joinAfterEntry(invitation?.state === 'pending' ? invite : '', next);
      return;
    }
    setError(errorText(await errorCode(response)));
    setBusy(false);
  }

  return (
    <Entry>
      {deleted ? (
        <p className="note" style={{ marginBottom: 16 }}>
          {m.account_deleted()}
        </p>
      ) : null}
      <h1>{m.signin_title()}</h1>
      {invitation?.state === 'pending' ? (
        <div className="note invite-note">{m.invite_join_after({ space: invitation.space })}</div>
      ) : null}
      <p className="lead">{m.signin_lead()}</p>
      <KeptTrial />
      <IdentityEntry ready={ways.identity} said={identity} invite={invite} next={next} />
      <form method="post" onSubmit={submit}>
        <EmailField id="email" value={email} onChange={setEmail} />
        <PasswordField
          id="password"
          label={m.field_password()}
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
        />
        <a className="forgot" href="/forgot">
          {m.signin_forgot()}
        </a>
        <ErrorLine text={error} />
        <button className="btn pri lg full" type="submit" disabled={busy}>
          {m.signin_submit()}
        </button>
      </form>
      <p className="muted switch">
        {m.signin_no_account()}{' '}
        <a
          href={
            invite
              ? `/sign-up?invite=${encodeURIComponent(invite)}`
              : next
                ? `/sign-up?next=${encodeURIComponent(next)}`
                : '/sign-up'
          }
        >
          {m.signin_create()}
        </a>
      </p>
    </Entry>
  );
}
