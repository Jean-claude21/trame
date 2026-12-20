import { createFileRoute, redirect } from '@tanstack/react-router';
import { read, type Space } from '@/console/api.ts';
import { Landing, type Capabilities } from '@/landing/Landing.tsx';
import * as m from '@/paraglide/messages.js';

/** The public page for a visitor; a signed-in person goes to their first space (personal first). */
export const Route = createFileRoute('/')({
  beforeLoad: async ({ context, location }) => {
    if (!context.viewer) return;
    if (!context.viewer.termsAccepted) throw redirect({ to: '/welcome' });
    const { spaces } = await read<{ spaces: Space[] }>('/v1/spaces');
    // The query is kept: a refused or failed Google consent lands here and says so in the space.
    throw redirect({ href: `/s/${spaces[0]!.id}${location.searchStr}` });
  },
  // A door is named only when this installation has it connected; unknown means not named.
  loader: async (): Promise<Capabilities> =>
    read<Capabilities>('/v1/capabilities').catch(() => ({ messenger: false, files: false })),
  head: () => ({
    meta: [{ title: m.land_meta_title() }, { name: 'description', content: m.land_lede() }],
  }),
  component: Home,
});

function Home() {
  return <Landing caps={Route.useLoaderData()} />;
}
