import { createFileRoute } from '@tanstack/react-router';
import { postJson } from '@/account/viewer.ts';
import { Entry } from '@/shell/Entry.tsx';
import * as m from '@/paraglide/messages.js';
import { redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/')({
  beforeLoad: ({ context }) => {
    if (context.viewer && !context.viewer.termsAccepted) throw redirect({ to: '/welcome' });
  },
  component: Home,
});

/** Home: the front door for a visitor; for a signed-in person, the application (its shell comes with spec 006). */
function Home() {
  const { viewer } = Route.useRouteContext();
  if (!viewer) {
    return (
      <Entry>
        <h1>{m.home_title()}</h1>
        <p className="lead">{m.home_lead()}</p>
        <a className="btn pri lg full" href="/sign-up">
          {m.signup_title()}
        </a>
        <a className="btn lg full gap" href="/sign-in">
          {m.signin_submit()}
        </a>
      </Entry>
    );
  }
  async function signOut() {
    await postJson('/auth/sign-out').catch(() => null);
    window.location.href = '/';
  }
  return (
    <Entry signedIn>
      <h1>{m.app_hello()}</h1>
      <p className="lead">{m.app_signed_in_as({ email: viewer.email })}</p>
      <p className="muted">{m.home_status()}</p>
      <button className="btn lg full gap" type="button" onClick={signOut}>
        {m.sign_out()}
      </button>
    </Entry>
  );
}
