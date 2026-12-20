import { createFileRoute, redirect } from '@tanstack/react-router';
import { read, type Space } from '@/console/api.ts';
import { Entry } from '@/shell/Entry.tsx';
import * as m from '@/paraglide/messages.js';

/** The front door for a visitor; a signed-in person goes to their first space (personal first). */
export const Route = createFileRoute('/')({
  beforeLoad: async ({ context }) => {
    if (!context.viewer) return;
    if (!context.viewer.termsAccepted) throw redirect({ to: '/welcome' });
    const { spaces } = await read<{ spaces: Space[] }>('/v1/spaces');
    throw redirect({ to: '/s/$space', params: { space: spaces[0]!.id } });
  },
  component: Home,
});

function Home() {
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
