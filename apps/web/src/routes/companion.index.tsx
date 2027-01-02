import { useEffect, useState, type FormEvent } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { requireMember } from '@/account/guards.ts';
import { errorText } from '@/account/errors.ts';
import { errorCode, postJson } from '@/account/viewer.ts';
import { Frame, Mark, SPACE_KEY } from '@/features/companion/index.ts';
import { read } from '@/shared/data/api.ts';
import type { Space } from '@/shared/data/shapes.ts';
import { EmailField, ErrorLine, LangSwitch, PasswordField } from '@/account/Entry.tsx';
import * as m from '@/paraglide/messages.js';

/** The way into the companion: signing in, small, then the space it was last in. */
export const Route = createFileRoute('/companion/')({
  beforeLoad: ({ context }) => {
    if (context.viewer) requireMember(context.viewer);
  },
  loader: async ({ context }) => ({
    spaces: context.viewer ? (await read<{ spaces: Space[] }>('/v1/spaces')).spaces : null,
  }),
  head: () => ({ meta: [{ title: m.meta_title() }] }),
  component: Way,
});

function Way() {
  const { spaces } = Route.useLoaderData();
  const navigate = useNavigate();
  useEffect(() => {
    if (!spaces?.length) return;
    const last = localStorage.getItem(SPACE_KEY);
    const space = (spaces.find((s) => s.id === last) ?? spaces[0]!).id;
    void navigate({ to: '/companion/$space', params: { space }, replace: true });
  }, [spaces, navigate]);
  return spaces ? null : <SignIn />;
}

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
      location.reload();
      return;
    }
    setError(errorText(await errorCode(response)));
    setBusy(false);
  }
  return (
    <Frame state="sign">
      <form className="comp-sign" onSubmit={submit}>
        <header>
          <Mark />
          <h1>{m.comp_sign()}</h1>
          <LangSwitch />
        </header>
        <EmailField id="email" value={email} onChange={setEmail} />
        <PasswordField
          id="password"
          label={m.field_password()}
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
        />
        <ErrorLine text={error} />
        <button className="btn pri lg full" type="submit" disabled={busy}>
          {m.signin_submit()}
        </button>
        <p className="muted">
          <a href="/forgot">{m.signin_forgot()}</a>
          <a href="/sign-up">{m.signin_no_account()}</a>
        </p>
      </form>
    </Frame>
  );
}
