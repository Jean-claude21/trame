import { useState, type FormEvent } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { postJson } from '@/account/viewer.ts';
import { EmailField, Entry } from '@/account/Entry.tsx';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';

export const Route = createFileRoute('/forgot')({
  head: () => ({ meta: [{ title: `${m.forgot_title()} · ${m.meta_title()}` }] }),
  component: Forgot,
});

function Forgot() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    await postJson('/auth/forgot', { email, locale: getLocale() }).catch(() => null);
    setSent(true);
  }

  if (sent) {
    return (
      <Entry>
        <h1>{m.forgot_sent_title()}</h1>
        <p className="lead">{m.forgot_sent_lead()}</p>
        <p className="muted switch">
          <a href="/sign-in">{m.back_to_sign_in()}</a>
        </p>
      </Entry>
    );
  }
  return (
    <Entry>
      <h1>{m.forgot_title()}</h1>
      <p className="lead">{m.forgot_lead()}</p>
      <form method="post" onSubmit={submit}>
        <EmailField id="email" value={email} onChange={setEmail} />
        <button className="btn pri lg full" type="submit" disabled={busy}>
          {m.forgot_submit()}
        </button>
      </form>
      <p className="muted switch">
        <a href="/sign-in">{m.back_to_sign_in()}</a>
      </p>
    </Entry>
  );
}
