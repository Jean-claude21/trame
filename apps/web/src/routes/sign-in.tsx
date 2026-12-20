import { useState, type FormEvent } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { requireVisitor } from '@/account/guards.ts';
import { errorCode, postJson } from '@/account/viewer.ts';
import { errorText } from '@/account/errors.ts';
import { EmailField, Entry, ErrorLine, PasswordField } from '@/shell/Entry.tsx';
import * as m from '@/paraglide/messages.js';

export const Route = createFileRoute('/sign-in')({
  beforeLoad: ({ context }) => requireVisitor(context.viewer),
  head: () => ({ meta: [{ title: `${m.signin_title()} · ${m.meta_title()}` }] }),
  component: SignIn,
});

function SignIn() {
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
      window.location.href = '/';
      return;
    }
    setError(errorText(await errorCode(response)));
    setBusy(false);
  }

  return (
    <Entry>
      <h1>{m.signin_title()}</h1>
      <p className="lead">{m.signin_lead()}</p>
      <form onSubmit={submit}>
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
        {m.signin_no_account()} <a href="/sign-up">{m.signin_create()}</a>
      </p>
    </Entry>
  );
}
