import { useState, type FormEvent } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { requireVisitor } from '@/account/guards.ts';
import { errorCode, postJson } from '@/account/viewer.ts';
import { errorText } from '@/account/errors.ts';
import { LEGAL_PATHS } from '@/legal/index.ts';
import { EmailField, Entry, ErrorLine, PasswordField } from '@/shell/Entry.tsx';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';

export const Route = createFileRoute('/sign-up')({
  beforeLoad: ({ context }) => requireVisitor(context.viewer),
  head: () => ({ meta: [{ title: `${m.signup_title()} · ${m.meta_title()}` }] }),
  component: SignUp,
});

function SignUp() {
  const [email, setEmail] = useState('');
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
      window.location.href = '/';
      return;
    }
    setError(errorText(await errorCode(response)));
    setBusy(false);
  }

  return (
    <Entry>
      <h1>{m.signup_title()}</h1>
      <p className="lead">{m.signup_lead()}</p>
      <form onSubmit={submit}>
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
        <label className="check">
          <input
            className="vh"
            type="checkbox"
            checked={terms}
            onChange={(event) => {
              setTerms(event.target.checked);
              setError(null);
            }}
          />
          <span className={terms ? 'cbx on' : 'cbx'} aria-hidden="true" />
          <span>
            {m.signup_terms_before()} <a href={LEGAL_PATHS.terms}>{m.signup_terms_link()}</a>{' '}
            {m.signup_terms_and()} <a href={LEGAL_PATHS.privacy}>{m.signup_privacy_link()}</a>
            {m.signup_terms_after()}
          </span>
        </label>
        <ErrorLine text={error} />
        <button className="btn pri lg full" type="submit" disabled={busy}>
          {m.signup_submit()}
        </button>
      </form>
      <p className="muted switch">
        {m.signup_have_account()} <a href="/sign-in">{m.signup_sign_in()}</a>
      </p>
    </Entry>
  );
}
