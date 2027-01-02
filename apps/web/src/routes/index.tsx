import { createFileRoute, redirect } from '@tanstack/react-router';
import { read } from '@/shared/data/api.ts';
import type { Space } from '@/shared/data/shapes.ts';
import { getLocale } from '@/paraglide/runtime.js';

/** The door: a signed-in person goes to their first space, a visitor to the page in their language. */
export const Route = createFileRoute('/')({
  beforeLoad: async ({ context, location }) => {
    if (!context.viewer) throw redirect({ href: `/${getLocale()}${location.searchStr}` });
    if (!context.viewer.termsAccepted) throw redirect({ to: '/welcome' });
    const { spaces } = await read<{ spaces: Space[] }>('/v1/spaces');
    // The query is kept: a refused or failed Google consent lands here and says so in the space.
    throw redirect({ href: `/s/${spaces[0]!.id}${location.searchStr}` });
  },
});
