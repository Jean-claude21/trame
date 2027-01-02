import { useState, type FormEvent } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { readWaysIn } from '@/account/identity.ts';
import { requireVisitor } from '@/account/guards.ts';
import { joinAfterEntry, readInvitation, safeNext } from '@/account/invitation.ts';
import { errorCode, postJson } from '@/account/viewer.ts';
import { errorText } from '@/account/errors.ts';
import {
  EmailField,
  Entry,
  ErrorLine,
  IdentityEntry,
  PasswordField,
  TermsCheck,
} from '@/account/Entry.tsx';
import { KeptTrial } from '@/landing/trial/index.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';

export const Route = createFileRoute('/sign-up')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { invite?: string; next?: string; plan?: 'plus' } => ({
    ...(typeof search.invite === 'string' && search.invite ? { invite: search.invite } : {}),
    ...(safeNext(search.next) ? { next: safeNext(search.next) } : {}),
    ...(search.plan === 'plus' ? { plan: 'plus' } : {}),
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
  head: () => ({ meta: [{ title: `${m.signup_title()} · ${m.meta_title()}` }] }),
  component: SignUp,
});

function SignUp() {
  const { invite = '', next, plan } = Route.useSearch();
  const { invitation, ways } = Route.useLoaderData();
  const [email, setEmail] = useState(invitation?.email ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    // The same checks as the server, said before the round trip.
    if (password !== confirm) return setError(errorText('passwords_differ'));
    if (!terms) return setError(errorText('terms_not_accepted'));
    setBusy(true);
    setError(null);
    const response = await postJson('/auth/sign-up', {
      email,
      password,
      confirm,
      terms,
      locale: getLocale(),
    });
    if (response.ok) {
      await joinAfterEntry(invitation?.state === 'pending' ? invite : '', next);
      return;
    }
    setError(errorText(await errorCode(response)));
    setBusy(false);
  }

  return (
    <Entry>
      <h1>{m.signup_title()}</h1>
      {invitation?.state === 'pending' ? (
        <div className="note invite-note">{m.invite_join_after({ space: invitation.space })}</div>
      ) : null}
      <p className="lead">{m.signup_lead()}</p>
      <KeptTrial />
      {plan ? <p className="note">{m.signup_plus()}</p> : null}
      <IdentityEntry ready={ways.identity} invite={invite} next={next} />
      <form method="post" onSubmit={submit}>
        <EmailField id="email" value={email} onChange={setEmail} />
        <PasswordField
          id="password"
          label={m.field_password()}
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
        />
        <PasswordField
          id="confirm"
          label={m.field_password_again()}
          autoComplete="new-password"
          value={confirm}
          onChange={setConfirm}
        />
        <p className="hint">{m.signup_password_rule()}</p>
        <TermsCheck
          checked={terms}
          onChange={(checked) => {
            setTerms(checked);
            setError(null);
          }}
        />
        <ErrorLine text={error} />
        <button className="btn pri lg full" type="submit" disabled={busy}>
          {m.signup_submit()}
        </button>
      </form>
      <p className="muted switch">
        {m.signup_have_account()}{' '}
        <a
          href={
            invite
              ? `/sign-in?invite=${encodeURIComponent(invite)}`
              : next
                ? `/sign-in?next=${encodeURIComponent(next)}`
                : '/sign-in'
          }
        >
          {m.signup_sign_in()}
        </a>
      </p>
    </Entry>
  );
}
