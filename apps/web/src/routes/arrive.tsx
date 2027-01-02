import { useEffect, useState, type FormEvent } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { readArrival } from '@/account/identity.ts';
import { joinAfterEntry, safeNext } from '@/account/invitation.ts';
import { errorCode, postJson } from '@/account/viewer.ts';
import { errorText } from '@/account/errors.ts';
import { Entry, ErrorLine, PasswordField, TermsCheck } from '@/account/Entry.tsx';
import { KeptTrial } from '@/landing/trial/index.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';

/**
 * Back from Google (spec 060): signed in, it goes on to the invitation or the assistant that was
 * waiting; a new person accepts the terms; someone who has an account proves it once.
 */
export const Route = createFileRoute('/arrive')({
  validateSearch: (search: Record<string, unknown>): { invite?: string; next?: string } => ({
    ...(typeof search.invite === 'string' && search.invite ? { invite: search.invite } : {}),
    ...(safeNext(search.next) ? { next: safeNext(search.next) } : {}),
  }),
  loader: () => readArrival(),
  head: () => ({ meta: [{ title: `${m.identity_continue()} · ${m.meta_title()}` }] }),
  component: Arrive,
});

function Arrive() {
  const { invite = '', next } = Route.useSearch();
  const { viewer } = Route.useRouteContext();
  const arrival = Route.useLoaderData();
  const [terms, setTerms] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inside = Boolean(viewer);
  useEffect(() => {
    if (inside) void joinAfterEntry(invite, next);
  }, [inside, invite, next]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!arrival) return;
    if (!arrival.known && !terms) return setError(errorText('terms_not_accepted'));
    setBusy(true);
    setError(null);
    const response = await postJson(
      '/auth/identity/finish',
      arrival.known ? { password } : { terms, locale: getLocale() },
    );
    if (response.ok) return joinAfterEntry(invite, next);
    setError(errorText(await errorCode(response)));
    setBusy(false);
  }

  if (inside)
    return (
      <Entry signedIn>
        <p className="lead">{m.identity_entering()}</p>
      </Entry>
    );
  if (!arrival)
    return (
      <Entry>
        <h1>{m.identity_expired_title()}</h1>
        <p className="lead">{m.error_identity_expired()}</p>
        <a className="btn pri lg full" href="/sign-in">
          {m.signin_submit()}
        </a>
      </Entry>
    );
  return (
    <Entry>
      <h1>{arrival.known ? m.identity_known_title() : m.identity_new_title()}</h1>
      <p className="lead">
        {arrival.known
          ? m.identity_known_lead({ email: arrival.email })
          : m.identity_new_lead({ email: arrival.email })}
      </p>
      <KeptTrial />
      <form method="post" onSubmit={submit}>
        {arrival.known ? (
          <>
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
          </>
        ) : (
          <TermsCheck
            checked={terms}
            onChange={(checked) => {
              setTerms(checked);
              setError(null);
            }}
          />
        )}
        <ErrorLine text={error} />
        <button className="btn pri lg full" type="submit" disabled={busy}>
          {arrival.known ? m.identity_join() : m.signup_submit()}
        </button>
      </form>
    </Entry>
  );
}
