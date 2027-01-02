import { useState, type FormEvent } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { errorCode, postJson } from '@/account/viewer.ts';
import { errorText } from '@/account/errors.ts';
import { Entry, ErrorLine, PasswordField } from '@/account/Entry.tsx';
import * as m from '@/paraglide/messages.js';

export const Route = createFileRoute('/reset')({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === 'string' ? search.token : '',
  }),
  head: () => ({ meta: [{ title: `${m.reset_title()} · ${m.meta_title()}` }] }),
  component: Reset,
});

function Reset() {
  const { token } = Route.useSearch();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(token ? null : errorText('reset_invalid'));
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password !== confirm) return setError(errorText('passwords_differ'));
    setBusy(true);
    setError(null);
    const response = await postJson('/auth/reset', { token, password, confirm });
    if (response.ok) setDone(true);
    else setError(errorText(await errorCode(response)));
    setBusy(false);
  }

  if (done) {
    return (
      <Entry>
        <h1>{m.reset_done_title()}</h1>
        <p className="lead">{m.reset_done_lead()}</p>
        <a className="btn pri lg full" href="/sign-in">
          {m.signin_submit()}
        </a>
      </Entry>
    );
  }
  return (
    <Entry>
      <h1>{m.reset_title()}</h1>
      <p className="lead">{m.reset_lead()}</p>
      <form method="post" onSubmit={submit}>
        <PasswordField
          id="password"
          label={m.field_new_password()}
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
        <ErrorLine text={error} />
        <button className="btn pri lg full" type="submit" disabled={busy || !token}>
          {m.reset_submit()}
        </button>
      </form>
      <p className="muted switch">
        <a href="/forgot">{m.reset_ask_again()}</a>
      </p>
    </Entry>
  );
}
