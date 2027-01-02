import { useState } from 'react';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { postJson } from '@/account/viewer.ts';
import { errorText } from '@/account/errors.ts';
import { LEGAL_DATES } from '@/legal/index.ts';
import { Entry, ErrorLine, TermsCheck } from '@/account/Entry.tsx';
import * as m from '@/paraglide/messages.js';

/** A newer version of the terms: the signed-in person accepts it before going further. */
export const Route = createFileRoute('/welcome')({
  beforeLoad: ({ context }) => {
    if (!context.viewer) throw redirect({ to: '/sign-in' });
    if (context.viewer.termsAccepted) throw redirect({ to: '/' });
  },
  head: () => ({ meta: [{ title: `${m.welcome_title()} · ${m.meta_title()}` }] }),
  component: Welcome,
});

function Welcome() {
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    if (!terms) return setError(errorText('terms_not_accepted'));
    const response = await postJson('/v1/me/terms', { accepted: true });
    if (response.ok) window.location.href = '/';
    else setError(errorText('internal'));
  }

  return (
    <Entry signedIn>
      <h1>{m.welcome_title()}</h1>
      <p className="lead">{m.welcome_lead({ date: LEGAL_DATES.terms })}</p>
      <TermsCheck
        checked={terms}
        onChange={(checked) => {
          setTerms(checked);
          setError(null);
        }}
      />
      <ErrorLine text={error} />
      <button className="btn pri lg full" type="button" onClick={accept}>
        {m.welcome_submit()}
      </button>
    </Entry>
  );
}
