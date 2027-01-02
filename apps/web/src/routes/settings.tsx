import { createFileRoute, redirect } from '@tanstack/react-router';
import { read } from '@/shared/data/api.ts';
import type { Space } from '@/shared/data/shapes.ts';

/** The short address one can be told: the settings of the person's first space, at the same tab. */
export const Route = createFileRoute('/settings')({
  validateSearch: (search: Record<string, unknown>): { tab?: string } =>
    typeof search.tab === 'string' ? { tab: search.tab } : {},
  beforeLoad: async ({ context, search }) => {
    if (!context.viewer) throw redirect({ href: '/sign-in' });
    if (!context.viewer.termsAccepted) throw redirect({ to: '/welcome' });
    const { spaces } = await read<{ spaces: Space[] }>('/v1/spaces');
    const tab = search.tab ? `?tab=${encodeURIComponent(search.tab)}` : '';
    throw redirect({ href: `/s/${spaces[0]!.id}/settings${tab}` });
  },
});
